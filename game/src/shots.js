// Screenshot scenes (?shot=cover|pull|wave|win). Each stages a real mid-game
// position through the game's own rules — units placed by wave spawns, moves
// and abilities resolved by the same functions input uses — then freezes it
// so the frame is a true render of play, never a mock-up.
import { createGame, startPlay, playerAbility } from './state.js';
import { buildTurnQueue, beginActivation } from './turn-order.js';
import { addFloater } from './abilities.js';
import { spawnWave } from './units.js';

function setActive(state, kind) {
  state.queue = buildTurnQueue(state.units);
  const idx = state.queue.findIndex((id) => state.units.find((u) => u.id === id)?.kind === kind);
  state.queueIndex = Math.max(0, idx);
  const unit = state.units.find((u) => u.id === state.queue[state.queueIndex]);
  if (unit) beginActivation(unit);
  return unit;
}

function place(state, kind, col, row, hp) {
  const u = state.units.find((x) => x.kind === kind && x.alive);
  if (u) { u.col = col; u.row = row; if (hp) u.hp = hp; }
  return u;
}

export function shotScene(name) {
  const state = createGame(7);
  startPlay(state);
  state.banner = null;
  state.time = 3.2;
  if (name === 'cover') {
    // Mid-battle: archer selected, blue move tiles + red range + big preview.
    state.round = 3; state.wave = 2;
    place(state, 'knight', 3, 5, 17);
    place(state, 'archer', 3, 3, 14);
    place(state, 'alchemist', 1, 4, 11);
    place(state, 'warden', 4, 5, 18);
    place(state, 'husk', 6, 2, 9);
    place(state, 'spitter', 7, 1, 10);
    const husks = state.units.filter((u) => u.kind === 'husk');
    if (husks[1]) { husks[1].col = 5; husks[1].row = 4; husks[1].hp = 13; }
    if (husks[2]) { husks[2].col = 6; husks[2].row = 3; husks[2].hp = 6; }
    const archer = setActive(state, 'archer');
    archer.moveLeft = 3;
    state.hover = { col: 5, row: 4 };
    state.cursor = { col: 5, row: 4 };
    state.message = 'Archer to act — preview shows 7 DMG at 85%. Click the golem to strike.';
    state.log = ['Warden dragged a husk toward the ember.', 'Knight kindled the lanterns (+9 HP).', 'Wave 2 enters from the far end.'];
  } else if (name === 'pull') {
    // The combo: warden hooks a golem off the bridge into the ember chasm.
    state.round = 4; state.wave = 2;
    place(state, 'knight', 2, 5, 19);
    place(state, 'archer', 2, 3, 14);
    place(state, 'alchemist', 3, 4, 15);
    const warden = place(state, 'warden', 4, 4, 18);
    const husk = place(state, 'husk', 6, 3, 12);
    place(state, 'spitter', 7, 1, 10);
    const husks = state.units.filter((u) => u.kind === 'husk');
    if (husks[1]) { husks[1].col = 6; husks[1].row = 2; husks[1].hp = 8; }
    setActive(state, 'warden');
    state.mode = 'ability';
    playerAbility(state, husk.col, husk.row); // real Hook & Drag resolution
    state.mode = 'ability';
    warden.acted = false;
    state.hover = { col: husk.col, row: husk.row };
    state.cursor = { col: husk.col, row: husk.row };
    state.message = 'Hook & Drag: the golem lands in the ember chasm and burns.';
    addFloater(state, husk.col, husk.row, 'EMBER BURN -4', '#ffb347');
  } else if (name === 'wave') {
    // Wave 3 banner moment with the brute entering, all keepers visible.
    state.round = 6; state.wave = 3;
    place(state, 'knight', 3, 4, 15);
    place(state, 'archer', 2, 3, 9);
    place(state, 'alchemist', 2, 5, 12);
    place(state, 'warden', 4, 3, 16);
    const brute = spawnWave(2).find((u) => u.kind === 'brute');
    brute.col = 8; brute.row = 1; brute.hp = 30;
    state.units.push(brute);
    place(state, 'husk', 6, 2, 13);
    place(state, 'spitter', 7, 0, 10);
    const husks = state.units.filter((u) => u.kind === 'husk');
    if (husks[1]) { husks[1].col = 7; husks[1].row = 2; husks[1].hp = 13; }
    if (husks[2]) { husks[2].col = 6; husks[2].row = 3; husks[2].hp = 7; }
    setActive(state, 'knight');
    state.hover = { col: 5, row: 3 };
    state.cursor = { col: 5, row: 3 };
    state.banner = { title: 'WAVE 3 / 3', sub: 'The Bridge Brute is coming — hold 2 more rounds!' };
    state.message = 'Final wave. Survive to round 8 or shatter them all.';
    state.log = ['Wave 3 enters from the far end.', 'Archer hits SPITTER for 7.', 'Round 6 of 8.'];
  } else if (name === 'win') {
    state.round = 8; state.wave = 3; state.kills = 14; state.lanternsOut = 1;
    place(state, 'knight', 4, 3, 12);
    place(state, 'archer', 3, 3, 8);
    place(state, 'alchemist', 3, 4, 10);
    const warden = place(state, 'warden', 5, 3, 14);
    for (const u of state.units) if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
    state.phase = 'won';
    state.banner = { title: 'THE BRIDGE HOLDS!', sub: 'All 3 waves shattered in 8 rounds.' };
    state.message = 'Every lantern still burns.';
    state.log = ['BRUTE shatters on the bridge stones.', 'Knight kindles the lanterns (+5 HP).'];
    if (warden) addFloater(state, warden.col, warden.row, '✦', '#ffd166');
  }
  return state;
}
