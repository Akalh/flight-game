[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Akalh/flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Akalh/flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Aurora Valley Air Tour

A complete 3-D flight game in the browser: take off from a valley airfield at
golden hour, thread eight glowing target rings around the valley — over
patchwork farmland, down the river gorge, around the shoulder of the snow
peak and past the lake — then bring the aeroplane home and land it on the
runway before your fuel (or the light) runs out.

Everything is original and self-contained: a hand-written WebGL renderer (no
libraries, no assets, no network requests) with golden-hour lighting —
hemisphere ambient, wrapped diffuse, specular sheen, height fog with sun
scatter, ACES filmic tonemapping, cirrus sky, shaded billboard clouds,
vignette and sun glare — procedural terrain with patchwork fields, forest
mottling, rock strata and snow peaks, a modelled cream-and-crimson tourer
with spinning propeller, wingtip vapour trails and nav lights, and
synthesised WebAudio engine, wind and chimes.

## How to play

1. **Take off** — full throttle, steer with the rudder, ease back at ~70 kt.
2. **Thread the rings** — the next ring glows gold with a beacon pillar and a
   HUD marker showing its distance. 1,000 pts per ring, +500 for a bullseye
   through the middle.
3. **Land back home** — gear down, flaps down, aim for the piano keys.
   Landing bonus 2,000 pts (+1,000 for a greaser), plus a time bonus.
4. Watch the **fuel** and **hull**: slow flight stalls, overspeed shakes the
   airframe, and the terrain is exactly as solid as it looks.

## Controls

| Input | Action |
| --- | --- |
| Mouse position | Steer (stick: offset from centre = deflection) |
| Mouse wheel | Throttle |
| W / S or ↑ / ↓ | Pitch |
| A / D or ← / → | Bank (rudder on the ground) |
| Shift / Ctrl | Throttle up / down |
| Space or B | Brake |
| G | Landing gear |
| F | Flaps |
| C | Chase / cockpit camera |
| P | Pause |
| R | Restart the tour |
| M | Mute |
| Enter / click | Start, confirm, fly again |

The HUD carries a compass tape, airspeed and altitude tapes, a lit
instrument cluster (airspeed dial, artificial horizon, altimeter,
throttle/fuel/hull bars, gear/flap/stall lamps), a mission panel with ring
progress and score, and a minimap of the whole valley with the course.

## Running it

Static files, no build step. Serve the `game/` folder with any static HTTP
server and open it in a desktop browser:

```sh
node serve.ts          # then open http://localhost:8080
```

Screenshot scenes (real gameplay states flown by an autopilot, then frozen):
`?shot=1` cover approach to ring 1, `?shot=2` rotation off the runway,
`?shot=3` cockpit view in the river valley, `?shot=4` final approach.

## Layout

- `game/index.html` — page shell (WebGL canvas + HUD canvas)
- `game/src/main.js` — boot, screens, fixed-step loop
- `game/src/world.js` — flight model and mission rules
- `game/src/terrain.js` — the valley as pure maths (height, colour, river)
- `game/src/scene.js` — builds and draws terrain, water, airfield, village,
  trees, turbines, balloons, clouds and rings
- `game/src/plane.js` — the aircraft model
- `game/src/gl.js` — raw WebGL renderer, sky, sprites, particles, matrices
- `game/src/hud.js` — instruments, minimap, menus
- `game/src/camera.js` — chase and cockpit cameras
- `game/src/input.js` — keyboard + mouse controls
- `game/src/audio.js` — synthesised engine, wind and effects
- `game/src/shots.js` — the four screenshot scenes
- `game/src/config.js`, `game/src/random.js` — tuning constants, seeded noise
- `main.ts`, `vendor/makefun-game.ts` — make.fun hand-in (copies `game/` and
  `screenshots/` to the output and writes the dossier)
