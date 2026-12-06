// -----------------------------------------------------------------------------
// The heart of the integration: the locations, their Polleninformation
// forecast, the states published to Gladys and the scene trigger.
//
// Requests: one per location every "refresh_hours" (3 to 12 hours; the
// service asks for about one every 4 hours and may block heavier use), only
// for the locations whose device exists in Gladys, plus a single one for a
// location not created yet (its pollen list feeds the Discover tab). The
// forecasts are kept in /data, so a restart costs nothing. A failure is tried
// again 15 minutes later; a 429, an hour later; a location without data, 12
// hours later; a refused key, never (until the configuration changes).
//
// Every 5 minutes (should_poll: false, the container's own timer): the states
// of the created devices (only the changed ones, plus a heartbeat every 12 h)
// and the scene events. The answer of a day is "today" on that day only: after
// midnight, yesterday's "tomorrow" becomes today's value, until the next
// request.
//
// Calm logs: nothing at info for a normal cycle; a failure that repeats is one
// line, plus one when it is over. Never the key.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { DAYS, PollenClient } from './api.js';
import {
  buildDevice,
  deviceName,
  featureKey,
  locationIdOf,
  locationIds,
  pollensOf,
} from './devices.js';
import {
  ACTION,
  ActionFailure,
  STATUS,
  dayWord,
  daysBetween,
  levelWord,
  localDay,
  render,
  sentence,
} from './messages.js';
import { pollenName } from './pollens.js';

const logger = createLogger({ name: 'polleninformation' });

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;

export const TRIGGERS = { POLLEN_LEVEL_REACHED: 'pollen_level_reached' };
// The days a trigger watches, and their filter values.
export const TRIGGER_DAYS = ['today', 'tomorrow'];
export const TRIGGER_LEVELS = ['1', '2', '3', '4'];
export const WIDGET_KEY = 'pollen_forecast';

export const DEFAULT_TIMINGS = {
  tickMs: 5 * MINUTE,
  retryMs: 15 * MINUTE,
  quotaMs: HOUR,
  noDataRetryMs: 12 * HOUR,
  heartbeatMs: 12 * HOUR,
};
const MAX_STRING = 1000;

const text = (value) => String(value ?? '').slice(0, MAX_STRING);

/** "2026-08-17" plus n days. */
export const addDays = (day, n) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export class Monitor {
  constructor({ gladys, store, fetch, timers = true, now = Date.now, timings = {} }) {
    this.gladys = gladys;
    this.store = store;
    this.dirty = false;
    this.started = false;
    this.api = new PollenClient({ fetch });
    // The "Check the key" action answers before the 30 s of its manifest timeout.
    this.checkApi = new PollenClient({ fetch, timeoutMs: 20000 });
    this.timers = timers;
    this.now = now;
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.config = null;
    this.data = { locations: {}, fired: [] };
    this.nextAttempt = new Map();
    this.failures = new Set();
    this.keyRefused = false;
    this.quotaUntil = 0;
    // An outage pauses every request (not one location after another).
    this.outageUntil = 0;
    this.devices = new Map();
    this.timer = null;
    this.cycling = null;
    this.pendingRun = null;
    this.pendingDiscover = false;
    this.stopped = false;
    this.lastStatus = null;
    this.lastWidgetRefresh = -Infinity;
  }

  // --- Lifecycle -----------------------------------------------------------------

  async start(config) {
    this.config = config;
    const saved = await this.store.load();
    if (saved.locations && typeof saved.locations === 'object') {
      this.data.locations = saved.locations;
    }
    if (Array.isArray(saved.fired)) {
      this.data.fired = saved.fired;
    }
    this.started = true;
    await this.loadDevices();
    await this.runCycle({ discover: true });
    logger.info(
      `Started: ${config.locations.length} location(s), every ${config.refreshHours} h, ` +
        `${config.forecastDays} day(s) of forecast`,
    );
    if (this.timers) {
      this.timer = setInterval(() => {
        this.runCycle().catch((err) => logger.error('Refresh cycle failed', err));
      }, this.timings.tickMs);
      this.timer.unref?.();
    }
  }

  stop() {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    return (this.cycling ?? Promise.resolve()).then(() => this.store.flush());
  }

  /** New configuration: the key, the locations, the pollens or the days may have changed. */
  async reconfigure(config) {
    if (!this.started) {
      await this.start(config);
      return;
    }
    // Any new configuration tries a refused key again.
    this.keyRefused = false;
    this.failures.delete('key');
    if (config.apiKey !== this.config.apiKey) {
      this.quotaUntil = 0;
      this.failures.delete('quota');
    }
    this.config = config;
    this.nextAttempt.clear();
    await this.runCycle({ discover: true });
    this.refreshWidget(true);
    logger.info(`Configuration updated: ${config.locations.length} location(s)`);
  }

  /** Gladys reconnected (restarted): publish everything again. */
  async resync(config) {
    if (!this.started) {
      await this.start(config);
      return;
    }
    this.config = config;
    await this.loadDevices();
    this.gladys.forgetPublishedStates?.();
    this.lastStatus = null;
    await this.runCycle({ discover: true });
    this.refreshWidget(true);
  }

  async loadDevices() {
    try {
      const devices = await this.gladys.getDevices();
      this.devices = new Map();
      for (const device of devices ?? []) {
        const id = locationIdOf(this.gladys, device.external_id);
        if (id) {
          this.devices.set(id, device);
        }
      }
      this.recovered('devices', 'The devices of Gladys are read again');
    } catch (err) {
      this.failed('devices', `Cannot read the devices of Gladys: ${err.message}`);
    }
  }

  async onDeviceCreated() {
    await this.loadDevices();
    // "Update" in Discovery: the SDK forgets nothing by itself, publish everything.
    this.gladys.forgetPublishedStates?.();
    await this.runCycle();
    this.refreshWidget(true);
  }

  async onDeviceDeleted() {
    await this.loadDevices();
    this.refreshWidget(true);
  }

  /** onPoll fallback (devices are published with should_poll: false). */
  async poll() {
    await this.runCycle();
  }

  // --- Locations -------------------------------------------------------------------------

  location(id) {
    return this.config?.locations.find((location) => location.id === id) ?? null;
  }

  /** The locations whose device exists in Gladys, in configuration order. */
  created() {
    return (this.config?.locations ?? []).filter((location) => this.devices.has(location.id));
  }

  /** The name of a location as the user named its device in Gladys. */
  nameOf(location) {
    return this.devices.get(location.id)?.name || deviceName(location, this.config.language);
  }

  // --- Requests ------------------------------------------------------------------------------

  blocked(now) {
    return !this.config.apiKey || this.keyRefused || this.quotaUntil > now;
  }

  /** Whether the stored forecast of a location was asked for its current settings. */
  matches(location, entry) {
    return (
      Boolean(entry?.forecast) &&
      entry.lat === location.lat &&
      entry.lon === location.lon &&
      entry.country === location.country
    );
  }

  async refreshLocation(location, now) {
    const entry = this.data.locations[location.id];
    // A new language does not ask again: only the titles of unknown pollens
    // depend on it, and they follow at the next refresh.
    const fresh = this.matches(location, entry);
    const due = this.devices.has(location.id)
      ? !fresh || now - entry.at >= this.config.refreshHours * HOUR
      : !fresh;
    if (
      !due ||
      (this.nextAttempt.get(location.id) ?? 0) > now ||
      this.outage ||
      this.outageUntil > now ||
      this.blocked(now)
    ) {
      return;
    }
    this.attempts += 1;
    try {
      const forecast = await this.api.forecast({
        key: this.config.apiKey,
        lat: location.lat,
        lon: location.lon,
        country: location.country,
        language: this.config.language,
      });
      const before = JSON.stringify(entry?.forecast?.pollens?.map((pollen) => pollen.id));
      this.data.locations[location.id] = {
        at: now,
        // The day of the answer, read after it: a request sent just before
        // midnight may come back after.
        day: localDay(this.now()),
        lat: location.lat,
        lon: location.lon,
        country: location.country,
        language: this.config.language,
        forecast,
      };
      if (JSON.stringify(forecast.pollens.map((pollen) => pollen.id)) !== before) {
        // Another pollen list: the Discover tab shows the new structure.
        this.pendingDiscover = true;
      }
      this.dirty = true;
      this.nextAttempt.delete(location.id);
      this.recovered(`nodata:${location.id}`, `${location.name}: pollen data again`);
      this.recovered(`request:${location.id}`, `${location.name}: request accepted again`);
      this.recovered('quota', 'Polleninformation accepts requests again');
      this.refreshWidget();
    } catch (err) {
      this.handleError(err, location, now);
    }
  }

  handleError(err, location, now) {
    switch (err.kind) {
      case 'key':
        this.keyRefused = true;
        this.failed('key', 'Polleninformation refuses the API key: check it in the configuration');
        break;
      case 'quota':
        this.quotaUntil = now + this.timings.quotaMs;
        this.failed('quota', `Polleninformation: ${err.message}, waiting an hour`);
        break;
      case 'nodata':
        this.nextAttempt.set(location.id, now + this.timings.noDataRetryMs);
        this.failures.delete(`request:${location.id}`);
        this.failed(`nodata:${location.id}`, `${location.name}: ${err.message}`);
        break;
      case 'request':
        this.nextAttempt.set(location.id, now + this.timings.noDataRetryMs);
        this.failures.delete(`nodata:${location.id}`);
        this.failed(`request:${location.id}`, `${location.name}: request refused, ${err.message}`);
        break;
      default:
        this.outageUntil = now + this.timings.retryMs;
        this.outage = err;
    }
  }

  // --- The cycle -------------------------------------------------------------------------------

  /** One refresh: forecasts due, discovery, states, scene events. Cycles never overlap. */
  runCycle(options = {}) {
    if (this.cycling) {
      if (options.discover) {
        this.pendingDiscover = true;
      }
      this.pendingRun ??= this.cycling.then(() => {
        this.pendingRun = null;
        return this.runCycle();
      });
      return this.pendingRun;
    }
    this.cycling = this.cycle(options).finally(() => {
      this.cycling = null;
    });
    return this.cycling;
  }

  async cycle({ discover = false } = {}) {
    if (this.stopped || !this.config) {
      return;
    }
    const now = this.now();
    this.outage = null;
    this.attempts = 0;
    if (this.failures.has('devices')) {
      await this.loadDevices();
    }
    for (const location of this.config.locations) {
      await this.refreshLocation(location, now);
    }
    if (this.outage) {
      this.failed('service', `Polleninformation unreachable: ${this.outage.message}`);
    } else if (this.attempts > 0 || this.outageUntil <= now) {
      // A success, or nothing left to retry (the location gone, or fresh).
      this.recovered('service', 'Polleninformation answers again');
    }
    if (this.quotaUntil <= now) {
      this.failures.delete('quota');
    }
    if (discover || this.pendingDiscover) {
      this.pendingDiscover = false;
      await this.publishDiscovered();
    }
    await this.publishStates(now);
    await this.fireEvents(now);
    await this.status();
    logger.debug(`Refresh cycle: ${this.created().length} location(s) created`);
    await this.save();
  }

  /** The connection status, sent only when it changes. */
  async status() {
    const config = this.config;
    let connected = true;
    let key = null;
    let values;
    if (!config.apiKey) {
      [connected, key] = [false, 'noKey'];
    } else if (this.keyRefused) {
      [connected, key] = [false, 'badKey'];
    } else if (this.failures.has('quota')) {
      [connected, key] = [false, 'quota'];
    } else if (this.failures.has('service')) {
      [connected, key] = [false, 'unreachable'];
    } else if (config.invalidLocations.length > 0) {
      key = 'invalidLocations';
      values = { names: config.invalidLocations.join('; ').slice(0, 80) };
    } else if (config.locations.length === 0) {
      key = 'noLocations';
    } else {
      const missing = config.locations
        .filter((location) => this.failures.has(`nodata:${location.id}`))
        .map((location) => location.name);
      const refused = config.locations
        .filter((location) => this.failures.has(`request:${location.id}`))
        .map((location) => location.name);
      if (missing.length > 0) {
        key = 'noData';
        values = { names: missing.join(', ').slice(0, 80) };
      } else if (refused.length > 0) {
        key = 'refused';
        values = { names: refused.join(', ').slice(0, 80) };
      }
    }
    const signature = JSON.stringify([connected, key, values]);
    if (signature === this.lastStatus) {
      return;
    }
    this.lastStatus = signature;
    try {
      await this.gladys.setConnectionStatus(
        connected,
        key ? render(STATUS, key, values) : undefined,
      );
    } catch (err) {
      this.lastStatus = null;
      logger.debug(`Cannot set the connection status: ${err.message}`);
    }
  }

  save() {
    if (!this.dirty) {
      return Promise.resolve();
    }
    this.dirty = false;
    return this.store.save({ locations: this.data.locations, fired: this.data.fired });
  }

  /** The pollens of the device of a location. */
  pollensFor(location) {
    const entry = this.data.locations[location.id];
    const answered = this.matches(location, entry) ? entry.forecast.pollens : undefined;
    return pollensOf(this.config.pollens, answered);
  }

  /** The discovery list: one device per location. */
  async publishDiscovered() {
    const devices = this.config.locations.map((location) =>
      buildDevice(this.gladys, location, {
        language: this.config.language,
        forecastDays: this.config.forecastDays,
        pollens: this.pollensFor(location),
      }),
    );
    try {
      await this.gladys.publishDiscoveredDevices(devices);
    } catch (err) {
      logger.warn(`Cannot publish the discovered devices: ${err.message}`);
    }
  }

  // --- What is known of a location -------------------------------------------------------------

  /**
   * The forecast of a location as of `now`: values of day 0 (today) to 3,
   * shifted when the answer dates from a previous day. Null without a usable
   * forecast.
   */
  view(id, now = this.now()) {
    const location = this.location(id);
    const entry = this.data.locations[id];
    if (!location || !this.matches(location, entry)) {
      return null;
    }
    const today = localDay(now);
    const shift = Math.max(0, daysBetween(entry.day, today));
    if (shift >= DAYS) {
      return null;
    }
    const at = (values, day) => (day + shift < DAYS ? (values?.[day + shift] ?? null) : null);
    const followed = new Set(this.config.pollens);
    const language = this.config.language;
    const pollens = entry.forecast.pollens
      .filter((pollen) => followed.size === 0 || followed.has(pollen.id))
      .map((pollen) => ({
        id: pollen.id,
        title: pollen.title,
        name: pollenName(pollen.id, language, pollen.title),
        load: (day) => at(pollen.loads, day),
      }));
    let dominant = null;
    for (const pollen of pollens) {
      const load = pollen.load(0);
      if (load !== null && load > 0 && (dominant === null || load > dominant.load(0))) {
        dominant = pollen;
      }
    }
    return {
      location,
      at: entry.at,
      today,
      risk: (day) => at(entry.forecast.risk, day),
      hourly: entry.forecast.hourly?.[shift] ?? [],
      pollens,
      dominant,
    };
  }

  // --- States ------------------------------------------------------------------------------------

  /** The states of a created location, for the features its device has. */
  statesOf(location, now) {
    const view = this.view(location.id, now);
    if (!view) {
      return [];
    }
    const device = this.devices.get(location.id);
    const ids = locationIds(this.gladys, location.id);
    const existing = new Set((device?.features ?? []).map((feature) => feature.external_id));
    const states = [];
    const number = (key, value) => {
      const externalId = ids.feature(key);
      if (existing.has(externalId) && value !== null) {
        states.push({ device_feature_external_id: externalId, state: value });
      }
    };
    for (let day = 0; day < DAYS; day += 1) {
      number(featureKey.risk(day), view.risk(day));
      for (const pollen of view.pollens) {
        number(featureKey.pollen(pollen.id, day), pollen.load(day));
      }
    }
    const dominantId = ids.feature(featureKey.dominant());
    if (existing.has(dominantId)) {
      states.push({
        device_feature_external_id: dominantId,
        text: view.dominant?.name ?? sentence('noDominant', this.config.language),
      });
    }
    return states;
  }

  async publishStates(now) {
    const states = this.created().flatMap((location) => this.statesOf(location, now));
    if (states.length === 0) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: this.timings.heartbeatMs });
      this.recovered('publish', 'Publishing the states works again');
    } catch (err) {
      this.failed('publish', `Publishing the states failed: ${err.message}`);
    }
  }

  // --- Scene events ------------------------------------------------------------------------------

  /**
   * `pollen_level_reached`: once per location, pollen, date, day and level,
   * when the load of a followed pollen reaches the level, today or tomorrow.
   * A load jumping from 0 to 3 sends the levels 1, 2 and 3: the scene filters
   * compare by equality only, and "reaches 2" must fire whatever the jump.
   */
  async fireEvents(now) {
    const language = this.config.language;
    const fired = new Set(this.data.fired.map((entry) => entry.key));
    for (const location of this.created()) {
      const view = this.view(location.id, now);
      if (!view) {
        continue;
      }
      const deviceId = locationIds(this.gladys, location.id).device;
      for (const [day, dayKey] of TRIGGER_DAYS.entries()) {
        const date = addDays(view.today, day);
        for (const pollen of view.pollens) {
          const load = pollen.load(day);
          for (let level = 1; load !== null && level <= load; level += 1) {
            const key = `${location.id}|${pollen.id}|${date}|${dayKey}|${level}`;
            if (fired.has(key)) {
              continue;
            }
            fired.add(key);
            this.data.fired.push({ key, date });
            this.dirty = true;
            const data = {
              location: deviceId,
              pollen: pollen.id,
              level: String(level),
              day: dayKey,
              location_name: text(this.nameOf(location)),
              pollen_name: text(pollen.name),
              load,
              summary: text(
                sentence('levelReached', language, {
                  location: this.nameOf(location),
                  pollen: pollen.name,
                  level: levelWord(load, language).toLowerCase(),
                  load,
                  day: dayWord(day, language),
                }),
              ),
            };
            try {
              await this.gladys.publishSceneEvent(TRIGGERS.POLLEN_LEVEL_REACHED, data);
              logger.debug(`Scene event: ${data.summary}`);
            } catch (err) {
              logger.warn(`Cannot send the scene event: ${err.message}`);
            }
          }
        }
      }
    }
    // Yesterday is enough memory: older dates never come back.
    const yesterday = addDays(localDay(now), -1);
    const kept = this.data.fired.filter((entry) => entry.date >= yesterday);
    if (kept.length !== this.data.fired.length) {
      this.data.fired = kept;
      this.dirty = true;
    }
  }

  // --- Scene action and user action ---------------------------------------------------------------

  /** Outputs of the `get_pollen_forecast` scene action. */
  forecastOutputs(fields = {}) {
    const language = this.config.language;
    const id = locationIdOf(this.gladys, fields.location);
    const location = id && this.devices.has(id) ? this.location(id) : null;
    if (!location) {
      throw new ActionFailure(render(ACTION, 'unknownLocation'));
    }
    const view = this.view(id);
    if (!view) {
      throw new ActionFailure(render(ACTION, 'noForecast', { location: this.nameOf(location) }));
    }
    const day = fields.day === 'tomorrow' ? 1 : 0;
    const present = view.pollens
      .map((pollen) => ({ name: pollen.name, load: pollen.load(day) }))
      .filter((pollen) => pollen.load !== null && pollen.load > 0)
      .sort((a, b) => b.load - a.load);
    const risk = view.risk(day);
    const list = present.map((pollen) => `${pollen.name} ${pollen.load}/4`).join(', ');
    return {
      location_name: text(this.nameOf(location)),
      allergy_risk: risk ?? -1,
      max_load: present[0]?.load ?? 0,
      dominant_pollen: text(present[0]?.name ?? sentence('noDominant', language)),
      summary: text(
        sentence('summary', language, {
          location: this.nameOf(location),
          day: dayWord(day, language),
          risk: risk ?? '?',
          pollens: list
            ? sentence('summaryPollens', language, { list })
            : sentence('summaryNone', language),
        }),
      ),
    };
  }

  /** The "Check the key" action: one request for the first location. */
  async checkKey() {
    const config = this.config;
    if (!config?.apiKey) {
      throw new ActionFailure(render(ACTION, 'noKey'));
    }
    const location = config.locations[0];
    if (!location) {
      throw new ActionFailure(render(ACTION, 'noLocations'));
    }
    const values = { location: location.name };
    if (this.quotaUntil > this.now()) {
      // The service is already refusing: a press would only prolong it.
      throw new ActionFailure(render(ACTION, 'quota'));
    }
    try {
      const forecast = await this.checkApi.forecast({
        key: config.apiKey,
        lat: location.lat,
        lon: location.lon,
        country: location.country,
        language: config.language,
      });
      this.keyRefused = false;
      this.failures.delete('key');
      this.runCycle().catch((err) => logger.error('Refresh cycle failed', err));
      return render(ACTION, 'keyOk', { ...values, count: forecast.pollens.length });
    } catch (err) {
      if (err.kind === 'key') {
        this.keyRefused = true;
        throw new ActionFailure(render(ACTION, 'badKey'));
      }
      if (err.kind === 'quota') {
        this.quotaUntil = this.now() + this.timings.quotaMs;
        this.failed('quota', `Polleninformation: ${err.message}, waiting an hour`);
        throw new ActionFailure(render(ACTION, 'quota'));
      }
      if (err.kind === 'nodata') {
        throw new ActionFailure(render(ACTION, 'nodata', values));
      }
      throw new ActionFailure(render(ACTION, 'failed', { error: err.message }));
    }
  }

  // --- Widget, logs -----------------------------------------------------------------------------

  /** Nudges the dashboards; at most every 10 s (the core drops the others). */
  refreshWidget(force = false) {
    const now = this.now();
    if (this.stopped || (!force && now - this.lastWidgetRefresh < 10000)) {
      return;
    }
    this.lastWidgetRefresh = now;
    try {
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    } catch (err) {
      logger.debug(`Widget refresh: ${err.message}`);
    }
  }

  /** Logs a failure once; true the first time. */
  failed(key, message) {
    if (this.failures.has(key)) {
      logger.debug(message);
      return false;
    }
    this.failures.add(key);
    logger.warn(message);
    return true;
  }

  /** Logs the end of a failure; true when there was one. */
  recovered(key, message) {
    if (!this.failures.delete(key)) {
      return false;
    }
    logger.info(message);
    return true;
  }
}
