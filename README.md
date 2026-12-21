[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Akalh/flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Akalh/flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Aurora Valley — 3 Routes, 24 Rings, 3 Aircraft, 3 Skies, Lit Cockpit, Stall/Fuel/Hull, Landing Debrief

A complete 3-D flight game in the browser. Pick a route, an aircraft and
a sky from the title menu, take off from a valley airfield, thread the
glowing rings, then bring the aeroplane home and land it on the runway
before your fuel (or the light) runs out. Every flight ends with a
flight-recorder debrief: rings and bullseyes, landing quality and sink
rate, time and fuel bonuses, hull state, total score and an S/A/B/C grade.

**3 routes, 24 rings** — Valley Tour over patchwork farmland and the
snow-peak shoulder; Gorge Run low and fast down the river gorge; Peak
Circuit high around both snow summits. **3 aircraft** — the balanced
Tourer, the slow high-lift Bush Plane on tundra tyres, and the fast,
twitchy Sport that stalls hot; each has its own flight model and livery.
**3 skies** — Golden Hour, Midday Clear, and Dusk Crosswind, where a
gusting crosswind (shown live on the HUD) drifts the aeroplane off the
centreline unless you crab into it.

Everything is original and self-contained: a hand-written WebGL renderer
(no libraries, no assets, no network requests) with filmic lighting —
hemisphere ambient, wrapped diffuse, specular sheen, height fog with sun
scatter, ACES tonemapping, cirrus sky, shaded billboard clouds, vignette
and sun glare — procedural terrain with patchwork fields, forest
mottling, rock strata and snow peaks, modelled aircraft with spinning
propellers, wingtip vapour trails and nav lights, a lit cockpit view,
and synthesised WebAudio engine, wind and chimes.

## How to play

1. **Choose** — ↑↓ picks a menu row (route / aircraft / sky), ←→ changes
   it, Enter flies. Clicking a menu row cycles it too.
2. **Take off** — full throttle, steer with the rudder, ease back at
   rotation speed.
3. **Thread the rings** — the next ring glows gold with a beacon pillar
   and a HUD marker showing its distance. 1,000 pts per ring, +500 for a
   bullseye through the middle.
4. **Land back home** — gear down, flaps down, crab into any crosswind,
   aim for the piano keys. Landing bonus 2,000 pts (+1,000 for a
   greaser), plus time and fuel bonuses in the debrief.
5. Watch the **fuel**, **hull** and **wind**: slow flight stalls,
   overspeed shakes the airframe, and the terrain is exactly as solid as
   it looks.

## Controls

| Input | Action |
| --- | --- |
| ↑ / ↓, ← / → (menu) | Choose route / aircraft / sky |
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
| Esc (debrief) | Back to the menu |

The HUD carries a compass tape, airspeed and altitude tapes, a lit
instrument cluster (airspeed dial, artificial horizon, altimeter,
throttle/fuel/hull bars, gear/flap/stall lamps), a mission panel with
route, ring progress, score and live wind, and a minimap of the whole
valley with the selected course.

## Running it

Static files, no build step. Serve the `game/` folder with any static HTTP
server and open it in a desktop browser:

```sh
node serve.ts          # then open http://localhost:8080
```

Screenshot scenes (real gameplay states flown by an autopilot, then frozen):
`?shot=1` lit cockpit banking toward ring 1, `?shot=2` Sport rotating off
the runway at midday, `?shot=3` Peak Circuit at dusk in the crosswind,
`?shot=4` the landing debrief.

## Layout

- `game/index.html` — page shell (WebGL canvas + HUD canvas)
- `game/src/main.js` — boot, menu/screens, fixed-step loop
- `game/src/world.js` — flight model, wind, mission rules, grading
- `game/src/terrain.js` — the valley as pure maths (height, colour, river)
- `game/src/scene.js` — builds and draws terrain, water, airfield, village,
  trees, turbines, balloons, clouds, rings and the three aircraft
- `game/src/plane.js` — the three aircraft models and liveries
- `game/src/gl.js` — raw WebGL renderer, skies, sprites, particles, matrices
- `game/src/hud.js` — instruments, minimap, menu, debrief
- `game/src/camera.js` — chase and cockpit cameras
- `game/src/input.js` — keyboard + mouse controls
- `game/src/audio.js` — synthesised engine, wind and effects
- `game/src/shots.js` — the four screenshot scenes
- `game/src/config.js`, `game/src/random.js` — routes/skies/aircraft tuning,
  seeded noise
- `main.ts`, `vendor/makefun-game.ts` — make.fun hand-in (copies `game/` and
  `screenshots/` to the output and writes the dossier)
