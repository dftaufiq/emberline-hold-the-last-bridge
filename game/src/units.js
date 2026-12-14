// Unit classes: four lantern-keepers with distinct silhouettes and colours,
// three ash-golem types. Every stat the preview and the AI need lives here.
export const PLAYER_CLASSES = {
  knight: {
    name: 'Lantern Knight', short: 'KNIGHT', glyph: 'K', color: '#ffd166', dark: '#8a5a12',
    hp: 22, move: 3, range: 1, damage: 8, speed: 6,
    ability: 'Kindle', abilityText: 'Heal self + adjacent allies 5',
    blurb: 'Melee wall. Kindle relights fallen lanterns.',
  },
  archer: {
    name: 'Ember Archer', short: 'ARCHER', glyph: 'A', color: '#4cc9f0', dark: '#14506b',
    hp: 14, move: 3, range: 3, damage: 7, speed: 9,
    ability: 'Piercing Shot', abilityText: 'Range 4, ignores cover',
    blurb: 'Range 3 finisher. Cover never saves from Piercing Shot.',
  },
  alchemist: {
    name: 'Ash Alchemist', short: 'ALCHEMIST', glyph: '✦', color: '#b8f26d', dark: '#3f6212',
    hp: 15, move: 3, range: 3, damage: 5, speed: 7,
    ability: 'Cross Flask', abilityText: 'AoE cross: target + 4 neighbours',
    blurb: 'Throws a flask that bursts in a cross.',
  },
  warden: {
    name: 'Rope Warden', short: 'WARDEN', glyph: '⚓', color: '#f15bb5', dark: '#701a45',
    hp: 18, move: 4, range: 1, damage: 6, speed: 8,
    ability: 'Hook & Drag', abilityText: 'Pull a golem 2 tiles toward you',
    blurb: 'Drags golems off the bridge into the ember chasm.',
  },
};

export const GOLEM_TYPES = {
  husk: {
    name: 'Ash Husk', short: 'HUSK', glyph: 'h', color: '#9aa3ad', dark: '#3c434b',
    hp: 13, move: 3, range: 1, damage: 5, speed: 5, blurb: 'Shambling melee golem.',
  },
  spitter: {
    name: 'Cinder Spitter', short: 'SPITTER', glyph: 's', color: '#ff9f45', dark: '#7c3f08',
    hp: 10, move: 2, range: 2, damage: 5, speed: 6, blurb: 'Spits cinders from range 2.',
  },
  brute: {
    name: 'Bridge Brute', short: 'BRUTE', glyph: 'B', color: '#e4572e', dark: '#571f0c',
    hp: 30, move: 2, range: 1, damage: 9, speed: 3, blurb: 'Huge. Slow. Hits like a falling gate.',
  },
};

let nextId = 1;
export function makeUnit(kind, col, row) {
  const def = PLAYER_CLASSES[kind] || GOLEM_TYPES[kind];
  return {
    id: nextId++, kind, def, side: PLAYER_CLASSES[kind] ? 'player' : 'enemy',
    col, row, hp: def.hp, maxHp: def.hp, alive: true,
    moveLeft: def.move, acted: false, flash: 0,
  };
}

export function resetUnitIds() { nextId = 1; }

export function spawnKeepers() {
  return [
    makeUnit('knight', 1, 5),
    makeUnit('archer', 0, 4),
    makeUnit('alchemist', 1, 3),
    makeUnit('warden', 2, 4),
  ];
}

// Three waves enter from the far (top-right) end of the bridge.
export const WAVES = [
  [['husk', 7, 1], ['husk', 8, 2], ['spitter', 8, 0], ['husk', 6, 1]],
  [['husk', 8, 1], ['spitter', 7, 0], ['husk', 8, 3], ['spitter', 8, 2], ['husk', 7, 2]],
  [['brute', 8, 1], ['husk', 7, 1], ['spitter', 8, 0], ['husk', 8, 2], ['spitter', 7, 2]],
];

export function spawnWave(index) {
  return WAVES[index].map(([kind, col, row]) => makeUnit(kind, col, row));
}
