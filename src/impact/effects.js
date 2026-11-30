import * as THREE from 'three';
import { COMPOSITIONS, R_EARTH_M, MU_EARTH, fmtLength } from './constants.js';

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

  const asteroids = [];
  const shockwaves = [];
  const fireballs = [];
  const craterRecords = []; // Mirrors impactUniforms (max 24)
  let nextAsteroidId = 1;

  const MAX_EJECTA = 1600;
  const ejectaPos = new Float32Array(MAX_EJECTA * 3);
  const ejectaCol = new Float32Array(MAX_EJECTA * 3);
  const ejectaPool = [];
  for (let i = 0; i < MAX_EJECTA; i++) {
    ejectaPool.push({ alive: false, rx: 0, ry: 0, rz: 0, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 1, r: 1, g: 0.5, b: 0.1 });
  }
  const ejectaGeo = new THREE.BufferGeometry();
  ejectaGeo.setAttribute('position', new THREE.BufferAttribute(ejectaPos, 3));
  ejectaGeo.setAttribute('color', new THREE.BufferAttribute(ejectaCol, 3));
  const ejectaMat = new THREE.PointsMaterial({
    size: 0.055,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const ejectaPoints = new THREE.Points(ejectaGeo, ejectaMat);
  ejectaPoints.frustumCulled = false;
  impactWorldGroup.add(ejectaPoints);

  // Pre-Launch Predicted RK4 Trajectory Line & Target Reticle
  const PREVIEW_PTS = 96;
  const previewPositions = new Float32Array(PREVIEW_PTS * 3);
  const previewGeo = new THREE.BufferGeometry();
  previewGeo.setAttribute('position', new THREE.BufferAttribute(previewPositions, 3));
  const previewMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 });
  const previewLine = new THREE.Line(previewGeo, previewMat);
  previewLine.visible = false;
  previewLine.frustumCulled = false;
  impactWorldGroup.add(previewLine);

  const reticleGroup = new THREE.Group();
  const reticleRingMat = new THREE.MeshBasicMaterial({ color: 0xff6b35, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false });
  const reticleInner = new THREE.Mesh(new THREE.RingGeometry(0.032, 0.044, 36), reticleRingMat);
  const reticleOuter = new THREE.Mesh(new THREE.RingGeometry(0.068, 0.076, 48), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false }));
  reticleGroup.add(reticleInner, reticleOuter);
  reticleGroup.visible = false;
  impactWorldGroup.add(reticleGroup);

  function createAsteroidMesh(diamM, compKey) {
    const comp = COMPOSITIONS[compKey] || COMPOSITIONS.stony;
    const trueSceneR = (diamM * 0.5) * SCENE_PER_M;
    const visR = Math.max(
      0.022 + Math.min(0.06, Math.log10(Math.max(1, diamM)) * 0.011),
      trueSceneR
    );

    const detail = diamM > 50000 ? 3 : 2;
    const geo = new THREE.IcosahedronGeometry(visR, detail);
    const posAttr = geo.attributes.position;
    const seed = Math.random() * 100.0;
    const irreg = diamM > 400000 ? 0.04 : (compKey === 'tungsten' ? 0.05 : 0.24);
    const tmp = new THREE.Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      tmp.fromBufferAttribute(posAttr, i);
      const n = Math.sin(tmp.x * 5.2 / visR + seed) * Math.cos(tmp.y * 4.7 / visR - seed)
              + 0.5 * Math.sin((tmp.z * 8.1 - tmp.x * 6.3) / visR + seed * 1.7);
      const scale = 1.0 + irreg * n * 0.48;
      tmp.multiplyScalar(scale);
      posAttr.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: comp.color,
      emissive: new THREE.Color(comp.emissive),
      emissiveIntensity: 0.4,
      roughness: comp.rough,
      metalness: comp.metal
    });
    const mesh = new THREE.Mesh(geo, mat);

    const plasmaGeo = new THREE.SphereGeometry(visR * 1.48, 16, 12);
    const plasmaMat = new THREE.MeshBasicMaterial({
      color: 0xff9438,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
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

    const TRAIL_MAX = 90;
    const trailBuf = new Float32Array(TRAIL_MAX * 3);
    for (let i = 0; i < TRAIL_MAX; i++) {
      trailBuf[i * 3] = mesh.position.x;
      trailBuf[i * 3 + 1] = mesh.position.y;
      trailBuf[i * 3 + 2] = mesh.position.z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailBuf, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: comp === 'ice' ? 0x7dd3fc : 0xfbbf24,
      transparent: true,
      opacity: 0.72
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    impactWorldGroup.add(trailLine);

    asteroids.push({
      id: nextAsteroidId++,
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
      spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      spinSpeed: 0.8 + Math.random() * 2.8,
      mesh, mat, plasmaMesh, plasmaMat, visR,
      trailLine, trailGeo, trailMat, trailBuf, trailCount: 1, trailAccum: 0
    });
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

  function spawnSphericalShockwave(localDir, maxAngleRad, colorHex, speedRadPerSec, ringWidthRad, altScale = 1.008) {
    const SEG = 64;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array((SEG + 1) * 2 * 3);
    const indices = [];
    for (let i = 0; i < SEG; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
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
      sw.mat.opacity = Math.pow(1.0 - prog, 1.55) * 0.88;
      const aOut = sw.angle;
      const aIn = Math.max(0.002, sw.angle - sw.width * (0.4 + 0.6 * prog));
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

  function spawnFireball(localDir, maxRadiusScene, colorHex, altOffset = 0.0, duration = 1.6) {
    const geo = new THREE.SphereGeometry(1.0, 20, 14);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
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
      const ease = 1.0 - Math.pow(1.0 - p, 3.0);
      fb.mesh.scale.setScalar(0.01 + fb.maxRadius * ease);
      fb.mat.opacity = Math.pow(1.0 - p, 1.8) * 0.95;
    }
  }

  function spawnEjectaPlume(worldPosM, impactSpeedMS, energyMt, isOcean, isAirburst) {
    const logE = Math.max(0, Math.log10(Math.max(1e-2, energyMt)) + 2);
    const count = Math.min(240, Math.floor(24 + logE * 18));
    const norm = worldPosM.clone().normalize();
    const u = new THREE.Vector3(0, 1, 0).cross(norm);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0).cross(norm);
    u.normalize();
    const v = norm.clone().cross(u).normalize();

    const baseV = isAirburst
      ? Math.min(4500, impactSpeedMS * 0.28)
      : Math.min(13500, 1400 + Math.pow(Math.max(0.1, energyMt), 0.14) * 900);

    let spawned = 0;
    for (let i = 0; i < MAX_EJECTA && spawned < count; i++) {
      const ep = ejectaPool[i];
      if (ep.alive) continue;
      const az = Math.random() * Math.PI * 2;
      const elev = isAirburst ? (Math.random() * Math.PI * 0.45) : (0.32 + Math.random() * 1.05);
      const spd = baseV * (0.35 + Math.random() * 0.95);
      const ce = Math.cos(elev), se = Math.sin(elev);
      const ca = Math.cos(az), sa = Math.sin(az);
      const dirX = norm.x * se + (u.x * ca + v.x * sa) * ce;
      const dirY = norm.y * se + (u.y * ca + v.y * sa) * ce;
      const dirZ = norm.z * se + (u.z * ca + v.z * sa) * ce;

      ep.alive = true;
      ep.rx = worldPosM.x + norm.x * 15000;
      ep.ry = worldPosM.y + norm.y * 15000;
      ep.rz = worldPosM.z + norm.z * 15000;
      ep.vx = dirX * spd;
      ep.vy = dirY * spd;
      ep.vz = dirZ * spd;
      ep.age = 0;
      ep.maxAge = 2.6 + Math.random() * 4.5;
      if (isOcean && Math.random() < 0.42) {
        ep.r = 0.72; ep.g = 0.92; ep.b = 1.0;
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
      const r2 = ep.rx * ep.rx + ep.ry * ep.ry + ep.rz * ep.rz;
      const r = Math.sqrt(r2);
      if (cfg.useGravity && r > 1e5) {
        const gScale = -MU_EARTH / (r2 * r);
        ep.vx += gScale * ep.rx * dtSim;
        ep.vy += gScale * ep.ry * dtSim;
        ep.vz += gScale * ep.rz * dtSim;
      }
      ep.rx += ep.vx * dtSim;
      ep.ry += ep.vy * dtSim;
      ep.rz += ep.vz * dtSim;

      if (Math.hypot(ep.rx, ep.ry, ep.rz) < R_EARTH_M) {
        ep.alive = false;
        continue;
      }

      anyAlive = true;
      const fade = Math.pow(1.0 - ep.age / ep.maxAge, 1.3);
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
    spawnAsteroid,
    disposeAsteroid,
    addSurfaceCrater,
    syncCraterUniforms,
    spawnSphericalShockwave,
    updateShockwaves,
    spawnFireball,
    updateFireballs,
    spawnEjectaPlume,
    updateEjecta,
    ageCraters,
    clearAll,
    hidePreview
  };
}
