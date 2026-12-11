// -----------------------------------------------------------------------------
// One Gladys device per Escea fireplace, and its states.
//
// The device external id is built from the serial number the fireplace gives
// in its I_AM_A_FIRE answer: it does not change with the IP address. The
// feature keys below are FOREVER (Gladys keys the history, the scenes and the
// dashboards on them): add new ones, never rename.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CAT,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from './escea/protocol.js';
import { NAMES, pick } from './i18n.js';

/** Device type of the external id. */
export const DEVICE_TYPE = 'fireplace';

/** Feature keys (the suffix of the feature external ids). */
export const FEATURE = {
  FIRE: 'fire',
  TARGET_TEMPERATURE: 'target_temperature',
  ROOM_TEMPERATURE: 'room_temperature',
  FAN_BOOST: 'fan_boost',
  FLAME_EFFECT: 'flame_effect',
  ONLINE: 'online',
};

const sensor = (extra) => ({ read_only: true, has_feedback: false, keep_history: true, ...extra });
const command = (extra) => ({ read_only: false, has_feedback: true, keep_history: true, ...extra });

export function deviceIds(gladys, serial) {
  return gladys.externalIds(DEVICE_TYPE, serial);
}

/** "Escea 123456". */
export function defaultName(serial) {
  return `Escea ${serial}`;
}

/** The name the user gave the fireplace in Gladys, else the default one. */
export function displayName(gladys, serial) {
  const id = deviceIds(gladys, serial).device;
  const device = (gladys.devices ?? []).find((d) => d.external_id === id);
  return typeof device?.name === 'string' && device.name.trim() !== ''
    ? device.name
    : defaultName(serial);
}

/**
 * The device of a fireplace.
 * @param {object} gladys
 * @param {{ serial: string, host: string }} fireplace
 * @param {{ language: string, poll_interval: string }} config
 */
export function buildDevice(gladys, fireplace, config) {
  const ids = deviceIds(gladys, fireplace.serial);
  const names = pick(NAMES, config.language);
  const feature = (key, definition) => ({
    name: names[key],
    external_id: ids.feature(key),
    ...definition,
  });
  const binaryCommand = (key) =>
    feature(key, command({ category: CAT.SWITCH, type: TYPES.SWITCH.BINARY, min: 0, max: 1 }));

  return {
    name: defaultName(fireplace.serial),
    external_id: ids.device,
    model: 'Escea',
    should_poll: true,
    poll_frequency: Number(config.poll_interval) * 1000,
    params: [
      { name: 'SERIAL', value: fireplace.serial },
      { name: 'IP_ADDRESS', value: fireplace.host },
    ],
    features: [
      // On/off. A switch, not a light: "turn on the lights" never lights it.
      binaryCommand(FEATURE.FIRE),
      feature(
        FEATURE.TARGET_TEMPERATURE,
        command({
          category: CAT.THERMOSTAT,
          type: TYPES.THERMOSTAT.TARGET_TEMPERATURE,
          unit: UNITS.CELSIUS,
          min: TEMPERATURE_MIN,
          max: TEMPERATURE_MAX,
        }),
      ),
      feature(
        FEATURE.ROOM_TEMPERATURE,
        sensor({
          category: CAT.TEMPERATURE_SENSOR,
          type: TYPES.SENSOR.DECIMAL,
          unit: UNITS.CELSIUS,
          min: 0,
          max: 60,
        }),
      ),
      binaryCommand(FEATURE.FAN_BOOST),
      binaryCommand(FEATURE.FLAME_EFFECT),
      feature(
        FEATURE.ONLINE,
        sensor({ category: CAT.INPUT, type: TYPES.INPUT.BINARY, min: 0, max: 1 }),
      ),
    ],
  };
}

/**
 * The states of a fireplace that answered.
 * @param {object} gladys
 * @param {{ serial: string, reading: object }} fireplace
 */
export function statesFor(gladys, fireplace) {
  const ids = deviceIds(gladys, fireplace.serial);
  const r = fireplace.reading;
  const state = (key, value) => ({ device_feature_external_id: ids.feature(key), state: value });
  return [
    state(FEATURE.FIRE, r.on ? 1 : 0),
    state(FEATURE.TARGET_TEMPERATURE, r.targetTemperature),
    state(FEATURE.ROOM_TEMPERATURE, r.roomTemperature),
    state(FEATURE.FAN_BOOST, r.fanBoost ? 1 : 0),
    state(FEATURE.FLAME_EFFECT, r.flameEffect ? 1 : 0),
    state(FEATURE.ONLINE, 1),
  ];
}

/** A fireplace that stopped answering: offline; the rest keeps its last value. */
export function offlineStates(gladys, fireplace) {
  return [
    {
      device_feature_external_id: deviceIds(gladys, fireplace.serial).feature(FEATURE.ONLINE),
      state: 0,
    },
  ];
}
