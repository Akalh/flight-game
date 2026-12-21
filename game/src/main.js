// main.js — boot and the one loop. Screens: title menu (route / aircraft /
// sky over a live orbiting view of the airfield), play, pause, debrief.
// Fixed-step physics at 60 Hz with a render each animation frame;
// ?shot=1|2|3|4 stages a frozen scene instead (see shots.js) and sets
// window.__shotReady once painted.
import { BEST_KEY, SKIES, STEP, cycleSelection, defaultSelection } from './config.js';
import { createAudio } from './audio.js';
import { createCamera } from './camera.js';
import { Renderer, aircraftBasis, cross, norm } from './gl.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createScene } from './scene.js';
import { stageShot } from './shots.js';
import { createWorld } from './world.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const status = document.getElementById('status');
const renderer = new Renderer(glCanvas);
const scene = createScene(renderer.gl);
const world = createWorld();
const hud = createHud(hudCanvas);
const camera = createCamera();
const audio = createAudio();
const state = world.state;

let best = 0;
try { best = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { /* private mode */ }
function saveBest() {
  if (state.score > best) {
    best = state.score;
    try { window.localStorage.setItem(BEST_KEY, String(best)); } catch { /* ignore */ }
  }
}

let screen = 'title';
let cameraMode = 'chase';
let elapsed = 0;
let selection = defaultSelection();
let menuRow = 0;
function applySelection() {
  world.configure(selection);
  renderer.setSky(SKIES[selection.sky]);
}

function drawFrame(dt) {
  let cam;
  if (screen === 'title') {
    // Slow orbit around the parked tourer on the runway.
    const a = elapsed * 0.07 + 2.4;
    const pos = [state.pos[0] + Math.sin(a) * 31, state.pos[1] + 8.5, state.pos[2] + Math.cos(a) * 31];
    const look = [state.pos[0], state.pos[1] + 2.6, state.pos[2]];
    const fwd = norm([look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]]);
    const right = norm(cross(fwd, [0, 1, 0]));
    cam = { pos, right, up: cross(right, fwd), fwd, fov: 1.05 };
  } else {
    cam = camera.update(state, cameraMode, dt);
  }
  renderer.beginFrame(cam, cam.fov);
  scene.draw(renderer, state, elapsed, screen !== 'title' && cameraMode === 'cockpit');
  hud.draw({ state, screen, best, renderer, cameraMode, time: elapsed, selection, menuRow });
}

if (shot !== null) {
  const staged = stageShot(shot, world);
  selection = { ...state.selection };
  renderer.setSky(state.sky);
  cameraMode = staged.cameraMode;
  screen = staged.screen;
  elapsed = 42.5; // fixed time of day / animation phase for repeatable frames
  camera.snap(state);
  // Settle the chase camera, then paint twice and flag readiness.
  for (let i = 0; i < 90; i++) camera.update(state, cameraMode, STEP);
  let painted = 0;
  const paint = () => {
    drawFrame(STEP);
    if (++painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  const input = createInput(hudCanvas);
  let accumulator = 0, last = performance.now(), stallBeepAt = 0;
  function startTour() {
    applySelection();
    world.reset();
    camera.snap(state);
    cameraMode = 'chase';
    screen = 'play';
    audio.unlock();
    status.textContent = 'Tour started. Full throttle with Shift, ease back at 70 knots.';
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    elapsed += dt;
    // Screen transitions and toggles (edge-triggered).
    if (screen === 'title') {
      if (input.consume('ArrowUp', 'KeyW')) menuRow = (menuRow + 2) % 3;
      if (input.consume('ArrowDown', 'KeyS')) menuRow = (menuRow + 1) % 3;
      if (input.consume('ArrowLeft', 'KeyA')) { selection = cycleSelection(selection, menuRow, -1); applySelection(); world.reset(); }
      if (input.consume('ArrowRight', 'KeyD')) { selection = cycleSelection(selection, menuRow, 1); applySelection(); world.reset(); }
      if (input.consume('MouseDown')) {
        const click = input.click();
        const m = hud.menuLayout();
        const row = click && click.x >= m.x && click.x <= m.x + m.w
          ? Math.floor((click.y - m.y - 10) / m.rowH) : -1;
        if (row >= 0 && row < 3) {
          menuRow = row;
          selection = cycleSelection(selection, row, 1);
          applySelection(); world.reset();
        } else startTour();
      }
      if (input.consume('Enter', 'Space')) startTour();
    } else if (screen === 'play') {
      if (input.consume('KeyP', 'Escape')) screen = 'pause';
      if (input.consume('KeyC')) cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
      if (input.consume('KeyG') && !state.onGround) { state.gear = !state.gear; audio.event('gear'); }
      if (input.consume('KeyF')) { state.flaps = !state.flaps; audio.event('gear'); }
      if (input.consume('KeyR')) startTour();
    } else if (screen === 'pause') {
      if (input.consume('KeyP', 'Enter', 'Escape')) screen = 'play';
      if (input.consume('KeyR')) startTour();
    } else if (screen === 'over') {
      if (input.consume('Escape')) { screen = 'title'; world.reset(); }
      else if (input.consume('Enter', 'KeyR', 'MouseDown')) startTour();
    }
    if (input.consume('KeyM')) audio.toggleMute();
    input.clearPressed();

    if (screen === 'play') {
      accumulator += dt;
      const controls = input.read();
      while (accumulator >= STEP) {
        world.step(STEP, controls);
        accumulator -= STEP;
      }
      for (const event of state.events.splice(0)) {
        audio.event(event);
        if (event === 'ring' || event === 'bullseye') status.textContent = state.message;
      }
      if (state.stalled && !state.onGround && elapsed > stallBeepAt) {
        audio.event('stall'); stallBeepAt = elapsed + 0.85;
      }
      if (state.phase === 'complete' || state.phase === 'crashed') {
        saveBest();
        screen = 'over';
        status.textContent = state.message;
      }
    }
    audio.update(state, screen === 'play');
    drawFrame(dt);
  }
  requestAnimationFrame(frame);
}
