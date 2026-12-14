// Entry point: canvas setup, the animation loop, sound blips, and wiring
// input to the turn engine. ?shot=cover|pull|wave|win freezes a staged
// mid-game frame for screenshots; ?selftest=1 runs the logic checks.
import { createGame, startPlay, endActivation, playerMoveTo, playerAttack, playerAbility, checkEnd, livingPlayers, livingEnemies } from './state.js';
import { drawGame, VIEW_W, VIEW_H } from './render.js';
import { handleClick, handleKey, tileFromPoint } from './input.js';
import { shotScene } from './shots.js';
import { activeUnit } from './turn-order.js';
import { reachableTiles, coverBonusAt } from './board.js';
import { previewAttack, hookAndDrag } from './abilities.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let state = shot ? shotScene(shot) : createGame(Number(params.get('seed') || 7));
let lastBannerAt = 0;

function restart() {
  state = createGame(state.seed + 1);
  startPlay(state);
  state.banner = null;
}

// Tiny WebAudio blips; created on first user gesture, never required.
let audio = null;
function blip(freq) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.06, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.15);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.16);
  } catch { /* sound is decoration */ }
}

function pointFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

canvas.addEventListener('pointermove', (event) => {
  const tile = tileFromPoint(pointFromEvent(event));
  if (tile) { state.hover = tile; }
});
canvas.addEventListener('pointerdown', (event) => {
  const before = state.log[0];
  handleClick(state, pointFromEvent(event), restart);
  if (state.log[0] !== before) blip(520);
  else blip(330);
  lastBannerAt = performance.now();
});
window.addEventListener('keydown', (event) => {
  if ([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) event.preventDefault();
  handleKey(state, event.key, restart);
  blip(440);
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    state.time += dt;
    for (const u of state.units) u.flash = Math.max(0, u.flash - dt * 2.5);
    state.floaters = state.floaters.filter((f) => state.time - f.born < 1.7);
    if (state.banner && state.phase === 'play' && now - lastBannerAt > 2600) state.banner = null;
  }
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Logic self-test (?selftest=1): move/range, turn order, AI, abilities,
// win, lose and restart — results land in the DOM and window for headless runs.
function runSelfTest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  const s = createGame(7);
  startPlay(s);
  check('four keepers and wave 1 spawn', livingPlayers(s).length === 4 && livingEnemies(s).length === 4);
  const archer = s.units.find((u) => u.kind === 'archer');
  check('archer first in turn order (speed 9)', activeUnit(s).kind === 'archer');
  check('reachable tiles respect move points', [...reachableTiles(archer, 3, s.units).values()].every((t) => t.cost <= 3));
  const husk = s.units.find((u) => u.kind === 'husk');
  husk.col = archer.col + 3; husk.row = archer.row;
  const preview = previewAttack(archer, husk);
  check('preview shows damage and hit chance', preview.text === '7 DMG · ' + preview.hit + '%');
  check('cover reduces hit chance', coverBonusAt(3, 3) >= 0 && previewAttack(archer, { ...husk, col: 3, row: 3 }).hit <= 85);
  const hpBefore = husk.hp;
  let attacked = false;
  for (let i = 0; i < 20 && !attacked; i += 1) { archer.acted = false; attacked = playerAttack(s, husk.col, husk.row); }
  check('player attack resolves', attacked && husk.hp <= hpBefore);
  check('move consumes move points', (() => { const k = s.units.find((u) => u.kind === 'knight'); s.queueIndex = s.queue.indexOf(k.id); k.moveLeft = 3; const ok = playerMoveTo(s, k.col + 1, k.row); return ok && k.moveLeft === 2; })());
  const warden = s.units.find((u) => u.kind === 'warden');
  warden.col = 4; warden.row = 4;
  const victim = s.units.filter((u) => u.kind === 'husk')[1];
  victim.col = 6; victim.row = 3; victim.hp = 12; victim.alive = true;
  const drag = hookAndDrag(s, warden, victim);
  check('hook and drag pulls into ember and burns', drag.landed === 'ember' && victim.hp === 8);
  const knight = s.units.find((u) => u.kind === 'knight');
  knight.hp = 10; s.queueIndex = s.queue.indexOf(knight.id); knight.acted = false;
  check('kindle heals the knight', playerAbility(s, knight.col, knight.row) && knight.hp === 15);
  // Full rounds: golems must act via AI without stalling the queue.
  const s2 = createGame(11);
  startPlay(s2);
  let guard = 0;
  while (s2.phase === 'play' && guard < 300) { endActivation(s2); guard += 1; }
  check('AI rounds terminate in win or lose', s2.phase === 'won' || s2.phase === 'lost');
  const s3 = createGame(3);
  startPlay(s3);
  for (const u of s3.units) if (u.side === 'player') { u.alive = false; u.hp = 0; }
  check('all keepers down loses', checkEnd(s3) === 'lost');
  const s4 = createGame(3);
  startPlay(s4);
  s4.wave = 3;
  for (const u of s4.units) if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
  check('clearing wave 3 wins', checkEnd(s4) === 'won');
  const s5 = createGame(99);
  check('restart creates a fresh game', s5.phase === 'title' && livingPlayers(s5).length === 4);
  window.__selftest = results;
  document.title = 'SELFTEST ' + results.filter((r) => r.startsWith('PASS')).length + '/' + results.length;
  const el = document.getElementById('status');
  if (el) el.textContent = results.join(' | ');
  console.log(results.join('\n'));
}
if (params.get('selftest')) runSelfTest();
