// Combat resolution and the four keeper abilities. Every attack is previewed
// before it is confirmed: damage, hit chance, and why cover changed the odds.
import { coverBonusAt, manhattan, terrainAt, TERRAIN, isWalkable } from './board.js';

export const BASE_HIT = 85;
export const EMBER_BURN = 2;
// Named ability tuning (values unchanged): Kindle heal per keeper, Hook &
// Drag pull distance, and the immediate burn for landing in the chasm.
export const KINDLE_HEAL = 5;
export const HOOK_DRAG_TILES = 2;
export const EMBER_LANDING_BURN = 4;

// What the big preview box shows for attacker -> target.
export function previewAttack(attacker, target, opts = {}) {
  const cover = opts.ignoreCover ? 0 : coverBonusAt(target.col, target.row);
  const hit = Math.max(5, Math.min(100, BASE_HIT - cover));
  const damage = opts.damage ?? attacker.def.damage;
  return {
    damage, hit, cover,
    lethal: damage >= target.hp,
    reason: cover ? `cover +${cover}% dodge` : 'open ground',
    text: `${damage} DMG · ${hit}%`,
  };
}

export function addFloater(state, col, row, text, color) {
  state.floaters.push({ col, row, text, color, born: state.time });
}

export function logLine(state, text) {
  state.log.unshift(text);
  state.log = state.log.slice(0, 5);
}

export function damageUnit(state, unit, amount, why) {
  unit.hp -= amount;
  unit.flash = 1;
  addFloater(state, unit.col, unit.row, `-${amount}`, '#ff5d5d');
  if (unit.hp <= 0 && unit.alive) {
    unit.hp = 0;
    unit.alive = false;
    addFloater(state, unit.col, unit.row, unit.side === 'player' ? 'LANTERN OUT' : 'SHATTERED', '#ffffff');
    logLine(state, `${unit.def.name} falls${why ? ' (' + why + ')' : ''}.`);
    if (unit.side === 'player') state.lanternsOut += 1;
  }
  return unit.alive;
}

export function healUnit(state, unit, amount) {
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += healed;
  if (healed > 0) addFloater(state, unit.col, unit.row, `+${healed}`, '#8dff8d');
  return healed;
}

// One attack roll. Returns a report the UI can explain ("missed: cover").
export function resolveAttack(state, attacker, target, opts = {}) {
  const preview = previewAttack(attacker, target, opts);
  const roll = Math.floor(state.rng() * 100);
  if (roll < preview.hit) {
    damageUnit(state, target, preview.damage);
    logLine(state, `${attacker.def.short} hits ${target.def.short} for ${preview.damage}.`);
    return { hit: true, ...preview };
  }
  addFloater(state, target.col, target.row, preview.cover ? 'MISS · COVER' : 'MISS', '#cfe8ff');
  logLine(state, `${attacker.def.short} misses ${target.def.short} (${preview.reason}).`);
  return { hit: false, ...preview };
}

// Knight: Kindle — heal self and adjacent allies.
export function kindleLanterns(state, knight) {
  let total = healUnit(state, knight, KINDLE_HEAL);
  for (const u of state.units) {
    if (u.alive && u.side === 'player' && u !== knight && manhattan(knight, u) === 1) {
      total += healUnit(state, u, KINDLE_HEAL);
    }
  }
  addFloater(state, knight.col, knight.row, 'KINDLE ✦', '#ffd166');
  logLine(state, `Knight kindles the lanterns (+${total} HP).`);
  return total;
}

// Alchemist: Cross Flask — burst on the target tile and its 4 neighbours.
export function crossFlaskTiles(col, row) {
  return [{ col, row }, { col: col + 1, row }, { col: col - 1, row }, { col, row: row + 1 }, { col, row: row - 1 }]
    .filter((t) => t.col >= 0 && t.col < 9 && t.row >= 0 && t.row < 7);
}

export function throwCrossFlask(state, alchemist, col, row) {
  let hits = 0;
  for (const t of crossFlaskTiles(col, row)) {
    const victim = state.units.find((u) => u.alive && u.side === 'enemy' && u.col === t.col && u.row === t.row);
    if (victim) { resolveAttack(state, alchemist, victim, { damage: 5 }); hits += 1; }
  }
  addFloater(state, col, row, 'CROSS FLASK ✦', '#b8f26d');
  logLine(state, `Alchemist's flask bursts in a cross (${hits} golem${hits === 1 ? '' : 's'}).`);
  return hits;
}

// Warden: Hook & Drag — pull a golem up to 2 tiles toward the warden.
// Landing in the ember chasm burns it immediately; that is the combo.
export function hookAndDrag(state, warden, target) {
  const from = { col: target.col, row: target.row };
  for (let step = 0; step < HOOK_DRAG_TILES; step += 1) {
    const dc = Math.sign(warden.col - target.col);
    const dr = Math.sign(warden.row - target.row);
    const options = Math.abs(warden.col - target.col) >= Math.abs(warden.row - target.row)
      ? [[dc, 0], [0, dr]] : [[0, dr], [dc, 0]];
    let moved = false;
    for (const [mc, mr] of options) {
      if (!mc && !mr) continue;
      const col = target.col + mc;
      const row = target.row + mr;
      const occupied = state.units.some((u) => u.alive && u !== target && u.col === col && u.row === row);
      if (isWalkable(col, row) && !occupied && !(col === warden.col && row === warden.row)) {
        target.col = col; target.row = row; moved = true; break;
      }
    }
    if (!moved) break;
  }
  const landed = terrainAt(target.col, target.row);
  addFloater(state, target.col, target.row, 'DRAGGED!', '#f15bb5');
  logLine(state, `Warden drags ${target.def.short} from (${from.col},${from.row}) to (${target.col},${target.row}).`);
  if (landed === TERRAIN.EMBER) {
    damageUnit(state, target, EMBER_LANDING_BURN, 'ember chasm');
    addFloater(state, target.col, target.row, `EMBER BURN -${EMBER_LANDING_BURN}`, '#ffb347');
    logLine(state, `${target.def.short} lands in the ember chasm (-${EMBER_LANDING_BURN}).`);
  }
  return { from, to: { col: target.col, row: target.row }, landed };
}

// Ember tiles burn at the end of a unit's activation.
export function applyEmberBurn(state, unit) {
  if (unit.alive && terrainAt(unit.col, unit.row) === TERRAIN.EMBER) {
    damageUnit(state, unit, EMBER_BURN, 'ember');
    logLine(state, `${unit.def.short} burns in the ember (-${EMBER_BURN}).`);
    return true;
  }
  return false;
}
