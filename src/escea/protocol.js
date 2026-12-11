// -----------------------------------------------------------------------------
// The Escea fireplace LAN protocol (Kamahi Electronics specification 0.3,
// 11 March 2014), pure functions only.
//
// Every command and every answer is one UDP datagram of 15 bytes, on port
// 3300:
//
//   0x47 'G' | id | data size | 10 data bytes | CRC | 0x46 'F'
//
// The CRC is the sum of bytes 2 to 13 (id, size and data), modulo 256.
// -----------------------------------------------------------------------------

export const PORT = 3300;
export const FRAME_LENGTH = 15;
const START = 0x47;
const END = 0x46;
const DATA_START = 3;
const CRC = 13;

/** Commands (remote → fireplace). */
export const COMMAND = {
  STATUS_PLEASE: 0x31,
  POWER_ON: 0x39,
  POWER_OFF: 0x3a,
  SEARCH_FOR_FIRES: 0x50,
  FAN_BOOST_ON: 0x37,
  FAN_BOOST_OFF: 0x38,
  FLAME_EFFECT_ON: 0x56,
  FLAME_EFFECT_OFF: 0x55,
  NEW_SET_TEMP: 0x57,
};

/** Answers (fireplace → remote). */
export const RESPONSE = {
  STATUS: 0x80,
  POWER_ON_ACK: 0x8d,
  POWER_OFF_ACK: 0x8f,
  FAN_BOOST_ON_ACK: 0x89,
  FAN_BOOST_OFF_ACK: 0x8b,
  FLAME_EFFECT_ON_ACK: 0x61,
  FLAME_EFFECT_OFF_ACK: 0x60,
  NEW_SET_TEMP_ACK: 0x66,
  I_AM_A_FIRE: 0x90,
};

/** The answer each command expects. */
export const EXPECTED = {
  [COMMAND.STATUS_PLEASE]: RESPONSE.STATUS,
  [COMMAND.POWER_ON]: RESPONSE.POWER_ON_ACK,
  [COMMAND.POWER_OFF]: RESPONSE.POWER_OFF_ACK,
  [COMMAND.SEARCH_FOR_FIRES]: RESPONSE.I_AM_A_FIRE,
  [COMMAND.FAN_BOOST_ON]: RESPONSE.FAN_BOOST_ON_ACK,
  [COMMAND.FAN_BOOST_OFF]: RESPONSE.FAN_BOOST_OFF_ACK,
  [COMMAND.FLAME_EFFECT_ON]: RESPONSE.FLAME_EFFECT_ON_ACK,
  [COMMAND.FLAME_EFFECT_OFF]: RESPONSE.FLAME_EFFECT_OFF_ACK,
  [COMMAND.NEW_SET_TEMP]: RESPONSE.NEW_SET_TEMP_ACK,
};

/** Desired temperature: whole degrees, "3 < °C < 31" in the specification. */
export const TEMPERATURE_MIN = 4;
export const TEMPERATURE_MAX = 30;

export class ProtocolError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProtocolError';
  }
}

function crcOf(frame) {
  let sum = 0;
  for (let i = 1; i < CRC; i += 1) {
    sum += frame[i];
  }
  return sum % 256;
}

/**
 * The 15 bytes of a command.
 * @param {number} id one of COMMAND
 * @param {number} [temperature] for NEW_SET_TEMP only, whole degrees
 */
export function encodeCommand(id, temperature) {
  if (!Object.values(COMMAND).includes(id)) {
    throw new ProtocolError(`unknown command 0x${Number(id).toString(16)}`);
  }
  const frame = Buffer.alloc(FRAME_LENGTH);
  frame[0] = START;
  frame[1] = id;
  if (id === COMMAND.NEW_SET_TEMP) {
    if (
      !Number.isInteger(temperature) ||
      temperature < TEMPERATURE_MIN ||
      temperature > TEMPERATURE_MAX
    ) {
      throw new ProtocolError(`temperature ${temperature} out of range`);
    }
    frame[2] = 1;
    frame[DATA_START] = temperature;
  }
  frame[CRC] = crcOf(frame);
  frame[FRAME_LENGTH - 1] = END;
  return frame;
}

/**
 * Decode an answer of the fireplace (or, for the fake fireplace of the
 * tests, a command). Throws ProtocolError on anything malformed.
 * @param {Buffer} frame
 * @returns {{ id: number, size: number, data: Buffer }}
 */
export function decodeFrame(frame) {
  if (!Buffer.isBuffer(frame) || frame.length !== FRAME_LENGTH) {
    throw new ProtocolError(`frame of ${frame?.length ?? 0} bytes, expected ${FRAME_LENGTH}`);
  }
  if (frame[0] !== START || frame[FRAME_LENGTH - 1] !== END) {
    throw new ProtocolError('bad start or end byte');
  }
  if (frame[CRC] !== crcOf(frame)) {
    throw new ProtocolError(`bad CRC ${frame[CRC]}, expected ${crcOf(frame)}`);
  }
  return {
    id: frame[1],
    size: frame[2],
    data: frame.subarray(DATA_START, CRC),
  };
}

/**
 * The STATUS answer.
 * @returns {{ on: boolean, fanBoost: boolean, flameEffect: boolean, targetTemperature: number, roomTemperature: number }}
 */
export function parseStatus(frame) {
  const { id, size, data } = decodeFrame(frame);
  if (id !== RESPONSE.STATUS || size !== 6) {
    throw new ProtocolError(`not a status answer (id 0x${id.toString(16)}, size ${size})`);
  }
  return {
    on: data[1] !== 0,
    fanBoost: data[2] !== 0,
    flameEffect: data[3] !== 0,
    targetTemperature: data[4],
    roomTemperature: data[5],
  };
}

/**
 * The I_AM_A_FIRE answer: the serial number (4 bytes, big endian). The PIN
 * that follows is never read: it is not needed, and must not be stored.
 * Some firmwares send a wrong data size here (pescea logs it and goes on):
 * the size is not checked.
 * @returns {{ serial: string }}
 */
export function parseIAmAFire(frame) {
  const { id, data } = decodeFrame(frame);
  if (id !== RESPONSE.I_AM_A_FIRE) {
    throw new ProtocolError(`not an I_AM_A_FIRE answer (id 0x${id.toString(16)})`);
  }
  const serial = data.readUInt32BE(0);
  if (serial === 0) {
    throw new ProtocolError('serial number 0');
  }
  return { serial: String(serial) };
}

/** The fan mode, from the two flags (pescea's order: boost first). */
export const FAN_MODE = { AUTO: 'auto', FAN_BOOST: 'fan_boost', FLAME_EFFECT: 'flame_effect' };

export function fanModeOf(reading) {
  if (reading.fanBoost) {
    return FAN_MODE.FAN_BOOST;
  }
  if (reading.flameEffect) {
    return FAN_MODE.FLAME_EFFECT;
  }
  return FAN_MODE.AUTO;
}
