// input.js — keyboard + mouse flight controls.
//   Mouse position steers (offset from centre = stick deflection),
//   mouse wheel = throttle. Keys: A/D or ←/→ bank, W/S or ↑/↓ pitch,
//   Shift/Ctrl throttle, Space brake, G gear, F flaps, C camera,
//   P pause, R restart, M mute, Enter start/confirm.
import { clamp } from './random.js';

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered, drained each frame
  let mouseX = 0, mouseY = 0, mouseSeen = false, wheelThrottle = 0;
  let lastClick = null; // {x, y} in CSS pixels, for menu hit-testing
  const onKey = (down) => (e) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
    if (down) { if (!keys.has(code)) pressed.add(code); keys.add(code); }
    else keys.delete(code);
  };
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));
  window.addEventListener('mousemove', (e) => {
    mouseSeen = true;
    mouseX = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
    mouseY = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
  });
  window.addEventListener('wheel', (e) => { wheelThrottle += e.deltaY < 0 ? 0.14 : -0.14; }, { passive: true });
  canvas.addEventListener('mousedown', (e) => { lastClick = { x: e.clientX, y: e.clientY }; pressed.add('MouseDown'); });

  const held = (...codes) => codes.some((c) => keys.has(c));
  /** Per-step control deflections for the flight model. */
  function read() {
    let pitch = 0, roll = 0;
    if (mouseSeen) {
      // Stick: mouse above centre = nose down (like a real stick pushed
      // forward) is confusing for casual players, so mouse up = climb.
      roll += clamp(mouseX * 1.6, -1, 1);
      pitch += clamp(-mouseY * 1.5, -1, 1);
      if (Math.abs(roll) < 0.07) roll = 0;
      if (Math.abs(pitch) < 0.07) pitch = 0;
    }
    if (held('KeyA', 'ArrowLeft')) roll -= 1;
    if (held('KeyD', 'ArrowRight')) roll += 1;
    if (held('KeyW', 'ArrowUp')) pitch += 1;
    if (held('KeyS', 'ArrowDown')) pitch -= 1;
    let throttle = 0;
    if (held('ShiftLeft', 'ShiftRight', 'Equal')) throttle += 1;
    if (held('ControlLeft', 'ControlRight', 'Minus')) throttle -= 1;
    throttle += wheelThrottle * 4; wheelThrottle = 0;
    return {
      pitch: clamp(pitch, -1, 1),
      roll: clamp(roll, -1, 1),
      steer: clamp(roll, -1, 1),
      throttle: clamp(throttle, -1.4, 1.4),
      brake: held('Space', 'KeyB'),
    };
  }
  /** True once per physical press (for toggles, menus). */
  function consume(...codes) {
    let hit = false;
    for (const c of codes) if (pressed.has(c)) { pressed.delete(c); hit = true; }
    return hit;
  }
  function clearPressed() { pressed.clear(); }
  return { read, consume, clearPressed, click: () => lastClick };
}
