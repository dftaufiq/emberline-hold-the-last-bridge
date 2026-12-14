// Golem AI: shamble toward the nearest lantern-keeper, prefer bridge stone
// over ember, and strike when in range. Deterministic given the state.
import { manhattan, reachableTiles, terrainAt, TERRAIN } from './board.js';
import { resolveAttack } from './abilities.js';

export function nearestKeeper(state, golem) {
  let best = null;
  let bestDist = Infinity;
  for (const u of state.units) {
    if (!u.alive || u.side !== 'player') continue;
    const d = manhattan(golem, u);
    if (d < bestDist) { bestDist = d; best = u; }
  }
  return best;
}

// Best tile to end movement on: closest to the target, ember heavily taxed.
export function chooseGolemMove(state, golem, target) {
  const reach = reachableTiles(golem, golem.moveLeft, state.units);
  let best = { col: golem.col, row: golem.row, cost: 0 };
  let bestScore = manhattan(golem, target) * 10 + (terrainAt(golem.col, golem.row) === TERRAIN.EMBER ? 25 : 0);
  for (const tile of reach.values()) {
    const dist = Math.abs(tile.col - target.col) + Math.abs(tile.row - target.row);
    const inRange = dist <= golem.def.range ? -30 : 0;
    const emberTax = terrainAt(tile.col, tile.row) === TERRAIN.EMBER ? 25 : 0;
    const score = dist * 10 + emberTax + inRange + tile.cost;
    if (score < bestScore) { bestScore = score; best = tile; }
  }
  return best;
}

export function runGolemTurn(state, golem) {
  const target = nearestKeeper(state, golem);
  if (!target) return 'no target';
  if (manhattan(golem, target) > golem.def.range) {
    const dest = chooseGolemMove(state, golem, target);
    golem.col = dest.col;
    golem.row = dest.row;
    golem.moveLeft = Math.max(0, golem.moveLeft - (dest.cost || 0));
  }
  const victim = state.units
    .filter((u) => u.alive && u.side === 'player' && manhattan(golem, u) <= golem.def.range)
    .sort((a, b) => a.hp - b.hp)[0];
  if (victim) {
    resolveAttack(state, golem, victim);
    golem.acted = true;
    return 'attacked ' + victim.def.short;
  }
  return 'advanced';
}
