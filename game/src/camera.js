// camera.js — chase view (smoothed, lags into turns, partially rolls with
// the aircraft so banks feel physical) and cockpit view (at the pilot's
// eyes, full roll). Both keep the camera out of the terrain.
import { aircraftBasis, cross, norm } from './gl.js';
import { clamp, lerp } from './random.js';
import { heightAt } from './terrain.js';

export function createCamera() {
  let chaseHeading = 0, chasePitch = 0, initialised = false;
  function snap(state) { chaseHeading = state.heading; chasePitch = state.pitch; initialised = true; }
  function update(state, mode, dt) {
    if (!initialised) snap(state);
    if (mode === 'cockpit') {
      const basis = aircraftBasis(state.heading, state.pitch, state.roll);
      const pos = [
        state.pos[0] + basis.fwd[0] * 1.15 + basis.up[0] * 1.68,
        state.pos[1] + basis.fwd[1] * 1.15 + basis.up[1] * 1.68,
        state.pos[2] + basis.fwd[2] * 1.15 + basis.up[2] * 1.68,
      ];
      return { pos, ...basis, fov: 1.18 };
    }
    // Chase: heading/pitch follow with lag (shortest-arc for heading).
    let dh = state.heading - chaseHeading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    chaseHeading += dh * clamp(dt * 3.4, 0, 1);
    chasePitch = lerp(chasePitch, state.pitch, clamp(dt * 3.0, 0, 1));
    const back = aircraftBasis(chaseHeading, chasePitch * 0.72, state.roll * 0.42);
    const dist = state.onGround ? 24 : 17.5;
    const pos = [
      state.pos[0] - back.fwd[0] * dist + back.up[0] * 5.4,
      state.pos[1] - back.fwd[1] * dist + back.up[1] * 5.4,
      state.pos[2] - back.fwd[2] * dist + back.up[2] * 5.4,
    ];
    const minY = heightAt(pos[0], pos[2]) + 3.2;
    if (pos[1] < minY) pos[1] = minY;
    // Look slightly ahead of the aircraft so the next ring shares the frame.
    const look = [
      state.pos[0] + back.fwd[0] * 38,
      state.pos[1] + 2.2 + back.fwd[1] * 38,
      state.pos[2] + back.fwd[2] * 38,
    ];
    const fwd = norm([look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]]);
    const right = norm(cross(fwd, back.up));
    const up = cross(right, fwd);
    const fov = 1.12 + clamp((state.speed - 60) / 90, 0, 0.35) * 0.22; // speed stretches the lens
    return { pos, right, up, fwd, fov };
  }
  return { update, snap };
}
