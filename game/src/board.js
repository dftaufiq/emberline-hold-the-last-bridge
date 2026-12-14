// The bridge board: a 9x7 grid where a diagonal stone bridge crosses an ember
// chasm. Terrain is the tactics here — stone is safe, rubble gives cover, and
// ember tiles burn whoever ends a turn standing in them.
export const COLS = 9;
export const ROWS = 7;
export const TILE = 82;
export const BOARD_X = 14;
export const BOARD_Y = 58;

export const TERRAIN = { STONE: 'stone', RUBBLE: 'rubble', EMBER: 'ember', PILLAR: 'pillar' };

// Centre row of the diagonal bridge for each column (bottom-left to top-right).
export function bridgeCentreRow(col) {
  return Math.round(ROWS - 1 - (col * (ROWS - 1)) / (COLS - 1));
}

const PILLARS = new Set(['2,4', '6,2', '4,3']);
const RUBBLE = new Set(['1,5', '3,3', '5,3', '7,1', '4,5', '6,4']);

export function terrainAt(col, row) {
  const key = col + ',' + row;
  if (PILLARS.has(key)) return TERRAIN.PILLAR;
  if (RUBBLE.has(key)) return TERRAIN.RUBBLE;
  if (Math.abs(row - bridgeCentreRow(col)) <= 1) return TERRAIN.STONE;
  return TERRAIN.EMBER;
}

export function inBoard(col, row) {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS;
}

export function isWalkable(col, row) {
  return inBoard(col, row) && terrainAt(col, row) !== TERRAIN.PILLAR;
}

// Cover: standing on rubble or beside a pillar makes you harder to hit.
export function coverBonusAt(col, row) {
  if (terrainAt(col, row) === TERRAIN.RUBBLE) return 20;
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (inBoard(col + dc, row + dr) && terrainAt(col + dc, row + dr) === TERRAIN.PILLAR) return 20;
  }
  return 0;
}

export function manhattan(a, b) {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

export function tileCentre(col, row) {
  return { x: BOARD_X + col * TILE + TILE / 2, y: BOARD_Y + row * TILE + TILE / 2 };
}

// Breadth-first reachable tiles within `points`, avoiding pillars and bodies.
// Returns a Map keyed "col,row" with {col,row,cost,path} for path arrows.
export function reachableTiles(unit, points, units) {
  const blocked = new Set(units.filter((u) => u.alive && u !== unit).map((u) => u.col + ',' + u.row));
  const seen = new Map();
  const start = { col: unit.col, row: unit.row, cost: 0, path: [] };
  seen.set(unit.col + ',' + unit.row, start);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.cost >= points) continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const col = cur.col + dc;
      const row = cur.row + dr;
      const key = col + ',' + row;
      if (!isWalkable(col, row) || blocked.has(key) || seen.has(key)) continue;
      const next = { col, row, cost: cur.cost + 1, path: [...cur.path, { col, row }] };
      seen.set(key, next);
      queue.push(next);
    }
  }
  seen.delete(unit.col + ',' + unit.row);
  return seen;
}

// Tiles an attack of `range` can reach (Manhattan ring, pillars block nothing —
// lantern light and thrown flasks arc over the bridge rails).
export function attackTiles(unit, range) {
  const tiles = [];
  for (let col = 0; col < COLS; col += 1) {
    for (let row = 0; row < ROWS; row += 1) {
      const d = Math.abs(col - unit.col) + Math.abs(row - unit.row);
      if (d >= 1 && d <= range) tiles.push({ col, row });
    }
  }
  return tiles;
}
