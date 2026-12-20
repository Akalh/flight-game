// world.js — the flight model and the mission. Arcade-but-honest physics:
// throttle drives airspeed, pitch trades speed for height, banked turns
// cost speed, slow flight stalls, and the ground is unforgiving unless you
// meet the runway gently, aligned, gear down. Mission: take off, thread
// eight target rings around the valley, then land back at the airfield.
import { AIRFIELD, FLIGHT, RINGS, SCORE } from './config.js';
import { clamp, lerp } from './random.js';
import { heightAt, onRunway } from './terrain.js';

/** Unit normal of each ring's plane, pointing along the course direction. */
export const RING_NORMALS = RINGS.map((ring, i) => {
  const prev = i === 0 ? { x: AIRFIELD.x, y: 260, z: AIRFIELD.z } : RINGS[i - 1];
  const next = i === RINGS.length - 1 ? { x: AIRFIELD.x, y: 220, z: AIRFIELD.z } : RINGS[i + 1];
  const d = [next.x - prev.x, next.y - prev.y, next.z - prev.z];
  const l = Math.hypot(...d) || 1;
  return [d[0] / l, d[1] / l, d[2] / l];
});

export function createWorld() {
  const state = {};
  function reset() {
    Object.assign(state, {
      pos: [AIRFIELD.x, AIRFIELD.elevation + 1.7, AIRFIELD.z + 640],
      heading: 0, pitch: 0, roll: 0, speed: 0, throttle: 0,
      fuel: 1, hull: 1, gear: true, flaps: false,
      onGround: true, airborneOnce: false, stalled: false, vspeed: 0,
      ringsPassed: 0, score: 0, time: 0, started: false,
      phase: 'ready', // ready | flying | complete | crashed
      message: '', messageUntil: 0, lastLandingQuality: '',
      particles: [], events: [], propAngle: 0, touchdownSink: 0,
    });
  }
  reset();

  const groundAt = (x, z) => onRunway(x, z, 6) ? AIRFIELD.elevation : heightAt(x, z);
  const say = (text, seconds = 3.2) => { state.message = text; state.messageUntil = state.time + seconds; };
  const emit = (type) => state.events.push(type);

  function burst(x, y, z, color, count = 90, spread = 26) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
      const v = spread * (0.35 + Math.random() * 0.85);
      state.particles.push({
        p: [x, y, z],
        v: [Math.sin(b) * Math.cos(a) * v, Math.cos(b) * v, Math.sin(b) * Math.sin(a) * v],
        life: 0, maxLife: 0.9 + Math.random() * 0.9, color, size: 2.2 + Math.random() * 2.6,
      });
    }
  }

  function checkRing(prev, next) {
    const i = state.ringsPassed;
    if (i >= RINGS.length) return;
    const ring = RINGS[i], n = RING_NORMALS[i];
    const dPrev = (prev[0] - ring.x) * n[0] + (prev[1] - ring.y) * n[1] + (prev[2] - ring.z) * n[2];
    const dNext = (next[0] - ring.x) * n[0] + (next[1] - ring.y) * n[1] + (next[2] - ring.z) * n[2];
    if (dPrev < 0 && dNext >= 0) {
      const t = dPrev / (dPrev - dNext);
      const cx = lerp(prev[0], next[0], t), cy = lerp(prev[1], next[1], t), cz = lerp(prev[2], next[2], t);
      const radial = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
      if (radial <= ring.r) {
        const bullseye = radial <= ring.r * 0.38;
        const gained = SCORE.ring + (bullseye ? SCORE.bullseye : 0);
        state.score += gained;
        state.ringsPassed += 1;
        burst(ring.x, ring.y, ring.z, bullseye ? [1, 0.82, 0.25] : [0.35, 0.95, 1]);
        emit(bullseye ? 'bullseye' : 'ring');
        say(state.ringsPassed >= RINGS.length
          ? `Final ring! +${gained} — now bring her home to the runway`
          : `Ring ${state.ringsPassed}/${RINGS.length}  +${gained}${bullseye ? '  BULLSEYE!' : ''}`);
      } else if (radial <= ring.r * 1.7) {
        say('So close — thread the glowing ring', 2);
        emit('miss');
      }
    }
  }

  function crash(reason) {
    state.phase = 'crashed';
    state.hull = Math.max(0, state.hull - 0.85);
    burst(state.pos[0], state.pos[1] + 2, state.pos[2], [1, 0.45, 0.15], 130, 34);
    say(reason, 6);
    emit('crash');
  }

  /** Advance one fixed step. input: {pitch, roll, throttle, brake, steer} in -1..1. */
  function step(dt, input) {
    if (state.phase === 'complete' || state.phase === 'crashed') {
      state.speed = Math.max(0, state.speed - 14 * dt);
      updateParticles(dt);
      return;
    }
    if (input.throttle > 0 && !state.started) { state.started = true; state.phase = 'flying'; }
    if (state.started) state.time += dt;
    state.throttle = clamp(state.throttle + input.throttle * dt * 0.55, 0, 1);
    if (state.fuel > 0) state.fuel = Math.max(0, state.fuel - dt * (0.12 + state.throttle) / FLIGHT.fuelSeconds);
    const power = state.fuel > 0 ? state.throttle : 0;
    state.propAngle += dt * (4 + power * 95 + state.speed * 0.25);

    const authority = clamp(state.speed / 46, 0.12, 1);
    if (state.onGround) {
      // Ground roll: steer with rudder, rotate when fast enough.
      state.heading += input.steer * dt * clamp(state.speed / 22, 0, 1) * 0.5;
      state.roll = lerp(state.roll, 0, dt * 6);
      const wantPitch = state.speed > 33 ? clamp(input.pitch, 0, 1) * 0.24 : 0;
      state.pitch = lerp(state.pitch, wantPitch, dt * 3.2);
      const target = power * FLIGHT.maxSpeed * 1.02;
      state.speed += clamp((target - state.speed) * 0.30, -12, 5.2) * dt;
      if (input.brake) state.speed = Math.max(0, state.speed - 16 * dt);
      if (state.speed > 36 && state.pitch > 0.07) {
        state.onGround = false;
        if (!state.airborneOnce) { state.airborneOnce = true; say('Airborne! Follow the gold ring — mouse or arrows to fly'); emit('takeoff'); }
      }
    } else {
      // Airborne: pitch and bank with speed-dependent authority.
      state.pitch = clamp(state.pitch + input.pitch * dt * 1.05 * authority, -0.85, 0.8);
      state.roll = clamp(state.roll + input.roll * dt * 2.4 * authority, -1.25, 1.25);
      if (Math.abs(input.roll) < 0.02) state.roll = lerp(state.roll, 0, dt * 0.55); // gentle self-level
      if (Math.abs(input.pitch) < 0.02) state.pitch = lerp(state.pitch, clamp(state.pitch, -0.06, 0.10), dt * 0.4);
      const turnRate = FLIGHT.gravity * Math.tan(clamp(state.roll, -1.1, 1.1)) / Math.max(state.speed, 24);
      state.heading += turnRate * dt;
      // Energy: engine vs drag vs gravity along the flight path.
      const dragK = 0.30 + (state.flaps ? 0.16 : 0) + (state.gear ? 0.05 : 0) + Math.abs(state.roll) * 0.10;
      const target = power * FLIGHT.maxSpeed * (state.flaps ? 0.8 : 1) * (state.gear ? 0.96 : 1);
      state.speed += (clamp((target - state.speed) * dragK, -13, 8.5) - Math.sin(state.pitch) * FLIGHT.gravity * 0.92) * dt;
      if (input.brake) state.speed = Math.max(0, state.speed - 10 * dt);
      state.speed = clamp(state.speed, 0, 150);
      state.stalled = state.speed < FLIGHT.stallSpeed;
      if (state.stalled) state.pitch = lerp(state.pitch, -0.42, dt * 1.6); // nose drops
      if (state.speed > 132) { state.hull -= dt * 0.03; if (Math.random() < dt * 2) say('Overspeed — airframe shuddering!', 1.4); }
      if (state.pos[1] > 2500) state.pitch = lerp(state.pitch, Math.min(state.pitch, 0), dt);
    }

    const prev = state.pos.slice();
    const cp = Math.cos(state.pitch);
    const vx = Math.sin(state.heading) * cp * state.speed;
    const vz = -Math.cos(state.heading) * cp * state.speed;
    let vy = Math.sin(state.pitch) * state.speed;
    if (!state.onGround && state.stalled) vy -= (FLIGHT.stallSpeed - state.speed) * 0.55;
    if (state.onGround) vy = 0;
    state.vspeed = vy;
    state.pos[0] += vx * dt;
    state.pos[1] += vy * dt;
    state.pos[2] += vz * dt;
    // Keep the tour inside the valley bowl.
    const edge = Math.hypot(state.pos[0], state.pos[2]);
    if (edge > 8800) { state.pos[0] *= 8800 / edge; state.pos[2] *= 8800 / edge; say('Turn back — the tour stays in Aurora Valley', 2); }

    if (!state.onGround) checkRing(prev, state.pos);

    // Ground contact.
    const ground = groundAt(state.pos[0], state.pos[2]);
    const clearance = state.gear ? 1.7 : 1.05;
    if (state.pos[1] <= ground + clearance) {
      const sink = -vy;
      const aligned = Math.abs(Math.sin(state.heading)) < 0.42; // roughly N or S
      const paved = onRunway(state.pos[0], state.pos[2], 4);
      if (!state.onGround && state.airborneOnce) {
        state.touchdownSink = sink;
        if (paved && aligned && state.gear && sink < 6.5 && Math.abs(state.roll) < 0.4 && state.speed < 78) {
          const soft = sink < 2.2;
          state.lastLandingQuality = soft ? 'greased it on' : sink < 4 ? 'firm but fair' : 'heavy arrival';
          if (state.ringsPassed >= RINGS.length) {
            const bonus = SCORE.landing + (soft ? SCORE.softLanding : 0);
            state.score += bonus;
            say(`Touchdown — you ${state.lastLandingQuality}. Landing bonus +${bonus}`, 5);
          } else {
            say(`Touchdown — you ${state.lastLandingQuality}. ${RINGS.length - state.ringsPassed} rings still out there`, 4);
          }
          emit('touchdown');
          state.hull -= sink > 4.5 ? 0.12 : 0.02;
        } else if (!state.gear && paved && sink < 4 && state.speed < 60) {
          state.hull -= 0.35; say('Belly landing! Sparks everywhere — gear down next time (G)', 5); emit('scrape');
        } else if (sink < 3.2 && state.speed < 42 && Math.abs(state.roll) < 0.3) {
          state.hull -= 0.3; say('Forced landing in the rough. The tour ends here.', 6);
          state.phase = 'crashed'; emit('crash');
        } else {
          crash(paved ? 'That arrival bent the aeroplane. Tour over.' : 'Into the terrain. Tour over.');
        }
      }
      state.pos[1] = ground + clearance;
      state.onGround = true;
      if (state.phase !== 'crashed') {
        if (state.speed < 32) state.pitch = lerp(state.pitch, 0, dt * 5); // don't fight rotation
        // Mission complete once rolled to a stop back home.
        if (state.ringsPassed >= RINGS.length && paved && state.speed < 6 && state.airborneOnce) {
          state.phase = 'complete';
          const timeBonus = Math.max(0, Math.round((900 - state.time) * SCORE.perSecondLeft));
          state.score += timeBonus;
          say(`Tour complete! Time bonus +${timeBonus}`, 8);
          emit('complete');
        }
      }
    } else if (state.pos[1] > ground + clearance + 2.5) {
      state.onGround = false;
    }
    if (state.hull <= 0 && state.phase !== 'crashed') crash('The airframe gave up. Tour over.');
    // Smoke trail when hurt.
    if (state.hull < 0.55 && state.speed > 20 && Math.random() < 0.75) {
      state.particles.push({
        p: state.pos.slice(), v: [0, 2.5, 0], life: 0, maxLife: 1.6,
        color: [0.25, 0.25, 0.27], size: 3.4,
      });
    }
    updateParticles(dt);
  }
  function updateParticles(dt) {
    for (const pt of state.particles) {
      pt.life += dt;
      pt.p[0] += pt.v[0] * dt; pt.p[1] += pt.v[1] * dt; pt.p[2] += pt.v[2] * dt;
      pt.v[1] -= 3.5 * dt;
    }
    state.particles = state.particles.filter((pt) => pt.life < pt.maxLife);
  }

  /** Place the aircraft airborne (screenshot staging, then real physics flies it). */
  function placeAirborne({ pos, heading = 0, pitch = 0, roll = 0, speed = 62, throttle = 0.66, ringsPassed = 0, gear = false, flaps = false, score = 0, time = 0 }) {
    reset();
    Object.assign(state, {
      pos: pos.slice(), heading, pitch, roll, speed, throttle, ringsPassed, gear, flaps,
      score, time, onGround: false, airborneOnce: true, started: true, phase: 'flying',
      fuel: 0.82,
    });
  }

  return { state, step, reset, placeAirborne, say };
}
