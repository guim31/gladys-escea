// -----------------------------------------------------------------------------
// The Escea fireplaces: where they are, what they last said, the refresh loop
// and the commands.
//
// Where. A fireplace is known by its serial number (I_AM_A_FIRE answer), at
// an address that comes from the configuration, from the search of the
// Discover tab (mediated broadcast through the Gladys core), or from the
// device already added to Gladys (param IP_ADDRESS). An address is identified
// again each time its fireplace comes back after being unreachable (DHCP).
//
// Refresh. The devices are published with `should_poll: true` and a valid
// `poll_frequency`, but the core cannot be trusted to call onPoll (Gladys
// 5.2.0/5.2.1 skip a device created without `should_poll`, #3198). So the hub
// reads the fireplaces on its own timer, and the core's onPoll is a fallback
// that reads only when the timer has not done it for 90 % of a period.
//
// Busy. After POWER_ON or POWER_OFF the fireplace needs about 66 s (measured
// by pescea on the Escea remote) before it takes another command: during that
// time it is not read, and only a POWER_OFF is sent to it.
//
// States. Only the changes are sent (publishChangedStates), with a heartbeat
// every 6 hours, and only for the fireplaces added to Gladys.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { pollIntervalMs } from './config.js';
import { EsceaError, createClient } from './escea/client.js';
import {
  COMMAND,
  FAN_MODE,
  PORT,
  TEMPERATURE_MAX,
  TEMPERATURE_MIN,
  encodeCommand,
  fanModeOf,
  parseIAmAFire,
} from './escea/protocol.js';
import {
  FEATURE,
  buildDevice,
  deviceIds,
  displayName,
  offlineStates,
  statesFor,
} from './devices.js';
import { ActionFailure, MESSAGES } from './i18n.js';
import { createIssueLog } from './issues.js';

const logger = createLogger({ name: 'escea' });

export const HEARTBEAT_MS = 6 * 60 * 60 * 1000;

/** Time a fireplace needs after an on/off command (pescea ON_OFF_BUSY_WAIT_TIME). */
export const BUSY_MS = 66000;

/** Scene trigger keys (manifest `scene_triggers`): forever once published. */
export const SCENE_TRIGGER = { TARGET_REACHED: 'target_temperature_reached' };
export const SCENE_TRIGGER_KEYS = Object.values(SCENE_TRIGGER);

/** Widget key (manifest `widgets`): forever once published. */
export const WIDGET_KEY = 'escea';

/** Commands of the scene action `fireplace_command` (option values, forever). */
export const FIREPLACE_COMMANDS = ['turn_on', 'turn_off'];

/** What the widget shows as text: a change asks it to refresh. */
function widgetFields(fireplace) {
  const r = fireplace.reading ?? {};
  return JSON.stringify([fireplace.online, r.on, r.fanBoost, r.flameEffect]);
}

const failureMessage = (err, where) =>
  (MESSAGES.failure[err.kind] ?? MESSAGES.failure.unreachable)(where);

export class EsceaHub {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK's fake Gladys)
   * @param {object} [options.client] Escea client (tests: another port, short timeout)
   * @param {boolean} [options.timers] run the refresh timer (tests may turn it off)
   * @param {() => number} [options.now]
   */
  constructor({ gladys, client = null, timers = true, now = () => Date.now() }) {
    this.gladys = gladys;
    this.client = client ?? createClient({ logger });
    this.timers = timers;
    this.now = now;
    this.config = null;
    /** serial → { serial, host, reading, online, missed, busyUntil } */
    this.fireplaces = new Map();
    /** host → EsceaError, for the connection status. */
    this.failures = new Map();
    this.inFlight = null;
    this.polledAt = null;
    this.issues = createIssueLog(logger);
    this.lastConnectionStatus = null;
    this.timer = null;
    this.stopped = false;
  }

  // --- Configuration --------------------------------------------------------

  /**
   * @param {object} config normalized configuration
   * @param {() => void} [onConfigured] called once the configuration is in
   *   place, before the first read (the handlers wait for this, not for the read)
   */
  async start(config, onConfigured = () => {}) {
    this.config = config;
    this.stopped = false;
    this.fireplaces = new Map();
    this.failures = new Map();
    this.polledAt = null;
    this.lastConnectionStatus = null;
    this.rememberCreatedDevices();
    onConfigured();
    if (config.invalidAddresses.length > 0) {
      logger.warn(`Invalid addresses ignored: ${config.invalidAddresses.join(', ')}`);
    }
    await this.cycle({ force: true, publish: false });
    await this.publishDevices();
    this.schedule();
  }

  /**
   * The fireplaces already added to Gladys know their serial number and their
   * last address (device params): they are read even if the address is not
   * in the configuration, and get their "offline" state when they do not answer.
   */
  rememberCreatedDevices() {
    for (const device of this.gladys.devices ?? []) {
      const params = Object.fromEntries((device.params ?? []).map((p) => [p.name, p.value]));
      const serial = String(params.SERIAL ?? '');
      if (!serial || device.external_id !== deviceIds(this.gladys, serial).device) {
        continue;
      }
      this.fireplaces.set(serial, {
        serial,
        host: params.IP_ADDRESS ? String(params.IP_ADDRESS) : null,
        reading: null,
        online: false,
        missed: 0,
        busyUntil: 0,
      });
    }
  }

  async publishDevices() {
    const devices = [...this.fireplaces.values()]
      .filter((fireplace) => fireplace.host && (fireplace.reading || this.isCreated(fireplace)))
      .map((fireplace) => buildDevice(this.gladys, fireplace, this.config));
    await this.gladys.publishDiscoveredDevices(devices);
  }

  isCreated(fireplace) {
    const id = deviceIds(this.gladys, fireplace.serial).device;
    return (this.gladys.devices ?? []).some((device) => device.external_id === id);
  }

  /** Every address to read: the configured ones, then those of known fireplaces. */
  hosts() {
    const hosts = [...this.config.addresses];
    for (const fireplace of this.fireplaces.values()) {
      if (fireplace.host && !hosts.includes(fireplace.host)) {
        hosts.push(fireplace.host);
      }
    }
    return hosts;
  }

  // --- Refresh ---------------------------------------------------------------

  schedule() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.timers || this.stopped) {
      return;
    }
    this.timer = setTimeout(async () => {
      this.timer = null;
      try {
        await this.cycle();
      } catch (err) {
        logger.error(`Refresh cycle failed (${err.message})`);
      } finally {
        this.schedule();
      }
    }, pollIntervalMs(this.config));
    this.timer.unref?.();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.timer = null;
    this.client.close();
  }

  /**
   * One refresh. Errors are logged, never thrown.
   * @param {object} [options]
   * @param {boolean} [options.force] read even if read less than half a period ago
   * @param {boolean} [options.publish] publish the devices when one appears or moves
   */
  async cycle({ force = false, publish = true } = {}) {
    if (this.gladys.connected === false) {
      logger.debug('Gladys unreachable: refresh skipped');
      return;
    }
    const before = this.placement();
    await this.poll({ force });
    await this.reportConnection();
    if (publish && this.placement() !== before) {
      await this.publishDevices().catch((err) =>
        logger.error(`Publishing the devices failed: ${err.message}`),
      );
    }
  }

  /** Which fireplace is where: a change publishes the devices again. */
  placement() {
    return JSON.stringify(
      [...this.fireplaces.values()]
        .filter((fireplace) => fireplace.reading)
        .map((fireplace) => [fireplace.serial, fireplace.host]),
    );
  }

  /** Read every fireplace, unless read less than `minGap` periods ago. */
  async poll({ force = false, minGap = 0.5 } = {}) {
    while (this.inFlight && force) {
      await this.inFlight;
    }
    if (this.inFlight) {
      return this.inFlight;
    }
    const last = this.polledAt;
    if (!force && last !== null && this.now() - last < pollIntervalMs(this.config) * minGap) {
      logger.debug(`Read ${this.now() - last} ms ago, skipped`);
      return undefined;
    }
    this.polledAt = this.now();
    this.inFlight = this.readAll().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  async readAll() {
    for (const host of this.hosts()) {
      await this.readHost(host);
    }
  }

  fireplaceAt(host) {
    return [...this.fireplaces.values()].find((fireplace) => fireplace.host === host) ?? null;
  }

  /** A fireplace answered SEARCH_FOR_FIRES at this address. */
  place(serial, host) {
    for (const other of this.fireplaces.values()) {
      if (other.serial !== serial && other.host === host) {
        // Another fireplace had this address (DHCP): it is somewhere else now.
        other.host = null;
      }
    }
    let fireplace = this.fireplaces.get(serial);
    if (!fireplace) {
      fireplace = { serial, host, reading: null, online: false, missed: 0, busyUntil: 0 };
      this.fireplaces.set(serial, fireplace);
      logger.info(`Escea fireplace ${serial} found at ${host}`);
    } else if (fireplace.host !== host) {
      logger.info(`Escea fireplace ${serial} is now at ${host}`);
      fireplace.host = host;
    }
    return fireplace;
  }

  async readHost(host) {
    let fireplace = this.fireplaceAt(host);
    const attempts = fireplace && !fireplace.online && fireplace.reading ? 1 : undefined;
    try {
      if (!fireplace?.online) {
        // First contact, or back after a cut: who is at this address?
        const { serial } = await this.client.identify(host, { attempts });
        fireplace = this.place(serial, host);
      }
      if (fireplace.busyUntil > this.now()) {
        logger.debug(`${host}: turning on or off, not read`);
        return;
      }
      const reading = await this.client.status(host, { attempts });
      this.failures.delete(host);
      await this.received(fireplace, reading);
    } catch (err) {
      if (!(err instanceof EsceaError)) {
        throw err;
      }
      await this.missed(host, fireplace, err);
    }
  }

  async missed(host, fireplace, err) {
    if (fireplace) {
      // UDP loses datagrams: one missed read of a fireplace that was online is
      // forgiven, it goes offline on the second one in a row.
      fireplace.missed += 1;
      if (fireplace.online && fireplace.missed < 2) {
        logger.debug(`${err.message} (first miss, tolerated)`);
        return;
      }
    }
    this.failures.set(host, err);
    this.issues.fail(`read:${host}`, err.message);
    if (fireplace) {
      await this.markOffline(fireplace);
    }
  }

  async received(fireplace, reading) {
    const previous = { online: fireplace.online, reading: fireplace.reading };
    fireplace.reading = reading;
    fireplace.online = true;
    fireplace.missed = 0;
    fireplace.offlineNoticed = false;
    this.issues.ok(`read:${fireplace.host}`, `${fireplace.host}: the fireplace answers again`);
    logger.debug(`${fireplace.serial}: ${JSON.stringify(reading)}`);
    await this.publishStates(fireplace);
    await this.detectEvents(previous, fireplace);
    if (previous.reading && widgetFields({ ...previous }) !== widgetFields(fireplace)) {
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  async publishStates(fireplace) {
    if (!fireplace.reading || !this.isCreated(fireplace)) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(statesFor(this.gladys, fireplace), {
        heartbeat: HEARTBEAT_MS,
      });
    } catch (err) {
      this.issues.fail('publish', `Publishing the states failed: ${err.message}`);
      return;
    }
    this.issues.ok('publish', 'Publishing the states works again');
  }

  async markOffline(fireplace) {
    if (fireplace.online || !fireplace.offlineNoticed) {
      fireplace.offlineNoticed = true;
      fireplace.online = false;
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
    if (!this.isCreated(fireplace)) {
      return;
    }
    await this.gladys
      .publishChangedStates(offlineStates(this.gladys, fireplace), { heartbeat: HEARTBEAT_MS })
      .catch((err) => logger.debug(`Publishing the offline state failed: ${err.message}`));
  }

  /**
   * target_temperature_reached: between two readings of a fireplace that
   * stayed online and on, the room went from below the target to the target
   * or above (never at startup, never on a reconnection, never on a change of
   * the target alone while the room was already warm).
   */
  async detectEvents(previous, fireplace) {
    const before = previous.reading;
    const after = fireplace.reading;
    if (!previous.online || !before || !this.isCreated(fireplace)) {
      return;
    }
    if (
      before.on &&
      after.on &&
      before.roomTemperature < before.targetTemperature &&
      after.roomTemperature >= after.targetTemperature
    ) {
      const name = displayName(this.gladys, fireplace.serial);
      logger.debug(`${name}: target temperature reached`);
      await this.gladys
        .publishSceneEvent(SCENE_TRIGGER.TARGET_REACHED, {
          device: deviceIds(this.gladys, fireplace.serial).device,
          fireplace: name,
          room_temperature: after.roomTemperature,
          target_temperature: after.targetTemperature,
        })
        .catch((err) =>
          logger.error(`Scene event ${SCENE_TRIGGER.TARGET_REACHED} refused: ${err.message}`),
        );
    }
  }

  /** The connection status of the Configuration screen, sent when it changes. */
  async reportConnection() {
    let connected = true;
    let message;
    const [failing] = this.failures.entries();
    if (this.config.invalidAddresses.length > 0) {
      connected = false;
      message = MESSAGES.invalidAddresses(this.config.invalidAddresses.join(', '));
    } else if (failing) {
      connected = false;
      message = failureMessage(failing[1], failing[0]);
    } else if (this.hosts().length === 0) {
      connected = false;
      message = MESSAGES.noFireplace;
    }
    const key = JSON.stringify({ connected, message });
    if (key === this.lastConnectionStatus) {
      return;
    }
    this.lastConnectionStatus = key;
    await this.gladys
      .setConnectionStatus(connected, message)
      .catch((err) => logger.debug(`Connection status not sent: ${err.message}`));
  }

  // --- Discovery -------------------------------------------------------------

  /**
   * The search of the Discover tab: SEARCH_FOR_FIRES broadcast by the Gladys
   * core (the container cannot reach the LAN in broadcast), then a read of
   * every address. The fireplace may answer to port 3300 instead of the port
   * the core listens on: then nothing comes back, and the address has to be
   * entered (the docs say so).
   */
  async scan() {
    try {
      const replies = await this.gladys.scanNetwork('udp-active-broadcast', {
        port: PORT,
        payload: encodeCommand(COMMAND.SEARCH_FOR_FIRES),
        timeoutSeconds: 5,
      });
      let found = 0;
      for (const reply of replies ?? []) {
        try {
          const { serial } = parseIAmAFire(Buffer.from(reply.payload_base64, 'base64'));
          this.place(serial, reply.source_ip);
          found += 1;
        } catch {
          logger.debug(`Search: ignored datagram from ${reply.source_ip}`);
        }
      }
      logger.info(`Search: ${found} Escea fireplace(s) answered`);
    } catch (err) {
      logger.warn(`Search through Gladys failed (${err.message}): enter the addresses instead`);
    }
    await this.cycle({ force: true, publish: false });
    await this.publishDevices();
  }

  // --- Gladys asking ---------------------------------------------------------

  /** The fireplace of a Gladys device external id, or null. */
  fireplaceOf(deviceExternalId) {
    for (const fireplace of this.fireplaces.values()) {
      if (deviceIds(this.gladys, fireplace.serial).device === deviceExternalId) {
        return fireplace;
      }
    }
    return null;
  }

  /** The core's onPoll (fallback): reads unless the timer just did. */
  async pollFromCore(device) {
    if (!this.config || !this.fireplaceOf(device.external_id)) {
      logger.debug(`onPoll ignored for ${device.external_id}`);
      return;
    }
    await this.poll({ minGap: 0.9 });
    await this.reportConnection();
  }

  /**
   * A fireplace was just added (or updated) in Gladys: the SDK forgot what it
   * had published for it, so everything is sent again now.
   */
  async deviceCreated(device) {
    const fireplace = this.config ? this.fireplaceOf(device.external_id) : null;
    if (fireplace) {
      if (fireplace.online) {
        await this.publishStates(fireplace);
      } else {
        await this.markOffline(fireplace);
      }
    }
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  /** The fireplace a command is for: control allowed, known, online. */
  commandTarget(deviceExternalId) {
    if (!this.config?.allow_control) {
      throw new ActionFailure(MESSAGES.controlDisabled);
    }
    const fireplace = this.fireplaceOf(deviceExternalId);
    if (!fireplace) {
      throw new ActionFailure(MESSAGES.unknownFireplace);
    }
    const name = displayName(this.gladys, fireplace.serial);
    if (!fireplace.online || !fireplace.reading || !fireplace.host) {
      throw new ActionFailure(MESSAGES.failure.unreachable(name));
    }
    return { fireplace, name };
  }

  busyCheck(fireplace, name) {
    const left = fireplace.busyUntil - this.now();
    if (left > 0) {
      throw new ActionFailure(MESSAGES.busy(name, Math.ceil(left / 1000)));
    }
  }

  /** Send the commands in order, each acknowledged before the next. */
  async send(fireplace, name, commands, what) {
    for (const [command, temperature] of commands) {
      try {
        await this.client.command(fireplace.host, command, temperature);
      } catch (err) {
        if (err instanceof EsceaError) {
          logger.warn(`${name}: ${what} failed (${err.message})`);
          if (err.kind === 'unreachable') {
            // Sent, but not acknowledged: the fireplace may still obey.
            throw new ActionFailure(MESSAGES.commandUnconfirmed(name));
          }
          throw new ActionFailure(failureMessage(err, name));
        }
        throw err;
      }
    }
    logger.info(`${name}: ${what}`);
  }

  /** What the fireplace now does, before the next read confirms it. */
  async applied(fireplace, change) {
    fireplace.reading = { ...fireplace.reading, ...change };
    await this.publishStates(fireplace);
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  /** Read one fireplace again, in the background. */
  readBack(fireplace) {
    const host = fireplace.host;
    this.client
      .status(host)
      .then((reading) => this.received(fireplace, reading))
      .catch((err) => logger.debug(`Read after the command failed (${err.message})`));
  }

  /**
   * @param {string} deviceExternalId
   * @param {boolean} on
   */
  async turn(deviceExternalId, on) {
    const { fireplace, name } = this.commandTarget(deviceExternalId);
    if (fireplace.reading.on === on) {
      return on ? MESSAGES.turnedOn : MESSAGES.turnedOff;
    }
    // Turning off is always sent, even while the fireplace is busy lighting.
    if (on) {
      this.busyCheck(fireplace, name);
    }
    await this.send(
      fireplace,
      name,
      [[on ? COMMAND.POWER_ON : COMMAND.POWER_OFF]],
      on ? 'turned on' : 'turned off',
    );
    fireplace.busyUntil = this.now() + BUSY_MS;
    await this.applied(fireplace, { on });
    return on ? MESSAGES.turnedOn : MESSAGES.turnedOff;
  }

  /** Validate a target temperature: 4 to 30 °C, rounded to the degree. */
  static temperature(value) {
    const celsius = Math.round(Number(String(value ?? '').replace(',', '.')));
    if (
      value === null ||
      value === '' ||
      !Number.isFinite(celsius) ||
      celsius < TEMPERATURE_MIN ||
      celsius > TEMPERATURE_MAX
    ) {
      throw new ActionFailure(MESSAGES.temperatureOutOfRange(TEMPERATURE_MIN, TEMPERATURE_MAX));
    }
    return celsius;
  }

  async setTemperature(deviceExternalId, value) {
    const { fireplace, name } = this.commandTarget(deviceExternalId);
    const celsius = EsceaHub.temperature(value);
    this.busyCheck(fireplace, name);
    await this.send(
      fireplace,
      name,
      [[COMMAND.NEW_SET_TEMP, celsius]],
      `target temperature set to ${celsius} °C`,
    );
    await this.applied(fireplace, { targetTemperature: celsius });
    this.readBack(fireplace);
    return MESSAGES.temperatureSet(celsius);
  }

  /**
   * Fan mode. Fan boost and flame effect exclude each other: the other one
   * is turned off first (as pescea does). Refused while the fire is off: the
   * fireplace lights itself when its fan mode changes while off.
   * @param {string} mode FAN_MODE
   */
  async setFanMode(deviceExternalId, mode) {
    const { fireplace, name } = this.commandTarget(deviceExternalId);
    if (fanModeOf(fireplace.reading) === mode) {
      return MESSAGES.fanModeSet(mode);
    }
    if (!fireplace.reading.on) {
      throw new ActionFailure(MESSAGES.fireOff(name));
    }
    this.busyCheck(fireplace, name);
    const commands = {
      [FAN_MODE.AUTO]: [[COMMAND.FAN_BOOST_OFF], [COMMAND.FLAME_EFFECT_OFF]],
      [FAN_MODE.FAN_BOOST]: [[COMMAND.FLAME_EFFECT_OFF], [COMMAND.FAN_BOOST_ON]],
      [FAN_MODE.FLAME_EFFECT]: [[COMMAND.FAN_BOOST_OFF], [COMMAND.FLAME_EFFECT_ON]],
    }[mode];
    if (!commands) {
      throw new ActionFailure(MESSAGES.unknownCommand);
    }
    await this.send(fireplace, name, commands, `fan mode ${mode}`);
    await this.applied(fireplace, {
      fanBoost: mode === FAN_MODE.FAN_BOOST,
      flameEffect: mode === FAN_MODE.FLAME_EFFECT,
    });
    this.readBack(fireplace);
    return MESSAGES.fanModeSet(mode);
  }

  /** onSetValue: dispatch by feature. */
  async setValue(device, feature, value) {
    const fireplace = this.fireplaceOf(device.external_id);
    if (!fireplace) {
      throw new ActionFailure(MESSAGES.unknownFireplace);
    }
    const ids = deviceIds(this.gladys, fireplace.serial);
    const on = Number(value) === 1;
    switch (feature.external_id) {
      case ids.feature(FEATURE.FIRE):
        return this.turn(device.external_id, on);
      case ids.feature(FEATURE.TARGET_TEMPERATURE):
        return this.setTemperature(device.external_id, value);
      case ids.feature(FEATURE.FAN_BOOST):
        return this.setFanMode(device.external_id, on ? FAN_MODE.FAN_BOOST : FAN_MODE.AUTO);
      case ids.feature(FEATURE.FLAME_EFFECT):
        return this.setFanMode(device.external_id, on ? FAN_MODE.FLAME_EFFECT : FAN_MODE.AUTO);
      default:
        throw new ActionFailure(MESSAGES.readOnly);
    }
  }

  /** The "Test the connection" action: every address, identified and read. */
  async testConnection() {
    if (this.config.invalidAddresses.length > 0) {
      throw new ActionFailure(MESSAGES.invalidAddresses(this.config.invalidAddresses.join(', ')));
    }
    const hosts = this.hosts();
    if (hosts.length === 0) {
      throw new ActionFailure(MESSAGES.noFireplace);
    }
    const lines = [];
    for (const host of hosts) {
      try {
        const { serial } = await this.client.identify(host);
        const reading = await this.client.status(host);
        lines.push({
          name: displayName(this.gladys, serial),
          serial,
          host,
          on: reading.on,
          room: reading.roomTemperature,
        });
      } catch (err) {
        if (!(err instanceof EsceaError)) {
          throw err;
        }
        logger.info(`Action test_connection: ${err.message}`);
        throw new ActionFailure(failureMessage(err, host));
      }
    }
    logger.info(`Action test_connection: ${lines.length} fireplace(s) answer`);
    return MESSAGES.testOk(lines);
  }
}
