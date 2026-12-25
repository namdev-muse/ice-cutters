// The Ice Cutters v1.0.0 — pure deterministic sim.
// No DOM, no randomness: cutter movement, ice thickening,
// sawing, sled/dock verdicts, crack propagation and ranks live
// here; the browser only animates them.
export const VERSION = '1.0.0';

// The cutter walks a discrete frozen-lake grid. Every action —
// step, cut, unload, wait — costs one move, and every marked
// ice block thickens one step per move: thin (pale, cracks if
// cut — spoiled) -> clear for two moves (cuttable, scores one)
// -> deep blue for two moves (premium ice, the finest haul) ->
// white-rotten (spoiled). Fill the hand-sled (capacity three),
// haul it back to the ice-house dock, unload. Meet the quota
// before the move budget (the thaw) runs out, with no more
// spoiled blocks delivered than the lake allows; any spoiled
// block caps the frost-stamp below S. Rank against solver par.
// Restart is free.
//
// Crack propagation (signature, binding from M1): sawing a
// block free leaves an open-water hole where it stood, and the
// shock cracks every neighbouring thin cell — thin floor ice
// and thin blocks alike — into open water, which no one can
// cross. Where you cut changes where you can walk.
//
// Depth systems, seeded at M1, unsealed at M4: sled weight
// binds from VII, saw wear from VIII, the thaw front from IX,
// all three combined on X-XII (each level carries its rules
// field; I-VI keep them sealed). Ablation-tested in tests/bot.js:
//   sledWeight — a heavy sled (cap-1 or more aboard) cannot
//                cross thin floor ice.
//   sawWear    — the saw dulls after three cuts; a dull saw
//                needs two actions per block. Stepping on a
//                whetstone stop restores the edge.
//   thawFront  — every thawEvery moves the thaw line advances
//                one row from the north shore, melting clear
//                and deep blocks in that row back to thin
//                (they re-thicken from there).
// Ice state is visible colour/thickness, never the move
// sequence. Par is a count, certified by the BFS/A* solver in
// tests/bot.js.

const B = (x, y, clearAt) => ({ x, y, clearAt });

export const STAGES = ['thin', 'clear', 'deep', 'rotten'];
export const STAGE_POINTS = [0, 1, 2, 0];

// Thickness stage index 0..3 of a block at elapsed move t.
// shift is the thaw-front re-thickening offset (0 unless melted).
export function stageAt(block, t, shift = 0) {
  const d = t - (block.clearAt + shift);
  if (d < 0) return 0;
  if (d < 2) return 1;
  if (d < 4) return 2;
  return 3;
}

export const LEVELS = [
  {
    n: 1, name: 'The First Cutting', place: 'Below the Red Ice-House',
    w: 5, h: 4, dock: { x: 0, y: 2 }, start: { x: 1, y: 2 },
    blocks: [B(2, 1, 2), B(4, 1, 5), B(3, 3, 7), B(4, 3, 13), B(1, 0, 16)],
    thinCells: [[4, 2]],
    whetstones: [[0, 0]],
    thawEvery: 9,
    quota: 3, sledCap: 3, maxSpoiled: 1,
    par: 11, budget: 17,
    hint: 'Walk with WASD or arrows. Stand beside a block and press Space to saw — clear ice scores, deep blue is premium, thin and white-rotten spoil.',
    sky: [0x8fb8d8, 0xf7d9ae], fog: 0xe6d3b8, sun: 0xffdfae,
    sunAt: [9, 5.5],
  },
  {
    n: 2, name: 'The Long Haul', place: 'Past the Pine Shore',
    w: 6, h: 5, dock: { x: 0, y: 4 }, start: { x: 1, y: 4 },
    blocks: [
      B(1, 1, 2), B(3, 1, 5), B(5, 1, 9), B(2, 3, 12),
      B(4, 3, 7), B(5, 4, 18), B(0, 1, 21),
    ],
    thinCells: [[4, 2], [5, 3]],
    whetstones: [[0, 0]],
    thawEvery: 8,
    quota: 4, sledCap: 3, maxSpoiled: 1,
    par: 16, budget: 23,
    hint: 'The sled holds three and the quota is four — one haul to the dock will not do. Plan the return while the far ice thickens.',
    sky: [0x84aed2, 0xf4cf9c], fog: 0xdfc8a8, sun: 0xffd69a,
    sunAt: [8, 5],
  },
  {
    n: 3, name: "The Cutter's Round", place: 'Where the Cracks Run',
    w: 7, h: 5, dock: { x: 0, y: 2 }, start: { x: 1, y: 2 },
    blocks: [
      B(2, 0, 3), B(4, 0, 6), B(6, 1, 9), B(3, 2, 12),
      B(5, 3, 15), B(2, 4, 18), B(6, 4, 22), B(0, 4, 26),
    ],
    thinCells: [[3, 1], [4, 2], [5, 2], [3, 3]],
    whetstones: [[0, 0], [6, 0]],
    thawEvery: 7,
    quota: 5, sledCap: 3, maxSpoiled: 0,
    par: 24, budget: 32,
    hint: 'No spoiled ice is accepted here, and every cut cracks the thin cells beside it into open water. Route so the cracks never strand the sled — wait (.) when early.',
    sky: [0x7aa4c8, 0xf0c48e], fog: 0xd8bc96, sun: 0xffcb8a,
    sunAt: [7, 4.5],
  },
  {
    n: 4, name: 'The Broad Reach', place: 'East of the Pine Shore',
    w: 8, h: 6, dock: { x: 0, y: 3 }, start: { x: 1, y: 3 },
    blocks: [
      B(2, 1, 2), B(4, 1, 5), B(6, 2, 7), B(2, 5, 14),
      B(4, 5, 17), B(6, 4, 20), B(1, 0, 29), B(7, 0, 11),
      B(7, 5, 26), B(3, 0, 32),
    ],
    thinCells: [[6, 1], [4, 3], [6, 5], [3, 2]],
    whetstones: [[0, 0], [0, 5]],
    thawEvery: 11,
    quota: 7, sledCap: 3, maxSpoiled: 1,
    par: 34, budget: 42,
    hint: 'Quota seven means two returns to the lake. Cut the north arc, haul, cut the south arc — and keep one late block by the ice-house for the last load.',
    sky: [0x74a0c4, 0xf2c184], fog: 0xd2b28c, sun: 0xffc47e,
    sunAt: [6.5, 4.8],
  },
  {
    n: 5, name: 'The Narrow Water', place: 'Where the Channel Pinches',
    w: 8, h: 6, dock: { x: 0, y: 5 }, start: { x: 1, y: 5 },
    blocks: [
      B(1, 3, 1), B(3, 3, 4), B(5, 3, 7), B(2, 1, 15),
      B(4, 1, 18), B(6, 2, 21), B(3, 5, 24), B(7, 0, 11),
      B(7, 5, 25), B(0, 0, 31),
    ],
    thinCells: [[4, 4], [6, 3], [2, 2], [5, 2], [6, 5]],
    whetstones: [[0, 2], [7, 3]],
    thawEvery: 10,
    quota: 7, sledCap: 3, maxSpoiled: 0,
    par: 38, budget: 45,
    hint: 'No spoiled ice is accepted, and the thin channel cracks shut behind your saw. Plan the walk home before you cut the far shore.',
    sky: [0x6f9cc2, 0xf6c98f], fog: 0xcdb091, sun: 0xffd09a,
    sunAt: [6, 5.4],
  },
  {
    n: 6, name: 'The Morning Haul', place: 'Under a Higher Sun',
    w: 9, h: 6, dock: { x: 0, y: 2 }, start: { x: 1, y: 2 },
    blocks: [
      B(2, 0, 2), B(4, 0, 5), B(6, 1, 8), B(2, 5, 15),
      B(4, 5, 18), B(6, 4, 21), B(1, 3, 28), B(3, 2, 31),
      B(8, 0, 12), B(8, 5, 25), B(7, 2, 35),
    ],
    thinCells: [[5, 2], [5, 3], [3, 3], [7, 4], [4, 2]],
    whetstones: [[0, 0], [0, 5]],
    thawEvery: 9,
    quota: 8, sledCap: 3, maxSpoiled: 0,
    par: 36, budget: 43,
    hint: 'Eight blocks under a higher sun. The thin spine down the middle cracks with every neighbouring cut — cross it early, or walk around the water you make.',
    sky: [0x6a98c4, 0xf9d8a8], fog: 0xd8c09c, sun: 0xffe0ae,
    sunAt: [5.5, 6],
  },
  {
    n: 7, name: 'The Singing Ice', place: 'Where the Sled Sings',
    w: 9, h: 6, dock: { x: 0, y: 2 }, start: { x: 1, y: 2 },
    blocks: [
      B(2, 0, 2), B(4, 0, 6), B(6, 1, 10), B(2, 5, 19),
      B(4, 5, 23), B(6, 4, 27), B(1, 3, 35), B(3, 2, 38),
      B(8, 0, 14), B(8, 5, 31),
    ],
    thinCells: [[3, 4], [5, 2], [2, 2]],
    whetstones: [[0, 0], [0, 5]],
    thawEvery: 10,
    quota: 8, sledCap: 3, maxSpoiled: 0,
    rules: { sledWeight: true },
    par: 42, budget: 49,
    hint: 'Sled weight binds here: with two or more aboard, the sled is too heavy for thin ice. Cross light, walk around, or unload first — and keep the pair by the ice-house for the last load.',
    sky: [0x6592c0, 0xfbdcae], fog: 0xdcc39e, sun: 0xffe4b2,
    sunAt: [5, 6.2],
  },
  {
    n: 8, name: 'The Dull Edge', place: 'Past the Whetstone Stops',
    w: 10, h: 6, dock: { x: 0, y: 3 }, start: { x: 1, y: 3 },
    blocks: [
      B(2, 5, 2), B(4, 5, 5), B(6, 4, 8), B(2, 0, 16),
      B(4, 0, 19), B(6, 1, 22), B(8, 4, 37), B(9, 2, 40),
      B(8, 0, 43), B(1, 4, 53), B(3, 3, 57), B(9, 5, 12),
    ],
    thinCells: [[5, 3], [4, 2], [7, 3]],
    whetstones: [[1, 5], [1, 1], [7, 5]],
    thawEvery: 9,
    quota: 10, sledCap: 3, maxSpoiled: 0,
    rules: { sawWear: true },
    par: 58, budget: 65,
    hint: 'Saw wear binds here: the edge dulls after three cuts, and a dull saw needs two actions per block. Step on a whetstone stop to hone it — plan each haul past one.',
    sky: [0x5f8cbc, 0xfde2b4], fog: 0xd8bf9c, sun: 0xffe8ba,
    sunAt: [4.5, 6.6],
  },
  {
    n: 9, name: 'The Thaw Line', place: 'Where the North Shore Softens',
    w: 9, h: 6, dock: { x: 0, y: 5 }, start: { x: 1, y: 5 },
    blocks: [
      B(2, 4, 2), B(4, 5, 6), B(6, 4, 10), B(2, 0, 22),
      B(4, 0, 26), B(6, 1, 30), B(1, 3, 39), B(3, 2, 42),
      B(8, 0, 18), B(8, 5, 35),
    ],
    thinCells: [[4, 2], [5, 3], [7, 2]],
    whetstones: [[0, 2], [0, 0]],
    thawEvery: 11,
    quota: 8, sledCap: 3, maxSpoiled: 0,
    rules: { thawFront: true },
    par: 52, budget: 59,
    hint: 'The thaw front binds here: every eleven moves it takes another row from the north shore, melting clear and deep blocks back to thin. Cut the south first, then beat it north.',
    sky: [0x5988b8, 0xffe6ba], fog: 0xd4bb98, sun: 0xffecc0,
    sunAt: [4, 7],
  },
  {
    n: 10, name: 'The Three Rules', place: 'Under a Full Morning',
    w: 10, h: 6, dock: { x: 0, y: 2 }, start: { x: 1, y: 2 },
    blocks: [
      B(2, 0, 2), B(4, 0, 5), B(6, 1, 8), B(2, 5, 16),
      B(4, 5, 19), B(6, 4, 22), B(8, 1, 38), B(9, 3, 41),
      B(8, 5, 44), B(1, 4, 52), B(3, 2, 55), B(9, 0, 13),
    ],
    thinCells: [[4, 2], [4, 3], [7, 3]],
    whetstones: [[1, 3], [0, 5], [7, 4]],
    thawEvery: 11,
    quota: 10, sledCap: 3, maxSpoiled: 0,
    rules: { sledWeight: true, sawWear: true, thawFront: true },
    par: 61, budget: 68,
    hint: 'All three rules bind: heavy sleds shun thin ice, the saw dulls after three cuts, the thaw takes a row every eleven moves. Haul north, south, then the east shore.',
    sky: [0x5484b4, 0xffeac2], fog: 0xd0b794, sun: 0xfff0c6,
    sunAt: [3.5, 7.4],
  },
  {
    n: 11, name: 'The Long Morning', place: 'Where the Light Stands Still',
    w: 10, h: 6, dock: { x: 0, y: 3 }, start: { x: 1, y: 3 },
    blocks: [
      B(2, 5, 2), B(4, 5, 5), B(6, 4, 8), B(2, 0, 16),
      B(4, 0, 19), B(6, 1, 22), B(8, 4, 38), B(9, 2, 41),
      B(8, 0, 44), B(1, 2, 52), B(3, 3, 55), B(9, 5, 13),
    ],
    thinCells: [[5, 2], [4, 3], [7, 3]],
    whetstones: [[1, 4], [0, 0], [7, 5]],
    thawEvery: 10,
    quota: 10, sledCap: 3, maxSpoiled: 0,
    rules: { sledWeight: true, sawWear: true, thawFront: true },
    par: 59, budget: 66,
    hint: 'All three rules bind, thaw every ten moves. South, north, then the east shore south-to-north — hone the saw on the way and never haul heavy over thin ice.',
    sky: [0x4f80b0, 0xffeecc], fog: 0xccb390, sun: 0xfff3cc,
    sunAt: [3, 7.8],
  },
  {
    n: 12, name: 'The Last Haul', place: 'Before the Full Thaw',
    w: 10, h: 6, dock: { x: 0, y: 2 }, start: { x: 1, y: 2 },
    blocks: [
      B(2, 0, 2), B(4, 0, 5), B(6, 1, 8), B(2, 5, 16),
      B(4, 5, 19), B(6, 4, 22), B(8, 5, 38), B(9, 3, 41),
      B(8, 1, 44), B(1, 4, 52), B(3, 3, 55), B(9, 0, 13),
    ],
    thinCells: [[3, 1], [3, 4], [5, 2]],
    whetstones: [[1, 3], [0, 0], [7, 4]],
    thawEvery: 9,
    quota: 11, sledCap: 3, maxSpoiled: 0,
    rules: { sledWeight: true, sawWear: true, thawFront: true },
    par: 62, budget: 69,
    hint: 'Eleven blocks, no spoiled ice, every rule binding, thaw every nine moves. North, south, the east shore south-to-north, then the pair by the ice-house.',
    sky: [0x4a7cac, 0xfff2ce], fog: 0xc8af8c, sun: 0xfff6d2,
    sunAt: [2.5, 8.2],
  },
];

export function levelByN(n) {
  return LEVELS.find((l) => l.n === n) || LEVELS[0];
}

const key = (x, y) => `${x},${y}`;

export function createState(levelN) {
  const level = levelByN(levelN);
  return {
    level: level.n,
    pos: { ...level.start },
    // Remaining block indices (into level.blocks).
    blocks: level.blocks.map((_, i) => i),
    shifts: level.blocks.map(() => 0), // thaw re-thickening offsets
    water: [], // "x,y" open-water cells (cut holes + cracked thin)
    sled: [], // { good, stage, points } aboard, in cut order
    delivered: 0, // clear-or-better blocks delivered (quota count)
    deliveredDeep: 0, // of those, deep-blue premium blocks
    deliveredSpoiled: 0,
    deliveredStages: [], // stage of every delivered block, in delivery order
    sawCuts: 0, // cuts since the whetstone (sawWear)
    sawHalf: -1, // block index half-sawn by a dull saw
    thawRow: -1, // last row the thaw front has taken
    moves: 0,
    status: 'playing', // playing | won | lost
    lostReason: null,
    rank: null,
  };
}

function cloneState(state) {
  return {
    level: state.level,
    pos: { ...state.pos },
    blocks: [...state.blocks],
    shifts: [...state.shifts],
    water: [...state.water],
    sled: state.sled.map((c) => ({ ...c })),
    delivered: state.delivered,
    deliveredDeep: state.deliveredDeep,
    deliveredSpoiled: state.deliveredSpoiled,
    deliveredStages: [...(state.deliveredStages || [])],
    sawCuts: state.sawCuts,
    sawHalf: state.sawHalf,
    thawRow: state.thawRow,
    moves: state.moves,
    status: state.status,
    lostReason: state.lostReason,
    rank: state.rank,
  };
}

export function blockAt(state, x, y) {
  const level = levelByN(state.level);
  const i = level.blocks.findIndex((b) => b.x === x && b.y === y);
  return i >= 0 && state.blocks.includes(i) ? i : -1;
}

export function isWater(state, x, y) {
  return state.water.includes(key(x, y));
}

export function isThinCell(level, x, y) {
  return level.thinCells.some(([tx, ty]) => tx === x && ty === y);
}

export function adjacent(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

export function blockStage(state, blockIdx) {
  const level = levelByN(state.level);
  return stageAt(level.blocks[blockIdx], state.moves, state.shifts[blockIdx]);
}

// The block a Space cut would take right now: best adjacent
// block first (deep, then clear, then rotten, then thin;
// earliest clearAt on ties). Returns { block, stage } or null.
export function cutTarget(state) {
  const level = levelByN(state.level);
  let best = null;
  for (const i of state.blocks) {
    const b = level.blocks[i];
    if (!adjacent(state.pos, b)) continue;
    const stage = blockStage(state, i);
    const prio = (st) => [0, 2, 3, 1][st];
    if (!best || prio(stage) > prio(best.stage) ||
        (stage === best.stage && b.clearAt < level.blocks[best.block].clearAt)) {
      best = { block: i, stage };
    }
  }
  return best;
}

export function rankFor(level, moves, spoiled) {
  let rank = moves <= level.par ? 'S' : moves <= level.par + 3 ? 'A' : 'B';
  if (spoiled > 0 && rank === 'S') rank = 'A'; // spoiled ice caps the stamp
  return rank;
}

const deny = (state, denial) => ({ ok: false, state, denial });

// After a paid action: the thaw front (where the rule binds)
// advances on its cadence, then thaw-budget / bare-lake losses
// settle.
function settle(state, rules, events) {
  const level = levelByN(state.level);
  if (rules.thawFront && level.thawEvery && state.moves % level.thawEvery === 0) {
    state.thawRow += 1;
    let melted = 0;
    for (const i of state.blocks) {
      const b = level.blocks[i];
      if (b.y <= state.thawRow && blockStage(state, i) >= 1 && blockStage(state, i) <= 2) {
        // Melt back to thin; it re-thickens two moves from now.
        state.shifts[i] = state.moves + 2 - b.clearAt;
        melted++;
      }
    }
    events.push({ type: 'thaw', row: state.thawRow, melted });
  }
  if (state.status !== 'playing') return state;
  if (state.moves > level.budget) {
    state.status = 'lost';
    state.lostReason = 'thaw';
    return state;
  }
  // No good ice can ever reach the quota: everything left is
  // rotten (or gone) and the sled cannot cover it. Thin blocks
  // still count — they will thicken — at their deep premium.
  const reachable = state.delivered +
    state.sled.filter((c) => c.good).length +
    state.blocks.filter((i) => blockStage(state, i) < 3).length;
  if (reachable < level.quota) {
    state.status = 'lost';
    state.lostReason = 'bare';
  }
  return state;
}

// Apply one action. Returns { ok, state, denial?, event?, events }.
// Denials are named and free: the returned state is the input
// state, untouched, and no move is spent (nothing thickens).
// Successful actions return a fresh state. rulesOverride exists
// for ablation tests; shipped lakes use their own rules field.
export function applyAction(input, action, rulesOverride) {
  const level = levelByN(input.level);
  const rules = rulesOverride !== undefined ? rulesOverride : (level.rules || {});
  if (input.status !== 'playing') {
    return deny(input, 'The haul is settled. Start it again with R.');
  }
  const state = cloneState(input);
  const events = [];
  const paid = (event) => {
    state.moves += 1;
    settle(state, rules, events);
    return { ok: true, state, event, events: [event, ...events] };
  };
  switch (action.type) {
    case 'move': {
      const nx = state.pos.x + (action.dx || 0);
      const ny = state.pos.y + (action.dy || 0);
      if (Math.abs(action.dx || 0) + Math.abs(action.dy || 0) !== 1) {
        return deny(input, 'The cutter steps one cell at a time.');
      }
      if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) {
        return deny(input, 'The snow bank ends the lake there.');
      }
      if (blockAt(state, nx, ny) >= 0) {
        return deny(input, 'A marked block stands there — stand beside it to saw.');
      }
      if (nx === level.dock.x && ny === level.dock.y) {
        return deny(input, 'The dock ramp stands there. Stand beside it to unload (Enter).');
      }
      if (isWater(state, nx, ny)) {
        return deny(input, 'Open water — no one crosses that. Walk around.');
      }
      if (rules.sledWeight && isThinCell(level, nx, ny) &&
          state.sled.length >= level.sledCap - 1) {
        return deny(input, 'The sled is too heavy for thin ice. Unload first, or walk around.');
      }
      state.pos = { x: nx, y: ny };
      let sharpened = false;
      if (level.whetstones.some(([wx, wy]) => wx === nx && wy === ny) &&
          (state.sawCuts > 0 || state.sawHalf >= 0)) {
        state.sawCuts = 0;
        state.sawHalf = -1;
        sharpened = true;
      }
      return paid({ type: 'move', pos: { ...state.pos }, sharpened });
    }
    case 'wait': {
      return paid({ type: 'wait' });
    }
    case 'cut': {
      const bi = action.block;
      if (bi === undefined || bi < 0 || bi >= level.blocks.length ||
          !state.blocks.includes(bi)) {
        return deny(input, 'No marked block within reach to saw.');
      }
      const block = level.blocks[bi];
      if (!adjacent(state.pos, block)) {
        return deny(input, 'Too far from that block — stand beside it to saw.');
      }
      if (state.sled.length >= level.sledCap) {
        return deny(input, 'The sled is full. Haul it back to the dock (Enter beside it).');
      }
      // Saw wear (binds from VIII): a dull saw spends its
      // first action biting halfway through.
      if (rules.sawWear && state.sawCuts >= 3 && state.sawHalf !== bi) {
        state.sawHalf = bi;
        return paid({ type: 'sawHalf', block: bi });
      }
      const stage = blockStage(state, bi);
      const points = STAGE_POINTS[stage];
      state.blocks = state.blocks.filter((i) => i !== bi);
      state.sled.push({ good: points > 0, stage, points });
      state.sawCuts += 1;
      if (state.sawHalf === bi) state.sawHalf = -1;
      // Crack propagation: the hole left behind, plus every
      // neighbouring thin cell, becomes open water. The cutter's
      // own cell and the dock never crack underfoot.
      const cracked = [];
      const crack = (x, y) => {
        if (x < 0 || y < 0 || x >= level.w || y >= level.h) return;
        if ((x === state.pos.x && y === state.pos.y) ||
            (x === level.dock.x && y === level.dock.y)) return;
        if (!state.water.includes(key(x, y))) {
          state.water.push(key(x, y));
          cracked.push([x, y]);
        }
      };
      crack(block.x, block.y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = block.x + dx, ny = block.y + dy;
        const nb = blockAt(state, nx, ny);
        if (nb >= 0 && blockStage(state, nb) === 0) {
          state.blocks = state.blocks.filter((i) => i !== nb);
          crack(nx, ny);
        } else if (nb < 0 && isThinCell(level, nx, ny)) {
          crack(nx, ny);
        }
      }
      return paid({
        type: 'cut', block: bi, stage, good: points > 0, points, cracked,
      });
    }
    case 'unload': {
      if (!adjacent(state.pos, level.dock)) {
        return deny(input, 'The dock is elsewhere — unload standing beside the ramp.');
      }
      if (!state.sled.length) {
        return deny(input, 'The sled is empty — nothing to unload.');
      }
      const points = state.sled.filter((c) => c.good).length;
      const deep = state.sled.filter((c) => c.stage === 2).length;
      const spoiled = state.sled.filter((c) => !c.good).length;
      state.deliveredStages.push(...state.sled.map((c) => c.stage));
      state.sled = [];
      state.delivered += points;
      state.deliveredDeep += deep;
      state.deliveredSpoiled += spoiled;
      state.moves += 1;
      if (state.deliveredSpoiled > level.maxSpoiled) {
        state.status = 'lost';
        state.lostReason = 'spoiled';
        return { ok: true, state, event: { type: 'unload', points, spoiled }, events: [{ type: 'unload', points, spoiled }] };
      }
      if (state.delivered >= level.quota) {
        if (state.moves > level.budget) {
          state.status = 'lost';
          state.lostReason = 'thaw';
        } else {
          state.status = 'won';
          state.rank = rankFor(level, state.moves, state.deliveredSpoiled);
        }
        return { ok: true, state, event: { type: 'unload', points, spoiled, rank: state.rank }, events: [{ type: 'unload', points, spoiled }] };
      }
      settle(state, rules, events);
      return { ok: true, state, event: { type: 'unload', points, spoiled }, events: [{ type: 'unload', points, spoiled }, ...events] };
    }
    default:
      return deny(input, 'The cutter shakes her head at that.');
  }
}

// Every action the player could meaningfully take right now.
// Denied actions are excluded (the UI still offers cut/unload
// buttons, to teach via named denial).
export function legalActions(state, rulesOverride) {
  if (state.status !== 'playing') return [];
  const level = levelByN(state.level);
  const acts = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const probe = applyAction(state, { type: 'move', dx, dy }, rulesOverride);
    if (probe.ok) acts.push({ type: 'move', dx, dy });
  }
  for (const i of state.blocks) {
    if (adjacent(state.pos, level.blocks[i]) &&
        applyAction(state, { type: 'cut', block: i }, rulesOverride).ok) {
      acts.push({ type: 'cut', block: i });
    }
  }
  if (adjacent(state.pos, level.dock) && state.sled.length) {
    acts.push({ type: 'unload' });
  }
  acts.push({ type: 'wait' });
  return acts;
}
