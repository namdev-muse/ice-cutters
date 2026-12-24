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

## Lakes (v0.3.0)

| Lake | Name | Quota | Par | Thaw |
| --- | --- | --- | --- | --- |
| I | The First Cutting | 3 | 11 | 17 |
| II | The Long Haul | 4 | 16 | 23 |
| III | The Cutter's Round | 5 | 24 | 32 |
| IV | The Broad Reach | 7 | 34 | 42 |
| V | The Narrow Water | 7 | 38 | 45 |
| VI | The Morning Haul | 8 | 36 | 43 |
| VII | The Singing Ice | 8 | 41 | 48 |
| VIII | The Dull Edge | 10 | 57 | 64 |
| IX | The Thaw Line | 8 | 51 | 58 |
| X | The Three Rules | 10 | 59 | 66 |
| XI | The Long Morning | 10 | 57 | 64 |
| XII | The Last Haul | 11 | 60 | 67 |

All twelve lakes are on the board. IV–VI widen the lake and
force two return hauls; VII–XII run three hauls plus a final
load by the ice-house, accept no spoiled ice, and relight
toward full morning as the delivered pile grows beside the
dock. Sawtooth pacing: VII and IX are the rest beats, VIII is
the first ten-block spike, XII is the eleven-block climax.

![Lake XII, two hauls docked](docs/screenshots/lake12-1280x720.png)

The sealed rules are still waiting on the board, foreshadowed
by the lakes that will bind them: **sled weight** (VII — a
heavy sled cannot cross thin ice; the thin crossings already
sing under a loaded sled), **saw wear** (VIII — a dull saw
needs two actions; whetstone stops restore it) and the
**thaw front** (IX — the thaw line advances a row at a time,
melting clear ice back to thin). X–XII bind all three. Their
par lines already respect those rules: binding each one is
proven strictly harder, never easier, by the solver ablation
in `tests/bot.js`.

## Tech

Static files, no build step. Three.js 0.160.0 pinned via jsdelivr
importmap. The sim (`physics.js`) is pure and deterministic — no
DOM, no randomness — and every lake's par is certified by the
exact BFS solver in `tests/bot.js`, which also proves seeded
random and one-strategy bots fail and that binding each sealed
depth rule never makes a lake easier.

```sh
npm run serve        # local static server
npm test             # smoke + bot + tail-check
npm run render-check # headless browser playthrough + screenshots
```

## License

MIT — see [LICENSE](LICENSE).
