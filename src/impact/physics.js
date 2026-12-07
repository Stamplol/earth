import * as THREE from 'three';
import { clamp01 } from '../core/math.js';
import {
  M_EARTH,
  MU_EARTH,
  MU_MOON,
  R_EARTH_M,
  J2_EARTH,
  G0_SURF,
  OMEGA_EARTH,
  C_LIGHT,
  J_PER_MT,
  ATMO_TOP_M,
  ATMO_H_M,
  RHO_ATMO_0
} from './constants.js';

// Real Relativistic Kinetic Energy (Exact for both Classical & Relativistic Speeds)
export function computeKineticEnergyJ(massKg, speedMS) {
  const beta = Math.min(speedMS / C_LIGHT, 0.99999);
  if (beta > 0.005) {
    const gamma = 1.0 / Math.sqrt(1.0 - beta * beta);
    return (gamma - 1.0) * massKg * C_LIGHT * C_LIGHT;
  }
  return 0.5 * massKg * speedMS * speedMS;
}

// Collins, Melosh & Marcus (2005) + Ward & Asphaug (2000) Impact Physics Calculator
export function evaluateImpactPhysics({ massKg, diamM, dens, speedMS, angleDeg, terrain, isAirburst, airburstAltM, destructMult = 1.0 }) {
  const energyJ = computeKineticEnergyJ(massKg, speedMS);
  const energyMt = energyJ / J_PER_MT;
  const hiroshimaEq = energyMt / 0.015;
  const chicxulubEq = energyMt / 1e8;

  // Seismic Moment Magnitude Mw (Collins et al. 2005 eq. 45)
  const seismicMw = Math.max(0, 0.67 * Math.log10(Math.max(1e6, energyJ)) - 5.87);
  // Fireball radius (m)
  const fireballM = 0.002 * Math.pow(Math.max(1, energyJ), 1 / 3) * Math.sqrt(Math.max(0.2, destructMult));
  // Airblast 5-psi structural collapse radius (scaled from 1 Mt ≈ 6.5 km)
  const blast5PsiM = 6500 * Math.pow(Math.max(1e-6, energyMt), 1 / 3) * Math.sqrt(Math.max(0.2, destructMult));

  let transientDiamM = 0;
  let finalDiamM = 0;
  let craterDepthM = 0;
  let mantleBreach = false;
  let tsunami100kmM = 0;
  let tsunami1000kmM = 0;

  if (!isAirburst) {
    const sinTheta = Math.max(0.087, Math.sin(THREE.MathUtils.degToRad(angleDeg)));
    const vEff = Math.sqrt((2.0 * energyJ) / Math.max(1, massKg));
    transientDiamM = 1.161
      * Math.pow(dens / terrain.targetRho, 1 / 3)
      * Math.pow(Math.max(0.1, diamM), 0.78)
      * Math.pow(Math.max(100, vEff), 0.44)
      * Math.pow(G0_SURF, -0.22)
      * Math.pow(sinTheta, 1 / 3)
      * Math.max(0.2, destructMult);

    if (terrain.isOcean && terrain.waterDepthM > diamM * 1.5) {
      const atten = clamp01(1.0 - (terrain.waterDepthM / (diamM * 18.0)) * 0.45);
      transientDiamM *= Math.max(0.35, atten);
    }

    // Simple-to-Complex Crater Collapse Transition on Earth (Dc = 3.2 km)
    const Dc = 3200.0;
    if (transientDiamM < 2560.0) {
      finalDiamM = 1.25 * transientDiamM;
      craterDepthM = 0.20 * finalDiamM;
    } else {
      finalDiamM = 1.17 * Math.pow(transientDiamM, 1.13) / Math.pow(Dc, 0.13);
      craterDepthM = 0.294 * Math.pow(finalDiamM / 1000, 0.301) * 1000;
    }
    finalDiamM = Math.min(finalDiamM, R_EARTH_M * 1.95);
    const transientDepthM = transientDiamM / (2.0 * Math.sqrt(2.0));
    mantleBreach = (transientDepthM / 1000.0) > terrain.mohoKm;

    // Ocean Impact Tsunami (Ward & Asphaug 2000)
    if (terrain.isOcean && terrain.waterDepthM > 50) {
      const cavityR = Math.max(50, transientDiamM * 0.5);
      const initAmp = Math.min(0.14 * transientDiamM, terrain.waterDepthM * 1.2);
      tsunami100kmM = initAmp * Math.pow(cavityR / Math.max(cavityR, 100000), 0.75);
      tsunami1000kmM = initAmp * Math.pow(cavityR / Math.max(cavityR, 1000000), 0.75);
    }
  }

  // Earth velocity impulse Δv = p / M_earth
  const gamma = 1.0 / Math.sqrt(1.0 - Math.min(speedMS / C_LIGHT, 0.9999) ** 2);
  const earthDv = (gamma * massKg * speedMS) / M_EARTH;

  let severity = 'LOCAL';
  let sevClass = 'ok';
  if (energyMt >= 5e11) { severity = 'PLANETARY DISRUPTION'; sevClass = 'crit'; }
  else if (energyMt >= 5e9) { severity = 'GLOBAL MAGMA OCEAN'; sevClass = 'crit'; }
  else if (energyMt >= 5e7) { severity = 'MASS EXTINCTION (CHICXULUB)'; sevClass = 'crit'; }
  else if (energyMt >= 5e4) { severity = 'CONTINENTAL DEVASTATION'; sevClass = 'warn'; }
  else if (energyMt >= 50) { severity = 'REGIONAL CATASTROPHE'; sevClass = 'warn'; }
  else if (isAirburst) { severity = 'ATMOSPHERIC AIRBURST'; sevClass = 'air'; }

  return {
    energyJ, energyMt, hiroshimaEq, chicxulubEq, seismicMw, fireballM, blast5PsiM,
    transientDiamM, finalDiamM, craterDepthM, mantleBreach,
    tsunami100kmM, tsunami1000kmM, earthDv, severity, sevClass,
    isAirburst, airburstAltM: airburstAltM || 0
  };
}

export function createGravitySolver({ earthTiltGroup, earthMoonMesh, M_PER_SCENE, cfg, camera }) {
  const poleAxisW = new THREE.Vector3(0, 1, 0);
  const moonPosM = new THREE.Vector3();

  function syncGravityFrame() {
    earthTiltGroup.updateMatrixWorld();
    poleAxisW.set(0, 1, 0).applyQuaternion(earthTiltGroup.quaternion).normalize();
    earthMoonMesh.getWorldPosition(moonPosM).multiplyScalar(M_PER_SCENE);
  }

  // Exact 3D Acceleration Function (Newtonian + J2 Oblateness + Lunar Perturbation + Co-Rotating Atmosphere Drag)
  function computeAccel(rx, ry, rz, vx, vy, vz, massKg, rEffM, includeDrag) {
    let ax = 0, ay = 0, az = 0;
    const r2 = rx * rx + ry * ry + rz * rz;
    const r = Math.sqrt(r2);

    if (cfg.useGravity && r > 1e5) {
      const muEff = MU_EARTH * Math.max(0.05, cfg.gravityMult ?? 1.0);
      const invR3 = -muEff / (r2 * r);
      ax += invR3 * rx;
      ay += invR3 * ry;
      az += invR3 * rz;

      // J2 Earth Oblateness Perturbation (aligned to 23.44° tilted spin axis)
      const zDot = rx * poleAxisW.x + ry * poleAxisW.y + rz * poleAxisW.z;
      const z2r2 = (zDot * zDot) / r2;
      const kJ2 = 1.5 * J2_EARTH * muEff * (R_EARTH_M * R_EARTH_M) / (r2 * r2 * r);
      const cR = 5.0 * z2r2 - 1.0;
      const cP = -2.0 * zDot;
      ax += kJ2 * (cR * rx + cP * poleAxisW.x);
      ay += kJ2 * (cR * ry + cP * poleAxisW.y);
      az += kJ2 * (cR * rz + cP * poleAxisW.z);

      // Optional Lunar Gravity Perturbation
      if (cfg.useMoon) {
        const dx = moonPosM.x - rx;
        const dy = moonPosM.y - ry;
        const dz = moonPosM.z - rz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > 2e12) {
          const invD3 = MU_MOON / (d2 * Math.sqrt(d2));
          ax += invD3 * dx;
          ay += invD3 * dy;
          az += invD3 * dz;
        }
      }
    }

    // US Standard Atmosphere Drag (co-rotating with Earth's tilted spin axis)
    if (includeDrag && cfg.useAtmo && r > R_EARTH_M && r < R_EARTH_M + ATMO_TOP_M && massKg > 1) {
      const alt = r - R_EARTH_M;
      const rhoAtm = RHO_ATMO_0 * Math.exp(-alt / ATMO_H_M);
      const wx = poleAxisW.x * OMEGA_EARTH;
      const wy = poleAxisW.y * OMEGA_EARTH;
      const wz = poleAxisW.z * OMEGA_EARTH;
      const vAtmX = wy * rz - wz * ry;
      const vAtmY = wz * rx - wx * rz;
      const vAtmZ = wx * ry - wy * rx;
      const vrx = vx - vAtmX;
      const vry = vy - vAtmY;
      const vrz = vz - vAtmZ;
      const vr = Math.sqrt(vrx * vrx + vry * vry + vrz * vrz);
      if (vr > 1.0) {
        const area = Math.PI * rEffM * rEffM;
        const dragFactor = -(0.5 * 1.15 * rhoAtm * area * vr) / massKg;
        const maxDecel = vr * 40.0;
        const dMag = Math.min(Math.abs(dragFactor) * vr, maxDecel) / vr;
        ax -= dMag * vrx;
        ay -= dMag * vry;
        az -= dMag * vrz;
      }
    }

    return [ax, ay, az];
  }

  // Single 4th-Order Runge-Kutta (RK4) Integration Step
  function rk4Step(st, dt, includeDrag) {
    const { rx, ry, rz, vx, vy, vz, massKg, rEffM } = st;
    const a1 = computeAccel(rx, ry, rz, vx, vy, vz, massKg, rEffM, includeDrag);
    const k1rx = vx, k1ry = vy, k1rz = vz;
    const k1vx = a1[0], k1vy = a1[1], k1vz = a1[2];

    const dt2 = dt * 0.5;
    const rx2 = rx + k1rx * dt2, ry2 = ry + k1ry * dt2, rz2 = rz + k1rz * dt2;
    const vx2 = vx + k1vx * dt2, vy2 = vy + k1vy * dt2, vz2 = vz + k1vz * dt2;
    const a2 = computeAccel(rx2, ry2, rz2, vx2, vy2, vz2, massKg, rEffM, includeDrag);
    const k2rx = vx2, k2ry = vy2, k2rz = vz2;
    const k2vx = a2[0], k2vy = a2[1], k2vz = a2[2];

    const rx3 = rx + k2rx * dt2, ry3 = ry + k2ry * dt2, rz3 = rz + k2rz * dt2;
    const vx3 = vx + k2vx * dt2, vy3 = vy + k2vy * dt2, vz3 = vz + k2vz * dt2;
    const a3 = computeAccel(rx3, ry3, rz3, vx3, vy3, vz3, massKg, rEffM, includeDrag);
    const k3rx = vx3, k3ry = vy3, k3rz = vz3;
    const k3vx = a3[0], k3vy = a3[1], k3vz = a3[2];

    const rx4 = rx + k3rx * dt, ry4 = ry + k3ry * dt, rz4 = rz + k3rz * dt;
    const vx4 = vx + k3vx * dt, vy4 = vy + k3vy * dt, vz4 = vz + k3vz * dt;
    const a4 = computeAccel(rx4, ry4, rz4, vx4, vy4, vz4, massKg, rEffM, includeDrag);
    const k4rx = vx4, k4ry = vy4, k4rz = vz4;
    const k4vx = a4[0], k4vy = a4[1], k4vz = a4[2];

    const dt6 = dt / 6.0;
    st.rx += (k1rx + 2 * k2rx + 2 * k3rx + k4rx) * dt6;
    st.ry += (k1ry + 2 * k2ry + 2 * k3ry + k4ry) * dt6;
    st.rz += (k1rz + 2 * k2rz + 2 * k3rz + k4rz) * dt6;
    st.vx += (k1vx + 2 * k2vx + 2 * k3vx + k4vx) * dt6;
    st.vy += (k1vy + 2 * k2vy + 2 * k3vy + k4vy) * dt6;
    st.vz += (k1vz + 2 * k2vz + 2 * k3vz + k4vz) * dt6;
  }

  // Backward-RK4 Exact Ballistic Targeting Solver
  function solveAimTrajectory(worldHitPoint, customAngleDeg = null, customDistRe = null, customVelKmS = null) {
    syncGravityFrame();
    const hitNormal = worldHitPoint.clone().normalize();
    const angleDeg = customAngleDeg !== null ? customAngleDeg : cfg.angleDeg;
    const distRe = customDistRe !== null ? customDistRe : cfg.distRe;
    const v0 = (customVelKmS !== null ? customVelKmS : cfg.velKmS) * 1000.0;
    const rLaunch = distRe * R_EARTH_M;

    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const tan = camRight.clone().addScaledVector(camUp, 0.35);
    tan.addScaledVector(hitNormal, -tan.dot(hitNormal));
    if (tan.lengthSq() < 1e-4) {
      tan.set(0, 1, 0).cross(hitNormal);
      if (tan.lengthSq() < 1e-4) tan.set(1, 0, 0);
    }
    tan.normalize();

    const thetaRad = THREE.MathUtils.degToRad(angleDeg);
    let vArr = v0;
    if (cfg.useGravity) {
      const muEff = MU_EARTH * Math.max(0.05, cfg.gravityMult ?? 1.0);
      const gravGain = 2.0 * muEff * (1.0 / R_EARTH_M - 1.0 / Math.max(R_EARTH_M * 1.05, rLaunch));
      vArr = Math.sqrt(Math.max(100, v0 * v0 + gravGain));
    }

    const vArrVec = hitNormal.clone().multiplyScalar(-Math.sin(thetaRad))
      .addScaledVector(tan, Math.cos(thetaRad))
      .multiplyScalar(vArr);

    const st = {
      rx: hitNormal.x * (R_EARTH_M + 2000),
      ry: hitNormal.y * (R_EARTH_M + 2000),
      rz: hitNormal.z * (R_EARTH_M + 2000),
      vx: vArrVec.x,
      vy: vArrVec.y,
      vz: vArrVec.z,
      massKg: 1e12,
      rEffM: 1000
    };

    const pts = [[st.rx, st.ry, st.rz]];
    let elapsed = 0;
    for (let step = 0; step < 220; step++) {
      const r = Math.hypot(st.rx, st.ry, st.rz);
      if (r >= rLaunch) break;
      const spd = Math.hypot(st.vx, st.vy, st.vz);
      const rem = Math.max(2e5, rLaunch - r);
      const dtBack = -Math.min(rem / Math.max(800, spd) * 0.35 + 1.0, (r * 0.045) / Math.max(800, spd));
      rk4Step(st, dtBack, false);
      elapsed += -dtBack;
      pts.push([st.rx, st.ry, st.rz]);
    }
    pts.reverse();
    return {
      startPosM: new THREE.Vector3(st.rx, st.ry, st.rz),
      startVelMS: new THREE.Vector3(st.vx, st.vy, st.vz),
      arrivalSpeedMS: vArr,
      flightTimeSec: elapsed,
      pointsM: pts
    };
  }

  return {
    syncGravityFrame,
    computeAccel,
    rk4Step,
    solveAimTrajectory
  };
}
