// -----------------------------------------------------------------------------
// The integration end to end: the SDK's fake Gladys, the wiring of src/app.js
// and a fake fireplace answering on a real UDP socket (test/helpers).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEATURE } from '../src/devices.js';
import { createClient } from '../src/escea/client.js';
import { BUSY_MS, SCENE_TRIGGER } from '../src/hub.js';
import { SERIAL, iAmAFire, startFakeEscea } from './helpers/fakeEscea.js';
import { captureLogs, createWorld, lastState, waitFor } from './helpers/world.js';

const featureOf = (device, key) => device.features.find((f) => f.external_id.endsWith(`:${key}`));

/** A clock the tests move by hand. */
function clock(start = 1_000_000) {
  const c = { t: start, now: () => c.t };
  return c;
}

test('a configured address becomes one device, keyed by the serial number', async (t) => {
  const world = await createWorld({ create: false });
  t.after(() => world.stop());
  const [device] = world.fake.discoveredDevices;
  assert.equal(device.external_id, world.deviceId);
  assert.equal(device.name, `Escea ${SERIAL}`);
  assert.deepEqual(device.params, [
    { name: 'SERIAL', value: SERIAL },
    { name: 'IP_ADDRESS', value: '127.0.0.1' },
  ]);
  assert.equal(device.should_poll, true);
  assert.equal(device.poll_frequency, 30000);
  assert.equal(featureOf(device, FEATURE.FIRE).name, 'Feu', 'French by default');
  assert.deepEqual(
    [
      featureOf(device, FEATURE.TARGET_TEMPERATURE).min,
      featureOf(device, FEATURE.TARGET_TEMPERATURE).max,
    ],
    [4, 30],
  );
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.deepEqual(world.fire.commands.slice(0, 2), ['SEARCH_FOR_FIRES', 'STATUS_PLEASE']);
});

test('a fireplace added to Gladys gets all its states at once, and the widget a nudge', async (t) => {
  const world = await createWorld({ create: false });
  t.after(() => world.stop());
  assert.equal(world.fake.states.length, 0, 'nothing sent for a device Gladys does not have');
  const refreshes = world.fake.widgetRefreshes.length;
  await world.fake.deviceCreated(world.fake.discoveredDevices[0]);
  const s = (key) => lastState(world, key);
  assert.deepEqual(
    [s(FEATURE.FIRE), s(FEATURE.TARGET_TEMPERATURE), s(FEATURE.ROOM_TEMPERATURE)],
    [0, 21, 18],
  );
  assert.deepEqual([s(FEATURE.FAN_BOOST), s(FEATURE.FLAME_EFFECT), s(FEATURE.ONLINE)], [0, 0, 1]);
  assert.ok(world.fake.widgetRefreshes.length > refreshes);
});

test('the states refresh on the integration timer, without any onPoll from Gladys', async (t) => {
  const c = clock();
  const world = await createWorld({ timers: true, now: c.now, config: { poll_interval: '10' } });
  t.after(() => world.stop());
  t.mock.timers.enable({ apis: ['setTimeout'] });
  world.hub.schedule();
  world.fire.state.roomTemperature = 20;
  c.t += 10000;
  t.mock.timers.tick(10000);
  await waitFor(() => lastState(world, FEATURE.ROOM_TEMPERATURE) === 20, 'the new temperature');
  assert.equal(world.fake.wsMessages.filter((m) => m.type === 'poll').length, 0);
});

test("the core's onPoll is a fallback: skipped right after the timer, read when stale", async (t) => {
  const c = clock();
  const world = await createWorld({ now: c.now });
  t.after(() => world.stop());
  const device = world.fake.discoveredDevices[0];
  const reads = () => world.fire.commands.filter((x) => x === 'STATUS_PLEASE').length;
  const before = reads();
  c.t += 10000;
  assert.equal((await world.fake.poll(device)).success, true);
  assert.equal(reads(), before, 'read 10 s ago: skipped');
  c.t += 20000;
  await world.fake.poll(device);
  assert.equal(reads(), before + 1, 'read 30 s ago: read now');
});

test('only the changes are published', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const count = world.fake.states.length;
  await world.hub.poll({ force: true });
  assert.equal(world.fake.states.length, count, 'nothing changed: nothing sent');
  world.fire.state.roomTemperature = 19;
  await world.hub.poll({ force: true });
  assert.equal(world.fake.states.length, count + 1);
});

test('a lost datagram is tolerated; a power cut is forgiven once, then offline, then back', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  world.fire.dropNext = 1;
  await world.hub.poll({ force: true });
  assert.equal(lastState(world, FEATURE.ONLINE), 1, 'a lost datagram is one tolerated miss');
  await world.hub.poll({ force: true });

  world.fire.mute = true;
  await world.hub.cycle({ force: true });
  assert.equal(lastState(world, FEATURE.ONLINE), 1, 'first miss forgiven');
  await world.hub.cycle({ force: true });
  assert.equal(lastState(world, FEATURE.ONLINE), 0);
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.fr, /127\.0\.0\.1 ne répond pas/);

  world.fire.mute = false;
  world.fire.commands.length = 0;
  await world.hub.cycle({ force: true });
  assert.equal(lastState(world, FEATURE.ONLINE), 1);
  assert.deepEqual(world.fire.commands, ['SEARCH_FOR_FIRES', 'STATUS_PLEASE'], 'identified again');
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('garbage and answers from elsewhere are ignored', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  world.fire.noise = true;
  world.fire.state.roomTemperature = 23;
  await world.hub.poll({ force: true });
  assert.equal(lastState(world, FEATURE.ROOM_TEMPERATURE), 23);
});

test('a cycle writes nothing at info level', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const lines = captureLogs(t, 'info');
  world.fire.state.roomTemperature = 22;
  await world.hub.cycle({ force: true });
  await world.hub.cycle({ force: true });
  assert.deepEqual(lines, []);
});

test('commands are refused in red while "Allow commands" is off', async (t) => {
  const world = await createWorld({ config: { allow_control: false } });
  t.after(() => world.stop());
  const device = world.fake.discoveredDevices[0];
  const ack = await world.fake.setValue(device, featureOf(device, FEATURE.FIRE), 1);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Autoriser les commandes/);
  assert.ok(!world.fire.commands.includes('POWER_ON'));
});

test('turning on: sent, shown at once, then 66 s busy; turning off is still sent', async (t) => {
  const c = clock();
  const world = await createWorld({ now: c.now });
  t.after(() => world.stop());
  const device = world.fake.discoveredDevices[0];
  const on = await world.fake.setValue(device, featureOf(device, FEATURE.FIRE), 1);
  assert.equal(on.success, true);
  assert.equal(world.fire.state.on, true);
  assert.equal(lastState(world, FEATURE.FIRE), 1);

  const reads = world.fire.commands.filter((x) => x === 'STATUS_PLEASE').length;
  await world.hub.poll({ force: true });
  assert.equal(
    world.fire.commands.filter((x) => x === 'STATUS_PLEASE').length,
    reads,
    'not read while busy',
  );

  c.t += 10000;
  const temp = await world.fake.setValue(device, featureOf(device, FEATURE.TARGET_TEMPERATURE), 24);
  assert.equal(temp.success, false);
  assert.match(temp.error.en, /try again in 56 s/);

  const off = await world.fake.setValue(device, featureOf(device, FEATURE.FIRE), 0);
  assert.equal(off.success, true, 'a turn-off is never held back');
  assert.equal(world.fire.state.on, false);

  c.t += BUSY_MS;
  const later = await world.fake.setValue(
    device,
    featureOf(device, FEATURE.TARGET_TEMPERATURE),
    24,
  );
  assert.equal(later.success, true);
  assert.equal(world.fire.state.targetTemperature, 24);
});

test('target temperature: rounded to the degree, 4 to 30 °C, a comma accepted', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const set = (value) => world.hub.setTemperature(world.deviceId, value);
  await set('22,4');
  assert.equal(world.fire.state.targetTemperature, 22);
  assert.equal(lastState(world, FEATURE.TARGET_TEMPERATURE), 22);
  for (const bad of [3, 31, 'abc', '']) {
    await assert.rejects(set(bad), (err) => /4 à 30 °C/.test(err.message.fr), String(bad));
  }
});

test('fan boost and flame effect exclude each other; refused while the fire is off', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const device = world.fake.discoveredDevices[0];
  const off = await world.fake.setValue(device, featureOf(device, FEATURE.FAN_BOOST), 1);
  assert.equal(off.success, false);
  assert.match(off.error.fr, /éteint : allumez-le d'abord/);
  assert.equal(world.fire.state.on, false, 'the fireplace was not lit by the fan command');

  world.fire.state.on = true;
  world.fire.state.flameEffect = true;
  await world.hub.poll({ force: true });
  const sent = () => world.fire.commands.filter((x) => x !== 'STATUS_PLEASE');
  world.fire.commands.length = 0;
  const boost = await world.fake.setValue(device, featureOf(device, FEATURE.FAN_BOOST), 1);
  assert.equal(boost.success, true);
  assert.deepEqual(sent(), ['FLAME_EFFECT_OFF', 'FAN_BOOST_ON']);
  assert.equal(lastState(world, FEATURE.FAN_BOOST), 1);
  assert.equal(lastState(world, FEATURE.FLAME_EFFECT), 0);

  world.fire.commands.length = 0;
  await world.fake.setValue(device, featureOf(device, FEATURE.FLAME_EFFECT), 1);
  assert.deepEqual(sent(), ['FAN_BOOST_OFF', 'FLAME_EFFECT_ON']);
  world.fire.commands.length = 0;
  await world.fake.setValue(device, featureOf(device, FEATURE.FLAME_EFFECT), 0);
  assert.deepEqual(sent(), ['FLAME_EFFECT_OFF'], 'the fan boost is left alone');
  assert.deepEqual([world.fire.state.fanBoost, world.fire.state.flameEffect], [false, false]);
});

test('a command the fireplace does not acknowledge says it may still apply', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const device = world.fake.discoveredDevices[0];
  world.fire.mute = true;
  const ack = await world.fake.setValue(device, featureOf(device, FEATURE.TARGET_TEMPERATURE), 25);
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /did not confirm the command/);
  const ro = await world.fake.setValue(device, featureOf(device, FEATURE.ROOM_TEMPERATURE), 25);
  assert.equal(ro.success, false);
});

test('scene action: on at a target temperature, off ignoring the temperature, red otherwise', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const on = await world.fake.sceneAction('fireplace_command', {
    fireplace: world.deviceId,
    command: 'turn_on',
    target_temperature: 23,
  });
  assert.equal(on.success, true);
  assert.deepEqual([world.fire.state.on, world.fire.state.targetTemperature], [true, 23]);
  const off = await world.fake.sceneAction('fireplace_command', {
    fireplace: world.deviceId,
    command: 'turn_off',
    target_temperature: 99,
  });
  assert.equal(off.success, true);
  assert.equal(world.fire.state.on, false);
  const unknown = await world.fake.sceneAction('fireplace_command', {
    fireplace: 'ext:other:fireplace:1',
    command: 'turn_on',
  });
  assert.equal(unknown.success, false);
  assert.match(unknown.error.fr, /inconnu/);
});

test('scene trigger: the room reaches the target while the fire is on, once', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  world.fire.state.on = true;
  world.fire.state.roomTemperature = 19;
  await world.hub.poll({ force: true });
  world.fire.state.roomTemperature = 20;
  await world.hub.poll({ force: true });
  assert.equal(world.fake.sceneEvents.length, 0);
  world.fire.state.roomTemperature = 21;
  await world.hub.poll({ force: true });
  world.fire.state.roomTemperature = 22;
  await world.hub.poll({ force: true });
  assert.equal(world.fake.sceneEvents.length, 1);
  const [event] = world.fake.sceneEvents;
  assert.equal(event.key, SCENE_TRIGGER.TARGET_REACHED);
  assert.deepEqual(event.data, {
    device: world.deviceId,
    fireplace: `Escea ${SERIAL}`,
    room_temperature: 21,
    target_temperature: 21,
  });
});

test('test_connection: green with the serial number, red when nothing answers', async (t) => {
  const world = await createWorld({ config: { language: 'en' } });
  t.after(() => world.stop());
  const ok = await world.fake.action('test_connection');
  assert.equal(ok.success, true);
  assert.match(ok.data?.message?.fr ?? JSON.stringify(ok), /123456/);
  world.fire.mute = true;
  const ko = await world.fake.action('test_connection');
  assert.equal(ko.success, false);
  assert.match(ko.error.fr, /ne répond pas/);
});

test('without address nor fireplace: not connected, and test_connection says what to do', async (t) => {
  const world = await createWorld({ config: { addresses: '' } });
  t.after(() => world.stop());
  assert.equal(world.fake.discoveredDevices.length, 0);
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.en, /Discover tab/);
  const ack = await world.fake.action('test_connection');
  assert.equal(ack.success, false);
  assert.match(ack.error.de, /Entdecken/);
});

test('an invalid address is reported, the valid ones still read', async (t) => {
  const world = await createWorld({ config: { addresses: '127.0.0.1, 300.1.2.3, http://x' } });
  t.after(() => world.stop());
  assert.equal(world.fake.discoveredDevices.length, 1);
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.en, /300\.1\.2\.3, http:\/\/x/);
});

test('the search of the Discover tab broadcasts SEARCH_FOR_FIRES through Gladys', async (t) => {
  const world = await createWorld({
    config: { addresses: '' },
    scanResults: {
      'udp-active-broadcast': [
        {
          source_ip: '127.0.0.1',
          source_port: 3300,
          payload_base64: iAmAFire(SERIAL).toString('base64'),
        },
        { source_ip: '127.0.0.9', source_port: 3300, payload_base64: 'bm9pc2U=' },
      ],
    },
  });
  t.after(() => world.stop());
  assert.equal(world.fake.discoveredDevices.length, 0);
  await world.fake.scanRequest();
  const [scan] = world.fake.scans;
  assert.equal(scan.type, 'udp-active-broadcast');
  assert.equal(scan.port, 3300);
  assert.equal(
    Buffer.from(scan.payload_base64, 'base64').toString('hex'),
    '475000000000000000000000005046',
  );
  assert.equal(world.fake.discoveredDevices.length, 1);
  assert.equal(world.fake.discoveredDevices[0].params[1].value, '127.0.0.1');
});

test('a fireplace added to Gladys is read at its saved address after a restart', async (t) => {
  const first = await createWorld();
  const created = first.gladys.devices.map((d) => structuredClone(d));
  await first.stop();
  // The fireplace is not at its saved address any more.
  for (const device of created) {
    device.params = device.params.map((p) =>
      p.name === 'IP_ADDRESS' ? { ...p, value: '127.0.0.3' } : p,
    );
  }
  const world = await createWorld({ config: { addresses: '' }, devices: created, create: false });
  t.after(() => world.stop());
  assert.equal(lastState(world, FEATURE.ONLINE), 0, 'offline, not silent');
  assert.equal(world.fake.discoveredDevices.length, 1, 'still offered with its saved address');
});

test('two fireplaces, and one that moves to the address of the other (DHCP)', async (t) => {
  const a = await startFakeEscea({ address: '127.0.0.1', serial: '111' });
  const b = await startFakeEscea({ address: '127.0.0.2', port: a.port, serial: '222' });
  const { createFakeGladys } = await import('@gladysassistant/integration-sdk/testing');
  const { registerHandlers } = await import('../src/app.js');
  const gladys = createFakeGladys({ config: { addresses: '127.0.0.1 127.0.0.2' } });
  const client = createClient({ localPort: 0, remotePort: a.port, timeoutMs: 150 });
  const hub = registerHandlers(gladys, { client, timers: false });
  t.after(async () => {
    hub.stop();
    await gladys.disconnect();
    await a.close();
    await b.close();
  });
  await gladys.connect();
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((d) => d.params.map((p) => p.value).join('@')),
    ['111@127.0.0.1', '222@127.0.0.2'],
  );
  // Swap: 222 now answers at 127.0.0.1, 111 nowhere.
  a.serial = '222';
  b.mute = true;
  hub.fireplaces.get('111').online = false;
  // 222 still seems online at its old address: taken there once it stopped answering.
  for (let i = 0; i < 3; i += 1) {
    await hub.cycle({ force: true });
  }
  const placed = gladys.fake.discoveredDevices.map((d) => d.params.map((p) => p.value).join('@'));
  assert.ok(placed.includes('222@127.0.0.1'), placed.join(' '));
});

test('turning off is always sent, even if the last read said off or the fireplace seems offline', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  // Lit at the remote since the last read: Gladys still believes it is off.
  world.fire.state.on = true;
  const off = await world.hub.turn(world.deviceId, false);
  assert.equal(off.en, 'Fireplace turned off.');
  assert.equal(world.fire.state.on, false);

  world.hub.fireplaces.get(SERIAL).busyUntil = 0; // the minute after turning off is over
  world.fire.mute = true;
  await world.hub.cycle({ force: true });
  await world.hub.cycle({ force: true });
  assert.equal(lastState(world, FEATURE.ONLINE), 0);
  world.fire.mute = false;
  world.fire.state.on = true;
  world.hub.fireplaces.get(SERIAL).busyUntil = 0;
  await world.hub.turn(world.deviceId, false);
  assert.equal(world.fire.state.on, false, 'tried although marked offline');
  world.hub.fireplaces.get(SERIAL).busyUntil = 0;
  await assert.rejects(
    world.hub.turn(world.deviceId, true),
    (err) => /does not answer/.test(err.message.en),
    'never turned on while offline',
  );
});

test('a fan command reads the fire first: turned off at the remote, it is refused', async (t) => {
  const world = await createWorld({ before: (fire) => (fire.state.on = true) });
  t.after(() => world.stop());
  world.fire.state.on = false; // since the last read
  await assert.rejects(world.hub.setFan(world.deviceId, FEATURE.FAN_BOOST, true), (err) =>
    /turn it on first/.test(err.message.en),
  );
  assert.equal(world.fire.state.on, false, 'not relit');
  assert.ok(!world.fire.commands.includes('FAN_BOOST_ON'));
  assert.equal(lastState(world, FEATURE.FIRE), 0, 'the fresh state is published');
});

test('a user command goes before the background reads waiting in line', async (t) => {
  const world = await createWorld({ config: { addresses: '127.0.0.1 127.0.0.4 127.0.0.5' } });
  t.after(() => world.stop());
  world.fire.commands.length = 0;
  const cycle = world.hub.cycle({ force: true });
  await new Promise((resolve) => setImmediate(resolve));
  await world.hub.setTemperature(world.deviceId, 25);
  await cycle;
  const order = world.fire.commands.filter((x) => x !== 'STATUS_PLEASE');
  assert.equal(order[0], 'NEW_SET_TEMP');
});

test('a command that cannot get the socket in time is not sent', async () => {
  const fire = await startFakeEscea();
  const client = createClient({ localPort: 0, remotePort: fire.port, timeoutMs: 200 });
  try {
    fire.mute = true;
    const slow = client.status('127.0.0.1').catch(() => {});
    await assert.rejects(client.command('127.0.0.1', 0x39, undefined, { maxWaitMs: 50 }), {
      kind: 'busy',
    });
    await slow;
    assert.ok(!fire.commands.includes('POWER_ON'));
  } finally {
    client.close();
    await fire.close();
  }
});

test('a read answered after a command is dropped, not published over it', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const fireplace = world.hub.fireplaces.get(SERIAL);
  fireplace.reads = 1;
  world.fire.state.roomTemperature = 25;
  const read = world.hub.readHost('127.0.0.1');
  fireplace.commands += 1; // a command went out meanwhile
  await read;
  assert.equal(lastState(world, FEATURE.ROOM_TEMPERATURE), 18);
});

test('the status forgets the old address of a fireplace that moved', async (t) => {
  const first = await createWorld();
  const created = first.gladys.devices.map((d) => structuredClone(d));
  await first.stop();
  for (const device of created) {
    device.params = device.params.map((p) =>
      p.name === 'IP_ADDRESS' ? { ...p, value: '127.0.0.3' } : p,
    );
  }
  const world = await createWorld({ devices: created, create: false });
  t.after(() => world.stop());
  await world.hub.cycle({ force: true });
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(world.fake.discoveredDevices[0].params[1].value, '127.0.0.1');
});

test('two fireplaces that both answer swap their addresses: each follows its serial', async (t) => {
  const a = await startFakeEscea({ address: '127.0.0.1', serial: '111' });
  const b = await startFakeEscea({ address: '127.0.0.2', port: a.port, serial: '222' });
  const { createFakeGladys } = await import('@gladysassistant/integration-sdk/testing');
  const { registerHandlers } = await import('../src/app.js');
  const gladys = createFakeGladys({ config: { addresses: '127.0.0.1 127.0.0.2' } });
  const client = createClient({ localPort: 0, remotePort: a.port, timeoutMs: 150 });
  const hub = registerHandlers(gladys, { client, timers: false });
  t.after(async () => {
    hub.stop();
    await gladys.disconnect();
    await a.close();
    await b.close();
  });
  await gladys.connect();
  a.serial = '222';
  a.state.roomTemperature = 25;
  b.serial = '111';
  for (let i = 0; i < 25; i += 1) {
    await hub.cycle({ force: true });
  }
  assert.equal(hub.fireplaces.get('111').host, '127.0.0.2');
  assert.equal(hub.fireplaces.get('222').host, '127.0.0.1');
  assert.equal(hub.fireplaces.get('222').reading.roomTemperature, 25);
  assert.equal(hub.fireplaces.get('111').reading.roomTemperature, 18);
  assert.ok(hub.fireplaces.get('111').online && hub.fireplaces.get('222').online);
});
