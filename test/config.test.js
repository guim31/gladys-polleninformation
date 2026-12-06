// -----------------------------------------------------------------------------
// The configuration as the user types it: the locations field, the pollens,
// the bounded selects.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LOCATIONS, normalizeConfig, parseLocations } from '../src/config.js';

test('locations: name, a country per location, duplicates once', () => {
  const { locations, invalid } = parseLocations(
    'Wien: 48.2082, 16.3738\nGraz = 47.07, 15.44 ;München: 48.14, 11.58, de; Wien bis: 48.21, 16.37',
    'AT',
  );
  assert.deepEqual(locations, [
    { id: '48.21_16.37', name: 'Wien', lat: 48.21, lon: 16.37, country: 'AT' },
    { id: '47.07_15.44', name: 'Graz', lat: 47.07, lon: 15.44, country: 'AT' },
    { id: '48.14_11.58', name: 'München', lat: 48.14, lon: 11.58, country: 'DE' },
  ]);
  assert.deepEqual(invalid, []);
});

test('locations not understood, or beyond the limit, are reported', () => {
  const many = Array.from({ length: MAX_LOCATIONS + 1 }, (_, i) => `P${i}: 47.${i}, 13.0`);
  const { locations, invalid } = parseLocations(
    `Nowhere; Pole: 91, 0; Mars: 1, 2, XX; ${many.join('; ')}`,
  );
  assert.equal(locations.length, MAX_LOCATIONS);
  assert.deepEqual(invalid.slice(0, 3), ['Nowhere', 'Pole: 91, 0', 'Mars: 1, 2, XX']);
  assert.match(invalid[3], /\(> 3\)$/);
});

test('defaults, and unknown values fall back to them', () => {
  const config = normalizeConfig({
    api_key: ' key ',
    country: 'xx',
    pollens: ['2', '999', '2', 5],
    forecast_days: '9',
    refresh_hours: '1',
    language: 'it',
  });
  assert.equal(config.apiKey, 'key');
  assert.equal(config.country, 'AT');
  assert.deepEqual(config.pollens, ['2', '5']);
  assert.equal(config.forecastDays, 2);
  assert.equal(config.refreshHours, 4, 'never under 3 hours');
  assert.equal(config.language, 'fr');
  assert.equal(normalizeConfig({ country: 'de' }).country, 'DE');
  assert.deepEqual(normalizeConfig(null).locations, []);
});
