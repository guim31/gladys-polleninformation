// -----------------------------------------------------------------------------
// Every text the container produces, in the four languages of the Gladys
// interface (German says "du", Spanish "usted"), and the formatting of times
// and days. Times and days follow the timezone of Gladys (TZ, injected by the
// supervisor).
// -----------------------------------------------------------------------------

export const LANGS = ['en', 'fr', 'de', 'es'];
const LOCALES = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };
const pick = (table, language) => table[language] ?? table.en;

/**
 * A failure of a user action or a scene action: Gladys shows the message of a
 * thrown error in red, in the language of the user.
 */
export class ActionFailure extends Error {
  /** @param {Record<string, string>} text */
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

/** `{name}` placeholders filled from `values`. */
export const fill = (template, values = {}) =>
  template.replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));

/** One entry of a `{ en: {...}, fr: {...} }` table, in every language. */
export const render = (table, key, values) =>
  Object.fromEntries(LANGS.map((lang) => [lang, fill(table[lang][key], values)]));

export const sentence = (key, language, values) => fill(pick(SENTENCES, language)[key], values);

/** "14:05" in the timezone of Gladys. */
export const formatTime = (at, language) =>
  new Intl.DateTimeFormat(pick(LOCALES, language), { hour: '2-digit', minute: '2-digit' }).format(
    new Date(at),
  );

/** The local date of an instant, "2026-08-17", in the timezone of Gladys. */
export const localDay = (at) => {
  const date = new Date(at);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** Whole days from one local date to another ("2026-08-17" → "2026-08-18" = 1). */
export const daysBetween = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

// Words of the 0-4 load scale of the service ("0 = no load … 4 = very high").
export const LEVELS = {
  en: ['None', 'Low', 'Moderate', 'High', 'Very high'],
  fr: ['Nulle', 'Faible', 'Moyenne', 'Forte', 'Très forte'],
  de: ['Keine', 'Gering', 'Mäßig', 'Hoch', 'Sehr hoch'],
  es: ['Nula', 'Baja', 'Moderada', 'Alta', 'Muy alta'],
};

export const levelWord = (value, language) => pick(LEVELS, language)[value] ?? '?';

// The day of a forecast, as a suffix of a feature name (day 0 has none).
export const DAY_SUFFIX = {
  en: ['', ' (tomorrow)', ' (day +2)', ' (day +3)'],
  fr: ['', ' (demain)', ' (J+2)', ' (J+3)'],
  de: ['', ' (morgen)', ' (übermorgen)', ' (in 3 Tagen)'],
  es: ['', ' (mañana)', ' (pasado mañana)', ' (en 3 días)'],
};

// The day of a forecast, alone (widget, scene texts).
export const DAY_WORDS = {
  en: ['today', 'tomorrow', 'in 2 days', 'in 3 days'],
  fr: ['aujourd’hui', 'demain', 'dans 2 jours', 'dans 3 jours'],
  de: ['heute', 'morgen', 'übermorgen', 'in 3 Tagen'],
  es: ['hoy', 'mañana', 'pasado mañana', 'en 3 días'],
};

export const dayWord = (day, language) => pick(DAY_WORDS, language)[day] ?? '';

export const SENTENCES = {
  en: {
    deviceName: 'Pollens — {location}',
    pollenFeature: '{pollen} pollen load{day}',
    riskFeature: 'Allergy risk{day}',
    dominantFeature: 'Dominant pollen',
    noDominant: 'None',
    levelReached: '{location}: {pollen} pollen load {level} ({load}/4) {day}.',
    summary: '{location}, {day}: allergy risk {risk}/10. {pollens}',
    summaryPollens: 'Pollens: {list}.',
    summaryNone: 'No pollen in the air.',
  },
  fr: {
    deviceName: 'Pollens — {location}',
    pollenFeature: 'Charge pollinique — {pollen}{day}',
    riskFeature: 'Risque allergique global{day}',
    dominantFeature: 'Pollen dominant',
    noDominant: 'Aucun',
    levelReached: '{location} : charge pollinique {level} pour {pollen} ({load}/4) {day}.',
    summary: '{location}, {day} : risque allergique {risk}/10. {pollens}',
    summaryPollens: 'Pollens : {list}.',
    summaryNone: 'Aucun pollen dans l’air.',
  },
  de: {
    deviceName: 'Pollens — {location}',
    pollenFeature: 'Pollenbelastung — {pollen}{day}',
    riskFeature: 'Allergierisiko gesamt{day}',
    dominantFeature: 'Hauptpollen',
    noDominant: 'Keiner',
    levelReached: '{location}: Pollenbelastung durch {pollen} {level} ({load}/4) {day}.',
    summary: '{location}, {day}: Allergierisiko {risk}/10. {pollens}',
    summaryPollens: 'Pollen: {list}.',
    summaryNone: 'Keine Pollen in der Luft.',
  },
  es: {
    deviceName: 'Pollens — {location}',
    pollenFeature: 'Carga de polen — {pollen}{day}',
    riskFeature: 'Riesgo alérgico global{day}',
    dominantFeature: 'Polen dominante',
    noDominant: 'Ninguno',
    levelReached: '{location}: carga de polen de {pollen} {level} ({load}/4) {day}.',
    summary: '{location}, {day}: riesgo alérgico {risk}/10. {pollens}',
    summaryPollens: 'Pólenes: {list}.',
    summaryNone: 'No hay polen en el aire.',
  },
};

// Messages of the connection status (Configuration screen of the integration).
export const STATUS = {
  en: {
    noKey: 'Enter your Polleninformation API key (free on request, personal use) and save.',
    badKey: 'Polleninformation refuses the API key: check it in the configuration.',
    quota:
      'Polleninformation refuses requests that come too often: the forecasts resume in an hour.',
    unreachable:
      'Polleninformation does not answer: the forecasts will be updated when it is back.',
    noLocations: 'No location yet: add one in the configuration (Name: latitude, longitude).',
    invalidLocations: 'Locations not understood: {names}. Format: Name: latitude, longitude.',
    noData: 'No pollen data for {names}: the service does not cover this country or this place.',
    refused:
      'Polleninformation refuses the request for {names}: check the position and the country.',
    initFailed: 'The integration could not start: see its logs.',
  },
  fr: {
    noKey:
      'Saisissez votre clé d’API Polleninformation (gratuite sur demande, usage personnel) et enregistrez.',
    badKey: 'Polleninformation refuse la clé d’API : vérifiez-la dans la configuration.',
    quota:
      'Polleninformation refuse les requêtes trop fréquentes : les prévisions reprennent dans une heure.',
    unreachable:
      'Polleninformation ne répond pas : les prévisions seront mises à jour à son retour.',
    noLocations:
      'Aucun lieu pour l’instant : ajoutez-en un dans la configuration (Nom : latitude, longitude).',
    invalidLocations: 'Lieux non compris : {names}. Format : Nom : latitude, longitude.',
    noData:
      'Pas de données polliniques pour {names} : le service ne couvre pas ce pays ou cet endroit.',
    refused: 'Polleninformation refuse la requête pour {names} : vérifiez la position et le pays.',
    initFailed: 'L’intégration n’a pas pu démarrer : consultez ses journaux.',
  },
  de: {
    noKey:
      'Gib deinen Polleninformation-API-Schlüssel ein (kostenlos auf Anfrage, privat) und speichere.',
    badKey: 'Polleninformation lehnt den API-Schlüssel ab: Prüfe ihn in der Konfiguration.',
    quota:
      'Polleninformation lehnt zu häufige Anfragen ab: Die Vorhersagen gehen in einer Stunde weiter.',
    unreachable:
      'Polleninformation antwortet nicht: Die Vorhersagen werden aktualisiert, sobald es zurück ist.',
    noLocations:
      'Noch kein Ort: Füge einen in der Konfiguration hinzu (Name: Breitengrad, Längengrad).',
    invalidLocations: 'Nicht verstandene Orte: {names}. Format: Name: Breitengrad, Längengrad.',
    noData: 'Keine Pollendaten für {names}: Der Dienst deckt dieses Land oder diesen Ort nicht ab.',
    refused: 'Polleninformation lehnt die Anfrage für {names} ab: Prüfe Position und Land.',
    initFailed: 'Die Integration konnte nicht starten: Sieh in ihre Logs.',
  },
  es: {
    noKey:
      'Introduzca su clave de API de Polleninformation (gratuita bajo petición, uso personal) y guarde.',
    badKey: 'Polleninformation rechaza la clave de API: compruébela en la configuración.',
    quota:
      'Polleninformation rechaza las peticiones demasiado frecuentes: las previsiones se reanudan en una hora.',
    unreachable: 'Polleninformation no responde: las previsiones se actualizarán cuando vuelva.',
    noLocations:
      'Aún no hay ningún lugar: añada uno en la configuración (Nombre: latitud, longitud).',
    invalidLocations: 'Lugares no reconocidos: {names}. Formato: Nombre: latitud, longitud.',
    noData: 'No hay datos de polen para {names}: el servicio no cubre este país o este lugar.',
    refused: 'Polleninformation rechaza la petición para {names}: compruebe la posición y el país.',
    initFailed: 'La integración no ha podido arrancar: consulte sus registros.',
  },
};

// Results of the "Check the key" action and of the scene action.
export const ACTION = {
  en: {
    keyOk: 'Polleninformation accepts the key: {count} pollens received for {location}.',
    noKey: 'No API key in the configuration: enter it and save first.',
    noLocations: 'No location in the configuration: add one and save first.',
    badKey: 'Polleninformation refuses this API key. Check it, or ask for one again.',
    quota: 'Polleninformation refuses requests that come too often: try again in an hour.',
    nodata: 'No pollen data for {location}: the service does not cover this country or place.',
    failed: 'Polleninformation did not answer: {error}',
    unknownLocation: 'This device is not a location followed by the Polleninformation integration.',
    noForecast: 'No forecast known yet for {location}.',
  },
  fr: {
    keyOk: 'Polleninformation accepte la clé : {count} pollens reçus pour {location}.',
    noKey: 'Aucune clé d’API dans la configuration : saisissez-la et enregistrez d’abord.',
    noLocations: 'Aucun lieu dans la configuration : ajoutez-en un et enregistrez d’abord.',
    badKey: 'Polleninformation refuse cette clé d’API. Vérifiez-la, ou redemandez-en une.',
    quota: 'Polleninformation refuse les requêtes trop fréquentes : réessayez dans une heure.',
    nodata:
      'Pas de données polliniques pour {location} : le service ne couvre pas ce pays ou cet endroit.',
    failed: 'Polleninformation n’a pas répondu : {error}',
    unknownLocation: 'Cet appareil n’est pas un lieu suivi par l’intégration Polleninformation.',
    noForecast: 'Aucune prévision connue pour {location} pour l’instant.',
  },
  de: {
    keyOk:
      'Polleninformation akzeptiert den Schlüssel: {count} Pollenarten für {location} erhalten.',
    noKey: 'Kein API-Schlüssel in der Konfiguration: Gib ihn ein und speichere zuerst.',
    noLocations: 'Kein Ort in der Konfiguration: Füge einen hinzu und speichere zuerst.',
    badKey:
      'Polleninformation lehnt diesen API-Schlüssel ab. Prüfe ihn oder fordere einen neuen an.',
    quota: 'Polleninformation lehnt zu häufige Anfragen ab: Versuche es in einer Stunde erneut.',
    nodata:
      'Keine Pollendaten für {location}: Der Dienst deckt dieses Land oder diesen Ort nicht ab.',
    failed: 'Polleninformation hat nicht geantwortet: {error}',
    unknownLocation: 'Dieses Gerät ist kein Ort der Integration Polleninformation.',
    noForecast: 'Noch keine Vorhersage für {location} bekannt.',
  },
  es: {
    keyOk: 'Polleninformation acepta la clave: {count} pólenes recibidos para {location}.',
    noKey: 'No hay clave de API en la configuración: introdúzcala y guarde primero.',
    noLocations: 'No hay ningún lugar en la configuración: añada uno y guarde primero.',
    badKey: 'Polleninformation rechaza esta clave de API. Compruébela o solicite otra.',
    quota:
      'Polleninformation rechaza las peticiones demasiado frecuentes: inténtelo de nuevo en una hora.',
    nodata: 'No hay datos de polen para {location}: el servicio no cubre este país o este lugar.',
    failed: 'Polleninformation no ha respondido: {error}',
    unknownLocation:
      'Este dispositivo no es un lugar seguido por la integración Polleninformation.',
    noForecast: 'Todavía no se conoce ninguna previsión para {location}.',
  },
};
