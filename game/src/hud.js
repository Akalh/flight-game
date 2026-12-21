// hud.js — the 2-D overlay: compass tape, airspeed/altitude tapes, a lit
// instrument cluster (airspeed dial, artificial horizon, altimeter,
// throttle/fuel/hull bars, gear & flap lamps), mission panel with wind,
// minimap with the selected route, target marker, warnings, and the
// title menu (route / aircraft / sky), pause and debrief screens.
// Drawn on a transparent canvas above the WebGL view.
import { AIRCRAFT, AIRFIELD, ROUTES, SKIES, SUBTITLE, TITLE, TOTAL_RINGS } from './config.js';
import { gradeFor } from './world.js';
import { clamp, lerp } from './random.js';
import { colorAt, heightAt, riverX } from './terrain.js';

const GOLD = '#ffc44d', CYAN = '#5fe3ff', INK = 'rgba(8,18,34,0.78)';
const FONT = '"Segoe UI", system-ui, -apple-system, Arial, sans-serif';
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const headingDeg = (h) => ((h * 180 / Math.PI) % 360 + 360) % 360;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, r = 12) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = INK; ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
}
function text(ctx, str, x, y, { size = 15, color = '#eaf4ff', align = 'left', weight = 600, spacing = 0 } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  try { ctx.letterSpacing = `${spacing}px`; } catch { /* older engines */ }
  ctx.fillStyle = 'rgba(0,10,24,0.55)';
  ctx.fillText(str, x + 1, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  try { ctx.letterSpacing = '0px'; } catch { /* ignore */ }
}

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 720;
  // Prerendered minimap: the valley from above, sampled from the same
  // height/colour functions as the 3-D terrain.
  const mapCanvas = document.createElement('canvas');
  const MAP_EXTENT = 5800, MAP_PX = 216;
  mapCanvas.width = mapCanvas.height = MAP_PX;
  {
    const mctx = mapCanvas.getContext('2d');
    const img = mctx.createImageData(MAP_PX, MAP_PX);
    for (let j = 0; j < MAP_PX; j++) for (let i = 0; i < MAP_PX; i++) {
      const x = (i / MAP_PX * 2 - 1) * MAP_EXTENT;
      const z = (j / MAP_PX * 2 - 1) * MAP_EXTENT;
      const h = heightAt(x, z);
      let c = colorAt(x, z, h, 0.96);
      if (Math.abs(x - riverX(z)) < 95) c = [0.16, 0.42, 0.68];
      c = c.map((v) => Math.min(1, Math.max(0, (v - 0.5) * 1.3 + 0.46)));
      const o = (j * MAP_PX + i) * 4;
      img.data[o] = c[0] * 255; img.data[o + 1] = c[1] * 255; img.data[o + 2] = c[2] * 255; img.data[o + 3] = 255;
    }
    mctx.putImageData(img, 0, 0);
  }
  const mapXY = (x, z, mx, my, size) => [
    mx + (x / MAP_EXTENT * 0.5 + 0.5) * size,
    my + (z / MAP_EXTENT * 0.5 + 0.5) * size,
  ];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    const w = Math.floor(W * dpr), h = Math.floor(H * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function compass(state) {
    const cx = W / 2, w = Math.min(460, W * 0.42), y = 30;
    panel(ctx, cx - w / 2, y - 17, w, 34, 9);
    const hdg = headingDeg(state.heading);
    ctx.save();
    roundRect(ctx, cx - w / 2, y - 17, w, 34, 9); ctx.clip();
    for (let d = -60; d <= 60; d += 5) {
      const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
      const x = cx + (d - (hdg - Math.round(hdg / 5) * 5)) * (w / 110);
      const major = deg % 30 === 0;
      ctx.strokeStyle = major ? '#eaf4ff' : 'rgba(200,225,255,0.5)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x, y - (major ? 2 : 6)); ctx.stroke();
      if (major) {
        const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] ?? String(deg / 10).padStart(2, '0');
        text(ctx, label, x, y + 8, { size: 13, align: 'center', color: deg === 0 ? GOLD : '#eaf4ff', weight: 700 });
      }
    }
    ctx.restore();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(cx - 7, y - 19); ctx.lineTo(cx + 7, y - 19); ctx.lineTo(cx, y - 9); ctx.closePath(); ctx.fill();
    text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, cx + w / 2 + 8, y, { size: 16, weight: 800, color: GOLD });
  }

  function tape(x, value, label, unit, step, format, accent) {
    const h = Math.min(300, H * 0.42), y = H / 2 - h / 2, w = 74;
    panel(ctx, x, y, w, h, 10);
    ctx.save(); roundRect(ctx, x, y, w, h, 10); ctx.clip();
    const pxPer = h / (step * 6);
    const base = Math.round(value / step) * step;
    for (let d = -4; d <= 4; d++) {
      const v = base + d * step;
      if (v < 0) continue;
      const yy = H / 2 - (v - value) * pxPer;
      ctx.strokeStyle = 'rgba(200,225,255,0.65)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x + w - 16, yy); ctx.lineTo(x + w - 5, yy); ctx.stroke();
      text(ctx, format(v), x + w - 20, yy, { size: 13, align: 'right', color: '#cfe6ff' });
    }
    ctx.restore();
    // Current-value window.
    ctx.fillStyle = accent;
    roundRect(ctx, x - 4, H / 2 - 17, w + 8, 34, 7); ctx.fill();
    text(ctx, format(value), x + w / 2, H / 2 - 3, { size: 19, align: 'center', color: '#0a1626', weight: 800 });
    text(ctx, unit, x + w / 2, H / 2 + 11, { size: 9, align: 'center', color: '#0a1626', weight: 700 });
    text(ctx, label, x + w / 2, y - 14, { size: 11, align: 'center', color: '#bcd9f5', weight: 700, spacing: 2 });
  }

  function gauge(cx, cy, r, label) {
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
    g.addColorStop(0, '#22364f'); g.addColorStop(1, '#0b1728');
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(160,210,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  }
  function gaugeLabel(cx, cy, r, label) {
    roundRect(ctx, cx - r * 0.62, cy + r * 0.52, r * 1.24, 15, 7);
    ctx.fillStyle = 'rgba(6,14,26,0.82)'; ctx.fill();
    text(ctx, label, cx, cy + r * 0.52 + 8, { size: 8.5, align: 'center', color: '#b9d9f6', weight: 700, spacing: 1 });
  }
  function needle(cx, cy, r, angle, color = '#ffd166') {
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(angle) * r * 0.18, cy - Math.sin(angle) * r * 0.18);
    ctx.lineTo(cx + Math.cos(angle) * r * 0.78, cy + Math.sin(angle) * r * 0.78);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7); ctx.fillStyle = '#e8f2ff'; ctx.fill();
  }
  function dialTicks(cx, cy, r, count, a0, a1, labels) {
    for (let i = 0; i <= count; i++) {
      const a = lerp(a0, a1, i / count);
      const major = labels && i % (count / (labels.length - 1)) === 0;
      ctx.strokeStyle = major ? '#eaf4ff' : 'rgba(190,220,255,0.45)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
      ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
      ctx.stroke();
      if (major) text(ctx, labels[Math.round(i / (count / (labels.length - 1)))],
        cx + Math.cos(a) * r * 0.64, cy + Math.sin(a) * r * 0.64,
        { size: 11, align: 'center', color: '#d9ecff', weight: 700 });
    }
  }

  function dashboard(state, time) {
    const barH = 124, y0 = H - barH;
    const grad = ctx.createLinearGradient(0, y0, 0, H);
    grad.addColorStop(0, 'rgba(10,22,40,0.88)'); grad.addColorStop(1, 'rgba(5,12,24,0.94)');
    ctx.fillStyle = grad; ctx.fillRect(0, y0, W, barH);
    ctx.fillStyle = GOLD; ctx.fillRect(0, y0, W, 2.5);
    const cy = y0 + barH / 2 + 4, r = 46;
    // Airspeed dial (knots).
    let cx = 78;
    gauge(cx, cy, r, 'AIRSPEED KT');
    dialTicks(cx, cy, r, 24, Math.PI * 0.75, Math.PI * 2.25, ['0', '60', '120', '180', '240']);
    needle(cx, cy, r, lerp(Math.PI * 0.75, Math.PI * 2.25, clamp(state.speed * 1.944 / 240, 0, 1)));
    gaugeLabel(cx, cy, r, 'AIRSPEED KT');
    // Artificial horizon.
    cx = 196;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(state.roll);
    const pitchPx = clamp(state.pitch, -0.7, 0.7) * 62;
    ctx.fillStyle = '#3d7dc4'; ctx.fillRect(-r - 8, -r - 8 + pitchPx, (r + 8) * 2, r + 8);
    ctx.fillStyle = '#8a6a42'; ctx.fillRect(-r - 8, pitchPx, (r + 8) * 2, r + 8);
    ctx.fillStyle = '#fff'; ctx.fillRect(-r - 8, pitchPx - 1.2, (r + 8) * 2, 2.4);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6;
    for (const d of [-30, -15, 15, 30]) {
      const yy = pitchPx - d * 1.05, wHalf = Math.abs(d) === 15 ? 17 : 11;
      ctx.beginPath(); ctx.moveTo(-wHalf, yy); ctx.lineTo(wHalf, yy); ctx.stroke();
    }
    ctx.restore();
    gaugeRingOnly(cx, cy, r);
    // Fixed aircraft symbol on the horizon.
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 11, cy); ctx.lineTo(cx - 11, cy + 7);
    ctx.moveTo(cx + 30, cy); ctx.lineTo(cx + 11, cy); ctx.lineTo(cx + 11, cy + 7);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, 7); ctx.fillStyle = GOLD; ctx.fill();
    gaugeLabel(cx, cy, r, 'ATTITUDE');
    // Altimeter (feet, 100 ft needle + 1000 ft needle).
    cx = 314;
    gauge(cx, cy, r, 'ALTITUDE FT');
    dialTicks(cx, cy, r, 10, -Math.PI / 2, Math.PI * 1.5, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
    const altFt = Math.max(0, state.pos[1] * 3.281);
    needle(cx, cy, r * 0.62, -Math.PI / 2 + (altFt / 1000 % 10) / 10 * Math.PI * 2, '#8fd0ff');
    needle(cx, cy, r, -Math.PI / 2 + (altFt % 1000) / 1000 * Math.PI * 2);
    gaugeLabel(cx, cy, r, 'ALTITUDE FT');
    // Bars: throttle / fuel / hull.
    const bx = 392, bw = Math.min(210, W * 0.17);
    const bar = (label, frac, yy, color) => {
      text(ctx, label, bx, yy, { size: 10.5, color: '#9fc4e8', weight: 700, spacing: 1.6 });
      roundRect(ctx, bx + 66, yy - 6, bw, 12, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
      if (frac > 0.01) {
        roundRect(ctx, bx + 66, yy - 6, bw * clamp(frac, 0, 1), 12, 6);
        ctx.fillStyle = color; ctx.fill();
      }
    };
    bar('THROTTLE', state.throttle, y0 + 34, GOLD);
    bar('FUEL', state.fuel, y0 + 62, state.fuel < 0.18 ? '#ff5a4d' : '#57d977');
    bar('HULL', state.hull, y0 + 90, state.hull < 0.4 ? '#ff5a4d' : '#5fb8ff');
    // Lamps.
    const lamp = (label, on, color, x) => {
      roundRect(ctx, x, y0 + 22, 64, 26, 7);
      ctx.fillStyle = on ? color : 'rgba(255,255,255,0.10)'; ctx.fill();
      text(ctx, label, x + 32, y0 + 36, { size: 12, align: 'center', weight: 800, color: on ? '#0a1626' : '#7e97b2' });
    };
    const lx = bx + 66 + bw + 22;
    lamp('GEAR', state.gear, '#57d977', lx);
    lamp('FLAPS', state.flaps, CYAN, lx + 74);
    lamp('STALL', state.stalled && Math.sin(time * 9) > -0.2, '#ff5a4d', lx + 148);
    text(ctx, `VS ${state.vspeed >= 0 ? '+' : ''}${Math.round(state.vspeed * 197)} fpm`, lx + 106, y0 + 72,
      { size: 14, align: 'center', color: '#cfe6ff', weight: 700 });
    text(ctx, state.onGround ? 'ON GROUND' : 'AIRBORNE', lx + 106, y0 + 96,
      { size: 11, align: 'center', color: '#8fb6d9', weight: 700, spacing: 2 });
    if (W > 1080) {
      text(ctx, 'MOUSE steer · WHEEL throttle · G gear · F flaps',
        W - 18, y0 + 84, { size: 11.5, align: 'right', color: '#8fb6d9' });
      text(ctx, 'C camera · SHIFT throttle · SPACE brake · R restart',
        W - 18, y0 + 106, { size: 11.5, align: 'right', color: '#8fb6d9' });
    }
  }
  function gaugeRingOnly(cx, cy, r) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
    ctx.strokeStyle = 'rgba(160,210,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  }

  function missionPanel(state, best) {
    const w = 292, x = 16, y = 16;
    panel(ctx, x, y, w, 140, 13);
    text(ctx, `${state.route.name.toUpperCase()} · ${state.aircraft.name.toUpperCase()}`, x + 16, y + 22, { size: 14.5, weight: 800, color: GOLD, spacing: 1.0 });
    const objective = state.phase === 'complete' ? 'Tour complete — well flown!'
      : state.phase === 'crashed' ? 'Tour over'
      : !state.airborneOnce ? 'Take off: full throttle, ease back'
      : state.ringsPassed < state.rings.length ? `Thread ring ${state.ringsPassed + 1} of ${state.rings.length}`
      : 'All rings! Land on the runway and stop';
    text(ctx, objective, x + 16, y + 46, { size: 14.5, color: '#eaf4ff' });
    // Ring pips.
    for (let i = 0; i < state.rings.length; i++) {
      const px = x + 22 + i * 30, py = y + 74;
      ctx.beginPath(); ctx.arc(px, py, 9.5, 0, 7);
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = i < state.ringsPassed ? '#57d977' : i === state.ringsPassed ? GOLD : 'rgba(150,200,240,0.55)';
      ctx.stroke();
      text(ctx, String(i + 1), px, py + 0.5, { size: 10.5, align: 'center', weight: 800, color: '#eaf4ff' });
    }
    text(ctx, `SCORE ${state.score.toLocaleString('en-US')}`, x + 16, y + 101, { size: 15, weight: 800, color: '#fff' });
    text(ctx, `TIME ${fmtTime(state.time)}`, x + 168, y + 101, { size: 14, weight: 700, color: '#bcd9f5' });
    const windKt = Math.round(state.windNow.speed * 1.944);
    const windFrom = String(Math.round(state.windNow.fromDeg / 10) * 10 % 360).padStart(3, '0');
    text(ctx, `WIND ${windFrom}°/${windKt} kt · ${state.sky.name}`,
      x + 16, y + 124, { size: 12.5, weight: 700, color: windKt >= 14 ? '#ffb35c' : '#8fb6d9' });
    if (best > 0) text(ctx, `BEST ${best.toLocaleString('en-US')}`, x + w - 14, y + 22, { size: 12, align: 'right', color: '#8fb6d9', weight: 700 });
  }

  function minimap(state, time) {
    const size = 168, x = W - size - 16, y = H - 124 - size - 14;
    panel(ctx, x - 6, y - 6, size + 12, size + 12, 13);
    ctx.save();
    roundRect(ctx, x, y, size, size, 9); ctx.clip();
    ctx.drawImage(mapCanvas, x, y, size, size);
    // Runway strip.
    const [rx0, ry0] = mapXY(AIRFIELD.x, AIRFIELD.z - AIRFIELD.length / 2, x, y, size);
    const [, ry1] = mapXY(AIRFIELD.x, AIRFIELD.z + AIRFIELD.length / 2, x, y, size);
    ctx.fillStyle = '#20242c'; ctx.fillRect(rx0 - 2.4, ry0, 4.8, ry1 - ry0);
    ctx.fillStyle = '#fff'; ctx.fillRect(rx0 - 0.6, ry0, 1.2, ry1 - ry0);
    // Course line + rings.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
    ctx.beginPath();
    let [sx, sy] = mapXY(AIRFIELD.x, AIRFIELD.z, x, y, size);
    ctx.moveTo(sx, sy);
    for (const ring of state.rings) { const [px, py] = mapXY(ring.x, ring.z, x, y, size); ctx.lineTo(px, py); }
    ctx.lineTo(sx, sy); ctx.stroke(); ctx.setLineDash([]);
    state.rings.forEach((ring, i) => {
      const [px, py] = mapXY(ring.x, ring.z, x, y, size);
      ctx.beginPath(); ctx.arc(px, py, i === state.ringsPassed ? 6.5 + Math.sin(time * 4) * 1.6 : 5, 0, 7);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = i < state.ringsPassed ? '#57d977' : i === state.ringsPassed ? GOLD : CYAN;
      ctx.stroke();
    });
    // Aircraft arrow.
    const [ax, ay] = mapXY(state.pos[0], state.pos[2], x, y, size);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(state.heading);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0a1626'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6.5, 8); ctx.lineTo(0, 4.4); ctx.lineTo(-6.5, 8); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
    text(ctx, 'N', x + size / 2, y - 1, { size: 12, align: 'center', weight: 800, color: GOLD });
  }

  function targetMarker(state, renderer, time) {
    if (state.ringsPassed >= state.rings.length) return;
    const ring = state.rings[state.ringsPassed];
    const p = renderer.project([ring.x, ring.y, ring.z], W, H);
    const dist = Math.hypot(ring.x - state.pos[0], ring.y - state.pos[1], ring.z - state.pos[2]);
    let x, y, offscreen = false;
    if (p && p.x > 30 && p.x < W - 30 && p.y > 60 && p.y < H - 150) { x = p.x; y = p.y; }
    else {
      // Clamp to a frame edge, pointing the way.
      const dx = ring.x - state.pos[0], dz = ring.z - state.pos[2];
      const bearing = Math.atan2(dx, -dz);
      let rel = bearing - state.heading;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      x = clamp(W / 2 + Math.sin(rel) * W * 0.42, 56, W - 56);
      y = clamp(H * 0.40 - (ring.y - state.pos[1]) * 0.14, 84, H - 190);
      offscreen = true;
    }
    const s = 13 + Math.sin(time * 4) * 2;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.strokeRect(-s / 1.4, -s / 1.4, s * 1.42, s * 1.42);
    ctx.restore();
    text(ctx, `${(dist / 1000).toFixed(1)} km`, x, y + 26, { size: 13, align: 'center', weight: 800, color: GOLD });
    if (offscreen) text(ctx, 'RING', x, y - 24, { size: 10.5, align: 'center', weight: 800, color: GOLD, spacing: 2 });
  }

  function warnings(state, time) {
    const msgs = [];
    const ground = heightAt(state.pos[0], state.pos[2]);
    const agl = state.pos[1] - ground;
    if (state.stalled && !state.onGround) msgs.push(['STALL — nose down, add power', '#ff5a4d']);
    else if (!state.onGround && agl < 130 && state.vspeed < -9) msgs.push(['PULL UP', '#ff5a4d']);
    else if (state.fuel < 0.14 && state.fuel > 0) msgs.push(['LOW FUEL', GOLD]);
    else if (state.fuel <= 0) msgs.push(['ENGINE STARVED — glide home', '#ff5a4d']);
    if (msgs.length && Math.sin(time * 7) > -0.55) {
      const [msg, color] = msgs[0];
      panel(ctx, W / 2 - 190, 62, 380, 40, 10);
      text(ctx, msg, W / 2, 83, { size: 19, align: 'center', weight: 800, color, spacing: 1 });
    }
    if (state.message && state.time < state.messageUntil) {
      const w = Math.min(680, 60 + state.message.length * 9.2);
      panel(ctx, W / 2 - w / 2, H - 196, w, 42, 11);
      text(ctx, state.message, W / 2, H - 174, { size: 17.5, align: 'center', weight: 700, color: '#fff' });
    }
  }

  function cockpitFrame() {
    // Canopy pillars, glareshield and the cowling ahead.
    ctx.fillStyle = 'rgba(10,16,26,0.92)';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(W * 0.085, 0); ctx.lineTo(W * 0.028, H - 124); ctx.lineTo(0, H - 124); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, 0); ctx.lineTo(W * 0.915, 0); ctx.lineTo(W * 0.972, H - 124); ctx.lineTo(W, H - 124); ctx.closePath(); ctx.fill();
    ctx.fillRect(0, 0, W, 26);
    const grad = ctx.createLinearGradient(0, H - 210, 0, H - 124);
    grad.addColorStop(0, 'rgba(120,24,28,0)'); grad.addColorStop(1, 'rgba(120,24,28,0.95)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(W * 0.43, H - 124); ctx.quadraticCurveTo(W / 2, H - 172, W * 0.57, H - 124); ctx.closePath(); ctx.fill();
  }

  function centrePanel(title, lines, footer, accent = GOLD) {
    const w = Math.min(640, W - 60), h = 128 + lines.length * 30;
    const x = W / 2 - w / 2, y = H / 2 - h / 2 - 40;
    panel(ctx, x, y, w, h, 18);
    ctx.fillStyle = accent; ctx.fillRect(x + 28, y + 26, w - 56, 2.5);
    text(ctx, title, W / 2, y + 58, { size: 34, align: 'center', weight: 800, color: '#fff', spacing: 1 });
    lines.forEach((line, i) => text(ctx, line, W / 2, y + 102 + i * 30, { size: 16.5, align: 'center', color: '#d7e9fa' }));
    text(ctx, footer, W / 2, y + h - 30, { size: 15, align: 'center', weight: 800, color: accent, spacing: 1 });
  }

  // Menu geometry shared with main.js click handling.
  function menuLayout() {
    const w = Math.min(760, W - 60);
    return { x: W / 2 - w / 2, y: H - 348, w, rowH: 44, rows: 3 };
  }
  function titleScreen(best, time, selection, menuRow) {
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    grad.addColorStop(0, 'rgba(6,16,34,0.55)'); grad.addColorStop(1, 'rgba(6,16,34,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H * 0.62);
    text(ctx, TITLE, W / 2, 92, { size: 74, align: 'center', weight: 800, color: '#ffffff', spacing: 6 });
    text(ctx, `—  ${SUBTITLE.toUpperCase()}  —`, W / 2, 146, { size: 25, align: 'center', weight: 700, color: GOLD, spacing: 9 });
    text(ctx, `${TOTAL_RINGS} rings over three routes, three aircraft, three skies — land back home before the light goes.`,
      W / 2, 188, { size: 17.5, align: 'center', color: '#e6f2ff' });
    const { x, y, w, rowH } = menuLayout();
    panel(ctx, x, y, w, rowH * 3 + 104, 16);
    const rows = [
      ['ROUTE', ROUTES.map((r) => r.name), selection.route, ROUTES[selection.route].blurb],
      ['AIRCRAFT', AIRCRAFT.map((a) => a.name), selection.aircraft, AIRCRAFT[selection.aircraft].blurb],
      ['SKY', SKIES.map((k) => k.name), selection.sky, SKIES[selection.sky].blurb],
    ];
    rows.forEach(([label, options, chosen, blurb], row) => {
      const ry = y + 14 + row * rowH;
      if (row === menuRow) {
        roundRect(ctx, x + 12, ry - 4, w - 24, rowH - 4, 10);
        ctx.fillStyle = 'rgba(255,196,77,0.16)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,196,77,0.65)'; ctx.lineWidth = 1.4; ctx.stroke();
      }
      text(ctx, label, x + 28, ry + 16, { size: 12.5, weight: 800, color: '#8fb6d9', spacing: 2 });
      options.forEach((name, i) => {
        const cx = x + w * (0.30 + i * 0.235);
        const active = i === chosen;
        if (active) {
          roundRect(ctx, cx - 82, ry + 2, 164, 30, 9);
          ctx.fillStyle = GOLD; ctx.fill();
        }
        text(ctx, name, cx, ry + 18, { size: 15, align: 'center', weight: 800, color: active ? '#0a1626' : '#cfe6ff' });
      });
      text(ctx, blurb, x + w - 24, ry + 16, { size: 12, align: 'right', color: '#9fc4e8' });
    });
    text(ctx, '↑↓ choose row · ←→ change · MOUSE steer · G gear · F flaps · C cockpit · P pause · R restart',
      W / 2, y + rowH * 3 + 40, { size: 13.5, align: 'center', color: '#d7e9fa' });
    const pulse = 0.72 + Math.sin(time * 3.4) * 0.28;
    ctx.globalAlpha = pulse;
    text(ctx, 'PRESS  ENTER  TO  FLY', W / 2, y + rowH * 3 + 74, { size: 20, align: 'center', weight: 800, color: GOLD, spacing: 2 });
    ctx.globalAlpha = 1;
    if (best > 0) text(ctx, `Best tour: ${best.toLocaleString('en-US')} pts`, W / 2, 222, { size: 15, align: 'center', color: '#bcd9f5', weight: 700 });
  }

  // Flight-recorder debrief: every number the flight actually earned.
  function debrief(state, best) {
    const w = Math.min(660, W - 60), h = 452;
    const x = W / 2 - w / 2, y = Math.max(28, H / 2 - h / 2 - 46);
    panel(ctx, x, y, w, h, 18);
    const done = state.phase === 'complete';
    const accent = done ? '#57d977' : '#ff8a7a';
    ctx.fillStyle = accent; ctx.fillRect(x + 28, y + 24, w - 56, 2.5);
    text(ctx, done ? 'DEBRIEF — TOUR COMPLETE' : 'DEBRIEF — TOUR OVER', x + 32, y + 54,
      { size: 27, weight: 800, color: '#fff', spacing: 1 });
    // Grade stamp.
    const grade = gradeFor(state);
    ctx.save();
    ctx.translate(x + w - 84, y + 78); ctx.rotate(-0.14);
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, 7);
    ctx.strokeStyle = grade === 'S' ? GOLD : accent; ctx.lineWidth = 4; ctx.stroke();
    text(ctx, grade, 0, 2, { size: 52, align: 'center', weight: 800, color: grade === 'S' ? GOLD : accent });
    ctx.restore();
    text(ctx, `${state.route.name} · ${state.aircraft.name} · ${state.sky.name}`,
      x + 32, y + 88, { size: 15.5, weight: 700, color: '#bcd9f5' });
    const sinkFpm = Math.round(state.touchdownSink * 197);
    const landing = state.lastLandingQuality
      ? `${state.lastLandingQuality} (${sinkFpm} fpm)` : 'no landing';
    const rows = [
      [`Rings threaded`, `${state.ringsPassed}/${state.rings.length}  ·  ${state.bullseyes} bullseye${state.bullseyes === 1 ? '' : 's'}`, state.breakdown.rings],
      [`Landing — ${landing}`, '', state.breakdown.landing],
      [`Time ${fmtTime(state.time)}`, 'time bonus', state.breakdown.time],
      [`Fuel left ${Math.round(state.fuel * 100)}%`, 'fuel bonus', state.breakdown.fuel],
      [`Hull ${Math.round(state.hull * 100)}%`, state.hull > 0.85 ? 'barely a scratch' : state.hull > 0.5 ? 'some bent metal' : 'held together by hope', null],
    ];
    rows.forEach(([label, note, pts], i) => {
      const ry = y + 140 + i * 44;
      text(ctx, label, x + 32, ry, { size: 16.5, weight: 700, color: '#eaf4ff' });
      if (note) text(ctx, note, x + 32, ry + 20, { size: 12.5, color: '#8fb6d9' });
      if (pts !== null) text(ctx, `+${pts.toLocaleString('en-US')}`, x + w - 32, ry, { size: 17, align: 'right', weight: 800, color: pts > 0 ? '#fff' : '#7e97b2' });
      ctx.fillStyle = 'rgba(140,200,255,0.18)'; ctx.fillRect(x + 32, ry + 32, w - 64, 1);
    });
    text(ctx, 'TOTAL', x + 32, y + h - 78, { size: 17, weight: 800, color: '#bcd9f5', spacing: 2 });
    text(ctx, state.score.toLocaleString('en-US'), x + w - 32, y + h - 78,
      { size: 34, align: 'right', weight: 800, color: GOLD });
    if (best > 0) text(ctx, `Best ${Math.max(best, state.score).toLocaleString('en-US')}`, x + 32, y + h - 44,
      { size: 13.5, weight: 700, color: '#8fb6d9' });
    text(ctx, 'ENTER fly again · ESC back to menu', x + w - 32, y + h - 44,
      { size: 14.5, align: 'right', weight: 800, color: accent });
  }

  // Post feel on the overlay: cinematic vignette + warm sun glare when the
  // pilot looks toward the low sun. Cheap, and it sells the golden hour.
  function postFX(renderer) {
    const vg = ctx.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.42, W / 2, H * 0.52, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(6,10,26,0)');
    vg.addColorStop(0.72, 'rgba(6,10,26,0.10)');
    vg.addColorStop(1, 'rgba(4,8,22,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (renderer && renderer.cam && renderer.sunDir) {
      const cam = renderer.cam, sun = renderer.sunDir;
      const facing = cam.fwd[0] * sun[0] + cam.fwd[1] * sun[1] + cam.fwd[2] * sun[2];
      if (facing > 0.55) {
        const far = [cam.pos[0] + sun[0] * 9000, cam.pos[1] + sun[1] * 9000, cam.pos[2] + sun[2] * 9000];
        const pt = renderer.project(far, W, H);
        if (pt) {
          const strength = Math.min(1, (facing - 0.55) / 0.45);
          const R = Math.max(W, H) * (0.28 + strength * 0.32);
          const gl = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, R);
          gl.addColorStop(0, `rgba(255,214,150,${0.16 * strength})`);
          gl.addColorStop(0.35, `rgba(255,170,90,${0.07 * strength})`);
          gl.addColorStop(1, 'rgba(255,150,70,0)');
          ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
        }
      }
    }
  }

  function draw({ state, screen, best, renderer, cameraMode, time, selection, menuRow }) {
    resize();
    ctx.clearRect(0, 0, W, H);
    postFX(renderer);
    if (screen === 'title') { titleScreen(best, time, selection, menuRow); return; }
    if (cameraMode === 'cockpit') cockpitFrame();
    compass(state);
    missionPanel(state, best);
    tape(16, state.speed * 1.944, 'SPEED', 'KNOTS', 20, (v) => String(Math.round(v)), CYAN);
    const altFt = Math.max(0, state.pos[1] * 3.281);
    tape(W - 90, altFt, 'ALTITUDE', 'FEET', 500, (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)), GOLD);
    // Flight-path marker.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W / 2, H * 0.46, 9, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W / 2 - 22, H * 0.46); ctx.lineTo(W / 2 - 12, H * 0.46);
    ctx.moveTo(W / 2 + 12, H * 0.46); ctx.lineTo(W / 2 + 22, H * 0.46);
    ctx.stroke();
    targetMarker(state, renderer, time);
    minimap(state, time);
    dashboard(state, time);
    warnings(state, time);
    if (screen === 'pause') {
      ctx.fillStyle = 'rgba(4,10,22,0.45)'; ctx.fillRect(0, 0, W, H);
      centrePanel('PAUSED', ['The valley waits.'], 'P or ENTER to resume · R to restart');
    } else if (screen === 'over') {
      ctx.fillStyle = 'rgba(4,10,22,0.38)'; ctx.fillRect(0, 0, W, H);
      debrief(state, best);
    }
  }
  return { draw, menuLayout };
}
