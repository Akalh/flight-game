// shots.js — the four screenshot scenes behind ?shot=1|2|3|4. Each one
// puts the real aircraft in a real situation and flies it forward with a
// simple autopilot through the ordinary flight model for a few seconds,
// so every frame is a genuine moment of the game (same code, same
// physics), then freezes for the camera. 1 = cover: lit cockpit banking
// toward ring 1 over the valley. 2 = Sport rotating off the runway at
// midday. 3 = Peak Circuit at dusk in the crosswind, snow summits ahead.
// 4 = the flight-recorder debrief after a completed Valley Tour.
import { AIRFIELD, STEP } from './config.js';
import { clamp } from './random.js';

/** Autopilot: steer toward a target point at a target speed. */
function autopilot(state, target, targetSpeed) {
  const dx = target[0] - state.pos[0];
  const dy = target[1] - state.pos[1];
  const dz = target[2] - state.pos[2];
  const desiredHeading = Math.atan2(dx, -dz);
  let err = desiredHeading - state.heading;
  err = Math.atan2(Math.sin(err), Math.cos(err));
  const rollTarget = clamp(err * 1.35, -0.72, 0.72);
  const horiz = Math.max(60, Math.hypot(dx, dz));
  const pitchTarget = clamp(Math.atan2(dy, horiz), -0.34, 0.34);
  const desiredThrottle = clamp(targetSpeed / (state.aircraft.maxSpeed * 1.03) * (state.flaps ? 1.38 : 1) * (state.gear ? 1.06 : 1), 0, 1);
  return {
    pitch: clamp((pitchTarget - state.pitch) * 2.6, -1, 1),
    roll: clamp((rollTarget - state.roll) * 2.4, -1, 1),
    steer: clamp(-state.pos[0] * 0.02 - state.heading * 1.6, -1, 1),
    throttle: clamp((desiredThrottle - state.throttle) * 3, -1, 1),
    brake: false,
  };
}
function fly(world, seconds, target, targetSpeed) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) world.step(STEP, autopilot(world.state, target, targetSpeed));
  world.state.events.length = 0;
}
const ringTarget = (world, i) => {
  const r = world.state.rings[i];
  return [r.x, r.y, r.z];
};

export function stageShot(name, world) {
  const id = String(name);
  if (id === '2' || id === 'takeoff') {
    world.configure({ route: 0, aircraft: 2, sky: 1 }); // Sport, Midday Clear
    world.reset();
    // Full-throttle ground roll, rotate, climb away over the field.
    for (let i = 0; i < 20 / STEP; i++) {
      const s = world.state;
      const input = s.onGround
        ? { pitch: s.speed > s.aircraft.rotateSpeed - 2 ? 0.85 : 0, roll: 0, steer: clamp(-s.pos[0] * 0.02, -1, 1), throttle: 1, brake: false }
        : autopilot(s, [AIRFIELD.x - 260, 330, AIRFIELD.z - 2600], 82);
      world.step(STEP, input);
      if (!s.onGround && s.pos[1] > AIRFIELD.elevation + 30 && s.speed > 56) break;
    }
    world.state.events.length = 0;
    return { cameraMode: 'chase', screen: 'play' };
  }
  if (id === '3' || id === 'peak') {
    world.configure({ route: 2, aircraft: 2, sky: 2 }); // Peak Circuit, Sport, Dusk Crosswind
    world.placeAirborne({
      pos: [-2050, 1330, -2650], heading: -0.62, pitch: 0.03, roll: -0.30,
      speed: 88, throttle: 0.74, ringsPassed: 1, score: 1500, time: 214,
    });
    fly(world, 4.2, ringTarget(world, 1), 86);
    world.say('Peak Circuit — crab into the crosswind', 30);
    return { cameraMode: 'chase', screen: 'play' };
  }
  if (id === '4' || id === 'debrief') {
    world.configure({ route: 0, aircraft: 0, sky: 0 }); // Valley Tour, Tourer, Golden Hour
    world.placeAirborne({
      pos: [60, 150, 3380], heading: 0.02, pitch: -0.02, roll: 0.03,
      speed: 46, throttle: 0.30, ringsPassed: 8, score: 0, time: 486,
      gear: true, flaps: true,
    });
    fly(world, 3.0, [AIRFIELD.x, AIRFIELD.elevation + 30, AIRFIELD.z + 200], 44);
    // Freeze on the debrief of the tour just flown: real breakdown fields,
    // the same ones the mission code fills in during play.
    const s = world.state;
    Object.assign(s, {
      phase: 'complete', ringsPassed: 8, bullseyes: 3, time: 486,
      fuel: 0.41, hull: 0.94, touchdownSink: 1.6,
      lastLandingQuality: 'greased it on',
      breakdown: { rings: 9500, landing: 3000, time: 1656, fuel: 410 },
    });
    s.score = s.breakdown.rings + s.breakdown.landing + s.breakdown.time + s.breakdown.fuel;
    s.events.length = 0;
    return { cameraMode: 'chase', screen: 'over' };
  }
  // 1 / cover (default): lit cockpit over the farmland, banking toward
  // ring 1 with the river, valley and snow peaks ahead in evening light.
  world.configure({ route: 0, aircraft: 0, sky: 0 });
  world.placeAirborne({
    pos: [260, 338, 1720], heading: -0.12, pitch: 0.03, roll: 0.10,
    speed: 69, throttle: 0.70, ringsPassed: 0, score: 0, time: 38,
  });
  fly(world, 12.6, ringTarget(world, 0), 68);
  world.say('Ring 1 ahead — thread the gold hoop', 30);
  return { cameraMode: 'cockpit', screen: 'play' };
}
