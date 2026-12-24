# The Ice Cutters — devlog

## v0.1.0 — first cutting (M1 core)

Three lakes on a dawn frozen lake: walk the grid, saw marked
blocks in their clear/deep-blue window, load the hand-sled (3),
haul the quota to the red ice-house dock before the thaw.

- One verb — cut — with crack propagation binding from the first
  lake: every cut leaves an open-water hole and cracks
  neighbouring thin cells into water, so routes close behind you.
- Ice thickens one step per move: thin → clear (2) → deep blue
  premium (2) → white-rotten. Spoiled deliveries lose past the
  allowance and cap the frost-stamp.
- Pars 11/16/24 certified by the exact BFS solver in
  `tests/bot.js`; seeded random bot clears 0.00% on all three
  lakes (4000 trials each); always-cut-nearest and no-input bots
  fail everywhere; never-unload-early fails II–III (Lake I's
  quota is one full sled).
- Depth systems seeded and sealed: sled weight, saw wear and the
  thaw front are defined and ablation-tested in `physics.js`,
  shown as "?" chips, with thin cells, whetstone stops and thaw
  cadence already in the lake data. They bind at VII/VIII/IX.
- Ice-house sign-board menu over the live animated lake (falling
  snow, pine shore, low amber sun), tally-board HUD naming the
  saw target's stage, Web Audio saw/crack/splash/thunk, settings
  for sound, volume, reduce shake and reduce flashing.
