// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
// -----------------------------------------------------------------------------

import { POLLEN_IDS } from './pollens.js';

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Countries the API accepts (polleninformation.at/en/data-interface). On
// 05/01/2026 only AT, CH, DE and SE answered with pollen data; the others
// answered an empty list (krissen/polleninformation, docs/status.json).
export const COUNTRIES = [
  'AT',
  'DE',
  'CH',
  'SE',
  'ES',
  'FR',
  'GB',
  'IT',
  'LV',
  'LT',
  'PL',
  'TR',
  'UA',
];

// Hours between two forecasts of a location. The service asks for a call
// "about every 4 hours" and may block disproportionate use: never under 3 h.
export const REFRESH_HOURS = ['3', '4', '6', '8', '12'];

// Days of the per-pollen forecast: today, then up to three more days.
export const FORECAST_DAYS = ['1', '2', '3', '4'];

// Fair use (3 locations every 3 hours is 24 requests a day), and the core's
// 300 states a minute: 3 locations of 18 pollens over 4 days republish 231.
export const MAX_LOCATIONS = 3;

export const DEFAULT_CONFIG = {
  api_key: '',
  locations: '',
  country: 'AT',
  pollens: [],
  forecast_days: '2',
  refresh_hours: '4',
  language: 'fr',
};

/** A decimal typed by a user: "48.21", "16,37". Null when not a number. */
export function parseDecimal(text) {
  const raw = String(text ?? '').trim();
  const value = Number(raw.replace(',', '.'));
  return raw !== '' && Number.isFinite(value) ? value : null;
}

/**
 * The "Locations" field: `Name: latitude, longitude[, country]`, locations
 * separated by ";" or new lines. The country (two letters) overrides the one of
 * the configuration for this location.
 * @returns {{ locations: Array<{ id, name, lat, lon, country }>, invalid: string[] }}
 */
export function parseLocations(text, defaultCountry = DEFAULT_CONFIG.country) {
  const locations = [];
  const invalid = [];
  const seen = new Set();
  for (const raw of String(text ?? '').split(/[;\n]+/)) {
    const entry = raw.trim();
    if (!entry) {
      continue;
    }
    const match = /^(.+?)\s*[:=]\s*([^,]+),([^,]+)(?:,(.+))?$/.exec(entry);
    const lat = match ? parseDecimal(match[2]) : null;
    const lon = match ? parseDecimal(match[3]) : null;
    const country = match?.[4] === undefined ? defaultCountry : match[4].trim().toUpperCase();
    if (
      !match ||
      lat === null ||
      lon === null ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180 ||
      !COUNTRIES.includes(country)
    ) {
      invalid.push(entry);
      continue;
    }
    // The position rounded to 2 decimals (about 1 km) is the identity of the
    // location, never its name: renaming it keeps the device and its history.
    const id = `${lat.toFixed(2)}_${lon.toFixed(2)}`;
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    if (locations.length >= MAX_LOCATIONS) {
      // Beyond the limit: said in the status, never silently dropped.
      invalid.push(`${entry} (> ${MAX_LOCATIONS})`);
    } else {
      locations.push({
        id,
        name: match[1].trim().slice(0, 30),
        lat: Number(lat.toFixed(2)),
        lon: Number(lon.toFixed(2)),
        country,
      });
    }
  }
  return { locations, invalid };
}

const oneOf = (list, value, fallback) => (list.includes(value) ? value : fallback);

/** The pollens followed: known ids only; empty means every pollen of the answer. */
function parsePollens(value) {
  const list = Array.isArray(value) ? value : typeof value === 'string' && value ? [value] : [];
  return [...new Set(list.map(String).filter((id) => POLLEN_IDS.includes(id)))];
}

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const country = oneOf(COUNTRIES, String(source.country ?? '').toUpperCase(), 'AT');
  const { locations, invalid } = parseLocations(source.locations, country);
  return {
    apiKey: String(source.api_key ?? '').trim(),
    locations,
    invalidLocations: invalid,
    country,
    pollens: parsePollens(source.pollens),
    forecastDays: Number(
      oneOf(FORECAST_DAYS, String(source.forecast_days), DEFAULT_CONFIG.forecast_days),
    ),
    refreshHours: Number(
      oneOf(REFRESH_HOURS, String(source.refresh_hours), DEFAULT_CONFIG.refresh_hours),
    ),
    language: oneOf(LANGUAGES, source.language, DEFAULT_CONFIG.language),
  };
}
