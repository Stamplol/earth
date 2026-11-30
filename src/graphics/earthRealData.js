import * as THREE from 'three';
import { clamp01, yieldFrame } from '../core/math.js';
import { decodeScientificGeodata, sampleAlignedGrid } from '../data/scientificGeodata.js';
import { generateCloudAndSkyMaps } from './cloudSkyTextures.js';

function probeMaxTextureSize() {
  try {
    const c = new OffscreenCanvas(16, 16);
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    return gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096;
  } catch {
    return 4096;
  }
}

async function fetchBlob(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res.blob();
}

async function decodeBitmapToCanvas(blob, targetW = null, targetH = null) {
  const opts = targetW && targetH
    ? { resizeWidth: targetW, resizeHeight: targetH, resizeQuality: 'high' }
    : { imageOrientation: 'none' };
  const bmp = await createImageBitmap(blob, opts);
  const canvas = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return { canvas, ctx };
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

function extractAridReflectanceGrid(albedoCanvas, waterMask, maskW, maskH) {
  const aW = 512, aH = 256;
  const smallCanvas = new OffscreenCanvas(aW, aH);
  const smallCtx = smallCanvas.getContext('2d');
  smallCtx.drawImage(albedoCanvas, 0, 0, aW, aH);
  const px = smallCtx.getImageData(0, 0, aW, aH).data;

  const raw = new Float32Array(aW * aH);
  for (let y = 0; y < aH; y++) {
    const vC = y / (aH - 1);
    const lat = 90 - vC * 180;
    const my = Math.min(maskH - 1, Math.floor(vC * (maskH - 1))) * maskW;
    if (Math.abs(lat) > 48) continue;
    for (let x = 0; x < aW; x++) {
      const mx = Math.min(maskW - 1, Math.floor((x / aW) * maskW));
      if (waterMask[my + mx] === 1) continue;
      const p4 = (y * aW + x) * 4;
      const r = px[p4], g = px[p4 + 1], b = px[p4 + 2];
      if (r > 105 && r > b * 1.42 && g < r * 0.94) {
        raw[y * aW + x] = clamp01((r - 105) / 75);
      }
    }
  }

  // Smooth box blur (radius 4) so dry cloud-suppression transitions softly at coastlines/rain shadows
  const tmp = new Float32Array(aW * aH);
  const out = new Float32Array(aW * aH);
  const rad = 4;
  for (let y = 0; y < aH; y++) {
    const r0 = y * aW;
    for (let x = 0; x < aW; x++) {
      let acc = 0;
      for (let k = -rad; k <= rad; k++) {
        acc += raw[r0 + ((x + k + aW) % aW)];
      }
      tmp[r0 + x] = acc / (rad * 2 + 1);
    }
  }
  for (let y = 0; y < aH; y++) {
    for (let x = 0; x < aW; x++) {
      let acc = 0;
      for (let k = -rad; k <= rad; k++) {
        const yy = Math.max(0, Math.min(aH - 1, y + k));
        acc += tmp[yy * aW + x];
      }
      out[y * aW + x] = clamp01(acc / (rad * 2 + 1));
    }
  }
  return { aridGrid: out, aridW: aW, aridH: aH };
}

/**
 * Loads full-resolution real Earth DEM & imagery assets and synthesizes matching clouds & Milky Way:
 * - NOAA ETOPO 2022 60s surface DEM (4096x2048 canyon/peak-preserving 1m precision + GPU DataTexture)
 * - NASA Blue Marble Next Generation 8K unshaded satellite surface + ETOPO 2022 bathymetry
 * - Full-60s (21600x10800) spherical gradients normal map (8K desktop / 4K mobile)
 * - Full-60s TPI canyon incision + physical surface roughness + steep slope aux map (4K)
 * - NASA VIIRS Black Marble nighttime city lights (4K)
 */
export async function generateEarthSceneTextures(onProgress) {
  onProgress(5, 'กำลังถอดรหัสโครงสร้างเปลือกโลก CRUST1.0...');
  const sciGrids = await decodeScientificGeodata();
  const sgW = sciGrids.w, sgH = sciGrids.h;

  const W = 4096;
  const H = 2048;
  const maxTex = probeMaxTextureSize();
  const isMobileDevice =
    typeof navigator !== 'undefined' &&
    /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  const use8K = maxTex >= 8192 && !isMobileDevice;
  const surfW = use8K ? 8192 : 4096;
  const surfH = use8K ? 4096 : 2048;

  onProgress(12, 'กำลังโหลดข้อมูลความสูงจริง NOAA ETOPO 2022 และ NASA Blue Marble...');
  await yieldFrame();

  const [demRes, albedoBlob, normalBlob, auxBlob, cityBlob] = await Promise.all([
    fetch('./assets/earth_dem_4096.bin.z').then((r) => {
      if (!r.ok) throw new Error(`Failed to fetch DEM: ${r.status}`);
      return r.arrayBuffer();
    }),
    fetchBlob('./assets/earth_albedo_8k.webp'),
    fetchBlob('./assets/earth_normal_8k.webp'),
    fetchBlob('./assets/earth_aux_4k.webp'),
    fetchBlob('./assets/earth_city_4k.webp')
  ]);

  onProgress(32, 'กำลังถอดรหัสแผนที่ความสูงความละเอียด 1 เมตร (ETOPO 2022 60s)...');
  await yieldFrame();

  const rawBuf = await new Response(
    new Blob([demRes]).stream().pipeThrough(new DecompressionStream('deflate'))
  ).arrayBuffer();
  const raw = new Uint8Array(rawBuf);
  const n = W * H;

  const heightField = new Float32Array(n); // exact elevation in km
  const demRgba = new Uint8Array(n * 4);   // flipY = false GL rows (bottom = S90, top = N90)

  for (let y = 0; y < H; y++) {
    let prev = 0;
    const srcRow = y * W;
    const dstRow = (H - 1 - y) * W;
    for (let x = 0; x < W; x++) {
      const i = srcRow + x;
      const d = (((raw[i] << 8) | raw[n + i]) << 16) >> 16;
      prev += d;
      heightField[i] = prev * 0.001;

      const q16 = prev < -11500 ? 0 : (prev > 9500 ? 21000 : prev + 11500);
      const p4 = (dstRow + x) * 4;
      demRgba[p4]     = (q16 >> 8) & 255;
      demRgba[p4 + 1] = q16 & 255;
      demRgba[p4 + 2] = 0;
      demRgba[p4 + 3] = 255;
    }
  }

  const demTex = new THREE.DataTexture(demRgba, W, H, THREE.RGBAFormat);
  demTex.minFilter = THREE.NearestFilter;
  demTex.magFilter = THREE.NearestFilter;
  demTex.generateMipmaps = false;
  demTex.wrapS = THREE.RepeatWrapping;
  demTex.wrapT = THREE.ClampToEdgeWrapping;
  demTex.flipY = false;
  demTex.colorSpace = THREE.NoColorSpace;
  demTex.needsUpdate = true;

  onProgress(48, `กำลังถอดรหัสภาพถ่ายดาวเทียมและแผนที่ความชัน (${surfW}×${surfH})...`);
  await yieldFrame();

  const [albedoRes, normalRes, auxRes, cityRes] = await Promise.all([
    decodeBitmapToCanvas(albedoBlob, use8K ? null : surfW, use8K ? null : surfH),
    decodeBitmapToCanvas(normalBlob, use8K ? null : surfW, use8K ? null : surfH),
    decodeBitmapToCanvas(auxBlob),
    decodeBitmapToCanvas(cityBlob)
  ]);

  onProgress(62, 'กำลังสร้างข้อมูลขอบทวีป CRUST1.0 และมาสก์แหล่งน้ำ...');
  await yieldFrame();

  const auxPixels = auxRes.ctx.getImageData(0, 0, W, H).data;
  const waterMask = new Uint8Array(n);
  const pomBytes = new Uint8Array(n); // flipY = false GL rows (bottom = S90, top = N90)
  const pomDenom = Math.log(1 + 8.85 * 2.35);

  for (let y = 0; y < H; y++) {
    const srcRow = y * W;
    const dstRow = (H - 1 - y) * W;
    for (let x = 0; x < W; x++) {
      const i = srcRow + x;
      const isWater = auxPixels[i * 4 + 1] < 108 ? 1 : 0;
      waterMask[i] = isWater;

      const elevKm = heightField[i];
      if (elevKm <= 0.0) {
        pomBytes[dstRow + x] = 0;
      } else {
        const logH = Math.log(1 + elevKm * 2.35) / pomDenom;
        const lip = Math.min(1, elevKm / 0.09) * 0.025;
        const tpi = isWater ? 0.0 : (auxPixels[i * 4] - 128) / 127.0;
        const hPom = clamp01(lip + logH * 0.87 + tpi * 0.115);
        pomBytes[dstRow + x] = (hPom * 255 + 0.5) | 0;
      }
    }
  }

  const pomTex = new THREE.DataTexture(pomBytes, W, H, THREE.RedFormat);
  pomTex.minFilter = THREE.LinearMipmapLinearFilter;
  pomTex.magFilter = THREE.LinearFilter;
  pomTex.generateMipmaps = true;
  pomTex.wrapS = THREE.RepeatWrapping;
  pomTex.wrapT = THREE.ClampToEdgeWrapping;
  pomTex.flipY = false;
  pomTex.colorSpace = THREE.NoColorSpace;
  pomTex.needsUpdate = true;

  const crustW = 512, crustH = 256;
  const crustDepthCanvas = new OffscreenCanvas(crustW, crustH);
  const crustCtx = crustDepthCanvas.getContext('2d');
  const crustImg = crustCtx.createImageData(crustW, crustH);
  const cData = crustImg.data;

  for (let cy = 0; cy < crustH; cy++) {
    const vCanvas = cy / (crustH - 1);
    const dy = Math.min(H - 1, Math.floor(vCanvas * (H - 1)));
    for (let cx = 0; cx < crustW; cx++) {
      const u = cx / crustW;
      const dx = Math.min(W - 1, Math.floor(u * W));
      const isWater = waterMask[dy * W + dx] === 1;
      const realMohoKm = sampleAlignedGrid(sciGrids.mohoKm, sgW, sgH, u, vCanvas);
      const normMoho = clamp01((realMohoKm - 5.0) / 58.0);
      const isCont = !isWater ? Math.max(normMoho, 0.25) : Math.min(normMoho, 0.18);
      const bVal = (isCont * 255 + 0.5) | 0;
      const p4 = (cy * crustW + cx) * 4;
      cData[p4] = cData[p4 + 1] = cData[p4 + 2] = bVal;
      cData[p4 + 3] = 255;
    }
  }
  crustCtx.putImageData(crustImg, 0, 0);

  const { aridGrid, aridW, aridH } = extractAridReflectanceGrid(albedoRes.canvas, waterMask, W, H);
  const { cloudMap, milkyWayMap } = await generateCloudAndSkyMaps(onProgress, aridGrid, aridW, aridH, waterMask, W, H);

  onProgress(96, 'กำลังประกอบโครงสร้างทางธรณีวิทยา 3 มิติ...');
  await yieldFrame();

  const auxTex = makeCanvasTex(auxRes.canvas, false, true);

  return {
    albedoMap: makeCanvasTex(albedoRes.canvas, true, true),
    normalMap: makeCanvasTex(normalRes.canvas, false, true),
    roughnessMap: auxTex,
    auxTex,
    demTex,
    pomTex,
    cityLightsMap: makeCanvasTex(cityRes.canvas, true, true),
    crustDepthMap: makeCanvasTex(crustDepthCanvas, false, true),
    cloudMap,
    milkyWayMap,
    heightField,
    waterMask,
    texW: W,
    texH: H,
    sciGrids,
    sgW,
    sgH,
    surfW,
    surfH
  };
}
