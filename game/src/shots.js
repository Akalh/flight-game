// shots.js — the four screenshot scenes behind ?shot=1|2|3|4. Each one puts
// the real aircraft in a real situation and then flies it forward with a
// simple autopilot through the ordinary flight model for a few seconds, so
// every frame is a genuine moment of the game (same code, same physics),
// then freezes for the camera. 1 = cover: banking toward ring 1 over the
// valley. 2 = rotation off the runway. 3 = cockpit view down the river
// valley. 4 = final approach, gear and flaps down.
import { AIRFIELD, RINGS, STEP } from './config.js';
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
  const desiredThrottle = clamp(targetSpeed / 122 * (state.flaps ? 1.38 : 1) * (state.gear ? 1.06 : 1), 0, 1);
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
const ringTarget = (i) => [RINGS[i].x, RINGS[i].y, RINGS[i].z];

export function stageShot(name, world) {
  const id = String(name);
  if (id === '2' || id === 'takeoff') {
    world.reset();
    // Full-throttle ground roll, rotate, climb away over the field.
    for (let i = 0; i < 20 / STEP; i++) {
      const s = world.state;
      const input = s.onGround
        ? { pitch: s.speed > 35 ? 0.85 : 0, roll: 0, steer: clamp(-s.pos[0] * 0.02, -1, 1), throttle: 1, brake: false }
        : autopilot(s, [AIRFIELD.x - 260, 330, AIRFIELD.z - 2600], 74);
      world.step(STEP, input);
      if (!s.onGround && s.pos[1] > AIRFIELD.elevation + 30 && s.speed > 50) break;
    }
    world.state.events.length = 0;
    return { cameraMode: 'chase', screen: 'play' };
  }
  if (id === '3' || id === 'cockpit') {
    world.placeAirborne({
      pos: [-1490, 512, -940], heading: -0.72, pitch: 0.02, roll: -0.18,
      speed: 70, throttle: 0.72, ringsPassed: 2, score: 2150, time: 96,
    });
    fly(world, 3.6, ringTarget(2), 68);
    return { cameraMode: 'cockpit', screen: 'play' };
  }
  if (id === '4' || id === 'landing') {
    world.placeAirborne({
      pos: [95, 238, 4520], heading: -0.04, pitch: -0.04, roll: 0.05,
      speed: 52, throttle: 0.36, ringsPassed: RINGS.length, score: 9450, time: 512,
      gear: true, flaps: true,
    });
    fly(world, 6.0, [AIRFIELD.x, AIRFIELD.elevation + 48, AIRFIELD.z + 300], 49);
    world.say('Final approach — gear down, flaps down, aim for the piano keys', 30);
    return { cameraMode: 'chase', screen: 'play' };
  }
  // 1 / cover (default): airborne over the farmland, banking toward ring 1
  // with the river, valley and snow peaks ahead in the evening light.
  world.placeAirborne({
    pos: [260, 338, 1720], heading: -0.12, pitch: 0.03, roll: 0.10,
    speed: 69, throttle: 0.70, ringsPassed: 0, score: 0, time: 38,
  });
  fly(world, 7.0, ringTarget(0), 68);
  world.say('Ring 1 ahead — thread the gold hoop', 30);
  return { cameraMode: 'chase', screen: 'play' };
}
