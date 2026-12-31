# Neon Hunt

A fast Three.js hunting game on an alien desert. No build step.

## Run it on your computer
    npx serve .

## Put it online
1. On github.com create a new repository, then "uploading an existing file" and drag in everything in this folder.
2. On vercel.com choose Add New > Project, import that repository, set Framework Preset to "Other", and Deploy.
Every later push to GitHub redeploys automatically.

## Modes
- **Sunset**: 60 seconds on the clock. Kills buy time, and your bounty animal pays double. Golden rabbits are worth chasing.
- **Midnight**: tigers and bears in growing waves. Three hearts.

Kills within 4.5 seconds of each other build a combo, up to 8 times the points. Head shots, shots in mid air,
shots from a slide, long shots and close kills all pay extra.

## Controls
| | |
|---|---|
| WASD, mouse | run, look |
| Space | jump, again in the air to double jump |
| E or Shift | dash (nothing can hurt you during it) |
| C | slide while running, faster downhill |
| Left click | fire, hold to keep firing |
| Right click or V | aim; in mid air it slows time |
| F | strike (much stronger with the knife) |
| R | reload early; on the end screen, play again |
| M, Esc | music, pause |

## Where things are
`movement.js` running, dashing, sliding. `arcade.js` score, combos, pickups. `animals.js` prey and predators.
`weapons.js` gun speeds and damage. `world.js`, `sky.js`, `crystals.js`, `terrain.js` the place itself.
