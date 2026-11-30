import * as THREE from 'three';
import { SimplexNoise3D, clamp01, smoothstep, lerp } from '../core/math.js';

// 100% Procedural Offscreen Canvas Generator for Planets, Moon & Rings
const planetTextureCache = new Map();
export function getProceduralPlanetTextures(bodyId, highRes = true) {
  const key = `${bodyId}_${highRes ? 'hi' : 'lo'}`;
  if (planetTextureCache.has(key)) return planetTextureCache.get(key);

  const W = highRes ? 1024 : 512;
  const H = highRes ? 512 : 256;
  const noise1 = new SimplexNoise3D(101 + bodyId.charCodeAt(0) * 97 + bodyId.charCodeAt(bodyId.length - 1) * 31);
  const noise2 = new SimplexNoise3D(4099 + bodyId.length * 211);

  const albedoCanvas = new OffscreenCanvas(W, H);
  const ctx = albedoCanvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const data = img.data;

  const bumpCanvas = new OffscreenCanvas(W, H);
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(W, H);
  const bData = bImg.data;

  let cloudCanvas = null, cCtx = null, cImg = null, cData = null;
  if (bodyId === 'venus') {
    cloudCanvas = new OffscreenCanvas(W, H);
    cCtx = cloudCanvas.getContext('2d');
    cImg = cCtx.createImageData(W, H);
    cData = cImg.data;
  }

  // Deterministic impact crater seeds for rocky cratered worlds (Mercury, Moon, Mars Highlands)
  let craters = [];
  if (bodyId === 'mercury' || bodyId === 'moon' || bodyId === 'mars') {
    const cCount = bodyId === 'mars' ? 42 : 75;
    let cs = bodyId === 'mercury' ? 8821 : (bodyId === 'moon' ? 4419 : 7193);
    const rnd = () => {
      cs = (Math.imul(1664525, cs) + 1013904223) >>> 0;
      return cs / 4294967296;
    };
    for (let i = 0; i < cCount; i++) {
      const u = rnd() * 2 - 1;
      const phi = rnd() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const minY = bodyId === 'mars' ? -0.95 : -1.0;
      const maxY = bodyId === 'mars' ? 0.15 : 1.0; // Mars southern cratered highlands
      const cy = minY + rnd() * (maxY - minY);
      const sc = Math.sqrt(Math.max(0, 1 - cy * cy));
      craters.push({
        x: sc * Math.cos(phi),
        y: cy,
        z: sc * Math.sin(phi),
        r: 0.04 + Math.pow(rnd(), 2.2) * 0.19,
        ray: rnd() > 0.76
      });
    }
  }

  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    const theta = v * Math.PI;
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    const lat = 90 - v * 180;
    const absLat = Math.abs(lat);

    for (let x = 0; x < W; x++) {
      const u = x / W;
      const phi = u * 6.28318530718;
      const sx = -Math.cos(phi) * sinT;
      const sy = cosT;
      const sz = Math.sin(phi) * sinT;

      const p4 = (y * W + x) * 4;
      let r = 128, g = 128, b = 128, hVal = 0.5;

      if (bodyId === 'mercury' || bodyId === 'moon') {
        const baseFbm = noise1.fbm(sx * 3.8, sy * 3.8, sz * 3.8, 4) * 0.5 + 0.5;
        const micro = noise2.fbm(sx * 19.0, sy * 19.0, sz * 19.0, 3) * 0.5 + 0.5;
        let cratDisp = 0, rayAdd = 0;
        for (let k = 0; k < craters.length; k++) {
          const c = craters[k];
          const dx = sx - c.x, dy = sy - c.y, dz = sz - c.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < c.r * c.r * 2.5) {
            const d = Math.sqrt(d2) / c.r;
            if (d < 1.0) {
              cratDisp -= (1.0 - d * d) * 0.42;
            } else {
              const rim = Math.exp(-((d - 1.04) * (d - 1.04)) / 0.025);
              cratDisp += rim * 0.28;
              if (c.ray && d < 1.55) {
                const ang = Math.atan2(dy, dx + dz * 0.5);
                rayAdd += Math.max(0, Math.sin(ang * 7.0 + k)) * (1.55 - d) * 0.14;
              }
            }
          }
        }
        if (bodyId === 'mercury') {
          const caloris = Math.exp(-(((sx - 0.55) ** 2 + (sy - 0.45) ** 2 + (sz + 0.65) ** 2) / 0.14)) * 0.25;
          hVal = clamp01(0.5 + (baseFbm - 0.5) * 0.35 + (micro - 0.5) * 0.2 + cratDisp + caloris);
          const tone = 82 + hVal * 95 + rayAdd * 120;
          r = tone * 1.03; g = tone * 0.99; b = tone * 0.93;
        } else {
          // Moon: dark basaltic Maria vs bright anorthositic Highlands
          const mare = smoothstep(0.42, 0.58, baseFbm + sx * 0.14);
          hVal = clamp01(0.55 - mare * 0.28 + (micro - 0.5) * 0.18 + cratDisp);
          const baseTone = lerp(175, 78, mare) + (micro - 0.5) * 28 + rayAdd * 115;
          r = baseTone * 1.01; g = baseTone; b = baseTone * 0.98;
        }
      } else if (bodyId === 'venus') {
        // Radar rocky topography below sulfuric clouds
        const cont = noise1.fbm(sx * 2.6, sy * 2.6, sz * 2.6, 4) * 0.5 + 0.5;
        const lava = noise2.ridgedFbm(sx * 9.0, sy * 9.0, sz * 9.0, 3);
        const maxwell = Math.exp(-((lat - 63) ** 2 / 80 + ((u * 360 - 183) ** 2) / 140)) * 0.4;
        hVal = clamp01(cont * 0.72 + lava * 0.28 + maxwell);
        r = lerp(92, 208, hVal);
        g = lerp(52, 146, hVal);
        b = lerp(24, 72, hVal);

        // Super-rotating Y/V-chevron sulfuric acid H2SO4 cloud bands
        const vWave = Math.sin((u + Math.abs(sy) * 0.44 + noise1.fbm(sx * 2.4, sy * 2.4, sz * 2.4, 2) * 0.16) * 6.28318 * 1.0);
        const jet = Math.sin(sy * 13.5 + noise2.noise(sx * 3.0, sy * 6.0, sz * 3.0) * 1.6);
        const band = clamp01(0.62 + vWave * 0.16 + jet * 0.14 + noise2.fbm(sx * 7.5, sy * 10.0, sz * 7.5, 3) * 0.22);
        cData[p4]     = (lerp(208, 250, band)) | 0;
        cData[p4 + 1] = (lerp(178, 232, band)) | 0;
        cData[p4 + 2] = (lerp(122, 182, band)) | 0;
        cData[p4 + 3] = 248;
      } else if (bodyId === 'mars') {
        // Hematite rust plains, Syrtis Major / Acidalia dark basalt, Tharsis/Olympus, Valles Marineris, Polar Caps
        const terrain = noise1.fbm(sx * 3.1, sy * 3.1, sz * 3.1, 4) * 0.5 + 0.5;
        const detail = noise2.ridgedFbm(sx * 12.0, sy * 12.0, sz * 12.0, 3);
        let cratDisp = 0;
        for (let k = 0; k < craters.length; k++) {
          const c = craters[k];
          const dx = sx - c.x, dy = sy - c.y, dz = sz - c.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < c.r * c.r * 1.6) {
            const d = Math.sqrt(d2) / c.r;
            cratDisp += d < 1.0 ? -(1 - d * d) * 0.28 : Math.exp(-((d - 1.04) ** 2) / 0.025) * 0.2;
          }
        }
        const northLowlands = smoothstep(10, 48, lat) * 0.22;
        const valles = Math.exp(-(((lat + 13.0) ** 2) / 14.0 + ((u * 360 - 115) ** 2) / 360)) * 0.45;
        const tharsis = Math.exp(-(((lat - 6.0) ** 2) / 180 + ((u * 360 - 75) ** 2) / 280)) * 0.38;
        hVal = clamp01(0.46 + (terrain - 0.5) * 0.44 + (detail - 0.5) * 0.16 - northLowlands + tharsis - valles + cratDisp);

        const darkBasalt = clamp01(smoothstep(0.48, 0.24, terrain) * 0.85 + smoothstep(0.55, 0.28, detail) * 0.25);
        r = lerp(206, 98, darkBasalt) + (detail - 0.5) * 24;
        g = lerp(104, 60, darkBasalt) + (detail - 0.5) * 16;
        b = lerp(62, 46, darkBasalt) + (detail - 0.5) * 12;

        // Valles Marineris shadow rust
        r = lerp(r, 76, valles); g = lerp(g, 38, valles); b = lerp(b, 26, valles);

        // Real CO2/H2O polar ice caps
        const capNoise = noise2.noise(sx * 11, sy * 11, sz * 11) * 4.5;
        const polarCap = smoothstep(79.5, 84.5, absLat + capNoise);
        if (polarCap > 0.01) {
          r = lerp(r, 242, polarCap); g = lerp(g, 238, polarCap); b = lerp(b, 234, polarCap);
        }
      } else if (bodyId === 'jupiter') {
        // Zonal NH3 clouds + turbulent Kelvin-Helmholtz eddies + Great Red Spot (~22°S)
        const warp = noise1.fbm(sx * 6.5, sy * 16.0, sz * 6.5, 4) * 0.09;
        const yB = sy + warp * 0.72 + noise2.fbm(sx * 18.0, sy * 28.0, sz * 18.0, 2) * 0.025;
        const z1 = Math.sin(yB * 22.0);
        const z2 = Math.cos(yB * 38.0 + 0.8);
        const eqBelt = Math.exp(-((lat - 8) ** 2) / 36) + Math.exp(-((lat + 10) ** 2) / 36);
        const eqZone = Math.exp(-(lat * lat) / 28);

        // Cream/Ivory Zones <-> Cinnamon/Ochre Belts
        const beltMix = clamp01(0.48 + z1 * 0.34 + z2 * 0.16 + eqBelt * 0.32 - eqZone * 0.28);
        r = lerp(228, 152, beltMix);
        g = lerp(212, 108, beltMix);
        b = lerp(186, 76, beltMix);

        // Polar bluish-slate storm haze
        const polarSlate = smoothstep(55, 84, absLat);
        r = lerp(r, 118, polarSlate * 0.65);
        g = lerp(g, 116, polarSlate * 0.65);
        b = lerp(b, 124, polarSlate * 0.65);

        // Iconic Great Red Spot (-22 deg lat)
        const dLon = ((u - 0.56 + 1.5) % 1.0 - 0.5) * 360;
        const dLat = lat + 22.0;
        const grsEll = Math.sqrt((dLon / 16.0) ** 2 + (dLat / 8.5) ** 2);
        if (grsEll < 1.25) {
          const swirlAng = Math.atan2(dLat, dLon) + (1.25 - grsEll) * 3.5;
          const swirlT = 0.5 + 0.5 * Math.sin(swirlAng * 3.0 + grsEll * 9.0);
          const spotT = smoothstep(1.25, 0.25, grsEll);
          const sR = lerp(198, 224, swirlT), sG = lerp(74, 116, swirlT), sB = lerp(48, 72, swirlT);
          r = lerp(r, sR, spotT * 0.92);
          g = lerp(g, sG, spotT * 0.92);
          b = lerp(b, sB, spotT * 0.92);
        }
        hVal = 0.5 + (beltMix - 0.5) * 0.08;
      } else if (bodyId === 'saturn') {
        const warp = noise1.fbm(sx * 5.0, sy * 14.0, sz * 5.0, 3) * 0.045;
        const yB = sy + warp;
        const bands = 0.5 + 0.32 * Math.sin(yB * 28.0) + 0.14 * Math.cos(yB * 52.0);
        const fine = noise2.fbm(sx * 12.0, sy * 22.0, sz * 12.0, 2) * 0.08;
        const t = clamp01(bands + fine);
        r = lerp(236, 186, t);
        g = lerp(218, 162, t);
        b = lerp(176, 118, t);
        // North polar hexagonal teal-slate shadow
        const poleT = smoothstep(66, 86, lat);
        r = lerp(r, 128, poleT * 0.58);
        g = lerp(g, 146, poleT * 0.58);
        b = lerp(b, 152, poleT * 0.58);
        hVal = 0.5 + (t - 0.5) * 0.05;
      } else if (bodyId === 'uranus') {
        // Smooth cyan-aquamarine methane atmosphere with faint high-latitude polar collar
        const haze = noise1.fbm(sx * 4.5, sy * 10.0, sz * 4.5, 2) * 0.05;
        const latGrad = clamp01(0.5 + Math.sin((sy + haze) * 14.0) * 0.14);
        const polarHood = smoothstep(42, 78, lat);
        r = lerp(136, 162, latGrad);
        g = lerp(214, 232, latGrad);
        b = lerp(226, 238, latGrad);
        r = lerp(r, 198, polarHood * 0.42);
        g = lerp(g, 238, polarHood * 0.36);
        b = lerp(b, 240, polarHood * 0.30);
        hVal = 0.5;
      } else if (bodyId === 'neptune') {
        // Vivid cobalt-azure methane + wispy white methane-ice cirrus streaks
        const warp = noise1.fbm(sx * 5.2, sy * 14.0, sz * 5.2, 3) * 0.07;
        const yB = sy + warp;
        const bands = clamp01(0.5 + Math.sin(yB * 24.0) * 0.28 + Math.cos(yB * 44.0) * 0.12);
        r = lerp(42, 72, bands);
        g = lerp(88, 142, bands);
        b = lerp(206, 246, bands);
        // High-altitude bright methane cirrus streaks
        const cirrus = smoothstep(0.66, 0.88, noise2.noise(sx * 16.0, sy * 48.0, sz * 16.0));
        const cirBand = cirrus * (0.25 + 0.75 * smoothstep(55, 10, absLat));
        r = lerp(r, 224, cirBand * 0.75);
        g = lerp(g, 238, cirBand * 0.75);
        b = lerp(b, 255, cirBand * 0.75);
        // Great Dark Spot oval
        const dLon = ((u - 0.42 + 1.5) % 1.0 - 0.5) * 360;
        const gds = Math.sqrt((dLon / 14.0) ** 2 + ((lat + 20.0) / 7.0) ** 2);
        if (gds < 1.0) {
          const sT = smoothstep(1.0, 0.2, gds) * 0.72;
          r = lerp(r, 22, sT); g = lerp(g, 42, sT); b = lerp(b, 122, sT);
        }
        hVal = 0.5 + (bands - 0.5) * 0.06;
      }

      data[p4]     = r < 0 ? 0 : (r > 255 ? 255 : (r + 0.5) | 0);
      data[p4 + 1] = g < 0 ? 0 : (g > 255 ? 255 : (g + 0.5) | 0);
      data[p4 + 2] = b < 0 ? 0 : (b > 255 ? 255 : (b + 0.5) | 0);
      data[p4 + 3] = 255;

      const hb = (clamp01(hVal) * 255 + 0.5) | 0;
      bData[p4] = bData[p4 + 1] = bData[p4 + 2] = hb;
      bData[p4 + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  let cloudMap = null;
  if (cloudCanvas) {
    cCtx.putImageData(cImg, 0, 0);
    cloudMap = new THREE.CanvasTexture(cloudCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;
    cloudMap.anisotropy = 8;
  }

  const pack = { albedoMap, bumpMap, cloudMap };
  planetTextureCache.set(key, pack);
  return pack;
}

const ringTextureCache = new Map();
export function getProceduralRingTexture(planetId) {
  if (ringTextureCache.has(planetId)) return ringTextureCache.get(planetId);
  const W = 512, H = 4;
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;

  for (let x = 0; x < W; x++) {
    const t = x / (W - 1);
    let r = 210, g = 195, b = 168, alpha = 0;
    if (planetId === 'saturn') {
      // True radial zones: C Ring (0..0.22), B Ring (0.22..0.56), Cassini Division (0.56..0.64), A Ring (0.64..0.94), F Ring (0.97)
      const ripples = 0.85 + 0.15 * Math.sin(t * 210.0) * Math.cos(t * 74.0);
      if (t < 0.22) {
        alpha = smoothstep(0.0, 0.08, t) * 0.26 * ripples;
        r = 164; g = 152; b = 136;
      } else if (t < 0.56) {
        alpha = (0.72 + 0.20 * Math.sin((t - 0.22) * 38.0)) * ripples;
        r = 228; g = 210; b = 176;
      } else if (t < 0.64) {
        // Dark Cassini Division
        alpha = 0.04;
        r = 90; g = 86; b = 82;
      } else if (t < 0.94) {
        // Encke gap near t ~ 0.87
        const encke = 1.0 - Math.exp(-(((t - 0.87) / 0.008) ** 2)) * 0.92;
        alpha = 0.56 * ripples * encke * (1.0 - smoothstep(0.90, 0.94, t));
        r = 208; g = 194; b = 166;
      } else if (t > 0.962 && t < 0.985) {
        alpha = 0.24;
        r = 218; g = 205; b = 182;
      }
    } else if (planetId === 'uranus') {
      // Narrow icy dark-blue Epsilon & interior rings
      const rings = [0.22, 0.34, 0.48, 0.62, 0.74, 0.90];
      for (const rp of rings) {
        const w = rp > 0.85 ? 0.032 : 0.015;
        alpha = Math.max(alpha, Math.exp(-(((t - rp) / w) ** 2)) * (rp > 0.85 ? 0.52 : 0.28));
      }
      r = 156; g = 216; b = 228;
    }
    const aByte = (clamp01(alpha) * 255 + 0.5) | 0;
    for (let y = 0; y < H; y++) {
      const p4 = (y * W + x) * 4;
      d[p4] = r; d[p4 + 1] = g; d[p4 + 2] = b; d[p4 + 3] = aByte;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  ringTextureCache.set(planetId, tex);
  return tex;
}
