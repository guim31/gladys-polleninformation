// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `pollen_forecast`, for
// one location (the setting, else the first created one):
//   - heading: the name of the device in Gladys; caption: time of the forecast
//     and the source, as the terms of the service ask;
//   - a live tile bound to today's allergy risk, a tile for the dominant pollen;
//   - chart (can be hidden): the hourly allergy risk of today, "now" marker;
//   - status: the pollens in the air today (load 1 to 4), with tomorrow's load;
//   - a button to polleninformation.at (can be hidden).
// Budget: 2 texts, 2 tiles, 1 chart, 1 status, 1 button: 7 components.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { featureKey, locationIdOf, locationIds } from './devices.js';
import { formatTime, levelWord } from './messages.js';
import { pollenName } from './pollens.js';
import { WIDGET_KEY } from './monitor.js';

export const TTL_SECONDS = 900;
const MAX_STATUS_TEXT = 40;
const MAX_ROWS = 6;
export const SITE = 'https://www.polleninformation.at/en/';

export const TEXT = {
  empty: {
    en: 'No location yet: enter your key and your locations in the configuration of the Polleninformation integration, then create the devices in the Discover tab.',
    fr: 'Aucun lieu pour l’instant : saisissez votre clé et vos lieux dans la configuration de l’intégration Polleninformation, puis créez les appareils dans l’onglet Découverte.',
    de: 'Noch kein Ort: Gib deinen Schlüssel und deine Orte in der Konfiguration der Integration Polleninformation ein und lege dann die Geräte im Tab „Entdecken“ an.',
    es: 'Aún no hay ningún lugar: introduzca su clave y sus lugares en la configuración de la integración Polleninformation y, después, cree los dispositivos en la pestaña Descubrir.',
  },
  gone: {
    en: 'This location is no longer followed.',
    fr: 'Ce lieu n’est plus suivi.',
    de: 'Dieser Ort wird nicht mehr verfolgt.',
    es: 'Este lugar ya no se sigue.',
  },
  waiting: {
    en: 'Waiting for the Polleninformation forecast.',
    fr: 'En attente de la prévision Polleninformation.',
    de: 'Warte auf die Polleninformation-Vorhersage.',
    es: 'Esperando la previsión de Polleninformation.',
  },
  risk: {
    en: 'Allergy risk',
    fr: 'Risque allergique',
    de: 'Allergierisiko',
    es: 'Riesgo alérgico',
  },
  dominant: { en: 'Dominant', fr: 'Dominant', de: 'Hauptpollen', es: 'Dominante' },
  none: { en: 'None', fr: 'Aucun', de: 'Keiner', es: 'Ninguno' },
  chart: {
    en: 'Allergy risk today',
    fr: 'Risque allergique du jour',
    de: 'Allergierisiko heute',
    es: 'Riesgo alérgico de hoy',
  },
  noPollen: {
    en: 'No pollen in the air',
    fr: 'Aucun pollen dans l’air',
    de: 'Keine Pollen in der Luft',
    es: 'No hay polen en el aire',
  },
  pollens: { en: 'Pollens', fr: 'Pollens', de: 'Pollen', es: 'Pólenes' },
  tomorrow: { en: 'tomorrow', fr: 'demain', de: 'morgen', es: 'mañana' },
  updated: { en: 'at', fr: 'à', de: 'um', es: 'a las' },
  source: {
    en: 'Austrian Pollen Information Service',
    fr: 'Service autrichien d’information pollinique',
    de: 'Österreichischer Polleninformationsdienst',
    es: 'Servicio austriaco de información polínica',
  },
  site: {
    en: 'Open the website',
    fr: 'Ouvrir le site',
    de: 'Website öffnen',
    es: 'Abrir el sitio web',
  },
};

const t = (entry, language) => entry[language] ?? entry.en;
const clip = (value, max = MAX_STATUS_TEXT) =>
  value.length <= max ? value : `${value.slice(0, max - 1)}…`;

const COLORS = [
  WIDGET_COLORS.NEUTRAL,
  WIDGET_COLORS.SUCCESS,
  WIDGET_COLORS.WARNING,
  WIDGET_COLORS.DANGER,
  WIDGET_COLORS.DANGER,
];

/** Midnight of a local date ("2026-08-17") plus some hours, in the timezone of Gladys. */
function localHour(day, hour) {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, hour).getTime();
}

function locationContent(monitor, id, language, settings) {
  const now = monitor.now();
  const location = monitor.location(id);
  const ids = locationIds(monitor.gladys, id);
  const created = new Set(
    (monitor.devices.get(id)?.features ?? []).map((feature) => feature.external_id),
  );
  const components = [{ type: 'text', variant: 'heading', text: clip(monitor.nameOf(location)) }];
  const view = monitor.view(id, now);
  if (!view) {
    components.push({ type: 'text', variant: 'body', text: t(TEXT.waiting, language) });
    return components;
  }
  components.push({
    type: 'text',
    variant: 'caption',
    text: `${t(TEXT.source, language)} · ${t(TEXT.updated, language)} ${formatTime(view.at, language)}`,
  });

  const riskId = ids.feature(featureKey.risk(0));
  if (created.has(riskId)) {
    components.push({ type: 'value', label: t(TEXT.risk, language), device_feature: riskId });
  } else if (view.risk(0) !== null) {
    components.push({
      type: 'value',
      label: t(TEXT.risk, language),
      value: `${view.risk(0)}/10`,
      icon: 'activity',
    });
  }
  components.push({
    type: 'value',
    label: t(TEXT.dominant, language),
    value: clip(
      view.dominant
        ? pollenName(view.dominant.id, language, view.dominant.title)
        : t(TEXT.none, language),
      // A value tile shows 12 characters.
      12,
    ),
    icon: 'feather',
  });

  if (settings?.show_chart !== false) {
    const points = view.hourly
      .map((value, hour) => ({ hour, value }))
      .filter((point) => point.value !== null)
      .map((point) => ({
        t: new Date(localHour(view.today, point.hour)).toISOString(),
        v: point.value,
      }));
    if (points.length > 1) {
      components.push({
        type: 'chart',
        chart_type: 'line',
        title: t(TEXT.chart, language),
        unit: '/10',
        series: [{ name: t(TEXT.risk, language), points }],
        now_marker: true,
      });
    }
  }

  const present = view.pollens
    .filter((pollen) => (pollen.load(0) ?? 0) > 0)
    .sort((a, b) => b.load(0) - a.load(0))
    .slice(0, MAX_ROWS);
  const items = present.map((pollen) => {
    const today = pollen.load(0);
    const tomorrow = pollen.load(1);
    const parts = [`${levelWord(today, language)} ${today}/4`];
    if (tomorrow !== null) {
      parts.push(`${t(TEXT.tomorrow, language)} ${tomorrow}/4`);
    }
    return {
      label: clip(pollenName(pollen.id, language, pollen.title), 30),
      value: clip(parts.join(' · ')),
      icon: 'feather',
      color: COLORS[today] ?? WIDGET_COLORS.NEUTRAL,
    };
  });
  if (items.length === 0) {
    items.push({
      label: t(TEXT.pollens, language),
      value: t(TEXT.noPollen, language),
      icon: 'check-circle',
      color: WIDGET_COLORS.SUCCESS,
    });
  }
  components.push({ type: 'status', items });

  if (settings?.show_link !== false) {
    components.push({
      type: 'button',
      label: t(TEXT.site, language),
      icon: 'external-link',
      link: { url: SITE },
    });
  }
  return components;
}

export const WIDGETS = {
  [WIDGET_KEY]: {
    async get(monitor, { settings, language = 'en' } = {}) {
      const lang = TEXT.empty[language] ? language : 'en';
      const body = (entry) => [{ type: 'text', variant: 'body', text: t(entry, lang) }];
      const chosen =
        typeof settings?.location === 'string' && settings.location ? settings.location : null;
      const created = monitor.created();
      let id;
      if (chosen) {
        id = locationIdOf(monitor.gladys, chosen);
        if (!id || !created.some((location) => location.id === id)) {
          return { ttl_seconds: TTL_SECONDS, components: body(TEXT.gone) };
        }
      } else if (created.length > 0) {
        id = created[0].id;
      } else {
        return { ttl_seconds: TTL_SECONDS, components: body(TEXT.empty) };
      }
      return {
        ttl_seconds: TTL_SECONDS,
        components: locationContent(monitor, id, lang, settings),
      };
    },
  },
};
