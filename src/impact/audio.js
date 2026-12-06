import { clamp01 } from '../core/math.js';

// Procedural Web Audio Synthesizer (Zero External Files)
export function createImpactAudio(isEnabled) {
  let audioCtx = null;

  function ensureAudio() {
    if (!isEnabled()) return null;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function playUnlockChime() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Deep sub-pulse + sleek tactical harmonic triad
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(52, now + 0.32);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.36);

    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.001, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.055, now + i * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.26);
    });
  }

  function playLaunchWhoosh(velKmS = 20) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.26;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.42));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.2;
    const startHz = Math.min(2600, 420 + velKmS * 8);
    bp.frequency.setValueAtTime(startHz, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now);
  }

  function playImpactSfx(energyMt, isAirburst = false) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const logE = Math.max(0, Math.log10(Math.max(1e-3, energyMt)) + 3);
    const mag = clamp01(logE / 12.0);
    const dur = isAirburst ? (0.48 + mag * 0.65) : (0.75 + mag * 1.85);

    // Primary seismic low-frequency impact punch
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = isAirburst ? 'sawtooth' : 'sine';
    const startFreq = isAirburst ? (190 - mag * 50) : (120 - mag * 52);
    osc.frequency.setValueAtTime(Math.max(42, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(isAirburst ? 36 : 19, now + dur);
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.14 + mag * 0.22, now + 0.018);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.04);

    // Layered supersonic shockwave transient & deep debris roar
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.exp(-i / (bufLen * 0.34));
      const snap = i < 900 ? Math.exp(-i / 260) * 1.4 : 0;
      data[i] = (Math.random() * 2 - 1) * Math.min(1, env + snap);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isAirburst ? 2600 : (1400 + mag * 1200), now);
    filter.frequency.exponentialRampToValueAtTime(95, now + dur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.10 + mag * 0.16, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);
  }

  return { ensureAudio, playUnlockChime, playLaunchWhoosh, playImpactSfx };
}
