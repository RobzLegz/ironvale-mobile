# Ironvale Mobile

Ironvale for phones and tablets, built with Expo, React Native Skia and localStorage. There is no backend or database. Saves live in on-device SQLite through the `expo-sqlite` localStorage polyfill.

## Run

```sh
npm install
npx expo start        # open in Expo Go: no native build needed
npm test              # simulation tests, shared with the desktop game
```

`ironvale://?start=skirmish` (or `exp://<host>:8081/--/?start=skirmish` in Expo Go) jumps straight into a match.

## Matches

**Custom Game** offers one to seven computers, 48 to 128 tiles per side, the great lake or the landlocked deep forest, four seasons, starting resources, speed, fog and a map seed, with a preview of the map. **Advanced** sets teams and what you and the computers start with. **Save Mode** keeps a setup under a name in **Game Modes**. The last setup is remembered.

The desktop campaigns are not offered here. Their data and rules still come along in `src/core/`, because the shared modules import them.

## Controls

| Gesture | Effect |
| --- | --- |
| Tap | Select. With troops selected, give the context order: move, attack, harvest, repair |
| Double tap a unit | Select every visible unit of that type |
| Drag | Pan the battlefield |
| Hold, then drag | Selection box |
| Pinch | Zoom around your fingers |
| Minimap tap or drag | Look there. With a command armed, give it there |
| Command button | Train, research, build, or arm a command. Tap a lit command again to cancel it. Hold for cost and requirements |
| Attack | Tap an enemy to attack it, or open ground to attack-move |
| Queue (flag) | While lit, orders line up behind the current one and flags mark the route. With a building chosen, place several in a row |
| Rally point | Set it on a mine or tree and new workers start gathering at once |
| Worker and sword buttons | Next idle worker (with count), whole army |
| Red hall button | Appears under attack and jumps there |
| +1, +2, +3 | Appears with several troops selected: save them as that group. Then tap to recall, hold to replace |
| Selection panel | Tap a unit type to select only that type, hold a portrait for full statistics |

Placing a building shows its footprint on free ground near the middle of the view. Drag the footprint to move it, or tap elsewhere to bring it there. A check mark means the spot is valid: tap the footprint to build. The red X closes the build menu.

## Layout

| Path | Contents |
| --- | --- |
| `src/core/` | Copied unchanged from the desktop game: data, world, forest, grid, economy, combat, ai, sim, storage, and the campaign modules they import (objectives, frontiers) |
| `src/gfx/canvas2d.js` | A subset of the Canvas 2D API on Skia, so the desktop art and renderer port with small edits |
| `src/gfx/art.js` | Desktop `art.js` with only image loading and the canvas factory replaced |
| `src/gfx/render.js` | Desktop `render.js` drawing into an SkPicture, with terrain and the soft fog edge cached per 8×8 tile chunk |
| `src/gfx/preview.js` | The survey map in the match setup |
| `src/gfx/minimap.js` | One-pixel-per-tile bitmap rebuilt each tick |
| `src/game/commands.js` | Orders and selection from desktop `input.js`, without the DOM |
| `src/game/setup.js` | Match setups, teams and saved game modes from desktop `main.js` |
| `src/game/touch.js` | Gesture state machine |
| `src/game/session.js` | 12 Hz tick loop, autosave, daily seed |
| `src/game/audio.js` | Plays the desktop effects from `assets/sounds/`, which `scripts/render-sounds.mjs` renders from the desktop `audio.js` |
| `src/app/` | Expo Router screens: menu and battle |
| `src/components/setup.tsx` | Custom Game, Advanced Settings and Game Modes |

Each frame is recorded on the JS thread and handed to a `SkiaPictureView` with no React render. The HUD re-renders about seven times a second.

Computer opponents are slower than on desktop to allow for touch controls. Tune them in `src/game/pace.js`, not in the core.

To keep both games in step, copy changed files from the desktop `src/` into `src/core/` and run `npm test`.
