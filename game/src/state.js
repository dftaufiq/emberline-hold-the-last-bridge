// Game state and the turn engine: rounds, waves, win/lose, and the player
// actions (move, attack, ability, end turn) that input and shots both call.
import { manhattan, reachableTiles, attackTiles } from './board.js';
import { spawnKeepers, spawnWave, resetUnitIds, WAVES } from './units.js';
import { buildTurnQueue, activeUnit, beginActivation } from './turn-order.js';
import { resolveAttack, kindleLanterns, throwCrossFlask, hookAndDrag, applyEmberBurn, logLine, previewAttack } from './abilities.js';
import { runGolemTurn } from './ai.js';

export const SURVIVE_ROUNDS = 8;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(seed = 7) {
  resetUnitIds();
  const state = {
    seed, rng: mulberry32(seed), time: 0, phase: 'title',
    units: [...spawnKeepers(), ...spawnWave(0)],
    round: 1, wave: 1, queue: [], queueIndex: 0,
    mode: 'move', hover: null, cursor: { col: 1, row: 5 },
    log: [], floaters: [], banner: null, lanternsOut: 0, kills: 0,
    message: 'Hold the bridge. Click a blue tile to move, a golem to strike.',
  };
  state.queue = buildTurnQueue(state.units);
  const first = activeUnit(state);
  if (first) beginActivation(first);
  logLine(state, 'Wave 1 shambles onto the bridge.');
  return state;
}

export function livingPlayers(state) { return state.units.filter((u) => u.alive && u.side === 'player'); }
export function livingEnemies(state) { return state.units.filter((u) => u.alive && u.side === 'enemy'); }

export function moveTilesFor(state) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player' || state.phase !== 'play') return new Map();
  return reachableTiles(unit, unit.moveLeft, state.units);
}

export function targetTilesFor(state) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player' || unit.acted) return [];
  const range = state.mode === 'ability' && unit.kind === 'archer' ? 4
    : state.mode === 'ability' && unit.kind === 'warden' ? 3
    : unit.def.range;
  return attackTiles(unit, range);
}

export function unitAt(state, col, row) {
  return state.units.find((u) => u.alive && u.col === col && u.row === row) || null;
}

// The preview for whatever the cursor/hover is pointing at, or null.
export function currentPreview(state) {
  const unit = activeUnit(state);
  const spot = state.hover || state.cursor;
  if (!unit || unit.side !== 'player' || unit.acted || !spot) return null;
  const target = unitAt(state, spot.col, spot.row);
  if (!target || target.side !== 'enemy') return null;
  if (state.mode === 'ability' && unit.kind === 'warden') {
    return manhattan(unit, target) <= 3
      ? { damage: 4, hit: 100, cover: 0, lethal: false, reason: 'drag 2 tiles', text: 'DRAG 2 · into ember -4', target }
      : null;
  }
  const range = state.mode === 'ability' && unit.kind === 'archer' ? 4 : unit.def.range;
  if (manhattan(unit, target) > range) return null;
  const p = previewAttack(unit, target, { ignoreCover: state.mode === 'ability' && unit.kind === 'archer' });
  return { ...p, target };
}

export function playerMoveTo(state, col, row) {
  const unit = activeUnit(state);
  const tile = moveTilesFor(state).get(col + ',' + row);
  if (!unit || !tile) return false;
  unit.col = col; unit.row = row;
  unit.moveLeft -= tile.cost;
  state.message = `${unit.def.name} moves. ${unit.moveLeft} move left — strike, use ${unit.def.ability}, or End Turn.`;
  return true;
}

export function playerAttack(state, col, row) {
  const unit = activeUnit(state);
  const target = unitAt(state, col, row);
  if (!unit || unit.acted || !target || target.side !== 'enemy') return false;
  if (state.mode === 'ability') return playerAbility(state, col, row);
  if (manhattan(unit, target) > unit.def.range) return false;
  const before = target.alive;
  resolveAttack(state, unit, target);
  if (before && !target.alive) state.kills += 1;
  unit.acted = true;
  checkEnd(state);
  return true;
}

export function playerAbility(state, col, row) {
  const unit = activeUnit(state);
  if (!unit || unit.acted) return false;
  const target = unitAt(state, col, row);
  if (unit.kind === 'knight') {
    kindleLanterns(state, unit);
  } else if (unit.kind === 'archer') {
    if (!target || target.side !== 'enemy' || manhattan(unit, target) > 4) return false;
    const before = target.alive;
    resolveAttack(state, unit, target, { ignoreCover: true });
    if (before && !target.alive) state.kills += 1;
  } else if (unit.kind === 'alchemist') {
    if (manhattan(unit, { col, row }) > 3) return false;
    throwCrossFlask(state, unit, col, row);
  } else if (unit.kind === 'warden') {
    if (!target || target.side !== 'enemy' || manhattan(unit, target) > 3) return false;
    const before = target.alive;
    hookAndDrag(state, unit, target);
    if (before && !target.alive) state.kills += 1;
  }
  unit.acted = true;
  state.mode = 'move';
  checkEnd(state);
  return true;
}

export function checkEnd(state) {
  if (state.phase !== 'play') return state.phase;
  if (livingPlayers(state).length === 0) {
    state.phase = 'lost';
    state.banner = { title: 'ALL LANTERNS OUT', sub: 'The bridge goes dark.' };
  } else if (state.wave >= WAVES.length && livingEnemies(state).length === 0) {
    state.phase = 'won';
    state.banner = { title: 'THE BRIDGE HOLDS!', sub: `All 3 waves shattered in ${state.round} rounds.` };
  } else if (state.round > SURVIVE_ROUNDS) {
    state.phase = 'won';
    state.banner = { title: 'DAWN BREAKS — YOU HELD!', sub: `Survived ${SURVIVE_ROUNDS} rounds on the bridge.` };
  }
  return state.phase;
}

function maybeNextWave(state) {
  if (livingEnemies(state).length > 0 || state.wave >= WAVES.length) return false;
  state.wave += 1;
  const fresh = spawnWave(state.wave - 1);
  state.units.push(...fresh);
  state.banner = { title: `WAVE ${state.wave} / 3`, sub: state.wave === 3 ? 'The Bridge Brute is coming.' : 'More golems on the bridge!' };
  logLine(state, `Wave ${state.wave} enters from the far end.`);
  return true;
}

// Advance to the next activation; golems act immediately, keepers wait for input.
export function endActivation(state) {
  const unit = activeUnit(state);
  if (unit) applyEmberBurn(state, unit);
  checkEnd(state);
  if (state.phase !== 'play') return;
  state.mode = 'move';
  state.queueIndex += 1;
  while (true) {
    if (state.queueIndex >= state.queue.length) {
      state.round += 1;
      maybeNextWave(state);
      checkEnd(state);
      if (state.phase !== 'play') return;
      state.queue = buildTurnQueue(state.units);
      state.queueIndex = 0;
      logLine(state, `Round ${state.round} of ${SURVIVE_ROUNDS}.`);
    }
    const next = activeUnit(state);
    if (!next || !next.alive) { state.queueIndex += 1; continue; }
    beginActivation(next);
    state.cursor = { col: next.col, row: next.row };
    if (next.side === 'enemy') {
      runGolemTurn(state, next);
      applyEmberBurn(state, next);
      checkEnd(state);
      if (state.phase !== 'play') return;
      state.queueIndex += 1;
      continue;
    }
    state.message = `${next.def.name} to act — blue tiles move, red edges strike.`;
    return;
  }
}

export function startPlay(state) {
  state.phase = 'play';
  state.banner = { title: 'WAVE 1 / 3', sub: 'Hold the last bridge for 8 rounds.' };
  return state;
}
