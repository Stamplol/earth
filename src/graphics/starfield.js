import * as THREE from 'three';

export function createStarfield(starCount = 4600) {
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  const sizes = new Float32Array(starCount);
  const phases = new Float32Array(starCount);

  // Realistic stellar spectral tints
  const palette = [
    [0.72, 0.84, 1.00], // O/B blue-white
    [0.95, 0.97, 1.00], // A/F pure white
    [1.00, 0.95, 0.82], // G soft yellow
    [1.00, 0.82, 0.64]  // K/M pale orange
  ];

  let seed = 918273;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Orthonormal basis for galactic band plane (normal = normalize(0.42, 0.68, 0.60))
  const gn = new THREE.Vector3(0.42, 0.68, 0.60).normalize();
  const gu = new THREE.Vector3(1, 0, 0).cross(gn).normalize();
  const gv = gn.clone().cross(gu).normalize();

  for (let i = 0; i < starCount; i++) {
    const radius = 122 + rand() * 44;
    let dir;

    if (i < starCount * 0.42) {
      // Galactic Milky Way dust band bias
      const ang = rand() * Math.PI * 2;
      const spread = (rand() + rand() + rand() - 1.5) * 0.24;
      dir = gu.clone().multiplyScalar(Math.cos(ang))
        .addScaledVector(gv, Math.sin(ang))
        .addScaledVector(gn, spread)
        .normalize();
    } else {
      // Isotropic celestial sphere
      const u = rand() * 2 - 1;
      const phi = rand() * Math.PI * 2;
      const sq = Math.sqrt(1 - u * u);
      dir = new THREE.Vector3(sq * Math.cos(phi), u, sq * Math.sin(phi));
    }

    positions[i * 3]     = dir.x * radius;
    positions[i * 3 + 1] = dir.y * radius;
    positions[i * 3 + 2] = dir.z * radius;

    const rCol = rand();
    const tint = rCol < 0.22 ? palette[0] : (rCol < 0.65 ? palette[1] : (rCol < 0.88 ? palette[2] : palette[3]));
    const brightness = 0.35 + Math.pow(rand(), 2.4) * 0.65;
    colors[i * 3]     = tint[0] * brightness;
    colors[i * 3 + 1] = tint[1] * brightness;
    colors[i * 3 + 2] = tint[2] * brightness;

    sizes[i] = 1.2 + Math.pow(rand(), 4.0) * 4.4;
    phases[i] = rand() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vAlpha = 0.78 + 0.22 * sin(uTime * 1.4 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (110.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float glow = exp(-d * d * 3.4);
        gl_FragColor = vec4(vColor, glow * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  return new THREE.Points(geo, mat);
}
