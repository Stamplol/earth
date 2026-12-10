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
    fullEarthMesh,
    setLowPolyMode = null,
    getActiveEarthMesh = null
  } = earthAssembly;
  const { state, dom: hudDom, setViewMode, switchBody } = hud;
  const { hoverTooltip, btnClouds, btnAutoRotate } = hudDom;

  const SCENE_PER_M = R_CRUST_OUT / R_EARTH_M;
  const M_PER_SCENE = R_EARTH_M / R_CRUST_OUT;

  const DEFAULT_SETTINGS = {
    lowPolyMode: false,
    lowPolySubdiv: 3,
    lowPolyExtrude: 1.3,
    particleScale: 1.0,
    shards3d: true,
    dynamicLight: true,
    atmoGlow: 1.0,
    craterGlow: 1.0,
    maxCraters: 24,
    craterCoolMult: 1.0,
    shakeMult: 1.0,
    flashMult: 1.0,
    rotSpeedMult: 1.0,
    hudAlpha: 0.74,
    autoSlowMo: false,
    masterVol: 0.85,
    bassBoost: 1.2,
    uiClicks: true,
    weaponPower: 1.2,
    destructMult: 1.0,
    gravityMult: 1.0,
    bioResilience: 1.0,
    autoHeal: false
  };

  // Simulator State
  const cfg = {
    presetName: 'Chicxulub (66 Ma)',
    weaponMode: 'asteroid', // 'asteroid' | 'laser' | 'cryo' | 'missile' | 'solar' | 'blackhole'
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
    sfxEnabled: true,
    ...DEFAULT_SETTINGS
  };

  const vitals = {
    totalMt: 0,
    totalImpacts: 0,
    biosphere: 100.0,
    tempAnomalyC: 0.0,
    globalMelt: 0.0,
    globalFreeze: 0.0,
    earthDeltaV: 0.0
  };

  let isActive = false;
  let followTarget = false;
  let followAstId = null;
  let beamStrokeActive = false;
  let timedBeamSec = 0;
  let beamModeTimed = 'laser';
  let lastBeamStampMs = 0;
  let exposureBoost = 0;
  let lastAimLocalDir = null;
  let lastAimTime = 0;
  let shakeIntensity = 0;
  const shakeOffset = new THREE.Vector3();
  const beamWorldPt = new THREE.Vector3();
  const _zAxis = new THREE.Vector3(0, 0, 1);
  const _velDirTmp = new THREE.Vector3();
  const _mirvDirTmp = new THREE.Vector3();
  const _mirvLookTmp = new THREE.Vector3();
  const _qInvTmp = new THREE.Quaternion();
  const _camTargetTmp = new THREE.Vector3();
  const _zeroVec = new THREE.Vector3(0, 0, 0);

  function getTargetEarthMesh() {
    return (isActive && getActiveEarthMesh) ? getActiveEarthMesh() : fullEarthMesh;
  }

  const gravity = createGravitySolver({ earthTiltGroup, earthMoonMesh, M_PER_SCENE, cfg, camera });
  const audio = createImpactAudio(() => ({
    enabled: cfg.sfxEnabled,
    masterVol: cfg.masterVol,
    bassBoost: cfg.bassBoost,
    uiClicks: cfg.uiClicks
  }));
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

  // Settings Modal Controls
  const elSetKicker = document.getElementById('imp-settings-kicker');
  const elSetHeading = document.getElementById('imp-settings-heading');
  const elLpPill = document.getElementById('imp-lp-pill');
  const elLpSubcontrols = document.getElementById('imp-lp-subcontrols');
  const setSlExtrude = document.getElementById('imp-set-sl-extrude');
  const setValExtrude = document.getElementById('imp-set-val-extrude');
  const setChkShards = document.getElementById('imp-set-chk-shards3d');
  const setChkDynLight = document.getElementById('imp-set-chk-dynlight');
  const setSlAtmo = document.getElementById('imp-set-sl-atmo');
  const setValAtmo = document.getElementById('imp-set-val-atmo');
  const setSlGlow = document.getElementById('imp-set-sl-glow');
  const setValGlow = document.getElementById('imp-set-val-glow');
  const setSlMaxCrater = document.getElementById('imp-set-sl-maxcrater');
  const setValMaxCrater = document.getElementById('imp-set-val-maxcrater');
  const setSlShake = document.getElementById('imp-set-sl-shake');
  const setValShake = document.getElementById('imp-set-val-shake');
  const setSlFlash = document.getElementById('imp-set-sl-flash');
  const setValFlash = document.getElementById('imp-set-val-flash');
  const setSlSpin = document.getElementById('imp-set-sl-spin');
  const setValSpin = document.getElementById('imp-set-val-spin');
  const setSlHudAlpha = document.getElementById('imp-set-sl-hudalpha');
  const setValHudAlpha = document.getElementById('imp-set-val-hudalpha');
  const setChkAutoRotate = document.getElementById('imp-set-chk-autorotate');
  const setChkClouds = document.getElementById('imp-set-chk-clouds');
  const setChkAutoSlow = document.getElementById('imp-set-chk-autoslow');
  const setSlVol = document.getElementById('imp-set-sl-vol');
  const setValVol = document.getElementById('imp-set-val-vol');
  const setSlBass = document.getElementById('imp-set-sl-bass');
  const setValBass = document.getElementById('imp-set-val-bass');
  const setChkUiClick = document.getElementById('imp-set-chk-uiclick');
  const setSlWeaponPow = document.getElementById('imp-set-sl-weaponpow');
  const setValWeaponPow = document.getElementById('imp-set-val-weaponpow');
  const setSlDestMult = document.getElementById('imp-set-sl-destmult');
  const setValDestMult = document.getElementById('imp-set-val-destmult');
  const setSlGravMult = document.getElementById('imp-set-sl-gravmult');
  const setValGravMult = document.getElementById('imp-set-val-gravmult');
  const setChkAutoHeal = document.getElementById('imp-set-chk-autoheal');

  function applySettingsToEngine() {
    if (setLowPolyMode) {
      setLowPolyMode(cfg.lowPolyMode, {
        subdiv: cfg.lowPolySubdiv,
        extrusion: cfg.lowPolyExtrude
      });
    }
    document.documentElement.style.setProperty('--imp-hud-alpha', cfg.hudAlpha.toFixed(2));
    document.documentElement.style.setProperty('--main-hud-alpha', clamp01(cfg.hudAlpha + 0.14).toFixed(2));
    effects.syncCraterUniforms();
  }

  function syncSettingsUI() {
    if (elSetKicker) {
      elSetKicker.textContent = isActive
        ? 'SYSTEM CONFIGURATION // DESTRUCTION SUITE'
        : 'SYSTEM CONFIGURATION // DISPLAY & CREDITS';
      elSetKicker.style.color = isActive ? '#a78bfa' : '#38bdf8';
    }
    if (elSetHeading) {
      elSetHeading.textContent = isActive
        ? '⚙️ ตั้งค่าโหมดทำลายล้าง (Settings)'
        : '⚙️ ตั้งค่าระบบและผู้จัดทำ (Settings & Credits)';
    }

    document.querySelectorAll('#imp-set-graphic-row .imp-seg-btn').forEach((b) => {
      b.classList.toggle('active', (b.dataset.gmode === 'lowpoly') === cfg.lowPolyMode);
    });
    if (elLpPill) {
      elLpPill.textContent = cfg.lowPolyMode ? '🔷 Low Poly' : 'HD Mode';
      elLpPill.classList.toggle('lowpoly', cfg.lowPolyMode);
    }
    elLpSubcontrols?.classList.toggle('is-disabled', !cfg.lowPolyMode);

    document.querySelectorAll('#imp-set-lp-detail .imp-seg-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.lpsub) === cfg.lowPolySubdiv);
    });
    if (setSlExtrude) setSlExtrude.value = Math.round(cfg.lowPolyExtrude * 100);
    if (setValExtrude) setValExtrude.textContent = `${cfg.lowPolyExtrude.toFixed(2)}×`;

    document.querySelectorAll('#imp-set-particles .imp-seg-btn').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.pscale) - cfg.particleScale) < 0.05);
    });
    if (setChkShards) setChkShards.checked = cfg.shards3d;
    if (setChkDynLight) setChkDynLight.checked = cfg.dynamicLight;

    if (setSlAtmo) setSlAtmo.value = Math.round(cfg.atmoGlow * 100);
    if (setValAtmo) setValAtmo.textContent = `${Math.round(cfg.atmoGlow * 100)}%`;
    if (setSlGlow) setSlGlow.value = Math.round(cfg.craterGlow * 100);
    if (setValGlow) setValGlow.textContent = `${Math.round(cfg.craterGlow * 100)}%`;
    if (setSlMaxCrater) setSlMaxCrater.value = cfg.maxCraters;
    if (setValMaxCrater) setValMaxCrater.textContent = `${cfg.maxCraters} หลุม`;

    document.querySelectorAll('#imp-set-cool .imp-seg-btn').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.cool) - cfg.craterCoolMult) < 0.05);
    });

    if (setSlShake) setSlShake.value = Math.round(cfg.shakeMult * 100);
    if (setValShake) setValShake.textContent = `${Math.round(cfg.shakeMult * 100)}%`;
    if (setSlFlash) setSlFlash.value = Math.round(cfg.flashMult * 100);
    if (setValFlash) setValFlash.textContent = `${Math.round(cfg.flashMult * 100)}%`;
    if (setSlSpin) setSlSpin.value = Math.round(cfg.rotSpeedMult * 100);
    if (setValSpin) setValSpin.textContent = `${cfg.rotSpeedMult.toFixed(2)}×`;
    if (setSlHudAlpha) setSlHudAlpha.value = Math.round(cfg.hudAlpha * 100);
    if (setValHudAlpha) setValHudAlpha.textContent = `${Math.round(cfg.hudAlpha * 100)}%`;
    if (setChkAutoRotate) setChkAutoRotate.checked = state.autoRotate;
    if (setChkClouds) setChkClouds.checked = state.cloudsEnabled;
    if (setChkAutoSlow) setChkAutoSlow.checked = cfg.autoSlowMo;

    if (setSlVol) setSlVol.value = Math.round(cfg.masterVol * 100);
    if (setValVol) setValVol.textContent = `${Math.round(cfg.masterVol * 100)}%`;
    if (setSlBass) setSlBass.value = Math.round(cfg.bassBoost * 100);
    if (setValBass) setValBass.textContent = `${Math.round(cfg.bassBoost * 100)}%`;
    if (setChkUiClick) setChkUiClick.checked = cfg.uiClicks;

    if (setSlWeaponPow) setSlWeaponPow.value = Math.round(cfg.weaponPower * 100);
    if (setValWeaponPow) setValWeaponPow.textContent = `${cfg.weaponPower.toFixed(2)}×`;
    if (setSlDestMult) setSlDestMult.value = Math.round(cfg.destructMult * 100);
    if (setValDestMult) setValDestMult.textContent = `${cfg.destructMult.toFixed(2)}×`;
    if (setSlGravMult) setSlGravMult.value = Math.round(cfg.gravityMult * 100);
    if (setValGravMult) setValGravMult.textContent = `${cfg.gravityMult.toFixed(2)}g`;

    document.querySelectorAll('#imp-set-biores .imp-seg-btn').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.biores) - cfg.bioResilience) < 0.1);
    });
    if (setChkAutoHeal) setChkAutoHeal.checked = cfg.autoHeal;

    syncSliderFills();
  }

  function updateActiveCountBadge() {
    const activeTotal = effects.asteroids.length + effects.missiles.length + effects.blackholes.length;
    elActiveCount.textContent = `${activeTotal} IN FLIGHT`;
  }

  function launchAsteroid(opts) {
    const id = effects.spawnAsteroid(opts);
    followAstId = id;
    updateActiveCountBadge();
  }

  function updateVitalsUI() {
    elBioPct.textContent = `${vitals.biosphere.toFixed(1)}%`;
    elBioFill.style.width = `${vitals.biosphere.toFixed(1)}%`;
    if (vitals.globalFreeze >= 0.45 && vitals.globalMelt < 0.35) {
      elBioFill.style.background = 'linear-gradient(90deg, #38bdf8, #bae6fd)';
      elEarthBadge.textContent = 'ICE WORLD';
      elEarthBadge.className = 'imp-badge air';
    } else if (vitals.biosphere > 70) {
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
      airburstAltM,
      destructMult: cfg.destructMult
    });

    const trueAngRad = isAirburst
      ? (report.blast5PsiM / R_EARTH_M)
      : ((report.finalDiamM * 0.5) / R_EARTH_M);
    const visAngRad = Math.min(1.25, Math.max(0.015, trueAngRad * 1.15 + Math.min(0.025, Math.log10(Math.max(1, report.energyMt + 1)) * 0.005)));
    const heatPower = Math.min(2.6, 0.75 + Math.log10(Math.max(1, report.energyMt + 1)) * 0.20);
    effects.addSurfaceCrater(localDir, visAngRad, heatPower, terrain.isOcean, isAirburst ? 1.0 : 0.0);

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

    const logE = Math.max(0, Math.log10(Math.max(0.01, report.energyMt)) + 2);
    effects.triggerBlastLight(
      worldPosScene,
      isAirburst ? 0x7dd3fc : 0xff9248,
      Math.min(18.0, 2.5 + logE * 1.4)
    );
    effects.spawnEjectaPlume(worldPosM, speedMS, report.energyMt, terrain.isOcean, isAirburst, 'magma');
    if (!isAirburst) {
      effects.spawnOrbitalDebrisRing(localDir, report.energyMt);
    }

    if (cfg.sfxEnabled) {
      audio.playImpactSfx(report.energyMt, isAirburst, 'asteroid', terrain.isOcean);
    }
    shakeIntensity = Math.min(0.42, Math.max(shakeIntensity, (0.018 + logE * 0.020) * cfg.shakeMult));
    exposureBoost = Math.min(0.85, Math.max(exposureBoost, clamp01((logE - 2.0) / 8.0) * 0.48 * cfg.flashMult));
    const flashOp = clamp01((logE - 3.5) / 8.5) * 0.72 * cfg.flashMult;
    if (flashOp > 0.03) {
      elFlash.style.opacity = Math.min(0.92, flashOp).toFixed(2);
      setTimeout(() => { elFlash.style.opacity = '0'; }, 95);
    }

    vitals.totalImpacts++;
    vitals.totalMt += report.energyMt;
    vitals.earthDeltaV += report.earthDv;
    const resDiv = Math.max(0.25, cfg.bioResilience);

    if (report.energyMt >= 1e9) {
      const meltAdd = clamp01(Math.pow(report.energyMt / 5e11, 0.42));
      vitals.globalMelt = clamp01(vitals.globalMelt + meltAdd);
      vitals.globalFreeze = Math.max(0, vitals.globalFreeze - meltAdd * 1.5);
      vitals.biosphere = Math.max(0, vitals.biosphere - (meltAdd * 100) / resDiv);
      vitals.tempAnomalyC = Math.min(4500, vitals.tempAnomalyC + 180 + meltAdd * 1800);
    } else if (report.energyMt >= 1e5) {
      const bioLoss = Math.min(95, (Math.pow(report.energyMt / 1e8, 0.45) * 76) / resDiv);
      vitals.biosphere = Math.max(0, vitals.biosphere - bioLoss);
      vitals.globalMelt = clamp01(vitals.globalMelt + (report.energyMt / 2e10));
      vitals.globalFreeze = Math.max(0, vitals.globalFreeze - (report.energyMt / 1e10));
      if (vitals.globalMelt < 0.15) {
        vitals.tempAnomalyC = Math.max(-35, vitals.tempAnomalyC - Math.min(24, Math.log10(report.energyMt) * 2.2));
      } else {
        vitals.tempAnomalyC += 65;
      }
    } else if (report.energyMt >= 50) {
      vitals.biosphere = Math.max(0, vitals.biosphere - Math.min(8, Math.log10(report.energyMt) * 0.65) / resDiv);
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
    const ranges = [
      slDiam, slVel, slDens, slYield, slAngle, slDist, slSwarm,
      setSlExtrude, setSlAtmo, setSlGlow, setSlMaxCrater, setSlShake,
      setSlFlash, setSlSpin, setSlHudAlpha, setSlVol, setSlBass,
      setSlWeaponPow, setSlDestMult, setSlGravMult
    ];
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
      isAirburst: likelyAirburst, airburstAltM: 22000,
      destructMult: cfg.destructMult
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
    if (cfg.weaponMode === 'laser' || cfg.weaponMode === 'cryo' || cfg.weaponMode === 'solar') {
      triggerTimedBeamBurst(frontHit, cfg.weaponMode);
      return;
    }
    if (cfg.weaponMode === 'missile') {
      fireMissileSalvo(frontHit);
      return;
    }
    if (cfg.weaponMode === 'blackhole') {
      fireBlackHole(frontHit, null);
      return;
    }
    fireAtWorldPoint(frontHit);
  }

  function fireRandomSwarm() {
    audio.ensureAudio();
    audio.playLaunchWhoosh(cfg.velKmS, 'asteroid');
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

  function fireMissileSalvo(worldHitPoint) {
    audio.ensureAudio();
    const count = Math.max(4, Math.min(12, Math.round(cfg.swarmCount * 0.75)));
    const camDir = camera.position.clone().normalize();
    for (let i = 0; i < count; i++) {
      const spreadPt = worldHitPoint.clone()
        .add(new THREE.Vector3((Math.random() - 0.5) * 0.55, (Math.random() - 0.5) * 0.55, (Math.random() - 0.5) * 0.55))
        .normalize()
        .multiplyScalar(R_CRUST_OUT);
      const launchAngle = (i / count) * Math.PI * 2;
      const side = new THREE.Vector3(Math.cos(launchAngle), Math.sin(launchAngle) * 0.8, 0)
        .applyQuaternion(camera.quaternion);
      const startPosScene = camDir.clone()
        .multiplyScalar(R_CRUST_OUT * 2.55 + Math.random() * 0.6)
        .addScaledVector(side, 0.8 + Math.random() * 0.9);
      effects.spawnMissile({
        startPosScene,
        targetWorldPt: spreadPt,
        speedScenePerSec: 2.8 + Math.random() * 0.9
      });
      if (i % 2 === 0) audio.playLaunchWhoosh(45, 'missile');
    }
    updateActiveCountBadge();
  }

  function fireBlackHole(worldHitPoint, ray) {
    audio.ensureAudio();
    audio.playLaunchWhoosh(18, 'blackhole');
    const hitPt = worldHitPoint ? worldHitPoint.clone() : camera.position.clone().normalize().multiplyScalar(R_CRUST_OUT);
    const dirToTarget = hitPt.clone().normalize();
    const startScene = worldHitPoint
      ? dirToTarget.clone().multiplyScalar(R_CRUST_OUT * 3.1).add(new THREE.Vector3(0.4, 0.3, 0))
      : camera.position.clone().addScaledVector(ray ? ray.direction : dirToTarget.negate(), 1.4);
    const velDir = (worldHitPoint ? hitPt.clone().sub(startScene) : (ray ? ray.direction.clone() : dirToTarget.clone().negate())).normalize();
    effects.spawnBlackHole({
      posM: startScene.multiplyScalar(M_PER_SCENE),
      velMS: velDir.multiplyScalar(22000 * (0.8 + cfg.weaponPower * 0.2)),
      power: cfg.weaponPower
    });
    updateActiveCountBadge();
  }

  function stampBeamCrater(worldHitPt, mode = 'laser') {
    earthSpinGroup.updateMatrixWorld();
    const localDir = earthSpinGroup.worldToLocal(worldHitPt.clone()).normalize();
    const terrain = sampleEarthTerrain(localDir, textures);
    const pw = cfg.weaponPower * cfg.destructMult;

    if (mode === 'cryo') {
      const visRad = Math.min(0.48, 0.085 * Math.pow(pw, 0.42));
      effects.addSurfaceCrater(localDir, visRad, 1.35, terrain.isOcean, 3.0);
      if (Math.random() < 0.35) {
        effects.spawnSphericalShockwave(localDir, Math.min(0.65, visRad * 2.2), 0x7dd3fc, 0.55, 0.03, 1.008);
      }
      vitals.globalFreeze = clamp01(vitals.globalFreeze + 0.018 * pw);
      vitals.globalMelt = Math.max(0, vitals.globalMelt - 0.012 * pw);
      vitals.tempAnomalyC = Math.max(-180, vitals.tempAnomalyC - 4.5 * pw);
      vitals.biosphere = Math.max(0, vitals.biosphere - (1.4 * pw) / Math.max(0.25, cfg.bioResilience));
      vitals.totalImpacts++;
      vitals.totalMt += 18000 * pw;
      elLastType.textContent = 'CRYO GLACIATION';
      elLastType.className = 'imp-badge air';
      elLastReport.innerHTML = `<div style="font-size:0.72rem;font-weight:600;color:#e0f2fe;">❄️ Cryo Freeze Ray @ ${terrain.coordStr}</div><div style="font-size:0.66rem;color:var(--text-secondary);">แช่แข็งพื้นผิวลึกและมหาสมุทรเป็นธารน้ำแข็ง (-4.5 °C)</div>`;
    } else if (mode === 'solar') {
      const visRad = Math.min(0.65, 0.145 * Math.pow(pw, 0.45));
      effects.addSurfaceCrater(localDir, visRad, 2.3, terrain.isOcean, 2.0);
      effects.spawnSphericalShockwave(localDir, Math.min(1.4, visRad * 3.1), 0xfbbf24, 0.82, 0.045, 1.009);
      effects.spawnFireball(localDir, Math.min(0.9, visRad * R_CRUST_OUT * 1.4), 0xfde047, 0.01, 0.65, false);
      const worldPosM = worldHitPt.clone().multiplyScalar(M_PER_SCENE);
      effects.spawnEjectaPlume(worldPosM, 28000, 5e7 * pw, terrain.isOcean, false, 'magma');
      vitals.globalMelt = clamp01(vitals.globalMelt + 0.016 * pw);
      vitals.globalFreeze = Math.max(0, vitals.globalFreeze - 0.025 * pw);
      vitals.tempAnomalyC = Math.min(4500, vitals.tempAnomalyC + 28 * pw);
      vitals.biosphere = Math.max(0, vitals.biosphere - (4.8 * pw) / Math.max(0.25, cfg.bioResilience));
      vitals.totalImpacts++;
      vitals.totalMt += 2.5e6 * pw;
      shakeIntensity = Math.min(0.26, Math.max(shakeIntensity, 0.055 * cfg.shakeMult));
      exposureBoost = Math.min(0.55, exposureBoost + 0.14 * cfg.flashMult);
      elLastType.textContent = 'SOLAR FLARE BEAM';
      elLastType.className = 'imp-badge crit';
      elLastReport.innerHTML = `<div style="font-size:0.72rem;font-weight:600;color:#fef3c7;">☀️ Solar Nova Beam @ ${terrain.coordStr}</div><div style="font-size:0.66rem;color:var(--text-secondary);">พลังงานสุริยะเผาไหม้เปลือกโลกและต้มมหาสมุทรทันที</div>`;
    } else {
      // Orbital Plasma Laser
      const visRad = Math.min(0.38, 0.052 * Math.pow(pw, 0.4));
      effects.addSurfaceCrater(localDir, visRad, 1.9, terrain.isOcean, 2.0);
      if (Math.random() < 0.42) {
        effects.spawnSphericalShockwave(localDir, Math.min(0.58, visRad * 2.5), 0xff7b29, 0.65, 0.025, 1.007);
      }
      vitals.globalMelt = clamp01(vitals.globalMelt + 0.0045 * pw);
      vitals.globalFreeze = Math.max(0, vitals.globalFreeze - 0.01 * pw);
      vitals.tempAnomalyC = Math.min(4500, vitals.tempAnomalyC + 7.5 * pw);
      vitals.biosphere = Math.max(0, vitals.biosphere - (1.8 * pw) / Math.max(0.25, cfg.bioResilience));
      vitals.totalImpacts++;
      vitals.totalMt += 450000 * pw;
      shakeIntensity = Math.min(0.18, Math.max(shakeIntensity, 0.025 * cfg.shakeMult));
      elLastType.textContent = 'PLASMA LASER SCAR';
      elLastType.className = 'imp-badge warn';
      elLastReport.innerHTML = `<div style="font-size:0.72rem;font-weight:600;color:#ffedd5;">🔦 Orbital Plasma Laser @ ${terrain.coordStr}</div><div style="font-size:0.66rem;color:var(--text-secondary);">กรีดร่องเปลือกโลกด้วยลำแสงไอออนพลังงานสูง (${terrain.terrainStr})</div>`;
    }
    effects.syncCraterUniforms();
    updateVitalsUI();
  }

  function triggerTimedBeamBurst(worldHitPt, mode = 'laser') {
    audio.ensureAudio();
    beamModeTimed = mode;
    beamWorldPt.copy(worldHitPt);
    timedBeamSec = mode === 'solar' ? 0.85 : 0.65;
    effects.setOrbitalBeam(beamWorldPt, mode, cfg.weaponPower, true);
    audio.playBeamPulse(mode);
    stampBeamCrater(beamWorldPt, mode);
    lastBeamStampMs = performance.now();
  }

  function resetEarth() {
    effects.clearAll();
    vitals.totalMt = 0;
    vitals.totalImpacts = 0;
    vitals.biosphere = 100.0;
    vitals.tempAnomalyC = 0.0;
    vitals.globalMelt = 0.0;
    vitals.globalFreeze = 0.0;
    vitals.earthDeltaV = 0.0;
    shakeIntensity = 0;
    exposureBoost = 0;
    beamStrokeActive = false;
    timedBeamSec = 0;
    audio.stopBeamLoop();

    effects.syncCraterUniforms();
    updateActiveCountBadge();
    updateVitalsUI();
    elLastType.textContent = 'STANDBY';
    elLastType.className = 'imp-badge air';
    elLastReport.innerHTML = `<div style="font-size:0.71rem; color:var(--text-secondary); line-height:1.45;">ฟื้นฟูพื้นผิวและชั้นบรรยากาศโลกเรียบร้อยแล้ว • เลือกอาวุธหรือคลิกบนโลกเพื่อทดสอบใหม่</div>`;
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

    const targetMesh = getTargetEarthMesh();

    if (cfg.weaponMode !== 'asteroid') {
      effects.previewLine.visible = false;
      const hits = raycaster.intersectObject(targetMesh, false);
      if (hits.length === 0) {
        effects.reticleGroup.visible = false;
        return;
      }
      const hitPt = hits[0].point.clone();
      earthSpinGroup.updateMatrixWorld();
      lastAimLocalDir = earthSpinGroup.worldToLocal(hitPt.clone()).normalize();
      const norm = hitPt.clone().normalize();
      effects.reticleGroup.position.copy(norm).multiplyScalar(hitPt.length() + 0.018);
      effects.reticleGroup.lookAt(norm.clone().multiplyScalar(R_CRUST_OUT * 2.0));
      effects.reticleGroup.visible = true;

      const wCol = cfg.weaponMode === 'cryo' ? 0x38bdf8 : (cfg.weaponMode === 'blackhole' ? 0xc084fc : (cfg.weaponMode === 'solar' ? 0xfbbf24 : 0xff5518));
      const predR = cfg.weaponMode === 'solar' ? 0.16 : (cfg.weaponMode === 'blackhole' ? 0.24 : (cfg.weaponMode === 'cryo' ? 0.11 : 0.075));
      effects.setPredictedBlastRadius(predR * cfg.destructMult, wCol);
      const terrain = sampleEarthTerrain(lastAimLocalDir, textures);
      elPredCoord.textContent = terrain.coordStr;
      elPredTerrain.textContent = terrain.terrainStr;
      return;
    }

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

    const hits = raycaster.intersectObject(targetMesh, false);
    if (hits.length === 0) {
      effects.hidePreview();
      return;
    }

    const hitPt = hits[0].point.clone();
    earthSpinGroup.updateMatrixWorld();
    lastAimLocalDir = earthSpinGroup.worldToLocal(hitPt.clone()).normalize();

    const norm = hitPt.clone().normalize();
    effects.reticleGroup.position.copy(norm).multiplyScalar(hitPt.length() + 0.016);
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
    effects.updateEffectsUniforms(uTime.value, dt);

    if (exposureBoost > 0.002) {
      exposureBoost *= Math.exp(-7.5 * dt);
    } else {
      exposureBoost = 0;
    }

    // Active Timed Orbital Beam Burst or Drag Stroke Stamping
    if (isActive && (beamStrokeActive || timedBeamSec > 0)) {
      const activeMode = beamStrokeActive ? cfg.weaponMode : beamModeTimed;
      if (!beamStrokeActive && timedBeamSec > 0) {
        timedBeamSec = Math.max(0, timedBeamSec - dt);
        effects.setOrbitalBeam(beamWorldPt, activeMode, cfg.weaponPower, timedBeamSec > 0);
      }
      const nowMs = performance.now();
      if (nowMs - lastBeamStampMs >= 95 && (beamStrokeActive || timedBeamSec > 0.05)) {
        lastBeamStampMs = nowMs;
        stampBeamCrater(beamWorldPt, activeMode);
      }
    }

    // Sandbox Auto-Heal Biosphere & Thermal Relaxation
    if (isActive && cfg.autoHeal && (vitals.biosphere < 100 || vitals.globalMelt > 0 || vitals.globalFreeze > 0 || Math.abs(vitals.tempAnomalyC) > 0.2)) {
      vitals.biosphere = Math.min(100, vitals.biosphere + dt * 2.2);
      vitals.globalMelt = Math.max(0, vitals.globalMelt - dt * 0.025);
      vitals.globalFreeze = Math.max(0, vitals.globalFreeze - dt * 0.025);
      vitals.tempAnomalyC *= Math.exp(-0.18 * dt);
      effects.syncCraterUniforms();
      updateVitalsUI();
    }

    if (controls) {
      let followObjPos = null;
      if (isActive && followTarget) {
        if (effects.asteroids.length > 0) {
          let tracked = effects.asteroids.find((a) => a.id === followAstId);
          if (!tracked) {
            tracked = effects.asteroids[effects.asteroids.length - 1];
            followAstId = tracked.id;
          }
          followObjPos = tracked.mesh.position;
        } else if (effects.blackholes.length > 0) {
          followObjPos = effects.blackholes[effects.blackholes.length - 1].grp.position;
        } else if (effects.missiles.length > 0) {
          followObjPos = effects.missiles[effects.missiles.length - 1].grp.position;
        }
      }
      if (followObjPos) {
        _camTargetTmp.copy(followObjPos);
        controls.target.lerp(_camTargetTmp, 1 - Math.exp(-8.5 * dt));
      } else if (controls.target.lengthSq() > 1e-6) {
        controls.target.lerp(_zeroVec, 1 - Math.exp(-5.0 * dt));
        if (controls.target.lengthSq() < 1e-6) controls.target.set(0, 0, 0);
      }
    }

    if (!isActive && effects.asteroids.length === 0 && effects.missiles.length === 0 && effects.blackholes.length === 0 && effects.shockwaves.length === 0 && effects.fireballs.length === 0) {
      shakeIntensity = 0;
      shakeOffset.set(0, 0, 0);
      return;
    }

    let effScale = cfg.timeScale;
    if (cfg.autoSlowMo && cfg.timeScale > 0.25 && effects.asteroids.length > 0) {
      for (let i = 0; i < effects.asteroids.length; i++) {
        const ast = effects.asteroids[i];
        const r = Math.hypot(ast.rx, ast.ry, ast.rz);
        if (r < R_EARTH_M + ATMO_TOP_M * 2.2) {
          effScale = Math.min(effScale, 0.25);
          break;
        }
      }
    }

    const dtSimTotal = dt * SIM_BASE_SECONDS_PER_SEC * effScale;
    gravity.syncGravityFrame();

    const { asteroids, missiles, blackholes } = effects;
    for (let i = asteroids.length - 1; i >= 0; i--) {
      const ast = asteroids[i];
      if (effScale > 0) {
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
        ast.mesh.rotateOnAxis(ast.spinAxis, dt * ast.spinSpeed * Math.min(4, Math.max(0.2, effScale)));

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

        if (pHeat > 0.14 && effScale > 0) {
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

    // Update Guided MIRV Missiles
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      if (effScale > 0) {
        const dtM = dt * Math.max(0.25, Math.min(3.5, effScale));
        m.age += dtM;
        const toTgt = _velDirTmp.copy(m.target).sub(m.pos);
        const dist = toTgt.length();
        if (dist <= 0.08 || m.pos.length() <= R_CRUST_OUT * 1.005 || m.age > 9) {
          earthSpinGroup.updateMatrixWorld();
          const impactPt = m.pos.clone().normalize().multiplyScalar(R_CRUST_OUT);
          const localDir = earthSpinGroup.worldToLocal(impactPt.clone()).normalize();
          const terrain = sampleEarthTerrain(localDir, textures);
          const pw = cfg.weaponPower * cfg.destructMult;
          const energyMt = 45 * pw;
          const visAng = Math.min(0.24, 0.045 * Math.sqrt(pw));
          effects.addSurfaceCrater(localDir, visAng, 1.5, terrain.isOcean, 0.0);
          effects.spawnFireball(localDir, 0.14 * Math.sqrt(pw), 0xffc145, 0.006, 1.05, terrain.isOcean);
          effects.spawnSphericalShockwave(localDir, visAng * 3.8, 0xffedd5, 0.68, 0.035, 1.007);
          effects.triggerBlastLight(impactPt, 0xff8c33, 7.5 * pw);
          effects.spawnEjectaPlume(impactPt.clone().multiplyScalar(M_PER_SCENE), 6500, energyMt, terrain.isOcean, false, 'magma');
          if (cfg.sfxEnabled) {
            audio.playImpactSfx(energyMt, false, 'missile', terrain.isOcean);
            shakeIntensity = Math.min(0.24, Math.max(shakeIntensity, 0.035 * cfg.shakeMult));
            exposureBoost = Math.min(0.45, exposureBoost + 0.09 * cfg.flashMult);
          }
          vitals.totalImpacts++;
          vitals.totalMt += energyMt;
          vitals.biosphere = Math.max(0, vitals.biosphere - (1.1 * pw) / Math.max(0.25, cfg.bioResilience));
          vitals.tempAnomalyC += 0.45 * pw;
          effects.syncCraterUniforms();
          updateVitalsUI();
          elLastType.textContent = 'MIRV NUCLEAR';
          elLastType.className = 'imp-badge warn';
          elLastReport.innerHTML = `<div style="font-size:0.72rem;font-weight:600;color:#fff7ed;">🚀 MIRV Warhead @ ${terrain.coordStr}</div><div style="font-size:0.66rem;color:var(--text-secondary);">พลังงานนิวเคลียร์ ${fmtEnergyMt(energyMt)} · ${terrain.terrainStr}</div>`;
          effects.disposeMissile(m);
          missiles.splice(i, 1);
          updateActiveCountBadge();
          continue;
        }
        toTgt.normalize();
        const curDir = _mirvDirTmp.copy(m.vel).normalize().lerp(toTgt, 1 - Math.exp(-5.5 * dtM)).normalize();
        m.vel.copy(curDir).multiplyScalar(m.speed);
        m.pos.addScaledVector(m.vel, dtM);
        m.grp.position.copy(m.pos);
        m.grp.lookAt(_mirvLookTmp.copy(m.pos).add(m.vel));

        const buf = m.trailBuf, colBuf = m.trailColBuf, maxPts = buf.length / 3;
        buf.copyWithin(0, 3);
        buf[(maxPts - 1) * 3] = m.pos.x;
        buf[(maxPts - 1) * 3 + 1] = m.pos.y;
        buf[(maxPts - 1) * 3 + 2] = m.pos.z;
        for (let k = 0; k < maxPts; k++) {
          const t = k / (maxPts - 1);
          const f = t * t;
          colBuf[k * 3] = 1.0 * f;
          colBuf[k * 3 + 1] = 0.58 * f;
          colBuf[k * 3 + 2] = 0.16 * f;
        }
        m.trailGeo.attributes.position.needsUpdate = true;
        m.trailGeo.attributes.color.needsUpdate = true;
      }
    }

    // Update Micro Black Holes
    for (let i = blackholes.length - 1; i >= 0; i--) {
      const bh = blackholes[i];
      if (effScale > 0) {
        const dtSim = dtSimTotal * 0.6;
        bh.age += dt;
        const r = Math.hypot(bh.rx, bh.ry, bh.rz);
        if (r > 1e5) {
          const gAcc = (-MU_EARTH * Math.max(0.2, cfg.gravityMult ?? 1.0)) / (r * r * r);
          bh.vx += gAcc * bh.rx * dtSim;
          bh.vy += gAcc * bh.ry * dtSim;
          bh.vz += gAcc * bh.rz * dtSim;
        }
        bh.rx += bh.vx * dtSim;
        bh.ry += bh.vy * dtSim;
        bh.rz += bh.vz * dtSim;
        bh.grp.position.set(bh.rx * SCENE_PER_M, bh.ry * SCENE_PER_M, bh.rz * SCENE_PER_M);
        bh.grp.rotation.y += dt * 2.4;

        if (r < R_EARTH_M * 2.1) {
          bh.suckAccum += dt * 24;
          if (bh.suckAccum >= 1) {
            bh.suckAccum = 0;
            effects.spawnBlackHoleSuction(bh);
          }
          shakeIntensity = Math.min(0.22, Math.max(shakeIntensity, 0.04 * cfg.shakeMult));
        }

        if (r <= R_EARTH_M * 1.02 || bh.age > 16) {
          earthSpinGroup.updateMatrixWorld();
          const worldPosScene = new THREE.Vector3(bh.rx * SCENE_PER_M, bh.ry * SCENE_PER_M, bh.rz * SCENE_PER_M);
          const impactPt = worldPosScene.clone().normalize().multiplyScalar(R_CRUST_OUT);
          const localDir = earthSpinGroup.worldToLocal(impactPt.clone()).normalize();
          const terrain = sampleEarthTerrain(localDir, textures);
          const pw = bh.power * cfg.destructMult;
          const visAng = Math.min(0.65, 0.28 * Math.sqrt(pw));

          effects.addSurfaceCrater(localDir, visAng, 2.2, terrain.isOcean, 4.0);
          effects.spawnFireball(localDir, 0.72 * Math.sqrt(pw), 0xa855f7, 0.01, 1.45, false);
          effects.spawnSphericalShockwave(localDir, Math.min(2.4, visAng * 3.8), 0xc084fc, 0.92, 0.06, 1.012);
          effects.spawnSphericalShockwave(localDir, Math.min(2.8, visAng * 4.5), 0xf472b6, 1.15, 0.04, 1.006);
          effects.triggerBlastLight(impactPt, 0xc084fc, 11.0 * pw);
          effects.spawnEjectaPlume(impactPt.clone().multiplyScalar(M_PER_SCENE), 22000, 1e8 * pw, terrain.isOcean, false, 'void');

          if (cfg.sfxEnabled) {
            audio.playImpactSfx(2e8 * pw, false, 'blackhole', terrain.isOcean);
            shakeIntensity = Math.min(0.38, Math.max(shakeIntensity, 0.18 * cfg.shakeMult));
            exposureBoost = Math.min(0.75, exposureBoost + 0.32 * cfg.flashMult);
            if (cfg.flashMult > 0.05) {
              elFlash.style.opacity = Math.min(0.85, 0.55 * cfg.flashMult).toFixed(2);
              setTimeout(() => { elFlash.style.opacity = '0'; }, 120);
            }
          }

          vitals.totalImpacts++;
          vitals.totalMt += 2e8 * pw;
          vitals.earthDeltaV += 0.04 * pw;
          vitals.biosphere = Math.max(0, vitals.biosphere - (35 * pw) / Math.max(0.25, cfg.bioResilience));
          vitals.globalMelt = clamp01(vitals.globalMelt + 0.18 * pw);
          effects.syncCraterUniforms();
          updateVitalsUI();
          elLastType.textContent = 'SINGULARITY EVENT';
          elLastType.className = 'imp-badge crit';
          elLastReport.innerHTML = `<div style="font-size:0.72rem;font-weight:600;color:#f3e8ff;">🕳️ Micro Black Hole @ ${terrain.coordStr}</div><div style="font-size:0.66rem;color:var(--text-secondary);">ภาวะเอกฐานฉีกกระชากเปลือกโลก (${terrain.terrainStr})</div>`;
          appendLogEntry(`🕳️ SINGULARITY BREACH @ ${terrain.coordStr} · Mass Tear`, 'roche');

          effects.disposeBlackHole(bh);
          blackholes.splice(i, 1);
          updateActiveCountBadge();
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
    applySettingsToEngine();
    syncSettingsUI();
    audio.playUnlockChime();
    showToast('☄️ SOLAR SMASH DESTRUCTION MODE // PROJECT IMPACTOR');
  }

  function exit() {
    if (!isActive) return;
    isActive = false;
    followTarget = false;
    followAstId = null;
    beamStrokeActive = false;
    timedBeamSec = 0;
    exposureBoost = 0;
    audio.stopBeamLoop();
    effects.setOrbitalBeam(null, 'laser', 1, false);
    impBtnFollow?.classList.remove('active');
    document.body.classList.remove(
      'impact-mode', 'imp-open-lab', 'imp-open-tel',
      'imp-open-settings', 'imp-lab-collapsed', 'imp-tel-collapsed'
    );
    applySettingsToEngine();
    syncSettingsUI();
    effects.hidePreview();
    renderer.domElement.style.cursor = 'grab';
    showToast('กลับสู่โหมดสำรวจโครงสร้างโลกปกติ');
  }

  function setWeaponMode(wMode) {
    cfg.weaponMode = wMode;
    beamStrokeActive = false;
    timedBeamSec = 0;
    audio.stopBeamLoop();
    effects.setOrbitalBeam(null, wMode, 1, false);
    document.querySelectorAll('#imp-weapon-grid .imp-weapon-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.weapon === wMode);
    });
    const astSec = document.getElementById('imp-asteroid-mode-sec');
    if (astSec) astSec.style.display = wMode === 'asteroid' ? 'flex' : 'none';

    if (wMode === 'laser') {
      elHintBar.textContent = '🔦 พลาสมาเลเซอร์: คลิกหรือกดลากบนโลกเพื่อกรีดร่องแมกมา • ลากนอกโลกเพื่อหมุนมุมกล้อง • Esc เพื่อออก';
    } else if (wMode === 'cryo') {
      elHintBar.textContent = '❄️ ลำแสงแช่แข็ง: คลิกหรือกดลากบนโลกเพื่อแช่แข็งทวีปและมหาสมุทรเป็นน้ำแข็ง';
    } else if (wMode === 'solar') {
      elHintBar.textContent = '☀️ ลำแสงสุริยะ: คลิกหรือลากบนโลกเพื่อเผาผลาญชั้นบรรยากาศและหลอมเปลือกโลก';
    } else if (wMode === 'missile') {
      elHintBar.textContent = '🚀 ขีปนาวุธ MIRV: คลิกบนจุดใดของโลกเพื่อระดมยิงหัวรบนิวเคลียร์นำวิถี';
    } else if (wMode === 'blackhole') {
      elHintBar.textContent = '🕳️ หลุมดำจิ๋ว: คลิกบนโลกหรืออวกาศเพื่อปล่อยหลุมดำฉีกกระชากเปลือกโลก';
    } else if (cfg.launchMode === 'slingshot') {
      elHintBar.textContent = '🛸 โหมดวงโคจร: คลิกในอวกาศข้างโลกเพื่อส่งวัตถุเข้าวงโคจร เหวี่ยงแรงโน้มถ่วง หรือทดสอบ Roche!';
    } else if (cfg.launchMode === 'barrage') {
      elHintBar.textContent = '☄️ โหมดระดมยิง: คลิกบนพื้นผิวโลกเพื่อปล่อยฝูงดาวเคราะห์น้อยถล่มพร้อมกัน!';
    } else {
      elHintBar.textContent = '🎯 เลื่อนเมาส์บนโลกเพื่อดูเส้นโค้ง RK4 • คลิกเพื่อยิง • ลากเพื่อหมุนมุมกล้อง • Esc เพื่อออก';
    }
  }

  // Bind Weapon & Customizer UI Controls
  document.querySelectorAll('#imp-weapon-grid .imp-weapon-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playUiClick(780);
      setWeaponMode(btn.dataset.weapon);
    });
  });

  document.querySelectorAll('#imp-lab-tabs .imp-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playUiClick(700);
      const targetTab = btn.dataset.tab;
      document.querySelectorAll('#imp-lab-tabs .imp-tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('#impact-lab-panel .imp-tab-pane').forEach((pane) => {
        pane.classList.toggle('active', pane.dataset.pane === targetTab);
      });
    });
  });

  document.querySelectorAll('#imp-preset-grid .imp-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playUiClick(820);
      if (cfg.weaponMode !== 'asteroid') setWeaponMode('asteroid');
      applyPreset(btn.dataset.preset);
    });
  });

  document.querySelectorAll('#imp-mode-row .imp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playUiClick(740);
      cfg.launchMode = btn.dataset.lmode;
      document.querySelectorAll('#imp-mode-row .imp-seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      setWeaponMode('asteroid');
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
  chkSfx.addEventListener('change', () => {
    cfg.sfxEnabled = chkSfx.checked;
    if (!cfg.sfxEnabled) audio.stopBeamLoop();
  });

  document.querySelectorAll('.imp-time-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playUiClick(860);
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
    if (cfg.weaponMode === 'missile') {
      fireMissileSalvo(camera.position.clone().normalize().multiplyScalar(R_CRUST_OUT));
    } else {
      fireRandomSwarm();
    }
  });
  impBtnFollow?.addEventListener('click', () => {
    audio.playUiClick(740);
    followTarget = !followTarget;
    impBtnFollow.classList.toggle('active', followTarget);
    if (followTarget && effects.asteroids.length > 0) {
      followAstId = effects.asteroids[effects.asteroids.length - 1].id;
    }
  });
  document.getElementById('imp-btn-reset').addEventListener('click', () => {
    audio.playUiClick(620);
    resetEarth();
  });
  document.getElementById('imp-btn-exit').addEventListener('click', exit);

  impBtnSpin.addEventListener('click', () => {
    audio.playUiClick(720);
    state.autoRotate = !state.autoRotate;
    impBtnSpin.classList.toggle('active', state.autoRotate);
    btnAutoRotate.classList.toggle('active', state.autoRotate);
  });

  impBtnClouds.addEventListener('click', () => {
    audio.playUiClick(720);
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
    document.body.classList.remove('imp-open-tel', 'imp-open-settings');
  });
  document.getElementById('imp-btn-mob-tel').addEventListener('click', () => {
    document.body.classList.toggle('imp-open-tel');
    document.body.classList.remove('imp-open-lab', 'imp-open-settings');
  });
  document.getElementById('imp-btn-close-lab')?.addEventListener('click', () => {
    document.body.classList.remove('imp-open-lab');
  });
  document.getElementById('imp-btn-close-tel')?.addEventListener('click', () => {
    document.body.classList.remove('imp-open-tel');
  });

  // ==================== SETTINGS COMMAND CENTER BINDINGS ====================
  let activeSettingsTab = 'graphics';
  function setSettingsTab(tabId) {
    const resolved = (!isActive && tabId === 'physics') ? 'graphics' : tabId;
    activeSettingsTab = resolved;
    document.querySelectorAll('#imp-set-tabs .imp-set-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.settab === resolved);
    });
    document.querySelectorAll('#impact-settings-modal .imp-set-pane').forEach((p) => {
      p.classList.toggle('active', p.dataset.setpane === resolved);
    });
  }

  function openSettings() {
    if (isActive) audio.playUiClick(820);
    document.body.classList.remove('imp-open-lab', 'imp-open-tel');
    if (!isActive && activeSettingsTab === 'physics') setSettingsTab('graphics');
    document.body.classList.add('imp-open-settings');
    syncSettingsUI();
  }
  function closeSettings() {
    if (isActive) audio.playUiClick(680);
    document.body.classList.remove('imp-open-settings');
  }

  function toggleSettings() {
    if (document.body.classList.contains('imp-open-settings')) closeSettings();
    else openSettings();
  }

  document.getElementById('imp-btn-settings')?.addEventListener('click', toggleSettings);
  document.getElementById('btn-main-settings')?.addEventListener('click', toggleSettings);
  document.getElementById('imp-btn-close-settings')?.addEventListener('click', closeSettings);
  document.getElementById('imp-btn-done-settings')?.addEventListener('click', closeSettings);
  document.getElementById('impact-settings-backdrop')?.addEventListener('click', closeSettings);

  document.querySelectorAll('#imp-set-tabs .imp-set-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isActive) audio.playUiClick(740);
      setSettingsTab(btn.dataset.settab);
    });
  });

  document.querySelectorAll('#imp-set-graphic-row .imp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isActive) audio.playUiClick(880);
      cfg.lowPolyMode = btn.dataset.gmode === 'lowpoly';
      applySettingsToEngine();
      syncSettingsUI();
    });
  });

  document.querySelectorAll('#imp-set-lp-detail .imp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isActive) audio.playUiClick(780);
      cfg.lowPolySubdiv = Number(btn.dataset.lpsub);
      applySettingsToEngine();
      syncSettingsUI();
    });
  });

  setSlExtrude?.addEventListener('input', () => {
    cfg.lowPolyExtrude = Number(setSlExtrude.value) / 100;
    applySettingsToEngine();
    syncSettingsUI();
  });

  document.querySelectorAll('#imp-set-particles .imp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isActive) audio.playUiClick(760);
      cfg.particleScale = Number(btn.dataset.pscale);
      syncSettingsUI();
    });
  });

  setChkShards?.addEventListener('change', () => { cfg.shards3d = setChkShards.checked; });
  setChkDynLight?.addEventListener('change', () => { cfg.dynamicLight = setChkDynLight.checked; });

  setSlAtmo?.addEventListener('input', () => {
    cfg.atmoGlow = Number(setSlAtmo.value) / 100;
    effects.syncCraterUniforms();
    syncSettingsUI();
  });
  setSlGlow?.addEventListener('input', () => {
    cfg.craterGlow = Number(setSlGlow.value) / 100;
    effects.syncCraterUniforms();
    syncSettingsUI();
  });
  setSlMaxCrater?.addEventListener('input', () => {
    cfg.maxCraters = Number(setSlMaxCrater.value);
    syncSettingsUI();
  });

  document.querySelectorAll('#imp-set-cool .imp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isActive) audio.playUiClick(760);
      cfg.craterCoolMult = Number(btn.dataset.cool);
      syncSettingsUI();
    });
  });

  setSlShake?.addEventListener('input', () => { cfg.shakeMult = Number(setSlShake.value) / 100; syncSettingsUI(); });
  setSlFlash?.addEventListener('input', () => { cfg.flashMult = Number(setSlFlash.value) / 100; syncSettingsUI(); });
  setSlSpin?.addEventListener('input', () => { cfg.rotSpeedMult = Number(setSlSpin.value) / 100; syncSettingsUI(); });
  setSlHudAlpha?.addEventListener('input', () => {
    cfg.hudAlpha = Number(setSlHudAlpha.value) / 100;
    document.documentElement.style.setProperty('--imp-hud-alpha', cfg.hudAlpha.toFixed(2));
    document.documentElement.style.setProperty('--main-hud-alpha', clamp01(cfg.hudAlpha + 0.14).toFixed(2));
    syncSettingsUI();
  });
  setChkAutoRotate?.addEventListener('change', () => {
    state.autoRotate = setChkAutoRotate.checked;
    state.userAutoRotateOverride = state.autoRotate;
    btnAutoRotate?.classList.toggle('active', state.autoRotate);
    impBtnSpin?.classList.toggle('active', state.autoRotate);
  });
  setChkClouds?.addEventListener('change', () => {
    state.cloudsEnabled = setChkClouds.checked;
    btnClouds?.classList.toggle('active', state.cloudsEnabled);
    impBtnClouds?.classList.toggle('active', state.cloudsEnabled);
  });
  setChkAutoSlow?.addEventListener('change', () => { cfg.autoSlowMo = setChkAutoSlow.checked; });

  setSlVol?.addEventListener('input', () => {
    cfg.masterVol = Number(setSlVol.value) / 100;
    if (isActive) audio.ensureAudio();
    syncSettingsUI();
  });
  setSlBass?.addEventListener('input', () => { cfg.bassBoost = Number(setSlBass.value) / 100; syncSettingsUI(); });
  setChkUiClick?.addEventListener('change', () => { cfg.uiClicks = setChkUiClick.checked; });

  setSlWeaponPow?.addEventListener('input', () => { cfg.weaponPower = Number(setSlWeaponPow.value) / 100; syncSettingsUI(); });
  setSlDestMult?.addEventListener('input', () => {
    cfg.destructMult = Number(setSlDestMult.value) / 100;
    syncParamLabels();
    syncSettingsUI();
  });
  setSlGravMult?.addEventListener('input', () => {
    cfg.gravityMult = Number(setSlGravMult.value) / 100;
    syncParamLabels();
    syncSettingsUI();
  });

  document.querySelectorAll('#imp-set-biores .imp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isActive) audio.playUiClick(760);
      cfg.bioResilience = Number(btn.dataset.biores);
      syncSettingsUI();
    });
  });
  setChkAutoHeal?.addEventListener('change', () => { cfg.autoHeal = setChkAutoHeal.checked; });

  document.getElementById('imp-btn-reset-settings')?.addEventListener('click', () => {
    if (isActive) audio.playUiClick(640);
    Object.assign(cfg, DEFAULT_SETTINGS);
    applySettingsToEngine();
    syncSettingsUI();
    syncParamLabels();
    showToast('↺ คืนค่าเริ่มต้นเรียบร้อยแล้ว');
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

  // Initialize Default Preset (Chicxulub) & Settings
  applyPreset('chicxulub');
  syncSettingsUI();
  updateVitalsUI();
  if (window.location.search.includes('impact=1') || window.location.hash.toLowerCase() === '#impact') {
    setTimeout(() => enter(), 350);
  }

  return {
    get isActive() { return isActive; },
    get isSettingsOpen() { return document.body.classList.contains('imp-open-settings'); },
    get timeScale() { return cfg.timeScale; },
    get rotSpeedMult() { return cfg.rotSpeedMult; },
    get shakeOffset() { return shakeOffset; },
    get exposureBoost() { return exposureBoost; },
    get isBeamActive() { return beamStrokeActive; },
    enter,
    exit,
    openSettings,
    closeSettings,
    update,
    handlePointerDown(ray) {
      if (!isActive) return false;
      if (cfg.weaponMode === 'laser' || cfg.weaponMode === 'cryo' || cfg.weaponMode === 'solar') {
        const hits = raycaster.intersectObject(getTargetEarthMesh(), false);
        if (hits.length > 0) {
          audio.ensureAudio();
          beamStrokeActive = true;
          timedBeamSec = 0;
          beamWorldPt.copy(hits[0].point);
          effects.setOrbitalBeam(beamWorldPt, cfg.weaponMode, cfg.weaponPower, true);
          audio.startBeamLoop(cfg.weaponMode);
          stampBeamCrater(beamWorldPt, cfg.weaponMode);
          lastBeamStampMs = performance.now();
          return true;
        }
      }
      return false;
    },
    handlePointerUp() {
      if (!beamStrokeActive) return false;
      beamStrokeActive = false;
      audio.stopBeamLoop();
      effects.setOrbitalBeam(null, cfg.weaponMode, 1, false);
      return true;
    },
    handlePointerMove(ray) {
      if (beamStrokeActive && (cfg.weaponMode === 'laser' || cfg.weaponMode === 'cryo' || cfg.weaponMode === 'solar')) {
        const hits = raycaster.intersectObject(getTargetEarthMesh(), false);
        if (hits.length > 0) {
          beamWorldPt.copy(hits[0].point);
          effects.setOrbitalBeam(beamWorldPt, cfg.weaponMode, cfg.weaponPower, true);
        }
      }
      updateAimPreview(ray);
      renderer.domElement.style.cursor = 'crosshair';
      hoverTooltip.classList.remove('visible');
    },
    handlePointerLeave() {
      effects.hidePreview();
    },
    handlePointerClick(ray) {
      const targetMesh = getTargetEarthMesh();
      if (cfg.weaponMode === 'laser' || cfg.weaponMode === 'cryo' || cfg.weaponMode === 'solar') {
        const hits = raycaster.intersectObject(targetMesh, false);
        if (hits.length > 0) triggerTimedBeamBurst(hits[0].point, cfg.weaponMode);
        return;
      }
      if (cfg.weaponMode === 'missile') {
        const hits = raycaster.intersectObject(targetMesh, false);
        if (hits.length > 0) fireMissileSalvo(hits[0].point);
        else fireMissileSalvo(camera.position.clone().normalize().multiplyScalar(R_CRUST_OUT));
        return;
      }
      if (cfg.weaponMode === 'blackhole') {
        const hits = raycaster.intersectObject(targetMesh, false);
        fireBlackHole(hits.length > 0 ? hits[0].point : null, ray);
        return;
      }
      if (cfg.launchMode === 'slingshot') {
        fireOrbitalSlingshot(ray);
        return;
      }
      const hits = raycaster.intersectObject(targetMesh, false);
      if (hits.length > 0) {
        fireAtWorldPoint(hits[0].point);
      } else {
        fireOrbitalSlingshot(ray);
      }
    }
  };
}
