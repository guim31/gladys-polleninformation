// -----------------------------------------------------------------------------
// The pollens (and the mould spores) the API answers, keyed by their stable
// `poll_id`, with their name in the four languages of Gladys. The ids are the
// ones the Austrian service returned on 17/08/2026 (Vienna, recorded by
// ckadluba/ha-polleninformation-at, Apache-2.0). Another country may answer
// other ids: they are kept, named by the `poll_title` of the answer.
// -----------------------------------------------------------------------------

export const POLLENS = {
  1: { latin: 'Alnus', en: 'Alder', fr: 'Aulne', de: 'Erle', es: 'Aliso' },
  2: { latin: 'Betula', en: 'Birch', fr: 'Bouleau', de: 'Birke', es: 'Abedul' },
  3: { latin: 'Corylus', en: 'Hazel', fr: 'Noisetier', de: 'Hasel', es: 'Avellano' },
  4: { latin: 'Fraxinus', en: 'Ash', fr: 'Frêne', de: 'Esche', es: 'Fresno' },
  5: { latin: 'Poaceae', en: 'Grasses', fr: 'Graminées', de: 'Gräser', es: 'Gramíneas' },
  6: { latin: 'Ambrosia', en: 'Ragweed', fr: 'Ambroisie', de: 'Ragweed', es: 'Ambrosía' },
  7: { latin: 'Artemisia', en: 'Mugwort', fr: 'Armoise', de: 'Beifuß', es: 'Artemisa' },
  15: { latin: 'Urticaceae', en: 'Nettle', fr: 'Ortie', de: 'Nessel', es: 'Ortiga' },
  16: { latin: 'Platanus', en: 'Plane tree', fr: 'Platane', de: 'Platane', es: 'Plátano' },
  17: {
    latin: 'Cupressaceae',
    en: 'Cypress',
    fr: 'Cyprès',
    de: 'Zypressen',
    es: 'Ciprés',
  },
  18: { latin: 'Olea', en: 'Olive', fr: 'Olivier', de: 'Ölbaum', es: 'Olivo' },
  23: {
    latin: 'Alternaria',
    en: 'Alternaria',
    fr: 'Alternaria',
    de: 'Alternaria',
    es: 'Alternaria',
  },
  291: { latin: 'Secale', en: 'Rye', fr: 'Seigle', de: 'Roggen', es: 'Centeno' },
  320: { latin: 'Plantago', en: 'Plantain', fr: 'Plantain', de: 'Wegerich', es: 'Llantén' },
  326: {
    latin: 'Castanea',
    en: 'Sweet chestnut',
    fr: 'Châtaignier',
    de: 'Edelkastanie',
    es: 'Castaño',
  },
  355: { latin: 'Tilia', en: 'Lime tree', fr: 'Tilleul', de: 'Linde', es: 'Tilo' },
  356: { latin: 'Rumex', en: 'Dock', fr: 'Oseille', de: 'Ampfer', es: 'Acedera' },
  1107: {
    latin: 'Ailanthus',
    en: 'Tree of heaven',
    fr: 'Ailante',
    de: 'Götterbaum',
    es: 'Ailanto',
  },
};

export const POLLEN_IDS = Object.keys(POLLENS);

/** Longest name kept from an answer, so that feature names stay readable. */
const MAX_TITLE = 20;

/**
 * The name of a pollen in a language: ours when the id is known, else the
 * title the API gave (asked in the same language), without its Latin part.
 */
export function pollenName(id, language, title = '') {
  const known = POLLENS[id];
  if (known) {
    return known[language] ?? known.en;
  }
  const cleaned = String(title ?? '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .trim();
  return (cleaned || `#${id}`).slice(0, MAX_TITLE);
}
