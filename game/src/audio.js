// audio.js — all sound is synthesised with WebAudio (no files): a puttering
// piston engine (sawtooth + sub oscillator through a low-pass, pitch follows
// throttle), wind noise that grows with airspeed, and musical chimes for
// rings, touchdown thumps, stall warble and the completion fanfare.
export function createAudio() {
  let ctx = null, master = null, engineOsc = null, engineSub = null, engineGain = null;
  let windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    // Engine: two detuned saws + putter LFO on the gain.
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 520; filter.Q.value = 2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
    engineSub = ctx.createOscillator(); engineSub.type = 'square'; engineSub.frequency.value = 28;
    const subGain = ctx.createGain(); subGain.gain.value = 0.55;
    engineOsc.connect(filter); engineSub.connect(subGain); subGain.connect(filter);
    filter.connect(engineGain); engineGain.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 13;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.35;
    lfo.connect(lfoGain); lfoGain.connect(engineGain.gain);
    engineOsc.start(); engineSub.start(); lfo.start();
    // Wind: looping filtered noise.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.04 * white) / 1.04; data[i] = last * 3.2; }
    const wind = ctx.createBufferSource(); wind.buffer = buffer; wind.loop = true;
    const windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 640; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    wind.start();
    return true;
  }
  function tone(freq, dur, { type = 'sine', gain = 0.22, delay = 0, slide = 0 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  function thump(gain = 0.5) {
    if (!ctx) return;
    tone(72, 0.32, { type: 'sine', gain, slide: -38 });
    tone(140, 0.16, { type: 'triangle', gain: gain * 0.4, slide: -70 });
  }
  return {
    unlock: ensure,
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.8; return muted; },
    get muted() { return muted; },
    /** Continuous engine + wind, called every frame while playing. */
    update(state, playing) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = playing ? 0.25 + state.throttle * 0.95 : 0;
      engineOsc.frequency.setTargetAtTime(42 + rpm * 88, t, 0.08);
      engineSub.frequency.setTargetAtTime(21 + rpm * 44, t, 0.08);
      engineGain.gain.setTargetAtTime(playing ? 0.05 + state.throttle * 0.11 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(playing ? Math.min(0.20, Math.max(0, state.speed - 18) * 0.0022) : 0, t, 0.2);
    },
    event(name) {
      if (!ctx) return;
      if (name === 'ring') { tone(880, 0.28, { gain: 0.20 }); tone(1318, 0.4, { gain: 0.18, delay: 0.09 }); }
      else if (name === 'bullseye') { [880, 1174, 1568, 2093].forEach((f, i) => tone(f, 0.42, { gain: 0.19, delay: i * 0.07 })); }
      else if (name === 'miss') tone(330, 0.25, { type: 'triangle', gain: 0.12, slide: -60 });
      else if (name === 'takeoff') { tone(523, 0.3, { gain: 0.14 }); tone(784, 0.45, { gain: 0.14, delay: 0.12 }); }
      else if (name === 'touchdown') { thump(0.42); tone(659, 0.35, { gain: 0.14, delay: 0.1 }); }
      else if (name === 'scrape') { thump(0.6); tone(196, 0.7, { type: 'sawtooth', gain: 0.10, slide: -90 }); }
      else if (name === 'crash') { thump(0.85); tone(98, 1.1, { type: 'sawtooth', gain: 0.16, slide: -55 }); }
      else if (name === 'complete') { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.7, { gain: 0.20, delay: i * 0.13 })); }
      else if (name === 'gear') tone(440, 0.12, { type: 'square', gain: 0.06 });
      else if (name === 'stall') tone(1174, 0.16, { type: 'square', gain: 0.045 });
    },
  };
}
