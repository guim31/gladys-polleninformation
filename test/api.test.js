// -----------------------------------------------------------------------------
// The client of the Polleninformation API, against the real answer recorded for
// Vienna and the documented error body: what is parsed, how each failure is
// told apart, and that the key never leaks into a message.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENDPOINT, PollenClient, USER_AGENT, parseForecast } from '../src/api.js';
import { KEY, createApi, fixture } from './helpers/world.js';

const query = { key: KEY, lat: 48.21, lon: 16.37, country: 'AT', language: 'de' };

/** A fetch answering one fixed response. */
const answering = (status, body) => async () => ({
  status,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});

async function failure(promise) {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  assert.fail('the request should have failed');
}

test('the real Vienna answer: 18 pollens over 4 days, the allergy risk and its hours', () => {
  const forecast = parseForecast(fixture('vienna-2026-08-17.json'));
  assert.equal(forecast.pollens.length, 18);
  assert.deepEqual(forecast.pollens[0], {
    id: '23',
    title: 'Pilzsporen (Alternaria)',
    loads: [3, 3, 3, 3],
  });
  assert.deepEqual(forecast.pollens.find((pollen) => pollen.id === '2').loads, [0, 0, 0, 0]);
  assert.deepEqual(forecast.risk, [8, 8, 8, 8]);
  assert.equal(forecast.hourly.length, 4);
  assert.equal(forecast.hourly[0].length, 24);
  assert.equal(forecast.hourly[0][3], 8);
});

test('odd values are clamped to the scales, broken entries skipped', () => {
  const forecast = parseForecast({
    contamination: [
      { poll_id: 5, poll_title: 'Gräser', contamination_1: 7, contamination_2: '2.4' },
      { poll_id: 5, poll_title: 'Duplicate', contamination_1: 1 },
      { poll_id: 'x', contamination_1: 1 },
      { poll_title: '()' },
      { poll_id: 9, contamination_1: null },
    ],
    allergyrisk: { error: 'upstream failure' },
    allergyrisk_hourly: { allergyrisk_hourly_1: [12, -1, 'n/a'] },
  });
  assert.deepEqual(forecast.pollens, [{ id: '5', title: 'Gräser', loads: [4, 2, null, null] }]);
  assert.deepEqual(forecast.risk, [null, null, null, null]);
  assert.deepEqual(forecast.hourly[0], [10, 0, null]);
});

test('the request follows the documentation: GET, query parameters, a User-Agent', async () => {
  const api = createApi();
  const forecast = await new PollenClient({ fetch: api.fetch }).forecast(query);
  assert.equal(forecast.pollens.length, 18);
  const { url, headers } = api.requests[0];
  assert.equal(`${url.origin}${url.pathname}`, ENDPOINT);
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    country: 'AT',
    lang: 'de',
    latitude: '48.21',
    longitude: '16.37',
    apikey: KEY,
  });
  assert.equal(headers['User-Agent'], USER_AGENT);
});

test('a wrong key, with a 200 (documented body) or a 401/403: kind "key"', async () => {
  const api = createApi();
  const err = await failure(
    new PollenClient({ fetch: api.fetch }).forecast({ ...query, key: 'no' }),
  );
  assert.equal(err.kind, 'key');
  for (const status of [401, 403]) {
    const denied = await failure(
      new PollenClient({ fetch: answering(status, 'Unauthorized') }).forecast(query),
    );
    assert.equal(denied.kind, 'key', String(status));
  }
});

test('too many requests, by status or by message: kind "quota"', async () => {
  for (const [status, body] of [
    [429, 'Too Many Requests'],
    [200, fixture('errors.json').rateLimited],
  ]) {
    const err = await failure(new PollenClient({ fetch: answering(status, body) }).forecast(query));
    assert.equal(err.kind, 'quota', String(status));
  }
});

test('a country without data: kind "nodata"', async () => {
  const api = createApi();
  const err = await failure(
    new PollenClient({ fetch: api.fetch }).forecast({ ...query, country: 'FR' }),
  );
  assert.equal(err.kind, 'nodata');
});

test('outages: network, timeout, 5xx, an answer that is not JSON', async () => {
  const cases = [
    async () => {
      throw new TypeError('fetch failed');
    },
    async () => {
      throw Object.assign(new Error('aborted'), { name: 'TimeoutError' });
    },
    answering(502, '<html>Bad Gateway</html>'),
    answering(200, '<html>maintenance</html>'),
  ];
  for (const fetch of cases) {
    const err = await failure(new PollenClient({ fetch }).forecast(query));
    assert.equal(err.kind, 'outage', err.message);
    assert.doesNotMatch(err.message, new RegExp(KEY));
  }
  const other = await failure(new PollenClient({ fetch: answering(400, 'Bad') }).forecast(query));
  assert.equal(other.kind, 'request');
});
