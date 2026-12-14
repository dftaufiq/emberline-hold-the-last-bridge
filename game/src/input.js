// Mouse and keyboard input. Click blue tiles to move, red-edged golems to
// strike (hover first for the damage preview), Q for the class ability,
// Space to end the activation, arrows + Enter for full keyboard play.
import { BOARD_X, BOARD_Y, TILE, COLS, ROWS } from './board.js';
import { activeUnit } from './turn-order.js';
import { playerMoveTo, playerAttack, playerAbility, endActivation, startPlay, unitAt } from './state.js';

export const ABILITY_BUTTON = { x: 766 + 18, y: 216, w: 300, h: 50 };
export const END_BUTTON = { x: 766 + 330, y: 216, w: 166, h: 50 };
export const START_BUTTON = { x: 243, y: 392, w: 280, h: 62 };

function inside(p, box) { return p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h; }

export function tileFromPoint(p) {
  const col = Math.floor((p.x - BOARD_X) / TILE);
  const row = Math.floor((p.y - BOARD_Y) / TILE);
  return col >= 0 && col < COLS && row >= 0 && row < ROWS ? { col, row } : null;
}

export function handleClick(state, p, restart) {
  if (state.phase === 'title') {
    if (inside(p, START_BUTTON)) { startPlay(state); state.banner = null; }
    return;
  }
  if (state.phase === 'won' || state.phase === 'lost') { restart(); return; }
  state.banner = null;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player') return;
  if (inside(p, END_BUTTON)) { endActivation(state); return; }
  if (inside(p, ABILITY_BUTTON)) {
    if (unit.kind === 'knight' && !unit.acted) { playerAbility(state, unit.col, unit.row); }
    else if (!unit.acted) state.mode = state.mode === 'ability' ? 'move' : 'ability';
    return;
  }
  const tile = tileFromPoint(p);
  if (!tile) return;
  state.cursor = tile;
  const target = unitAt(state, tile.col, tile.row);
  if (state.mode === 'ability') {
    if (playerAbility(state, tile.col, tile.row)) return;
    state.message = 'Ability needs a target in range — or press Q to cancel.';
    return;
  }
  if (target && target.side === 'enemy') {
    if (!playerAttack(state, tile.col, tile.row)) {
      state.message = `Out of range — ${unit.def.name} strikes at range ${unit.def.range}. Move closer (blue tiles).`;
    }
    return;
  }
  if (!playerMoveTo(state, tile.col, tile.row)) {
    state.message = 'That tile is not reachable this turn (blue tiles only; pillars block).';
  }
}

export function handleKey(state, key, restart) {
  if (key === 'r' || key === 'R') { restart(); return; }
  if (state.phase === 'title') {
    if (key === 'Enter' || key === ' ') { startPlay(state); state.banner = null; }
    return;
  }
  if (state.phase !== 'play') return;
  state.banner = null;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player') return;
  const c = state.cursor;
  if (key === 'ArrowLeft') c.col = Math.max(0, c.col - 1);
  else if (key === 'ArrowRight') c.col = Math.min(COLS - 1, c.col + 1);
  else if (key === 'ArrowUp') c.row = Math.max(0, c.row - 1);
  else if (key === 'ArrowDown') c.row = Math.min(ROWS - 1, c.row + 1);
  else if (key === ' ') { endActivation(state); }
  else if (key === 'q' || key === 'Q') {
    if (unit.kind === 'knight' && !unit.acted) playerAbility(state, unit.col, unit.row);
    else if (!unit.acted) state.mode = state.mode === 'ability' ? 'move' : 'ability';
  } else if (key === 'Enter') {
    handleClick(state, { x: BOARD_X + c.col * TILE + TILE / 2, y: BOARD_Y + c.row * TILE + TILE / 2 }, restart);
  }
  state.hover = { ...state.cursor };
}
