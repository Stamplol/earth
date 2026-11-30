import { sampleAlignedGrid } from '../data/scientificGeodata.js';

// Real Physical Constants (SI)
export const G_CONST = 6.67430e-11;
export const M_EARTH = 5.9722e24;
export const MU_EARTH = 3.986004418e14;
export const MU_MOON = 4.9048695e12;
export const R_EARTH_M = 6371000.0;
export const J2_EARTH = 1.08262668e-3;
export const G0_SURF = 9.80665;
export const OMEGA_EARTH = 7.2921159e-5; // rad/s
export const C_LIGHT = 299792458.0;
export const J_PER_MT = 4.184e15;
export const RHO_EARTH = 5514.0;
export const ATMO_TOP_M = 140000.0;
export const ATMO_H_M = 8000.0;
export const RHO_ATMO_0 = 1.225;
export const SIM_BASE_SECONDS_PER_SEC = 180.0; // 1x = 3 real min/s

export const COMPOSITIONS = {
  ice:      { name: 'Ice / Comet', density: 900,   yieldPa: 1.0e5,  ablationQ: 2.5e6, color: 0xaad8ff, emissive: 0x163858, rough: 0.55, metal: 0.05 },
  rubble:   { name: 'Rubble Pile', density: 1500,  yieldPa: 4.5e5,  ablationQ: 5.5e6, color: 0x7c746a, emissive: 0x181310, rough: 0.96, metal: 0.04 },
  carbon:   { name: 'C-Type',      density: 2200,  yieldPa: 2.0e6,  ablationQ: 7.0e6, color: 0x4b4642, emissive: 0x120f0d, rough: 0.94, metal: 0.08 },
  stony:    { name: 'S-Type Rock', density: 3300,  yieldPa: 1.2e7,  ablationQ: 8.2e6, color: 0x8b7e72, emissive: 0x1c1713, rough: 0.88, metal: 0.14 },
  iron:     { name: 'M-Type Iron', density: 7870,  yieldPa: 1.2e8,  ablationQ: 9.0e6, color: 0x8f9aa6, emissive: 0x161b22, rough: 0.36, metal: 0.84 },
  tungsten: { name: 'Tungsten',    density: 19300, yieldPa: 7.5e8,  ablationQ: 1.4e7, color: 0xb6bec8, emissive: 0x1c2026, rough: 0.24, metal: 0.94 },
  custom:   { name: 'Custom',      density: 3300,  yieldPa: 1.2e7,  ablationQ: 8.0e6, color: 0x9b8c7c, emissive: 0x1e1812, rough: 0.78, metal: 0.25 }
};

export const PRESETS = {
  chelyabinsk:  { name: 'Chelyabinsk (2013)',    diamM: 20,      velKmS: 19.0,  comp: 'stony',    dens: 3300,  yieldPa: 4.5e6, angle: 18, distRe: 2.6 },
  tunguska:     { name: 'Tunguska (1908)',       diamM: 65,      velKmS: 27.0,  comp: 'carbon',   dens: 1900,  yieldPa: 1.2e6, angle: 35, distRe: 3.0 },
  barringer:    { name: 'Meteor Crater',         diamM: 50,      velKmS: 12.8,  comp: 'iron',     dens: 7870,  yieldPa: 1.4e8, angle: 80, distRe: 2.8 },
  apophis:      { name: 'Apophis (99942)',       diamM: 370,     velKmS: 12.6,  comp: 'stony',    dens: 3200,  yieldPa: 1.5e7, angle: 45, distRe: 3.4 },
  chicxulub:    { name: 'Chicxulub (66 Ma)',     diamM: 11000,   velKmS: 20.0,  comp: 'carbon',   dens: 2200,  yieldPa: 2.0e6, angle: 60, distRe: 3.6 },
  vesta:        { name: 'Vesta Planet-Killer',   diamM: 525000,  velKmS: 22.0,  comp: 'stony',    dens: 3456,  yieldPa: 2.5e7, angle: 55, distRe: 4.6 },
  theia:        { name: 'Theia Protoplanet',     diamM: 6100000, velKmS: 10.2,  comp: 'stony',    dens: 3930,  yieldPa: 4.0e7, angle: 45, distRe: 6.2 },
  tungsten:     { name: 'Rods from God',         diamM: 6,       velKmS: 11.2,  comp: 'tungsten', dens: 19300, yieldPa: 7.5e8, angle: 85, distRe: 2.2 },
  relativistic: { name: 'Relativistic 0.17c',    diamM: 10,      velKmS: 50000, comp: 'iron',     dens: 7870,  yieldPa: 2.0e8, angle: 65, distRe: 5.5 },
  roche:        { name: 'Roche Tidal Comet',     diamM: 18000,   velKmS: 9.0,   comp: 'ice',      dens: 900,   yieldPa: 5.0e4, angle: 12, distRe: 3.8 }
};

// Formatting Utilities
export function fmtLength(m) {
  if (m >= 1e6) return `${(m / 1e3).toLocaleString('en-US', { maximumFractionDigits: 0 })} km`;
  if (m >= 10000) return `${(m / 1e3).toFixed(1)} km`;
  if (m >= 1000) return `${(m / 1e3).toFixed(2)} km`;
  if (m >= 10) return `${m.toFixed(0)} m`;
  return `${m.toFixed(1)} m`;
}

export function fmtVelocity(kmS) {
  const beta = (kmS * 1000) / C_LIGHT;
  if (beta >= 0.01) return `${kmS.toLocaleString('en-US', { maximumFractionDigits: 0 })} km/s (${(beta * 100).toFixed(1)}% c)`;
  if (kmS >= 100) return `${kmS.toFixed(0)} km/s`;
  return `${kmS.toFixed(1)} km/s`;
}

export function fmtEnergyMt(mt) {
  if (mt >= 1e12) return `${(mt / 1e12).toFixed(2)} Tt`;
  if (mt >= 1e9) return `${(mt / 1e9).toFixed(2)}B Mt`;
  if (mt >= 1e6) return `${(mt / 1e6).toFixed(2)}M Mt`;
  if (mt >= 1e3) return `${(mt / 1e3).toFixed(1)}k Mt`;
  if (mt >= 1) return `${mt.toFixed(2)} Mt`;
  if (mt >= 1e-3) return `${(mt * 1000).toFixed(1)} kt`;
  return `${(mt * 1e6).toFixed(1)} tons`;
}

export function fmtMass(kg) {
  if (kg <= 0) return '0 kg';
  const exp = Math.floor(Math.log10(kg));
  if (exp >= 6) return `${(kg / Math.pow(10, exp)).toFixed(2)}×10^${exp} kg`;
  return `${kg.toLocaleString('en-US', { maximumFractionDigits: 0 })} kg`;
}

export function fmtStrength(pa) {
  if (pa >= 1e9) return `${(pa / 1e9).toFixed(2)} GPa`;
  if (pa >= 1e6) return `${(pa / 1e6).toFixed(1)} MPa`;
  return `${(pa / 1e3).toFixed(0)} kPa`;
}

// Logarithmic Slider Conversions
export const logToDiam  = (s) => Math.pow(10, (s / 1000) * Math.log10(6500000));
export const diamToLog  = (m) => Math.round((Math.log10(Math.max(1, Math.min(6500000, m))) / Math.log10(6500000)) * 1000);
export const logToVel   = (s) => Math.pow(10, (s / 1000) * 5.0);
export const velToLog   = (k) => Math.round((Math.log10(Math.max(1, Math.min(100000, k))) / 5.0) * 1000);
export const logToDens  = (s) => 200 * Math.pow(250, s / 1000);
export const densToLog  = (d) => Math.round((Math.log(Math.max(200, Math.min(50000, d)) / 200) / Math.log(250)) * 1000);
export const logToYield = (s) => 5e4 * Math.pow(2e5, s / 1000);
export const yieldToLog = (y) => Math.round((Math.log(Math.max(5e4, Math.min(1e10, y)) / 5e4) / Math.log(2e5)) * 1000);

// Exact Terrain / Ocean Depth / CRUST1.0 Moho Lookup from Local Unit Direction
export function sampleEarthTerrain(localDir, textures) {
  const sy = Math.max(-1, Math.min(1, localDir.y));
  const theta = Math.acos(sy);
  const vCanvas = theta / Math.PI;
  const lat = 90 - vCanvas * 180;
  let phi = Math.atan2(localDir.z, -localDir.x);
  if (phi < 0) phi += Math.PI * 2;
  const u = phi / (Math.PI * 2);
  const lon = u * 360 - 180;

  const ix = Math.floor(u * textures.texW) % textures.texW;
  const iy = Math.min(textures.texH - 1, Math.max(0, Math.floor(vCanvas * textures.texH)));
  const idx = iy * textures.texW + ix;
  const hVal = textures.heightField ? textures.heightField[idx] : 0;
  const isOcean = textures.waterMask ? textures.waterMask[idx] === 1 : hVal < 0;

  let elevKm = hVal;
  let mohoKm = isOcean ? 11.5 : 38.0;
  if (textures.sciGrids) {
    if (!textures.heightField) {
      elevKm = sampleAlignedGrid(textures.sciGrids.elevKm, textures.sgW, textures.sgH, u, vCanvas);
    }
    mohoKm = Math.max(6.0, sampleAlignedGrid(textures.sciGrids.mohoKm, textures.sgW, textures.sgH, u, vCanvas));
  }
  const waterDepthM = isOcean ? Math.max(50, Math.abs(Math.min(-0.05, elevKm)) * 1000) : 0;
  const targetRho = isOcean ? 2950 : 2750;

  return {
    lat, lon, isOcean, elevKm, mohoKm, waterDepthM, targetRho,
    coordStr: `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`,
    terrainStr: isOcean
      ? `มหาสมุทรลึก ${(waterDepthM / 1000).toFixed(2)} km · Moho ${mohoKm.toFixed(0)} km`
      : `ทวีป (${elevKm >= 0 ? '+' : ''}${elevKm.toFixed(2)} km) · Moho ${mohoKm.toFixed(0)} km`
  };
}
