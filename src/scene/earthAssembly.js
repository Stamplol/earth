import * as THREE from 'three';
import { build78ShellGeometry, build18WedgeGeometry, build78CloudGeometry } from '../core/geometry.js';
import {
  createEarthSurfaceMaterial,
  createAtmosphereMaterial,
  createCloudMaterial,
  createGeologicalSectionMaterial,
  createOuterCoreMaterial,
  createInnerCoreMaterial
} from '../graphics/earthShaders.js';
import { getProceduralPlanetTextures } from '../graphics/planetTextures.js';
import { createLowPolyEarth } from '../impact/lowPolyEarth.js';

export const R_CRUST_OUT = 2.00;
export const R_CRUST_IN  = 1.91;
export const R_UMANT_OUT = 1.908;
export const R_UMANT_IN  = 1.62;
export const R_LMANT_OUT = 1.618;
export const R_LMANT_IN  = 1.08;
export const R_OCORE_OUT = 1.078;
export const R_OCORE_IN  = 0.46;
export const R_ICORE     = 0.458;

export function createEarthAssembly({
  heroStageGroup,
  textures,
  uTime,
  uSunDir,
  uCloudOffset,
  uCloudOpacity,
  uAtmoOpacity
}) {
  // Axial Tilt Hierarchy (NASA 23.44 deg for Earth)
  const earthTiltGroup = new THREE.Group();
  earthTiltGroup.rotation.z = THREE.MathUtils.degToRad(-23.44);
  heroStageGroup.add(earthTiltGroup);

  // Moon Companion around Earth (NASA: a = 384,400 km, R = 1,737.4 km, 5.1° inclination)
  const moonTex = getProceduralPlanetTextures('moon', true);
  const earthMoonPivot = new THREE.Group();
  earthMoonPivot.rotation.z = THREE.MathUtils.degToRad(5.1);
  earthMoonPivot.rotation.y = 0.72;
  heroStageGroup.add(earthMoonPivot);

  const moonMat = new THREE.MeshStandardMaterial({
    map: moonTex.albedoMap,
    normalMap: moonTex.normalMap || null,
    normalScale: new THREE.Vector2(1.15, 1.15),
    bumpMap: moonTex.normalMap ? null : moonTex.bumpMap,
    bumpScale: 0.02,
    roughness: 0.96,
    metalness: 0.01
  });
  moonMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = uSunDir;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vMoonWorldPos;
        varying vec3 vMoonWorldNorm;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 mWp = modelMatrix * vec4(transformed, 1.0);
        vMoonWorldPos = mWp.xyz;
        vMoonWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uSunDir;
        varying vec3 vMoonWorldPos;
        varying vec3 vMoonWorldNorm;
        `
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        // Hapke/Lommel-Seeliger matte dusty regolith opposition lift
        vec3 mN = normalize(vMoonWorldNorm);
        vec3 mSun = normalize(uSunDir);
        vec3 mV = normalize(cameraPosition - vMoonWorldPos);
        float mNdl = dot(mN, mSun);
        float mNdv = max(dot(mN, mV), 0.05);
        float lommel = smoothstep(-0.08, 0.55, mNdl) / max(0.35, max(mNdl, 0.0) + mNdv);
        diffuseColor.rgb *= (0.94 + clamp(lommel * 0.28, 0.0, 0.36));
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        // Subtle blue-tinted Earthshine illuminating the Moon's Earth-facing night hemisphere
        vec3 mNormW = normalize(vMoonWorldNorm);
        vec3 earthBounceDir = normalize(-vMoonWorldPos);
        float earthFacing = smoothstep(-0.15, 0.85, dot(mNormW, earthBounceDir));
        float darkMoonMask = smoothstep(0.18, -0.35, dot(mNormW, normalize(uSunDir)));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.16, 0.28, 0.52) * earthFacing * darkMoonMask * 0.24;
        `
      );
  };

  const earthMoonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 64, 48),
    moonMat
  );
  earthMoonMesh.position.set(8.6, 0, 0);
  // Tidally lock near-side lunar Maria facing Earth (at local -X toward origin)
  earthMoonMesh.rotation.y = -Math.PI / 2;
  earthMoonPivot.add(earthMoonMesh);

  const earthSpinGroup = new THREE.Group();
  // Start showing Africa/Europe/Asia/Atlantic richly on load
  earthSpinGroup.rotation.y = -0.35;
  earthTiltGroup.add(earthSpinGroup);

  // Per-layer highlight uniforms
  const makeHighlightUniforms = (hex) => ({
    uHighlight: { value: 0 },
    uSelected: { value: 0 },
    uHighlightColor: { value: new THREE.Color(hex) }
  });

  const layerUniforms = {
    crust: makeHighlightUniforms('#60a5fa'),
    upper_mantle: makeHighlightUniforms('#fb7185'),
    lower_mantle: makeHighlightUniforms('#fb923c'),
    outer_core: makeHighlightUniforms('#fde047'),
    inner_core: makeHighlightUniforms('#fef9c3')
  };

  // Shared Impact Crater & Crustal Melt Uniforms (for Hidden Impact Mode)
  const impactUniforms = {
    uImpactCount: { value: 0 },
    uImpacts: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 1, 0, 0)) },
    uImpactMeta: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uGlobalMelt: { value: 0.0 },
    uGlobalFreeze: { value: 0.0 },
    uGlowMult: { value: 1.0 },
    uAtmoGlow: { value: 1.0 },
    uImpactTime: uTime
  };

  // Shared Materials
  const earthSurfaceMat = createEarthSurfaceMaterial(textures, uSunDir, layerUniforms.crust, uCloudOffset, uCloudOpacity, impactUniforms);
  const crustCutMat     = createGeologicalSectionMaterial(0, textures, uSunDir, uTime, layerUniforms.crust);
  const upperMantleMat  = createGeologicalSectionMaterial(1, textures, uSunDir, uTime, layerUniforms.upper_mantle);
  const lowerMantleMat  = createGeologicalSectionMaterial(2, textures, uSunDir, uTime, layerUniforms.lower_mantle);
  const outerCoreMat    = createOuterCoreMaterial(uTime, layerUniforms.outer_core);
  const innerCoreMat    = createInnerCoreMaterial(uTime, layerUniforms.inner_core);

  // 1) Seamless Full-Globe Meshes (Visible when Cutaway is closed)
  const fullGlobeGroup = new THREE.Group();
  earthSpinGroup.add(fullGlobeGroup);

  const fullEarthGeo = new THREE.SphereGeometry(R_CRUST_OUT, 96, 64);
  const fullEarthMesh = new THREE.Mesh(fullEarthGeo, earthSurfaceMat);
  fullEarthMesh.userData.layerId = 'crust';
  fullGlobeGroup.add(fullEarthMesh);

  const cloudMatFull = createCloudMaterial(textures.cloudMap, uSunDir, uCloudOpacity, uCloudOffset);
  const fullCloudMesh = new THREE.Mesh(new THREE.SphereGeometry(R_CRUST_OUT * 1.015, 80, 48), cloudMatFull);
  fullGlobeGroup.add(fullCloudMesh);

  // 2) Atmosphere Outer Glow (Always envelopes Earth; softly reduced in Exploded mode)
  const atmoMat = createAtmosphereMaterial(uSunDir, uAtmoOpacity, impactUniforms);
  const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(R_CRUST_OUT * 1.085, 64, 48), atmoMat);
  earthSpinGroup.add(atmoMesh);

  // 3) Sealed 7/8 Geological Layers Group (Cutaway + Exploded View)
  const cutawayGroup = new THREE.Group();
  cutawayGroup.visible = false;
  earthSpinGroup.add(cutawayGroup);

  const layerGroups = {
    crust: new THREE.Group(),
    upper_mantle: new THREE.Group(),
    lower_mantle: new THREE.Group(),
    outer_core: new THREE.Group(),
    inner_core: new THREE.Group()
  };

  // Layer Meshes
  const crustMesh = new THREE.Mesh(
    build78ShellGeometry(R_CRUST_IN, R_CRUST_OUT, 84),
    [earthSurfaceMat, crustCutMat]
  );
  crustMesh.userData.layerId = 'crust';
  layerGroups.crust.add(crustMesh);

  // Matching 7/8 Cloud shell for Cutaway mode (drifts via UV offset without covering cutaway!)
  const cloudMatCut = createCloudMaterial(textures.cloudMap, uSunDir, uCloudOpacity, uCloudOffset);
  const cutCloudMesh = new THREE.Mesh(build78CloudGeometry(R_CRUST_OUT * 1.015, 72), cloudMatCut);
  layerGroups.crust.add(cutCloudMesh);

  const upperMantleMesh = new THREE.Mesh(
    build78ShellGeometry(R_UMANT_IN, R_UMANT_OUT, 72),
    [upperMantleMat, upperMantleMat]
  );
  upperMantleMesh.userData.layerId = 'upper_mantle';
  layerGroups.upper_mantle.add(upperMantleMesh);

  const lowerMantleMesh = new THREE.Mesh(
    build78ShellGeometry(R_LMANT_IN, R_LMANT_OUT, 64),
    [lowerMantleMat, lowerMantleMat]
  );
  lowerMantleMesh.userData.layerId = 'lower_mantle';
  layerGroups.lower_mantle.add(lowerMantleMesh);

  const outerCoreMesh = new THREE.Mesh(
    build78ShellGeometry(R_OCORE_IN, R_OCORE_OUT, 56),
    [outerCoreMat, outerCoreMat]
  );
  outerCoreMesh.userData.layerId = 'outer_core';
  layerGroups.outer_core.add(outerCoreMesh);

  const innerCoreMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R_ICORE, 48, 36),
    innerCoreMat
  );
  innerCoreMesh.userData.layerId = 'inner_core';
  layerGroups.inner_core.add(innerCoreMesh);

  // Subtle radiant core halo sprite inside the cavity
  const haloCanvas = new OffscreenCanvas(128, 128);
  const hCtx = haloCanvas.getContext('2d');
  const grad = hCtx.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(255, 246, 200, 0.52)');
  grad.addColorStop(0.35, 'rgba(255, 185, 65, 0.20)');
  grad.addColorStop(1.0, 'rgba(255, 120, 20, 0.0)');
  hCtx.fillStyle = grad;
  hCtx.fillRect(0, 0, 128, 128);
  const coreHaloMat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(haloCanvas),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const coreHalo = new THREE.Sprite(coreHaloMat);
  coreHalo.scale.set(1.35, 1.35, 1.35);
  layerGroups.inner_core.add(coreHalo);

  Object.values(layerGroups).forEach((g) => cutawayGroup.add(g));

  // 4) Removable 1/8 Octant Geological Wedge (Animates outward cleanly on cutaway open!)
  const wedgeGroup = new THREE.Group();
  cutawayGroup.add(wedgeGroup);

  const wedgeEarthMat = earthSurfaceMat.clone();
  wedgeEarthMat.transparent = true;
  wedgeEarthMat.onBeforeCompile = earthSurfaceMat.onBeforeCompile;

  const makeWedgeCutMat = (baseMat) => {
    const m = baseMat.clone();
    m.transparent = true;
    m.uniforms.uTime = uTime;
    if (m.uniforms.uSunDir) m.uniforms.uSunDir = uSunDir;
    return m;
  };
  const wedgeCrustCutMat = makeWedgeCutMat(crustCutMat);
  const wedgeUMantMat = makeWedgeCutMat(upperMantleMat);
  const wedgeLMantMat = makeWedgeCutMat(lowerMantleMat);
  const wedgeOCoreMat = makeWedgeCutMat(outerCoreMat);

  const wedgeCrustMesh = new THREE.Mesh(
    build18WedgeGeometry(R_CRUST_IN, R_CRUST_OUT, 36),
    [wedgeEarthMat, wedgeCrustCutMat]
  );
  const wedgeUMantMesh = new THREE.Mesh(
    build18WedgeGeometry(R_UMANT_IN, R_UMANT_OUT, 32),
    [wedgeUMantMat, wedgeUMantMat]
  );
  const wedgeLMantMesh = new THREE.Mesh(
    build18WedgeGeometry(R_LMANT_IN, R_LMANT_OUT, 28),
    [wedgeLMantMat, wedgeLMantMat]
  );
  const wedgeOCoreMesh = new THREE.Mesh(
    build18WedgeGeometry(R_OCORE_IN, R_OCORE_OUT, 24),
    [wedgeOCoreMat, wedgeOCoreMat]
  );
  wedgeGroup.add(wedgeCrustMesh, wedgeUMantMesh, wedgeLMantMesh, wedgeOCoreMesh);

  const wedgeShaderMaterials = [wedgeCrustCutMat, wedgeUMantMat, wedgeLMantMat, wedgeOCoreMat];

  // Exploded View Separation Vectors: exit out open (+X,+Y,+Z) octant so all 5 shells fan cleanly side-by-side
  const explodeAxis = new THREE.Vector3(0.28, 0.14, 0.95).normalize();
  const explodeOffsets = {
    crust: -3.15,
    upper_mantle: -1.30,
    lower_mantle: 0.45,
    outer_core: 2.05,
    inner_core: 3.35
  };

  let lowPoly = null;
  let isLowPoly = false;

  function setLowPolyMode(enabled, opts = {}) {
    isLowPoly = !!enabled;
    if (isLowPoly && !lowPoly) {
      lowPoly = createLowPolyEarth({
        textures,
        uTime,
        uSunDir,
        uCloudOpacity,
        uAtmoOpacity,
        impactUniforms,
        R_CRUST_OUT
      });
      earthSpinGroup.add(lowPoly.earthGroup);
      earthMoonPivot.add(lowPoly.moonMesh);
    }
    if (lowPoly) {
      if (isLowPoly && (opts.subdiv !== undefined || opts.extrusion !== undefined)) {
        lowPoly.rebuild(opts);
      }
      lowPoly.setEnabled(isLowPoly);
    }
    fullGlobeGroup.visible = !isLowPoly;
    atmoMesh.visible = !isLowPoly;
    earthMoonMesh.visible = !isLowPoly;
  }

  function syncLowPolyVisibility(showEarthSurface = true, showMoon = true) {
    if (!lowPoly) return;
    lowPoly.earthGroup.visible = isLowPoly && !!showEarthSurface;
    lowPoly.moonMesh.visible = isLowPoly && !!showMoon;
  }

  function updateLowPoly(dt, timeScale = 1.0, cloudsVisible = true) {
    if (lowPoly && isLowPoly) {
      lowPoly.update(dt, timeScale, cloudsVisible);
    }
  }

  function getActiveEarthMesh() {
    return (isLowPoly && lowPoly) ? lowPoly.earthMesh : fullEarthMesh;
  }

  function getActiveMoonMesh() {
    return (isLowPoly && lowPoly) ? lowPoly.moonMesh : earthMoonMesh;
  }

  const selectableMeshes = [crustMesh, upperMantleMesh, lowerMantleMesh, outerCoreMesh, innerCoreMesh];

  return {
    R_CRUST_OUT,
    earthTiltGroup,
    earthMoonPivot,
    earthMoonMesh,
    earthSpinGroup,
    layerUniforms,
    impactUniforms,
    fullGlobeGroup,
    fullEarthMesh,
    fullCloudMesh,
    atmoMesh,
    cutawayGroup,
    layerGroups,
    cutCloudMesh,
    selectableMeshes,
    wedgeGroup,
    wedgeEarthMat,
    wedgeShaderMaterials,
    explodeAxis,
    explodeOffsets,
    get isLowPoly() { return isLowPoly; },
    setLowPolyMode,
    syncLowPolyVisibility,
    updateLowPoly,
    getActiveEarthMesh,
    getActiveMoonMesh
  };
}
