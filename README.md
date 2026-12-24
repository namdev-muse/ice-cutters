# The Ice Cutters

A 3D frozen-lake ice-harvest puzzle. Walk the dawn ice, saw each
marked block in its clear window, load the hand-sled and haul the
quota to the red ice-house before the thaw.

**Play:** https://namdev-muse.github.io/ice-cutters/

![The ice-house sign-board over the dawn lake](docs/screenshots/menu-1280x720.png)

## How to cut

Every step, cut, unload and wait costs a move — and every marked
block thickens one step per move: **thin** and pale, then **clear**
blue for two moves, then **deep blue** premium for two, then
**white-rotten**. Sawing clear or deep scores; sawing thin or
rotten spoils the block, and delivered spoiled ice beyond the
lake's allowance loses the haul (any spoiled ice caps the
frost-stamp below S).

- Walk with **WASD** / **arrow keys**, or click a neighbouring cell
  (click a block or the dock to step toward it).
- Stand beside a block and press **Space** to saw (**Tab** chooses
  between two blocks in reach).
- Stand beside the dock ramp and press **Enter** to unload.
- **.** waits while ice thickens. **Q/E** turn the view, **R**
  restarts free, **P** pauses, **M** mutes.
- Every cut **cracks the thin cells beside it into open water** —
  the hole it leaves and every neighbouring thin cell become
  impassable. Where you cut changes where you can walk.
- Every refusal is named and free: full sled, open water, too far,
  empty sled, off the lake. Restart is instant.

Meet the quota before the thaw (the move budget). Rank S/A/B is
graded against solver par.

## Lakes (v0.5.0)

| Lake | Name | Quota | Par | Thaw |
| --- | --- | --- | --- | --- |
| I | The First Cutting | 3 | 11 | 17 |
| II | The Long Haul | 4 | 16 | 23 |
| III | The Cutter's Round | 5 | 24 | 32 |
| IV | The Broad Reach | 7 | 34 | 42 |
| V | The Narrow Water | 7 | 38 | 45 |
| VI | The Morning Haul | 8 | 36 | 43 |
| VII | The Singing Ice | 8 | 42 | 49 |
| VIII | The Dull Edge | 10 | 58 | 65 |
| IX | The Thaw Line | 8 | 52 | 59 |
| X | The Three Rules | 10 | 61 | 68 |
| XI | The Long Morning | 10 | 59 | 66 |
| XII | The Last Haul | 11 | 62 | 69 |

All twelve lakes are on the board. IV–VI widen the lake and
force two return hauls; VII–XII run three hauls plus a final
load by the ice-house, accept no spoiled ice, and relight
toward full morning as the delivered pile grows beside the
dock. Sawtooth pacing: VII and IX are the rest beats, VIII is
the first ten-block spike, XII is the eleven-block climax.

![Lake XII, two hauls docked](docs/screenshots/lake12-1280x720.png)

Three depth rules bind one at a time, then together:
**sled weight** (VII — a sled with two or more aboard is too
heavy for thin ice; cross light, walk around, or unload
first), **saw wear** (VIII — the edge dulls after three cuts
and a dull saw needs two actions per block; whetstone stops
hone it) and the **thaw front** (IX — every few moves the
thaw takes another row from the north shore, melting clear
and deep blocks back to thin). X–XII bind all three, and the
tally-board chips track each live rule — sled weight, saw
edge, thaw row — while unbound rules stay sealed. Unbinding
VII–XII is proven strictly easier by the solver ablation in
`tests/bot.js`: the rules genuinely bite.

## Tech

Static files, no build step. Three.js 0.160.0 pinned via jsdelivr
importmap. The sim (`physics.js`) is pure and deterministic — no
DOM, no randomness — and every lake's par is certified by the
exact BFS solver in `tests/bot.js`, which also proves seeded
random, one-strategy and identity-blind greedy bots fail and
that the bound depth rules strictly bite on VII–XII.

```sh
npm run serve        # local static server
npm test             # smoke + bot + tail-check
npm run render-check # headless browser playthrough + screenshots
```

## License

MIT — see [LICENSE](LICENSE).
