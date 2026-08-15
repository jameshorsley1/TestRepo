// Ported from src/lib/shoppingList/normalizeName.ts — small US/UK -> AU
// naming backstop plus basic pluralization so "onion" and "onions" merge.

const SYNONYMS = {
  'bell pepper': 'capsicum',
  'bell peppers': 'capsicum',
  cilantro: 'coriander',
  scallion: 'spring onion',
  scallions: 'spring onion',
  'garbanzo bean': 'chickpea',
  'garbanzo beans': 'chickpea',
  arugula: 'rocket',
  'confectioners sugar': 'icing sugar',
  'powdered sugar': 'icing sugar',
  'heavy cream': 'thickened cream',
  'green onion': 'spring onion',
  'green onions': 'spring onion',
};

const SINGULAR_S_WORDS = new Set(['couscous', 'hummus', 'houmous', 'asparagus', 'molasses']);

export function normalizeIngredientName(rawName) {
  let name = rawName.trim().toLowerCase().replace(/\s+/g, ' ');
  name = name.replace(/^(some|a|an)\s+/, '');

  if (SYNONYMS[name]) name = SYNONYMS[name];

  if (!SINGULAR_S_WORDS.has(name) && name.endsWith('s') && !name.endsWith('ss')) {
    const singular = name.slice(0, -1);
    name = SINGULAR_S_WORDS.has(singular) ? name : singular;
  }

  return name;
}

export function toDisplayName(normalizedName) {
  return normalizedName
    .split(' ')
    .map((word) => (word.length ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}
