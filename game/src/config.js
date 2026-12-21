// config.js — every tuning constant for AURORA VALLEY in one place: world
// size, the airfield, three ring routes (24 rings), three skies with real
// wind, three aircraft with distinct flight models, and scoring.
export const WORLD = {
  size: 19000,          // terrain is a square this many metres across, centred on origin
  grid: 240,            // terrain vertices per side (~63 m cells)
  ceiling: 2600,        // soft service ceiling, metres
  fogDensity: 0.000056, // exponential distance fog
};
export const AIRFIELD = {
  x: 0, z: 2600,        // runway centre; heading 0 (north, -z)
  length: 1500, width: 64, elevation: 42,
};
export const FLIGHT = {
  stallSpeed: 27,       // m/s (Tourer baseline; each aircraft overrides)
  maxSpeed: 118,        // m/s at full throttle, level
  cruiseThrottle: 0.62,
  fuelSeconds: 900,     // at full throttle; sips far less at cruise
  gravity: 9.81,
};

// Three routes, eight rings each — 24 rings in total. y = centre height.
// Valley Tour threads the farmland and the shoulder of the big peak;
// Gorge Run stays low over the river; Peak Circuit climbs to the snowline.
export const ROUTES = [
  {
    id: 'valley', name: 'Valley Tour', blurb: 'Farmland, river bend and the snow-peak shoulder',
    rings: [
      { x: -350, y: 300, z: 650, r: 62 },
      { x: -1150, y: 380, z: -350, r: 60 },
      { x: -2050, y: 520, z: -1450, r: 58 },
      { x: -1750, y: 760, z: -2750, r: 58 },
      { x: -450, y: 920, z: -3600, r: 60 },
      { x: 1050, y: 820, z: -3300, r: 60 },
      { x: 1650, y: 600, z: -1650, r: 58 },
      { x: 1000, y: 380, z: -100, r: 62 },
    ],
  },
  {
    id: 'gorge', name: 'Gorge Run', blurb: 'Low and fast down the river gorge',
    rings: [
      { x: -640, y: 215, z: 1900, r: 54 },
      { x: -680, y: 205, z: 1100, r: 52 },
      { x: -960, y: 210, z: 300, r: 52 },
      { x: -1340, y: 225, z: -500, r: 50 },
      { x: -1655, y: 245, z: -1300, r: 50 },
      { x: -1790, y: 275, z: -2100, r: 52 },
      { x: -1780, y: 320, z: -2900, r: 54 },
      { x: -1500, y: 430, z: -3700, r: 58 },
    ],
  },
  {
    id: 'peak', name: 'Peak Circuit', blurb: 'High around both snow summits',
    rings: [
      { x: -1500, y: 1050, z: -2100, r: 68 },
      { x: -2600, y: 1330, z: -3200, r: 68 },
      { x: -3700, y: 1760, z: -4400, r: 80 },
      { x: -2400, y: 1420, z: -5200, r: 68 },
      { x: -600, y: 1340, z: -5400, r: 68 },
      { x: 1400, y: 1300, z: -4800, r: 68 },
      { x: 3200, y: 1330, z: -3800, r: 68 },
      { x: 4400, y: 1660, z: -2800, r: 80 },
    ],
  },
];
export const RINGS = ROUTES[0].rings; // Valley Tour, the default course
export const TOTAL_RINGS = ROUTES.reduce((n, r) => n + r.rings.length, 0);

// Three skies. Each carries its own sun, fog, palette and wind vector
// (m/s, blowing toward +x/+z); Dusk Crosswind gusts hard enough to push
// the aeroplane off the centreline if you do not crab into it.
export const SKIES = [
  {
    id: 'golden', name: 'Golden Hour', blurb: 'Low sun, light breeze',
    sunDir: [-0.58, 0.34, -0.74], sunCol: [1.25, 0.92, 0.62],
    fogColor: [0.70, 0.79, 0.91], fogDensity: 0.000044,
    zen: [0.10, 0.30, 0.66], mid: [0.36, 0.60, 0.90], low: [0.78, 0.82, 0.92], hor: [1.02, 0.74, 0.46],
    wind: { x: 1.6, z: 0.6, gust: 0.8 },
  },
  {
    id: 'midday', name: 'Midday Clear', blurb: 'High sun, calm air',
    sunDir: [0.38, 0.86, 0.34], sunCol: [1.18, 1.12, 1.02],
    fogColor: [0.74, 0.84, 0.95], fogDensity: 0.000034,
    zen: [0.08, 0.32, 0.78], mid: [0.30, 0.58, 0.95], low: [0.72, 0.84, 0.97], hor: [0.88, 0.90, 0.94],
    wind: { x: 0.7, z: -0.4, gust: 0.4 },
  },
  {
    id: 'dusk', name: 'Dusk Crosswind', blurb: 'Last light, gusting crosswind',
    sunDir: [-0.82, 0.13, -0.42], sunCol: [1.30, 0.66, 0.40],
    fogColor: [0.62, 0.58, 0.74], fogDensity: 0.000058,
    zen: [0.13, 0.16, 0.42], mid: [0.38, 0.32, 0.62], low: [0.82, 0.55, 0.55], hor: [1.05, 0.52, 0.30],
    wind: { x: 9.5, z: 2.5, gust: 4.5 },
  },
];

// Three aircraft: same valley, three flight models and liveries.
export const AIRCRAFT = [
  {
    id: 'tourer', name: 'Tourer', blurb: 'Balanced low-wing tourer',
    maxSpeed: 118, stallSpeed: 27, rotateSpeed: 36, pitchRate: 1.05, rollRate: 2.4,
    fuelSeconds: 900, lift: 1.0, drag: 1.0,
    livery: { body: [0.94, 0.90, 0.82], accent: [0.72, 0.13, 0.16], stripe: [0.10, 0.16, 0.30] },
    wingY: -0.18, span: 5.6, tire: 0.42, spats: true,
  },
  {
    id: 'bush', name: 'Bush Plane', blurb: 'Slow, huge lift, tundra tyres',
    maxSpeed: 92, stallSpeed: 19, rotateSpeed: 27, pitchRate: 0.9, rollRate: 1.9,
    fuelSeconds: 1050, lift: 1.45, drag: 1.25,
    livery: { body: [0.42, 0.48, 0.30], accent: [0.92, 0.48, 0.10], stripe: [0.16, 0.20, 0.14] },
    wingY: 0.92, span: 6.1, tire: 0.62, spats: false,
  },
  {
    id: 'sport', name: 'Sport', blurb: 'Fast and twitchy, stalls hot',
    maxSpeed: 142, stallSpeed: 34, rotateSpeed: 44, pitchRate: 1.35, rollRate: 3.2,
    fuelSeconds: 720, lift: 0.85, drag: 0.82,
    livery: { body: [0.12, 0.20, 0.42], accent: [0.98, 0.78, 0.12], stripe: [0.92, 0.94, 0.96] },
    wingY: -0.10, span: 4.7, tire: 0.36, spats: true,
  },
];

export const SCORE = { ring: 1000, bullseye: 500, landing: 2000, softLanding: 1000, perSecondLeft: 4, perFuelPercent: 10 };
export const STEP = 1 / 60;
export const BEST_KEY = 'aurora-valley-best';
export const TITLE = 'AURORA VALLEY';
export const SUBTITLE = '3 Routes · 24 Rings';

/** Menu selection: indices into ROUTES / SKIES / AIRCRAFT. */
export const defaultSelection = () => ({ route: 0, sky: 0, aircraft: 0 });
const MENU_ROWS = ['route', 'aircraft', 'sky'];
const MENU_SIZES = { route: ROUTES.length, aircraft: AIRCRAFT.length, sky: SKIES.length };
/** Cycle one menu row (0 route, 1 aircraft, 2 sky) by dir; returns new selection. */
export function cycleSelection(selection, row, dir) {
  const key = MENU_ROWS[row];
  const size = MENU_SIZES[key];
  return { ...selection, [key]: ((selection[key] + dir) % size + size) % size };
}
