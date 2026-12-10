import * as THREE from 'three';
import { COMPOSITIONS, R_EARTH_M, MU_EARTH, fmtLength } from './constants.js';

function createGlowSpriteTexture() {
  const c = new OffscreenCanvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 240, 210, 0.85)');
  g.addColorStop(0.55, 'rgba(255, 180, 100, 0.28)');
  g.addColorStop(1.0, 'rgba(255, 120, 40, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createImpactEffects({
  heroStageGroup,
  earthSpinGroup,
  impactUniforms,
  R_CRUST_OUT,
  SCENE_PER_M,
  cfg,
  vitals
}) {
  const impactWorldGroup = new THREE.Group();
  heroStageGroup.add(impactWorldGroup);
  const impactSurfaceGroup = new THREE.Group();
  earthSpinGroup.add(impactSurfaceGroup);

  const glowSpriteTex = createGlowSpriteTexture();
  const asteroids = [];
  const missiles = [];
  const blackholes = [];
  const shockwaves = [];
  const fireballs = [];
  const debrisRings = [];
  const craterRecords = []; // Mirrors impactUniforms (max 24)
  let nextAsteroidId = 1;

  // Dynamic Explosion PointLight (Solar Smash HDR illumination onto Earth, clouds, moon & shards)
  const blastLight = new THREE.PointLight(0xff8c42, 0, 14, 1.35);
  impactWorldGroup.add(blastLight);
  let blastLightIntensity = 0;

  function triggerBlastLight(worldPosScene, colorHex = 0xff8c42, peakIntensity = 8.0) {
    if (cfg.dynamicLight === false) return;
    blastLight.position.copy(worldPosScene);
    blastLight.color.setHex(colorHex);
    blastLightIntensity = Math.max(blastLightIntensity, peakIntensity);
    blastLight.intensity = blastLightIntensity;
  }

  // Soft Glowing Ballistic Ejecta, Beam Sparks & Entry Spark Pool
  const MAX_EJECTA = 2400;
  const ejectaPos = new Float32Array(MAX_EJECTA * 3);
  const ejectaCol = new Float32Array(MAX_EJECTA * 3);
  const ejectaPool = [];
  for (let i = 0; i < MAX_EJECTA; i++) {
    ejectaPool.push({
      alive: false, rx: 0, ry: 0, rz: 0, vx: 0, vy: 0, vz: 0,
      age: 0, maxAge: 1, r: 1, g: 0.5, b: 0.1, useGravity: true, isSuction: false
    });
  }
  const ejectaGeo = new THREE.BufferGeometry();
  ejectaGeo.setAttribute('position', new THREE.BufferAttribute(ejectaPos, 3));
  ejectaGeo.setAttribute('color', new THREE.BufferAttribute(ejectaCol, 3));
  const ejectaMat = new THREE.PointsMaterial({
    size: 0.088,
    map: glowSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const ejectaPoints = new THREE.Points(ejectaGeo, ejectaMat);
  ejectaPoints.frustumCulled = false;
  impactWorldGroup.add(ejectaPoints);

  // 3D Faceted Tumbling Crustal Ejecta Boulders (InstancedMesh)
  const MAX_SHARDS = 120;
  const shardGeo = new THREE.IcosahedronGeometry(0.024, 0);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.4,
    roughness: 0.85,
    metalness: 0.1,
    flatShading: true
  });
  const shardInst = new THREE.InstancedMesh(shardGeo, shardMat, MAX_SHARDS);
  shardInst.frustumCulled = false;
  shardInst.count = 0;
  impactWorldGroup.add(shardInst);

  const shardPool = [];
  const _shardDummy = new THREE.Object3D();
  const _shardColor = new THREE.Color(0xff7b29);
  for (let i = 0; i < MAX_SHARDS; i++) {
    shardPool.push({
      alive: false, rx: 0, ry: 0, rz: 0, vx: 0, vy: 0, vz: 0,
      rotX: 0, rotY: 0, rotSpeed: 1, scale: 1, age: 0, maxAge: 3,
      colHex: 0xff6b2b
    });
    shardInst.setMatrixAt(i, _shardDummy.matrix);
    shardInst.setColorAt(i, _shardColor);
  }

  function spawnEjectaShards(worldPosM, impactSpeedMS, energyMt, mode = 'magma') {
    if (cfg.shards3d === false) return;
    const pScale = cfg.particleScale ?? 1.0;
    const logE = Math.max(0, Math.log10(Math.max(1e-2, energyMt)) + 2);
    const count = Math.min(48, Math.floor((8 + logE * 4) * pScale));
    const norm = worldPosM.clone().normalize();
    const u = new THREE.Vector3(0, 1, 0).cross(norm);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0).cross(norm);
    u.normalize();
    const v = norm.clone().cross(u).normalize();
    const baseV = Math.min(11500, 1400 + Math.pow(Math.max(0.1, energyMt), 0.14) * 820);

    let spawned = 0;
    for (let i = 0; i < MAX_SHARDS && spawned < count; i++) {
      const sh = shardPool[i];
      if (sh.alive) continue;
      const az = Math.random() * Math.PI * 2;
      const elev = 0.35 + Math.random() * 1.05;
      const spd = baseV * (0.4 + Math.random() * 0.85);
      const ce = Math.cos(elev), se = Math.sin(elev);
      const ca = Math.cos(az), sa = Math.sin(az);
      const dx = norm.x * se + (u.x * ca + v.x * sa) * ce;
      const dy = norm.y * se + (u.y * ca + v.y * sa) * ce;
      const dz = norm.z * se + (u.z * ca + v.z * sa) * ce;

      sh.alive = true;
      sh.rx = worldPosM.x + norm.x * 22000;
      sh.ry = worldPosM.y + norm.y * 22000;
      sh.rz = worldPosM.z + norm.z * 22000;
      sh.vx = dx * spd;
      sh.vy = dy * spd;
      sh.vz = dz * spd;
      sh.rotX = Math.random() * Math.PI;
      sh.rotY = Math.random() * Math.PI;
      sh.rotSpeed = 2.0 + Math.random() * 5.0;
      sh.scale = (0.55 + Math.random() * 1.35) * (0.85 + logE * 0.06);
      sh.age = 0;
      sh.maxAge = 2.4 + Math.random() * 3.8;
      if (mode === 'cryo') sh.colHex = 0x7dd3fc;
      else if (mode === 'void') sh.colHex = 0xc084fc;
      else sh.colHex = Math.random() < 0.5 ? 0xff7b29 : 0xfacc15;
      spawned++;
    }
  }

  // Dual-Layer Volumetric Orbital Beam (Plasma Laser / Cryo Ray / Solar Nova)
  const beamGroup = new THREE.Group();
  beamGroup.visible = false;
  impactWorldGroup.add(beamGroup);

  const beamUniforms = {
    uTime: { value: 0 },
    uCoreCol: { value: new THREE.Color(0xffffff) },
    uOuterCol: { value: new THREE.Color(0xff5518) },
    uPower: { value: 1.0 }
  };

  // Core cylinder of length 1 centered along +Y (we scale Y dynamically and orient!)
  const beamCoreGeo = new THREE.CylinderGeometry(0.022, 0.018, 1.0, 16, 1, true);
  beamCoreGeo.translate(0, 0.5, 0);
  const beamCoreMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCoreCol;
      uniform float uPower;
      varying vec2 vUv;
      void main() {
        float pulse = 0.82 + 0.18 * sin(vUv.y * 42.0 - uTime * 36.0);
        float tipFade = smoothstep(1.0, 0.85, vUv.y);
        gl_FragColor = vec4(uCoreCol * (1.2 + uPower * 0.4), clamp(pulse * tipFade, 0.0, 1.0));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const beamCoreMesh = new THREE.Mesh(beamCoreGeo, beamCoreMat);

  const beamSheathGeo = new THREE.CylinderGeometry(0.072, 0.056, 1.0, 20, 1, true);
  beamSheathGeo.translate(0, 0.5, 0);
  const beamSheathMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormV;
      varying vec3 vViewV;
      void main() {
        vUv = uv;
        vNormV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uOuterCol;
      uniform float uPower;
      varying vec2 vUv;
      varying vec3 vNormV;
      varying vec3 vViewV;
      void main() {
        float rim = pow(abs(dot(normalize(vNormV), normalize(vViewV))), 1.2);
        float helix = 0.55 + 0.45 * sin(vUv.y * 26.0 - uTime * 28.0 + vUv.x * 12.566);
        float tipFade = smoothstep(1.0, 0.8, vUv.y);
        float alpha = clamp(rim * helix * tipFade * 0.85 * uPower, 0.0, 0.92);
        gl_FragColor = vec4(uOuterCol * 1.35, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const beamSheathMesh = new THREE.Mesh(beamSheathGeo, beamSheathMat);

  const beamFlareSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSpriteTex,
    color: 0xff9a44,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  beamFlareSprite.scale.set(0.26, 0.26, 0.26);
  beamGroup.add(beamCoreMesh, beamSheathMesh, beamFlareSprite);

  const _beamUp = new THREE.Vector3(0, 1, 0);
  const _beamDir = new THREE.Vector3();
  const _beamOrig = new THREE.Vector3();

  function setOrbitalBeam(hitWorldPt, mode = 'laser', power = 1.0, active = true) {
    if (!active || !hitWorldPt) {
      beamGroup.visible = false;
      return;
    }
    beamGroup.visible = true;
    beamUniforms.uPower.value = power;

    if (mode === 'cryo') {
      beamUniforms.uCoreCol.value.setHex(0xe0f2fe);
      beamUniforms.uOuterCol.value.setHex(0x38bdf8);
      beamFlareSprite.material.color.setHex(0x7dd3fc);
      triggerBlastLight(hitWorldPt, 0x38bdf8, 4.5 * power);
    } else if (mode === 'solar') {
      beamUniforms.uCoreCol.value.setHex(0xfffbeb);
      beamUniforms.uOuterCol.value.setHex(0xf59e0b);
      beamFlareSprite.material.color.setHex(0xfde047);
      triggerBlastLight(hitWorldPt, 0xfbbf24, 9.5 * power);
    } else {
      beamUniforms.uCoreCol.value.setHex(0xffffff);
      beamUniforms.uOuterCol.value.setHex(0xff4d1a);
      beamFlareSprite.material.color.setHex(0xff7b38);
      triggerBlastLight(hitWorldPt, 0xff6b2b, 7.2 * power);
    }

    const norm = hitWorldPt.clone().normalize();
    _beamOrig.copy(norm).multiplyScalar(R_CRUST_OUT * 6.5).add(new THREE.Vector3(1.1, 1.5, 0.8));
    _beamDir.subVectors(_beamOrig, hitWorldPt);
    const len = _beamDir.length();
    _beamDir.normalize();

    beamCoreMesh.position.copy(hitWorldPt);
    beamSheathMesh.position.copy(hitWorldPt);
    beamCoreMesh.quaternion.setFromUnitVectors(_beamUp, _beamDir);
    beamSheathMesh.quaternion.copy(beamCoreMesh.quaternion);

    const wScale = (mode === 'solar' ? 2.2 : (mode === 'cryo' ? 1.25 : 1.0)) * (0.7 + power * 0.45);
    beamCoreMesh.scale.set(wScale, len, wScale);
    beamSheathMesh.scale.set(wScale, len, wScale);
    beamFlareSprite.position.copy(hitWorldPt).addScaledVector(norm, 0.03);
    const fl = (0.20 + 0.06 * Math.sin(beamUniforms.uTime.value * 30.0)) * Math.min(wScale, 1.45);
    beamFlareSprite.scale.set(fl, fl, fl);

    // Emit surface impact plasma sparks along normal
    const pScale = cfg.particleScale ?? 1.0;
    const spCount = Math.max(1, Math.round(4 * pScale));
    let spawned = 0;
    const hitM = hitWorldPt.clone().divideScalar(SCENE_PER_M);
    for (let i = 0; i < MAX_EJECTA && spawned < spCount; i++) {
      const ep = ejectaPool[i];
      if (ep.alive) continue;
      ep.alive = true;
      ep.useGravity = false;
      ep.isSuction = false;
      ep.rx = hitM.x;
      ep.ry = hitM.y;
      ep.rz = hitM.z;
      const spd = 2500 + Math.random() * 4800;
      ep.vx = (norm.x + (Math.random() - 0.5) * 1.4) * spd;
      ep.vy = (norm.y + (Math.random() - 0.5) * 1.4) * spd;
      ep.vz = (norm.z + (Math.random() - 0.5) * 1.4) * spd;
      ep.age = 0;
      ep.maxAge = 0.25 + Math.random() * 0.4;
      if (mode === 'cryo') { ep.r = 0.55; ep.g = 0.92; ep.b = 1.0; }
      else if (mode === 'solar') { ep.r = 1.0; ep.g = 0.85; ep.b = 0.28; }
      else { ep.r = 1.0; ep.g = 0.46; ep.b = 0.15; }
      spawned++;
    }
  }

  // Pre-Launch Animated Pulse RK4 Trajectory Line
  const PREVIEW_PTS = 96;
  const previewPositions = new Float32Array(PREVIEW_PTS * 3);
  const previewProgress = new Float32Array(PREVIEW_PTS);
  for (let i = 0; i < PREVIEW_PTS; i++) {
    previewProgress[i] = i / (PREVIEW_PTS - 1);
  }
  const previewGeo = new THREE.BufferGeometry();
  previewGeo.setAttribute('position', new THREE.BufferAttribute(previewPositions, 3));
  previewGeo.setAttribute('aProg', new THREE.BufferAttribute(previewProgress, 1));

  const previewColor = new THREE.Color(0xff7b38);
  const previewMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: previewColor },
      uTime: { value: 0 }
    },
    vertexShader: /* glsl */ `
      attribute float aProg;
      varying float vProg;
      void main() {
        vProg = aProg;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      varying float vProg;
      void main() {
        float flow = fract(vProg * 7.0 - uTime * 2.2);
        float dash = smoothstep(0.0, 0.25, flow) * smoothstep(0.95, 0.45, flow);
        float baseAlpha = mix(0.28, 0.95, dash) * smoothstep(0.0, 0.08, vProg);
        vec3 col = mix(uColor, vec3(1.0, 0.96, 0.85), dash * 0.48);
        gl_FragColor = vec4(col, baseAlpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  previewMat.color = previewColor;
  const previewLine = new THREE.Line(previewGeo, previewMat);
  previewLine.visible = false;
  previewLine.frustumCulled = false;
  impactWorldGroup.add(previewLine);

  // Holographic Ground-Zero Targeting Reticle + Predicted Crater Blast Ring
  const reticleGroup = new THREE.Group();
  const reticleCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffedd5, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  const reticleCoreDot = new THREE.Mesh(new THREE.CircleGeometry(0.011, 20), reticleCoreMat);
  const reticleInner = new THREE.Mesh(
    new THREE.RingGeometry(0.026, 0.033, 36),
    new THREE.MeshBasicMaterial({ color: 0xff6b35, side: THREE.DoubleSide, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const reticleOuter = new THREE.Mesh(
    new THREE.RingGeometry(0.056, 0.062, 48, 1, 0, Math.PI * 1.65),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const reticleBlastRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  reticleBlastRing.scale.setScalar(0.05);
  reticleGroup.add(reticleCoreDot, reticleInner, reticleOuter, reticleBlastRing);
  reticleGroup.visible = false;
  impactWorldGroup.add(reticleGroup);

  function setPredictedBlastRadius(angRad, colorHex = 0xf97316) {
    const rVis = Math.min(1.15, Math.max(0.045, angRad * R_CRUST_OUT));
    reticleBlastRing.scale.setScalar(rVis);
    reticleBlastRing.material.color.setHex(colorHex);
    reticleInner.material.color.setHex(colorHex);
  }

  function createAsteroidMesh(diamM, compKey) {
    const comp = COMPOSITIONS[compKey] || COMPOSITIONS.stony;
    const trueSceneR = (diamM * 0.5) * SCENE_PER_M;
    const visR = Math.max(
      0.024 + Math.min(0.065, Math.log10(Math.max(1, diamM)) * 0.012),
      trueSceneR
    );

    const detail = cfg.lowPolyMode ? 1 : (diamM > 50000 ? 3 : 2);
    const rawGeo = new THREE.IcosahedronGeometry(visR, detail);
    const posAttr = rawGeo.attributes.position;
    const seed = Math.random() * 100.0;
    const irreg = diamM > 400000 ? 0.045 : (compKey === 'tungsten' ? 0.04 : 0.28);

    const pitDirs = [];
    for (let c = 0; c < 6; c++) {
      const angA = seed + c * 2.17;
      const zP = -0.8 + (c / 5) * 1.6;
      const rXY = Math.sqrt(Math.max(0, 1 - zP * zP));
      pitDirs.push({
        dir: new THREE.Vector3(Math.cos(angA) * rXY, zP, Math.sin(angA) * rXY).normalize(),
        rad: 0.34 + (c % 3) * 0.14
      });
    }

    const tmp = new THREE.Vector3();
    const nDir = new THREE.Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      tmp.fromBufferAttribute(posAttr, i);
      nDir.copy(tmp).normalize();
      const ridgeNoise = Math.sin(nDir.x * 4.8 + seed) * Math.cos(nDir.y * 4.2 - seed)
                       + 0.45 * Math.sin((nDir.z * 7.6 - nDir.x * 5.9) + seed * 1.7);
      let scale = 1.0 + irreg * ridgeNoise * 0.42;

      if (compKey !== 'tungsten' && !cfg.lowPolyMode) {
        for (let c = 0; c < pitDirs.length; c++) {
          const p = pitDirs[c];
          const ang = Math.acos(Math.max(-1, Math.min(1, nDir.dot(p.dir))));
          if (ang < p.rad) {
            const x = ang / p.rad;
            const pit = (1.0 - x * x) * 0.16;
            const rim = Math.exp(-Math.pow((x - 0.85) / 0.18, 2)) * 0.05;
            scale += rim - pit;
          }
        }
      }
      tmp.multiplyScalar(scale);
      posAttr.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }

    const geo = cfg.lowPolyMode ? rawGeo.toNonIndexed() : rawGeo;
    if (cfg.lowPolyMode) rawGeo.dispose();
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: comp.color,
      emissive: new THREE.Color(comp.emissive),
      emissiveIntensity: 0.45,
      roughness: comp.rough,
      metalness: comp.metal,
      flatShading: !!cfg.lowPolyMode
    });
    const mesh = new THREE.Mesh(geo, mat);

    const plasmaGeo = new THREE.SphereGeometry(visR * 1.52, cfg.lowPolyMode ? 10 : 20, cfg.lowPolyMode ? 8 : 14);
    const plasmaMat = new THREE.ShaderMaterial({
      uniforms: {
        uHeat: { value: 0.0 },
        uTime: { value: 0.0 },
        uIsIce: { value: compKey === 'ice' ? 1.0 : 0.0 }
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocalDir;
        varying vec3 vNormV;
        varying vec3 vViewPos;
        void main() {
          vec3 p = position;
          if (p.z < 0.0) p.z *= 1.85;
          vLocalDir = normalize(position);
          vNormV = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uHeat;
        uniform float uTime;
        uniform float uIsIce;
        varying vec3 vLocalDir;
        varying vec3 vNormV;
        varying vec3 vViewPos;
        void main() {
          if (uHeat <= 0.01) discard;
          float frontBias = smoothstep(-0.65, 0.85, vLocalDir.z);
          float rim = pow(1.0 - abs(dot(normalize(vNormV), normalize(vViewPos))), 1.35);
          float streak = 0.78 + 0.22 * sin(vLocalDir.x * 16.0 + vLocalDir.y * 14.0 - uTime * 28.0);
          vec3 hotCol = mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.96, 0.78), frontBias * clamp(uHeat * 1.2, 0.0, 1.0));
          if (uIsIce > 0.5) {
            hotCol = mix(vec3(0.28, 0.82, 1.0), vec3(0.95, 0.99, 1.0), frontBias);
          }
          float alpha = clamp((frontBias * 0.75 + rim * 0.55) * streak * uHeat, 0.0, 0.95);
          gl_FragColor = vec4(hotCol * (0.9 + uHeat * 0.8), alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const plasmaMesh = new THREE.Mesh(plasmaGeo, plasmaMat);
    mesh.add(plasmaMesh);

    return { mesh, mat, plasmaMesh, plasmaMat, visR };
  }

  function spawnAsteroid({ posM, velMS, diamM, dens, yieldPa, comp, name, canSplit = true }) {
    const compCfg = COMPOSITIONS[comp] || COMPOSITIONS.stony;
    const r0 = diamM * 0.5;
    const massKg = (4 / 3) * Math.PI * r0 * r0 * r0 * dens;
    const { mesh, mat, plasmaMesh, plasmaMat, visR } = createAsteroidMesh(diamM, comp);
    mesh.position.copy(posM).multiplyScalar(SCENE_PER_M);
    impactWorldGroup.add(mesh);

    const TRAIL_MAX = 96;
    const trailBuf = new Float32Array(TRAIL_MAX * 3);
    const trailColBuf = new Float32Array(TRAIL_MAX * 3);
    for (let i = 0; i < TRAIL_MAX; i++) {
      trailBuf[i * 3] = mesh.position.x;
      trailBuf[i * 3 + 1] = mesh.position.y;
      trailBuf[i * 3 + 2] = mesh.position.z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailBuf, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColBuf, 3));
    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    impactWorldGroup.add(trailLine);

    const astId = nextAsteroidId++;
    asteroids.push({
      id: astId,
      name: name || `${compCfg.name} (${fmtLength(diamM)})`,
      rx: posM.x, ry: posM.y, rz: posM.z,
      vx: velMS.x, vy: velMS.y, vz: velMS.z,
      diamM, r0, rEffM: r0,
      massKg, initMassKg: massKg,
      dens, yieldPa, comp,
      ablationQ: compCfg.ablationQ,
      canSplit,
      fragmenting: false,
      plasmaHeat: 0,
      minDistM: posM.length(),
      ageSec: 0,
      wakeAccum: 0,
      spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      spinSpeed: 0.8 + Math.random() * 2.8,
      mesh, mat, plasmaMesh, plasmaMat, visR,
      trailLine, trailGeo, trailMat, trailBuf, trailColBuf, trailCount: 1, trailAccum: 0
    });
    return astId;
  }

  function disposeAsteroid(ast) {
    impactWorldGroup.remove(ast.mesh);
    impactWorldGroup.remove(ast.trailLine);
    ast.mesh.geometry.dispose();
    ast.mat.dispose();
    ast.plasmaMesh.geometry.dispose();
    ast.plasmaMat.dispose();
    ast.trailGeo.dispose();
    ast.trailMat.dispose();
  }

  // Thermonuclear Guided MIRV Missiles
  function spawnMissile({ startPosScene, targetWorldPt, speedScenePerSec = 3.2 }) {
    const grp = new THREE.Group();
    const bodyGeo = new THREE.CylinderGeometry(0.012, 0.018, 0.11, 8);
    bodyGeo.rotateX(Math.PI / 2);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0, metalness: 0.7, roughness: 0.3, emissive: 0x334155, emissiveIntensity: 0.4
    });
    const noseGeo = new THREE.ConeGeometry(0.012, 0.036, 8);
    noseGeo.rotateX(Math.PI / 2);
    noseGeo.translate(0, 0, 0.072);
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xf97316, emissive: 0xff4500, emissiveIntensity: 0.8
    });
    const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowSpriteTex, color: 0xffb74d, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    glowSprite.scale.set(0.14, 0.14, 0.14);
    glowSprite.position.set(0, 0, -0.06);
    grp.add(new THREE.Mesh(bodyGeo, bodyMat), new THREE.Mesh(noseGeo, noseMat), glowSprite);
    grp.position.copy(startPosScene);
    impactWorldGroup.add(grp);

    const TRAIL_MAX = 48;
    const trailBuf = new Float32Array(TRAIL_MAX * 3);
    const trailColBuf = new Float32Array(TRAIL_MAX * 3);
    for (let i = 0; i < TRAIL_MAX; i++) {
      trailBuf[i * 3] = startPosScene.x;
      trailBuf[i * 3 + 1] = startPosScene.y;
      trailBuf[i * 3 + 2] = startPosScene.z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailBuf, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColBuf, 3));
    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    impactWorldGroup.add(trailLine);

    const dir = targetWorldPt.clone().sub(startPosScene).normalize();
    missiles.push({
      grp, bodyGeo, bodyMat, noseGeo, noseMat,
      trailLine, trailGeo, trailMat, trailBuf, trailColBuf, trailCount: 1, trailAccum: 0,
      pos: startPosScene.clone(),
      vel: dir.multiplyScalar(speedScenePerSec),
      target: targetWorldPt.clone(),
      speed: speedScenePerSec,
      age: 0,
      wakeAccum: 0
    });
  }

  function disposeMissile(m) {
    impactWorldGroup.remove(m.grp);
    impactWorldGroup.remove(m.trailLine);
    m.bodyGeo.dispose(); m.bodyMat.dispose();
    m.noseGeo.dispose(); m.noseMat.dispose();
    m.trailGeo.dispose(); m.trailMat.dispose();
  }

  // Micro Black Hole Singularity with Relativistic Photon Ring & Accretion Disk
  function spawnBlackHole({ posM, velMS, power = 1.0 }) {
    const grp = new THREE.Group();
    const pScale = Math.pow(power, 0.25);
    const coreGeo = new THREE.SphereGeometry(0.088 * pScale, 28, 20);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.renderOrder = 2;

    const haloGeo = new THREE.SphereGeometry(0.128 * pScale, 28, 20);
    const haloMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
          float rim = pow(1.0 - ndv, 4.4);
          float innerCut = smoothstep(0.20, 0.48, 1.0 - ndv);
          float shimmer = 0.82 + 0.18 * sin(vN.x * 20.0 - uTime * 10.0);
          vec3 col = mix(vec3(0.46, 0.14, 0.92), vec3(1.0, 0.72, 0.42), rim);
          gl_FragColor = vec4(col * 0.92, clamp(rim * innerCut * 0.68 * shimmer, 0.0, 0.68));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.renderOrder = 3;

    const diskGeo = new THREE.RingGeometry(0.115 * pScale, 0.39 * Math.pow(power, 0.28), 64);
    const diskMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 c = vUv - 0.5;
          float r = length(c) * 2.0;
          float a = atan(c.y, c.x);
          float ring = smoothstep(0.18, 0.34, r) * smoothstep(1.0, 0.38, r);
          float swirl = 0.32 + 0.68 * pow(0.5 + 0.5 * sin(a * 4.0 + r * 22.0 - uTime * 11.0), 2.0);
          vec3 col = mix(vec3(0.52, 0.16, 0.96), vec3(1.0, 0.74, 0.36), smoothstep(0.40, 0.78, swirl));
          gl_FragColor = vec4(col * 0.92, clamp(ring * swirl * 0.86, 0.0, 0.85));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const diskMesh = new THREE.Mesh(diskGeo, diskMat);
    diskMesh.rotation.x = Math.PI * 0.36;
    diskMesh.rotation.y = 0.25;

    grp.add(coreMesh, haloMesh, diskMesh);
    grp.position.copy(posM).multiplyScalar(SCENE_PER_M);
    impactWorldGroup.add(grp);

    blackholes.push({
      grp, coreGeo, coreMat, haloGeo, haloMat, diskGeo, diskMat,
      rx: posM.x, ry: posM.y, rz: posM.z,
      vx: velMS.x, vy: velMS.y, vz: velMS.z,
      power,
      age: 0,
      suckAccum: 0
    });
  }

  function disposeBlackHole(bh) {
    impactWorldGroup.remove(bh.grp);
    bh.coreGeo.dispose(); bh.coreMat.dispose();
    bh.haloGeo.dispose(); bh.haloMat.dispose();
    bh.diskGeo.dispose(); bh.diskMat.dispose();
  }

  function syncCraterUniforms() {
    impactUniforms.uImpactCount.value = craterRecords.length;
    for (let i = 0; i < craterRecords.length; i++) {
      const c = craterRecords[i];
      impactUniforms.uImpacts.value[i].set(c.dir.x, c.dir.y, c.dir.z, c.rad);
      impactUniforms.uImpactMeta.value[i].set(c.age, c.heat, c.isOcean, c.scarType);
    }
    impactUniforms.uGlobalMelt.value = vitals.globalMelt;
    if (impactUniforms.uGlobalFreeze) impactUniforms.uGlobalFreeze.value = vitals.globalFreeze || 0;
    if (impactUniforms.uGlowMult) impactUniforms.uGlowMult.value = cfg.craterGlow ?? 1.0;
    if (impactUniforms.uAtmoGlow) impactUniforms.uAtmoGlow.value = cfg.atmoGlow ?? 1.0;
  }

  function addSurfaceCrater(localDir, angularRad, heatPower, isOcean, scarType = 0) {
    const code = typeof scarType === 'boolean' ? (scarType ? 1.0 : 0.0) : Number(scarType || 0);
    const maxCap = Math.max(4, Math.min(24, Math.round(cfg.maxCraters ?? 24)));
    const rec = {
      dir: localDir.clone().normalize(),
      rad: Math.min(1.35, Math.max(0.012, angularRad)),
      age: 0,
      heat: heatPower,
      isOcean: isOcean ? 1.0 : 0.0,
      scarType: code
    };
    while (craterRecords.length >= maxCap) {
      craterRecords.shift();
    }
    craterRecords.push(rec);
    syncCraterUniforms();
  }

  // Smooth Blast-Front Shader Spherical Shockwave
  function spawnSphericalShockwave(localDir, maxAngleRad, colorHex, speedRadPerSec, ringWidthRad, altScale = 1.008) {
    const SEG = cfg.lowPolyMode ? 24 : 72;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array((SEG + 1) * 2 * 3);
    const uvs = new Float32Array((SEG + 1) * 2 * 2);
    const indices = [];
    for (let i = 0; i <= SEG; i++) {
      const uT = i / SEG;
      uvs[i * 4] = uT; uvs[i * 4 + 1] = 0.0;
      uvs[i * 4 + 2] = uT; uvs[i * 4 + 3] = 1.0;
    }
    for (let i = 0; i < SEG; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uFade: { value: 1.0 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uFade;
        varying vec2 vUv;
        void main() {
          float front = pow(vUv.y, 4.5);
          float tail = smoothstep(0.0, 0.72, vUv.y) * 0.34;
          vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), front * 0.75);
          float alpha = (front + tail) * uFade;
          if (alpha < 0.005) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    impactSurfaceGroup.add(mesh);

    const u = new THREE.Vector3(0, 1, 0).cross(localDir);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0).cross(localDir);
    u.normalize();
    const v = localDir.clone().cross(u).normalize();

    shockwaves.push({
      mesh, geo, mat, positions, SEG,
      dir: localDir.clone().normalize(), u, v,
      angle: 0.008,
      maxAngle: Math.min(Math.PI * 0.96, maxAngleRad),
      speed: speedRadPerSec,
      width: ringWidthRad,
      radius: R_CRUST_OUT * altScale
    });
  }

  function updateShockwaves(dt) {
    for (let s = shockwaves.length - 1; s >= 0; s--) {
      const sw = shockwaves[s];
      sw.angle += sw.speed * dt;
      const prog = sw.angle / sw.maxAngle;
      if (prog >= 1.0) {
        impactSurfaceGroup.remove(sw.mesh);
        sw.geo.dispose();
        sw.mat.dispose();
        shockwaves.splice(s, 1);
        continue;
      }
      sw.mat.uniforms.uFade.value = Math.pow(1.0 - prog, 1.45) * 0.92;
      const aOut = sw.angle;
      const aIn = Math.max(0.002, sw.angle - sw.width * (0.45 + 0.75 * prog));
      const cosO = Math.cos(aOut), sinO = Math.sin(aOut);
      const cosI = Math.cos(aIn), sinI = Math.sin(aIn);
      const { dir, u, v, positions, SEG, radius } = sw;

      for (let i = 0; i <= SEG; i++) {
        const t = (i / SEG) * Math.PI * 2;
        const ct = Math.cos(t), st = Math.sin(t);
        const tx = u.x * ct + v.x * st;
        const ty = u.y * ct + v.y * st;
        const tz = u.z * ct + v.z * st;

        const idx = i * 6;
        positions[idx]     = (dir.x * cosI + tx * sinI) * radius;
        positions[idx + 1] = (dir.y * cosI + ty * sinI) * radius;
        positions[idx + 2] = (dir.z * cosI + tz * sinI) * radius;
        positions[idx + 3] = (dir.x * cosO + tx * sinO) * radius;
        positions[idx + 4] = (dir.y * cosO + ty * sinO) * radius;
        positions[idx + 5] = (dir.z * cosO + tz * sinO) * radius;
      }
      sw.geo.attributes.position.needsUpdate = true;
    }
  }

  // Volumetric Turbulent Plasma Fireball + Optional Ocean/Atmo Vapor Dome + Faceted Low Poly option
  function spawnFireball(localDir, maxRadiusScene, colorHex, altOffset = 0.0, duration = 1.6, isOcean = false) {
    const geo = cfg.lowPolyMode ? new THREE.IcosahedronGeometry(1.0, 1) : new THREE.SphereGeometry(1.0, 26, 18);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uProg: { value: 0.0 },
        uIsOcean: { value: isOcean ? 1.0 : 0.0 }
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalV;
        varying vec3 vLocal;
        varying vec3 vViewDir;
        void main() {
          vLocal = position;
          vNormalV = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uProg;
        uniform float uIsOcean;
        varying vec3 vNormalV;
        varying vec3 vLocal;
        varying vec3 vViewDir;
        void main() {
          float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
          float boil = 0.65 + 0.35 * sin(vLocal.x * 11.0 + uProg * 8.0) * cos(vLocal.y * 12.0 - uProg * 6.0) * sin(vLocal.z * 10.0);
          float core = smoothstep(0.15, 0.88, ndv) * (1.0 - uProg * 0.72);
          vec3 col = mix(vec3(0.45, 0.12, 0.02), uColor, clamp(boil * (1.2 - uProg * 0.5), 0.0, 1.0));
          col = mix(col, vec3(1.0, 0.98, 0.88), core * (1.0 - uProg));
          if (uIsOcean > 0.5 && uProg > 0.32) {
            col = mix(col, vec3(0.78, 0.94, 1.0), smoothstep(0.32, 0.85, uProg) * 0.62);
          }
          float alpha = pow(max(0.0, 1.0 - uProg), 1.55) * smoothstep(0.0, 0.35, ndv + 0.15) * 0.96;
          if (alpha < 0.005) discard;
          gl_FragColor = vec4(col * (1.3 - uProg * 0.5), alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(localDir).multiplyScalar(R_CRUST_OUT + altOffset);
    mesh.scale.setScalar(0.01);
    impactSurfaceGroup.add(mesh);
    fireballs.push({ mesh, geo, mat, age: 0, duration, maxRadius: maxRadiusScene });
  }

  function updateFireballs(dt) {
    for (let i = fireballs.length - 1; i >= 0; i--) {
      const fb = fireballs[i];
      fb.age += dt;
      const p = fb.age / fb.duration;
      if (p >= 1.0) {
        impactSurfaceGroup.remove(fb.mesh);
        fb.geo.dispose();
        fb.mat.dispose();
        fireballs.splice(i, 1);
        continue;
      }
      const ease = 1.0 - Math.pow(1.0 - p, 3.2);
      fb.mesh.scale.setScalar(0.01 + fb.maxRadius * ease);
      fb.mat.uniforms.uProg.value = p;
    }
  }

  // Incandescent Debris Ring for Mega-Impacts
  function spawnOrbitalDebrisRing(impactDirLocal, energyMt) {
    if (energyMt < 4e7) return;
    const pScale = cfg.particleScale ?? 1.0;
    const count = Math.max(80, Math.round(420 * pScale));
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const n = impactDirLocal.clone().normalize();
    const t1 = new THREE.Vector3(0, 1, 0).cross(n);
    if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0).cross(n);
    t1.normalize();
    const t2 = n.clone().cross(t1).normalize();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = R_CRUST_OUT * (1.16 + Math.random() * 0.58);
      const yOff = (Math.random() - 0.5) * 0.14;
      const p = new THREE.Vector3()
        .addScaledVector(t1, Math.cos(a) * r)
        .addScaledVector(t2, Math.sin(a) * r)
        .addScaledVector(n, yOff);
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      const hot = Math.random();
      col[i * 3] = 1.0;
      col[i * 3 + 1] = 0.45 + hot * 0.45;
      col[i * 3 + 2] = 0.12 + hot * 0.25;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.075,
      map: glowSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const pts = new THREE.Points(geo, mat);
    impactSurfaceGroup.add(pts);
    debrisRings.push({ pts, geo, mat, age: 0, maxAge: 18.0, spinAxis: n });
  }

  function updateDebrisRings(dt) {
    for (let i = debrisRings.length - 1; i >= 0; i--) {
      const dr = debrisRings[i];
      dr.age += dt;
      if (dr.age >= dr.maxAge) {
        impactSurfaceGroup.remove(dr.pts);
        dr.geo.dispose();
        dr.mat.dispose();
        debrisRings.splice(i, 1);
        continue;
      }
      dr.pts.rotateOnAxis(dr.spinAxis, dt * 0.28);
      dr.mat.opacity = 0.85 * Math.pow(1.0 - dr.age / dr.maxAge, 1.3);
    }
  }

  // Shed Ablation Sparks During Atmospheric Entry or Missile Thrust
  function spawnMeteorWake(ast, count = 3) {
    const pScale = cfg.particleScale ?? 1.0;
    const adjCount = Math.max(1, Math.round(count * pScale));
    const spd = Math.hypot(ast.vx, ast.vy, ast.vz);
    if (spd < 100) return;
    const bx = -ast.vx / spd, by = -ast.vy / spd, bz = -ast.vz / spd;
    let spawned = 0;
    for (let i = 0; i < MAX_EJECTA && spawned < adjCount; i++) {
      const ep = ejectaPool[i];
      if (ep.alive) continue;
      const spread = 0.24;
      ep.alive = true;
      ep.useGravity = false;
      ep.isSuction = false;
      ep.rx = ast.rx + (Math.random() - 0.5) * 35000;
      ep.ry = ast.ry + (Math.random() - 0.5) * 35000;
      ep.rz = ast.rz + (Math.random() - 0.5) * 35000;
      const dragSpd = spd * (0.14 + Math.random() * 0.22);
      ep.vx = (bx + (Math.random() - 0.5) * spread) * dragSpd;
      ep.vy = (by + (Math.random() - 0.5) * spread) * dragSpd;
      ep.vz = (bz + (Math.random() - 0.5) * spread) * dragSpd;
      ep.age = 0;
      ep.maxAge = 0.45 + Math.random() * 0.65;
      if (ast.comp === 'ice') {
        ep.r = 0.55; ep.g = 0.90; ep.b = 1.0;
      } else {
        ep.r = 1.0; ep.g = 0.55 + Math.random() * 0.35; ep.b = 0.14 + Math.random() * 0.2;
      }
      spawned++;
    }
  }

  function spawnBlackHoleSuction(bh) {
    const pScale = cfg.particleScale ?? 1.0;
    const count = Math.max(1, Math.round(4 * pScale));
    let spawned = 0;
    for (let i = 0; i < MAX_EJECTA && spawned < count; i++) {
      const ep = ejectaPool[i];
      if (ep.alive) continue;
      ep.alive = true;
      ep.useGravity = false;
      ep.isSuction = true;
      const rnd = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const startPosM = rnd.multiplyScalar(R_EARTH_M * (1.02 + Math.random() * 0.25));
      ep.rx = startPosM.x;
      ep.ry = startPosM.y;
      ep.rz = startPosM.z;
      const toBh = new THREE.Vector3(bh.rx - ep.rx, bh.ry - ep.ry, bh.rz - ep.rz).normalize();
      const spd = 120000 + Math.random() * 80000;
      ep.vx = toBh.x * spd;
      ep.vy = toBh.y * spd;
      ep.vz = toBh.z * spd;
      ep.age = 0;
      ep.maxAge = 0.42;
      ep.r = 0.72; ep.g = 0.38; ep.b = 1.0;
      spawned++;
    }
  }

  function spawnEjectaPlume(worldPosM, impactSpeedMS, energyMt, isOcean, isAirburst, mode = 'magma') {
    const pScale = cfg.particleScale ?? 1.0;
    const logE = Math.max(0, Math.log10(Math.max(1e-2, energyMt)) + 2);
    const count = Math.min(340, Math.floor((34 + logE * 24) * pScale));
    const norm = worldPosM.clone().normalize();
    const u = new THREE.Vector3(0, 1, 0).cross(norm);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0).cross(norm);
    u.normalize();
    const v = norm.clone().cross(u).normalize();

    const baseV = isAirburst
      ? Math.min(4800, impactSpeedMS * 0.30)
      : Math.min(13800, 1500 + Math.pow(Math.max(0.1, energyMt), 0.14) * 950);

    let spawned = 0;
    for (let i = 0; i < MAX_EJECTA && spawned < count; i++) {
      const ep = ejectaPool[i];
      if (ep.alive) continue;
      const az = Math.random() * Math.PI * 2;
      const elev = isAirburst ? (Math.random() * Math.PI * 0.48) : (0.28 + Math.random() * 1.12);
      const spd = baseV * (0.35 + Math.random() * 0.95);
      const ce = Math.cos(elev), se = Math.sin(elev);
      const ca = Math.cos(az), sa = Math.sin(az);
      const dirX = norm.x * se + (u.x * ca + v.x * sa) * ce;
      const dirY = norm.y * se + (u.y * ca + v.y * sa) * ce;
      const dirZ = norm.z * se + (u.z * ca + v.z * sa) * ce;

      ep.alive = true;
      ep.useGravity = true;
      ep.isSuction = false;
      ep.rx = worldPosM.x + norm.x * 16000;
      ep.ry = worldPosM.y + norm.y * 16000;
      ep.rz = worldPosM.z + norm.z * 16000;
      ep.vx = dirX * spd;
      ep.vy = dirY * spd;
      ep.vz = dirZ * spd;
      ep.age = 0;
      ep.maxAge = 2.6 + Math.random() * 4.5;
      if (mode === 'void') {
        ep.r = 0.72; ep.g = 0.30; ep.b = 1.0;
      } else if (mode === 'cryo') {
        ep.r = 0.65; ep.g = 0.94; ep.b = 1.0;
      } else if (isOcean && Math.random() < 0.45) {
        ep.r = 0.72; ep.g = 0.94; ep.b = 1.0;
      } else if (isAirburst) {
        ep.r = 1.0; ep.g = 0.85; ep.b = 0.45;
      } else {
        ep.r = 1.0; ep.g = 0.45 + Math.random() * 0.45; ep.b = 0.08 + Math.random() * 0.18;
      }
      spawned++;
    }

    if (!isAirburst && (mode === 'magma' || mode === 'cryo' || mode === 'void')) {
      spawnEjectaShards(worldPosM, impactSpeedMS, energyMt, mode);
    }
  }

  const R_EARTH_SQ = R_EARTH_M * R_EARTH_M;

  function updateEjecta(dtReal, dtSim) {
    let anyAlive = false;
    let activeShards = 0;

    if (ejectaPoints.visible || ejectaPool.some((p) => p.alive)) {
      const gravMult = Math.max(0.05, cfg.gravityMult ?? 1.0);
      for (let i = 0; i < MAX_EJECTA; i++) {
        const ep = ejectaPool[i];
        const idx = i * 3;
        if (!ep.alive) {
          if (ejectaCol[idx] !== 0 || ejectaCol[idx + 1] !== 0 || ejectaCol[idx + 2] !== 0) {
            ejectaPos[idx] = 0; ejectaPos[idx + 1] = 0; ejectaPos[idx + 2] = 0;
            ejectaCol[idx] = 0; ejectaCol[idx + 1] = 0; ejectaCol[idx + 2] = 0;
          }
          continue;
        }
        ep.age += dtReal;
        if (ep.age >= ep.maxAge) {
          ep.alive = false;
          ejectaCol[idx] = 0; ejectaCol[idx + 1] = 0; ejectaCol[idx + 2] = 0;
          continue;
        }
        if (ep.useGravity) {
          const r2 = ep.rx * ep.rx + ep.ry * ep.ry + ep.rz * ep.rz;
          if (cfg.useGravity && r2 > 1e10) {
            const r = Math.sqrt(r2);
            const gScale = (-MU_EARTH * gravMult) / (r2 * r);
            ep.vx += gScale * ep.rx * dtSim;
            ep.vy += gScale * ep.ry * dtSim;
            ep.vz += gScale * ep.rz * dtSim;
          }
        }
        ep.rx += ep.vx * dtSim;
        ep.ry += ep.vy * dtSim;
        ep.rz += ep.vz * dtSim;

        if (ep.useGravity && (ep.rx * ep.rx + ep.ry * ep.ry + ep.rz * ep.rz) < R_EARTH_SQ) {
          ep.alive = false;
          ejectaCol[idx] = 0; ejectaCol[idx + 1] = 0; ejectaCol[idx + 2] = 0;
          continue;
        }

        anyAlive = true;
        const fade = Math.pow(1.0 - ep.age / ep.maxAge, 1.35);
        ejectaPos[idx]     = ep.rx * SCENE_PER_M;
        ejectaPos[idx + 1] = ep.ry * SCENE_PER_M;
        ejectaPos[idx + 2] = ep.rz * SCENE_PER_M;
        ejectaCol[idx]     = ep.r * fade;
        ejectaCol[idx + 1] = ep.g * fade;
        ejectaCol[idx + 2] = ep.b * fade;
      }
      ejectaPoints.visible = anyAlive;
      ejectaGeo.attributes.position.needsUpdate = true;
      ejectaGeo.attributes.color.needsUpdate = true;
    }

    // Update 3D Crustal Ejecta Boulders
    if (shardInst.count > 0 || shardPool.some((s) => s.alive)) {
      const gravMult = Math.max(0.05, cfg.gravityMult ?? 1.0);
      for (let i = 0; i < MAX_SHARDS; i++) {
        const sh = shardPool[i];
        if (!sh.alive) continue;
        sh.age += dtReal;
        if (sh.age >= sh.maxAge) {
          sh.alive = false;
          continue;
        }
        const r2 = sh.rx * sh.rx + sh.ry * sh.ry + sh.rz * sh.rz;
        if (cfg.useGravity && r2 > 1e10) {
          const r = Math.sqrt(r2);
          const gScale = (-MU_EARTH * gravMult) / (r2 * r);
          sh.vx += gScale * sh.rx * dtSim;
          sh.vy += gScale * sh.ry * dtSim;
          sh.vz += gScale * sh.rz * dtSim;
        }
        sh.rx += sh.vx * dtSim;
        sh.ry += sh.vy * dtSim;
        sh.rz += sh.vz * dtSim;
        if ((sh.rx * sh.rx + sh.ry * sh.ry + sh.rz * sh.rz) < R_EARTH_SQ) {
          sh.alive = false;
          continue;
        }

        const fade = 1.0 - (sh.age / sh.maxAge) * 0.7;
        _shardDummy.position.set(sh.rx * SCENE_PER_M, sh.ry * SCENE_PER_M, sh.rz * SCENE_PER_M);
        sh.rotX += dtReal * sh.rotSpeed;
        sh.rotY += dtReal * sh.rotSpeed * 0.7;
        _shardDummy.rotation.set(sh.rotX, sh.rotY, 0);
        _shardDummy.scale.setScalar(sh.scale * fade);
        _shardDummy.updateMatrix();
        shardInst.setMatrixAt(activeShards, _shardDummy.matrix);
        _shardColor.setHex(sh.colHex).multiplyScalar(0.5 + fade);
        shardInst.setColorAt(activeShards, _shardColor);
        activeShards++;
      }
      shardInst.count = activeShards;
      if (activeShards > 0) {
        shardInst.instanceMatrix.needsUpdate = true;
        if (shardInst.instanceColor) shardInst.instanceColor.needsUpdate = true;
      }
    }
  }

  function ageCraters(dt) {
    const coolMult = cfg.craterCoolMult ?? 1.0;
    if (craterRecords.length > 0 && coolMult > 0) {
      const adjDt = dt * coolMult;
      for (let i = 0; i < craterRecords.length; i++) {
        craterRecords[i].age += adjDt;
        impactUniforms.uImpactMeta.value[i].x = craterRecords[i].age;
      }
    }
  }

  function updateEffectsUniforms(timeSec, dtReal = 0.016) {
    previewMat.uniforms.uTime.value = timeSec;
    beamUniforms.uTime.value = timeSec;
    for (let i = 0; i < asteroids.length; i++) {
      asteroids[i].plasmaMat.uniforms.uTime.value = timeSec;
    }
    for (let i = 0; i < blackholes.length; i++) {
      blackholes[i].haloMat.uniforms.uTime.value = timeSec;
      blackholes[i].diskMat.uniforms.uTime.value = timeSec;
    }
    if (blastLightIntensity > 0.01) {
      blastLightIntensity *= Math.exp(-5.2 * dtReal);
      blastLight.intensity = blastLightIntensity;
    } else if (blastLightIntensity > 0) {
      blastLightIntensity = 0;
      blastLight.intensity = 0;
    }
    updateDebrisRings(dtReal);
  }

  function clearAll() {
    while (asteroids.length > 0) disposeAsteroid(asteroids.pop());
    while (missiles.length > 0) disposeMissile(missiles.pop());
    while (blackholes.length > 0) disposeBlackHole(blackholes.pop());
    while (shockwaves.length > 0) {
      const sw = shockwaves.pop();
      impactSurfaceGroup.remove(sw.mesh);
      sw.geo.dispose(); sw.mat.dispose();
    }
    while (fireballs.length > 0) {
      const fb = fireballs.pop();
      impactSurfaceGroup.remove(fb.mesh);
      fb.geo.dispose(); fb.mat.dispose();
    }
    while (debrisRings.length > 0) {
      const dr = debrisRings.pop();
      impactSurfaceGroup.remove(dr.pts);
      dr.geo.dispose(); dr.mat.dispose();
    }
    for (let i = 0; i < MAX_EJECTA; i++) ejectaPool[i].alive = false;
    for (let i = 0; i < MAX_SHARDS; i++) shardPool[i].alive = false;
    shardInst.count = 0;
    ejectaPoints.visible = false;
    beamGroup.visible = false;
    blastLightIntensity = 0;
    blastLight.intensity = 0;
    craterRecords.length = 0;
    syncCraterUniforms();
  }

  function hidePreview() {
    previewLine.visible = false;
    reticleGroup.visible = false;
  }

  return {
    asteroids,
    missiles,
    blackholes,
    shockwaves,
    fireballs,
    PREVIEW_PTS,
    previewPositions,
    previewGeo,
    previewMat,
    previewLine,
    reticleGroup,
    reticleOuter,
    setPredictedBlastRadius,
    triggerBlastLight,
    setOrbitalBeam,
    spawnAsteroid,
    disposeAsteroid,
    spawnMissile,
    disposeMissile,
    spawnBlackHole,
    disposeBlackHole,
    spawnBlackHoleSuction,
    addSurfaceCrater,
    syncCraterUniforms,
    spawnSphericalShockwave,
    updateShockwaves,
    spawnFireball,
    updateFireballs,
    spawnOrbitalDebrisRing,
    updateDebrisRings,
    spawnMeteorWake,
    spawnEjectaPlume,
    updateEjecta,
    ageCraters,
    updateEffectsUniforms,
    clearAll,
    hidePreview
  };
}
