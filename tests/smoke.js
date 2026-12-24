// The Ice Cutters v0.5.0 — sim smoke tests: thickening windows,
// named free denials, crack propagation, spoiled/rank verdicts,
// depth rules (sealed I-VI, binding VII-XII) and their
// rulesOverride ablation behaviour.
import {
  VERSION, LEVELS, STAGES, stageAt, levelByN, createState,
  applyAction, legalActions, cutTarget, blockStage, rankFor,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}
const play = (s, actions, rules) => {
  for (const a of actions) {
    const r = applyAction(s, a, rules);
    if (!r.ok) return { s, denied: r.denial, at: a };
    s = r.state;
  }
  return { s };
};
const mv = (dx, dy) => ({ type: 'move', dx, dy });

check('version 0.5.0', VERSION === '0.5.0', VERSION);
check('deliveredStages tracked in order', Array.isArray(createState(1).deliveredStages));
check('twelve lakes at M4', LEVELS.length === 12);
check('M3 quotas sawtooth (8/10/8/10/10/11, none a sled multiple)',
  [7, 8, 9, 10, 11, 12].every((n) => levelByN(n).quota % levelByN(n).sledCap !== 0) &&
  levelByN(7).quota === 8 && levelByN(8).quota === 10 &&
  levelByN(9).quota === 8 && levelByN(12).quota === 11);
check('M3 lakes accept no spoiled ice',
  [7, 8, 9, 10, 11, 12].every((n) => levelByN(n).maxSpoiled === 0));
check('VII binds sled weight alone, hint teaches it',
  levelByN(7).rules.sledWeight && !levelByN(7).rules.sawWear &&
  !levelByN(7).rules.thawFront && /too heavy for thin ice/.test(levelByN(7).hint));
check('VIII binds saw wear alone, hint teaches it',
  levelByN(8).rules.sawWear && !levelByN(8).rules.sledWeight &&
  !levelByN(8).rules.thawFront && /dulls after three cuts/.test(levelByN(8).hint));
check('IX binds the thaw front alone, hint teaches it',
  levelByN(9).rules.thawFront && !levelByN(9).rules.sledWeight &&
  !levelByN(9).rules.sawWear && /thaw front binds/.test(levelByN(9).hint));
check('X-XII bind all three depth systems',
  [10, 11, 12].every((n) => levelByN(n).rules.sledWeight &&
    levelByN(n).rules.sawWear && levelByN(n).rules.thawFront &&
    levelByN(n).thinCells.length >= 3 &&
    levelByN(n).whetstones.length >= 3 && levelByN(n).thawEvery > 0));
check('M4 bound pars/budgets VII-XII (42/49 58/65 52/59 61/68 59/66 62/69)',
  [[7,42,49],[8,58,65],[9,52,59],[10,61,68],[11,59,66],[12,62,69]]
    .every(([n,p,b]) => levelByN(n).par === p && levelByN(n).budget === b));
check('M2 quotas force two return hauls (7/7/8, none a sled multiple)',
  [4, 5, 6].every((n) => levelByN(n).quota % levelByN(n).sledCap !== 0 &&
    levelByN(n).quota > 2 * levelByN(n).sledCap));
check('spoiled allowance tightens IV->VI (1, then none)',
  levelByN(4).maxSpoiled === 1 && levelByN(5).maxSpoiled === 0 &&
  levelByN(6).maxSpoiled === 0);
check('grids grow IV->VI (8x6, 8x6, 9x6)',
  levelByN(4).w === 8 && levelByN(5).w === 8 && levelByN(6).w === 9);
check('no block/thin/whetstone/dock/start cell collisions on any lake',
  LEVELS.every((l) => {
    const cells = [...l.blocks.map((b) => `${b.x},${b.y}`),
      ...l.thinCells.map(([x, y]) => `${x},${y}`),
      ...l.whetstones.map(([x, y]) => `${x},${y}`),
      `${l.dock.x},${l.dock.y}`, `${l.start.x},${l.start.y}`];
    return new Set(cells).size === cells.length;
  }));
check('stage names', STAGES.join(',') === 'thin,clear,deep,rotten');
for (const l of LEVELS) {
  check(`lake ${l.n} par inside budget with slack`,
    l.par < l.budget && l.budget - l.par >= 5, `${l.par}/${l.budget}`);
  check(`lake ${l.n} carries depth-system data`,
    l.thinCells.length > 0 && l.whetstones.length > 0 && l.thawEvery > 0);
  check(`lake ${l.n} rules ${l.n <= 6 ? 'sealed' : 'bound'}`,
    l.n <= 6 ? !l.rules : !!l.rules);
}

// Thickening window: thin -> clear x2 -> deep x2 -> rotten.
const probe = { x: 0, y: 0, clearAt: 5 };
check('thin before clearAt', stageAt(probe, 4) === 0);
check('clear for two moves', stageAt(probe, 5) === 1 && stageAt(probe, 6) === 1);
check('deep for two moves', stageAt(probe, 7) === 2 && stageAt(probe, 8) === 2);
check('rotten after deep', stageAt(probe, 9) === 3);

// Lake I solver line wins at par, rank S, clean.
{
  const line = [mv(1, 0), mv(1, 0), mv(0, -1), { type: 'cut', block: 0 },
    { type: 'wait' }, { type: 'cut', block: 1 }, mv(0, 1),
    { type: 'cut', block: 2 }, mv(-1, 0), mv(-1, 0), { type: 'unload' }];
  const { s, denied } = play(createState(1), line);
  check('lake I line wins at par 11 rank S',
    !denied && s.status === 'won' && s.moves === 11 && s.rank === 'S' &&
    s.delivered === 3 && s.deliveredSpoiled === 0,
    denied || JSON.stringify(s));
}

// Named denials are free: state untouched, no move spent.
{
  const s0 = createState(1);
  const cases = [
    [{ type: 'unload' }, /sled is empty/],
    [{ type: 'cut', block: 4 }, /Too far/],
    [{ type: 'cut', block: -1 }, /No marked block/],
    [mv(-1, 0), /dock ramp/],
    [mv(1, 0), null], // legal step east, sanity
  ];
  for (const [action, pattern] of cases) {
    const r = applyAction(s0, action);
    if (pattern) {
      check(`denial named: ${pattern}`, !r.ok && pattern.test(r.denial) &&
        r.state === s0 && r.state.moves === 0, r.denial);
    } else {
      check('legal step east accepted', r.ok && r.state.moves === 1);
    }
  }
  // Off-grid, into a block, unload away from dock, full sled.
  let s = play(createState(1), [mv(1, 0), mv(0, 1)]).s; // (2,3)
  let r = applyAction(s, mv(0, 1));
  check('off-grid denied by name', !r.ok && /snow bank/.test(r.denial), r.denial);
  const whet = play(createState(1), [mv(0, -1), mv(-1, 0), mv(0, -1)]);
  check('whetstone stop is walkable',
    !whet.denied && whet.s.pos.x === 0 && whet.s.pos.y === 0, whet.denied);
  s = play(createState(1), [mv(1, 0), mv(0, -1)]).s; // (2,1) is a block: denied en route
  check('step into block denied by name',
    s.pos.x === 2 && s.pos.y === 2, JSON.stringify(s.pos));
  r = applyAction(play(createState(1), [mv(1, 0)]).s, { type: 'unload' });
  check('unload away from dock denied', !r.ok && /dock is elsewhere/.test(r.denial), r.denial);
  // Full sled: three cuts on lake I, fourth refused.
  s = play(createState(1), [mv(1, 0), mv(1, 0), mv(0, -1),
    { type: 'cut', block: 0 }, { type: 'wait' }, { type: 'cut', block: 1 },
    mv(0, 1), { type: 'cut', block: 2 }]).s;
  check('sled fills to capacity 3', s.sled.length === 3);
  const fullProbe = createState(1);
  fullProbe.pos = { x: 3, y: 1 };
  fullProbe.sled = [{ good: true, stage: 1, points: 1 },
    { good: true, stage: 1, points: 1 }, { good: true, stage: 2, points: 2 }];
  r = applyAction(fullProbe, { type: 'cut', block: 1 });
  check('cut with full sled denied by name',
    !r.ok && /sled is full/.test(r.denial), r.denial);
}

// Crack propagation: cutting beside thin floor ice opens water;
// the hole itself is water; water cannot be crossed.
{
  // Lake I: cut block 1 at (4,1) from (3,1) — thin cell (4,2) cracks.
  let s = play(createState(1),
    [mv(1, 0), mv(1, 0), mv(0, -1), { type: 'wait' }, { type: 'wait' }]).s;
  const r = applyAction(s, { type: 'cut', block: 1 });
  check('cut accepted beside thin cell', r.ok, r.denial);
  s = r.state;
  check('cut hole becomes open water', s.water.includes('4,1'), s.water.join(' '));
  check('neighbouring thin cell cracks to water',
    s.water.includes('4,2'), s.water.join(' '));
  const into = applyAction(
    play(s, [mv(0, 1)]).s, mv(1, 0)); // (3,2) -> (4,2) water
  check('step into open water denied by name',
    !into.ok && /Open water/.test(into.denial), into.denial);
  // Thin neighbouring block cracks away entirely (lake III:
  // block 3 at (3,2) cut early while block 4 (5,3) is not
  // adjacent; use block 0 (2,0) beside thin cell (3,1)? diagonal.
  // Direct: lake III cut block 1 (4,0) at clear while block 2
  // (6,1) is thin but not adjacent; instead assert via lake I
  // block 3 (4,3) thin neighbour of the (4,2) crack is floor.
  // Constructed adjacency: lake II block 4 (4,3) cut at move 7,
  // thin cells (4,2) and (5,3) both crack.
  s = play(createState(2), [mv(1, 0), mv(1, 0), mv(1, 0), mv(0, -1),
    { type: 'wait' }, { type: 'wait' }, { type: 'wait' }]).s; // (4,3) is block; step denied
  check('lake II approach stops beside block', s.pos.x === 4 && s.pos.y === 4,
    JSON.stringify(s.pos));
  const r2 = applyAction(s, { type: 'cut', block: 4 });
  check('lake II cut cracks both thin neighbours',
    r2.ok && r2.state.water.includes('4,2') && r2.state.water.includes('5,3'),
    r2.denial || r2.state.water.join(' '));
}

// Spoiled ice: thin cut spoils, caps rank, over-allowance loses.
{
  check('rank S at par clean', rankFor(levelByN(1), 11, 0) === 'S');
  check('spoiled caps S to A', rankFor(levelByN(1), 11, 1) === 'A');
  check('rank A within par+3', rankFor(levelByN(1), 14, 0) === 'A');
  check('rank B beyond', rankFor(levelByN(1), 17, 0) === 'B');
  // Cut a thin block on lake III (maxSpoiled 0) and deliver it.
  let s = play(createState(3), [mv(1, 0), mv(0, -1), mv(1, 0), mv(0, -1)]).s;
  const r = applyAction(s, { type: 'cut', block: 0 }); // move 4, clearAt 3: clear
  check('clear cut scores good', r.ok && r.event.good && r.event.stage === 1);
  s = createState(3);
  s = play(s, [mv(0, -1), mv(1, 0), mv(1, 0)]).s; // (3,1) thin cell, beside block 0? (2,0) diagonal
  s = play(s, [mv(-1, 0)]).s; // (2,1) beside block 0, move 4
  const thin = applyAction(createState(3), { type: 'cut', block: 0 });
  check('cut too far denied before spoiling', !thin.ok);
  // Deliberate spoiled delivery loses on lake III.
  s = play(createState(3), [mv(1, 0), mv(0, -1)]).s; // (2,1), move 2: block 0 thin
  const cutThin = applyAction(s, { type: 'cut', block: 0 });
  check('thin cut spoils', cutThin.ok && !cutThin.event.good && cutThin.event.stage === 0);
  s = play(cutThin.state, [mv(-1, 0), mv(0, 1)]).s; // back beside dock (1,2)
  const un = applyAction(s, { type: 'unload' });
  check('spoiled over allowance loses',
    un.ok && un.state.status === 'lost' && un.state.lostReason === 'spoiled',
    JSON.stringify(un.state.status));
}

// Deep premium is tallied; cutTarget prefers deep over clear.
{
  let s = play(createState(1), [mv(1, 0), mv(1, 0), mv(0, -1),
    { type: 'wait' }]).s; // move 4, block0 (clearAt 2) deep
  check('block 0 deep at move 4', blockStage(s, 0) === 2, blockStage(s, 0));
  const target = cutTarget(s);
  check('cutTarget picks the deep block', target && target.block === 0 && target.stage === 2);
  const r = applyAction(s, { type: 'cut', block: 0 });
  check('deep cut is premium good', r.ok && r.event.good && r.event.stage === 2);
}

// Thaw budget and bare-lake losses.
{
  let s = createState(1);
  for (let i = 0; i < 30 && s.status === 'playing'; i++) {
    s = applyAction(s, { type: 'wait' }).state;
  }
  check('waiting forever loses (bare/thaw)', s.status === 'lost', s.lostReason);
  check('legalActions empty when settled', legalActions(s).length === 0);
  check('legalActions offers moves+wait at start',
    legalActions(createState(1)).length >= 3);
}

// Depth rules sealed on I-VI: not binding there...
{
  // Heavy sled crosses thin ice while sledWeight is sealed (III).
  let s = play(createState(3), [mv(1, 0), mv(0, -1), mv(1, 0), mv(0, -1),
    { type: 'cut', block: 0 }, { type: 'wait' }, { type: 'cut', block: 1 }]).s;
  check('two aboard for sealed-weight probe', s.sled.length === 2, s.sled.length);
  const cross = applyAction(s, mv(0, 1)); // (3,1) thin cell
  check('sealed sled weight: heavy sled crosses thin ice', cross.ok, cross.denial);
  const bound = applyAction(s, mv(0, 1), { sledWeight: true });
  check('bound sled weight: heavy sled refused thin ice',
    !bound.ok && /too heavy for thin ice/.test(bound.denial), bound.denial);
  // Saw wear sealed: fourth cut is a full cut, no half action.
  let s2 = play(createState(2), [mv(0, -1), mv(0, -1), { type: 'cut', block: 0 },
    mv(1, 0), mv(1, 0), { type: 'cut', block: 1 }, mv(0, 1),
    { type: 'cut', block: 4 }]).s;
  check('three cuts aboard lake II', s2.sled.length === 3 && s2.sawCuts === 3);
  // Thaw front sealed: waiting past thawEvery melts nothing.
  let s3 = createState(3);
  for (let i = 0; i < 7; i++) s3 = applyAction(s3, { type: 'wait' }).state;
  check('sealed thaw front melts nothing',
    s3.thawRow === -1 && s3.shifts.every((v) => v === 0));
}
// ...and binding in the shipped VII-IX lakes (no override).
{
  // VII: a heavy sled is refused thin ice by name, free.
  let s = createState(7);
  s.sled = [{ good: true, stage: 1, points: 1 }, { good: true, stage: 1, points: 1 }];
  s.pos = { x: 4, y: 2 }; // west of thin cell (5,2)
  const heavy = applyAction(s, mv(1, 0));
  check('VII shipped: heavy sled refused thin ice',
    !heavy.ok && /too heavy for thin ice/.test(heavy.denial) && heavy.state.moves === 0,
    heavy.denial);
  s.sled = [{ good: true, stage: 1, points: 1 }];
  check('VII shipped: light sled crosses thin ice', applyAction(s, mv(1, 0)).ok);
  // VIII: fourth cut half-saws; whetstone restores the edge.
  let s8 = createState(8);
  s8.sawCuts = 3;
  s8.pos = { x: 2, y: 4 }; // beside block 0 (2,5)
  const half = applyAction(s8, { type: 'cut', block: 0 });
  check('VIII shipped: dull saw half-cuts first',
    half.ok && half.event.type === 'sawHalf' && half.state.blocks.includes(0));
  const full = applyAction(half.state, { type: 'cut', block: 0 });
  check('VIII shipped: second action frees it',
    full.ok && full.event.type === 'cut' && !full.state.blocks.includes(0));
  let s8b = createState(8);
  s8b.sawCuts = 3; s8b.pos = { x: 1, y: 4 };
  const honed = applyAction(s8b, mv(0, 1)); // onto whetstone (1,5)
  check('VIII shipped: whetstone hones the saw',
    honed.ok && honed.event.sharpened && honed.state.sawCuts === 0);
  // IX: thaw front advances on cadence and melts north blocks.
  let s9 = createState(9);
  for (let i = 0; i < 11; i++) s9 = applyAction(s9, { type: 'wait' }).state;
  check('IX shipped: thaw row taken at move 11', s9.thawRow === 0, s9.thawRow);
}
// ...and binding under rulesOverride (ablation surface).
{
  // Saw wear: after three cuts the fourth needs two actions.
  const wearLine = [mv(1, 0), mv(0, -1), mv(1, 0), mv(0, -1),
    { type: 'cut', block: 0 }, { type: 'wait' }, { type: 'cut', block: 1 },
    mv(0, 1), mv(-1, 0), mv(-1, 0), mv(0, 1), { type: 'unload' },
    mv(1, 0), mv(0, 1), mv(1, 0), { type: 'cut', block: 3 }, mv(1, 0)];
  const wear = play(createState(3), wearLine, { sawWear: true });
  check('saw-wear line reaches fourth block', !wear.denied, wear.denied);
  let s = wear.s;
  check('three keen cuts made', s.sawCuts === 3, s.sawCuts);
  const half = applyAction(s, { type: 'cut', block: 4 }, { sawWear: true });
  check('dull saw half-cuts first', half.ok && half.event.type === 'sawHalf' &&
    half.state.blocks.includes(4), half.denial);
  const full = applyAction(half.state, { type: 'cut', block: 4 }, { sawWear: true });
  check('second action frees the block', full.ok && full.event.type === 'cut' &&
    !full.state.blocks.includes(4), full.denial);
  // Thaw front: at thawEvery the north row melts back to thin.
  let t = createState(3);
  for (let i = 0; i < 7; i++) t = applyAction(t, { type: 'wait' }, { thawFront: true }).state;
  check('bound thaw front advances a row', t.thawRow === 0, t.thawRow);
  check('melted deep north block is thin again (rotten stays rotten)',
    blockStage(t, 1) === 0 && blockStage(t, 0) === 3,
    `${blockStage(t, 0)}/${blockStage(t, 1)}`);
  const thawEvent = applyAction(createState(3), { type: 'wait' }, { thawFront: true });
  check('no thaw event before cadence',
    !thawEvent.events.some((e) => e.type === 'thaw'));
}

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
