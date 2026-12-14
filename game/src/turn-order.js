// Turn order: every living unit activates once per round, fastest first.
// The strip at the top of the screen is this queue, drawn left to right.
export function buildTurnQueue(units) {
  return units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) => b.def.speed - a.def.speed || a.id - b.id)
    .map((u) => u.id);
}

export function activeUnit(state) {
  return state.units.find((u) => u.id === state.queue[state.queueIndex]) || null;
}

// Upcoming activations for the turn strip, active unit first.
export function upcomingUnits(state, count) {
  const out = [];
  for (let i = state.queueIndex; i < state.queue.length && out.length < count; i += 1) {
    const u = state.units.find((x) => x.id === state.queue[i]);
    if (u && u.alive) out.push(u);
  }
  return out;
}

export function beginActivation(unit) {
  unit.moveLeft = unit.def.move;
  unit.acted = false;
}
