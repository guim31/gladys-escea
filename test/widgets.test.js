// -----------------------------------------------------------------------------
// The "escea" dashboard widget: valid content within the core's budget, tiles
// bound to features that exist, buttons only when allowed, actions green on
// success and red on failure.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { WIDGET_ACTION, WIDGET_KEY, boundFeatureIds } from '../src/widgets.js';
import { createWorld } from './helpers/world.js';

async function content(world, { language = 'en', hide } = {}) {
  const settings = { device: world.deviceId, ...(hide ? { hide } : {}) };
  const ack = await world.fake.widgetGet(WIDGET_KEY, { settings, language });
  assert.equal(ack.success, true);
  return ack.data.content;
}

function checkBudget(world, c) {
  validateWidgetContent(c);
  assert.ok(c.components.length <= 8, `${c.components.length} components`);
  assert.ok(c.components.filter((x) => x.type === 'text').length <= 2);
  const known = new Set(world.fake.discoveredDevices[0].features.map((f) => f.external_id));
  for (const id of boundFeatureIds(c)) {
    assert.ok(known.has(id), `${id} is not a feature of the device`);
  }
  const keys = c.components.filter((x) => x.action).map((x) => x.action.key);
  assert.equal(new Set(keys).size, keys.length, 'action keys are unique');
}

const buttonKeys = (c) => c.components.filter((x) => x.type === 'button').map((b) => b.action.key);

test('off: tiles, status, on/off and the setpoint form; no fan buttons', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const c = await content(world, { language: 'fr' });
  checkBudget(world, c);
  const status = c.components.find((x) => x.type === 'status');
  assert.deepEqual(
    status.items.map((i) => i.value),
    ['Éteint', 'Automatique'],
  );
  assert.deepEqual(buttonKeys(c), [
    WIDGET_ACTION.TURN_ON,
    WIDGET_ACTION.TURN_OFF,
    WIDGET_ACTION.SET_TEMPERATURE,
  ]);
  const buttons = c.components.filter((x) => x.type === 'button');
  assert.equal(buttons[1].icon, 'check-circle', 'off: marked by the icon');
  assert.ok(buttons[0].action.confirm && buttons[1].action.confirm, 'a gas fire asks first');
  assert.ok(buttons.every((b) => b.style === 'secondary'));
  assert.equal(buttons[2].action.fields[0].default, 21);
});

test('on: 8 components with the fan toggles; toggling twice comes back to automatic', async (t) => {
  const world = await createWorld({ before: (fire) => (fire.state.on = true) });
  t.after(() => world.stop());
  const c = await content(world);
  checkBudget(world, c);
  assert.equal(c.components.length, 8);
  const settings = { settings: { device: world.deviceId } };
  const boost = await world.fake.widgetAction(WIDGET_KEY, WIDGET_ACTION.FAN_BOOST, {}, settings);
  assert.equal(boost.success, true);
  assert.equal(world.fire.state.fanBoost, true);
  const marked = (await content(world)).components.find(
    (x) => x.action?.key === WIDGET_ACTION.FAN_BOOST,
  );
  assert.equal(marked.icon, 'check-circle');
  await world.fake.widgetAction(WIDGET_KEY, WIDGET_ACTION.FAN_BOOST, {}, settings);
  assert.equal(world.fire.state.fanBoost, false);
  const flame = await world.fake.widgetAction(WIDGET_KEY, WIDGET_ACTION.FLAME_EFFECT, {}, settings);
  assert.equal(flame.success, true);
  assert.equal(world.fire.state.flameEffect, true);
});

test('hide removes each block; no buttons without "Allow commands"', async (t) => {
  const world = await createWorld({ before: (fire) => (fire.state.on = true) });
  t.after(() => world.stop());
  const hidden = await content(world, {
    hide: ['status', 'on_off_buttons', 'setpoint_button', 'fan_buttons'],
  });
  assert.deepEqual(
    hidden.components.map((x) => x.type),
    ['value', 'value'],
  );
  await world.fake.configUpdated({ ...world.gladys.config, allow_control: false });
  assert.deepEqual(buttonKeys(await content(world)), []);
});

test('unreachable fireplace: the status says so; actions in red', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  world.fire.mute = true;
  await world.hub.cycle({ force: true });
  await world.hub.cycle({ force: true });
  const c = await content(world, { language: 'es' });
  checkBudget(world, c);
  assert.equal(c.components.find((x) => x.type === 'status').items[0].value, 'Inaccesible');
  const settings = { settings: { device: world.deviceId } };
  const ack = await world.fake.widgetAction(WIDGET_KEY, WIDGET_ACTION.TURN_ON, {}, settings);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /ne répond pas/);
  const noValue = await world.fake.widgetAction(
    WIDGET_KEY,
    WIDGET_ACTION.SET_TEMPERATURE,
    {},
    settings,
  );
  assert.equal(noValue.success, false);
});

test('the setpoint form sets the target temperature', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const ack = await world.fake.widgetAction(
    WIDGET_KEY,
    WIDGET_ACTION.SET_TEMPERATURE,
    {},
    { settings: { device: world.deviceId }, values: { celsius: 25 } },
  );
  assert.equal(ack.success, true);
  assert.equal(world.fire.state.targetTemperature, 25);
});

test('without a device, or an unknown one: a short text', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const none = await world.fake.widgetGet(WIDGET_KEY, { settings: {}, language: 'de' });
  assert.match(none.data.content.components[0].text, /Escea-Kamin/);
  const unknown = await world.fake.widgetGet(WIDGET_KEY, {
    settings: { device: 'ext:x:fireplace:9' },
    language: 'fr',
  });
  assert.match(unknown.data.content.components[0].text, /inconnu/);
});
