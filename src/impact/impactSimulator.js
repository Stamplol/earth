import * as THREE from 'three';
import { clamp01 } from '../core/math.js';
import {
  MU_EARTH,
  R_EARTH_M,
  J_PER_MT,
  RHO_EARTH,
  ATMO_TOP_M,
  ATMO_H_M,
  RHO_ATMO_0,
  SIM_BASE_SECONDS_PER_SEC,
  COMPOSITIONS,
  PRESETS,
  fmtLength,
  fmtVelocity,
  fmtEnergyMt,
  fmtMass,
  fmtStrength,
  logToDiam,
  diamToLog,
  logToVel,
  velToLog,
  logToDens,
  densToLog,
  logToYield,
  yieldToLog,
  sampleEarthTerrain
} from './constants.js';
import { computeKineticEnergyJ, evaluateImpactPhysics, createGravitySolver } from './physics.js';
import { createImpactAudio } from './audio.js';
import { createImpactEffects } from './effects.js';

export function createImpactSimulator({
  camera,
  controls = null,
  renderer,
  raycaster,
  uTime,
  textures,
  heroStageGroup,
  earthAssembly,
  hud
}) {
  const {
    R_CRUST_OUT,
    earthTiltGroup,
    earthMoonMesh,
    earthSpinGroup,
    impactUniforms,
    fullEarthMesh
  } = earthAssembly;
  const { state, dom: hudDom, setViewMode, switchBody } = hud;
  const { hoverTooltip, btnClouds, btnAutoRotate } = hudDom;

  const SCENE_PER_M = R_CRUST_OUT / R_EARTH_M;
  const M_PER_SCENE = R_EARTH_M / R_CRUST_OUT;

  // Simulator State
  const cfg = {
    presetName: 'Chicxulub (66 Ma)',
    diamM: 11000,
    velKmS: 20.0,
    comp: 'carbon',
    dens: 2200,
    yieldPa: 2.0e6,
    angleDeg: 60,
    distRe: 3.6,
    swarmCount: 8,
    launchMode: 'aim', // 'aim' | 'slingshot' | 'barrage'
    timeScale: 1.0,
    useGravity: true,
    useAtmo: true,
    useRoche: true,
    useMoon: true,
    showPreview: true,
    sfxEnabled: true
  };

  const vitals = {
    totalMt: 0,
    totalImpacts: 0,
    biosphere: 100.0,
    tempAnomalyC: 0.0,
    globalMelt: 0.0,
    earthDeltaV: 0.0
  };

  let isActive = false;
  let followTarget = false;
  let followAstId = null;
  let lastAimLocalDir = null;
  let lastAimTime = 0;
  let shakeIntensity = 0;
  const shakeOffset = new THREE.Vector3();
  const _zAxis = new THREE.Vector3(0, 0, 1);
  const _velDirTmp = new THREE.Vector3();
  const _qInvTmp = new THREE.Quaternion();
  const _camTargetTmp = new THREE.Vector3();
  const _zeroVec = new THREE.Vector3(0, 0, 0);

  const gravity = createGravitySolver({ earthTiltGroup, earthMoonMesh, M_PER_SCENE, cfg, camera });
  const audio = createImpactAudio(() => cfg.sfxEnabled);
  const effects = createImpactEffects({
    heroStageGroup,
    earthSpinGroup,
    impactUniforms,
    R_CRUST_OUT,
    SCENE_PER_M,
    cfg,
    vitals
  });

  // DOM Elements
  const elFlash = document.getElementById('impact-flash');
  const elToast = document.getElementById('impact-unlock-toast');
  const elActiveCount = document.getElementById('imp-active-count');
  const elHintBar = document.getElementById('impact-hint-bar');
  const elBioPct = document.getElementById('imp-bio-pct');
  const elBioFill = document.getElementById('imp-bio-fill');
  const elEarthBadge = document.getElementById('imp-earth-status-badge');
  const elEarthDt = document.getElementById('imp-earth-dt');
  const elEarthMelt = document.getElementById('imp-earth-melt');
  const elEarthEnergy = document.getElementById('imp-earth-energy');
  const elEarthHits = document.getElementById('imp-earth-hits');
  const elPredCoord = document.getElementById('imp-pred-coord');
  const elPredTerrain = document.getElementById('imp-pred-terrain');
  const elPredEnergy = document.getElementById('imp-pred-energy');
  const elPredCrater = document.getElementById('imp-pred-crater');
  const elLastType = document.getElementById('imp-last-type');
  const elLastReport = document.getElementById('imp-last-report');
  const elLogList = document.getElementById('imp-log-list');
  const elLogCount = document.getElementById('imp-log-count');
  const elMassPreview = document.getElementById('imp-mass-preview');

  const slDiam = document.getElementById('imp-sl-diam');
  const slVel = document.getElementById('imp-sl-vel');
  const selComp = document.getElementById('imp-sel-comp');
  const slDens = document.getElementById('imp-sl-dens');
  const slYield = document.getElementById('imp-sl-yield');
  const slAngle = document.getElementById('imp-sl-angle');
  const slDist = document.getElementById('imp-sl-dist');
  const slSwarm = document.getElementById('imp-sl-swarm');

  const valDiam = document.getElementById('imp-val-diam');
  const valVel = document.getElementById('imp-val-vel');
  const valDens = document.getElementById('imp-val-dens');
  const valYield = document.getElementById('imp-val-yield');
  const valAngle = document.getElementById('imp-val-angle');
  const valDist = document.getElementById('imp-val-dist');
  const valSwarm = document.getElementById('imp-val-swarm');

  const chkGrav = document.getElementById('imp-chk-grav');
  const chkAtmo = document.getElementById('imp-chk-atmo');
  const chkRoche = document.getElementById('imp-chk-roche');
  const chkMoon = document.getElementById('imp-chk-moon');
  const chkPrev = document.getElementById('imp-chk-prev');
  const chkSfx = document.getElementById('imp-chk-sfx');

  const impBtnFollow = document.getElementById('imp-btn-follow');
  const impBtnSpin = document.getElementById('imp-btn-spin');
  const impBtnClouds = document.getElementById('imp-btn-clouds');

  function updateActiveCountBadge() {
    elActiveCount.textContent = `${effects.asteroids.length} IN FLIGHT`;
  }

  function launchAsteroid(opts) {
    const id = effects.spawnAsteroid(opts);
    followAstId = id;
    updateActiveCountBadge();
  }

  function updateVitalsUI() {
    elBioPct.textContent = `${vitals.biosphere.toFixed(1)}%`;
    elBioFill.style.width = `${vitals.biosphere.toFixed(1)}%`;
    if (vitals.biosphere > 70) {
      elBioFill.style.background = 'linear-gradient(90deg, #22c55e, #38bdf8)';
      elEarthBadge.textContent = 'HABITABLE';
      elEarthBadge.className = 'imp-badge ok';
    } else if (vitals.biosphere > 25) {
      elBioFill.style.background = 'linear-gradient(90deg, #f59e0b, #fbbf24)';
      elEarthBadge.textContent = 'ECOLOGICAL CRISIS';
      elEarthBadge.className = 'imp-badge warn';
    } else if (vitals.globalMelt < 0.35) {
      elBioFill.style.background = 'linear-gradient(90deg, #ef4444, #f97316)';
      elEarthBadge.textContent = 'MASS EXTINCTION';
      elEarthBadge.className = 'imp-badge crit';
    } else {
      elBioFill.style.background = 'linear-gradient(90deg, #dc2626, #fb923c)';
      elEarthBadge.textContent = 'MAGMA WORLD';
      elEarthBadge.className = 'imp-badge crit';
    }

    elEarthDt.textContent = `${vitals.tempAnomalyC >= 0 ? '+' : ''}${vitals.tempAnomalyC.toFixed(1)} °C`;
    elEarthMelt.textContent = `${(vitals.globalMelt * 100).toFixed(1)}%`;
    elEarthEnergy.textContent = fmtEnergyMt(vitals.totalMt);
    const dvStr = vitals.earthDeltaV >= 1 ? `${vitals.earthDeltaV.toFixed(2)} m/s` : `${vitals.earthDeltaV.toExponential(1)} m/s`;
    elEarthHits.textContent = `${vitals.totalImpacts} · ${vitals.earthDeltaV === 0 ? '0 m/s' : dvStr}`;
  }

  function appendLogEntry(text, cls = '') {
    const item = document.createElement('div');
    item.className = `imp-log-item ${cls}`;
    item.textContent = text;
    elLogList.prepend(item);
    while (elLogList.children.length > 25) elLogList.removeChild(elLogList.lastChild);
    elLogCount.textContent = String(elLogList.children.length);
  }

  function renderImpactReport(ast, terrain, angleDeg, speedMS, r) {
    elLastType.textContent = r.severity;
    elLastType.className = `imp-badge ${r.sevClass}`;

    const extraLines = [];
    if (r.isAirburst) {
      extraLines.push(`<div class="imp-kv"><div class="imp-kv-k">ระดับความสูงระเบิด</div><div class="imp-kv-v">${(r.airburstAltM / 1000).toFixed(1)} km (Airburst)</div></div>`);
      extraLines.push(`<div class="imp-kv"><div class="imp-kv-k">รัศมีคลื่นกระแทก 5 psi</div><div class="imp-kv-v">${fmtLength(r.blast5PsiM)}</div></div>`);
    } else {
      extraLines.push(`<div class="imp-kv"><div class="imp-kv-k">หลุมอุกกาบาต / ลึก</div><div class="imp-kv-v">${fmtLength(r.finalDiamM)} / ${fmtLength(r.craterDepthM)}</div></div>`);
      extraLines.push(`<div class="imp-kv"><div class="imp-kv-k">แผ่นดินไหว · ลูกไฟ</div><div class="imp-kv-v">Mw ${r.seismicMw.toFixed(1)} · R ${fmtLength(r.fireballM)}</div></div>`);
    }

    let specialNote = '';
    if (r.mantleBreach) {
      specialNote += `<div style="font-size:0.68rem; color:#fca5a5;">🌋 ทะลุแนวแบ่งเขตโมโฮ (${terrain.mohoKm.toFixed(0)} km) ลงถึงเนื้อโลกชั้นบน!</div>`;
    }
    if (r.tsunami100kmM >= 1.0) {
      specialNote += `<div style="font-size:0.68rem; color:#7dd3fc;">🌊 สึนามิ: สูง ${fmtLength(r.tsunami100kmM)} (@100 km) · ${fmtLength(r.tsunami1000kmM)} (@1,000 km)</div>`;
    }

    elLastReport.innerHTML = `
      <div style="font-size:0.72rem; font-weight:600; color:#fff7ed;">${ast.name} @ ${terrain.coordStr}</div>
      <div style="font-size:0.65rem; color:var(--text-muted);">${terrain.terrainStr} · v = ${fmtVelocity(speedMS / 1000)} · θ = ${angleDeg.toFixed(0)}°</div>
      <div class="imp-kv-grid">
        <div class="imp-kv"><div class="imp-kv-k">พลังงานจลน์</div><div class="imp-kv-v">${fmtEnergyMt(r.energyMt)}</div></div>
        <div class="imp-kv"><div class="imp-kv-k">เทียบเท่า</div><div class="imp-kv-v">${r.chicxulubEq >= 0.05 ? `${r.chicxulubEq.toFixed(2)}× Chicxulub` : `${r.hiroshimaEq >= 1000 ? r.hiroshimaEq.toExponential(1) : r.hiroshimaEq.toFixed(0)}× Hiroshima`}</div></div>
        ${extraLines.join('')}
      </div>
      ${specialNote}
    `;

    const summary = r.isAirburst
      ? `💥 AIRBURST ${ast.name} @ ${(r.airburstAltM / 1000).toFixed(1)} km · ${fmtEnergyMt(r.energyMt)} (${terrain.coordStr})`
      : `☄️ IMPACT ${ast.name} · ${fmtEnergyMt(r.energyMt)} · Crater ${fmtLength(r.finalDiamM)} · Mw ${r.seismicMw.toFixed(1)} (${terrain.coordStr})`;
    appendLogEntry(summary, r.isAirburst ? 'airburst' : '');
  }

  function handleDetonation(ast, isAirburst, airburstAltM = 0) {
    earthSpinGroup.updateMatrixWorld();
    const worldPosM = new THREE.Vector3(ast.rx, ast.ry, ast.rz);
    const worldPosScene = worldPosM.clone().multiplyScalar(SCENE_PER_M);
    const localPos = earthSpinGroup.worldToLocal(worldPosScene.clone());
    const localDir = localPos.normalize();

    const terrain = sampleEarthTerrain(localDir, textures);
    const velVec = new THREE.Vector3(ast.vx, ast.vy, ast.vz);
    const speedMS = velVec.length();
    const radNormal = worldPosM.clone().normalize();
    const sinEntry = clamp01(-velVec.dot(radNormal) / Math.max(1, speedMS));
    const entryAngleDeg = Math.max(5, THREE.MathUtils.radToDeg(Math.asin(sinEntry)));

    const report = evaluateImpactPhysics({
      massKg: ast.massKg,
      diamM: ast.diamM,
      dens: ast.dens,
      speedMS,
      angleDeg: entryAngleDeg,
      terrain,
      isAirburst,
      airburstAltM
    });

    const trueAngRad = isAirburst
      ? (report.blast5PsiM / R_EARTH_M)
      : ((report.finalDiamM * 0.5) / R_EARTH_M);
    const visAngRad = Math.min(1.25, Math.max(0.015, trueAngRad * 1.15 + Math.min(0.025, Math.log10(Math.max(1, report.energyMt + 1)) * 0.005)));
    const heatPower = Math.min(2.4, 0.7 + Math.log10(Math.max(1, report.energyMt + 1)) * 0.19);
    effects.addSurfaceCrater(localDir, visAngRad, heatPower, terrain.isOcean, isAirburst);

    const waveMaxRad = Math.min(Math.PI * 0.94, Math.max(0.14, visAngRad * 4.2 + Math.log10(Math.max(1, report.energyMt + 1)) * 0.075));
    const fbMaxScene = Math.min(1.85, Math.max(0.06, visAngRad * R_CRUST_OUT * 1.45));
    effects.spawnFireball(
      localDir,
      fbMaxScene,
      isAirburst ? 0xbae6fd : (terrain.isOcean ? 0x38bdf8 : 0xffaa44),
      isAirburst ? 0.025 : 0.004,
      0.9 + Math.min(2.2, Math.log10(Math.max(1, report.energyMt + 1)) * 0.16),
      terrain.isOcean && !isAirburst
    );
    effects.spawnSphericalShockwave(localDir, waveMaxRad, isAirburst ? 0x38bdf8 : (terrain.isOcean ? 0x7dd3fc : 0xff7b29), 0.45 + waveMaxRad * 0.25, 0.04 + visAngRad * 0.25, isAirburst ? 1.016 : 1.007);
    if (report.energyMt >= 1000) {
      effects.spawnSphericalShockwave(localDir, Math.min(Math.PI * 0.95, waveMaxRad * 1.45), 0xfef08a, 0.72, 0.024, 1.004);
    }

    effects.spawnEjectaPlume(worldPosM, speedMS, report.energyMt, terrain.isOcean, isAirburst);
    if (!isAirburst) {
      effects.spawnOrbitalDebrisRing(localDir, report.energyMt);
    }

    if (cfg.sfxEnabled) {
      audio.playImpactSfx(report.energyMt, isAirburst);
      const logE = Math.max(0, Math.log10(Math.max(0.01, report.energyMt)) + 2);
      shakeIntensity = Math.min(0.32, Math.max(shakeIntensity, 0.018 + logE * 0.018));
      const flashOp = clamp01((logE - 3.5) / 8.5) * 0.72;
      if (flashOp > 0.03) {
        elFlash.style.opacity = flashOp.toFixed(2);
        setTimeout(() => { elFlash.style.opacity = '0'; }, 90);
      }
    }

    vitals.totalImpacts++;
    vitals.totalMt += report.energyMt;
    vitals.earthDeltaV += report.earthDv;

    if (report.energyMt >= 1e9) {
      const meltAdd = clamp01(Math.pow(report.energyMt / 5e11, 0.42));
      vitals.globalMelt = clamp01(vitals.globalMelt + meltAdd);
      vitals.biosphere = Math.max(0, vitals.biosphere - meltAdd * 100);
      vitals.tempAnomalyC = Math.min(4500, vitals.tempAnomalyC + 180 + meltAdd * 1800);
    } else if (report.energyMt >= 1e5) {
      const bioLoss = Math.min(95, Math.pow(report.energyMt / 1e8, 0.45) * 76);
      vitals.biosphere = Math.max(0, vitals.biosphere - bioLoss);
      vitals.globalMelt = clamp01(vitals.globalMelt + (report.energyMt / 2e10));
      if (vitals.globalMelt < 0.15) {
        vitals.tempAnomalyC = Math.max(-35, vitals.tempAnomalyC - Math.min(24, Math.log10(report.energyMt) * 2.2));
      } else {
        vitals.tempAnomalyC += 65;
      }
    } else if (report.energyMt >= 50) {
      vitals.biosphere = Math.max(0, vitals.biosphere - Math.min(8, Math.log10(report.energyMt) * 0.65));
      vitals.tempAnomalyC = Math.max(-12, vitals.tempAnomalyC - 0.35);
    }

    effects.syncCraterUniforms();
    updateVitalsUI();
    renderImpactReport(ast, terrain, entryAngleDeg, speedMS, report);
  }

  function triggerRocheDisruption(ast) {
    ast.canSplit = false;
    const numFrags = 4 + Math.floor(Math.random() * 3);
    const childMass = ast.massKg / numFrags;
    const childDiam = Math.cbrt((6 * childMass) / (Math.PI * ast.dens));
    const rad = new THREE.Vector3(ast.rx, ast.ry, ast.rz).normalize();
    const vel = new THREE.Vector3(ast.vx, ast.vy, ast.vz);
    const spd = vel.length();

    for (let i = 0; i < numFrags; i++) {
      const offset = (i - (numFrags - 1) * 0.5);
      const jitter = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const posM = new THREE.Vector3(ast.rx, ast.ry, ast.rz)
        .addScaledVector(vel.clone().normalize(), offset * Math.max(120000, ast.diamM * 1.4))
        .addScaledVector(jitter, Math.max(45000, ast.diamM * 0.4));
      const vChild = vel.clone()
        .addScaledVector(rad, offset * spd * 0.015)
        .addScaledVector(jitter, spd * 0.018);

      launchAsteroid({
        posM,
        velMS: vChild,
        diamM: childDiam,
        dens: ast.dens,
        yieldPa: ast.yieldPa * 0.85,
        comp: ast.comp,
        name: `${ast.name} #${i + 1}`,
        canSplit: false
      });
    }

    appendLogEntry(
      `⚡ ROCHE TIDAL BREAKUP: ${ast.name} ถูกแรงไทดัลโลกฉีกออกเป็น ${numFrags} ชิ้นที่ระยะ ${(Math.hypot(ast.rx, ast.ry, ast.rz) / R_EARTH_M).toFixed(2)} R⊕`,
      'roche'
    );
  }

  function syncSliderFills() {
    const ranges = [slDiam, slVel, slDens, slYield, slAngle, slDist, slSwarm];
    for (let i = 0; i < ranges.length; i++) {
      const el = ranges[i];
      if (!el) continue;
      const mn = Number(el.min || 0);
      const mx = Number(el.max || 100);
      const val = Number(el.value || 0);
      const pct = mx > mn ? ((val - mn) / (mx - mn)) * 100 : 0;
      el.style.setProperty('--pct', `${pct.toFixed(1)}%`);
    }
  }

  function updateAimPredictionStats(localDir, vArrMS, massKg) {
    const terrain = sampleEarthTerrain(localDir, textures);
    elPredCoord.textContent = terrain.coordStr;
    elPredTerrain.textContent = terrain.terrainStr;

    const pRamPeak = RHO_ATMO_0 * vArrMS * vArrMS;
    const likelyAirburst = cfg.useAtmo && cfg.diamM < 180 && pRamPeak > cfg.yieldPa * 4.0 && cfg.dens < 5000;
    const rep = evaluateImpactPhysics({
      massKg, diamM: cfg.diamM, dens: cfg.dens,
      speedMS: vArrMS, angleDeg: cfg.angleDeg, terrain,
      isAirburst: likelyAirburst, airburstAltM: 22000
    });
    const predAngRad = likelyAirburst
      ? (rep.blast5PsiM / R_EARTH_M)
      : ((rep.finalDiamM * 0.5) / R_EARTH_M);
    effects.setPredictedBlastRadius(predAngRad);

    elPredCrater.textContent = likelyAirburst
      ? `Airburst คาดการณ์ · 5psi ${fmtLength(rep.blast5PsiM)}`
      : `หลุม ~${fmtLength(rep.finalDiamM)} · Mw ${rep.seismicMw.toFixed(1)}`;
  }

  function syncParamLabels() {
    valDiam.textContent = fmtLength(cfg.diamM);
    valVel.textContent = fmtVelocity(cfg.velKmS);
    valDens.textContent = `${Math.round(cfg.dens).toLocaleString('en-US')} kg/m³`;
    valYield.textContent = fmtStrength(cfg.yieldPa);
    valAngle.textContent = `${cfg.angleDeg}°`;
    valDist.textContent = `${cfg.distRe.toFixed(1)} R⊕`;
    valSwarm.textContent = `${cfg.swarmCount} ลูก`;
    syncSliderFills();

    const r0 = cfg.diamM * 0.5;
    const m = (4 / 3) * Math.PI * r0 * r0 * r0 * cfg.dens;
    elMassPreview.textContent = fmtMass(m);

    const v0 = cfg.velKmS * 1000;
    const vArr = cfg.useGravity
      ? Math.sqrt(v0 * v0 + 2 * MU_EARTH * (1 / R_EARTH_M - 1 / (cfg.distRe * R_EARTH_M)))
      : v0;
    const eJ = computeKineticEnergyJ(m, vArr);
    elPredEnergy.textContent = fmtEnergyMt(eJ / J_PER_MT);

    if (lastAimLocalDir) {
      updateAimPredictionStats(lastAimLocalDir, vArr, m);
    }
  }

  function applyPreset(presetKey) {
    const p = PRESETS[presetKey];
    if (!p) return;
    cfg.presetName = p.name;
    cfg.diamM = p.diamM;
    cfg.velKmS = p.velKmS;
    cfg.comp = p.comp;
    cfg.dens = p.dens;
    cfg.yieldPa = p.yieldPa;
    cfg.angleDeg = p.angle;
    cfg.distRe = p.distRe;

    slDiam.value = diamToLog(cfg.diamM);
    slVel.value = velToLog(cfg.velKmS);
    selComp.value = cfg.comp;
    slDens.value = densToLog(cfg.dens);
    slYield.value = yieldToLog(cfg.yieldPa);
    slAngle.value = cfg.angleDeg;
    slDist.value = Math.round(cfg.distRe * 10);

    document.querySelectorAll('#imp-preset-grid .imp-preset-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === presetKey);
    });
    syncParamLabels();
  }

  function fireAtWorldPoint(worldHitPoint) {
    audio.ensureAudio();
    audio.playLaunchWhoosh(cfg.velKmS);
    const count = cfg.launchMode === 'barrage' ? cfg.swarmCount : 1;
    for (let i = 0; i < count; i++) {
      const hitPt = worldHitPoint.clone();
      let ang = cfg.angleDeg;
      let dist = cfg.distRe;
      let vel = cfg.velKmS;
      let diam = cfg.diamM;
      if (count > 1) {
        const spread = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.9);
        hitPt.add(spread).normalize().multiplyScalar(R_CRUST_OUT);
        ang = Math.max(10, Math.min(88, cfg.angleDeg + (Math.random() - 0.5) * 28));
        dist = cfg.distRe + i * 0.32 + Math.random() * 0.25;
        vel = cfg.velKmS * (0.88 + Math.random() * 0.24);
        diam = cfg.diamM * (0.65 + Math.random() * 0.7);
      }
      const sol = gravity.solveAimTrajectory(hitPt, ang, dist, vel);
      launchAsteroid({
        posM: sol.startPosM,
        velMS: sol.startVelMS,
        diamM: diam,
        dens: cfg.dens,
        yieldPa: cfg.yieldPa,
        comp: cfg.comp,
        name: count > 1 ? `${cfg.presetName} #${i + 1}` : cfg.presetName
      });
    }
  }

  function fireOrbitalSlingshot(ray) {
    audio.ensureAudio();
    audio.playLaunchWhoosh(cfg.velKmS);
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    const launchScene = camera.position.clone()
      .addScaledVector(ray.direction, 1.35)
      .addScaledVector(camDir, 0.2);
    if (launchScene.length() < R_CRUST_OUT * 1.25) {
      launchScene.normalize().multiplyScalar(R_CRUST_OUT * 1.35);
    }
    const posM = launchScene.multiplyScalar(M_PER_SCENE);
    const velMS = ray.direction.clone().normalize().multiplyScalar(cfg.velKmS * 1000.0);
    launchAsteroid({
      posM, velMS,
      diamM: cfg.diamM,
      dens: cfg.dens,
      yieldPa: cfg.yieldPa,
      comp: cfg.comp,
      name: `${cfg.presetName} (Orbit)`
    });
  }

  function fireCenterTarget() {
    const frontHit = camera.position.clone().normalize().multiplyScalar(R_CRUST_OUT);
    fireAtWorldPoint(frontHit);
  }

  function fireRandomSwarm() {
    audio.ensureAudio();
    audio.playLaunchWhoosh(cfg.velKmS);
    const n = cfg.swarmCount;
    const baseDir = camera.position.clone().normalize();
    for (let i = 0; i < n; i++) {
      const randHit = baseDir.clone()
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.6))
        .normalize()
        .multiplyScalar(R_CRUST_OUT);
      const sol = gravity.solveAimTrajectory(
        randHit,
        15 + Math.random() * 70,
        cfg.distRe + i * 0.28 + Math.random() * 0.4,
        cfg.velKmS * (0.8 + Math.random() * 0.45)
      );
      launchAsteroid({
        posM: sol.startPosM,
        velMS: sol.startVelMS,
        diamM: cfg.diamM * (0.45 + Math.random() * 0.9),
        dens: cfg.dens,
        yieldPa: cfg.yieldPa,
        comp: cfg.comp,
        name: `Swarm #${i + 1}`
      });
    }
  }

  function resetEarth() {
    effects.clearAll();
    vitals.totalMt = 0;
    vitals.totalImpacts = 0;
    vitals.biosphere = 100.0;
    vitals.tempAnomalyC = 0.0;
    vitals.globalMelt = 0.0;
    vitals.earthDeltaV = 0.0;
    shakeIntensity = 0;

    updateActiveCountBadge();
    updateVitalsUI();
    elLastType.textContent = 'STANDBY';
    elLastType.className = 'imp-badge air';
    elLastReport.innerHTML = `<div style="font-size:0.71rem; color:var(--text-secondary); line-height:1.45;">ฟื้นฟูพื้นผิวและชั้นบรรยากาศโลกเรียบร้อยแล้ว • คลิกบนโลกเพื่อยิงดาวเคราะห์น้อยใหม่</div>`;
    elLogList.innerHTML = '';
    elLogCount.textContent = '0';
  }

  function updateAimPreview(ray) {
    if (!isActive || !cfg.showPreview) {
      effects.hidePreview();
      return;
    }
    const now = performance.now();
    if (now - lastAimTime < 22) return;
    lastAimTime = now;

    if (cfg.launchMode === 'slingshot') {
      effects.reticleGroup.visible = false;
      gravity.syncGravityFrame();
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      const launchScene = camera.position.clone().addScaledVector(ray.direction, 1.35).addScaledVector(camDir, 0.2);
      if (launchScene.length() < R_CRUST_OUT * 1.25) launchScene.normalize().multiplyScalar(R_CRUST_OUT * 1.35);
      const st = {
        rx: launchScene.x * M_PER_SCENE, ry: launchScene.y * M_PER_SCENE, rz: launchScene.z * M_PER_SCENE,
        vx: ray.direction.x * cfg.velKmS * 1000, vy: ray.direction.y * cfg.velKmS * 1000, vz: ray.direction.z * cfg.velKmS * 1000,
        massKg: 1e12, rEffM: 500
      };
      let hit = false;
      for (let i = 0; i < effects.PREVIEW_PTS; i++) {
        effects.previewPositions[i * 3]     = st.rx * SCENE_PER_M;
        effects.previewPositions[i * 3 + 1] = st.ry * SCENE_PER_M;
        effects.previewPositions[i * 3 + 2] = st.rz * SCENE_PER_M;
        if (!hit) {
          const r = Math.hypot(st.rx, st.ry, st.rz);
          const spd = Math.hypot(st.vx, st.vy, st.vz);
          const dtStep = Math.min(280, Math.max(2, (r * 0.065) / Math.max(500, spd)));
          gravity.rk4Step(st, dtStep, false);
          if (Math.hypot(st.rx, st.ry, st.rz) <= R_EARTH_M) hit = true;
        }
      }
      effects.previewMat.color.setHex(hit ? 0xff6b35 : 0x38bdf8);
      effects.previewGeo.attributes.position.needsUpdate = true;
      effects.previewLine.visible = true;
      return;
    }

    const hits = raycaster.intersectObject(fullEarthMesh, false);
    if (hits.length === 0) {
      effects.hidePreview();
      return;
    }

    const hitPt = hits[0].point.clone();
    earthSpinGroup.updateMatrixWorld();
    lastAimLocalDir = earthSpinGroup.worldToLocal(hitPt.clone()).normalize();

    const norm = hitPt.clone().normalize();
    effects.reticleGroup.position.copy(norm).multiplyScalar(R_CRUST_OUT * 1.008);
    effects.reticleGroup.lookAt(norm.clone().multiplyScalar(R_CRUST_OUT * 2.0));
    effects.reticleGroup.visible = true;

    const sol = gravity.solveAimTrajectory(hitPt);
    const pts = sol.pointsM;
    const n = pts.length;
    for (let i = 0; i < effects.PREVIEW_PTS; i++) {
      const idx = Math.min(n - 1, Math.floor((i / (effects.PREVIEW_PTS - 1)) * (n - 1)));
      effects.previewPositions[i * 3]     = pts[idx][0] * SCENE_PER_M;
      effects.previewPositions[i * 3 + 1] = pts[idx][1] * SCENE_PER_M;
      effects.previewPositions[i * 3 + 2] = pts[idx][2] * SCENE_PER_M;
    }
    effects.previewMat.color.setHex(0xff7b38);
    effects.previewGeo.attributes.position.needsUpdate = true;
    effects.previewLine.visible = true;

    const r0 = cfg.diamM * 0.5;
    const m = (4 / 3) * Math.PI * r0 * r0 * r0 * cfg.dens;
    updateAimPredictionStats(lastAimLocalDir, sol.arrivalSpeedMS, m);
  }

  function update(dt) {
    effects.ageCraters(dt);
    effects.updateEffectsUniforms(uTime.value);

    if (controls) {
      if (isActive && followTarget && effects.asteroids.length > 0) {
        let tracked = effects.asteroids.find((a) => a.id === followAstId);
        if (!tracked) {
          tracked = effects.asteroids[effects.asteroids.length - 1];
          followAstId = tracked.id;
        }
        _camTargetTmp.copy(tracked.mesh.position);
        controls.target.lerp(_camTargetTmp, 1 - Math.exp(-8.5 * dt));
      } else if (controls.target.lengthSq() > 1e-6) {
        controls.target.lerp(_zeroVec, 1 - Math.exp(-5.0 * dt));
        if (controls.target.lengthSq() < 1e-6) controls.target.set(0, 0, 0);
      }
    }

    if (!isActive && effects.asteroids.length === 0 && effects.shockwaves.length === 0 && effects.fireballs.length === 0) {
      shakeIntensity = 0;
      shakeOffset.set(0, 0, 0);
      return;
    }

    const dtSimTotal = dt * SIM_BASE_SECONDS_PER_SEC * cfg.timeScale;
    gravity.syncGravityFrame();

    const { asteroids } = effects;
    for (let i = asteroids.length - 1; i >= 0; i--) {
      const ast = asteroids[i];
      if (cfg.timeScale > 0) {
        ast.ageSec += dt;
        const rNow = Math.hypot(ast.rx, ast.ry, ast.rz);
        const inAtmo = rNow < R_EARTH_M + ATMO_TOP_M * 1.4;
        const subSteps = inAtmo ? 48 : 14;
        const subDt = dtSimTotal / subSteps;
        let destroyed = false;

        for (let s = 0; s < subSteps; s++) {
          gravity.rk4Step(ast, subDt, true);
          const r = Math.hypot(ast.rx, ast.ry, ast.rz);
          const spd = Math.hypot(ast.vx, ast.vy, ast.vz);
          if (r < ast.minDistM) ast.minDistM = r;

          // 1) Roche Limit Tidal Stress Disruption Check
          if (cfg.useRoche && ast.canSplit && ast.diamM >= 80 && r > R_EARTH_M + ATMO_TOP_M) {
            const dRoche = 2.44 * R_EARTH_M * Math.cbrt(RHO_EARTH / Math.max(100, ast.dens));
            const tidalStress = (2.0 * MU_EARTH * ast.dens * ast.r0 * ast.r0) / (r * r * r);
            if (r < dRoche && tidalStress > ast.yieldPa) {
              triggerRocheDisruption(ast);
              effects.disposeAsteroid(ast);
              asteroids.splice(i, 1);
              updateActiveCountBadge();
              destroyed = true;
              break;
            }
          }

          // 2) Atmospheric Ablation, Plasma Heating & Hills-Goda Pancake Airburst
          if (cfg.useAtmo && r > R_EARTH_M && r < R_EARTH_M + ATMO_TOP_M) {
            const alt = r - R_EARTH_M;
            const rhoAtm = RHO_ATMO_0 * Math.exp(-alt / ATMO_H_M);
            const ramP = rhoAtm * spd * spd;

            ast.plasmaHeat = Math.max(ast.plasmaHeat, clamp01(Math.log10(Math.max(1, ramP)) / 8.2));

            const area = Math.PI * ast.rEffM * ast.rEffM;
            const dm = (0.02 * rhoAtm * area * spd * spd * spd) / (2.0 * ast.ablationQ) * subDt;
            ast.massKg = Math.max(1, ast.massKg - dm);

            if (ramP > ast.yieldPa) {
              ast.fragmenting = true;
              const vSpread = spd * Math.sqrt(rhoAtm / Math.max(100, ast.dens));
              ast.rEffM += vSpread * subDt;
            }

            if ((ast.rEffM / ast.r0 >= 5.2 || ast.massKg < ast.initMassKg * 0.12) && alt > 500) {
              handleDetonation(ast, true, alt);
              effects.disposeAsteroid(ast);
              asteroids.splice(i, 1);
              updateActiveCountBadge();
              destroyed = true;
              break;
            }
          } else {
            ast.plasmaHeat = Math.max(0, ast.plasmaHeat - dt * 1.8 / subSteps);
          }

          // 3) Surface Impact Check
          if (r <= R_EARTH_M) {
            const corr = R_EARTH_M / Math.max(1, r);
            ast.rx *= corr; ast.ry *= corr; ast.rz *= corr;
            handleDetonation(ast, false, 0);
            effects.disposeAsteroid(ast);
            asteroids.splice(i, 1);
            updateActiveCountBadge();
            destroyed = true;
            break;
          }

          // 4) Escape / Far Space Cull
          if (r > R_EARTH_M * 60.0) {
            appendLogEntry(`🛸 ESCAPE / FLYBY: ${ast.name} หลุดพ้นแรงโน้มถ่วง (ใกล้สุด ${(ast.minDistM / R_EARTH_M).toFixed(2)} R⊕)`, 'flyby');
            effects.disposeAsteroid(ast);
            asteroids.splice(i, 1);
            updateActiveCountBadge();
            destroyed = true;
            break;
          }
        }
        if (destroyed) continue;

        const sx = ast.rx * SCENE_PER_M;
        const sy = ast.ry * SCENE_PER_M;
        const sz = ast.rz * SCENE_PER_M;
        ast.mesh.position.set(sx, sy, sz);
        ast.mesh.rotateOnAxis(ast.spinAxis, dt * ast.spinSpeed * Math.min(4, Math.max(0.2, cfg.timeScale)));

        const pHeat = ast.plasmaHeat;
        ast.plasmaMat.uniforms.uHeat.value = pHeat;
        ast.plasmaMesh.scale.setScalar(1.0 + pHeat * 0.55);
        _velDirTmp.set(ast.vx, ast.vy, ast.vz);
        if (_velDirTmp.lengthSq() > 1e-3) {
          _velDirTmp.normalize();
          _qInvTmp.copy(ast.mesh.quaternion).invert();
          _velDirTmp.applyQuaternion(_qInvTmp);
          ast.plasmaMesh.quaternion.setFromUnitVectors(_zAxis, _velDirTmp);
        }
        ast.mat.emissive.setRGB(0.08 + pHeat * 0.92, 0.06 + pHeat * 0.42, 0.04 + pHeat * 0.10);
        ast.mat.emissiveIntensity = 0.45 + pHeat * 2.5;

        if (pHeat > 0.14 && cfg.timeScale > 0) {
          ast.wakeAccum += dt * (14 + pHeat * 40);
          if (ast.wakeAccum >= 1) {
            const wakeCount = Math.min(5, Math.floor(ast.wakeAccum));
            ast.wakeAccum -= wakeCount;
            effects.spawnMeteorWake(ast, wakeCount);
          }
        }

        ast.trailAccum += dt;
        if (ast.trailAccum >= 0.025) {
          ast.trailAccum = 0;
          const buf = ast.trailBuf;
          const colBuf = ast.trailColBuf;
          const maxPts = buf.length / 3;
          if (ast.trailCount < maxPts) {
            const pIdx = ast.trailCount * 3;
            buf[pIdx] = sx; buf[pIdx + 1] = sy; buf[pIdx + 2] = sz;
            for (let k = ast.trailCount + 1; k < maxPts; k++) {
              buf[k * 3] = sx; buf[k * 3 + 1] = sy; buf[k * 3 + 2] = sz;
            }
            ast.trailCount++;
          } else {
            buf.copyWithin(0, 3);
            buf[(maxPts - 1) * 3] = sx;
            buf[(maxPts - 1) * 3 + 1] = sy;
            buf[(maxPts - 1) * 3 + 2] = sz;
          }

          let tr = 0.98, tg = 0.74, tb = 0.28;
          if (pHeat > 0.22) {
            tr = 1.0; tg = 0.48; tb = 0.14;
          } else if (ast.comp === 'ice') {
            tr = 0.42; tg = 0.85; tb = 1.0;
          }
          const activePts = Math.max(2, ast.trailCount);
          for (let k = 0; k < maxPts; k++) {
            const cIdx = k * 3;
            const prog = k < activePts ? k / (activePts - 1) : 1.0;
            const fade = prog * prog;
            colBuf[cIdx]     = tr * fade;
            colBuf[cIdx + 1] = tg * fade;
            colBuf[cIdx + 2] = tb * fade;
          }

          ast.trailGeo.attributes.position.needsUpdate = true;
          ast.trailGeo.attributes.color.needsUpdate = true;
        }
      }
    }

    effects.updateShockwaves(dt);
    effects.updateFireballs(dt);
    effects.updateEjecta(dt, dtSimTotal);

    if (effects.reticleGroup.visible) {
      const pulse = 1.0 + 0.12 * Math.sin(uTime.value * 7.0);
      effects.reticleOuter.scale.setScalar(pulse);
      effects.reticleOuter.rotation.z = uTime.value * 0.9;
    }

    if (shakeIntensity > 0.0005) {
      shakeOffset.set(
        (Math.random() - 0.5) * 2 * shakeIntensity,
        (Math.random() - 0.5) * 2 * shakeIntensity,
        (Math.random() - 0.5) * 2 * shakeIntensity
      );
      shakeIntensity *= Math.exp(-5.5 * dt);
    } else {
      shakeIntensity = 0;
      shakeOffset.set(0, 0, 0);
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('visible'), 3600);
  }

  function enter() {
    if (isActive) return;
    isActive = true;
    if (state.focusBody !== 'earth') {
      switchBody('earth');
    }
    if (state.viewMode !== 'full') {
      setViewMode('full');
    }
    document.body.classList.remove('drawer-open', 'sheet-expanded');
    document.body.classList.add('impact-mode');
    hoverTooltip.classList.remove('visible');

    const curDist = camera.position.length();
    const targetDist = window.innerWidth < 820
      ? Math.max(10.2, Math.min(14.4, 5.9 / Math.max(0.42, camera.aspect)))
      : 8.4;
    if (curDist < targetDist - 0.8) {
      state.targetCamPos.copy(camera.position).normalize().multiplyScalar(targetDist);
      state.isCameraAnimating = true;
    }

    impBtnSpin.classList.toggle('active', state.autoRotate);
    impBtnClouds.classList.toggle('active', state.cloudsEnabled);
    impBtnFollow?.classList.toggle('active', followTarget);
    audio.playUnlockChime();
    showToast('☄️ SECRET MODE UNLOCKED // PROJECT IMPACTOR — โหมดยิงดาวเคราะห์น้อยฟิสิกส์จริง');
  }

  function exit() {
    if (!isActive) return;
    isActive = false;
    followTarget = false;
    followAstId = null;
    impBtnFollow?.classList.remove('active');
    document.body.classList.remove('impact-mode', 'imp-open-lab', 'imp-open-tel', 'imp-lab-collapsed', 'imp-tel-collapsed');
    effects.hidePreview();
    renderer.domElement.style.cursor = 'grab';
    showToast('กลับสู่โหมดสำรวจโครงสร้างโลกปกติ');
  }

  // Bind All Customizer UI Controls
  document.querySelectorAll('#imp-lab-tabs .imp-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      document.querySelectorAll('#imp-lab-tabs .imp-tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('#impact-lab-panel .imp-tab-pane').forEach((pane) => {
        pane.classList.toggle('active', pane.dataset.pane === targetTab);
      });
    });
  });

  document.querySelectorAll('#imp-preset-grid .imp-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  document.querySelectorAll('#imp-mode-row .imp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      cfg.launchMode = btn.dataset.lmode;
      document.querySelectorAll('#imp-mode-row .imp-seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      if (cfg.launchMode === 'aim') {
        elHintBar.textContent = '🎯 เลื่อนเมาส์บนโลกเพื่อดูเส้นโค้ง RK4 • คลิกเพื่อยิง • ลากเพื่อหมุนมุมกล้อง • Esc เพื่อออก';
      } else if (cfg.launchMode === 'slingshot') {
        elHintBar.textContent = '🛸 โหมดวงโคจร: คลิกในอวกาศข้างโลกเพื่อส่งวัตถุเข้าวงโคจร เหวี่ยงแรงโน้มถ่วง หรือทดสอบ Roche!';
      } else {
        elHintBar.textContent = '☄️ โหมดระดมยิง: คลิกบนพื้นผิวโลกเพื่อปล่อยฝูงดาวเคราะห์น้อยถล่มพร้อมกัน!';
      }
    });
  });

  slDiam.addEventListener('input', () => { cfg.diamM = logToDiam(Number(slDiam.value)); cfg.presetName = 'Custom Asteroid'; syncParamLabels(); });
  slVel.addEventListener('input', () => { cfg.velKmS = logToVel(Number(slVel.value)); syncParamLabels(); });
  selComp.addEventListener('change', () => {
    cfg.comp = selComp.value;
    const c = COMPOSITIONS[cfg.comp];
    if (c && cfg.comp !== 'custom') {
      cfg.dens = c.density;
      cfg.yieldPa = c.yieldPa;
      slDens.value = densToLog(cfg.dens);
      slYield.value = yieldToLog(cfg.yieldPa);
    }
    syncParamLabels();
  });
  slDens.addEventListener('input', () => { cfg.dens = logToDens(Number(slDens.value)); selComp.value = 'custom'; cfg.comp = 'custom'; syncParamLabels(); });
  slYield.addEventListener('input', () => { cfg.yieldPa = logToYield(Number(slYield.value)); selComp.value = 'custom'; cfg.comp = 'custom'; syncParamLabels(); });
  slAngle.addEventListener('input', () => { cfg.angleDeg = Number(slAngle.value); syncParamLabels(); });
  slDist.addEventListener('input', () => { cfg.distRe = Number(slDist.value) / 10.0; syncParamLabels(); });
  slSwarm.addEventListener('input', () => { cfg.swarmCount = Number(slSwarm.value); syncParamLabels(); });

  chkGrav.addEventListener('change', () => { cfg.useGravity = chkGrav.checked; syncParamLabels(); });
  chkAtmo.addEventListener('change', () => { cfg.useAtmo = chkAtmo.checked; syncParamLabels(); });
  chkRoche.addEventListener('change', () => { cfg.useRoche = chkRoche.checked; });
  chkMoon.addEventListener('change', () => { cfg.useMoon = chkMoon.checked; });
  chkPrev.addEventListener('change', () => { cfg.showPreview = chkPrev.checked; if (!cfg.showPreview) effects.hidePreview(); });
  chkSfx.addEventListener('change', () => { cfg.sfxEnabled = chkSfx.checked; });

  document.querySelectorAll('.imp-time-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      cfg.timeScale = Number(btn.dataset.scale);
      document.querySelectorAll('.imp-time-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.getElementById('imp-btn-fire').addEventListener('click', () => {
    if (window.innerWidth <= 820) {
      document.body.classList.remove('imp-open-lab', 'imp-open-tel');
    }
    fireCenterTarget();
  });
  document.getElementById('imp-btn-swarm').addEventListener('click', () => {
    if (window.innerWidth <= 820) {
      document.body.classList.remove('imp-open-lab', 'imp-open-tel');
    }
    fireRandomSwarm();
  });
  impBtnFollow?.addEventListener('click', () => {
    followTarget = !followTarget;
    impBtnFollow.classList.toggle('active', followTarget);
    if (followTarget && effects.asteroids.length > 0) {
      followAstId = effects.asteroids[effects.asteroids.length - 1].id;
    }
  });
  document.getElementById('imp-btn-reset').addEventListener('click', resetEarth);
  document.getElementById('imp-btn-exit').addEventListener('click', exit);

  impBtnSpin.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    impBtnSpin.classList.toggle('active', state.autoRotate);
    btnAutoRotate.classList.toggle('active', state.autoRotate);
  });

  impBtnClouds.addEventListener('click', () => {
    state.cloudsEnabled = !state.cloudsEnabled;
    impBtnClouds.classList.toggle('active', state.cloudsEnabled);
    btnClouds.classList.toggle('active', state.cloudsEnabled);
  });

  document.getElementById('imp-btn-collapse-lab')?.addEventListener('click', () => {
    document.body.classList.add('imp-lab-collapsed');
  });
  document.getElementById('imp-reopen-lab')?.addEventListener('click', () => {
    document.body.classList.remove('imp-lab-collapsed');
  });
  document.getElementById('imp-btn-collapse-tel')?.addEventListener('click', () => {
    document.body.classList.add('imp-tel-collapsed');
  });
  document.getElementById('imp-reopen-tel')?.addEventListener('click', () => {
    document.body.classList.remove('imp-tel-collapsed');
  });

  document.getElementById('imp-btn-mob-lab').addEventListener('click', () => {
    document.body.classList.toggle('imp-open-lab');
    document.body.classList.remove('imp-open-tel');
  });
  document.getElementById('imp-btn-mob-tel').addEventListener('click', () => {
    document.body.classList.toggle('imp-open-tel');
    document.body.classList.remove('imp-open-lab');
  });
  document.getElementById('imp-btn-close-lab')?.addEventListener('click', () => {
    document.body.classList.remove('imp-open-lab');
  });
  document.getElementById('imp-btn-close-tel')?.addEventListener('click', () => {
    document.body.classList.remove('imp-open-tel');
  });

  // Secret Unlock Triggers (Zero visible clutter in normal mode)
  let titleClicks = [];
  const titleStrip = document.getElementById('sim-title-strip');
  if (titleStrip) {
    titleStrip.addEventListener('click', () => {
      const now = performance.now();
      titleClicks = titleClicks.filter((t) => now - t < 4500);
      titleClicks.push(now);
      if (titleClicks.length >= 5) {
        titleClicks = [];
        isActive ? exit() : enter();
      }
    });
  }

  let keyBuf = '';
  const konamiSeq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let konamiIdx = 0;
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isActive) {
      e.preventDefault();
      exit();
      return;
    }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.shiftKey && (e.key === 'A' || e.key === 'a') && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      isActive ? exit() : enter();
      return;
    }
    if (e.key === konamiSeq[konamiIdx] || e.key.toLowerCase() === konamiSeq[konamiIdx]) {
      konamiIdx++;
      if (konamiIdx >= konamiSeq.length) {
        konamiIdx = 0;
        isActive ? exit() : enter();
        return;
      }
    } else {
      konamiIdx = 0;
    }
    if (e.key.length === 1) {
      keyBuf = (keyBuf + e.key.toLowerCase()).slice(-12);
      if (keyBuf.endsWith('impact') || keyBuf.endsWith('asteroid')) {
        keyBuf = '';
        isActive ? exit() : enter();
      }
    }
  });

  // Initialize Default Preset (Chicxulub) & Optional URL Trigger (?impact=1 or #impact)
  applyPreset('chicxulub');
  updateVitalsUI();
  if (window.location.search.includes('impact=1') || window.location.hash.toLowerCase() === '#impact') {
    setTimeout(() => enter(), 350);
  }

  return {
    get isActive() { return isActive; },
    get timeScale() { return cfg.timeScale; },
    get shakeOffset() { return shakeOffset; },
    enter,
    exit,
    update,
    handlePointerMove(ray) {
      updateAimPreview(ray);
      renderer.domElement.style.cursor = 'crosshair';
      hoverTooltip.classList.remove('visible');
    },
    handlePointerLeave() {
      effects.hidePreview();
    },
    handlePointerClick(ray) {
      if (cfg.launchMode === 'slingshot') {
        fireOrbitalSlingshot(ray);
        return;
      }
      const hits = raycaster.intersectObject(fullEarthMesh, false);
      if (hits.length > 0) {
        fireAtWorldPoint(hits[0].point);
      } else {
        fireOrbitalSlingshot(ray);
      }
    }
  };
}
