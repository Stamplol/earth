import { clamp01 } from '../core/math.js';

// Procedural Web Audio Synthesizer (100% Zero External Files)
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
    [440, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      gain.gain.setValueAtTime(0.001, now + i * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.065 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.26);
    });
  }

  function playImpactSfx(energyMt, isAirburst = false) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const logE = Math.max(0, Math.log10(Math.max(1e-3, energyMt)) + 3);
    const mag = clamp01(logE / 12.0);
    const dur = isAirburst ? (0.45 + mag * 0.65) : (0.65 + mag * 1.65);

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = isAirburst ? 'sawtooth' : 'sine';
    const startFreq = isAirburst ? (160 - mag * 50) : (105 - mag * 45);
    osc.frequency.setValueAtTime(Math.max(38, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(isAirburst ? 34 : 20, now + dur);
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.12 + mag * 0.22, now + 0.02);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.04);

    const bufLen = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.35));
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isAirburst ? 1800 : (950 + mag * 700), now);
    filter.frequency.exponentialRampToValueAtTime(110, now + dur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.09 + mag * 0.16, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);
  }

  return { ensureAudio, playUnlockChime, playImpactSfx };
}
