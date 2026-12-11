// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The manifest is validated by the store indexer, but nothing there can know
// which handlers the code actually registers — these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ACTIONS } from '../src/app.js';
import { DEFAULT_CONFIG, LANGUAGES, POLL_INTERVALS } from '../src/config.js';
import { FIREPLACE_COMMANDS, SCENE_TRIGGER_KEYS, WIDGET_KEY } from '../src/hub.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { HIDEABLE, buildContent } from '../src/widgets.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

const keysOf = (list) => (list ?? []).map((entry) => entry.key);

const allFields = [
  ...(manifest.config_schema ?? []),
  ...[
    ...(manifest.actions ?? []),
    ...(manifest.scene_triggers ?? []),
    ...(manifest.scene_actions ?? []),
  ].flatMap((item) => item.fields ?? []),
  ...(manifest.widgets ?? []).flatMap((widget) => widget.settings ?? []),
];

test('identity: name, image, climate category, local transport', () => {
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.name, 'Escea');
  assert.deepEqual(manifest.categories, ['climate']);
  // UDP on the local network only, no cloud.
  assert.deepEqual(manifest.transports, ['local']);
  assert.equal(manifest.docker_image, `ghcr.io/guim31/gladys-escea:${manifest.version}`);
  assert.equal(
    manifest.cover_image,
    'https://raw.githubusercontent.com/guim31/gladys-escea/main/cover.png',
  );
});

test('Gladys 5.2.0 at least: the widget setpoint button opens a form (#3168)', () => {
  const content = buildContent({
    fireplace: {
      serial: 'x',
      online: true,
      reading: { on: true, fanBoost: false, flameEffect: false, targetTemperature: 21 },
    },
    deviceExternalId: 'ext:test:fireplace:x',
    language: 'en',
    controls: true,
  });
  assert.equal(content.components.filter((c) => c.action?.fields).length, 1);
  assert.equal(manifest.gladys_version, '>=5.2.0');
});

test('the manifest version is the package version, and the image is tagged with it', () => {
  assert.equal(manifest.version, pkg.version, 'manifest version must match package.json');
  assert.ok(manifest.docker_image.endsWith(`:${manifest.version}`));
});

test('every manifest action has a handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.actions), ACTIONS);
  // An action applies no default and cannot fill a secret (Gladys#3154, #3155).
  for (const action of manifest.actions) {
    for (const field of action.fields ?? []) {
      assert.notEqual(field.type, 'secret');
    }
  }
});

test('scene actions, scene triggers and widgets match the code', () => {
  assert.deepEqual(keysOf(manifest.scene_actions).sort(), Object.keys(SCENE_ACTIONS).sort());
  assert.deepEqual(keysOf(manifest.scene_triggers), SCENE_TRIGGER_KEYS);
  assert.deepEqual(keysOf(manifest.widgets), [WIDGET_KEY]);

  const command = manifest.scene_actions[0].fields.find((f) => f.key === 'command');
  assert.deepEqual(
    command.options.map((o) => o.value),
    FIREPLACE_COMMANDS,
  );
  assert.deepEqual(keysOf(manifest.scene_actions[0].fields), [
    'fireplace',
    'command',
    'target_temperature',
  ]);
  assert.deepEqual(keysOf(manifest.widgets[0].settings), ['device', 'hide']);
  const hide = manifest.widgets[0].settings.find((s) => s.key === 'hide');
  assert.deepEqual(
    hide.options.map((o) => o.value),
    HIDEABLE,
  );

  // The event data the hub sends: device, then the variables.
  const [reached] = manifest.scene_triggers;
  assert.deepEqual(keysOf(reached.fields), ['device']);
  assert.deepEqual(keysOf(reached.variables), [
    'fireplace',
    'room_temperature',
    'target_temperature',
  ]);
});

test('config_schema defaults stay consistent with DEFAULT_CONFIG', () => {
  const stored = manifest.config_schema.filter((f) => f.type !== 'section');
  assert.deepEqual(stored.map((f) => f.key).sort(), Object.keys(DEFAULT_CONFIG).sort());
  for (const field of stored) {
    if (field.default !== undefined) {
      assert.equal(DEFAULT_CONFIG[field.key], field.default, field.key);
    }
  }
  const language = manifest.config_schema.find((f) => f.key === 'language');
  assert.deepEqual(
    language.options.map((o) => o.value),
    LANGUAGES,
  );
  assert.equal(language.default, 'fr');
  const interval = manifest.config_schema.find((f) => f.key === 'poll_interval');
  assert.deepEqual(
    interval.options.map((o) => o.value),
    POLL_INTERVALS,
  );
  // Commands stay off until the user allows them.
  assert.equal(manifest.config_schema.find((f) => f.key === 'allow_control').default, false);
});

test('mediated discovery: an active broadcast on the Escea port only', () => {
  assert.deepEqual(manifest.network_discovery, [{ type: 'udp-active-broadcast', ports: [3300] }]);
});

test('section fields are purely presentational', () => {
  const sections = manifest.config_schema.filter((f) => f.type === 'section');
  assert.ok(sections.length > 0);
  for (const section of sections) {
    assert.equal(section.required, undefined);
    assert.equal(section.default, undefined);
    assert.equal(section.placeholder, undefined);
    assert.ok(!(section.key in DEFAULT_CONFIG));
    for (const link of section.links ?? []) {
      assert.match(link.url, /^https:\/\//);
    }
  }
});

test('dynamic selects declare the devices source and no static options', () => {
  const dynamic = allFields.filter((f) => f.source !== undefined);
  assert.equal(dynamic.length, 3);
  for (const field of dynamic) {
    assert.equal(field.source, 'devices');
    assert.equal(field.options, undefined);
  }
});

test('the catalog description holds 10 to 100 characters per language', () => {
  for (const [lang, text] of Object.entries(manifest.description)) {
    assert.ok(text.length >= 10 && text.length <= 100, `description.${lang}: ${text.length}`);
  }
});

test('placeholders are multi-language objects, with documentation addresses only', () => {
  const withPlaceholder = allFields.filter((f) => f.placeholder !== undefined);
  assert.ok(withPlaceholder.length > 0);
  for (const field of withPlaceholder) {
    assert.equal(typeof field.placeholder, 'object');
    for (const text of Object.values(field.placeholder)) {
      // The repository is public: example addresses come from 192.0.2.0/24.
      for (const ip of text.match(/\d+\.\d+\.\d+\.\d+/g) ?? []) {
        assert.match(ip, /^192\.0\.2\./, `${field.key}: ${ip}`);
      }
    }
  }
});
