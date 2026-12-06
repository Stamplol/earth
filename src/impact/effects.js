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
  const shockwaves = [];
  const fireballs = [];
  const debrisRings = [];
  const craterRecords = []; // Mirrors impactUniforms (max 24)
  let nextAsteroidId = 1;

  // Soft Glowing Ballistic Ejecta & Entry Spark Pool
  const MAX_EJECTA = 2000;
  const ejectaPos = new Float32Array(MAX_EJECTA * 3);
  const ejectaCol = new Float32Array(MAX_EJECTA * 3);
  const ejectaPool = [];
  for (let i = 0; i < MAX_EJECTA; i++) {
    ejectaPool.push({
      alive: false, rx: 0, ry: 0, rz: 0, vx: 0, vy: 0, vz: 0,
      age: 0, maxAge: 1, r: 1, g: 0.5, b: 0.1, useGravity: true
    });
  }
  const ejectaGeo = new THREE.BufferGeometry();
  ejectaGeo.setAttribute('position', new THREE.BufferAttribute(ejectaPos, 3));
  ejectaGeo.setAttribute('color', new THREE.BufferAttribute(ejectaCol, 3));
  const ejectaMat = new THREE.PointsMaterial({
    size: 0.085,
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

  function setPredictedBlastRadius(angRad) {
    const rVis = Math.min(1.1, Math.max(0.045, angRad * R_CRUST_OUT));
    reticleBlastRing.scale.setScalar(rVis);
  }

  function createAsteroidMesh(diamM, compKey) {
    const comp = COMPOSITIONS[compKey] || COMPOSITIONS.stony;
    const trueSceneR = (diamM * 0.5) * SCENE_PER_M;
    const visR = Math.max(
      0.024 + Math.min(0.065, Math.log10(Math.max(1, diamM)) * 0.012),
      trueSceneR
    );

    const detail = diamM > 50000 ? 3 : 2;
    const geo = new THREE.IcosahedronGeometry(visR, detail);
    const posAttr = geo.attributes.position;
    const seed = Math.random() * 100.0;
    const irreg = diamM > 400000 ? 0.045 : (compKey === 'tungsten' ? 0.04 : 0.26);

    // Deterministic impact craters carved directly into asteroid surface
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

      if (compKey !== 'tungsten') {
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
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: comp.color,
      emissive: new THREE.Color(comp.emissive),
      emissiveIntensity: 0.45,
      roughness: comp.rough,
      metalness: comp.metal
    });
    const mesh = new THREE.Mesh(geo, mat);

    // Directional Aerodynamic Bow-Shock Plasma Sheath (oriented along velocity in simulator update)
    const plasmaGeo = new THREE.SphereGeometry(visR * 1.52, 20, 14);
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
          // Stretch wake slightly backward along -Z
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
          // Forward stagnation nose at +Z, ionized plasma tail along -Z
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

  function syncCraterUniforms() {
    impactUniforms.uImpactCount.value = craterRecords.length;
    for (let i = 0; i < craterRecords.length; i++) {
      const c = craterRecords[i];
      impactUniforms.uImpacts.value[i].set(c.dir.x, c.dir.y, c.dir.z, c.rad);
      impactUniforms.uImpactMeta.value[i].set(c.age, c.heat, c.isOcean, c.isAirburst);
    }
    impactUniforms.uGlobalMelt.value = vitals.globalMelt;
  }

  function addSurfaceCrater(localDir, angularRad, heatPower, isOcean, isAirburst) {
    const rec = {
      dir: localDir.clone().normalize(),
      rad: Math.min(1.35, Math.max(0.012, angularRad)),
      age: 0,
      heat: heatPower,
      isOcean: isOcean ? 1.0 : 0.0,
      isAirburst: isAirburst ? 1.0 : 0.0
    };
    if (craterRecords.length >= 24) {
      craterRecords.shift();
    }
    craterRecords.push(rec);
    syncCraterUniforms();
  }

  // Smooth Blast-Front Shader Spherical Shockwave
  function spawnSphericalShockwave(localDir, maxAngleRad, colorHex, speedRadPerSec, ringWidthRad, altScale = 1.008) {
    const SEG = 72;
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

  // Volumetric Turbulent Plasma Fireball + Optional Ocean/Atmo Vapor Dome
  function spawnFireball(localDir, maxRadiusScene, colorHex, altOffset = 0.0, duration = 1.6, isOcean = false) {
    const geo = new THREE.SphereGeometry(1.0, 26, 18);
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

  // Incandescent Debris Ring for Mega-Impacts (Vesta / Theia / Super-Chicxulub)
  function spawnOrbitalDebrisRing(impactDirLocal, energyMt) {
    if (energyMt < 4e7) return;
    const count = 420;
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

  // Shed Ablation Sparks During Hypersonic Atmospheric Entry
  function spawnMeteorWake(ast, count = 3) {
    const spd = Math.hypot(ast.vx, ast.vy, ast.vz);
    if (spd < 100) return;
    const bx = -ast.vx / spd, by = -ast.vy / spd, bz = -ast.vz / spd;
    let spawned = 0;
    for (let i = 0; i < MAX_EJECTA && spawned < count; i++) {
      const ep = ejectaPool[i];
      if (ep.alive) continue;
      const spread = 0.24;
      ep.alive = true;
      ep.useGravity = false;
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

  function spawnEjectaPlume(worldPosM, impactSpeedMS, energyMt, isOcean, isAirburst) {
    const logE = Math.max(0, Math.log10(Math.max(1e-2, energyMt)) + 2);
    const count = Math.min(280, Math.floor(28 + logE * 22));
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
      ep.rx = worldPosM.x + norm.x * 16000;
      ep.ry = worldPosM.y + norm.y * 16000;
      ep.rz = worldPosM.z + norm.z * 16000;
      ep.vx = dirX * spd;
      ep.vy = dirY * spd;
      ep.vz = dirZ * spd;
      ep.age = 0;
      ep.maxAge = 2.6 + Math.random() * 4.5;
      if (isOcean && Math.random() < 0.45) {
        ep.r = 0.72; ep.g = 0.94; ep.b = 1.0;
      } else if (isAirburst) {
        ep.r = 1.0; ep.g = 0.85; ep.b = 0.45;
      } else {
        ep.r = 1.0; ep.g = 0.45 + Math.random() * 0.45; ep.b = 0.08 + Math.random() * 0.18;
      }
      spawned++;
    }
  }

  function updateEjecta(dtReal, dtSim) {
    let anyAlive = false;
    for (let i = 0; i < MAX_EJECTA; i++) {
      const ep = ejectaPool[i];
      const idx = i * 3;
      if (!ep.alive) {
        ejectaPos[idx] = 0; ejectaPos[idx + 1] = 0; ejectaPos[idx + 2] = 0;
        ejectaCol[idx] = 0; ejectaCol[idx + 1] = 0; ejectaCol[idx + 2] = 0;
        continue;
      }
      ep.age += dtReal;
      if (ep.age >= ep.maxAge) {
        ep.alive = false;
        continue;
      }
      if (ep.useGravity) {
        const r2 = ep.rx * ep.rx + ep.ry * ep.ry + ep.rz * ep.rz;
        const r = Math.sqrt(r2);
        if (cfg.useGravity && r > 1e5) {
          const gScale = -MU_EARTH / (r2 * r);
          ep.vx += gScale * ep.rx * dtSim;
          ep.vy += gScale * ep.ry * dtSim;
          ep.vz += gScale * ep.rz * dtSim;
        }
      }
      ep.rx += ep.vx * dtSim;
      ep.ry += ep.vy * dtSim;
      ep.rz += ep.vz * dtSim;

      if (ep.useGravity && Math.hypot(ep.rx, ep.ry, ep.rz) < R_EARTH_M) {
        ep.alive = false;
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
    if (anyAlive) {
      ejectaGeo.attributes.position.needsUpdate = true;
      ejectaGeo.attributes.color.needsUpdate = true;
    }
  }

  function ageCraters(dt) {
    if (craterRecords.length > 0) {
      for (let i = 0; i < craterRecords.length; i++) {
        craterRecords[i].age += dt;
        impactUniforms.uImpactMeta.value[i].x = craterRecords[i].age;
      }
    }
  }

  function updateEffectsUniforms(timeSec) {
    previewMat.uniforms.uTime.value = timeSec;
    for (let i = 0; i < asteroids.length; i++) {
      asteroids[i].plasmaMat.uniforms.uTime.value = timeSec;
    }
    updateDebrisRings(0.016);
  }

  function clearAll() {
    while (asteroids.length > 0) disposeAsteroid(asteroids.pop());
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
    ejectaPoints.visible = false;
    craterRecords.length = 0;
    syncCraterUniforms();
  }

  function hidePreview() {
    previewLine.visible = false;
    reticleGroup.visible = false;
  }

  return {
    asteroids,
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
    spawnAsteroid,
    disposeAsteroid,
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
