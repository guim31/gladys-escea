// -----------------------------------------------------------------------------
// A fake Escea fireplace, for end-to-end tests and the Docker check: a real
// UDP socket answering the 15-byte frames of the specification the way the
// fireplace does (test/fixtures/escea: frames from the specification and from
// pescea's test messages). Commands change its state like the fireplace:
// POWER_ON/OFF, FAN_BOOST_ON/OFF, FLAME_EFFECT_ON/OFF, NEW_SET_TEMP; a fan
// command while off lights it (the quirk pescea documents).
//
// `powerCut()` stops answering, `mute` swallows requests, `dropNext` loses the
// next datagrams (UDP), `noise` answers garbage first.
// -----------------------------------------------------------------------------

import dgram from 'node:dgram';
import { COMMAND, RESPONSE, decodeFrame } from '../../src/escea/protocol.js';

export const SERIAL = '123456';

/** Build an answer frame: id, data bytes; the CRC is computed. */
export function frame(id, data = []) {
  const bytes = Buffer.alloc(15);
  bytes[0] = 0x47;
  bytes[1] = id;
  bytes[2] = data.length;
  Buffer.from(data).copy(bytes, 3);
  let sum = 0;
  for (let i = 1; i < 13; i += 1) {
    sum += bytes[i];
  }
  bytes[13] = sum % 256;
  bytes[14] = 0x46;
  return bytes;
}

export function iAmAFire(serial, pin = 9999) {
  const data = Buffer.alloc(6);
  data.writeUInt32BE(Number(serial), 0);
  data.writeUInt16BE(pin, 4);
  return frame(RESPONSE.I_AM_A_FIRE, [...data]);
}

export function statusFrame(state) {
  return frame(RESPONSE.STATUS, [
    state.newTimers ? 1 : 0,
    state.on ? 1 : 0,
    state.fanBoost ? 1 : 0,
    state.flameEffect ? 1 : 0,
    state.targetTemperature,
    state.roomTemperature,
  ]);
}

const ACKS = {
  [COMMAND.POWER_ON]: RESPONSE.POWER_ON_ACK,
  [COMMAND.POWER_OFF]: RESPONSE.POWER_OFF_ACK,
  [COMMAND.FAN_BOOST_ON]: RESPONSE.FAN_BOOST_ON_ACK,
  [COMMAND.FAN_BOOST_OFF]: RESPONSE.FAN_BOOST_OFF_ACK,
  [COMMAND.FLAME_EFFECT_ON]: RESPONSE.FLAME_EFFECT_ON_ACK,
  [COMMAND.FLAME_EFFECT_OFF]: RESPONSE.FLAME_EFFECT_OFF_ACK,
  [COMMAND.NEW_SET_TEMP]: RESPONSE.NEW_SET_TEMP_ACK,
};

/**
 * @param {object} [options]
 * @param {string} [options.address] address to listen on
 * @param {number} [options.port] 0: a free port
 * @param {number} [options.replyPort] answer to this port instead of the source port
 * @param {string} [options.serial]
 */
export async function startFakeEscea({
  address = '127.0.0.1',
  port = 0,
  replyPort = null,
  serial = SERIAL,
} = {}) {
  const fire = {
    serial,
    state: {
      on: false,
      fanBoost: false,
      flameEffect: false,
      targetTemperature: 21,
      roomTemperature: 18,
    },
    /** Every command received, by name. */
    commands: [],
    mute: false,
    dropNext: 0,
    noise: false,
  };
  const names = Object.fromEntries(Object.entries(COMMAND).map(([name, id]) => [id, name]));
  let socket = null;

  function answer(request) {
    const s = fire.state;
    switch (request.id) {
      case COMMAND.SEARCH_FOR_FIRES:
        return iAmAFire(fire.serial);
      case COMMAND.STATUS_PLEASE:
        return statusFrame(s);
      case COMMAND.POWER_ON:
        s.on = true;
        break;
      case COMMAND.POWER_OFF:
        s.on = false;
        break;
      case COMMAND.FAN_BOOST_ON:
        s.on = true;
        s.fanBoost = true;
        break;
      case COMMAND.FAN_BOOST_OFF:
        s.fanBoost = false;
        break;
      case COMMAND.FLAME_EFFECT_ON:
        s.on = true;
        s.flameEffect = true;
        break;
      case COMMAND.FLAME_EFFECT_OFF:
        s.flameEffect = false;
        break;
      case COMMAND.NEW_SET_TEMP:
        s.targetTemperature = request.data[0];
        break;
      default:
        return null;
    }
    return frame(ACKS[request.id]);
  }

  async function listen() {
    socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    socket.on('message', (message, rinfo) => {
      let request;
      try {
        request = decodeFrame(message);
      } catch {
        return;
      }
      if (fire.mute) {
        return;
      }
      if (fire.dropNext > 0) {
        fire.dropNext -= 1;
        return;
      }
      fire.commands.push(names[request.id] ?? request.id);
      const reply = answer(request);
      if (!reply) {
        return;
      }
      const to = replyPort ?? rinfo.port;
      if (fire.noise) {
        socket.send(Buffer.from('not an escea frame'), to, rinfo.address);
      }
      socket.send(reply, to, rinfo.address);
    });
    await new Promise((resolve) => socket.bind(port, address, resolve));
    port = socket.address().port;
  }

  await listen();

  return Object.assign(fire, {
    get port() {
      return port;
    },
    address,
    /** Power cut: the fireplace stops answering. */
    async powerCut() {
      await new Promise((resolve) => socket.close(resolve));
      socket = null;
    },
    async powerBack() {
      await listen();
    },
    async close() {
      if (socket) {
        await fire.powerCut();
      }
    },
  });
}
