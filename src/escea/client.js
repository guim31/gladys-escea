// -----------------------------------------------------------------------------
// UDP client of the Escea fireplaces.
//
// Port. The specification says "all communications use UDP port 3300", and
// pescea (the library of Home Assistant) listens for the answers on port
// 3300 while it sends from another port: the fireplace answers to port 3300,
// whatever the source port. So the client sends AND listens on one socket
// bound to 3300. In the Gladys sandbox (bridge network, NAT), the answer of
// the fireplace then matches the connection tracking entry of the request
// (container:3300 → fireplace:3300, translated to host:3300) and comes back
// into the container, whether the firmware answers to the source port or to
// 3300. No port is published on the host.
//
// One exchange at a time on the socket (pescea does the same): the answer is
// the first valid frame from the fireplace's address with the expected id.
// UDP loses datagrams: an exchange is tried twice before failing.
// -----------------------------------------------------------------------------

import dgram from 'node:dgram';
import { lookup } from 'node:dns/promises';
import { isIPv4 } from 'node:net';
import {
  COMMAND,
  EXPECTED,
  PORT,
  ProtocolError,
  decodeFrame,
  encodeCommand,
  parseIAmAFire,
  parseStatus,
} from './protocol.js';

/**
 * kind: 'unreachable' (no answer in time), 'address' (the name does not
 * resolve), 'invalid' (a malformed answer), 'network' (the datagram could not be sent), 'busy' (not sent: waited too long for the socket), 'port' (port 3300
 * cannot be opened).
 */
/** A malformed answer: the device at this address is not an Escea fireplace. */
function parsed(host, parse, message) {
  try {
    return parse(message);
  } catch (err) {
    if (err instanceof ProtocolError) {
      throw new EsceaError('invalid', `${host}: ${err.message}`);
    }
    throw err;
  }
}

export class EsceaError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'EsceaError';
    this.kind = kind;
  }
}

/**
 * @param {object} [options]
 * @param {number} [options.localPort] port the socket listens on (tests: 0)
 * @param {number} [options.remotePort] port of the fireplace (tests: the fake's)
 * @param {number} [options.timeoutMs] wait for one answer
 * @param {number} [options.attempts] tries per exchange
 * @param {object} [options.logger]
 */
export function createClient({
  localPort = PORT,
  remotePort = PORT,
  timeoutMs = 2500,
  attempts = 2,
  logger = null,
} = {}) {
  let socket = null;
  let opening = null;
  /** The exchange waiting for its answer: { address, expected, resolve }. */
  let pending = null;
  /** Exchanges waiting for the socket, user commands first. */
  const waiting = [];
  let running = false;

  function onMessage(message, rinfo) {
    if (!pending || rinfo.address !== pending.address) {
      logger?.debug(`Ignored datagram from ${rinfo.address}:${rinfo.port}`);
      return;
    }
    let frame;
    try {
      frame = decodeFrame(message);
    } catch (err) {
      logger?.debug(`Ignored frame from ${rinfo.address}: ${err.message}`);
      return;
    }
    if (frame.id !== pending.expected) {
      logger?.debug(`Ignored answer 0x${frame.id.toString(16)} from ${rinfo.address}`);
      return;
    }
    const { resolve } = pending;
    pending = null;
    resolve(message);
  }

  async function open() {
    if (socket) {
      return socket;
    }
    if (!opening) {
      opening = new Promise((resolve, reject) => {
        const created = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        const fail = (err) => {
          created.close();
          reject(new EsceaError('port', `UDP port ${localPort} unavailable (${err.code ?? err})`));
        };
        created.once('error', fail);
        created.bind(localPort, () => {
          created.off('error', fail);
          created.on('error', (err) => logger?.debug(`UDP socket error: ${err.message}`));
          created.on('message', onMessage);
          created.unref();
          socket = created;
          resolve(created);
        });
      }).finally(() => {
        opening = null;
      });
    }
    return opening;
  }

  async function resolveAddress(host) {
    if (isIPv4(host)) {
      return host;
    }
    try {
      return (await lookup(host, { family: 4 })).address;
    } catch {
      throw new EsceaError('address', `${host}: unknown address`);
    }
  }

  async function once(udp, address, frame, expected) {
    const answer = new Promise((resolve) => {
      pending = { address, expected, resolve };
    });
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    try {
      await new Promise((resolve, reject) =>
        udp.send(frame, remotePort, address, (err) => (err ? reject(err) : resolve())),
      );
    } catch (err) {
      clearTimeout(timer);
      pending = null;
      throw new EsceaError('network', `${address}: cannot send (${err.code ?? err.message})`);
    }
    const message = await Promise.race([answer, timeout]);
    clearTimeout(timer);
    pending = null;
    return message;
  }

  /**
   * One command, its answer (the raw 15 bytes). Serialized: one exchange at a
   * time on the socket. `priority` exchanges (user commands) go before the
   * background reads waiting in line; one that cannot start within
   * `maxWaitMs` is not sent at all ('busy'), rather than obeyed after Gladys
   * showed a timeout.
   */
  function exchange(
    host,
    command,
    temperature,
    { tries = attempts, priority = false, maxWaitMs } = {},
  ) {
    return new Promise((resolve, reject) => {
      const job = {
        host,
        command,
        temperature,
        tries,
        resolve,
        reject,
        queuedAt: performance.now(),
        maxWaitMs,
      };
      if (priority) {
        const firstBackground = waiting.findIndex((other) => !other.priority);
        waiting.splice(firstBackground === -1 ? waiting.length : firstBackground, 0, job);
      } else {
        waiting.push(job);
      }
      job.priority = priority;
      drain();
    });
  }

  async function drain() {
    if (running) {
      return;
    }
    running = true;
    try {
      while (waiting.length > 0) {
        const job = waiting.shift();
        if (job.maxWaitMs !== undefined && performance.now() - job.queuedAt > job.maxWaitMs) {
          job.reject(new EsceaError('busy', `${job.host}: busy, not sent`));
          continue;
        }
        try {
          job.resolve(await run(job));
        } catch (err) {
          job.reject(err);
        }
      }
    } finally {
      running = false;
    }
  }

  async function run({ host, command, temperature, tries }) {
    const frame = encodeCommand(command, temperature);
    const address = await resolveAddress(host);
    const udp = await open();
    for (let attempt = 1; attempt <= tries; attempt += 1) {
      const message = await once(udp, address, frame, EXPECTED[command]);
      if (message) {
        return message;
      }
      logger?.debug(`${address}: no answer to 0x${command.toString(16)} (try ${attempt})`);
    }
    throw new EsceaError('unreachable', `${host}: no answer`);
  }

  return {
    /**
     * The serial number of the fireplace at this address. Options of every
     * call: `tries` (attempts), `priority`, `maxWaitMs` (see exchange).
     */
    async identify(host, options = {}) {
      return parsed(
        host,
        parseIAmAFire,
        await exchange(host, COMMAND.SEARCH_FOR_FIRES, undefined, options),
      );
    },

    /** The current status. */
    async status(host, options = {}) {
      return parsed(
        host,
        parseStatus,
        await exchange(host, COMMAND.STATUS_PLEASE, undefined, options),
      );
    },

    /** A command; resolves once the fireplace acknowledged it. */
    async command(host, command, temperature, options = {}) {
      await exchange(host, command, temperature, { priority: true, ...options });
    },

    close() {
      socket?.close();
      socket = null;
    },
  };
}
