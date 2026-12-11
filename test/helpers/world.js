// -----------------------------------------------------------------------------
// A test world: a fake Escea fireplace on 127.0.0.1, the SDK's fake Gladys,
// and the very same wiring as index.js (src/app.js). The integration's own
// logs are silent unless LOG_LEVEL is set (LOG_LEVEL=debug npm test).
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { createClient } from '../../src/escea/client.js';
import { SERIAL, startFakeEscea } from './fakeEscea.js';

process.env.LOG_LEVEL ??= 'silent';

/**
 * @param {object} [options]
 * @param {object} [options.config] extra config values
 * @param {boolean} [options.create] add the discovered fireplaces to Gladys
 * @param {boolean} [options.timers]
 * @param {object[]} [options.devices] devices already created in Gladys
 * @param {object} [options.scanResults] raw scan results of the fake Gladys
 * @param {() => number} [options.now]
 * @param {(fire: object) => void} [options.before] change the fake before connecting
 */
export async function createWorld({
  config = {},
  create = true,
  timers = false,
  devices = [],
  scanResults = {},
  now,
  before = () => {},
} = {}) {
  const fire = await startFakeEscea();
  await before(fire);
  const gladys = createFakeGladys({
    config: { addresses: '127.0.0.1', allow_control: true, ...config },
    devices,
    scanResults,
  });
  const client = createClient({ localPort: 0, remotePort: fire.port, timeoutMs: 150 });
  const hub = registerHandlers(gladys, { client, timers, now });
  await gladys.connect();
  if (create) {
    for (const device of gladys.fake.discoveredDevices) {
      await gladys.fake.deviceCreated(device);
    }
  }
  return {
    gladys,
    hub,
    fire,
    client,
    fake: gladys.fake,
    deviceId: gladys.externalIds('fireplace', SERIAL).device,
    featureId: (key) => gladys.externalIds('fireplace', SERIAL).feature(key),
    async stop() {
      hub.stop();
      await gladys.disconnect();
      await fire.close();
    },
  };
}

/** The last state Gladys received for a feature key. */
export function lastState(world, key) {
  return world.fake.lastState(world.featureId(key));
}

/** Capture the log lines (console, as the SDK logger writes) at a level. */
export function captureLogs(t, level = 'info') {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  const lines = [];
  const record = (...args) => lines.push(args.map(String).join(' '));
  for (const method of ['log', 'error', 'warn', 'info', 'debug']) {
    t.mock.method(console, method, record);
  }
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  return lines;
}

/** Wait for a condition, without timers (tests may mock them). */
export async function waitFor(condition, what = 'condition', tries = 5000) {
  for (let i = 0; i < tries; i += 1) {
    if (await condition()) {
      return;
    }
    await new Promise((resolve) => setImmediate(resolve));
  }
  throw new Error(`timed out waiting for ${what}`);
}
