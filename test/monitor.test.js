// -----------------------------------------------------------------------------
// The monitor end to end, against the SDK's fake Gladys and the fake API:
// requests and their cadence, states, the day change, failures and the
// connection status, the scene trigger, the actions and the widget.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import {
  KEY,
  MUENCHEN_ID,
  WIEN_ID,
  create,
  createApi,
  createWorld,
  discovered,
  featureId,
  tick,
} from './helpers/world.js';

const requestsFor = (world, country) =>
  world.api.requests.filter((request) => request.url.searchParams.get('country') === country)
    .length;

test('one request per location at the start: the Discover tab gets the pollen lists', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  assert.equal(world.api.requests.length, 2);
  assert.equal(discovered(world, WIEN_ID).name, 'Pollens — Wien');
  assert.equal(discovered(world, WIEN_ID).features.length, 18 * 2 + 3);
  assert.equal(discovered(world, MUENCHEN_ID).model, 'Polleninformation · DE');
  assert.equal(world.api.requests[0].url.searchParams.get('lang'), 'fr');
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('creating a device publishes its states at once, and the widget is nudged', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, MUENCHEN_ID);
  assert.equal(world.api.requests.length, 2, 'the stored forecast is used');
  const state = (key) => world.fake.lastState(featureId(device, key));
  assert.equal(state('risk_d0'), 6);
  assert.equal(state('risk_d1'), 9);
  assert.equal(state('pollen_2_d0'), 3);
  assert.equal(state('pollen_2_d1'), 4);
  assert.equal(state('pollen_1_d0'), 0);
  assert.equal(state('dominant'), 'Bouleau');
  assert.ok(world.fake.widgetRefreshes.includes('pollen_forecast'));
});

test('the container refreshes the forecasts itself, without onPoll, every interval', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const world = await createWorld({ timers: true });
  t.after(() => world.app.stop());
  await create(world, MUENCHEN_ID);
  const poll = t.mock.method(world.monitor, 'poll');
  for (let i = 0; i < 12 * 4; i += 1) {
    world.clock.advance(5 * 60 * 1000);
    t.mock.timers.tick(5 * 60 * 1000);
    await world.monitor.cycling;
  }
  // 4 hours later: asked again; Wien (not created) never again.
  assert.equal(requestsFor(world, 'DE'), 2);
  assert.equal(requestsFor(world, 'AT'), 1);
  assert.equal(poll.mock.callCount(), 0);
});

test('after midnight, yesterday’s "tomorrow" is today’s value until the next request', async (t) => {
  const world = await createWorld({ config: { refresh_hours: '12' } });
  t.after(() => world.app.stop());
  const device = await create(world, MUENCHEN_ID);
  const state = (key) => world.fake.lastState(featureId(device, key));
  world.api.down = 'network';
  // 09:30 → 00:30 the next day, the service unreachable.
  await tick(world, 15 * 60);
  assert.equal(state('pollen_2_d0'), 4);
  assert.equal(state('pollen_2_d1'), 2);
  assert.equal(state('risk_d0'), 9);
  assert.equal(state('dominant'), 'Bouleau');
});

test('a forecast older than its four days publishes nothing more', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, MUENCHEN_ID);
  world.api.down = 500;
  await tick(world, 5 * 24 * 60);
  const published = world.fake.states.length;
  await tick(world, 5);
  assert.equal(world.monitor.view(MUENCHEN_ID), null);
  assert.equal(world.fake.states.length, published);
});

test('the pollens followed: only theirs on the device, the dominant and the triggers', async (t) => {
  const world = await createWorld({ config: { pollens: ['4', '5'] } });
  t.after(() => world.app.stop());
  const device = await create(world, MUENCHEN_ID);
  assert.deepEqual(
    device.features.map((feature) => feature.external_id.split(':').pop()),
    ['risk_d0', 'risk_d1', 'dominant', 'pollen_4_d0', 'pollen_4_d1', 'pollen_5_d0', 'pollen_5_d1'],
  );
  assert.equal(world.fake.lastState(featureId(device, 'dominant')), 'Frêne');
  assert.deepEqual([...new Set(world.fake.sceneEvents.map((event) => event.data.pollen))].sort(), [
    '4',
    '5',
  ]);
});

test('a new day of the season: the Discover tab follows the new pollen list', async (t) => {
  const world = await createWorld({ config: { refresh_hours: '3' } });
  t.after(() => world.app.stop());
  await create(world, MUENCHEN_ID);
  world.api.answers.DE.contamination.push({
    poll_id: 291,
    poll_title: 'Roggen (Secale)',
    contamination_1: 1,
    contamination_2: 1,
    contamination_3: 0,
    contamination_4: 0,
  });
  await tick(world, 3 * 60);
  assert.ok(featureId(discovered(world, MUENCHEN_ID), 'pollen_291_d0'));
});

test('the scene trigger: each level once per date and day, tomorrow then today', async (t) => {
  const world = await createWorld({ config: { refresh_hours: '3' } });
  t.after(() => world.app.stop());
  const device = await create(world, MUENCHEN_ID);
  const birch = (day) =>
    world.fake.sceneEvents
      .filter((event) => event.data.pollen === '2' && event.data.day === day)
      .map((event) => event.data.level);
  assert.deepEqual(birch('today'), ['1', '2', '3']);
  assert.deepEqual(birch('tomorrow'), ['1', '2', '3', '4']);
  const event = world.fake.sceneEvents.find(
    (e) => e.data.pollen === '2' && e.data.day === 'tomorrow' && e.data.level === '4',
  );
  assert.equal(event.data.location, device.external_id);
  assert.equal(event.data.load, 4);
  assert.equal(
    event.data.summary,
    'Pollens — München : charge pollinique très forte pour Bouleau (4/4) demain.',
  );
  // The same forecast again: nothing new.
  const count = world.fake.sceneEvents.length;
  await tick(world, 3 * 60);
  assert.equal(world.fake.sceneEvents.length, count);
  // The next day (the service unreachable), yesterday's "tomorrow" is today:
  // the levels 1 to 4 of the new date.
  world.api.down = 'network';
  await tick(world, 13 * 60);
  assert.deepEqual(birch('today'), ['1', '2', '3', '1', '2', '3', '4']);
});

test('the memory of the trigger survives a restart', async (t) => {
  const first = await createWorld();
  await create(first, MUENCHEN_ID);
  const device = first.fake.devices.find((d) => d.external_id.endsWith(MUENCHEN_ID));
  await first.app.stop();
  assert.ok(first.fake.sceneEvents.length > 0);
  const second = await createWorld({ dataDir: first.dataDir, devices: [device] });
  t.after(() => second.app.stop());
  assert.equal(second.fake.sceneEvents.length, 0);
  assert.equal(second.api.requests.length, 0, 'the stored forecasts are used');
});

test('a wrong key: status, no retry until the configuration changes', async (t) => {
  const world = await createWorld({ config: { api_key: 'wrong' } });
  t.after(() => world.app.stop());
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.fr, /refuse la clé/);
  assert.equal(world.api.requests.length, 1);
  await tick(world, 24 * 60);
  assert.equal(world.api.requests.length, 1);
  await world.fake.configUpdated({ api_key: KEY, locations: 'Wien: 48.21, 16.37' });
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(world.fake.discoveredDevices.length, 1);
});

test('429: one hour without request, then back', async (t) => {
  const world = await createWorld({ config: { api_key: KEY } });
  t.after(() => world.app.stop());
  await create(world, WIEN_ID);
  world.api.down = 429;
  await tick(world, 4 * 60);
  const after429 = world.api.requests.length;
  assert.match(world.fake.connectionStatus.message.en, /too often/);
  await tick(world, 30);
  assert.equal(world.api.requests.length, after429, 'nothing during the hour');
  world.api.down = false;
  await tick(world, 35);
  assert.equal(world.api.requests.length, after429 + 1);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('no key, no location, unknown locations, a country without data: said in the status', async (t) => {
  const cases = [
    [{ api_key: '' }, 'noKey', /clé d’API Polleninformation/],
    [{ locations: '' }, 'noLocations', /Aucun lieu/],
    [{ locations: 'Wien 48.21 16.37' }, 'invalidLocations', /Wien 48\.21 16\.37/],
    [{ locations: 'Paris: 48.86, 2.35, FR' }, 'noData', /Paris/],
  ];
  for (const [config, , pattern] of cases) {
    const world = await createWorld({ config });
    t.after(() => world.app.stop());
    assert.match(world.fake.connectionStatus.message.fr, pattern, JSON.stringify(config));
  }
});

test('"Check the key": green on success, red with the reason otherwise', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ok = await world.fake.action('check_key');
  assert.equal(ok.success, true);
  assert.match(ok.data.fr ?? JSON.stringify(ok.data), /18 pollens reçus pour Wien/);

  world.api.down = 429;
  const quota = await world.fake.action('check_key');
  assert.equal(quota.success, false);
  assert.match(quota.error.fr, /trop fréquentes/);
  world.api.down = false;

  for (const [config, pattern] of [
    [{ api_key: 'wrong' }, /refuse cette clé/],
    [{ api_key: '' }, /Aucune clé/],
    [{ locations: '' }, /Aucun lieu/],
    [{ locations: 'Roma: 41.9, 12.5, IT' }, /Pas de données polliniques pour Roma/],
  ]) {
    await world.fake.configUpdated({ api_key: KEY, locations: 'Wien: 48.21, 16.37', ...config });
    const ack = await world.fake.action('check_key');
    assert.equal(ack.success, false, JSON.stringify(config));
    assert.match(ack.error.fr, pattern);
    assert.ok(ack.error.de && ack.error.es && ack.error.en);
  }
});

test('the scene action: outputs on success, red for a location not followed or not known', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, MUENCHEN_ID);
  const ack = await world.fake.sceneAction('get_pollen_forecast', {
    location: device.external_id,
    day: 'tomorrow',
  });
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, {
    location_name: 'Pollens — München',
    allergy_risk: 9,
    max_load: 4,
    dominant_pollen: 'Bouleau',
    summary:
      'Pollens — München, demain : risque allergique 9/10. Pollens : Bouleau 4/4, Frêne 2/4, Graminées 1/4, Alternaria 1/4.',
  });
  const unknown = await world.fake.sceneAction('get_pollen_forecast', {
    location: discovered(world, WIEN_ID).external_id,
  });
  assert.equal(unknown.success, false, 'Wien is not created');
  assert.match(unknown.error.fr, /n’est pas un lieu suivi/);
});

test('the widget: valid in four languages, the name given in Gladys, the hidden blocks', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const empty = await world.fake.widgetGet('pollen_forecast', { language: 'de' });
  assert.match(empty.data.content.components[0].text, /Noch kein Ort/);
  const device = await create(world, MUENCHEN_ID);
  const riskId = featureId(device, 'risk_d0');
  for (const language of ['en', 'fr', 'de', 'es']) {
    for (const settings of [{}, { show_chart: false, show_link: false }]) {
      const ack = await world.fake.widgetGet('pollen_forecast', { language, settings });
      const content = ack.data.content;
      assert.deepEqual(validateWidgetContent(content), [], language);
      const components = content.components;
      assert.ok(components.length <= 8);
      assert.ok(components.filter((c) => c.type === 'text').length <= 2);
      assert.ok(
        components.some((c) => c.device_feature === riskId),
        'bound to a real feature',
      );
      const types = components.map((c) => c.type);
      assert.equal(types.includes('chart'), settings.show_chart !== false);
      assert.equal(types.includes('button'), settings.show_link !== false);
    }
  }
  const de = await world.fake.widgetGet('pollen_forecast', { language: 'de' });
  const status = de.data.content.components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Birke', 'Hoch 3/4 · morgen 4/4'],
      ['Esche', 'Mäßig 2/4 · morgen 2/4'],
      ['Gräser', 'Gering 1/4 · morgen 1/4'],
    ],
  );
  await world.fake.deviceUpdated({ ...device, name: 'Garten' });
  const renamed = await world.fake.widgetGet('pollen_forecast', { language: 'en' });
  assert.equal(renamed.data.content.components[0].text, 'Garten');
  const gone = await world.fake.widgetGet('pollen_forecast', {
    settings: { location: discovered(world, WIEN_ID).external_id },
  });
  assert.match(gone.data.content.components[0].text, /no longer followed/);
});

test('an outage pauses every location for 15 minutes, not one request per tick', async (t) => {
  const world = await createWorld({ config: { refresh_hours: '3' } });
  t.after(() => world.app.stop());
  await create(world, WIEN_ID);
  await create(world, MUENCHEN_ID);
  world.api.down = 'network';
  await tick(world, 3 * 60);
  const first = world.api.requests.length;
  for (let i = 0; i < 2; i += 1) {
    await tick(world, 5);
  }
  assert.equal(world.api.requests.length, first, 'nothing during the pause');
  assert.equal(world.fake.connectionStatus.connected, false);
  world.api.down = false;
  await tick(world, 5);
  assert.equal(world.api.requests.length, first + 2);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('a long dominant pollen name still fits the value tile', async (t) => {
  const api = createApi();
  api.answers.DE.contamination.unshift({
    poll_id: 326,
    poll_title: 'Edelkastanie (Castanea)',
    contamination_1: 4,
    contamination_2: 4,
    contamination_3: 4,
    contamination_4: 4,
  });
  const world = await createWorld({ api });
  t.after(() => world.app.stop());
  await create(world, MUENCHEN_ID);
  const ack = await world.fake.widgetGet('pollen_forecast', { language: 'en' });
  assert.deepEqual(validateWidgetContent(ack.data.content), []);
  const tile = ack.data.content.components.find((c) => c.icon === 'feather' && c.type === 'value');
  assert.equal(tile.value, 'Sweet chest…');
});

test('a refused request: its own status, cleared by the next success', async (t) => {
  const world = await createWorld({ config: { refresh_hours: '3' } });
  t.after(() => world.app.stop());
  await create(world, WIEN_ID);
  world.api.down = 400;
  await tick(world, 3 * 60);
  assert.match(world.fake.connectionStatus.message.en, /refuses the request for Wien/);
  world.api.down = false;
  await tick(world, 12 * 60);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});
