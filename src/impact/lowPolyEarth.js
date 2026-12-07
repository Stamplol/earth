import * as THREE from 'three';
import { clamp01 } from '../core/math.js';
import { sampleAlignedGrid } from '../data/scientificGeodata.js';
import { GLSL_NOISE_3D, GLSL_IMPACT_SURFACE, bindImpactUniforms } from '../graphics/earthShaders.js';

export function createLowPolyEarth({
  textures,
  uTime,
  uSunDir,
  uCloudOpacity,
  uAtmoOpacity,
  impactUniforms,
  R_CRUST_OUT
}) {
  // Pre-cache fast 512x256 albedo pixel sampler for instantaneous geometry rebuilds
  const sampW = 512, sampH = 256;
  const sampCanvas = new OffscreenCanvas(sampW, sampH);
  const sampCtx = sampCanvas.getContext('2d', { willReadFrequently: true });
  sampCtx.drawImage(textures.albedoMap.image, 0, 0, sampW, sampH);
  const albedoData = sampCtx.getImageData(0, 0, sampW, sampH).data;

  // Container attached to earthSpinGroup (hidden unless Low Poly mode is enabled in Destruction Mode)
  const earthGroup = new THREE.Group();
  earthGroup.visible = false;

  // Helper to convert unit normal direction -> spherical equirectangular UV matching Three.js SphereGeometry
  function dirToUv(nx, ny, nz) {
    let phi = Math.atan2(nz, -nx);
    if (phi < 0) phi += Math.PI * 2;
    const u = phi / (Math.PI * 2);
    const vCanvas = Math.acos(Math.max(-1, Math.min(1, ny))) / Math.PI;
    return [u, vCanvas];
  }

  function sampleElevAndAlbedo(nx, ny, nz) {
    const [u, vCanvas] = dirToUv(nx, ny, nz);
    const px = Math.min(sampW - 1, Math.max(0, Math.floor(u * sampW)));
    const py = Math.min(sampH - 1, Math.max(0, Math.floor(vCanvas * sampH)));
    const p4 = (py * sampW + px) * 4;

    const r = albedoData[p4] / 255;
    const g = albedoData[p4 + 1] / 255;
    const b = albedoData[p4 + 2] / 255;

    let elevKm = -2.5;
    if (textures.sciGrids) {
      elevKm = sampleAlignedGrid(textures.sciGrids.elevKm, textures.sgW, textures.sgH, u, vCanvas);
    }
    let hVal = elevKm;
    if (textures.heightField) {
      const hx = Math.floor(u * textures.texW) % textures.texW;
      const hy = Math.min(textures.texH - 1, Math.max(0, Math.floor(vCanvas * textures.texH)));
      hVal = textures.heightField[hy * textures.texW + hx];
    }
    return { r, g, b, elevKm, hVal };
  }

  function buildFacetedPlanetGeo(subdiv = 3, extrusion = 1.3) {
    const base = new THREE.IcosahedronGeometry(R_CRUST_OUT, subdiv);
    const bPos = base.attributes.position;
    const dir = new THREE.Vector3();

    for (let i = 0; i < bPos.count; i++) {
      dir.fromBufferAttribute(bPos, i).normalize();
      const s = sampleElevAndAlbedo(dir.x, dir.y, dir.z);
      let rScale = 1.0;
      if (s.hVal >= 0 || s.elevKm > 0.02) {
        const altNorm = clamp01(Math.max(0, s.elevKm) / 5.4);
        const uplift = 0.008 + Math.pow(altNorm, 1.08) * 0.052 * extrusion;
        rScale = 1.0 + uplift;
      } else {
        const abyssDip = clamp01(-s.elevKm / 6.5) * 0.007 * Math.min(1.5, extrusion);
        rScale = 0.996 - abyssDip;
      }
      bPos.setXYZ(i, dir.x * R_CRUST_OUT * rScale, dir.y * R_CRUST_OUT * rScale, dir.z * R_CRUST_OUT * rScale);
    }

    const geo = base.toNonIndexed();
    base.dispose();
    geo.computeVertexNormals();

    const pos = geo.attributes.position;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();
    const cen = new THREE.Vector3();

    for (let i = 0; i < count; i += 3) {
      vA.fromBufferAttribute(pos, i);
      vB.fromBufferAttribute(pos, i + 1);
      vC.fromBufferAttribute(pos, i + 2);
      cen.copy(vA).add(vB).add(vC).divideScalar(3).normalize();
      const s = sampleElevAndAlbedo(cen.x, cen.y, cen.z);

      // Stylized low-poly color boost + crisp per-facet tint variation
      const avg = (s.r + s.g + s.b) / 3;
      const satBoost = 1.24;
      const facetJitter = ((Math.sin(cen.x * 41.3 + cen.y * 27.7 + cen.z * 59.1) * 0.5) * 0.045);
      let cr = avg + (s.r - avg) * satBoost + facetJitter;
      let cg = avg + (s.g - avg) * satBoost + facetJitter;
      let cb = avg + (s.b - avg) * satBoost + facetJitter;

      // Lift sRGB -> linear approximation gently for vibrant low-poly albedo
      cr = Math.pow(clamp01(cr), 1.85);
      cg = Math.pow(clamp01(cg), 1.85);
      cb = Math.pow(clamp01(cb), 1.85);

      for (let k = 0; k < 3; k++) {
        const idx = (i + k) * 3;
        colors[idx]     = cr;
        colors[idx + 1] = cg;
        colors[idx + 2] = cb;
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  const earthMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.78,
    metalness: 0.05
  });

  earthMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = uSunDir;
    bindImpactUniforms(shader, impactUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uSunDir;
        varying vec3 vWorldPosEarth;
        varying vec3 vWorldNormEarth;
        varying vec3 vLocalDirEarth;
        varying vec3 vLocalSunDir;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 eWorldPos = modelMatrix * vec4(transformed, 1.0);
        vWorldPosEarth = eWorldPos.xyz;
        mat3 mEarth = mat3(modelMatrix);
        vWorldNormEarth = normalize(mEarth * objectNormal);
        vLocalDirEarth = normalize(position);
        vec3 sUnV = normalize(uSunDir);
        vLocalSunDir = normalize(vec3(dot(mEarth[0], sUnV), dot(mEarth[1], sUnV), dot(mEarth[2], sUnV)));
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        ${GLSL_NOISE_3D}
        uniform vec3 uSunDir;
        uniform int uImpactCount;
        uniform vec4 uImpacts[24];
        uniform vec4 uImpactMeta[24];
        uniform float uGlobalMelt;
        uniform float uGlobalFreeze;
        uniform float uGlowMult;
        uniform float uImpactTime;
        varying vec3 vWorldPosEarth;
        varying vec3 vWorldNormEarth;
        varying vec3 vLocalDirEarth;
        varying vec3 vLocalSunDir;
        `
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        ${GLSL_IMPACT_SURFACE}
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.22, clamp(impIceMask, 0.0, 0.9));
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += impMagmaGlow;
        vec3 wNorm = normalize(vWorldNormEarth);
        vec3 viewDirW = normalize(cameraPosition - vWorldPosEarth);
        float fresnel = pow(1.0 - max(dot(wNorm, viewDirW), 0.0), 3.2);
        float dayGlow = smoothstep(-0.25, 0.45, dot(wNorm, normalize(uSunDir)));
        vec3 atmoRim = mix(vec3(0.22, 0.65, 1.0), vec3(0.95, 0.42, 0.16), clamp(uGlobalMelt * 0.85, 0.0, 1.0));
        atmoRim = mix(atmoRim, vec3(0.65, 0.94, 1.0), clamp(uGlobalFreeze * 0.85, 0.0, 1.0));
        totalEmissiveRadiance += atmoRim * fresnel * (0.08 + 0.44 * dayGlow);
        `
      );
  };

  let curSubdiv = 3;
  let curExtrusion = 1.3;
  const earthMesh = new THREE.Mesh(buildFacetedPlanetGeo(curSubdiv, curExtrusion), earthMat);
  earthGroup.add(earthMesh);

  // Low-Poly Stylized Cloud Clusters (faceted puffs floating over active globe)
  const cloudGroup = new THREE.Group();
  earthGroup.add(cloudGroup);
  const cloudPuffGeo = new THREE.IcosahedronGeometry(1, 0);
  const cloudPuffMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    flatShading: true,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92
  });
  for (let i = 0; i < 42; i++) {
    const phi = (i * 2.39996) % (Math.PI * 2);
    const latBand = Math.sin(i * 1.73) * 0.86; // concentrate between +/- 60 deg
    const cosLat = Math.sqrt(Math.max(0.05, 1 - latBand * latBand));
    const dirVec = new THREE.Vector3(Math.cos(phi) * cosLat, latBand, Math.sin(phi) * cosLat).normalize();

    const cluster = new THREE.Group();
    const rOrbit = R_CRUST_OUT * (1.075 + (i % 3) * 0.014);
    cluster.position.copy(dirVec).multiplyScalar(rOrbit);
    cluster.lookAt(dirVec.clone().multiplyScalar(rOrbit * 2));

    const puffs = 2 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(cloudPuffGeo, cloudPuffMat);
      const rad = 0.052 + ((i + p) % 4) * 0.018;
      m.scale.set(rad * 1.45, rad * 0.95, rad * 0.65);
      m.position.set((p - (puffs - 1) * 0.5) * 0.075, ((p % 2) - 0.5) * 0.03, 0);
      m.rotation.set(p * 0.7, i * 0.5, 0);
      cluster.add(m);
    }
    cloudGroup.add(cluster);
  }

  // Stylized Faceted Atmosphere Halo
  const atmoGeo = new THREE.IcosahedronGeometry(R_CRUST_OUT * 1.135, 2);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: uSunDir,
      uOpacity: uAtmoOpacity,
      uAtmoGlow: impactUniforms.uAtmoGlow || { value: 1.0 },
      uGlobalMelt: impactUniforms.uGlobalMelt,
      uGlobalFreeze: impactUniforms.uGlobalFreeze || { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uOpacity;
      uniform float uAtmoGlow;
      uniform float uGlobalMelt;
      uniform float uGlobalFreeze;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float d = clamp(-dot(N, V), 0.0, 1.0);
        float halo = pow(smoothstep(0.0, 0.36, d), 2.0) * pow(clamp(1.0 - d, 0.0, 1.0), 4.6) * 2.8;
        float sunFactor = smoothstep(-0.4, 0.45, dot(N, normalize(uSunDir)));
        vec3 col = mix(vec3(0.26, 0.72, 1.0), vec3(1.0, 0.45, 0.14), clamp(uGlobalMelt * 0.85, 0.0, 1.0));
        col = mix(col, vec3(0.66, 0.94, 1.0), clamp(uGlobalFreeze * 0.75, 0.0, 1.0));
        float alpha = halo * (0.12 + 0.88 * sunFactor) * uOpacity * clamp(uAtmoGlow, 0.0, 2.2);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.76));
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  earthGroup.add(atmoMesh);

  // Stylized Faceted Low-Poly Moon
  const moonRaw = new THREE.IcosahedronGeometry(0.46, 2);
  const mPos = moonRaw.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(mPos, i);
    const n = Math.sin(v.x * 11 + v.y * 7) * Math.cos(v.z * 9);
    v.multiplyScalar(1.0 + n * 0.045);
    mPos.setXYZ(i, v.x, v.y, v.z);
  }
  const moonGeo = moonRaw.toNonIndexed();
  moonRaw.dispose();
  moonGeo.computeVertexNormals();
  const moonCount = moonGeo.attributes.position.count;
  const moonColors = new Float32Array(moonCount * 3);
  for (let i = 0; i < moonCount; i += 3) {
    const shade = 0.34 + 0.16 * Math.sin(i * 0.37);
    for (let k = 0; k < 3; k++) {
      const idx = (i + k) * 3;
      moonColors[idx]     = shade;
      moonColors[idx + 1] = shade * 1.01;
      moonColors[idx + 2] = shade * 1.04;
    }
  }
  moonGeo.setAttribute('color', new THREE.BufferAttribute(moonColors, 3));
  const moonMesh = new THREE.Mesh(moonGeo, new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.94,
    metalness: 0.02
  }));
  moonMesh.position.set(8.6, 0, 0);
  moonMesh.visible = false;

  let enabled = false;

  function rebuild({ subdiv = curSubdiv, extrusion = curExtrusion } = {}) {
    const nextSub = Math.max(2, Math.min(4, Math.round(subdiv)));
    const nextExt = Math.max(0.3, Math.min(2.6, Number(extrusion)));
    if (nextSub === curSubdiv && Math.abs(nextExt - curExtrusion) < 0.01) return;
    curSubdiv = nextSub;
    curExtrusion = nextExt;
    const oldGeo = earthMesh.geometry;
    earthMesh.geometry = buildFacetedPlanetGeo(curSubdiv, curExtrusion);
    oldGeo.dispose();
  }

  function update(dt, timeScale = 1.0, cloudsVisible = true) {
    if (!enabled) return;
    const clOp = uCloudOpacity.value;
    cloudGroup.visible = cloudsVisible && clOp > 0.02;
    if (cloudGroup.visible) {
      cloudPuffMat.opacity = clOp * 0.9;
      cloudGroup.rotation.y += dt * 0.032 * Math.max(0.15, Math.min(4, timeScale));
    }
    const gGlow = impactUniforms.uAtmoGlow ? impactUniforms.uAtmoGlow.value : 1.0;
    atmoMesh.visible = uAtmoOpacity.value * gGlow > 0.02;
  }

  return {
    earthGroup,
    earthMesh,
    moonMesh,
    get enabled() { return enabled; },
    setEnabled(val) {
      enabled = !!val;
      earthGroup.visible = enabled;
      moonMesh.visible = enabled;
    },
    rebuild,
    update
  };
}
