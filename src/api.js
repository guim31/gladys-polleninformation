// -----------------------------------------------------------------------------
// The public forecast API of the Austrian Pollen Information Service
// (https://www.polleninformation.at/en/data-interface): one GET per location,
//
//   /api/forecast/public?country=AT&lang=de&latitude=…&longitude=…&apikey=…
//
// The key travels in the query string, as documented: the URL is therefore
// never logged, nor put in an error message.
//
// The answer (documented, and recorded for Vienna on 17/08/2026):
//   contamination       [{ poll_id, poll_title, contamination_1 … _4 }]:
//                       load of each pollen today and the 3 next days, 0 to 4
//   allergyrisk         { allergyrisk_1 … _4 }: allergy risk per day, 0 to 10
//   allergyrisk_hourly  { allergyrisk_hourly_1 … _4 }: 24 hourly values, 0 to 10
// A wrong key answers `{ error: "invalid api key" }` with an HTTP 200 (checked
// against the live service on 06/12/2026 with a bogus key; 401/403 are
// understood too). A country without
// data answers an empty `contamination` list.
// -----------------------------------------------------------------------------

export const ENDPOINT = 'https://www.polleninformation.at/api/forecast/public';
export const USER_AGENT =
  'gladys-polleninformation (Gladys Assistant integration; +https://github.com/guim31/gladys-polleninformation)';

export const DAYS = 4;
export const LOAD_MAX = 4;
export const RISK_MAX = 10;

/** What went wrong, for the caller: `kind` decides the retry. */
export class PollenError extends Error {
  /**
   * @param {'key'|'quota'|'nodata'|'request'|'outage'} kind
   * @param {string} message never holds the key
   * @param {number|null} status
   */
  constructor(kind, message, status = null) {
    super(message);
    this.name = 'PollenError';
    this.kind = kind;
    this.status = status;
  }
}

const KEY_ERROR = /api ?key|apikey|unauthori[sz]ed|forbidden/i;
const QUOTA_ERROR = /rate[- ]?limit|too many|quota|blocked/i;

/** A value of the answer on its scale, rounded; null when absent or not a number. */
function level(value, max) {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number)) {
    return null;
  }
  return Math.min(max, Math.max(0, Math.round(number)));
}

/**
 * The useful part of an answer.
 * @returns {{ pollens: Array<{ id: string, title: string, loads: Array<number|null> }>,
 *   risk: Array<number|null>, hourly: Array<Array<number|null>> }}
 */
export function parseForecast(body) {
  const pollens = [];
  const seen = new Set();
  for (const entry of Array.isArray(body?.contamination) ? body.contamination : []) {
    const id = Number(entry?.poll_id);
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) {
      continue;
    }
    const loads = Array.from({ length: DAYS }, (_, i) =>
      level(entry[`contamination_${i + 1}`], LOAD_MAX),
    );
    if (loads.every((value) => value === null)) {
      continue;
    }
    seen.add(id);
    pollens.push({ id: String(id), title: String(entry.poll_title ?? '').slice(0, 80), loads });
  }
  const riskBlock =
    body?.allergyrisk && typeof body.allergyrisk === 'object' ? body.allergyrisk : {};
  const hourlyBlock =
    body?.allergyrisk_hourly && typeof body.allergyrisk_hourly === 'object'
      ? body.allergyrisk_hourly
      : {};
  const risk = Array.from({ length: DAYS }, (_, i) =>
    level(riskBlock[`allergyrisk_${i + 1}`], RISK_MAX),
  );
  const hourly = Array.from({ length: DAYS }, (_, i) => {
    const values = hourlyBlock[`allergyrisk_hourly_${i + 1}`];
    return Array.isArray(values) ? values.slice(0, 24).map((v) => level(v, RISK_MAX)) : [];
  });
  return { pollens, risk, hourly };
}

export class PollenClient {
  /**
   * @param {object} options
   * @param {Function} [options.fetch]
   * @param {number} [options.timeoutMs]
   */
  constructor({ fetch: fetchImpl = globalThis.fetch, timeoutMs = 30000 } = {}) {
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  /**
   * The forecast of one location.
   * @param {{ key: string, lat: number, lon: number, country: string, language: string }} query
   */
  async forecast({ key, lat, lon, country, language }) {
    const url = new URL(ENDPOINT);
    url.searchParams.set('country', country);
    url.searchParams.set('lang', language);
    url.searchParams.set('latitude', String(lat));
    url.searchParams.set('longitude', String(lon));
    url.searchParams.set('apikey', key);
    let response;
    try {
      response = await this.fetch(url.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const reason =
        err?.name === 'TimeoutError' ? `no answer in ${this.timeoutMs / 1000} s` : err?.message;
      throw new PollenError('outage', `polleninformation.at: ${reason}`);
    }
    const status = response.status;
    const text = await response.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
    const apiError = typeof body?.error === 'string' ? body.error : '';
    if (status === 401 || status === 403 || KEY_ERROR.test(apiError)) {
      throw new PollenError('key', 'the API key is refused', status);
    }
    if (status === 429 || QUOTA_ERROR.test(apiError)) {
      throw new PollenError('quota', `too many requests (HTTP ${status})`, status);
    }
    if (status >= 500) {
      throw new PollenError('outage', `polleninformation.at: HTTP ${status}`, status);
    }
    if (status !== 200) {
      throw new PollenError('request', `HTTP ${status}`, status);
    }
    if (!body || typeof body !== 'object') {
      throw new PollenError('outage', 'polleninformation.at: the answer is not JSON', status);
    }
    if (apiError) {
      throw new PollenError('request', `polleninformation.at: ${apiError.slice(0, 100)}`, status);
    }
    const forecast = parseForecast(body);
    if (forecast.pollens.length === 0) {
      throw new PollenError('nodata', `no pollen data for ${country} at this position`, status);
    }
    return forecast;
  }
}
