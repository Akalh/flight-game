// scene.js — builds the whole visible valley once (terrain mesh with smooth
// shading, river + lake, runway with markings and PAPI lights, hangars,
// control tower, village, ~1600 pine trees, wind turbines, hot-air balloons,
// drifting cloud sprites) and draws it each frame with the target rings,
// beacon pillar, aircraft, particles and nav lights.
import { AIRCRAFT, AIRFIELD, WORLD } from './config.js';
import { MeshBuilder, compose, identity, multiply, rotX, translate } from './gl.js';
import { buildPlane, navLights, planeMatrix, propDiscMatrix, propMatrix } from './plane.js';
import { clamp, createRandom, lerp } from './random.js';
import { LAKE, colorAt, heightAt, normalAt, onRunway, riverX } from './terrain.js';

function buildTerrain(gl) {
  const b = new MeshBuilder();
  const n = WORLD.grid, size = WORLD.size, step = size / (n - 1), half = size / 2;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++)
    heights[j * n + i] = heightAt(-half + i * step, -half + j * step);
  const vert = (i, j) => {
    const x = -half + i * step, z = -half + j * step, h = heights[j * n + i];
    const nor = normalAt(x, z);
    return { p: [x, h, z], nor, col: colorAt(x, z, h, nor[1]) };
  };
  // Smooth-shaded triangles: push vertices with their own normals/colours.
  const push = (v) => { b.pos.push(...v.p); b.nor.push(...v.nor); b.col.push(...v.col); };
  let row = [];
  for (let j = 0; j < n; j++) {
    const nextRow = [];
    for (let i = 0; i < n; i++) nextRow.push(vert(i, j));
    if (j > 0) for (let i = 0; i < n - 1; i++) {
      push(row[i]); push(nextRow[i]); push(row[i + 1]);
      push(row[i + 1]); push(nextRow[i]); push(nextRow[i + 1]);
    }
    row = nextRow;
  }
  return b.build(gl);
}

function buildWater(gl) {
  const b = new MeshBuilder();
  const deep = [0.10, 0.34, 0.55], glint = [0.45, 0.68, 0.85];
  // River ribbon following the valley, with a sun-glint stripe on its west half.
  for (let z = -9200; z < 9200; z += 230) {
    const x0 = riverX(z), x1 = riverX(z + 230), w = 68;
    const sparkle = 0.5 + 0.5 * Math.sin(z * 0.011);
    const c = [lerp(deep[0], glint[0], sparkle * 0.35), lerp(deep[1], glint[1], sparkle * 0.35), lerp(deep[2], glint[2], sparkle * 0.35)];
    b.quad([x0 - w, 25, z], [x0, 25, z], [x1, 25, z + 230], [x1 - w, 25, z + 230], glint, [0, 1, 0]);
    b.quad([x0, 25, z], [x0 + w, 25, z], [x1 + w, 25, z + 230], [x1, 25, z + 230], c, [0, 1, 0]);
  }
  // Lake disc.
  const SEG = 36;
  for (let i = 0; i < SEG; i++) {
    const a0 = (i / SEG) * Math.PI * 2, a1 = ((i + 1) / SEG) * Math.PI * 2;
    const c = i % 3 === 0 ? glint : deep;
    b.tri([LAKE.x, LAKE.y, LAKE.z],
      [LAKE.x + Math.cos(a0) * LAKE.rx, LAKE.y, LAKE.z + Math.sin(a0) * LAKE.rz],
      [LAKE.x + Math.cos(a1) * LAKE.rx, LAKE.y, LAKE.z + Math.sin(a1) * LAKE.rz], c, [0, 1, 0]);
  }
  return b.build(gl);
}

/** Flat quad strip on the ground (runway paint, roads, aprons). */
function groundQuad(b, x, z, w, d, y, color) {
  b.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], color, [0, 1, 0]);
}

function buildAirfield(gl) {
  const b = new MeshBuilder();
  const y = AIRFIELD.elevation;
  const asphalt = [0.16, 0.17, 0.19], paint = [0.95, 0.95, 0.92], yellow = [0.92, 0.72, 0.18];
  groundQuad(b, AIRFIELD.x, AIRFIELD.z, AIRFIELD.width + 26, AIRFIELD.length + 60, y + 0.12, [0.30, 0.31, 0.30]); // shoulder
  groundQuad(b, AIRFIELD.x, AIRFIELD.z, AIRFIELD.width, AIRFIELD.length, y + 0.22, asphalt);
  // Threshold piano keys, centreline dashes, touchdown markers, edge lines.
  for (const end of [-1, 1]) {
    const tz = AIRFIELD.z + end * (AIRFIELD.length / 2 - 34);
    for (let i = -3; i <= 3; i++) if (i !== 0) groundQuad(b, AIRFIELD.x + i * 8.4, tz, 4.6, 52, y + 0.34, paint);
    for (const s of [-1, 1]) groundQuad(b, AIRFIELD.x + s * 15, AIRFIELD.z + end * (AIRFIELD.length / 2 - 190), 7, 64, y + 0.34, paint);
  }
  for (let z = -AIRFIELD.length / 2 + 90; z < AIRFIELD.length / 2 - 80; z += 92)
    groundQuad(b, AIRFIELD.x, AIRFIELD.z + z, 1.8, 46, y + 0.34, paint);
  for (const s of [-1, 1]) groundQuad(b, AIRFIELD.x + s * (AIRFIELD.width / 2 - 2.2), AIRFIELD.z, 1.1, AIRFIELD.length, y + 0.34, paint);
  // Taxiway + apron to the east, with a yellow lead-in line.
  groundQuad(b, 190, AIRFIELD.z + 330, 320, 30, y + 0.18, asphalt);
  groundQuad(b, 430, AIRFIELD.z + 330, 240, 300, y + 0.18, [0.24, 0.25, 0.27]);
  groundQuad(b, 300, AIRFIELD.z + 330, 560, 1.4, y + 0.36, yellow);
  // PAPI lights beside the south threshold (two red, two white = on glidepath).
  for (let i = 0; i < 4; i++)
    b.box(AIRFIELD.x - 52 - i * 13, y + 1.1, AIRFIELD.z + AIRFIELD.length / 2 - 240, 7, 2.2, 2.4, i < 2 ? [0.9, 0.15, 0.12] : [0.96, 0.94, 0.86]);
  // Winds cone on a pole.
  b.box(120, y + 6, AIRFIELD.z - 420, 0.5, 12, 0.5, [0.8, 0.8, 0.82]);
  b.cone(126, y + 10.6, AIRFIELD.z - 420, 1.7, 7, [0.95, 0.45, 0.12], 8);
  return b.build(gl);
}

function hangar(b, x, z, w, d, h, wall, roof) {
  const y = AIRFIELD.elevation;
  b.box(x, y + h * 0.32, z, w, h * 0.64, d, wall);
  const SEG = 9; // barrel roof: half-cylinder shell along z
  for (let i = 0; i < SEG; i++) {
    const a0 = (i / SEG) * Math.PI, a1 = ((i + 1) / SEG) * Math.PI;
    const p = (a, zz) => [x + Math.cos(a) * w * 0.52, y + h * 0.62 + Math.sin(a) * h * 0.5, zz];
    b.quad(p(a0, z - d / 2), p(a1, z - d / 2), p(a1, z + d / 2), p(a0, z + d / 2), roof);
  }
  b.box(x, y + h * 0.34, z - d / 2 - 0.4, w * 0.78, h * 0.62, 0.8, [0.32, 0.36, 0.42]); // door
  for (let i = -2; i <= 2; i++) b.box(x + i * w * 0.16, y + h * 0.34, z - d / 2 - 0.9, 0.7, h * 0.62, 0.3, [0.2, 0.22, 0.26]);
}
function house(b, x, z, w, d, h, wall, roof, groundY) {
  const y = groundY ?? heightAt(x, z);
  b.box(x, y + h / 2, z, w, h, d, wall);
  const rw = w * 0.62, rh = h * 0.55;
  b.quad([x - rw, y + h, z - d * 0.56], [x, y + h + rh, z - d * 0.56], [x, y + h + rh, z + d * 0.56], [x - rw, y + h, z + d * 0.56], roof);
  b.quad([x, y + h + rh, z - d * 0.56], [x + rw, y + h, z - d * 0.56], [x + rw, y + h, z + d * 0.56], [x, y + h + rh, z + d * 0.56], roof);
  b.box(x + w * 0.28, y + h + rh * 0.8, z, 2.2, h * 0.5, 2.2, [0.55, 0.4, 0.36]); // chimney
  for (const s of [-1, 1]) b.box(x + s * w * 0.26, y + h * 0.55, z - d / 2 - 0.25, w * 0.2, h * 0.34, 0.4, [0.98, 0.82, 0.45]); // lit windows
}

function buildBuildings(gl, rnd) {
  const b = new MeshBuilder();
  const y = AIRFIELD.elevation;
  hangar(b, 470, AIRFIELD.z + 470, 120, 95, 34, [0.72, 0.70, 0.66], [0.45, 0.30, 0.24]);
  hangar(b, 470, AIRFIELD.z + 190, 96, 80, 28, [0.66, 0.68, 0.70], [0.30, 0.38, 0.46]);
  hangar(b, -330, AIRFIELD.z + 560, 84, 70, 24, [0.70, 0.66, 0.60], [0.52, 0.34, 0.26]);
  // Control tower: tapered shaft, glass cab, roof, beacon.
  b.box(300, y + 26, AIRFIELD.z - 60, 20, 52, 20, [0.86, 0.84, 0.80]);
  b.box(300, y + 56, AIRFIELD.z - 60, 30, 11, 30, [0.18, 0.34, 0.48]);
  b.box(300, y + 64, AIRFIELD.z - 60, 34, 4, 34, [0.35, 0.30, 0.28]);
  b.box(300, y + 70, AIRFIELD.z - 60, 2, 9, 2, [0.4, 0.4, 0.42]);
  // Fuel drums, crates and parked gliders on the apron.
  for (let i = 0; i < 8; i++) b.box(360 + rnd() * 130, y + 2.2, AIRFIELD.z + 250 + rnd() * 150, 4.4, 4.4, 4.4, [0.75, 0.35, 0.16]);
  for (const gx of [395, 470]) {
    b.box(gx, y + 3.4, AIRFIELD.z + 330, 3.2, 2.6, 17, [0.94, 0.94, 0.92]);
    b.box(gx, y + 4.4, AIRFIELD.z + 328, 34, 0.5, 3.4, [0.94, 0.94, 0.92]);
    b.box(gx, y + 5.6, AIRFIELD.z + 338, 0.5, 4.4, 3.2, [0.72, 0.16, 0.18]);
  }
  // Village east of the field + scattered farmhouses on the plain.
  const walls = [[0.92, 0.86, 0.74], [0.88, 0.78, 0.66], [0.80, 0.72, 0.62], [0.94, 0.90, 0.84]];
  const roofs = [[0.55, 0.26, 0.20], [0.42, 0.30, 0.24], [0.30, 0.34, 0.42], [0.62, 0.34, 0.22]];
  for (let i = 0; i < 42; i++) {
    const x = 720 + rnd() * 620, z = 2050 + rnd() * 1250;
    house(b, x, z, 26 + rnd() * 22, 30 + rnd() * 24, 13 + rnd() * 8,
      walls[i % walls.length], roofs[i % roofs.length]);
  }
  // Church with a spire, village landmark.
  house(b, 1010, 2620, 34, 70, 24, [0.90, 0.87, 0.80], [0.32, 0.36, 0.44]);
  const cy = heightAt(1010, 2620);
  b.box(1010, cy + 38, 2592, 16, 52, 16, [0.88, 0.85, 0.78]);
  b.cone(1010, cy + 64, 2592, 13, 34, [0.30, 0.34, 0.44], 4);
  for (let i = 0; i < 26; i++) {
    const x = -500 + rnd() * 2900, z = -3400 + rnd() * 6200;
    if (onRunway(x, z, 320) || Math.abs(x - riverX(z)) < 260 || heightAt(x, z) > 240) continue;
    house(b, x, z, 24 + rnd() * 18, 28 + rnd() * 18, 12 + rnd() * 6,
      walls[i % walls.length], roofs[(i + 1) % roofs.length]);
  }
  // Wind turbine towers on the eastern ridge (blades drawn spinning).
  const turbines = [];
  for (let i = 0; i < 5; i++) {
    const x = 3050 + rnd() * 500, z = -2100 + i * 780 + rnd() * 260;
    const gy = heightAt(x, z);
    b.tubeZ(x, gy, z, z + 0.1, 0.1, 0.1, [0.9, 0.9, 0.9], 4); // placeholder keeps builder warm
    // tapered mast as stacked boxes (cheap, reads fine at distance)
    for (let s = 0; s < 6; s++) b.box(x, gy + 12 + s * 21, z, 7 - s * 0.75, 22, 7 - s * 0.75, [0.92, 0.93, 0.94]);
    b.box(x - 6, gy + 138, z, 16, 7, 7, [0.88, 0.89, 0.90]); // nacelle
    turbines.push([x - 15, gy + 138, z]);
  }
  return { mesh: b.build(gl), turbines };
}

function buildTrees(gl, rnd) {
  const b = new MeshBuilder();
  const greens = [[0.13, 0.32, 0.16], [0.17, 0.40, 0.19], [0.22, 0.46, 0.22], [0.30, 0.48, 0.20]];
  let placed = 0, guard = 0;
  while (placed < 2600 && guard++ < 42000) {
    const x = (rnd() * 2 - 1) * 8200, z = (rnd() * 2 - 1) * 8200;
    const h = heightAt(x, z);
    if (h < 46 || h > 720) continue;
    if (onRunway(x, z, 300)) continue;
    if (Math.abs(x - riverX(z)) < 150) continue;
    const lx = (x - LAKE.x) / LAKE.rx, lz = (z - LAKE.z) / LAKE.rz;
    if (lx * lx + lz * lz < 1.5) continue;
    const slope = 1 - normalAt(x, z)[1];
    if (slope > 0.30) continue;
    // Sparse on farmland, dense in the forest belt and along the river.
    const density = h > 170 ? 0.92 : (Math.abs(x - riverX(z)) < 700 ? 0.55 : 0.16);
    if (rnd() > density) continue;
    const s = 0.75 + rnd() * 0.85;
    const autumn = rnd() < 0.06;
    const c = autumn ? [0.78, 0.42, 0.14] : greens[Math.floor(rnd() * greens.length)];
    b.box(x, h + 3 * s, z, 1.5 * s, 7 * s, 1.5 * s, [0.36, 0.26, 0.18]);
    b.cone(x, h + 5 * s, z, 8 * s, 15 * s, c, 7);
    b.cone(x, h + 13 * s, z, 5.6 * s, 12 * s, [c[0] * 1.12, c[1] * 1.12, c[2] * 1.12], 7);
    placed++;
  }
  return b.build(gl);
}

function buildRoads(gl) {
  const b = new MeshBuilder();
  // A country road: village -> airfield -> west across the river on a bridge.
  const path = [[1050, 2700], [620, 2920], [180, 3050], [-420, 2980], [-1050, 2820], [-1750, 2620], [-2450, 2300]];
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, z0] = path[i], [x1, z1] = path[i + 1];
    const steps = 14;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1) / steps;
      const ax = lerp(x0, x1, t0), az = lerp(z0, z1, t0);
      const bx = lerp(x0, x1, t1), bz = lerp(z0, z1, t1);
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
      const px = -dz / l * 11, pz = dx / l * 11;
      const ay = Math.max(heightAt(ax, az), 30) + 1.2, by = Math.max(heightAt(bx, bz), 30) + 1.2;
      b.quad([ax - px, ay, az - pz], [ax + px, ay, az + pz], [bx + px, by, bz + pz], [bx - px, by, bz - pz], [0.28, 0.28, 0.30]);
    }
  }
  return b.build(gl);
}

export function createScene(gl) {
  const rnd = createRandom(20261221);
  const terrain = buildTerrain(gl);
  const water = buildWater(gl);
  const airfield = buildAirfield(gl);
  const { mesh: buildings, turbines } = buildBuildings(gl, rnd);
  const trees = buildTrees(gl, rnd);
  const roads = buildRoads(gl);
  const planes = AIRCRAFT.map((variant) => buildPlane(gl, variant));
  // Ring geometries in three states.
  const ringMesh = (color) => { const b = new MeshBuilder(); b.torus(0, 0, 0, 1, 0.045, color, 44, 10); return b.build(gl); };
  const ringGold = ringMesh([1.0, 0.72, 0.16]);
  const ringCyan = ringMesh([0.25, 0.80, 0.95]);
  const ringDone = ringMesh([0.35, 0.85, 0.45]);
  // Beacon pillar + inner disc + blob shadow + turbine blades + balloon.
  const pillarB = new MeshBuilder();
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * Math.PI * 2, a1 = ((i + 1) / 14) * Math.PI * 2;
    pillarB.quad([Math.cos(a0), 0, Math.sin(a0)], [Math.cos(a1), 0, Math.sin(a1)],
      [Math.cos(a1), 1, Math.sin(a1)], [Math.cos(a0), 1, Math.sin(a0)], [1, 0.8, 0.3], [Math.cos(a0), 0, Math.sin(a0)]);
  }
  const pillar = pillarB.build(gl);
  const discB = new MeshBuilder();
  for (let i = 0; i < 28; i++) {
    const a0 = (i / 28) * Math.PI * 2, a1 = ((i + 1) / 28) * Math.PI * 2;
    discB.tri([0, 0, 0], [Math.cos(a0), Math.sin(a0), 0], [Math.cos(a1), Math.sin(a1), 0], [1, 0.85, 0.4], [0, 0, 1]);
  }
  const disc = discB.build(gl);
  const shadowB = new MeshBuilder();
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2;
    shadowB.tri([0, 0, 0], [Math.cos(a0), Math.sin(a0), 0], [Math.cos(a1), Math.sin(a1), 0], [0.02, 0.04, 0.03], [0, 0, 1]);
  }
  const shadowDisc = shadowB.build(gl);
  const bladeB = new MeshBuilder();
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const tip = [0, ca * 46, sa * 46], side = [0, -sa * 3.2, ca * 3.2];
    bladeB.tri([0, side[1], side[2]], [0, -side[1], -side[2]], tip, [0.93, 0.94, 0.95], [-1, 0, 0]);
    bladeB.tri([0, -side[1], -side[2]], [0, side[1], side[2]], tip, [0.80, 0.82, 0.85], [1, 0, 0]);
  }
  const blades = bladeB.build(gl);
  const balloonB = new MeshBuilder();
  const stripes = [[0.85, 0.22, 0.20], [0.96, 0.80, 0.30], [0.20, 0.45, 0.80], [0.96, 0.92, 0.86]];
  for (let i = 0; i < 12; i++) {
    const th0 = (i / 12) * Math.PI * 2, th1 = ((i + 1) / 12) * Math.PI * 2;
    for (let j = 0; j < 6; j++) {
      const ph0 = (j / 6) * Math.PI, ph1 = ((j + 1) / 6) * Math.PI;
      const pt = (th, ph) => [26 * Math.sin(ph) * Math.cos(th), 30 * Math.cos(ph), 26 * Math.sin(ph) * Math.sin(th)];
      balloonB.quad(pt(th0, ph0), pt(th1, ph0), pt(th1, ph1), pt(th0, ph1), stripes[i % stripes.length]);
    }
  }
  balloonB.box(0, -40, 0, 9, 8, 9, [0.45, 0.32, 0.20]);
  const balloon = balloonB.build(gl);
  const balloons = [
    { base: [-2300, 640, -600], phase: 0 },
    { base: [1500, 780, 1500], phase: 2.4 },
  ];
  // Clouds: clustered puffs, sorted back-to-front per frame.
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    const cx = (rnd() * 2 - 1) * 8200, cz = (rnd() * 2 - 1) * 8200, cy = 1080 + rnd() * 620;
    const puffs = 3 + Math.floor(rnd() * 4);
    for (let k = 0; k < puffs; k++)
      clouds.push({ p: [cx + (rnd() - 0.5) * 900, cy + (rnd() - 0.5) * 130, cz + (rnd() - 0.5) * 420], size: 320 + rnd() * 480, alpha: 0.26 + rnd() * 0.24 });
  }
  const cloudBuf = gl.createBuffer();

  function drawClouds(renderer, time) {
    const cam = renderer.cam.pos;
    const sorted = clouds.map((c) => ({ c, d: (c.p[0] - cam[0]) ** 2 + (c.p[2] - cam[2]) ** 2 }))
      .sort((a, b) => b.d - a.d);
    const data = new Float32Array(sorted.length * 6 * 7);
    let o = 0;
    for (const { c } of sorted) {
      const x = c.p[0] + Math.sin(time * 0.008 + c.p[2] * 0.001) * 160; // slow drift
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        data[o++] = x; data[o++] = c.p[1]; data[o++] = c.p[2];
        data[o++] = cx; data[o++] = cy; data[o++] = c.size; data[o++] = c.alpha;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    renderer.drawSprites(cloudBuf, sorted.length * 6);
  }

  function draw(renderer, state, time, cockpit) {
    renderer.drawMesh(terrain);
    renderer.drawMesh(water, identity(), { alpha: 0.94, emissive: 0.22 });
    renderer.drawMesh(roads);
    renderer.drawMesh(airfield);
    renderer.drawMesh(buildings);
    renderer.drawMesh(trees);
    for (let i = 0; i < turbines.length; i++) {
      const t = turbines[i];
      renderer.drawMesh(blades, multiply(translate(t[0], t[1], t[2]), rotX(time * 0.9 + i * 1.7)));
    }
    for (const bl of balloons) {
      const x = bl.base[0] + Math.sin(time * 0.02 + bl.phase) * 420;
      const y = bl.base[1] + Math.sin(time * 0.11 + bl.phase) * 26;
      const z = bl.base[2] + Math.cos(time * 0.016 + bl.phase) * 300;
      renderer.drawMesh(balloon, compose([x, y, z], time * 0.03 + bl.phase, 0, Math.sin(time * 0.2 + bl.phase) * 0.03));
    }
    // Target rings of the selected route: gold = next, cyan = upcoming,
    // green = threaded.
    state.rings.forEach((ring, i) => {
      const n = state.normals[i];
      const yaw = Math.atan2(n[0], n[2]);
      const pitch = -Math.asin(clamp(n[1], -1, 1));
      const isNext = i === state.ringsPassed;
      const pulse = isNext ? 1 + Math.sin(time * 3.2) * 0.035 : 1;
      const m = compose([ring.x, ring.y, ring.z], yaw, pitch, 0, ring.r * pulse);
      if (isNext) {
        renderer.drawMesh(disc, m, { alpha: 0.13 + Math.sin(time * 3.2) * 0.05, emissive: 0.9, depthWrite: false });
        const ground = heightAt(ring.x, ring.z);
        const pillarM = multiply(translate(ring.x, ground, ring.z),
          (() => { const s = ring.r * 0.82; return [s,0,0,0, 0,ring.y - ground,0,0, 0,0,s,0, 0,0,0,1]; })());
        renderer.drawMesh(pillar, pillarM, { alpha: 0.055, emissive: 0.7, depthWrite: false });
      }
      const mesh = i < state.ringsPassed ? ringDone : isNext ? ringGold : ringCyan;
      if (isNext) { // halo shell so the target ring blooms against the sky
        const halo = compose([ring.x, ring.y, ring.z], yaw, pitch, 0, ring.r * pulse * 1.14);
        renderer.drawMesh(ringGold, halo, { alpha: 0.16 + Math.sin(time * 3.2) * 0.05, emissive: 1.2, depthWrite: false });
      }
      renderer.drawMesh(mesh, m, { alpha: i < state.ringsPassed ? 0.55 : 0.98, emissive: isNext ? 1.05 : 0.55 });
    });
    // Blob shadow: the height cue every pilot reads.
    const groundY = onRunway(state.pos[0], state.pos[2], 6) ? AIRFIELD.elevation : heightAt(state.pos[0], state.pos[2]);
    const agl = Math.max(0, state.pos[1] - groundY);
    if (agl < 420) {
      const s = 9 + agl * 0.05;
      const shadowM = multiply(translate(state.pos[0], groundY + 0.55, state.pos[2]),
        [s,0,0,0, 0,0,s,0, 0,-s,0,0, 0,0,0,1]); // rotate disc flat
      renderer.drawMesh(shadowDisc, shadowM, { alpha: clamp(0.42 - agl * 0.0009, 0.05, 0.42), depthWrite: false });
    }
    // The aeroplane. In cockpit view the cowling, spinner and prop disc stay
    // in frame ahead of the pilot, so the view reads as flown, not floating.
    const plane = planes[state.selection.aircraft];
    renderer.drawMesh(plane.body, planeMatrix(state));
    if (!cockpit) renderer.drawMesh(plane.canopy, planeMatrix(state), { alpha: 0.88, emissive: 0.25 });
    if (!cockpit && state.gear) renderer.drawMesh(plane.gear, planeMatrix(state));
    const rpm = clamp(state.throttle * 1.4 + state.speed / 130, 0, 1);
    if (!cockpit && rpm > 0.25) renderer.drawMesh(plane.propDisc, propDiscMatrix(state), { alpha: 0.09 + rpm * 0.08, depthWrite: false });
    if (rpm <= 0.9) renderer.drawMesh(plane.prop, propMatrix(state));
    // Particles + nav lights + runway edge lights as glowing points.
    const pts = [];
    for (const pt of state.particles) pts.push(pt.p[0], pt.p[1], pt.p[2], pt.color[0], pt.color[1], pt.color[2], pt.size * (1 + pt.life));
    if (!cockpit) for (const l of navLights(state, time)) pts.push(...l);
    // Wingtip vapour: streams off both tips in hard turns / at speed.
    if (!cockpit && state.speed > 52 && !state.onGround) {
      const trail = clamp((Math.abs(state.roll) - 0.28) * 2.2, 0, 1) * 0.8 + clamp((state.speed - 78) / 60, 0, 0.5);
      if (trail > 0.04) {
        const m = planeMatrix(state);
        for (const sx of [-5.6, 5.6]) for (let k = 0; k < 14; k++) {
          const back = k * 2.6, spread = k * 0.16;
          const lx = sx + Math.sin(time * 7 + k * 1.7 + sx) * spread * 0.4;
          const ly = 0.42 + k * 0.05, lz = -0.5 + back;
          pts.push(m[0]*lx + m[4]*ly + m[8]*lz + m[12], m[1]*lx + m[5]*ly + m[9]*lz + m[13],
                   m[2]*lx + m[6]*ly + m[10]*lz + m[14], 0.96, 0.97, 1.0, (2.6 + k * 0.55) * trail);
        }
      }
    }
    for (let z = -AIRFIELD.length / 2; z <= AIRFIELD.length / 2; z += 100)
      for (const s of [-1, 1]) pts.push(AIRFIELD.x + s * (AIRFIELD.width / 2 + 7), AIRFIELD.elevation + 1.2, AIRFIELD.z + z, 1, 0.85, 0.45, 2.0);
    pts.push(300, AIRFIELD.elevation + 76, AIRFIELD.z - 60, (time % 1.6) < 0.8 ? 0.2 : 1, 1, 0.35, 3.4); // tower beacon
    renderer.drawPoints(new Float32Array(pts));
    drawClouds(renderer, time);
  }
  return { draw };
}
