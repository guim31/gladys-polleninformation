// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The manifest is validated by the store indexer, but nothing there can know
// which handlers the code actually registers — these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ACTIONS, SCENE_ACTIONS } from '../src/app.js';
import {
  COUNTRIES,
  DEFAULT_CONFIG,
  FORECAST_DAYS,
  LANGUAGES,
  REFRESH_HOURS,
} from '../src/config.js';
import { TRIGGERS, TRIGGER_DAYS, TRIGGER_LEVELS, WIDGET_KEY } from '../src/monitor.js';
import { POLLEN_IDS } from '../src/pollens.js';
import { WIDGETS } from '../src/widgets.js';
import { MUENCHEN_ID, create, createWorld } from './helpers/world.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

// Every list of form fields the manifest can declare (same field grammar).
const allFields = [
  ...(manifest.config_schema ?? []),
  ...[
    ...(manifest.actions ?? []),
    ...(manifest.scene_triggers ?? []),
    ...(manifest.scene_actions ?? []),
  ].flatMap((item) => item.fields ?? []),
  ...(manifest.widgets ?? []).flatMap((widget) => widget.settings ?? []),
];

// The handlers the integration actually registers on the SDK.
const { gladys: registered, app } = await createWorld({ connect: false });
await app.stop();
const handlerKeys = (prefix) =>
  Object.keys(registered.handlers)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length));

const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const optionValues = (field) => field.options.map((option) => option.value);
const field = (list, key) => list.find((entry) => entry.key === key);

test('identity: name, image, cover, cloud transport, categories, countries', () => {
  assert.equal(manifest.name, 'Polleninformation');
  assert.equal(manifest.type, 'device');
  assert.match(manifest.docker_image, /^ghcr\.io\/guim31\/gladys-polleninformation:/);
  assert.equal(
    manifest.cover_image,
    'https://raw.githubusercontent.com/guim31/gladys-polleninformation/main/cover.png',
  );
  assert.deepEqual(manifest.transports, ['cloud']);
  assert.deepEqual(manifest.categories, ['environment']);
  // The countries that answered with data: a subset of the accepted ones.
  assert.deepEqual(manifest.countries, ['AT', 'DE', 'CH', 'SE']);
  for (const country of manifest.countries) {
    assert.ok(COUNTRIES.includes(country), country);
  }
});

test('Gladys 5.3.0 at least: countries and keywords (and the 5.1 widgets and scenes)', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
});

test('every manifest action has a handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.actions), Object.values(ACTIONS));
  assert.deepEqual(handlerKeys('action:').sort(), Object.values(ACTIONS).sort());
});

test('every scene action has a handler, and its outputs are the declared ones', async (t) => {
  assert.deepEqual(keysOf(manifest.scene_actions), Object.values(SCENE_ACTIONS));
  assert.deepEqual(handlerKeys('sceneAction:'), Object.values(SCENE_ACTIONS));
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, MUENCHEN_ID);
  const action = field(manifest.scene_actions, SCENE_ACTIONS.GET_POLLEN_FORECAST);
  for (const day of [undefined, 'today', 'tomorrow']) {
    const ack = await world.fake.sceneAction(SCENE_ACTIONS.GET_POLLEN_FORECAST, {
      location: device.external_id,
      day,
    });
    assert.equal(ack.success, true, JSON.stringify(ack.error));
    assert.deepEqual(Object.keys(ack.data.outputs).sort(), keysOf(action.outputs).sort());
    for (const output of action.outputs) {
      assert.equal(typeof ack.data.outputs[output.key], output.type, output.key);
    }
  }
  assert.deepEqual(optionValues(field(action.fields, 'day')), TRIGGER_DAYS);
});

test('the scene trigger the monitor fires is declared, with its filters and variables', async (t) => {
  assert.deepEqual(keysOf(manifest.scene_triggers), Object.values(TRIGGERS));
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, MUENCHEN_ID);
  assert.ok(world.fake.sceneEvents.length > 0);
  const trigger = field(manifest.scene_triggers, TRIGGERS.POLLEN_LEVEL_REACHED);
  const declared = [...new Set([...keysOf(trigger.fields), ...keysOf(trigger.variables)])];
  for (const event of world.fake.sceneEvents) {
    assert.equal(event.key, TRIGGERS.POLLEN_LEVEL_REACHED);
    assert.deepEqual(Object.keys(event.data).sort(), declared.sort());
    assert.equal(event.data.location, device.external_id, 'the location filter is the device');
    for (const entry of trigger.fields.filter((f) => f.options)) {
      assert.ok(
        optionValues(entry).includes(event.data[entry.key]),
        `${entry.key}: ${event.data[entry.key]} is an option`,
      );
    }
    for (const variable of trigger.variables) {
      assert.equal(typeof event.data[variable.key], variable.type, variable.key);
    }
  }
  assert.deepEqual(optionValues(field(trigger.fields, 'level')), TRIGGER_LEVELS);
  assert.deepEqual(optionValues(field(trigger.fields, 'day')), TRIGGER_DAYS);
  assert.deepEqual(optionValues(field(trigger.fields, 'pollen')), POLLEN_IDS);
});

test('every widget has its handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.widgets), [WIDGET_KEY]);
  assert.deepEqual(Object.keys(WIDGETS), [WIDGET_KEY]);
  assert.deepEqual(handlerKeys('widget:'), [WIDGET_KEY]);
});

test('config_schema defaults and options are the ones of the code', () => {
  for (const entry of manifest.config_schema) {
    if (entry.default !== undefined) {
      assert.deepEqual(DEFAULT_CONFIG[entry.key], entry.default, entry.key);
    }
  }
  assert.deepEqual(
    Object.keys(DEFAULT_CONFIG).sort(),
    manifest.config_schema
      .filter((entry) => entry.type !== 'section')
      .map((entry) => entry.key)
      .sort(),
  );
  const options = (key) => optionValues(field(manifest.config_schema, key));
  assert.deepEqual(options('language'), LANGUAGES);
  assert.deepEqual(options('country'), COUNTRIES);
  assert.deepEqual(options('pollens'), POLLEN_IDS);
  assert.deepEqual(options('forecast_days'), FORECAST_DAYS);
  assert.deepEqual(options('refresh_hours'), REFRESH_HOURS);
  assert.ok(
    REFRESH_HOURS.every((hours) => Number(hours) >= 3),
    'never under 3 hours',
  );
  assert.equal(field(manifest.config_schema, 'api_key').type, 'secret');
});

test('number fields: integer minimum and default (the form has no step)', () => {
  for (const entry of manifest.config_schema.filter((e) => e.type === 'number')) {
    assert.ok(Number.isInteger(entry.min), entry.key);
    assert.ok(Number.isInteger(entry.default), entry.key);
  }
});

test('section fields are purely presentational', () => {
  for (const section of manifest.config_schema.filter((entry) => entry.type === 'section')) {
    assert.equal(section.required, undefined);
    assert.equal(section.default, undefined);
    for (const link of section.links ?? []) {
      assert.match(link.url, /^https:\/\//);
    }
  }
});

test('dynamic selects declare the devices source and no static options', () => {
  const dynamic = allFields.filter((entry) => entry.source !== undefined);
  assert.equal(dynamic.length, 3);
  for (const entry of dynamic) {
    assert.equal(entry.source, 'devices');
    assert.equal(entry.options, undefined, entry.key);
  }
});

test('actions: no secret field, no default, no required field (the core applies no default)', () => {
  // GladysAssistant/Gladys#3154 and #3155.
  for (const action of manifest.actions) {
    for (const entry of action.fields ?? []) {
      assert.notEqual(entry.type, 'secret', `${action.key}.${entry.key}`);
      assert.equal(entry.default, undefined, `${action.key}.${entry.key}`);
      assert.notEqual(entry.required, true, `${action.key}.${entry.key}`);
    }
  }
});

test('the manifest version is the package version, and the image is tagged with it', () => {
  assert.equal(manifest.version, pkg.version);
  assert.ok(manifest.docker_image.endsWith(`:${manifest.version}`));
});

test('the catalog description holds 10 to 100 characters per language', () => {
  for (const [lang, text] of Object.entries(manifest.description)) {
    assert.ok(text.length >= 10 && text.length <= 100, `description.${lang}: ${text.length}`);
  }
});
