// -----------------------------------------------------------------------------
// The Gladys devices: one per location, named "Pollens — <location>" like the
// devices of the Pollens integration (prohand/gladys-pollen).
//
// Features (couples checked against the Gladys front, see
// test/gladys-rules.test.js):
//   - risk_d<n>           counter-sensor/integer, 0-10: allergy risk of day n
//   - dominant            text: the followed pollen with the highest load today
//   - pollen_<id>_d<n>    counter-sensor/integer, 0-4: load of a pollen on day n
// Day 0 is today, then up to 3 days (setting "forecast_days"). The core's
// `risk` category only names a 0-3 scale, which would show the service's
// "4 = very high" as "unknown": the exact scales are kept, as integer
// counters, and the range is in the documentation.
//
// Published with should_poll: false: the container refreshes the forecasts
// itself (src/monitor.js). The platform id is the position rounded to 2
// decimals ("48.21_16.37"): never the name. A feature id carries the stable
// `poll_id` of the service, never a name.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as C,
  DEVICE_FEATURE_TYPES as TYPES,
} from '@gladysassistant/integration-sdk';
import { LOAD_MAX, RISK_MAX } from './api.js';
import { DAY_SUFFIX, LANGS, sentence } from './messages.js';
import { POLLENS, pollenName } from './pollens.js';

export const DEVICE_TYPE = 'location';

export const featureKey = {
  risk: (day) => `risk_d${day}`,
  dominant: () => 'dominant',
  pollen: (id, day) => `pollen_${id}_d${day}`,
};

/** Every name the code gives a feature, per language (test/i18n.test.js). */
export const NAMES = Object.fromEntries(
  LANGS.map((language) => [
    language,
    {
      dominant: sentence('dominantFeature', language),
      ...Object.fromEntries(
        DAY_SUFFIX[language].map((day, index) => [
          `risk_d${index}`,
          sentence('riskFeature', language, { day }),
        ]),
      ),
      ...Object.fromEntries(
        Object.keys(POLLENS).flatMap((id) =>
          DAY_SUFFIX[language].map((day, index) => [
            `pollen_${id}_d${index}`,
            sentence('pollenFeature', language, { pollen: pollenName(id, language), day }),
          ]),
        ),
      ),
    },
  ]),
);

export const locationIds = (gladys, id) => {
  const ids = gladys.externalIds(DEVICE_TYPE, id);
  return { device: ids.device, feature: (key) => ids.feature(key) };
};

/** The location id of a device or feature external id (null if not a location). */
export function locationIdOf(gladys, externalId) {
  const prefix = gladys.externalIds(DEVICE_TYPE, '').device;
  if (typeof externalId !== 'string' || !externalId.startsWith(prefix)) {
    return null;
  }
  return externalId.slice(prefix.length).split(':')[0] || null;
}

/** "Pollens — Wien". */
export const deviceName = (location, language) =>
  sentence('deviceName', language, { location: location.name });

const counter = (name, externalId, max) => ({
  name,
  external_id: externalId,
  category: C.COUNTER_SENSOR,
  type: TYPES.SENSOR.INTEGER,
  read_only: true,
  has_feedback: false,
  keep_history: true,
  min: 0,
  max,
});

/**
 * The pollens shown for a location: the followed ones (setting "pollens"),
 * else every pollen of the last answer; ordered by id, so that the order of
 * the features never depends on the day's loads.
 * @param {string[]} followed
 * @param {Array<{ id: string, title: string }>|undefined} answered
 */
export function pollensOf(followed, answered) {
  const known = new Map((answered ?? []).map((pollen) => [pollen.id, pollen.title]));
  const ids = followed.length > 0 ? followed : [...known.keys()];
  return ids
    .map((id) => ({ id, title: known.get(id) ?? '' }))
    .sort((a, b) => Number(a.id) - Number(b.id));
}

/**
 * The discovery payload of a location.
 * @param {object} gladys
 * @param {{ id, name, lat, lon, country }} location see src/config.js parseLocations
 * @param {{ language: string, forecastDays: number, pollens: Array<{ id, title }> }} options
 */
export function buildDevice(gladys, location, { language = 'fr', forecastDays = 2, pollens = [] }) {
  const ids = locationIds(gladys, location.id);
  const suffix = DAY_SUFFIX[language] ?? DAY_SUFFIX.fr;
  const days = Array.from({ length: forecastDays }, (_, day) => day);
  const features = [
    ...days.map((day) =>
      counter(
        sentence('riskFeature', language, { day: suffix[day] }),
        ids.feature(featureKey.risk(day)),
        RISK_MAX,
      ),
    ),
    {
      name: sentence('dominantFeature', language),
      external_id: ids.feature(featureKey.dominant()),
      category: C.TEXT,
      type: TYPES.TEXT.TEXT,
      read_only: true,
      has_feedback: false,
      keep_history: false,
      min: 0,
      max: 0,
    },
  ];
  for (const pollen of pollens) {
    const name = pollenName(pollen.id, language, pollen.title);
    for (const day of days) {
      features.push(
        counter(
          sentence('pollenFeature', language, { pollen: name, day: suffix[day] }),
          ids.feature(featureKey.pollen(pollen.id, day)),
          LOAD_MAX,
        ),
      );
    }
  }
  return {
    name: deviceName(location, language),
    external_id: ids.device,
    model: `Polleninformation · ${location.country}`,
    should_poll: false,
    params: [
      { name: 'LATITUDE', value: String(location.lat) },
      { name: 'LONGITUDE', value: String(location.lon) },
      { name: 'COUNTRY', value: location.country },
    ],
    features,
  };
}
