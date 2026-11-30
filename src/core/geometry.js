import * as THREE from 'three';

// 3D Earth & Sealed Geological Cutaway Geometry Builder

export function sphericalPoint(r, phi, theta) {
  const sinT = Math.sin(theta);
  return [
    -r * Math.cos(phi) * sinT,
    r * Math.cos(theta),
    r * Math.sin(phi) * sinT
  ];
}

export function appendSphericalPatch(builder, r, phiStart, phiEnd, thetaStart, thetaEnd, wSeg, hSeg, inward = false) {
  const baseIdx = builder.positions.length / 3;
  for (let j = 0; j <= hSeg; j++) {
    const vTheta = j / hSeg;
    const theta = thetaStart + vTheta * (thetaEnd - thetaStart);
    const vUv = 1.0 - theta / Math.PI;
    for (let i = 0; i <= wSeg; i++) {
      const uPhi = i / wSeg;
      const phi = phiStart + uPhi * (phiEnd - phiStart);
      const uUv = phi / (Math.PI * 2);
      const [px, py, pz] = sphericalPoint(r, phi, theta);
      const len = r || 1;
      const nx = (px / len) * (inward ? -1 : 1);
      const ny = (py / len) * (inward ? -1 : 1);
      const nz = (pz / len) * (inward ? -1 : 1);

      builder.positions.push(px, py, pz);
      builder.normals.push(nx, ny, nz);
      builder.uvs.push(uUv, vUv);
    }
  }

  const stride = wSeg + 1;
  for (let j = 0; j < hSeg; j++) {
    for (let i = 0; i < wSeg; i++) {
      const a = baseIdx + j * stride + i;
      const b = baseIdx + (j + 1) * stride + i;
      const c = baseIdx + j * stride + (i + 1);
      const d = baseIdx + (j + 1) * stride + (i + 1);
      if (!inward) {
        builder.indices.push(a, b, c, c, b, d);
      } else {
        builder.indices.push(a, c, b, c, d, b);
      }
    }
  }
}

/**
 * Appends a flat radial cross-section sector cap between rIn and rOut.
 * type: 'y0' (equatorial), 'x0' (phi = PI/2), 'z0' (phi = PI)
 * flipNormal: false for 7/8 main body caps (facing into removed +X/+Y/+Z octant),
 *             true for 1/8 removable wedge caps (facing back into the globe).
 */
export function appendCutCapPlane(builder, type, rIn, rOut, rSeg = 12, angSeg = 24, flipNormal = false) {
  const baseIdx = builder.positions.length / 3;
  const halfPi = Math.PI * 0.5;

  for (let j = 0; j <= angSeg; j++) {
    const tA = j / angSeg;
    for (let i = 0; i <= rSeg; i++) {
      const tR = i / rSeg;
      const r = rIn + tR * (rOut - rIn);
      let px = 0, py = 0, pz = 0;
      let nx = 0, ny = 0, nz = 0;

      if (type === 'y0') {
        const phi = halfPi + tA * halfPi;
        [px, py, pz] = sphericalPoint(r, phi, halfPi);
        py = 0;
        ny = flipNormal ? -1 : 1;
      } else if (type === 'x0') {
        const theta = tA * halfPi;
        [px, py, pz] = sphericalPoint(r, halfPi, theta);
        px = 0;
        nx = flipNormal ? -1 : 1;
      } else { // 'z0'
        const theta = tA * halfPi;
        [px, py, pz] = sphericalPoint(r, Math.PI, theta);
        pz = 0;
        nz = flipNormal ? -1 : 1;
      }

      builder.positions.push(px, py, pz);
      builder.normals.push(nx, ny, nz);
      builder.uvs.push(tA, tR);
    }
  }

  const stride = rSeg + 1;
  for (let j = 0; j < angSeg; j++) {
    for (let i = 0; i < rSeg; i++) {
      const a = baseIdx + j * stride + i;
      const b = baseIdx + j * stride + (i + 1);       // +r
      const c = baseIdx + (j + 1) * stride + i;       // +ang
      const d = baseIdx + (j + 1) * stride + (i + 1); // +r, +ang

      // Analytically verified CCW winding orders:
      // y0 (+Y): (a, b, c)
      // x0 (+X): (a, b, c)
      // z0 (+Z): (a, c, b)
      const standardFirst = type === 'z0' ? false : true;
      const orderABFirst = flipNormal ? !standardFirst : standardFirst;
      if (orderABFirst) {
        builder.indices.push(a, b, c, b, d, c);
      } else {
        builder.indices.push(a, c, b, c, d, b);
      }
    }
  }
}

export function finalizeBuilder(builder) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(builder.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(builder.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(builder.uvs), 2));
  geo.setIndex(builder.indices);
  return geo;
}

/**
 * Builds a watertight 7/8 spherical shell (missing +X, +Y, +Z octant)
 * with separated Geometry groups:
 *   - group 0: curved outer + inner spherical shell surfaces
 *   - group 1: 3 flat radial cross-section cut cap planes
 */
export function build78ShellGeometry(rIn, rOut, seg = 72) {
  const builder = { positions: [], normals: [], uvs: [], indices: [] };
  const halfPi = Math.PI * 0.5;
  const twoPi = Math.PI * 2;
  const wSegUpper = Math.round(seg * 0.75);
  const hSegHalf = Math.round(seg * 0.5);

  // Group 0: Curved Surfaces
  // Upper 270 deg hemisphere: phi from PI to 2.5*PI (skips [PI/2, PI] = +X,+Y,+Z octant)
  appendSphericalPatch(builder, rOut, Math.PI, twoPi + halfPi, 0, halfPi, wSegUpper, hSegHalf, false);
  // Lower 360 deg hemisphere
  appendSphericalPatch(builder, rOut, 0, twoPi, halfPi, Math.PI, seg, hSegHalf, false);

  if (rIn > 0.001) {
    appendSphericalPatch(builder, rIn, Math.PI, twoPi + halfPi, 0, halfPi, wSegUpper, hSegHalf, true);
    appendSphericalPatch(builder, rIn, 0, twoPi, halfPi, Math.PI, seg, hSegHalf, true);
  }
  const curvedIndexCount = builder.indices.length;

  // Group 1: 3 Sealed Planar Cross-Section Caps
  appendCutCapPlane(builder, 'y0', rIn, rOut, 10, 24, false);
  appendCutCapPlane(builder, 'x0', rIn, rOut, 10, 24, false);
  appendCutCapPlane(builder, 'z0', rIn, rOut, 10, 24, false);
  const capIndexCount = builder.indices.length - curvedIndexCount;

  const geo = finalizeBuilder(builder);
  geo.addGroup(0, curvedIndexCount, 0);
  geo.addGroup(curvedIndexCount, capIndexCount, 1);
  return geo;
}

/**
 * Builds the matching 1/8 octant removable wedge (+X, +Y, +Z)
 * with outer curved surface (material 0) + inner & cut planes (material 1)
 */
export function build18WedgeGeometry(rIn, rOut, seg = 36) {
  const builder = { positions: [], normals: [], uvs: [], indices: [] };
  const halfPi = Math.PI * 0.5;
  const qSeg = Math.round(seg * 0.5);

  // Group 0: Outer octant surface
  appendSphericalPatch(builder, rOut, halfPi, Math.PI, 0, halfPi, qSeg, qSeg, false);
  const outerCount = builder.indices.length;

  // Group 1: Inner spherical surface + 3 inward-facing sealing caps
  if (rIn > 0.001) {
    appendSphericalPatch(builder, rIn, halfPi, Math.PI, 0, halfPi, qSeg, qSeg, true);
  }
  appendCutCapPlane(builder, 'y0', rIn, rOut, 8, qSeg, true);
  appendCutCapPlane(builder, 'x0', rIn, rOut, 8, qSeg, true);
  appendCutCapPlane(builder, 'z0', rIn, rOut, 8, qSeg, true);
  const capCount = builder.indices.length - outerCount;

  const geo = finalizeBuilder(builder);
  geo.addGroup(0, outerCount, 0);
  geo.addGroup(outerCount, capCount, 1);
  return geo;
}

// Builds 7/8 partial outer cloud shell so clouds never obscure open cutaway interior
export function build78CloudGeometry(radius, seg = 72) {
  const builder = { positions: [], normals: [], uvs: [], indices: [] };
  const halfPi = Math.PI * 0.5;
  const twoPi = Math.PI * 2;
  const wSegUpper = Math.round(seg * 0.75);
  const hSegHalf = Math.round(seg * 0.5);
  appendSphericalPatch(builder, radius, Math.PI, twoPi + halfPi, 0, halfPi, wSegUpper, hSegHalf, false);
  appendSphericalPatch(builder, radius, 0, twoPi, halfPi, Math.PI, seg, hSegHalf, false);
  return finalizeBuilder(builder);
}
