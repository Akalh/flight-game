// plane.js — the aeroplane: a cream-and-crimson low-wing tourer built from
// tapered tubes, panel wings with dihedral, a bubble canopy, spinning
// propeller, retractable gear and nav lights. Local axes: nose -z, right
// wing +x, up +y; planeMatrix() orients it from the flight state.
import { MeshBuilder, compose, multiply, rotZ, translate } from './gl.js';

const CREAM = [0.94, 0.90, 0.82];
const CRIMSON = [0.72, 0.13, 0.16];
const NAVY = [0.10, 0.16, 0.30];
const GLASS = [0.16, 0.34, 0.52];
const DARK = [0.13, 0.13, 0.15];
const METAL = [0.55, 0.57, 0.60];

/** A tapered wing panel from x0..x1 with dihedral rise and thickness. */
function panel(b, x0, x1, y, rise, zLead0, zLead1, zTrail0, zTrail1, thick, top, bottom) {
  const A = [x0, y, zLead0], B = [x1, y + rise, zLead1], C = [x1, y + rise, zTrail1], D = [x0, y, zTrail0];
  const A2 = [x0, y - thick, zLead0], B2 = [x1, y + rise - thick, zLead1];
  const C2 = [x1, y + rise - thick, zTrail1], D2 = [x0, y - thick, zTrail0];
  b.quad(A, B, C, D, top);            // upper surface
  b.quad(D2, C2, B2, A2, bottom);     // lower surface
  b.quad(A2, B2, B, A, CRIMSON);      // leading edge
  b.quad(C2, D2, D, C, bottom);       // trailing edge
  b.quad(B2, C2, C, B, CRIMSON);      // tip
}

export function buildPlane(gl) {
  const b = new MeshBuilder();
  // Fuselage: tapered tube sections, tail (z=3.9) to spinner backplate (z=-3.7).
  b.tubeZ(0, 0.55, 3.9, 2.2, 0.16, 0.52, CREAM, 12, 1.05);
  b.tubeZ(0, 0.42, 2.2, 0.4, 0.52, 0.78, CREAM, 12, 1.08);
  b.tubeZ(0, 0.34, 0.4, -1.6, 0.78, 0.82, CREAM, 12, 1.05);
  b.tubeZ(0, 0.30, -1.6, -3.1, 0.82, 0.66, CREAM, 12, 0.98);   // engine cowling
  b.tubeZ(0, 0.30, -3.1, -3.62, 0.66, 0.40, CRIMSON, 12, 0.95);
  // Crimson cheatline along each flank.
  for (const s of [-1, 1]) {
    b.quad([s * 0.80, 0.42, -2.9], [s * 0.84, 0.40, -0.4], [s * 0.66, 0.52, 2.0], [s * 0.30, 0.66, 3.6], CRIMSON);
    b.quad([s * 0.80, 0.24, -2.9], [s * 0.84, 0.22, -0.4], [s * 0.66, 0.36, 2.0], [s * 0.30, 0.52, 3.6], NAVY);
  }
  // Windshield frame (the glass bubble is its own mesh, hidden in cockpit).
  b.box(0, 1.02, -1.62, 0.92, 0.62, 0.10, NAVY);
  // Main wing (low-wing, gentle dihedral, crimson tips) + aileron shading.
  panel(b, 0.35, 5.6, -0.18, 0.55, -1.55, -1.05, 0.55, 0.05, 0.17, CREAM, [0.82, 0.78, 0.70]);
  panel(b, -0.35, -5.6, -0.18, 0.55, -1.55, -1.05, 0.55, 0.05, 0.17, CREAM, [0.82, 0.78, 0.70]);
  for (const s of [-1, 1]) {
    panel(b, s * 4.55, s * 5.6, 0.22, 0.15, -1.16, -1.05, 0.14, 0.05, 0.13, CRIMSON, CRIMSON);
    b.box(s * 2.6, 0.02, 0.42, 3.4, 0.05, 0.30, [0.78, 0.74, 0.66]); // flap/aileron line
    b.box(s * 3.1, 0.16, -0.62, 3.6, 0.06, 0.42, CRIMSON); // wing stripe, reads from chase view
  }
  // Tailplane + fin with crimson rudder.
  panel(b, 0.1, 2.05, 0.62, 0.16, 3.05, 3.25, 3.95, 3.90, 0.11, CREAM, CREAM);
  panel(b, -0.1, -2.05, 0.62, 0.16, 3.05, 3.25, 3.95, 3.90, 0.11, CREAM, CREAM);
  for (const s of [-1, 1]) {
    const x = s * 0.07;
    b.quad([x, 0.62, 2.55], [x, 1.95, 3.30], [x, 1.98, 3.85], [x, 0.62, 3.95], s > 0 ? CREAM : [0.86, 0.82, 0.74]);
    b.quad([x * 1.15, 0.95, 3.55], [x * 1.15, 1.96, 3.72], [x * 1.15, 1.98, 3.88], [x * 1.15, 0.95, 3.95], CRIMSON);
  }
  b.box(0, 2.0, 3.58, 0.16, 0.10, 0.62, CRIMSON);
  // Exhaust stubs, pitot, aerial mast + wire to the fin.
  b.box(0.55, -0.28, -2.7, 0.16, 0.16, 0.7, DARK);
  b.box(-0.55, -0.28, -2.7, 0.16, 0.16, 0.7, DARK);
  b.box(3.4, -0.05, -1.35, 0.05, 0.05, 0.85, METAL);
  b.box(0, 1.55, 0.75, 0.05, 0.55, 0.08, DARK);
  const body = b.build(gl);
  const canopyB = new MeshBuilder();
  canopyB.sphere(0, 0.92, -0.55, 0.58, 0.52, 1.25, GLASS, 14, 8);
  const canopy = canopyB.build(gl);

  // Propeller: spinner + two blades, spun about z at draw time.
  const p = new MeshBuilder();
  p.tubeZ(0, 0, 0.12, -0.55, 0.30, 0.02, CRIMSON, 10);
  for (const s of [-1, 1]) {
    p.quad([s * 0.18, -0.13, 0], [s * 1.55, -0.20, 0.06], [s * 1.62, 0.10, 0.06], [s * 0.18, 0.15, 0], DARK);
    p.quad([s * 1.34, -0.18, 0.055], [s * 1.55, -0.20, 0.065], [s * 1.62, 0.10, 0.065], [s * 1.40, 0.09, 0.055], [0.95, 0.78, 0.25]);
    p.quad([s * 0.18, 0.15, 0], [s * 1.62, 0.10, 0.06], [s * 1.55, -0.20, -0.06], [s * 0.18, -0.13, 0], [0.20, 0.20, 0.22]);
  }
  const prop = p.build(gl);
  // Translucent prop disc, shown at speed so screenshots read "engine running".
  const d = new MeshBuilder();
  const SEG = 28;
  for (let i = 0; i < SEG; i++) {
    const a0 = (i / SEG) * Math.PI * 2, a1 = ((i + 1) / SEG) * Math.PI * 2;
    d.quad([Math.cos(a0) * 0.35, Math.sin(a0) * 0.35, 0], [Math.cos(a1) * 0.35, Math.sin(a1) * 0.35, 0],
           [Math.cos(a1) * 1.66, Math.sin(a1) * 1.66, 0], [Math.cos(a0) * 1.66, Math.sin(a0) * 1.66, 0],
           [0.75, 0.78, 0.82], [0, 0, -1]);
  }
  const propDisc = d.build(gl);

  // Landing gear: nose + two mains with spats.
  const g = new MeshBuilder();
  const wheel = (x, y, z, r) => {
    g.sphere(x, y, z, r * 0.45, r, r, DARK, 8, 6);
    g.sphere(x, y, z, r * 0.5, r * 0.45, r * 0.45, METAL, 8, 5);
  };
  g.box(0, -0.75, -2.55, 0.10, 0.85, 0.10, METAL);
  wheel(0, -1.28, -2.55, 0.34);
  for (const s of [-1, 1]) {
    g.box(s * 1.55, -0.72, -0.55, 0.12, 0.95, 0.12, METAL);
    g.box(s * 1.55, -1.02, -0.55, 0.30, 0.62, 1.05, CRIMSON); // wheel spat
    wheel(s * 1.55, -1.30, -0.55, 0.42);
  }
  const gear = g.build(gl);
  return { body, canopy, prop, propDisc, gear };
}

/** Model matrix placing the aircraft at the flight state (nose -z convention). */
export function planeMatrix(state) {
  return compose(state.pos, -state.heading, state.pitch, -state.roll);
}
export function propMatrix(state) {
  return multiply(planeMatrix(state), multiply(translate(0, 0.30, -3.72), rotZ(state.propAngle)));
}
export function propDiscMatrix(state) {
  return multiply(planeMatrix(state), translate(0, 0.30, -3.78));
}
/** World positions of the wingtip nav lights (red left, green right, white tail). */
export function navLights(state, time) {
  const m = planeMatrix(state);
  const xf = (x, y, z) => [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
  const strobe = (time % 1.4) < 0.09 ? 1 : 0.25;
  return [
    [...xf(-5.62, 0.42, -0.5), 1, 0.12, 0.12, 1.7],
    [...xf(5.62, 0.42, -0.5), 0.15, 1, 0.35, 1.7],
    [...xf(0, 0.68, 3.98), strobe, strobe, strobe, 1.9],
  ];
}
