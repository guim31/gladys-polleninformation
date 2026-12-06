// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake Polleninformation API
// that follows its documentation (https://www.polleninformation.at/en/data-interface),
// a manual clock, a temporary /data, and the integration wired on top through
// registerHandlers. Nothing touches the network.
//
// test/fixtures/polleninformation:
//   - vienna-2026-08-17.json: a REAL answer of the service (Vienna, AT,
//     17/08/2026), recorded by Christian Kadluba in ckadluba/ha-polleninformation-at
//     (bruno/Get Polleninfo.yml, Apache-2.0): 18 pollens, the same load on the
//     4 days, allergy risk 8;
//   - munich-spring-synthetic.json: a synthetic answer in the same shape for
//     Germany, with loads that change from day to day (a birch peak tomorrow);
//   - errors.json: the documented wrong-key body `{ error: "invalid api key" }`,
//     an assumed rate-limit body and an assumed empty answer (a country
//     without data answers an empty pollen list).
// -----------------------------------------------------------------------------

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { Store } from '../../src/store.js';

process.env.LOG_LEVEL ??= 'silent';
process.env.TZ = 'Europe/Vienna';

export const fixture = (name) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/polleninformation/${name}`, import.meta.url), 'utf8'),
  );

export const HOUR = 3600 * 1000;
// 09:30 in Vienna on the day of the real answer.
export const START = Date.parse('2026-08-17T07:30:00Z');

export const KEY = 'test-key-0123456789';
export const WIEN = 'Wien: 48.21, 16.37';
export const WIEN_ID = '48.21_16.37';
export const MUENCHEN = 'München: 48.14, 11.58, DE';
export const MUENCHEN_ID = '48.14_11.58';
export const LOCATIONS = `${WIEN}; ${MUENCHEN}`;

const errors = fixture('errors.json');

/**
 * Fake Polleninformation. `api.down`: 'network', a status (500, 429), or
 * false. `api.empty`: countries answered with an empty pollen list.
 */
export function createApi() {
  const api = {
    down: false,
    empty: new Set(['FR', 'IT']),
    requests: [],
    answers: { AT: fixture('vienna-2026-08-17.json'), DE: fixture('munich-spring-synthetic.json') },

    answer(url) {
      const query = url.searchParams;
      if (query.get('apikey') !== KEY) {
        // The documentation gives the body only: a 200 with an error.
        return { status: 200, body: errors.invalidKey };
      }
      const country = query.get('country');
      if (api.empty.has(country) || !api.answers[country]) {
        return { status: 200, body: errors.emptyCountry };
      }
      return { status: 200, body: structuredClone(api.answers[country]) };
    },

    async fetch(href, init = {}) {
      const url = new URL(href);
      api.requests.push({ url, headers: init.headers });
      if (api.down === 'network') {
        throw new TypeError('fetch failed');
      }
      if (api.down === 429) {
        return { status: 429, text: async () => JSON.stringify(errors.rateLimited) };
      }
      if (api.down) {
        return { status: api.down, text: async () => '<html>Bad Gateway</html>' };
      }
      const answer = api.answer(url);
      return { status: answer.status, text: async () => JSON.stringify(answer.body) };
    },
  };
  return api;
}

/** A manual clock. */
export function createClock(start = START) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

export const BASE_CONFIG = { api_key: KEY, locations: LOCATIONS };

/**
 * @param {object} [options]
 * @param {object} [options.config] raw integration config (merged over BASE_CONFIG)
 * @param {Array} [options.devices] devices already created in Gladys
 * @param {boolean} [options.timers] true: the monitor's own timer runs (mock it)
 */
export async function createWorld({
  config = {},
  devices = [],
  api = createApi(),
  connect = true,
  timers = false,
  clock = createClock(),
  dataDir = mkdtempSync(join(tmpdir(), 'gladys-polleninformation-')),
} = {}) {
  const gladys = createFakeGladys({ config: { ...BASE_CONFIG, ...config }, devices });
  const store = new Store(dataDir);
  const app = registerHandlers(gladys, { store, fetch: api.fetch, timers, now: clock.now });
  if (connect) {
    await gladys.connect();
    await app.ready;
  }
  return { gladys, fake: gladys.fake, app, monitor: app.monitor, api, clock, store, dataDir };
}

/** The device published for a location id, from the last discovery list. */
export const discovered = (world, id) =>
  world.fake.discoveredDevices.find((device) => device.external_id.endsWith(`:location:${id}`));

/** Create the device of a location in Gladys, as the user would. */
export async function create(world, id) {
  const device = discovered(world, id);
  if (!device) {
    throw new Error(`${id} is not in the discovered devices`);
  }
  await world.fake.deviceCreated(device);
  return device;
}

/** External id of one feature of a device. */
export const featureId = (device, key) =>
  device.features.find((feature) => feature.external_id.endsWith(`:${key}`))?.external_id;

/** Run one cycle, `minutes` later. */
export async function tick(world, minutes = 5) {
  world.clock.advance(minutes * 60 * 1000);
  await world.monitor.runCycle();
}

/** Capture the integration's log lines at `level` and above. */
export function captureLogs(t, level = 'info') {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  const lines = [];
  const record = (...args) => {
    const text = args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(' ');
    const match = /^\[[^\]]+\] \[(\w+)\]/.exec(text);
    lines.push({ level: match ? match[1].toLowerCase() : 'raw', text });
  };
  t.mock.method(console, 'log', record);
  t.mock.method(console, 'error', record);
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  return lines;
}
