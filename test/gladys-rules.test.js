// -----------------------------------------------------------------------------
// Conformity with the Gladys core, on every device discovered: two locations
// (Austria, real answer; Germany, synthetic answer), 1 and 4 days of forecast,
// every pollen or a chosen few, in every feature-name language.
//
// The table (test/fixtures/gladys-feature-table.json) is extracted from the
// core code: a category/type couple missing there shows as "undefined" or
// without icon in Gladys, a poll frequency outside its list is a 400 on
// discovery, a feature without min/max is a 422 on "Add to Gladys".
// Do not loosen this test to make it pass: fix the integration.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LANGUAGES } from '../src/config.js';
import { createWorld } from './helpers/world.js';

const table = JSON.parse(
  await readFile(new URL('./fixtures/gladys-feature-table.json', import.meta.url), 'utf8'),
);

for (const language of LANGUAGES) {
  for (const days of ['1', '4']) {
    for (const pollens of [[], ['2', '5', '23']]) {
      test(`every discovered device follows the Gladys rules (${language}, ${days} day(s), pollens [${pollens}])`, async (t) => {
        const world = await createWorld({ config: { language, forecast_days: days, pollens } });
        t.after(() => world.app.stop());
        const devices = world.fake.discoveredDevices;
        assert.equal(devices.length, 2);
        // 18 pollens in Vienna, 8 in Munich; the 3 chosen ones exist in both.
        const counts = pollens.length === 0 ? [18, 8] : [3, 3];
        assert.deepEqual(
          devices.map((device) => device.features.length),
          counts.map((count) => (count + 1) * Number(days) + 1),
        );

        const deviceIds = new Set();
        for (const device of devices) {
          const where = device.name;
          assert.ok(!deviceIds.has(device.external_id), `${where}: duplicate device external_id`);
          deviceIds.add(device.external_id);

          // should_poll: true if and only if poll_frequency is provided, in ms.
          if (device.poll_frequency === undefined) {
            assert.notEqual(
              device.should_poll,
              true,
              `${where}: should_poll without poll_frequency`,
            );
          } else {
            assert.equal(device.should_poll, true, `${where}: poll_frequency without should_poll`);
            assert.ok(
              table.poll_frequencies_ms.includes(device.poll_frequency),
              `${where}: poll_frequency ${device.poll_frequency} is not one of ${table.poll_frequencies_ms}`,
            );
          }

          assert.ok(device.features.length > 0, `${where}: no feature`);
          const externalIds = new Set();
          const names = new Set();
          for (const feature of device.features) {
            const at = `${where} / ${feature.name}`;
            const pair = table.pairs[`${feature.category}/${feature.type}`];
            assert.ok(
              pair,
              `${at}: ${feature.category}/${feature.type} is not a couple Gladys knows`,
            );
            assert.ok(
              pair.label_en && pair.label_fr && pair.icon,
              `${at}: couple without label or icon`,
            );

            assert.equal(typeof feature.min, 'number', `${at}: min must be a number`);
            assert.equal(typeof feature.max, 'number', `${at}: max must be a number`);
            assert.ok(
              Number.isFinite(feature.min) && Number.isFinite(feature.max),
              `${at}: finite min/max`,
            );
            assert.ok(feature.min <= feature.max, `${at}: min > max`);
            assert.equal(typeof feature.read_only, 'boolean', `${at}: read_only must be a boolean`);
            assert.equal(
              typeof feature.has_feedback,
              'boolean',
              `${at}: has_feedback must be a boolean`,
            );
            if (feature.unit !== undefined) {
              assert.ok(table.units.includes(feature.unit), `${at}: unknown unit ${feature.unit}`);
              const allowed = table.units_by_category[feature.category];
              if (allowed) {
                assert.ok(
                  allowed.includes(feature.unit),
                  `${at}: ${feature.unit} not offered for ${feature.category}`,
                );
              }
            }

            assert.ok(!externalIds.has(feature.external_id), `${at}: duplicate external_id`);
            externalIds.add(feature.external_id);
            assert.ok(!names.has(feature.name), `${at}: duplicate feature name on the device`);
            names.add(feature.name);
          }
        }
      });
    }
  }
}
