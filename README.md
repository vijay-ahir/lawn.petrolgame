# Lawn Patrol

A 3D arcade shooter that runs in the browser. Drive a wind-up toy tank around a
garden and hold it against waves of bugs. The ground grows every level, and new
bugs, gardens and tanks unlock as you go.

Built with React, Vite, Tailwind CSS and Three.js. All 3D models, textures and
sounds are generated in code — there are no asset files.

## Run it

```bash
npm install
npm run dev      # open the printed URL
npm run build    # production build in dist/ (a single index.html)
npm run preview  # serve the build
```

## How to play

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Drive | `WASD` or arrow keys | left thumb |
| Fire | `Space` or click | hold right thumb |
| Aim | mouse (auto-aims when still) | drag right thumb |
| Boost (dodge / ram) | `Shift` | Boost button |
| Pause / mute | `P` / `M` | top-right buttons |
| Switch tank | `T` between levels | tap the tank row |

- Chain kills to raise your score multiplier (up to x8).
- After each level, pick one of three upgrades. The screen also previews what
  the next level adds (ground size, new bugs, boss, new tank).
- Red circles on the ground mark where a bomb, leap or explosion is landing.
- Arrows at the screen edge point to bugs you can't see.
- Best score, highest level reached and chosen tank are saved in the browser.
- Works in landscape and portrait; the controls adapt to touch devices.

## Project layout

```
index.html                  entry page
src/main.tsx                React root
src/App.tsx                 screens and HUD wiring
src/index.css               fonts, theme, HUD styles
src/game/config.ts          ALL game content and difficulty (start here)
src/game/engine.ts          game loop, input, AI, camera, combat
src/game/world.ts           gardens, growing fence, props, lighting
src/game/models.ts          low-poly tank and bug models (built in code)
src/game/props.ts           scenery props per garden
src/game/effects.ts         particles, danger circles, screen effects, minimap
src/game/audio.ts           WebAudio sound effects
src/game/types.ts          shared types
src/components/             HUD, menus, upgrade picker, touch controls
```

## Tuning the game

Everything about balance lives in `src/game/config.ts`:

- `levelPlan(level)` — bug count, spawn rate, HP, speed, damage per level
- `arenaSize(level)` — how fast the ground grows (`min(41, 13 + level * 2)`)
- `ENEMIES` — each bug's stats and the level it appears on (`from`)
- `TANKS` — each tank's stats and unlock level
- `GARDENS` — names and colours of the gardens
- `UPGRADES` — the upgrade cards offered between levels

See `INSTRUCTIONS.md` for a full walkthrough of the code.
