import * as THREE from 'three';
import { SimplexNoise3D, clamp01, smoothstep, lerp, yieldFrame } from '../core/math.js';
import { EARTH_VECTOR_ATLAS, OCEAN_TRENCHES } from '../data/earthVectorAtlas.js';
import { decodeScientificGeodata, sampleAlignedGrid } from '../data/scientificGeodata.js';

export function decodePoly(str, scale = 20) {
  const pts = [];
  let i = 0, len = str.length, x = 0, y = 0;
  while (i < len) {
    for (let k = 0; k < 2; k++) {
      let b, shift = 0, res = 0;
      do {
        b = str.charCodeAt(i++) - 63;
        res |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = (res & 1) ? ~(res >> 1) : (res >> 1);
      if (k === 0) x += d;
      else y += d;
    }
    pts.push([x / scale, y / scale]);
  }
  return pts;
}

export function drawAtlasRing(ctx, pts, w, h, xOffset = 0) {
  if (pts.length < 3) return;
  ctx.moveTo(((pts[0][0] + 180) / 360) * w + xOffset, ((90 - pts[0][1]) / 180) * h);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(((pts[i][0] + 180) / 360) * w + xOffset, ((90 - pts[i][1]) / 180) * h);
  }
  ctx.closePath();
}

export function rasterizeLayerChannel(w, h, list, opts = {}) {
  const { baseBg = '#000', fill = '#fff', blur = 0, hasHoles = false } = opts;
  const pad = blur > 0 ? Math.ceil(blur * 3) + 4 : 0;
  const tmp = new OffscreenCanvas(w + pad * 2, h);
  const tctx = tmp.getContext('2d');
  tctx.fillStyle = baseBg;
  tctx.fillRect(0, 0, w + pad * 2, h);

  const decoded = list.map((item) => hasHoles
    ? item.map((r) => decodePoly(r))
    : [decodePoly(item)]
  );

  const drawPass = (xOff) => {
    for (let i = 0; i < decoded.length; i++) {
      const rings = decoded[i];
      tctx.beginPath();
      for (let r = 0; r < rings.length; r++) {
        drawAtlasRing(tctx, rings[r], w, h, pad + xOff);
      }
      tctx.fill('evenodd');
    }
  };

  tctx.fillStyle = fill;
  drawPass(0);
  if (pad > 0) {
    drawPass(-w);
    drawPass(w);
  }

  if (blur <= 0) {
    return tctx.getImageData(pad, 0, w, h).data;
  }
  const out = new OffscreenCanvas(w, h);
  const octx = out.getContext('2d');
  octx.filter = `blur(${blur}px)`;
  octx.drawImage(tmp, -pad, 0);
  return octx.getImageData(0, 0, w, h).data;
}

export function combineMaxMasks(w, h, layers) {
  const buf = new Float32Array(w * h);
  for (let k = 0; k < layers.length; k++) {
    const { data, weight } = layers[k];
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
      const v = (data[p] / 255) * weight;
      if (v > buf[i]) buf[i] = v;
    }
  }
  return buf;
}

/**
 * Builds a fast O(W * H) signed Euclidean distance field on an equirectangular grid
 * from Natural Earth 50m coastlines + 72 lakes & Caspian hole, corrected for cos(lat).
 */
export function buildCoastlineSDF(width, height) {
  const maskCanvas = new OffscreenCanvas(width, height);
  const ctx = maskCanvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#fff';
  for (const s of EARTH_VECTOR_ATLAS.land) {
    ctx.beginPath();
    drawAtlasRing(ctx, decodePoly(s), width, height, 0);
    ctx.fill();
  }
  ctx.fillStyle = '#000';
  for (const s of EARTH_VECTOR_ATLAS.water) {
    ctx.beginPath();
    drawAtlasRing(ctx, decodePoly(s), width, height, 0);
    ctx.fill();
  }

  const img = ctx.getImageData(0, 0, width, height).data;
  const isLand = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    isLand[i] = img[i * 4] > 127 ? 1 : 0;
  }

  const INF = 1e6;
  const distLand = new Float32Array(width * height);
  const distSea = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    distLand[i] = isLand[i] ? INF : 0;
    distSea[i] = isLand[i] ? 0 : INF;
  }

  const relax = (arr) => {
    for (let y = 1; y < height - 1; y++) {
      const latRad = ((90 - (y / height) * 180) * Math.PI) / 180;
      const dx = Math.max(0.20, Math.cos(latRad));
      const diag = Math.hypot(dx, 1.0);
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const xm = x === 0 ? width - 1 : x - 1;
        const xp = x === width - 1 ? 0 : x + 1;
        let v = arr[row + x];
        v = Math.min(v, arr[row + xm] + dx);
        v = Math.min(v, arr[(y - 1) * width + x] + 1.0);
        v = Math.min(v, arr[(y - 1) * width + xm] + diag);
        v = Math.min(v, arr[(y - 1) * width + xp] + diag);
        arr[row + x] = v;
      }
    }
    for (let y = height - 2; y >= 1; y--) {
      const latRad = ((90 - (y / height) * 180) * Math.PI) / 180;
      const dx = Math.max(0.20, Math.cos(latRad));
      const diag = Math.hypot(dx, 1.0);
      const row = y * width;
      for (let x = width - 1; x >= 0; x--) {
        const xp = x === width - 1 ? 0 : x + 1;
        const xm = x === 0 ? width - 1 : x - 1;
        let v = arr[row + x];
        v = Math.min(v, arr[row + xp] + dx);
        v = Math.min(v, arr[(y + 1) * width + x] + 1.0);
        v = Math.min(v, arr[(y + 1) * width + xp] + diag);
        v = Math.min(v, arr[(y + 1) * width + xm] + diag);
        arr[row + x] = v;
      }
    }
  };

  relax(distLand);
  relax(distSea);

  const degPerPx = 180 / height;
  const sdf = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    sdf[i] = (distLand[i] - distSea[i]) * degPerPx;
  }
  return sdf;
}

export function sampleBilinearGrid(arr, w, h, u, vCanvas) {
  const fx = u * w;
  const fy = Math.min(h - 1.001, Math.max(0, vCanvas * (h - 1)));
  const x0 = Math.floor(fx) % w;
  const x1 = (x0 + 1) % w;
  const y0 = Math.floor(fy);
  const y1 = Math.min(h - 1, y0 + 1);
  const tx = fx - Math.floor(fx);
  const ty = fy - y0;
  const a = arr[y0 * w + x0];
  const b = arr[y0 * w + x1];
  const c = arr[y1 * w + x0];
  const d = arr[y1 * w + x1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

export function segmentDistDeg(lon, lat, lon1, lat1, lon2, lat2) {
  const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
  const dx = (lon2 - lon1) * cosLat;
  const dy = lat2 - lat1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot((lon - lon1) * cosLat, lat - lat1);
  let t = ((lon - lon1) * cosLat * dx + (lat - lat1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const px = lon1 + (lon2 - lon1) * t;
  const py = lat1 + (lat2 - lat1) * t;
  return Math.hypot((lon - px) * cosLat, lat - py);
}

export function buildTrenchField(w, h) {
  const trench = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const lat = 90 - (y / (h - 1)) * 180;
    for (let x = 0; x < w; x++) {
      const lon = (x / w) * 360 - 180;
      let tVal = 0;
      for (let i = 0; i < OCEAN_TRENCHES.length; i++) {
        const [a1, b1, a2, b2, widthDeg, val] = OCEAN_TRENCHES[i];
        const d = segmentDistDeg(lon, lat, a1, b1, a2, b2);
        if (d < widthDeg * 1.6) {
          tVal += Math.exp(-(d * d) / (2 * (widthDeg * 0.42) ** 2)) * val;
        }
      }
      trench[y * w + x] = tVal;
    }
  }
  return trench;
}

export async function generateAllProceduralTextures(onProgress) {
  const noiseA = new SimplexNoise3D(4217);
  const noiseB = new SimplexNoise3D(9831);
  const noiseCity = new SimplexNoise3D(7713);
  const noiseCloud = new SimplexNoise3D(6143);

  onProgress(5, 'กำลังถอดรหัสข้อมูลจริง NOAA ETOPO1 & CRUST1.0...');
  const sciGrids = await decodeScientificGeodata();
  const sgW = sciGrids.w, sgH = sciGrids.h;
  await yieldFrame();

  const sdfW = 1536, sdfH = 768;
  const sdf = buildCoastlineSDF(sdfW, sdfH);

  const mW = 1024, mH = 512;
  const b200Raw  = rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.bathy200,  { baseBg: '#fff', fill: '#000', blur: 2.2, hasHoles: true });
  const b1000Raw = rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.bathy1000, { baseBg: '#fff', fill: '#000', blur: 3.5, hasHoles: true });
  const b3000Raw = rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.bathy3000, { baseBg: '#fff', fill: '#000', blur: 4.5, hasHoles: true });
  const shelf200  = new Float32Array(mW * mH);
  const slope1000 = new Float32Array(mW * mH);
  const ridge3000 = new Float32Array(mW * mH);
  for (let i = 0, p = 0; i < mW * mH; i++, p += 4) {
    shelf200[i]  = b200Raw[p] / 255;
    slope1000[i] = b1000Raw[p] / 255;
    ridge3000[i] = b3000Raw[p] / 255;
  }
  const trenchField = buildTrenchField(512, 256);

  // Physiographic relief, glaciation & organic climate biome masks
  const mtnField = combineMaxMasks(mW, mH, [
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.mtn1, { blur: 2.6 }), weight: 1.00 },
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.mtn2, { blur: 3.4 }), weight: 0.76 },
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.mtn3, { blur: 4.2 }), weight: 0.50 },
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.plat, { blur: 6.5 }), weight: 0.30 }
  ]);
  const iceData = combineMaxMasks(mW, mH, [
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.ice, { blur: 1.4 }), weight: 1.00 },
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.shelves, { blur: 1.2 }), weight: 0.92 }
  ]);
  const drockMask = combineMaxMasks(mW, mH, [
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.drock, { blur: 2.2 }), weight: 1.0 }
  ]);
  // Soft wide blurs prevent round circle desert edges and blend organically with climate rainshadow fields
  const aridMask = combineMaxMasks(mW, mH, [
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.hyper, { blur: 8.5 }), weight: 1.00 },
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.semi,  { blur: 10.5 }), weight: 0.64 }
  ]);
  const wetMask = combineMaxMasks(mW, mH, [
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.twet, { blur: 7.5 }), weight: 1.00 },
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.fert, { blur: 8.5 }), weight: 0.65 }
  ]);
  const tundraMask = combineMaxMasks(mW, mH, [
    { data: rasterizeLayerChannel(mW, mH, EARTH_VECTOR_ATLAS.tundra, { blur: 8.0 }), weight: 1.0 }
  ]);

  onProgress(16, 'กำลังสร้างพื้นผิวภูมิประเทศ 2048×1024 ไบโอม และแสงไฟเมือง...');
  await yieldFrame();

  const W = 2048, H = 1024;
  const albedoCanvas = new OffscreenCanvas(W, H);
  const albedoCtx = albedoCanvas.getContext('2d');
  const albedoImg = albedoCtx.createImageData(W, H);
  const albedoData = albedoImg.data;

  const roughCanvas = new OffscreenCanvas(W, H);
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(W, H);
  const roughData = roughImg.data;

  const cityCanvas = new OffscreenCanvas(W, H);
  const cityCtx = cityCanvas.getContext('2d');
  const cityImg = cityCtx.createImageData(W, H);
  const cityData = cityImg.data;

  const heightField = new Float32Array(W * H);
  const normalHeightField = new Float32Array(W * H);

  const crustDepthCanvas = new OffscreenCanvas(512, 256);
  const crustDepthCtx = crustDepthCanvas.getContext('2d');
  const crustDepthImg = crustDepthCtx.createImageData(512, 256);
  const crustDepthData = crustDepthImg.data;

  const cosPhiLUT = new Float32Array(W);
  const sinPhiLUT = new Float32Array(W);
  const lonLUT = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const u = x / W;
    const phi = u * 6.28318530718;
    cosPhiLUT[x] = -Math.cos(phi);
    sinPhiLUT[x] = Math.sin(phi);
    lonLUT[x] = u * 360 - 180;
  }

  const chunkSize = 128;
  for (let yStart = 0; yStart < H; yStart += chunkSize) {
    const yEnd = Math.min(H, yStart + chunkSize);
    for (let y = yStart; y < yEnd; y++) {
      const vCanvas = y / (H - 1);
      const theta = vCanvas * Math.PI;
      const sinTheta = Math.sin(theta);
      const cosTheta = Math.cos(theta);
      const lat = 90 - vCanvas * 180;
      const absLat = Math.abs(lat);

      const eqWetBelt = Math.exp(-(lat * lat) / 115.0);
      const boreBelt = smoothstep(49, 64, absLat) * (1 - smoothstep(66, 76, absLat));
      const polarChill = smoothstep(60, 74, absLat);
      const latHab = smoothstep(63, 48, absLat);
      const rowOffset = y * W;

      for (let x = 0; x < W; x++) {
        const u = x / W;
        const lon = lonLUT[x];
        const sx = cosPhiLUT[x] * sinTheta;
        const sy = cosTheta;
        const sz = sinPhiLUT[x] * sinTheta;

        const baseSdf = sampleBilinearGrid(sdf, sdfW, sdfH, u, vCanvas);
        const iceVal = sampleBilinearGrid(iceData, mW, mH, u, vCanvas);

        let elevation = 0;
        let r = 6, g = 24, b = 58;
        let roughness = 0.34;
        let cityGlow = 0;
        let isLandFinal = false;
        let seaIceMask = 0;

        const etopoKm = sampleAlignedGrid(sciGrids.elevKm, sgW, sgH, u, vCanvas);
        const etopoMohoKm = sampleAlignedGrid(sciGrids.mohoKm, sgW, sgH, u, vCanvas);

        if (baseSdf < -2.2 && iceVal < 0.08) {
          // Open Ocean: Blend genuine NOAA ETOPO1 Bathymetry (mid-ocean ridges, seamounts, abyssal plains)
          // with high-res Natural Earth shelves (-200m/-1000m/-3000m) + Subduction Trenches
          const seaDist = -baseSdf;
          const s200  = sampleBilinearGrid(shelf200,  mW, mH, u, vCanvas);
          const s1000 = sampleBilinearGrid(slope1000, mW, mH, u, vCanvas);
          const s3000 = sampleBilinearGrid(ridge3000, mW, mH, u, vCanvas);
          const trRaw = sampleBilinearGrid(trenchField, 512, 256, u, vCanvas);
          const seaFloorDetail = (noiseB.ridgedFbm(sx * 16.0, sy * 16.0, sz * 16.0, 2) - 0.35) * 0.14;
          const etopoOceanNorm = clamp01((Math.min(-0.05, etopoKm) + 6.4) / 6.35);

          elevation = -0.62 + etopoOceanNorm * 0.42 + (s200 * 0.25 + s1000 * 0.15 + trRaw * 0.32 + seaFloorDetail) * 0.26;

          // Deep abyssal plain -> mid-ocean ridge crest (e.g. Mid-Atlantic Ridge, East Pacific Rise)
          r = lerp(4, 15, etopoOceanNorm);
          g = lerp(16, 49, etopoOceanNorm);
          b = lerp(44, 102, etopoOceanNorm);

          const rdgT = smoothstep(0.10, 0.95, s3000);
          r += (13 - r) * rdgT * 0.45; g += (44 - g) * rdgT * 0.45; b += (94 - b) * rdgT * 0.45;
          const slpT = smoothstep(0.08, 0.95, s1000);
          r += (14 - r) * slpT; g += (62 - g) * slpT; b += (120 - b) * slpT;
          const shfT = smoothstep(0.08, 0.92, s200) * smoothstep(10.0, 0.5, seaDist);
          r += (28 - r) * shfT; g += (126 - g) * shfT; b += (154 - b) * shfT;

          // Ultra-deep trenches (ETOPO1 < -6.2 km or vector subduction arc)
          const etopoTrench = smoothstep(-5.5, -8.2, etopoKm);
          const trT = clamp01(Math.max(-trRaw * 1.35, etopoTrench * 0.95));
          if (trT > 0.02) {
            r += (2 - r) * trT; g += (9 - g) * trT; b += (28 - b) * trT;
          }
          const abyssNoise = seaFloorDetail * 0.45;

          if (absLat > 64) {
            const seaIceNoise = noiseA.fbm(sx * 12.0, sy * 12.0, sz * 12.0, 2) * 3.5;
            const seaIce = Math.max(
              smoothstep(75.5, 83.0, lat + seaIceNoise),
              smoothstep(-66.5, -73.0, lat + seaIceNoise)
            );
            seaIceMask = seaIce;
            if (seaIce > 0.01) {
              const sT = seaIce * 0.92;
              r += (232 - r) * sT; g += (242 - g) * sT; b += (250 - b) * sT;
              roughness = lerp(0.43, 0.52, seaIce);
            } else {
              roughness = 0.43 + abyssNoise * 0.12;
            }
          } else {
            roughness = 0.43 + abyssNoise * 0.12;
          }
        } else {
          // Micro-coastline fractal detail (±0.22 deg) preserves 50m Earth capes/fjords/islands crisply
          const wx = noiseA.fbm(sx * 4.2, sy * 4.2, sz * 4.2, 2);
          const wy = noiseB.fbm(sx * 4.2 + 7.1, sy * 4.2 + 3.4, sz * 4.2, 2);
          const coastDetail = noiseA.fbm(sx * 24.0 + wx * 0.7, sy * 24.0 + wy * 0.7, sz * 24.0, 3);
          const fineDetail = noiseB.noise(sx * 54.0, sy * 54.0, sz * 54.0);

          const coastMask = smoothstep(2.2, 0.0, Math.abs(baseSdf));
          const coastPerturbed = baseSdf + (coastDetail * 0.17 + fineDetail * 0.06) * (0.35 + 0.65 * coastMask);

          const onIceShelf = (lat < -65 && iceVal > 0.35);

          if (coastPerturbed > 0 || onIceShelf) {
            isLandFinal = coastPerturbed > 0;
            const etopoIceKm = sampleAlignedGrid(sciGrids.iceKm, sgW, sgH, u, vCanvas);
            const mtnRaw = sampleBilinearGrid(mtnField, mW, mH, u, vCanvas);
            const inland = smoothstep(0.0, 6.0, Math.max(0, coastPerturbed));

            const ridgeNoise = noiseA.ridgedFbm(sx * 15.0 + wx * 0.6, sy * 15.0 + wy * 0.6, sz * 15.0, 3);
            const hills = Math.max(0, noiseB.fbm(sx * 9.0, sy * 9.0, sz * 9.0, 3) * 0.5 + 0.5);
            const realAltNorm = clamp01(Math.max(0.0, etopoKm) / 5.4);
            const tectonicBoost = Math.max(mtnRaw * 0.92, realAltNorm * 0.88) * (0.45 + 0.65 * ridgeNoise);
            elevation = onIceShelf && !isLandFinal
              ? 0.06 + hills * 0.02
              : Math.min(1.0, 0.035 + realAltNorm * 0.46 + inland * 0.07 + hills * 0.09 * inland + tectonicBoost * 0.54 + fineDetail * 0.015);

            // Strong domain warp + organic climate rainshadow fields prevent sharp circle desert artifacts
            const uw = (u + wx * 0.012 + wy * 0.004 + 1.0) % 1.0;
            const vw = clamp01(vCanvas + wy * 0.018 - wx * 0.006);
            const aridVec  = sampleBilinearGrid(aridMask,   mW, mH, uw, vw);
            const wetVal   = sampleBilinearGrid(wetMask,    mW, mH, uw, vw);
            const drockVal = sampleBilinearGrid(drockMask,  mW, mH, uw, vw);
            const tunVal   = sampleBilinearGrid(tundraMask, mW, mH, uw, vw);

            // Regional Continental Interior Rainshadows (Iran/Levant, Central Asian Steppe, Oz Interior, SW NA)
            // Bridges gaps smoothly between named Natural Earth desert polygons!
            const latW = lat + wx * 4.5;
            const lonW = lon + wy * 5.0;
            const iranBelt = smoothstep(34, 42, lonW) * (1 - smoothstep(64, 71, lonW)) * smoothstep(23, 28, latW) * (1 - smoothstep(37, 42, latW)) * 0.68;
            const asiaSteppeBelt = smoothstep(45, 56, lonW) * (1 - smoothstep(108, 118, lonW)) * smoothstep(35, 40, latW) * (1 - smoothstep(48, 53, latW)) * 0.56;
            const ozAridCore = smoothstep(115, 121, lonW) * (1 - smoothstep(138, 144, lonW)) * smoothstep(-32, -27, latW) * (1 - smoothstep(-21, -16, latW)) * 0.82;
            const hornArid = smoothstep(40, 44, lonW) * (1 - smoothstep(50, 52, lonW)) * smoothstep(1, 5, latW) * (1 - smoothstep(12, 16, latW)) * 0.54;
            const aridVal = Math.max(aridVec, iranBelt, asiaSteppeBelt, ozAridCore, hornArid);

            // Narrow fertile Nile River Valley thread & Mediterranean Delta cutting across Sahara/Egypt
            const nileLon = 31.2 + Math.sin((lat - 20) * 0.45) * 0.45;
            const nileStrip = smoothstep(0.45, 0.08, Math.abs(lon - nileLon)) * smoothstep(14, 18, lat) * (1 - smoothstep(30.6, 31.5, lat));
            const nileDelta = Math.exp(-(((lon - 31.1) ** 2) / 1.1 + ((lat - 30.8) ** 2) / 0.55));
            const nileGreen = Math.max(nileStrip * 0.78, nileDelta * 0.92);

            const localVar = noiseB.fbm(sx * 6.5 + 12.1, sy * 6.5, sz * 6.5 - 4.3, 2) * 0.5 + 0.5;
            const aridDetail = (localVar - 0.5) * 0.34 + (ridgeNoise - 0.5) * 0.16;

            // Continuous 4-stage Moisture Biome Ramp (0 = Hyper-Arid Desert -> 0.35 Steppe/Savannah -> 0.65 Temperate Forest -> 1.0 Tropical Rainforest)
            const rainT = clamp01(wetVal * 0.72 + eqWetBelt * 0.46 - aridVal * 0.85);
            const effArid = clamp01(aridVal * (1.0 - nileGreen * 0.88) + aridDetail - rainT * 0.40);
            const moisture = clamp01(1.0 - effArid);

            // Lush canopy green -> olive forest
            let fgR = lerp(44, 19, rainT), fgG = lerp(80, 54, rainT), fgB = lerp(35, 24, rainT);
            fgR += (localVar - 0.5) * 16; fgG += (localVar - 0.5) * 18;
            // Boreal dark spruce-taiga
            fgR = lerp(fgR, 25, boreBelt * 0.78); fgG = lerp(fgG, 49, boreBelt * 0.78); fgB = lerp(fgB, 33, boreBelt * 0.78);
            // Steppe / Sahel savannah / dry Mediterranean intermediate olive-tan
            const stepR = 128 + localVar * 22, stepG = 122 + localVar * 18, stepB = 74 + localVar * 14;

            // Regional Arid Palettes (Sahara Silica, Oz Iron Terracotta, Central Asia Pale Taupe)
            const isOz = (lon > 110 && lon < 155 && lat < -10 && lat > -44) ? 1.0 : 0.0;
            const isAsiaDry = (lon > 48 && lon < 122 && lat > 32) ? 1.0 : 0.0;
            const duneNoise = clamp01(0.5 + fineDetail * 0.42 + ridgeNoise * 0.35);

            let dsR = 180 + duneNoise * 30, dsG = 140 + duneNoise * 32, dsB = 94 + duneNoise * 28;
            if (isOz > 0) {
              dsR = lerp(dsR, 174 + duneNoise * 26, isOz);
              dsG = lerp(dsG, 102 + duneNoise * 20, isOz);
              dsB = lerp(dsB, 60  + duneNoise * 16, isOz);
            } else if (isAsiaDry > 0) {
              dsR = lerp(dsR, 152 + duneNoise * 24, isAsiaDry);
              dsG = lerp(dsG, 138 + duneNoise * 22, isAsiaDry);
              dsB = lerp(dsB, 106 + duneNoise * 18, isAsiaDry);
            }
            // Sharpen dark rock massifs (Tibesti, Ahaggar, Zagros, Hejaz) strictly along ridge spines!
            if (drockVal > 0.06) {
              const massifRidge = drockVal * smoothstep(0.28, 0.78, ridgeNoise * 0.75 + elevation * 0.45);
              dsR = lerp(dsR, 106 + duneNoise * 18, massifRidge * 0.85);
              dsG = lerp(dsG, 90  + duneNoise * 15, massifRidge * 0.85);
              dsB = lerp(dsB, 74  + duneNoise * 14, massifRidge * 0.85);
            }

            // Smooth 3-tier blend: Desert (m=0..0.38) <-> Steppe/Savannah (m=0.38..0.68) <-> Forest (m=0.68..1.0)
            if (moisture < 0.44) {
              const t = smoothstep(0.14, 0.44, moisture);
              r = lerp(dsR, stepR, t); g = lerp(dsG, stepG, t); b = lerp(dsB, stepB, t);
            } else {
              const t = smoothstep(0.42, 0.78, moisture);
              r = lerp(stepR, fgR, t); g = lerp(stepG, fgG, t); b = lerp(stepB, fgB, t);
            }

            // Nile green override
            if (nileGreen > 0.05) {
              r = lerp(r, 30, nileGreen); g = lerp(g, 76, nileGreen); b = lerp(b, 32, nileGreen);
            }

            // Arctic Tundra & Cold Polar Rock
            const coldLandT = clamp01(Math.max(tunVal * 0.75 * polarChill, smoothstep(61, 72, absLat + wx * 3.5)) * (1 - eqWetBelt));
            if (coldLandT > 0.01) {
              r = lerp(r, 90 + localVar * 16, coldLandT);
              g = lerp(g, 90 + localVar * 15, coldLandT);
              b = lerp(b, 70 + localVar * 13, coldLandT);
            }

            // Narrow coastal beach sand
            const beachMix = (1 - smoothstep(0.0, 0.22, coastPerturbed)) * (1 - polarChill) * 0.34;
            if (beachMix > 0.01) {
              r += (198 - r) * beachMix; g += (184 - g) * beachMix; b += (142 - b) * beachMix;
            }

            // High mountain granite rock & razor snow-capped ridges
            if (elevation > 0.34) {
              const rockMix = smoothstep(0.34, 0.64, elevation) * 0.88;
              r += (110 - r) * rockMix; g += (104 - g) * rockMix; b += (98 - b) * rockMix;
            }
            const snowThreshold = 0.82 - smoothstep(26, 68, absLat) * 0.44 + wx * 0.05;
            const ridgeCrest = smoothstep(0.45, 0.85, ridgeNoise * 0.75 + elevation * 0.45);
            const snowMix = smoothstep(snowThreshold, snowThreshold + 0.11, elevation) * (0.45 + 0.55 * ridgeCrest);
            if (snowMix > 0.01) {
              r += (240 - r) * snowMix; g += (246 - g) * snowMix; b += (252 - b) * snowMix;
            }

            // Natural Earth Glaciers + CRUST1.0 Observed Continental Ice Sheets (Antarctica & Greenland)
            const realIceMask = smoothstep(0.08, 0.65, etopoIceKm);
            let iceCover = Math.max(iceVal, realIceMask * 0.98);
            if (lat < -63) {
              const polarSlate = smoothstep(-62, -68, lat);
              r = lerp(r, 98, polarSlate * (1 - iceCover));
              g = lerp(g, 102, polarSlate * (1 - iceCover));
              b = lerp(b, 108, polarSlate * (1 - iceCover));
              iceCover = Math.max(iceCover, smoothstep(-66, -73, lat + wx * 1.5) * 0.96);
            }
            if (iceCover > 0.02) {
              const iceRelief = 228 + hills * 20;
              r = lerp(r, iceRelief, iceCover);
              g = lerp(g, iceRelief + 8, iceCover);
              b = lerp(b, iceRelief + 16, iceCover);
            }

            roughness = lerp(0.86, 0.40, Math.max(iceCover, snowMix * 0.75));

            // Procedural Night-Side City Lights
            if (isLandFinal && iceCover < 0.25 && absLat < 63 && elevation < 0.34 && effArid < 0.68) {
              const cluster = noiseCity.fbm(sx * 26.0, sy * 26.0, sz * 26.0, 2) * 0.5 + 0.5;
              if (cluster > 0.43) {
                const coastalAff = smoothstep(4.8, 0.08, coastPerturbed) * 0.68 + 0.32;
                const eu = Math.exp(-((lon - 12) ** 2 / 340 + (lat - 49) ** 2 / 95));
                const asiaE = Math.exp(-((lon - 117) ** 2 / 360 + (lat - 34) ** 2 / 145));
                const asiaS = Math.exp(-((lon - 79) ** 2 / 150 + (lat - 23) ** 2 / 120));
                const seaPop = Math.exp(-((lon - 105) ** 2 / 170 + (lat - 9) ** 2 / 135));
                const naE = Math.exp(-((lon + 82) ** 2 / 260 + (lat - 37) ** 2 / 115));
                const saE = Math.exp(-((lon + 46) ** 2 / 120 + (lat + 22) ** 2 / 90));
                const regionalHub = Math.min(1.0, 0.18 + (eu + asiaE + asiaS + seaPop + naE + saE + nileGreen * 1.6) * 1.25);

                const filaments = 1.0 - Math.abs(noiseA.noise(sx * 76.0, sy * 76.0, sz * 76.0));
                const pinpoints = Math.max(0, noiseCity.noise(sx * 210.0, sy * 210.0, sz * 210.0));
                const rawLight = regionalHub * coastalAff * latHab * smoothstep(0.45, 0.77, cluster) *
                  (Math.pow(filaments, 6.2) * 0.65 + Math.pow(pinpoints, 3.0) * 1.40);
                cityGlow = clamp01(rawLight * 2.25);
              }
            }
          } else {
            // Coastal Waters right outside SDF shore edge
            const seaDist = Math.max(0, -coastPerturbed);
            const s200  = sampleBilinearGrid(shelf200,  mW, mH, u, vCanvas);
            const s1000 = sampleBilinearGrid(slope1000, mW, mH, u, vCanvas);
            const trRaw = sampleBilinearGrid(trenchField, 512, 256, u, vCanvas);
            const abyssNoise = noiseB.fbm(sx * 7.5, sy * 7.5, sz * 7.5, 2) * 0.06;

            elevation = -0.02 - smoothstep(0.1, 3.2, seaDist) * 0.35 + (s200 * 0.45 + s1000 * 0.30 + trRaw * 0.55 + abyssNoise) * 0.25;

            const shoreShoal = 1.0 - smoothstep(0.0, 0.65, seaDist);
            const shelfBlue  = smoothstep(0.05, 0.90, s200);
            const slopeBlue  = smoothstep(0.08, 0.95, s1000);
            r = lerp(6, 13, slopeBlue); g = lerp(23, 58, slopeBlue); b = lerp(56, 115, slopeBlue);
            r = lerp(r, 28, shelfBlue); g = lerp(g, 124, shelfBlue); b = lerp(b, 152, shelfBlue);
            r = lerp(r, 44, shoreShoal * 0.75); g = lerp(g, 152, shoreShoal * 0.75); b = lerp(b, 170, shoreShoal * 0.75);

            if (absLat > 64) {
              const seaIceNoise = noiseA.fbm(sx * 12.0, sy * 12.0, sz * 12.0, 2) * 3.5;
              const seaIce = Math.max(
                smoothstep(75.5, 83.0, lat + seaIceNoise),
                smoothstep(-66.5, -73.0, lat + seaIceNoise)
              );
              seaIceMask = seaIce;
              if (seaIce > 0.01) {
                const sT = seaIce * 0.92;
                r += (232 - r) * sT; g += (242 - g) * sT; b += (250 - b) * sT;
                roughness = lerp(0.43, 0.52, seaIce);
              } else {
                roughness = 0.43 + abyssNoise * 0.12;
              }
            } else {
              roughness = 0.43 + abyssNoise * 0.12;
            }
          }
        }

        const idx = rowOffset + x;
        heightField[idx] = elevation;
        const isSolidOrIce = isLandFinal || (baseSdf >= -2.2 && lat < -65 && iceVal > 0.35) || seaIceMask > 0.08;
        normalHeightField[idx] = isSolidOrIce
          ? Math.max(elevation, seaIceMask * 0.03)
          : 0.0018 * noiseB.noise(sx * 48.0, sy * 48.0, sz * 48.0);

        const p4 = idx * 4;
        albedoData[p4]     = r < 0 ? 0 : (r > 255 ? 255 : (r + 0.5) | 0);
        albedoData[p4 + 1] = g < 0 ? 0 : (g > 255 ? 255 : (g + 0.5) | 0);
        albedoData[p4 + 2] = b < 0 ? 0 : (b > 255 ? 255 : (b + 0.5) | 0);
        albedoData[p4 + 3] = 255;

        const rByte = (clamp01(roughness) * 255 + 0.5) | 0;
        roughData[p4] = roughData[p4 + 1] = roughData[p4 + 2] = rByte;
        roughData[p4 + 3] = 255;

        if (cityGlow > 0.02) {
          const warmMix = clamp01(noiseB.noise(sx * 36.0, sy * 36.0, sz * 36.0) * 0.5 + 0.5);
          cityData[p4]     = (255 * cityGlow) | 0;
          cityData[p4 + 1] = ((165 + warmMix * 55) * cityGlow) | 0;
          cityData[p4 + 2] = ((65 + warmMix * 60) * cityGlow) | 0;
          cityData[p4 + 3] = 255;
        } else {
          cityData[p4] = cityData[p4 + 1] = cityData[p4 + 2] = 0;
          cityData[p4 + 3] = 255;
        }

        if ((x & 3) === 0 && (y & 3) === 0) {
          const cx = x >> 2;
          const cy = y >> 2;
          const c4 = (cy * 512 + cx) * 4;
          // Direct CRUST1.0 Moho depth (4-78 km) drives Earth cutaway crustal thickness!
          const realMoho = clamp01((etopoMohoKm - 5.0) / 58.0);
          const isCont = isLandFinal ? Math.max(realMoho, 0.25) : Math.min(realMoho, 0.18);
          const bVal = (isCont * 255 + 0.5) | 0;
          crustDepthData[c4] = crustDepthData[c4 + 1] = crustDepthData[c4 + 2] = bVal;
          crustDepthData[c4 + 3] = 255;
        }
      }
    }

    const pct = 18 + Math.round((yEnd / H) * 46);
    onProgress(pct, `กำลังสร้างพื้นผิวโลกความละเอียดสูง (${Math.round((yEnd / H) * 100)}%)...`);
    await yieldFrame();
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  cityCtx.putImageData(cityImg, 0, 0);
  crustDepthCtx.putImageData(crustDepthImg, 0, 0);

  // Tangent-Space Normal Map derived directly from heightField
  onProgress(68, 'กำลังคำนวณแผนที่ความนูนและแนวเทือกเขา (Normal Map)...');
  await yieldFrame();

  const normalCanvas = new OffscreenCanvas(W, H);
  const normalCtx = normalCanvas.getContext('2d');
  const normalImg = normalCtx.createImageData(W, H);
  const nData = normalImg.data;
  const strength = 6.5;

  for (let y = 0; y < H; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < H - 1 ? y + 1 : H - 1;
    const sinTheta = Math.max(0.22, Math.sin((y / (H - 1)) * Math.PI));
    const row = y * W;
    const rowU = ym * W;
    const rowD = yp * W;

    for (let x = 0; x < W; x++) {
      const xm = x === 0 ? W - 1 : x - 1;
      const xp = x === W - 1 ? 0 : x + 1;

      const dx = ((normalHeightField[row + xp] - normalHeightField[row + xm]) * strength) / sinTheta;
      const dy = (normalHeightField[rowD + x] - normalHeightField[rowU + x]) * strength;

      let nx = -dx, ny = dy, nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;

      const p4 = (row + x) * 4;
      nData[p4]     = ((nx * 0.5 + 0.5) * 255 + 0.5) | 0;
      nData[p4 + 1] = ((ny * 0.5 + 0.5) * 255 + 0.5) | 0;
      nData[p4 + 2] = ((nz * 0.5 + 0.5) * 255 + 0.5) | 0;
      nData[p4 + 3] = 255;
    }
  }
  normalCtx.putImageData(normalImg, 0, 0);

  // =====================================================================
  // MULTI-LAYER ORBITAL METEOROLOGY CLOUD ENGINE (2048x1024 RGBA)
  // Channels: R = Storm Anvil Height | G = High Cirrus Veil | B = Low Cellular Cumulus | A = Total Optical Mask
  // =====================================================================
  onProgress(74, 'กำลังจำลองระบบเมฆและกระแสลมกรดแบบดาวเทียม...');
  await yieldFrame();

  const cW = 2048, cH = 1024;
  const cloudCanvas = new OffscreenCanvas(cW, cH);
  const cloudCtx = cloudCanvas.getContext('2d');
  const cloudImg = cloudCtx.createImageData(cW, cH);
  const cData = cloudImg.data;

  const eddyDefs = [
    [-40,  55, 29.0, 0.76, -1], // North Atlantic Icelandic Low
    [-146, 51, 31.0, 0.78, -1], // Gulf of Alaska Frontal Vortex
    [154,  43, 27.0, 0.72, -1], // Kuroshio Extratropical Cyclone
    [-18,  39, 21.0, 0.56, -1], // Azores Storm Wave
    [-92, -52, 30.0, 0.78,  1], // South Pacific Polar Front
    [-16, -50, 30.0, 0.76,  1], // South Atlantic Roaring Forties
    [ 68, -48, 29.0, 0.74,  1], // South Indian Cyclone Track
    [144, -49, 27.0, 0.72,  1], // Tasman Sea Frontal Low
    [118,  18, 17.0, 0.52, -1]  // Western Pacific Typhoon Wave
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

  const jetLatLUT = new Float32Array(cW);
  const itczLatLUT = new Float32Array(cW);
  for (let x = 0; x < cW; x++) {
    const lonRad = (lonLUT[x] * Math.PI) / 180;
    jetLatLUT[x] = 47.0 + Math.sin(lonRad * 4.0 + 0.5) * 6.8 + Math.cos(lonRad * 7.0 - 1.2) * 3.0;
    itczLatLUT[x] = 3.2 + Math.sin(lonRad * 2.0 + 0.3) * 5.0 + Math.cos(lonRad * 5.0 - 0.7) * 2.1;
  }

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

      for (let x = 0; x < cW; x++) {
        const u = x / cW;
        const lon = lonLUT[x];
        const sx = cosPhiLUT[x] * sinT;
        const sy = cosT;
        const sz = sinPhiLUT[x] * sinT;

        // Rossby Jet Stream & ITCZ convective belt
        const jetLat = jetLatLUT[x];
        const itczLat = itczLatLUT[x];
        const itczBand = Math.exp(-((lat - itczLat) ** 2) / 48.0);
        const frontalBelt = Math.exp(-((absLat - jetLat) ** 2) / 160.0);

        // Cold-current marine stratocumulus offshore California, Peru, Namibia, Canary
        const scCal = (lon > -165 && lon < -85 && lat > 0 && lat < 48)
          ? Math.exp(-(((lon + 125) ** 2) / 145 + ((lat - 24) ** 2) / 60)) : 0;
        const scPer = (lon > -124 && lon < -44 && lat > -39 && lat < 9)
          ? Math.exp(-(((lon + 84) ** 2) / 145 + ((lat + 15) ** 2) / 62)) : 0;
        const scNam = (lon > -30 && lon < 42 && lat > -44 && lat < 4)
          ? Math.exp(-(((lon - 6) ** 2) / 115 + ((lat + 20) ** 2) / 56)) : 0;
        const scCan = (lon > -54 && lon < 10 && lat > 2 && lat < 46)
          ? Math.exp(-(((lon + 22) ** 2) / 95 + ((lat - 24) ** 2) / 48)) : 0;
        const stratDeck = Math.max(scCal, scPer, scNam, scCan) * 0.48;

        const aridHere = sampleBilinearGrid(aridMask, mW, mH, u, vC);
        const drySuppr = clamp01(1.0 - aridHere * 0.85 - subtropDry * 0.34 + itczBand * 0.36 + stratDeck * 0.42);

        // Multi-scale curl/shear flow advection (balanced isotropy avoids wormy stretching)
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
          // Tangent swirl + mild radial inflow -> authentic comma-tail storm curl
          const kx = ed.cy * sz - ed.cz * sy;
          const ky = ed.cz * sx - ed.cx * sz;
          const kz = ed.cx * sy - ed.cy * sx;
          ax += kx * twistAmt + (ed.cx - sx) * smoothT * 0.14;
          ay += ky * twistAmt + (ed.cy - sy) * smoothT * 0.14;
          az += kz * twistAmt + (ed.cz - sz) * smoothT * 0.14;
          eddyBoost = Math.max(eddyBoost, smoothT * 0.34 * ed.weight);
          commaArm = Math.max(commaArm, smoothT * (0.45 + 0.55 * eyeHole) * ed.weight);
        }

        // Balanced synoptic field (2.75 / 2.85 keeps cumulus clouds puffy instead of stretched)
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
          // Crisp broken tropical trade-wind popcorn cumulus & stratocumulus cells
          const landCheck = sampleBilinearGrid(sdf, sdfW, sdfH, u, vC);
          if (landCheck < 0.35) {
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

  // Procedural Milky Way Deep Space Backdrop (512x256)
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

  // Wrap OffscreenCanvases into Three.js CanvasTextures
  onProgress(96, 'กำลังประกอบโครงสร้างทางธรณีวิทยา 3 มิติ...');
  await yieldFrame();

  const makeTex = (canvas, srgb = true, repeatX = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = repeatX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    albedoMap: makeTex(albedoCanvas, true, true),
    normalMap: makeTex(normalCanvas, false, true),
    roughnessMap: makeTex(roughCanvas, false, true),
    cityLightsMap: makeTex(cityCanvas, true, true),
    crustDepthMap: makeTex(crustDepthCanvas, false, true),
    cloudMap: makeTex(cloudCanvas, false, true),
    milkyWayMap: makeTex(mwCanvas, true, true),
    heightField,
    texW: W,
    texH: H,
    sciGrids,
    sgW,
    sgH
  };
}
