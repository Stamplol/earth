import * as THREE from 'three';
import { SimplexNoise3D, clamp01, smoothstep, yieldFrame } from '../core/math.js';

function sampleBilinearGrid(grid, w, h, u, vCanvas) {
  const fx = ((u % 1) + 1) % 1 * w;
  const x0 = Math.floor(fx) % w;
  const x1 = (x0 + 1) % w;
  const tx = fx - Math.floor(fx);

  const fy = Math.max(0, Math.min(h - 1, vCanvas * (h - 1)));
  const y0 = Math.floor(fy);
  const y1 = Math.min(h - 1, y0 + 1);
  const ty = fy - y0;

  const r0 = y0 * w;
  const r1 = y1 * w;
  return (grid[r0 + x0] * (1 - tx) + grid[r0 + x1] * tx) * (1 - ty) +
         (grid[r1 + x0] * (1 - tx) + grid[r1 + x1] * tx) * ty;
}

function makeCanvasTex(canvas, srgb = true, repeatX = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export async function generateCloudAndSkyMaps(onProgress, aridGrid, aridW, aridH, waterMask, maskW, maskH) {
  const noiseA = new SimplexNoise3D(4217);
  const noiseB = new SimplexNoise3D(9831);
  const noiseCloud = new SimplexNoise3D(6143);

  onProgress(74, 'กำลังจำลองระบบเมฆและกระแสลมกรดแบบดาวเทียม...');
  await yieldFrame();

  const cW = 2048, cH = 1024;
  const cloudCanvas = new OffscreenCanvas(cW, cH);
  const cloudCtx = cloudCanvas.getContext('2d');
  const cloudImg = cloudCtx.createImageData(cW, cH);
  const cData = cloudImg.data;

  const lonLUT = new Float32Array(cW);
  const cosPhiLUT = new Float32Array(cW);
  const sinPhiLUT = new Float32Array(cW);
  for (let x = 0; x < cW; x++) {
    const u = x / cW;
    lonLUT[x] = u * 360 - 180;
    const phi = u * Math.PI * 2;
    cosPhiLUT[x] = -Math.cos(phi);
    sinPhiLUT[x] = Math.sin(phi);
  }

  const eddyDefs = [
    [-40,  55, 29.0, 0.76, -1],
    [-146, 51, 31.0, 0.78, -1],
    [154,  43, 27.0, 0.72, -1],
    [-18,  39, 21.0, 0.56, -1],
    [-92, -52, 30.0, 0.78,  1],
    [-16, -50, 30.0, 0.76,  1],
    [ 68, -48, 29.0, 0.74,  1],
    [144, -49, 27.0, 0.72,  1],
    [118,  18, 17.0, 0.52, -1]
  ];

  const eddies = eddyDefs.map(([lonD, latD, radD, weight, spin]) => {
    const la = (latD * Math.PI) / 180;
    const lo = ((lonD + 180) / 360) * Math.PI * 2;
    const ca = Math.cos(la);
    return {
      cx: -Math.cos(lo) * ca,
      cy: Math.sin(la),
      cz: Math.sin(lo) * ca,
      cosThresh: Math.cos((radD * Math.PI) / 180),
      invRange: 1.0 / (1.0 - Math.cos((radD * Math.PI) / 180)),
      weight,
      spin
    };
  });

  const cChunk = 128;
  for (let yStart = 0; yStart < cH; yStart += cChunk) {
    const yEnd = Math.min(cH, yStart + cChunk);
    for (let y = yStart; y < yEnd; y++) {
      const vC = y / (cH - 1);
      const theta = vC * Math.PI;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const lat = 90 - vC * 180;
      const absLat = Math.abs(lat);

      const midLatBelt = Math.exp(-((absLat - 48.0) ** 2) / 220.0);
      const tradeBelt  = Math.exp(-((absLat - 16.5) ** 2) / 135.0);
      const subtropDry = Math.exp(-((absLat - 25.0) ** 2) / 78.0);
      const polarDeck  = smoothstep(67, 85, absLat) * 0.24;
      const hemiSign   = lat >= 0 ? 1.0 : -1.0;

      const my = Math.min(maskH - 1, Math.floor(vC * (maskH - 1))) * maskW;

      for (let x = 0; x < cW; x++) {
        const u = x / cW;
        const lon = lonLUT[x];
        const lonRad = (lon * Math.PI) / 180;
        const sx = cosPhiLUT[x] * sinT;
        const sy = cosT;
        const sz = sinPhiLUT[x] * sinT;

        const jetLat = 47.0 + Math.sin(lonRad * 4.0 + 0.5) * 6.8 + Math.cos(lonRad * 7.0 - 1.2) * 3.0;
        const itczLat = 3.2 + Math.sin(lonRad * 2.0 + 0.3) * 5.0 + Math.cos(lonRad * 5.0 - 0.7) * 2.1;
        const itczBand = Math.exp(-((lat - itczLat) ** 2) / 48.0);
        const frontalBelt = Math.exp(-((absLat - jetLat) ** 2) / 160.0);

        const scCal = Math.exp(-(((lon + 125) ** 2) / 145 + ((lat - 24) ** 2) / 60));
        const scPer = Math.exp(-(((lon + 84) ** 2) / 145 + ((lat + 15) ** 2) / 62));
        const scNam = Math.exp(-(((lon - 6) ** 2) / 115 + ((lat + 20) ** 2) / 56));
        const scCan = Math.exp(-(((lon + 22) ** 2) / 95 + ((lat - 24) ** 2) / 48));
        const stratDeck = Math.max(scCal, scPer, scNam, scCan) * 0.48;

        const aridHere = sampleBilinearGrid(aridGrid, aridW, aridH, u, vC);
        const drySuppr = clamp01(1.0 - aridHere * 0.85 - subtropDry * 0.34 + itczBand * 0.36 + stratDeck * 0.42);

        const c1 = noiseCloud.fbm(sx * 2.1 + 3.1, sy * 2.1 - 1.4, sz * 2.1, 2);
        const c2 = noiseCloud.fbm(sx * 2.1 - 2.3, sy * 2.1 + 4.2, sz * 2.1 + 1.7, 2);
        const c3 = noiseCloud.fbm(sx * 2.1 + 0.8, sy * 2.1 + 2.1, sz * 2.1 - 3.6, 2);

        const shear = midLatBelt * hemiSign * 0.21;
        let eddyBoost = 0.0;
        let commaArm = 0.0;
        let ax = sx + c1 * 0.34 + sz * shear;
        let ay = sy + c2 * 0.27;
        let az = sz + c3 * 0.34 - sx * shear;

        for (let k = 0; k < eddies.length; k++) {
          const ed = eddies[k];
          const d = sx * ed.cx + sy * ed.cy + sz * ed.cz;
          if (d <= ed.cosThresh) continue;
          const t = (d - ed.cosThresh) * ed.invRange;
          const smoothT = t * t * (3.0 - 2.0 * t);
          const eyeHole = smoothstep(0.94, 0.72, t);
          const twistAmt = (smoothT * 0.62 + t * 0.16) * ed.spin * ed.weight;
          const kx = ed.cy * sz - ed.cz * sy;
          const ky = ed.cz * sx - ed.cx * sz;
          const kz = ed.cx * sy - ed.cy * sx;
          ax += kx * twistAmt + (ed.cx - sx) * smoothT * 0.14;
          ay += ky * twistAmt + (ed.cy - sy) * smoothT * 0.14;
          az += kz * twistAmt + (ed.cz - sz) * smoothT * 0.14;
          eddyBoost = Math.max(eddyBoost, smoothT * 0.34 * ed.weight);
          commaArm = Math.max(commaArm, smoothT * (0.45 + 0.55 * eyeHole) * ed.weight);
        }

        const zonalFactor = 1.0 + midLatBelt * 0.42;
        const fx = ax * (2.75 / zonalFactor);
        const fy = ay * 2.95;
        const fz = az * (2.75 / zonalFactor);
        const synoptic = noiseCloud.fbm(fx, fy, fz, 3) * 0.5 + 0.5;

        const macroDensity = (synoptic * (0.46 + frontalBelt * 0.52 + itczBand * 0.50 + polarDeck) + eddyBoost * 0.85 + stratDeck * 0.82) * drySuppr;

        let alpha = 0.0;
        let topHeight = 0.0;
        let cirrusVeil = 0.0;
        let cumulusCells = 0.0;

        if (macroDensity > 0.25) {
          const wisps = noiseA.fbm(fx * 2.1 + c1 * 0.85, fy * 4.2 + c2 * 0.35, fz * 2.1 + c3 * 0.85, 3) * 0.5 + 0.5;
          const cumulus = noiseB.fbm(ax * 12.5 + c1 * 1.0, ay * 13.5 + c2 * 0.85, az * 12.5 + c3 * 1.0, 3) * 0.5 + 0.5;
          const micro = noiseCloud.noise(ax * 28.0, ay * 28.0, az * 28.0) * 0.5 + 0.5;

          const frontCore = smoothstep(0.45, 0.79, macroDensity * 0.80 + cumulus * 0.36 + commaArm * 0.12);
          const anvilPeak = smoothstep(0.60, 0.92, macroDensity * 0.66 + cumulus * 0.42 + itczBand * 0.18 + commaArm * 0.15);
          cirrusVeil = smoothstep(0.44, 0.88, wisps * 0.62 + macroDensity * 0.52);
          cumulusCells = clamp01(frontCore * (0.48 + 0.52 * micro) + stratDeck * cumulus);

          alpha = clamp01(Math.max(frontCore, cirrusVeil * 0.54) * (0.89 + 0.11 * micro));
          topHeight = clamp01(frontCore * 0.60 + anvilPeak * 0.40);
        } else if (tradeBelt > 0.12 && aridHere < 0.25) {
          const mx = Math.min(maskW - 1, Math.floor(u * maskW));
          if (waterMask[my + mx] === 1) {
            const tradePatch = noiseCloud.fbm(sx * 4.5 + c1 * 0.45, sy * 4.8, sz * 4.5 + c3 * 0.45, 2) * 0.5 + 0.5;
            if (tradePatch > 0.43) {
              const cells = noiseB.fbm(sx * 22.0 + c1 * 0.8, sy * 22.0, sz * 22.0 + c3 * 0.8, 3) * 0.5 + 0.5;
              const cum = smoothstep(0.54, 0.82, cells * 0.78 + tradePatch * 0.36) * (tradeBelt + stratDeck * 0.5);
              cumulusCells = clamp01(cum * 1.1);
              cirrusVeil = clamp01(cum * 0.16);
              alpha = clamp01(cum * 0.78);
              topHeight = clamp01(cum * 0.52);
            }
          }
        }

        const p4 = (y * cW + x) * 4;
        cData[p4]     = (topHeight * 255 + 0.5) | 0;
        cData[p4 + 1] = (cirrusVeil * 255 + 0.5) | 0;
        cData[p4 + 2] = (cumulusCells * 255 + 0.5) | 0;
        cData[p4 + 3] = (alpha * 244 + 0.5) | 0;
      }
    }
    const pct = 74 + Math.round((yEnd / cH) * 18);
    onProgress(pct, `กำลังสร้างชั้นเมฆและร่องพายุ (${Math.round((yEnd / cH) * 100)}%)...`);
    await yieldFrame();
  }
  cloudCtx.putImageData(cloudImg, 0, 0);

  onProgress(93, 'กำลังสร้างฉากหลังอวกาศลึกและแถบทางช้างเผือก...');
  await yieldFrame();

  const mwW = 512, mwH = 256;
  const mwCanvas = new OffscreenCanvas(mwW, mwH);
  const mwCtx = mwCanvas.getContext('2d');
  const mwImg = mwCtx.createImageData(mwW, mwH);
  const mwData = mwImg.data;

  for (let y = 0; y < mwH; y++) {
    const theta = (y / (mwH - 1)) * Math.PI;
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    for (let x = 0; x < mwW; x++) {
      const phi = (x / mwW) * 6.28318530718;
      const sx = -Math.cos(phi) * sinT;
      const sy = cosT;
      const sz = Math.sin(phi) * sinT;

      const galDist = Math.abs(sx * 0.42 + sy * 0.68 + sz * 0.60);
      const band = Math.exp(-(galDist * galDist) / 0.042);

      let intensity = 0;
      if (band > 0.02) {
        const neb = noiseB.fbm(sx * 4.5, sy * 4.5, sz * 4.5, 3) * 0.5 + 0.5;
        const dustRift = smoothstep(0.38, 0.65, noiseA.fbm(sx * 8.5 + 4.0, sy * 8.5, sz * 8.5, 2) * 0.5 + 0.5);
        intensity = band * (0.35 + 0.65 * neb) * (1.0 - 0.55 * dustRift * Math.exp(-(galDist * galDist) / 0.008));
      }

      const p4 = (y * mwW + x) * 4;
      mwData[p4]     = (clamp01(0.008 + intensity * 0.065) * 255) | 0;
      mwData[p4 + 1] = (clamp01(0.016 + intensity * 0.095) * 255) | 0;
      mwData[p4 + 2] = (clamp01(0.036 + intensity * 0.145) * 255) | 0;
      mwData[p4 + 3] = 255;
    }
  }
  mwCtx.putImageData(mwImg, 0, 0);

  return {
    cloudMap: makeCanvasTex(cloudCanvas, false, true),
    milkyWayMap: makeCanvasTex(mwCanvas, true, true)
  };
}
