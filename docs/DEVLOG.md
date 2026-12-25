# The Ice Cutters — devlog

## v1.0.0 — first light, full haul (M6 release)

The release cut. All twelve lakes stand as playtested in
v0.5.0 — no gameplay, feel or UI changes from that build,
only the version bump, refreshed README and screenshots.
The dawn lake ships whole: cut in the clear window, mind
the cracks your saw opens, keep the sled light over thin
ice, hone the edge, and beat the thaw front home. Visual
scorecard at the PEAK bar (average 2.5, no category below
2); final live playthrough verified before tagging.

## v0.5.0 — dawn max-out (M5)

The PEAK pass: pines grounded on snow mounds inside a tighter
shore ring (no more floaters in the sky), two smooth hill ridges
instead of one hard-edged row, the delivered pile rebuilt as a
three-wide stack clear of the ice-house wall showing every block
in true delivery order (quota and sled pips now read in load
order too, not deep-first), a bobbing amber chevron over the saw
target so it reads even with the cutter's back to camera, flatter
sled load so the cutter stays visible facing south, thin floor
ice greyer and crack-heavier against bluer thin blocks, horn
buttons and a fur collar on the coat, and an ice-dust burst at
the dock on every unload.

## v0.4.0 — the rules bind (M4)

The three depth systems unseal, one at a time: **sled weight**
on VII The Singing Ice (par 42 — two or more aboard and thin
ice refuses the sled), **saw wear** on VIII The Dull Edge
(par 58 — the edge dulls after three cuts, whetstone stops
hone it) and the **thaw front** on IX The Thaw Line (par 52 —
a row melts back to thin from the north shore every eleven
moves). X The Three Rules (61), XI The Long Morning (59) and
XII The Last Haul (62) bind all three; budgets rise with par.

- The tally-board chips go live per lake: sled light/heavy,
  saw keen/dull/half-sawn, thaw row and cadence countdown.
  Unbound rules stay sealed "?" chips. The thaw front paints
  a melt sheen over each row it takes and announces itself.
- Click-to-step pathing now routes a heavy sled around thin
  ice instead of walking into the refusal.
- Solver ablation flips direction: unbinding VII–XII is
  strictly easier (41/57/51/59/57/60 vs bound pars), so the
  rules bite; an identity-blind greedy bot that ignores crack
  routes and all three rules fails every bound lake, as do
  the random and one-strategy bots.

## v0.3.0 — the full board (M3)

Lakes VII–XII complete the twelve: The Singing Ice (quota 8,
par 41), The Dull Edge (10, par 57), The Thaw Line (8, par
51), The Three Rules (10, par 59), The Long Morning (10, par
57) and The Last Haul (11, par 60). No spoiled ice is accepted
from VII on; the light stands at full morning by XII.

- Sawtooth pacing: VII/IX rest beats around the VIII spike,
  X–XII combined-rule country, XII the eleven-block climax.
  Three hauls plus a final load by the ice-house; east-shore
  hauls run south-to-north on XI/XII.
- Depth systems still sealed, now foreshadowed in the lakes
  that will bind them: VII's thin crossings sing under a
  loaded sled, VIII's whetstone stops sit on every haul route,
  IX's thaw line creeps from the north shore. Par lines
  already respect the M4 rules — binding sled weight on VII
  (42 vs 41), saw wear on VIII (58 vs 57), the thaw front on
  IX (52 vs 51) and all three on X/XI/XII (61/59/62 vs
  59/57/60) is strictly harder, never easier.
- Pars certified by the exact BFS solver; seeded random and
  one-strategy bots fail the new lakes (see `tests/bot.js`).
- Menu board refit so all twelve lake cards sit on the
  sign-board at desktop size without scrolling.
- Baseline visual scorecard logged for the M5 max-out pass:
  strong sign-board/tally-board identity and stage legibility;
  known gaps are the floating pine, hard hill edge, dock-pip
  order, saw-target ring facing and the ice-house sitting
  partly behind the HUD card on west-dock lakes.

## v0.2.0 — the broad reach (M2)

Lakes IV–VI join the board: The Broad Reach (8×6, quota 7,
par 34), The Narrow Water (8×6, quota 7, par 38, no spoiled
ice accepted) and The Morning Haul (9×6, quota 8, par 36).
Sawtooth pacing — IV is the rest beat after III, V is the
spike where the thin channel cracks shut behind the saw, VI
is the quota climax under a higher sun.

- Quotas force two return hauls (7/7/8 against a 3-block
  sled); spoiled allowance tightens 1 → 0 → 0; crack routes
  get meaner (thin channel on V, thin spine on VI).
- Light relights toward morning per lake (sky, fog, sun
  height/colour); the delivered pile beside the dock now
  stacks four wide so an eight-block haul reads at a glance.
- Pars certified by the exact BFS solver; seeded random bot
  clears 0.00% on all six lakes (4000 trials each);
  always-cut-nearest, never-unload-early and no-input bots
  fail IV–VI. Binding a sealed depth rule never eases a lake
  (thaw front strictly bites on V, 39 vs 38).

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
