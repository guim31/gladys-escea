// -----------------------------------------------------------------------------
// The 15-byte frames of the Escea LAN protocol, against the example of the
// specification and the frames of test/fixtures/escea/frames.json.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  COMMAND,
  EXPECTED,
  FAN_MODE,
  ProtocolError,
  decodeFrame,
  encodeCommand,
  fanModeOf,
  parseIAmAFire,
  parseStatus,
} from '../src/escea/protocol.js';

const frames = JSON.parse(
  await readFile(new URL('./fixtures/escea/frames.json', import.meta.url), 'utf8'),
);
const hex = (name) => Buffer.from(frames[name], 'hex');

test('STATUS_PLEASE is byte for byte the example of the specification', () => {
  assert.equal(
    encodeCommand(COMMAND.STATUS_PLEASE).toString('hex'),
    '473100000000000000000000003146',
  );
  assert.deepEqual(encodeCommand(COMMAND.STATUS_PLEASE), hex('status_please'));
});

test('every command is 15 bytes, framed G…F, with a valid CRC and an expected answer', () => {
  for (const id of Object.values(COMMAND)) {
    const bytes = encodeCommand(id, id === COMMAND.NEW_SET_TEMP ? 20 : undefined);
    assert.equal(bytes.length, 15);
    const decoded = decodeFrame(bytes);
    assert.equal(decoded.id, id);
    assert.ok(EXPECTED[id], `answer of 0x${id.toString(16)}`);
  }
  assert.deepEqual(encodeCommand(COMMAND.NEW_SET_TEMP, 22), hex('new_set_temp_22'));
  assert.equal(decodeFrame(hex('new_set_temp_22')).size, 1);
});

test('NEW_SET_TEMP takes whole degrees from 4 to 30 °C only', () => {
  for (const bad of [3, 31, 21.5, undefined, -1]) {
    assert.throws(() => encodeCommand(COMMAND.NEW_SET_TEMP, bad), ProtocolError, String(bad));
  }
  assert.throws(() => encodeCommand(0x99), ProtocolError);
});

test('the status answers decode', () => {
  assert.deepEqual(parseStatus(hex('status_off')), {
    on: false,
    fanBoost: false,
    flameEffect: false,
    targetTemperature: 21,
    roomTemperature: 18,
  });
  const flame = parseStatus(hex('status_on_flame_effect'));
  assert.equal(flame.on, true);
  assert.equal(fanModeOf(flame), FAN_MODE.FLAME_EFFECT);
  assert.equal(flame.targetTemperature, 22);
  const boost = parseStatus(hex('status_on_fan_boost_timers'));
  assert.equal(fanModeOf(boost), FAN_MODE.FAN_BOOST);
  assert.deepEqual([boost.targetTemperature, boost.roomTemperature], [30, 4]);
  assert.equal(fanModeOf(parseStatus(hex('status_off'))), FAN_MODE.AUTO);
});

test('I_AM_A_FIRE gives the serial number, even with the wrong data size some firmwares send', () => {
  assert.deepEqual(parseIAmAFire(hex('i_am_a_fire')), { serial: '123456' });
  assert.deepEqual(parseIAmAFire(hex('i_am_a_fire_bad_size')), { serial: '123456' });
  // The PIN is never part of the result.
  assert.ok(!JSON.stringify(parseIAmAFire(hex('i_am_a_fire'))).includes('9999'));
});

test('malformed frames are refused', () => {
  const good = hex('status_off');
  const broken = (change) => {
    const bytes = Buffer.from(good);
    change(bytes);
    return bytes;
  };
  assert.throws(() => decodeFrame(good.subarray(0, 14)), ProtocolError);
  assert.throws(() => decodeFrame(broken((b) => (b[0] = 0))), ProtocolError);
  assert.throws(() => decodeFrame(broken((b) => (b[14] = 0))), ProtocolError);
  assert.throws(() => decodeFrame(broken((b) => (b[13] += 1))), /CRC/);
  assert.throws(() => parseStatus(hex('power_on_ack')), ProtocolError);
  assert.throws(() => parseIAmAFire(hex('status_off')), ProtocolError);
  assert.throws(() => parseStatus(hex('i_am_a_fire')), ProtocolError);
});
