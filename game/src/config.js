// config.js — every tuning constant for AURORA VALLEY AIR TOUR in one place:
// world size, the airfield, the ring course, flight-model limits and scoring.
export const WORLD = {
  size: 19000,          // terrain is a square this many metres across, centred on origin
  grid: 190,            // terrain vertices per side (100 m cells)
  ceiling: 2600,        // soft service ceiling, metres
  fogDensity: 0.000056, // exponential distance fog
};
export const AIRFIELD = {
  x: 0, z: 2600,        // runway centre; heading 0 (north, -z)
  length: 1500, width: 64, elevation: 42,
};
export const FLIGHT = {
  stallSpeed: 27,       // m/s
  maxSpeed: 118,        // m/s at full throttle, level
  cruiseThrottle: 0.62,
  fuelSeconds: 900,     // at full throttle; sips far less at cruise
  gravity: 9.81,
};
// The tour: eight gates threading the valley, over the river, round the
// shoulder of the big peak and back down final approach. y = centre height.
export const RINGS = [
  { x: -350, y: 300, z: 650, r: 62 },
  { x: -1150, y: 380, z: -350, r: 60 },
  { x: -2050, y: 520, z: -1450, r: 58 },
  { x: -1750, y: 760, z: -2750, r: 58 },
  { x: -450, y: 920, z: -3600, r: 60 },
  { x: 1050, y: 820, z: -3300, r: 60 },
  { x: 1650, y: 600, z: -1650, r: 58 },
  { x: 1000, y: 380, z: -100, r: 62 },
];
export const SCORE = { ring: 1000, bullseye: 500, landing: 2000, softLanding: 1000, perSecondLeft: 4 };
export const STEP = 1 / 60;
export const BEST_KEY = 'aurora-valley-best';
export const TITLE = 'AURORA VALLEY';
export const SUBTITLE = 'Air Tour';
