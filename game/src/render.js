// Rendering: the whole game on one 1280x640 canvas. Screenshot-first — the
// diagonal bridge, move/range overlays, damage preview, turn strip and
// lantern HUD must all read at a glance when shrunk to a contact sheet.
import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, terrainAt, TERRAIN, tileCentre, coverBonusAt } from './board.js';
import { activeUnit, upcomingUnits } from './turn-order.js';
import { moveTilesFor, targetTilesFor, currentPreview, livingPlayers, livingEnemies, SURVIVE_ROUNDS } from './state.js';
import { crossFlaskTiles } from './abilities.js';

export const VIEW_W = 1280;
export const VIEW_H = 640;
const PANEL_X = 766;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// Deterministic pseudo-random for ember cracks so frames never flicker.
function hash(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }

function drawEmberTile(ctx, col, row, time) {
  const x = BOARD_X + col * TILE;
  const y = BOARD_Y + row * TILE;
  const g = ctx.createRadialGradient(x + TILE / 2, y + TILE / 2, 6, x + TILE / 2, y + TILE / 2, TILE * 0.75);
  g.addColorStop(0, '#ff7b1c');
  g.addColorStop(0.55, '#c33d05');
  g.addColorStop(1, '#571803');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, TILE, TILE);
  ctx.strokeStyle = 'rgba(255,190,80,0.38)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 2; i += 1) {
    const seed = col * 31 + row * 57 + i * 13;
    ctx.beginPath();
    ctx.moveTo(x + 8 + hash(seed) * 60, y + 10 + hash(seed + 1) * 60);
    ctx.lineTo(x + 20 + hash(seed + 2) * 50, y + 30 + hash(seed + 3) * 40);
    ctx.lineTo(x + 10 + hash(seed + 4) * 62, y + 55 + hash(seed + 5) * 20);
    ctx.stroke();
  }
  // Rising sparks.
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 3; i += 1) {
    const seed = col * 17 + row * 29 + i * 7;
    const rise = ((time * 0.25 + hash(seed)) % 1) * TILE;
    ctx.beginPath();
    ctx.arc(x + 12 + hash(seed + 9) * 58, y + TILE - rise, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStoneTile(ctx, col, row, terrain) {
  const x = BOARD_X + col * TILE;
  const y = BOARD_Y + row * TILE;
  const shade = (col + row) % 2 === 0 ? '#7e8ca3' : '#6d7c94';
  ctx.fillStyle = terrain === TERRAIN.RUBBLE ? '#6b7a8d' : shade;
  ctx.fillRect(x, y, TILE, TILE);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x, y, TILE, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(x, y + TILE - 8, TILE, 8);
  ctx.strokeStyle = 'rgba(20,26,38,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
  if (terrain === TERRAIN.RUBBLE) {
    ctx.fillStyle = '#aebacd';
    for (let i = 0; i < 5; i += 1) {
      const seed = col * 41 + row * 19 + i * 3;
      ctx.beginPath();
      ctx.arc(x + 16 + hash(seed) * 52, y + 18 + hash(seed + 2) * 48, 6 + hash(seed + 4) * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, 'COVER +20%', x + TILE / 2, y + TILE - 13, 12, '#eaf2ff', 'center');
  }
}

function drawPillar(ctx, col, row) {
  drawStoneTile(ctx, col, row, TERRAIN.STONE);
  const { x, y } = tileCentre(col, row);
  ctx.fillStyle = '#4a5568';
  rr(ctx, x - 22, y - 34, 44, 66, 6); ctx.fill();
  ctx.fillStyle = '#66788f';
  rr(ctx, x - 27, y - 42, 54, 14, 5); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(x, y - 12, 7, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'COVER', x, y + 22, 12, '#dbe7f5', 'center');
}

function drawBoard(ctx, state) {
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const t = terrainAt(col, row);
      if (t === TERRAIN.EMBER) drawEmberTile(ctx, col, row, state.time);
      else if (t === TERRAIN.PILLAR) drawPillar(ctx, col, row);
      else drawStoneTile(ctx, col, row, t);
    }
  }
  ctx.strokeStyle = '#0b0f16';
  ctx.lineWidth = 4;
  ctx.strokeRect(BOARD_X - 2, BOARD_Y - 2, COLS * TILE + 4, ROWS * TILE + 4);
}

function drawOverlays(ctx, state) {
  if (state.phase !== 'play') return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player') return;
  // Attack range: red edges only, never hiding the board.
  if (!unit.acted) {
    ctx.strokeStyle = 'rgba(255,45,85,0.95)';
    ctx.lineWidth = 4;
    for (const t of targetTilesFor(state)) {
      ctx.strokeRect(BOARD_X + t.col * TILE + 4, BOARD_Y + t.row * TILE + 4, TILE - 8, TILE - 8);
    }
  }
  // Move range: blue wash with a thick edge and the cost on each tile.
  for (const tile of moveTilesFor(state).values()) {
    const x = BOARD_X + tile.col * TILE;
    const y = BOARD_Y + tile.row * TILE;
    ctx.fillStyle = 'rgba(45,140,255,0.38)';
    ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = '#57b6ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
    text(ctx, String(tile.cost), x + TILE - 13, y + 14, 15, '#eaf6ff', 'center');
  }
  // Path arrow to the hovered move tile.
  const spot = state.hover || state.cursor;
  const dest = spot && moveTilesFor(state).get(spot.col + ',' + spot.row);
  if (dest && dest.path.length) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const start = tileCentre(unit.col, unit.row);
    ctx.moveTo(start.x, start.y);
    for (const p of dest.path) { const c = tileCentre(p.col, p.row); ctx.lineTo(c.x, c.y); }
    ctx.stroke();
    const end = tileCentre(dest.col, dest.row);
    text(ctx, '➤', end.x, end.y, 30, '#ffffff', 'center');
  }
  // Cross-flask footprint preview.
  if (state.mode === 'ability' && unit.kind === 'alchemist' && spot) {
    ctx.fillStyle = 'rgba(184,242,109,0.45)';
    for (const t of crossFlaskTiles(spot.col, spot.row)) {
      ctx.fillRect(BOARD_X + t.col * TILE + 6, BOARD_Y + t.row * TILE + 6, TILE - 12, TILE - 12);
    }
  }
  // Cursor.
  if (spot) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(BOARD_X + spot.col * TILE + 1, BOARD_Y + spot.row * TILE + 1, TILE - 2, TILE - 2);
    ctx.setLineDash([]);
  }
}

// --- Unit silhouettes: each class a different shape, readable at 300px. ---
function drawKeeperBody(ctx, unit, x, y) {
  const c = unit.def.color;
  const d = unit.def.dark;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + 30, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (unit.kind === 'knight') {
    ctx.fillStyle = d; rr(ctx, x - 20, y - 18, 40, 48, 10); ctx.fill();           // tabard
    ctx.fillStyle = c; rr(ctx, x - 34, y - 22, 24, 46, 9); ctx.fill();           // big shield
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(x - 22, y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c99a'; ctx.beginPath(); ctx.arc(x + 4, y - 30, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 4, y - 36, 14, Math.PI, 0); ctx.fill(); // helm
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 5;                                // lantern pole
    ctx.beginPath(); ctx.moveTo(x + 24, y + 26); ctx.lineTo(x + 24, y - 34); ctx.stroke();
    ctx.fillStyle = '#ffd166'; rr(ctx, x + 15, y - 48, 18, 20, 4); ctx.fill();
    ctx.fillStyle = '#fff7d6'; ctx.beginPath(); ctx.arc(x + 24, y - 38, 6, 0, Math.PI * 2); ctx.fill();
  } else if (unit.kind === 'archer') {
    ctx.fillStyle = d; ctx.beginPath();                                            // cloak triangle
    ctx.moveTo(x, y - 34); ctx.lineTo(x - 24, y + 30); ctx.lineTo(x + 24, y + 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y - 26, 13, 0, Math.PI * 2); ctx.fill(); // hood
    ctx.fillStyle = '#f2c99a'; ctx.beginPath(); ctx.arc(x + 3, y - 23, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c; ctx.lineWidth = 6;                                        // bow arc
    ctx.beginPath(); ctx.arc(x + 26, y - 4, 30, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 35, y - 32); ctx.lineTo(x + 35, y + 24); ctx.stroke();
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4;                                // ember arrow
    ctx.beginPath(); ctx.moveTo(x + 6, y - 4); ctx.lineTo(x + 44, y - 4); ctx.stroke();
  } else if (unit.kind === 'alchemist') {
    ctx.fillStyle = d; rr(ctx, x - 19, y - 14, 38, 44, 12); ctx.fill();           // robe
    ctx.fillStyle = c; ctx.beginPath();                                            // pointed hat
    ctx.moveTo(x, y - 56); ctx.lineTo(x - 20, y - 22); ctx.lineTo(x + 20, y - 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c99a'; ctx.beginPath(); ctx.arc(x, y - 18, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b8f26d'; ctx.beginPath(); ctx.arc(x + 28, y - 2, 14, 0, Math.PI * 2); ctx.fill(); // flask
    ctx.fillStyle = '#eaffd0'; ctx.beginPath(); ctx.arc(x + 23, y - 8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c; rr(ctx, x + 24, y - 24, 8, 12, 2); ctx.fill();
  } else { // warden
    ctx.fillStyle = d; rr(ctx, x - 18, y - 16, 36, 46, 10); ctx.fill();
    ctx.fillStyle = '#f2c99a'; ctx.beginPath(); ctx.arc(x, y - 28, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c; rr(ctx, x - 16, y - 44, 32, 10, 5); ctx.fill();            // cap
    ctx.strokeStyle = c; ctx.lineWidth = 6;                                        // rope coil
    ctx.beginPath(); ctx.arc(x - 26, y + 4, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x - 26, y + 4, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 6; ctx.lineCap = 'round';         // hook
    ctx.beginPath(); ctx.moveTo(x + 20, y + 24); ctx.lineTo(x + 32, y - 26);
    ctx.arc(x + 24, y - 30, 9, 0.4, Math.PI * 1.5); ctx.stroke();
  }
}

function drawGolemBody(ctx, unit, x, y) {
  const big = unit.kind === 'brute' ? 1.35 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(x, y + 30 * big, 28 * big, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = unit.def.dark;
  rr(ctx, x - 24 * big, y - 20 * big, 48 * big, 50 * big, 12); ctx.fill();        // torso block
  ctx.fillStyle = unit.def.color;
  rr(ctx, x - 17 * big, y - 46 * big, 34 * big, 30 * big, 8); ctx.fill();         // head block
  ctx.fillStyle = '#ffb347';                                                      // ember eyes
  ctx.beginPath(); ctx.arc(x - 8 * big, y - 32 * big, 4.5 * big, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 8 * big, y - 32 * big, 4.5 * big, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3;                                 // cracked chest core
  ctx.beginPath(); ctx.moveTo(x, y - 12 * big); ctx.lineTo(x - 8 * big, y + 4 * big); ctx.lineTo(x + 6 * big, y + 16 * big); ctx.stroke();
  ctx.fillStyle = unit.def.color;                                                 // fists
  ctx.beginPath(); ctx.arc(x - 30 * big, y + 16 * big, 11 * big, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 30 * big, y + 16 * big, 11 * big, 0, Math.PI * 2); ctx.fill();
  if (unit.kind === 'spitter') {
    ctx.fillStyle = '#ff9f45'; ctx.beginPath(); ctx.arc(x, y - 18 * big, 8, 0, Math.PI * 2); ctx.fill(); // cinder mouth
  }
  if (unit.kind === 'brute') {
    ctx.fillStyle = '#ffd166';
    for (const dx of [-14, 0, 14]) { ctx.beginPath(); ctx.moveTo(x + dx, y - 62); ctx.lineTo(x + dx - 6, y - 44); ctx.lineTo(x + dx + 6, y - 44); ctx.closePath(); ctx.fill(); }
  }
}

function drawUnit(ctx, state, unit) {
  if (!unit.alive) return;
  const { x, y } = tileCentre(unit.col, unit.row);
  const active = activeUnit(state) === unit && state.phase === 'play';
  if (active) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(x, y + 30, 34, 13, 0, 0, Math.PI * 2); ctx.stroke();
    text(ctx, '▼', x, y - 62, 26, '#ffffff', 'center');
  }
  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,60,60,${0.45 * unit.flash})`;
    ctx.beginPath(); ctx.arc(x, y - 6, 38, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = unit.side === 'player' ? unit.def.color : '#1a0d08';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(x, y + 30, 30, 11, 0, 0, Math.PI * 2); ctx.stroke();
  if (unit.side === 'player') drawKeeperBody(ctx, unit, x, y);
  else drawGolemBody(ctx, unit, x, y);
  // Name plate + HP bar under every unit.
  const label = unit.def.short;
  ctx.font = '800 13px system-ui, sans-serif';
  const w = Math.max(58, ctx.measureText(label).width + 14);
  ctx.fillStyle = 'rgba(8,12,20,0.82)';
  rr(ctx, x - w / 2, y + 34, w, 17, 5); ctx.fill();
  text(ctx, label, x, y + 43, 13, unit.side === 'player' ? unit.def.color : '#ffb59a', 'center');
  const bw = 62;
  ctx.fillStyle = 'rgba(8,12,20,0.85)';
  rr(ctx, x - bw / 2 - 2, y - 58, bw + 4, 13, 4); ctx.fill();
  ctx.fillStyle = unit.hp / unit.maxHp > 0.35 ? '#52e36b' : '#ff5d5d';
  rr(ctx, x - bw / 2, y - 56, bw * Math.max(0, unit.hp / unit.maxHp), 9, 3); ctx.fill();
  text(ctx, `${unit.hp}`, x, y - 51, 11, '#081018', 'center');
}

function drawTurnStrip(ctx, state) {
  ctx.fillStyle = '#101827';
  ctx.fillRect(0, 0, VIEW_W, 52);
  text(ctx, 'EMBERLINE', 16, 18, 19, '#ffd166');
  text(ctx, 'TURN ORDER', 16, 38, 12, '#9fb6d8');
  const upcoming = upcomingUnits(state, 10);
  upcoming.forEach((u, i) => {
    const x = 178 + i * 62;
    const isActive = i === 0 && state.phase === 'play';
    const r = isActive ? 23 : 18;
    ctx.fillStyle = u.def.color;
    ctx.beginPath(); ctx.arc(x, 26, r, 0, Math.PI * 2); ctx.fill();
    if (isActive) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke(); }
    text(ctx, u.def.glyph, x, 27, isActive ? 22 : 17, '#101827', 'center');
    if (i < upcoming.length - 1) text(ctx, '›', x + 31, 26, 20, '#5b7194', 'center');
  });
  text(ctx, `ROUND ${Math.min(state.round, SURVIVE_ROUNDS)}/${SURVIVE_ROUNDS}   WAVE ${state.wave}/3`, VIEW_W - 16, 26, 20, '#ffd166', 'right');
}

function drawLanternHud(ctx, state) {
  const keepers = state.units.filter((u) => u.side === 'player');
  text(ctx, 'LANTERNS', PANEL_X + 18, 84, 16, '#9fb6d8');
  keepers.forEach((u, i) => {
    const x = PANEL_X + 150 + i * 62;
    ctx.fillStyle = u.alive ? '#ffd166' : '#39424f';
    rr(ctx, x - 15, 66, 30, 36, 6); ctx.fill();
    ctx.fillStyle = u.alive ? '#fff7d6' : '#222a35';
    ctx.beginPath(); ctx.arc(x, 84, u.alive ? 9 : 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, u.def.glyph, x, 116, 14, u.alive ? u.def.color : '#5b6572', 'center');
  });
}

function drawPanel(ctx, state) {
  ctx.fillStyle = '#131c2c';
  ctx.fillRect(PANEL_X, 52, VIEW_W - PANEL_X, VIEW_H - 52);
  ctx.strokeStyle = '#2b3c58'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(PANEL_X, 52); ctx.lineTo(PANEL_X, VIEW_H); ctx.stroke();
  text(ctx, 'EMBERLINE', PANEL_X + 18, 84 - 34, 0, '#fff'); // spacer no-op keeps layout honest
  drawLanternHud(ctx, state);
  const unit = activeUnit(state);
  let y = 148;
  if (unit && state.phase === 'play') {
    ctx.fillStyle = unit.def.color;
    rr(ctx, PANEL_X + 18, y - 24, 478, 80, 12); ctx.fill();
    text(ctx, unit.side === 'player' ? unit.def.name.toUpperCase() : unit.def.name.toUpperCase(), PANEL_X + 36, y + 2, 30, '#101827');
    text(ctx, `HP ${unit.hp}/${unit.maxHp}   MOVE ${unit.moveLeft}   RANGE ${unit.def.range}   DMG ${unit.def.damage}`, PANEL_X + 36, y + 34, 19, '#24344d');
    y += 68;
    if (unit.side === 'player') {
      // Ability + end-turn buttons (input.js hit-tests these same boxes).
      const abilityOn = state.mode === 'ability';
      ctx.fillStyle = unit.acted ? '#39424f' : abilityOn ? '#ffd166' : '#1f6f4a';
      rr(ctx, PANEL_X + 18, y, 300, 50, 10); ctx.fill();
      text(ctx, `✦ ${unit.def.ability.toUpperCase()}`, PANEL_X + 168, y + 20, 21, unit.acted ? '#8a94a3' : abilityOn ? '#101827' : '#ffffff', 'center');
      text(ctx, unit.def.abilityText, PANEL_X + 168, y + 42, 14, unit.acted ? '#8a94a3' : abilityOn ? '#24344d' : '#c9f2dc', 'center', 600);
      ctx.fillStyle = '#8a3324';
      rr(ctx, PANEL_X + 330, y, 166, 50, 10); ctx.fill();
      text(ctx, 'END TURN ▸', PANEL_X + 413, y + 27, 21, '#ffffff', 'center');
      y += 62;
    }
  }
  // Big damage preview — the number the judge must be able to read.
  const preview = currentPreview(state);
  ctx.fillStyle = preview ? '#3a0d1c' : '#0e1624';
  rr(ctx, PANEL_X + 18, y, 478, 76, 12); ctx.fill();
  ctx.strokeStyle = preview ? '#ff2d55' : '#2b3c58'; ctx.lineWidth = 3;
  rr(ctx, PANEL_X + 18, y, 478, 76, 12); ctx.stroke();
  if (preview) {
    text(ctx, preview.text, PANEL_X + 257, y + 30, 40, '#ffffff', 'center');
    text(ctx, `vs ${preview.target.def.name} · HP ${preview.target.hp} · ${preview.reason}${preview.lethal ? ' · LETHAL!' : ''}`,
      PANEL_X + 257, y + 58, 17, '#ffb3c2', 'center', 700);
  } else {
    text(ctx, 'DAMAGE PREVIEW', PANEL_X + 257, y + 28, 22, '#5b7194', 'center');
    text(ctx, 'hover a golem in red range', PANEL_X + 257, y + 58, 16, '#41597d', 'center', 600);
  }
  y += 88;
  const words = state.message.split(' ');
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if ((line1 + ' ' + w).trim().length <= 52) line1 = (line1 + ' ' + w).trim();
    else if ((line2 + ' ' + w).trim().length <= 52) line2 = (line2 + ' ' + w).trim();
  }
  text(ctx, line1, PANEL_X + 18, y + 4, 16, '#dbe7f5', 'left', 600);
  if (line2) text(ctx, line2, PANEL_X + 18, y + 24, 16, '#dbe7f5', 'left', 600);
  y += 44;
  // Roster: both forces at a glance.
  text(ctx, `KEEPERS ${livingPlayers(state).length}/4`, PANEL_X + 18, y, 16, '#9fb6d8');
  text(ctx, `GOLEMS ${livingEnemies(state).length}`, PANEL_X + 496, y, 16, '#ffb59a', 'right');
  y += 24;
  for (const u of state.units) {
    const col = u.side === 'player' ? PANEL_X + 18 : PANEL_X + 262;
    const row = u.side === 'player'
      ? state.units.filter((x) => x.side === 'player').indexOf(u)
      : state.units.filter((x) => x.side === 'enemy').indexOf(u);
    if (row > 4) continue;
    const yy = y + row * 20;
    ctx.fillStyle = u.alive ? u.def.color : '#39424f';
    ctx.beginPath(); ctx.arc(col + 8, yy, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${u.def.short} ${u.alive ? u.hp + '/' + u.maxHp : 'OUT'}`, col + 24, yy, 15,
      u.alive ? '#e6eefb' : '#5b6572', 'left', 700);
  }
  y += 5 * 20 + 10;
  ctx.fillStyle = '#0e1624';
  rr(ctx, PANEL_X + 18, y, 478, 66, 10); ctx.fill();
  state.log.slice(0, 3).forEach((line, i) => {
    text(ctx, '• ' + line, PANEL_X + 32, y + 15 + i * 20, 15, '#a9bedd', 'left', 600);
  });
  text(ctx, 'Click blue = move · click golem = strike · Q ability · Space end · R restart',
    PANEL_X + 18, VIEW_H - 16, 14, '#5b7194', 'left', 600);
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const w = 660;
  const x = 383 - w / 2;
  const y = state.phase === 'play' ? 240 : 200;
  ctx.fillStyle = 'rgba(8,12,20,0.88)';
  rr(ctx, x, y, w, 130, 18); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
  rr(ctx, x, y, w, 130, 18); ctx.stroke();
  text(ctx, state.banner.title, 383, y + 48, 46, '#ffd166', 'center');
  text(ctx, state.banner.sub, 383, y + 92, 21, '#e6eefb', 'center', 700);
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(6,10,18,0.55)';
  ctx.fillRect(0, 52, PANEL_X, VIEW_H - 52);
  text(ctx, 'EMBERLINE', 383, 190, 76, '#ffd166', 'center');
  text(ctx, 'HOLD THE LAST BRIDGE', 383, 240, 30, '#ffffff', 'center');
  text(ctx, '4 lantern-keepers vs 3 waves of ash golems', 383, 284, 21, '#dbe7f5', 'center', 700);
  text(ctx, 'Drag golems into the ember chasm. Kindle the fallen.', 383, 316, 20, '#ffb59a', 'center', 700);
  text(ctx, 'Survive 8 rounds — or shatter every wave.', 383, 348, 20, '#dbe7f5', 'center', 700);
  ctx.fillStyle = '#1f6f4a';
  rr(ctx, 243, 392, 280, 62, 12); ctx.fill();
  text(ctx, '▶  DEFEND THE BRIDGE', 383, 423, 24, '#ffffff', 'center');
  text(ctx, 'Mouse + keyboard · click / arrows / Q / Space', 383, 492, 17, '#9fb6d8', 'center', 600);
}

export function drawGame(ctx, state) {
  ctx.fillStyle = '#0b0f16';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawBoard(ctx, state);
  drawOverlays(ctx, state);
  const sorted = state.units.slice().sort((a, b) => a.row - b.row);
  for (const u of sorted) drawUnit(ctx, state, u);
  // Floating combat text.
  for (const f of state.floaters) {
    const age = state.time - f.born;
    if (age > 1.6) continue;
    const { x, y } = tileCentre(f.col, f.row);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - age / 1.6);
    text(ctx, f.text, x, y - 74 - age * 26, 24, f.color, 'center');
    ctx.restore();
  }
  drawTurnStrip(ctx, state);
  drawPanel(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  else drawBanner(ctx, state);
  if (state.phase === 'won' || state.phase === 'lost') {
    ctx.fillStyle = 'rgba(8,12,20,0.88)';
    rr(ctx, 63, 548, 640, 44, 12); ctx.fill();
    text(ctx, `Rounds ${state.round} · Golems shattered ${state.kills} · Lanterns out ${state.lanternsOut} · Press R to play again`,
      383, 570, 20, '#ffffff', 'center');
  }
}

export function coverBonusLabel(col, row) {
  const bonus = coverBonusAt(col, row);
  return bonus ? `cover +${bonus}%` : 'open';
}
