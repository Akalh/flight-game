// terrain.js — the valley itself, as pure maths. One height function drives
// the rendered mesh, collision, the minimap and tree placement, so what you
// see is exactly what you can hit. Geography: a river winding down the west
// side, patchwork farmland on the eastern plain, a lake, the airfield
// plateau in the south, and snow-capped ridges closing the horizon.
import { AIRFIELD } from './config.js';
import { clamp, fbm, hash2, lerp, smoothstep } from './random.js';

/** Centre line of the river at latitude z. */
export const riverX = (z) => -1450 + 620 * Math.sin(z * 0.00042 + 0.6) + 240 * Math.sin(z * 0.00113);
export const LAKE = { x: 2350, z: -750, rx: 780, rz: 560, y: 34 };

const peak = (x, z, px, pz, amp, sigma) => {
  const dx = x - px, dz = z - pz;
  return amp * Math.exp(-(dx * dx + dz * dz) / (2 * sigma * sigma));
};

export function heightAt(x, z) {
  // Rolling farmland base.
  let h = 34 + 95 * fbm(x, z, 2100) + 26 * fbm(x, z, 520);
  // Ridges: east wall, west wall beyond the river, and the northern headwall.
  const rx = riverX(z);
  const ridgeNoise = 0.55 + 0.75 * fbm(x + 4000, z - 2500, 2600);
  const east = smoothstep(2950, 6000, x);
  const west = smoothstep(950, 3600, rx - x);
  const north = smoothstep(3900, 7000, -z);
  const south = smoothstep(4800, 8000, z);
  const wall = Math.max(east, west, north, south * 0.8);
  h += wall * wall * 1150 * ridgeNoise + wall * 130 * (fbm(x, z, 760) - 0.5); // craggy detail
  h += peak(x, z, -3700, -4400, 1280, 1950);   // the big snow peak, NW
  h += peak(x, z, 4400, -2800, 1020, 2050);    // eastern summit
  h += peak(x, z, 3900, 3400, 760, 1900);
  h += peak(x, z, -4600, 1800, 820, 2100);
  // The eastern farmland plain: gently rolling, well below the ridges.
  const plainX = smoothstep(-1150, -250, x) * (1 - smoothstep(1750, 2700, x));
  const plainZ = smoothstep(-3500, -2350, z) * (1 - smoothstep(4400, 5500, z));
  h = lerp(h, 56 + 44 * fbm(x, z, 1700) + 14 * fbm(x, z, 480), plainX * plainZ * 0.74);
  // Carve the river valley.
  const riverDist = Math.abs(x - rx);
  const valley = smoothstep(150, 1050, riverDist);
  h = lerp(20 + 7 * Math.sin(z * 0.001), h, 0.12 + 0.88 * valley);
  // Lake basin.
  const lx = (x - LAKE.x) / LAKE.rx, lz = (z - LAKE.z) / LAKE.rz;
  const lakeD = lx * lx + lz * lz;
  if (lakeD < 2.2) h = lerp(24, h, smoothstep(0.75, 2.0, lakeD));
  // Airfield plateau: flat apron around the runway strip.
  const ax = Math.abs(x - AIRFIELD.x);
  const az = Math.max(0, Math.abs(z - AIRFIELD.z) - AIRFIELD.length / 2);
  const airDist = Math.hypot(ax, az);
  h = lerp(AIRFIELD.elevation, h, smoothstep(260, 950, airDist));
  return h;
}

/** Surface normal via central differences (for smooth terrain shading). */
export function normalAt(x, z) {
  const e = 55;
  const dx = heightAt(x - e, z) - heightAt(x + e, z);
  const dz = heightAt(x, z - e) - heightAt(x, z + e);
  const inv = 1 / Math.hypot(dx, 2 * e, dz);
  return [dx * inv, 2 * e * inv, dz * inv];
}

const FIELDS = [
  [0.30, 0.60, 0.16], [0.45, 0.72, 0.20], [0.92, 0.70, 0.20], [0.22, 0.50, 0.16],
  [0.78, 0.60, 0.18], [0.34, 0.68, 0.28], [0.96, 0.80, 0.32], [0.50, 0.36, 0.22],
  [0.62, 0.52, 0.78], [0.88, 0.52, 0.30], // lavender + poppy accent fields
];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Vertex colour for a terrain point: fields, meadow, forest, rock, snow, sand. */
export function colorAt(x, z, h, ny) {
  const slope = 1 - ny; // 0 flat .. 1 cliff
  const grain = 0.80 + 0.40 * fbm(x, z, 340) + 0.10 * fbm(x, z, 90);
  let c;
  const rx = riverX(z);
  if (h < 175 && slope < 0.10 && x > rx + 330) {
    // Patchwork farmland: one flat colour per 430 m field, hedgerow seams.
    const cx = Math.floor(x / 320), cz = Math.floor(z / 320);
    c = FIELDS[Math.floor(hash2(cx, cz) * FIELDS.length) % FIELDS.length].slice();
    const seam = Math.min(x - cx * 320, z - cz * 320);
    if (seam < 14) c = mix3(c, [0.20, 0.34, 0.16], 0.65);
  } else {
    c = mix3([0.30, 0.55, 0.20], [0.58, 0.64, 0.28], clamp(fbm(x, z, 1500), 0, 1)); // meadow
    const forestTex = 0.72 + 0.55 * fbm(x, z, 130); // canopy mottling
    c = mix3(c, [0.13 * forestTex, 0.34 * forestTex, 0.18 * forestTex], smoothstep(170, 520, h) * 0.88); // forest belt
    c = mix3(c, [0.72, 0.42, 0.16], smoothstep(0.62, 0.8, fbm(x + 9000, z, 900)) * smoothstep(150, 420, h) * 0.45); // autumn copses
  }
  const strata = 0.93 + 0.13 * Math.sin(h * 0.045 + fbm(x, z, 700) * 4.0);           // rock strata bands
  c = mix3(c, [0.50 * strata, 0.44 * strata, 0.38 * strata], smoothstep(0.15, 0.40, slope)); // rock faces
  c = mix3(c, [0.58, 0.53, 0.48], smoothstep(680, 1020, h) * 0.45);                    // high scree
  c = mix3(c, [0.97, 0.98, 1.02], smoothstep(960, 1280, h) * (1 - smoothstep(0.32, 0.55, slope))); // snow
  const riverDist = Math.abs(x - rx);
  c = mix3(c, [0.76, 0.68, 0.48], (1 - smoothstep(60, 170, riverDist)) * 0.8);        // sandy banks
  const lx = (x - LAKE.x) / LAKE.rx, lz = (z - LAKE.z) / LAKE.rz;
  c = mix3(c, [0.72, 0.64, 0.46], (1 - smoothstep(0.9, 1.35, lx * lx + lz * lz)) * 0.7); // lakeshore
  return [c[0] * grain, c[1] * grain, c[2] * grain];
}

/** True when (x,z) is over the paved runway strip (with a small margin). */
export function onRunway(x, z, margin = 0) {
  return Math.abs(x - AIRFIELD.x) <= AIRFIELD.width / 2 + margin &&
    Math.abs(z - AIRFIELD.z) <= AIRFIELD.length / 2 + margin;
}
