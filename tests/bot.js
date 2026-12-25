// The Ice Cutters v1.0.0 — bot harness: exact BFS solver
// certifies par per lake; seeded random bot clears ~0%;
// one-strategy bots (always-cut-nearest, never-unload-early,
// identity-blind greedy, no-input) fail; depth-rule ablation:
// unbinding VII-XII is strictly easier, binding a rule on I-VI
// never helps.
import {
  LEVELS, createState, applyAction, legalActions, adjacent,
  levelByN, blockStage,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

// ---- exact BFS solver (tests only): shortest winning line ----
// Spoiled cuts are pruned: a spoiled cut is dominated by waiting
// the same move (sled lighter, block retained, timing equal, and
// no crack opens), so an optimal clean line always exists.
function stateKey(s) {
  return [s.pos.x, s.pos.y, s.moves, s.delivered,
    s.sled.map((c) => c.stage).join(','),
    s.blocks.join('.'), s.water.slice().sort().join('|'),
    s.shifts.join('.'), s.sawCuts, s.sawHalf, s.thawRow].join(';');
}
function solve(level, rulesOverride, cap = level.budget) {
  const start = createState(level.n);
  let frontier = [{ s: start, parent: null, action: null }];
  const seen = new Set([stateKey(start)]);
  for (let depth = 0; depth <= cap; depth++) {
    const next = [];
    for (const node of frontier) {
      for (const a of legalActions(node.s, rulesOverride)) {
        const r = applyAction(node.s, a, rulesOverride);
        if (!r.ok) continue;
        if (a.type === 'cut' && r.event.type === 'cut' && !r.event.good) continue;
        if (r.state.status === 'won') {
          const path = [];
          let cur = { parent: node, action: a };
          while (cur && cur.action) { path.unshift(cur.action); cur = cur.parent; }
          return { moves: r.state.moves, path };
        }
        if (r.state.status !== 'playing' || r.state.moves > cap) continue;
        const k = stateKey(r.state);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ s: r.state, parent: node, action: a });
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  return null;
}

const solutions = {};
for (const level of LEVELS) {
  const sol = solve(level);
  solutions[level.n] = sol;
  check(`lake ${level.n} BFS solver wins`, !!sol);
  check(`lake ${level.n} solver par certifies ${level.par}`,
    sol && sol.moves === level.par, sol && sol.moves);
  check(`lake ${level.n} par inside budget with slack`,
    level.par < level.budget && level.budget - level.par >= 5);
  let s = createState(level.n);
  for (const a of sol.path) s = applyAction(s, a).state;
  check(`lake ${level.n} solver line replays to rank S clean`,
    s.status === 'won' && s.rank === 'S' && s.deliveredSpoiled === 0);
  console.log(`  lake ${level.n} par ${sol.moves} budget ${level.budget} quota ${level.quota}`);
}

// ---- ablation ----
// I-VI (sealed): binding any single rule never eases par.
// VII-XII (bound): unbinding every rule is strictly easier, so
// the shipped rules genuinely bite; the taught rule alone
// accounts for the VII/VIII/IX par rise.
for (const level of LEVELS.slice(0, 6)) {
  for (const [name, rules] of [
    ['sledWeight', { sledWeight: true }],
    ['sawWear', { sawWear: true }],
    ['thawFront', { thawFront: true }],
  ]) {
    const bound = solve(level, rules, level.budget + 8);
    check(`lake ${level.n} ablation ${name}: bound par >= sealed par ${level.par}`,
      !bound || bound.moves >= level.par, bound && bound.moves);
    if (bound) console.log(`  lake ${level.n} ${name} bound par ${bound.moves} vs sealed ${level.par}`);
  }
}
for (const level of LEVELS.slice(6)) {
  const unbound = solve(level, {}, level.budget + 8);
  check(`lake ${level.n} ablation unbound strictly easier than bound par ${level.par}`,
    unbound && unbound.moves < level.par, unbound && unbound.moves);
  if (unbound) console.log(`  lake ${level.n} unbound par ${unbound.moves} vs bound ${level.par}`);
}
{
  const saw2 = solve(levelByN(2), { sawWear: true }, 31);
  check('saw wear strictly bites on lake II', saw2 && saw2.moves > levelByN(2).par, saw2 && saw2.moves);
  const weight3 = solve(levelByN(3), { sledWeight: true }, 40);
  check('sled weight strictly bites on lake III', weight3 && weight3.moves > levelByN(3).par, weight3 && weight3.moves);
}

// ---- seeded random bot ----
function mulberry(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
for (const level of LEVELS) {
  const rnd = mulberry(4242 + level.n);
  let clears = 0;
  const trials = 4000;
  for (let i = 0; i < trials; i++) {
    let s = createState(level.n);
    let guard = 0;
    while (s.status === 'playing' && guard++ < 200) {
      const acts = legalActions(s);
      s = applyAction(s, acts[Math.floor(rnd() * acts.length)]).state;
    }
    if (s.status === 'won') clears++;
  }
  const pct = (clears / trials) * 100;
  console.log(`  lake ${level.n} random bot clear ${pct.toFixed(2)}% (${clears}/${trials})`);
  check(`lake ${level.n} random bot clears ~0%`, pct < 0.5, pct);
}

// ---- one-strategy bots ----
function stepToward(level, s, goal) {
  const blocked = (x, y) => x < 0 || y < 0 || x >= level.w || y >= level.h ||
    s.blocks.some((i) => level.blocks[i].x === x && level.blocks[i].y === y) ||
    (level.dock.x === x && level.dock.y === y) ||
    s.water.includes(`${x},${y}`);
  const queue = [{ x: s.pos.x, y: s.pos.y, first: null }];
  const seen = new Set([`${s.pos.x},${s.pos.y}`]);
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === goal.x && cur.y === goal.y) return cur.first;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (blocked(nx, ny) || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push({ x: nx, y: ny, first: cur.first || { type: 'move', dx, dy } });
    }
  }
  return null;
}
function goBeside(level, s, cell) {
  if (adjacent(s.pos, cell)) return null;
  const goals = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: cell.x + dx, y: cell.y + dy }))
    .filter((g) => g.x >= 0 && g.y >= 0 && g.x < level.w && g.y < level.h &&
      !s.blocks.some((i) => level.blocks[i].x === g.x && level.blocks[i].y === g.y) &&
      !(level.dock.x === g.x && level.dock.y === g.y) &&
      !s.water.includes(`${g.x},${g.y}`))
    .sort((a, b) => (Math.abs(a.x - s.pos.x) + Math.abs(a.y - s.pos.y)) -
      (Math.abs(b.x - s.pos.x) + Math.abs(b.y - s.pos.y)));
  for (const g of goals) {
    const step = stepToward(level, s, g);
    if (step) return step;
  }
  return { type: 'wait' };
}

// Always saw the nearest block, whatever its colour; unload
// only when the sled is full.
function alwaysCutNearest(level) {
  let s = createState(level.n);
  let guard = 0;
  while (s.status === 'playing' && guard++ < 300) {
    let action;
    if (s.sled.length >= level.sledCap) {
      action = adjacent(s.pos, level.dock) ? { type: 'unload' } : goBeside(level, s, level.dock);
    } else if (!s.blocks.length) {
      action = adjacent(s.pos, level.dock) && s.sled.length
        ? { type: 'unload' } : goBeside(level, s, level.dock);
    } else {
      const nearest = s.blocks
        .map((i) => ({ i, b: level.blocks[i] }))
        .sort((a, b) => (Math.abs(a.b.x - s.pos.x) + Math.abs(a.b.y - s.pos.y)) -
          (Math.abs(b.b.x - s.pos.x) + Math.abs(b.b.y - s.pos.y)))[0];
      action = adjacent(s.pos, nearest.b)
        ? { type: 'cut', block: nearest.i }
        : goBeside(level, s, nearest.b);
    }
    const r = applyAction(s, action || { type: 'wait' });
    s = r.ok ? r.state : applyAction(s, { type: 'wait' }).state;
  }
  return s;
}

// Never unload early: waits for clear/deep, but only ever
// unloads a full sled — a partial final load never docks.
function neverUnloadEarly(level) {
  let s = createState(level.n);
  let guard = 0;
  while (s.status === 'playing' && guard++ < 300) {
    let action;
    if (s.sled.length >= level.sledCap) {
      action = adjacent(s.pos, level.dock) ? { type: 'unload' } : goBeside(level, s, level.dock);
    } else {
      const ready = s.blocks.filter((i) => {
        const stage = blockStage(s, i);
        return stage === 1 || stage === 2;
      });
      if (!ready.length) action = { type: 'wait' };
      else if (adjacent(s.pos, level.blocks[ready[0]])) action = { type: 'cut', block: ready[0] };
      else action = goBeside(level, s, level.blocks[ready[0]]);
    }
    const r = applyAction(s, action || { type: 'wait' });
    s = r.ok ? r.state : applyAction(s, { type: 'wait' }).state;
  }
  return s;
}

// Identity-blind greedy: nearest ready block, unload a full (or
// quota-completing) sled; ignores crack routes, sled weight,
// saw wear and the thaw front entirely.
function identityBlindGreedy(level) {
  let s = createState(level.n);
  let guard = 0;
  while (s.status === 'playing' && guard++ < 300) {
    let action;
    const need = level.quota - s.delivered;
    if (s.sled.length >= level.sledCap || (need > 0 && s.sled.length >= need)) {
      action = adjacent(s.pos, level.dock) ? { type: 'unload' } : goBeside(level, s, level.dock);
    } else {
      const ready = s.blocks
        .filter((i) => [1, 2].includes(blockStage(s, i)))
        .sort((a, b) =>
          (Math.abs(level.blocks[a].x - s.pos.x) + Math.abs(level.blocks[a].y - s.pos.y)) -
          (Math.abs(level.blocks[b].x - s.pos.x) + Math.abs(level.blocks[b].y - s.pos.y)));
      if (!ready.length) action = { type: 'wait' };
      else if (adjacent(s.pos, level.blocks[ready[0]])) action = { type: 'cut', block: ready[0] };
      else action = goBeside(level, s, level.blocks[ready[0]]);
    }
    const r = applyAction(s, action || { type: 'wait' });
    s = r.ok ? r.state : applyAction(s, { type: 'wait' }).state;
  }
  return s;
}
for (const level of LEVELS.slice(6)) {
  const blind = identityBlindGreedy(level);
  check(`lake ${level.n} identity-blind greedy bot fails`,
    blind.status !== 'won', `${blind.status}/${blind.lostReason} moves=${blind.moves}`);
}

for (const level of LEVELS) {
  const greedy = alwaysCutNearest(level);
  check(`lake ${level.n} always-cut-nearest bot fails`,
    greedy.status !== 'won', `${greedy.status}/${greedy.lostReason} moves=${greedy.moves}`);
  let s = createState(level.n);
  let guard = 0;
  while (s.status === 'playing' && guard++ < 300) s = applyAction(s, { type: 'wait' }).state;
  check(`lake ${level.n} no-input bot fails`, s.status === 'lost');
}
for (const level of LEVELS.slice(1)) {
  const stubborn = neverUnloadEarly(level);
  check(`lake ${level.n} never-unload-early bot fails (quota not a sled multiple)`,
    stubborn.status !== 'won', `${stubborn.status}/${stubborn.lostReason} moves=${stubborn.moves}`);
}
const stubborn1 = neverUnloadEarly(levelByN(1));
console.log(`  lake 1 never-unload-early: ${stubborn1.status} in ${stubborn1.moves} moves ` +
  '(quota 3 = one full sled; teaching lake may legitimately clear)');

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
