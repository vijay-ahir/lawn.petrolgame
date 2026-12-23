# Instructions: playing and changing Lawn Patrol

## 1. Install and run

```bash
npm install        # once, to fetch React, Vite, Tailwind and Three.js
npm run dev        # start the dev server, then open the printed URL
npm run build      # build for production; output is a single dist/index.html
npm run preview    # serve that build locally
```

No build step is needed to play — any static server works, since the build
inlines everything into `dist/index.html`.

## 2. Controls

Keyboard and mouse:

- `W` `A` `S` `D` or arrow keys — drive
- `Space` or left click — fire (hold to keep firing)
- Mouse — aim. If you don't move the mouse, the tank auto-aims at the nearest bug
- `Shift` — boost: a short speed burst that dodges shots and rams bugs
- `P` or `Esc` — pause, `M` — mute
- `1` `2` `3` — pick an upgrade, `T` — switch tank (only on menus)

Touch (detected automatically on phones):

- Left half of the screen — drag the "Drive" stick
- Right half — hold the "Fire" pad to shoot, drag it to aim by hand
- Round Boost button — boost (its ring shows the recharge)

## 3. How a run works

1. Title screen: pick a tank and a starting garden, then start.
2. Clear every bug of the level. New bugs dig out of the mounds at the edge.
3. Pick one of three upgrades. The bottom panel previews the next level.
4. Every level the fence moves out and the ground gets bigger (30 x 30 m at
   level 1 up to 82 x 82 m at level 14).
5. Every 2 levels the garden changes; every 5 levels a boss appears
   (The Queen at 5, The Mole at 10, then alternating).
6. When your hull hits zero, the run ends and your best score is saved.

Unlocks: tanks unlock at levels 2, 4, 6 and 8; gardens at levels 1, 3, 5, 7, 9.
Starting in a later garden gives you the upgrades you would have collected.

## 4. What each enemy does

| Enemy | Level | Behaviour |
|---|---|---|
| Scuttler | 1 | Charges, weaving side to side |
| Spitter | 2 | Keeps its distance and spits pink globs |
| Wasp | 3 | Circles, then swoops straight at you |
| Stag | 4 | Winds up, then charges in a straight line |
| The Queen | 5, 10, 15... | Boss: radial bursts, aimed fans, calls scuttlers |
| Fizzer | 6 | Flashes, then explodes if you don't kill it in time |
| Hopper | 7 | Hops to where the red circle shows, lands on you |
| Snail tank | 8 | Slow, but lobs bombs over your cover |
| Weaver | 9 | Shoots webs that slow you down (boost to break free) |
| The Mole | 10, 15... | Boss: tunnels under you, surfaces, throws dirt bombs |

## 5. What each tank does

| Tank | Level | Style |
|---|---|---|
| Wind-Up | 1 | Steady all-rounder |
| Twin Tin | 2 | Two fast barrels, thin hull |
| Boomer | 4 | Slow, tough, shells explode on impact |
| Sprinkler | 6 | Rapid water jet, short range, slows bugs it hits |
| Longshot | 8 | Slow heavy bolts that pierce a whole line of bugs |

## 6. Changing the game (all in `src/game/config.ts`)

```ts
levelPlan(level)   // per-level count, spawn gap, HP/speed/damage multipliers
arenaSize(level)  // ground half-width: change the formula to grow faster/slower
ENEMIES           // hp, speed, radius, damage, score, colour, unlock level
TANKS             // hull, speed, reload, damage, barrels, splash, slow, pierce
GARDENS           // garden names and colours (2 levels per garden)
UPGRADES          // cards offered between levels
HEAD_START        // upgrades granted when starting in a later garden
```

Examples:

- Make the ground grow faster: `arenaSize = (level) => Math.min(60, 13 + level * 4)`
- Make bugs tougher: raise `hp` in `levelPlan` or the `hp` field in `ENEMIES`
- Unlock all tanks immediately: set `unlock: 1` on each tank in `TANKS`
- Add a garden: append to `GARDENS` and to `THEMES` in `src/game/world.ts`

## 7. How the code is organised

- `src/game/engine.ts` — one `Game` class owns the loop. `update()` steps the
  player, enemies, shells, bombs and pickups; `frame()` renders. Input is read
  from a key set, the mouse and `game.touch` (written by the touch component).
- `src/game/world.ts` — one `World` per run. `setLevel(n)` retargets the fence
  and `update()` eases `arena` toward it, which re-lays the fence, decor and
  colliders. Changing garden calls `build()`, which rebuilds all scenery.
- `src/game/models.ts` + `props.ts` — every model is baked into a single
  vertex-coloured geometry, so a bug costs 2-3 draw calls.
- `src/game/effects.ts` — pooled particles, danger circles, the DOM score pops
  and the hurt flash.
- `src/game/audio.ts` — tiny WebAudio synth; sounds unlock on the first click.
- `src/components/*` — React reads a `Snapshot` object the engine emits, so the
  UI never touches the 3D state directly (except the minimap canvas and the
  touch sticks, which are passed in as refs/fields).

## 8. Tips for playing well

- Use rocks and pots as cover — shells and globs stop on them.
- Boost through pink globs and bombs instead of trying to shoot them.
- Save boost for the stag's charge and the weaver's web.
- Fizzers flash before exploding: shoot them during the flash.
- The minimap shows bugs behind cover and where the mounds are.
