# The King's Pit

A gladiator battle dungeon in the browser, made with Three.js. Beat nine fighters, a lion and a dragon among them, one at a time, each harder than the last, then fight the king himself.

Made by Siddharth Mirchandani and Aarav Kumar for EECS 11.

## Play

Serve this folder with any static server and open it, for example `npx serve` or `python3 -m http.server`. There is no build step.

| Key | |
| --- | --- |
| WASD, mouse | move, look |
| Left click | attack (three-hit combo), smack the gong to start the next fight |
| Right click | block; block at the last moment to parry |
| Space | roll |
| E | pick up a weapon or shield |
| Q | throw your weapon |
| M (or the corner button), Esc, H | all sound on or off, pause, hide the controls list |

## Rules

- Easy, Medium or Hard changes how much damage opponents do, how fast and often they attack, and how much health they have.
- You do not heal during a fight. Your health fills back up while the crowd celebrates a win, and between the king's health bars.
- Emptying it costs one of your three hearts and restarts the current fight from the beginning. Lose all three and the run is over.
- Winning a fight gives one heart back. Beaten fighters drop their weapon. Two-handed weapons (pitchfork, great hammer, tree, sceptre) put your shield away until you switch back.
- The king has three health bars. He changes after each one.
- Progress is saved in the browser after every fight.

## Code

- `src/main.js`: input, camera, order of the fights and scenes
- `src/combat.js`: hits, blocks, projectiles, pickups, enemy brains
- `src/director.js`: dialogue and cutscene camera
- `src/roster.js`: every fighter, the king, all the dialogue and difficulty numbers
- `src/beasts.js`: the lion and the dragon, on the same springs
- `src/speech.js`: turns a line of text into mumbled syllables
- `src/fighter.js`, `src/looks.js`, `src/weapons.js`: the wobbly bodies, outfits and weapons
- `src/arena.js`, `src/audio.js`: the pit and all sound (synthesised, no files)
