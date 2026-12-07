import { clamp01 } from '../core/math.js';

// Solar Smash-Tier Procedural Web Audio Synthesizer (Zero External Files)
export function createImpactAudio(getAudioOpts) {
  let audioCtx = null;
  let masterGain = null;
  let compressor = null;
  let whiteBuf = null;
  let pinkBuf = null;
  let activeBeamNodes = null;

  function readOpts() {
    const raw = typeof getAudioOpts === 'function' ? getAudioOpts() : !!getAudioOpts;
    if (typeof raw === 'boolean') {
      return { enabled: raw, masterVol: 0.85, bassBoost: 1.2, uiClicks: true };
    }
    return {
      enabled: raw?.enabled !== false,
      masterVol: clamp01(raw?.masterVol ?? 0.85),
      bassBoost: Math.max(0.2, Math.min(2.2, raw?.bassBoost ?? 1.2)),
      uiClicks: raw?.uiClicks !== false
    };
  }

  function makeSaturationCurve(amount = 28) {
    const n = 256;
    const curve = new Float32Array(n);
    const k = amount;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  function ensureAudio() {
    const opts = readOpts();
    if (!opts.enabled || opts.masterVol <= 0.005) return null;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();

        masterGain = audioCtx.createGain();
        masterGain.gain.value = opts.masterVol;

        const shaper = audioCtx.createWaveShaper();
        shaper.curve = makeSaturationCurve(18);
        shaper.oversample = '2x';

        compressor = audioCtx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.22;

        masterGain.connect(shaper).connect(compressor).connect(audioCtx.destination);

        // Pre-bake 2.8s reusable white & pink noise buffers
        const len = Math.floor(audioCtx.sampleRate * 2.8);
        whiteBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        pinkBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const wd = whiteBuf.getChannelData(0);
        const pd = pinkBuf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          wd[i] = w;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.14;
          b6 = w * 0.115926;
        }
      }
      if (masterGain) masterGain.gain.setTargetAtTime(opts.masterVol, audioCtx.currentTime, 0.02);
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function playUiClick(pitch = 760) {
    const opts = readOpts();
    if (!opts.uiClicks) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, now + 0.032);
    g.gain.setValueAtTime(0.032, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    osc.connect(g).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  function playUnlockChime() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.42);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.exponentialRampToValueAtTime(0.16, now + 0.025);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    sub.connect(subGain).connect(masterGain);
    sub.start(now);
    sub.stop(now + 0.48);

    [440, 554.37, 659.25, 880, 1108.73].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.048);
      gain.gain.setValueAtTime(0.001, now + i * 0.048);
      gain.gain.exponentialRampToValueAtTime(0.062, now + i * 0.048 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.048 + 0.28);
      osc.connect(gain).connect(masterGain);
      osc.start(now + i * 0.048);
      osc.stop(now + i * 0.048 + 0.30);
    });
  }

  function playLaunchWhoosh(velKmS = 20, weaponType = 'asteroid') {
    const ctx = ensureAudio();
    if (!ctx || !whiteBuf) return;
    const now = ctx.currentTime;

    if (weaponType === 'blackhole') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.45);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(360, now);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      osc.connect(lp).connect(g).connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.50);
      return;
    }

    // Thruster / Railgun transient + swept Doppler air/plasma rush
    const src = ctx.createBufferSource();
    src.buffer = weaponType === 'missile' ? pinkBuf : whiteBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = weaponType === 'missile' ? 1.5 : 2.6;
    const dur = weaponType === 'missile' ? 0.38 : 0.28;
    const startHz = weaponType === 'missile' ? 2400 : Math.min(3200, 520 + velKmS * 9);
    bp.frequency.setValueAtTime(startHz, now);
    bp.frequency.exponentialRampToValueAtTime(weaponType === 'missile' ? 380 : 180, now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(weaponType === 'missile' ? 0.14 : 0.09, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp).connect(g).connect(masterGain);
    src.start(now, Math.random() * 0.4, dur);

    if (weaponType === 'missile') {
      const thump = ctx.createOscillator();
      const tg = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(190, now);
      thump.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      tg.gain.setValueAtTime(0.11, now);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      thump.connect(tg).connect(masterGain);
      thump.start(now);
      thump.stop(now + 0.16);
    }
  }

  function startBeamLoop(weaponType = 'laser') {
    const ctx = ensureAudio();
    if (!ctx || !pinkBuf || activeBeamNodes) return;
    const now = ctx.currentTime;

    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(0.001, now);
    outGain.gain.exponentialRampToValueAtTime(0.24, now + 0.09);
    outGain.connect(masterGain);

    const nodes = [];

    if (weaponType === 'cryo') {
      // Shimmering sub-zero ice crystal resonance + high-velocity nitrogen hiss
      [587.33, 880, 1318.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        og.gain.value = 0.045 / (idx + 1);
        osc.connect(og).connect(outGain);
        osc.start(now);
        nodes.push(osc);
      });
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = whiteBuf;
      nSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2600;
      bp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.value = 0.16;
      nSrc.connect(bp).connect(ng).connect(outGain);
      nSrc.start(now);
      nodes.push(nSrc);
    } else {
      // Orbital Plasma Laser / Solar Nova deep ion hum + crackling plasma hiss
      const baseHz = weaponType === 'solar' ? 54 : 88;
      const o1 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.value = baseHz;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = weaponType === 'solar' ? 420 : 680;
      const g1 = ctx.createGain();
      g1.gain.value = 0.24;
      o1.connect(lp).connect(g1).connect(outGain);
      o1.start(now);
      nodes.push(o1);

      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = baseHz * 0.5;
      const g2 = ctx.createGain();
      g2.gain.value = 0.28;
      o2.connect(g2).connect(outGain);
      o2.start(now);
      nodes.push(o2);

      const nSrc = ctx.createBufferSource();
      nSrc.buffer = pinkBuf;
      nSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = weaponType === 'solar' ? 920 : 1650;
      bp.Q.value = 1.1;
      const ng = ctx.createGain();
      ng.gain.value = 0.28;
      nSrc.connect(bp).connect(ng).connect(outGain);
      nSrc.start(now);
      nodes.push(nSrc);
    }

    activeBeamNodes = { nodes, outGain };
  }

  function stopBeamLoop() {
    if (!activeBeamNodes || !audioCtx) {
      activeBeamNodes = null;
      return;
    }
    const { nodes, outGain } = activeBeamNodes;
    activeBeamNodes = null;
    try {
      const now = audioCtx.currentTime;
      outGain.gain.cancelScheduledValues(now);
      outGain.gain.setValueAtTime(Math.max(0.001, outGain.gain.value), now);
      outGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      setTimeout(() => {
        nodes.forEach((n) => {
          try { n.stop(); } catch (_) {}
          try { n.disconnect(); } catch (_) {}
        });
        try { outGain.disconnect(); } catch (_) {}
      }, 110);
    } catch (_) {}
  }

  function playBeamPulse(weaponType = 'laser') {
    const ctx = ensureAudio();
    if (!ctx || !whiteBuf) return;
    startBeamLoop(weaponType);
    setTimeout(() => stopBeamLoop(), weaponType === 'solar' ? 880 : 620);
  }

  function playImpactSfx(energyMt, isAirburst = false, weaponType = 'asteroid', isOcean = false) {
    const ctx = ensureAudio();
    if (!ctx || !pinkBuf || !whiteBuf) return;
    const opts = readOpts();
    const now = ctx.currentTime;
    const logE = Math.max(0, Math.log10(Math.max(1e-3, energyMt)) + 3);
    const mag = clamp01(logE / 12.0);
    const dur = isAirburst ? (0.55 + mag * 0.7) : (0.95 + mag * 2.1);

    // 1) Chest-Thumping Sub-Bass Planetary Seismic Impact Drop
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = weaponType === 'blackhole' ? 'sawtooth' : 'sine';
    const fStart = weaponType === 'blackhole' ? 145 : (isAirburst ? (210 - mag * 55) : (125 - mag * 50));
    const fEnd = weaponType === 'blackhole' ? 18 : (isAirburst ? 34 : 18);
    subOsc.frequency.setValueAtTime(Math.max(40, fStart), now);
    subOsc.frequency.exponentialRampToValueAtTime(fEnd, now + dur);

    const subAmp = (0.22 + mag * 0.34) * opts.bassBoost;
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.exponentialRampToValueAtTime(Math.min(0.85, subAmp), now + 0.014);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (weaponType === 'blackhole') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(320, now);
      lp.frequency.exponentialRampToValueAtTime(45, now + dur);
      subOsc.connect(lp).connect(subGain).connect(masterGain);
    } else {
      subOsc.connect(subGain).connect(masterGain);
    }
    subOsc.start(now);
    subOsc.stop(now + dur + 0.05);

    // 2) Supersonic Shockwave Transient Snap & Lithosphere Fracture Crack
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = whiteBuf;
    const crackBp = ctx.createBiquadFilter();
    crackBp.type = 'bandpass';
    crackBp.Q.value = 0.85;
    crackBp.frequency.setValueAtTime(isAirburst ? 2900 : 1950, now);
    crackBp.frequency.exponentialRampToValueAtTime(190, now + 0.38);
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.18 + mag * 0.24, now);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    crackSrc.connect(crackBp).connect(crackGain).connect(masterGain);
    crackSrc.start(now, Math.random() * 0.5, 0.45);

    // 3) Deep Sustaining Ejecta Roar & Shock Rumble Tail
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = pinkBuf;
    const roarLp = ctx.createBiquadFilter();
    roarLp.type = 'lowpass';
    roarLp.frequency.setValueAtTime(isAirburst ? 2400 : (1150 + mag * 1400), now);
    roarLp.frequency.exponentialRampToValueAtTime(70, now + dur);
    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.001, now);
    roarGain.gain.exponentialRampToValueAtTime(0.20 + mag * 0.28, now + 0.03);
    roarGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    roarSrc.connect(roarLp).connect(roarGain).connect(masterGain);
    roarSrc.start(now, Math.random() * 0.3, Math.min(2.7, dur));

    // 4) Hydrothermal Boiling Ocean Steam Hiss
    if (isOcean && !isAirburst) {
      const steamSrc = ctx.createBufferSource();
      steamSrc.buffer = whiteBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(3800, now + 0.04);
      hp.frequency.exponentialRampToValueAtTime(1400, now + 1.2);
      hp.Q.value = 0.9;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.001, now + 0.04);
      sg.gain.exponentialRampToValueAtTime(0.08 + mag * 0.09, now + 0.14);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
      steamSrc.connect(hp).connect(sg).connect(masterGain);
      steamSrc.start(now + 0.04, 0.2, 1.35);
    }
  }

  return {
    ensureAudio,
    playUiClick,
    playUnlockChime,
    playLaunchWhoosh,
    startBeamLoop,
    stopBeamLoop,
    playBeamPulse,
    playImpactSfx
  };
}
