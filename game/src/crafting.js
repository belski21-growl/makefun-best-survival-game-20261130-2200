// Recipes are data, not code paths: the build panel, the placement ghost and
// the inventory all read the same table, so a cost can never drift out of sync.

export const RECIPES = [
  {
    id: 'barricade',
    name: 'Moonwood Barricade',
    key: '1',
    kind: 'place',
    cost: { moonwood: 3 },
    blurb: 'Split moonwood, lashed and staked. The Hollow must break it.',
    reach: 132,
  },
  {
    id: 'snare',
    name: 'Ember Snare',
    key: '2',
    kind: 'place',
    cost: { ember: 1, resin: 1 },
    blurb: 'A burning resin ring. Staggers whatever steps inside.',
    reach: 150,
  },
  {
    id: 'draught',
    name: 'Lantern Draught',
    key: '3',
    kind: 'use',
    cost: { glowcap: 2, resin: 1 },
    blurb: 'Glowcap oil, thick as honey. Restores 55 lantern.',
  },
];

export const SHRINE_COST = { moonwood: 2, ember: 2, resin: 1 };

export const ITEM_NAMES = {
  ember: 'Ember Shard',
  glowcap: 'Glowcap',
  moonwood: 'Moonwood',
  resin: 'Resin',
};

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

export function costChips(cost) {
  return Object.entries(cost).map(([item, n]) => ({ item, n, label: ITEM_NAMES[item] || item }));
}

export function costText(cost) {
  return costChips(cost)
    .map((c) => `${c.n} ${c.label}`)
    .join(' · ');
}
