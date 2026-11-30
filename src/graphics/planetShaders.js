import * as THREE from 'three';
import { GLSL_NOISE_3D } from './earthShaders.js';

// Fast 3D Cellular Convection Granulation & Animated Photosphere + 3D Corona Shaders
export function createSunPhotosphereMaterial(timeUniform, highlightUniforms = null) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uHighlight: highlightUniforms ? highlightUniforms.uHighlight : { value: 0 },
      uSelected: highlightUniforms ? highlightUniforms.uSelected : { value: 0 },
      uHighlightColor: highlightUniforms ? highlightUniforms.uHighlightColor : { value: new THREE.Color('#fde047') },
      uWedgeAlpha: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_3D}
      uniform float uTime;
      uniform float uHighlight;
      uniform float uSelected;
      uniform vec3 uHighlightColor;
      uniform float uWedgeAlpha;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      float cellularGranule(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        float minD = 1.0;
        for (int z = -1; z <= 1; z++) {
          for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
              vec3 n = vec3(float(x), float(y), float(z));
              vec3 rnd = vec3(
                hash31(i + n + vec3(1.3, 5.7, 2.1)),
                hash31(i + n + vec3(9.2, 1.7, 6.4)),
                hash31(i + n + vec3(4.8, 8.3, 3.9))
              );
              vec3 diff = n + (0.18 + 0.64 * rnd) - f;
              minD = min(minD, dot(diff, diff));
            }
          }
        }
        return clamp(1.0 - sqrt(minD) * 1.12, 0.0, 1.0);
      }

      void main() {
        vec3 dir = normalize(vLocalPos);
        vec3 flow1 = dir * 26.0 + vec3(uTime * 0.065, -uTime * 0.028, uTime * 0.042);
        vec3 flow2 = dir * 48.0 - vec3(uTime * 0.09, uTime * 0.045, -uTime * 0.07);

        // Multi-scale bubbling convection cells + fine plasma mottling
        float cells = cellularGranule(flow1 + fbm3(dir * 12.0) * 0.42);
        float fineCells = snoise(flow2) * 0.5 + 0.5;
        float superGran = fbm3(dir * 5.2 + vec3(uTime * 0.02)) * 0.5 + 0.5;

        // Magnetic Active Latitude Belts (Sunspot Umbra/Penumbra + Bright Faculae)
        float actBelt = smoothstep(0.68, 0.14, abs(dir.y)) * smoothstep(0.03, 0.16, abs(dir.y));
        float spotField = fbm3(dir * 3.8 + vec3(1.8, 0.3, -2.1));
        float spotCore = smoothstep(-0.36, -0.58, spotField) * actBelt;
        float penumbra = smoothstep(-0.24, -0.42, spotField) * actBelt * (0.55 + 0.45 * fineCells);
        float faculae = smoothstep(0.26, 0.54, spotField) * actBelt * (0.55 + 0.45 * superGran);

        float photosphere = clamp(
          0.38 + pow(cells, 0.85) * 0.42 + fineCells * 0.14 + superGran * 0.16 + faculae * 0.40 - penumbra * 0.42 - spotCore * 0.65,
          0.0, 1.45
        );

        vec3 umbraCol    = vec3(0.14, 0.02, 0.002);
        vec3 penumbraCol = vec3(0.74, 0.22, 0.02);
        vec3 orangeGran  = vec3(1.06, 0.48, 0.05);
        vec3 brightGold  = vec3(1.28, 0.92, 0.34);
        vec3 hotCore     = vec3(1.58, 1.42, 1.05);

        vec3 col = mix(umbraCol, penumbraCol, smoothstep(0.02, 0.25, photosphere));
        col = mix(col, orangeGran, smoothstep(0.22, 0.50, photosphere));
        col = mix(col, brightGold, smoothstep(0.46, 0.78, photosphere));
        col = mix(col, hotCore, smoothstep(0.76, 1.24, photosphere));

        // Physically calibrated solar limb darkening & fiery H-alpha chromosphere rim
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float limb = pow(ndv, 0.48);
        col *= (0.45 + 0.76 * limb);

        float rim = pow(1.0 - ndv, 3.0);
        float flareRipple = 0.75 + 0.35 * snoise(dir * 14.0 + vec3(uTime * 0.18));
        col += vec3(1.42, 0.44, 0.07) * rim * flareRipple * 0.95;

        float boost = max(uHighlight * 0.5, uSelected * 0.4);
        col += uHighlightColor * boost * (0.18 + 0.4 * rim);

        gl_FragColor = vec4(col, uWedgeAlpha);
      }
    `
  });
}

// Animated 3D Volumetric Solar Corona, Polar Plumes & Prominence Streamers
export function createSunCoronaMaterial(timeUniform) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_3D}
      uniform float uTime;
      varying vec3 vLocalDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        // BackSide sphere: -dot(N, V) rises from 0 at outer edge toward ~0.71 at photosphere limb
        float d = clamp(-dot(N, V), 0.0, 1.0);
        vec3 dir = normalize(vLocalDir);

        // Chromosphere + Inner K-Corona hugging the solar limb (d ~ 0.65..0.76)
        float innerGlow = exp(-pow((d - 0.68) / 0.14, 2.0)) * smoothstep(0.24, 0.68, d);
        // Smooth radial falloff fading completely to 0 well before outer sphere shell edge
        float outerEnv = pow(smoothstep(0.08, 0.72, d), 3.1) * (1.0 - smoothstep(0.72, 0.96, d) * 0.25);

        // Sweeping magnetic corona streamers stronger in active equatorial belt + polar plumes
        float eqBelt = 0.62 + 0.58 * pow(1.0 - abs(dir.y), 1.4);
        float s1 = fbm3(vec3(dir.x * 4.8, dir.y * 7.6, dir.z * 4.8) + vec3(uTime * 0.07, -uTime * 0.04, uTime * 0.05)) * 0.5 + 0.5;
        float s2 = snoise(dir * 12.0 - vec3(uTime * 0.12)) * 0.5 + 0.5;
        float streamerMask = smoothstep(0.14, 0.66, d);
        float streamers = smoothstep(0.28, 0.86, s1 * 0.72 + s2 * 0.34) * eqBelt * streamerMask;

        // Animated solar prominence plasma loops lifting off the limb
        float promMask = exp(-pow((d - 0.67) / 0.055, 2.0)) * smoothstep(0.45, 0.65, d);
        float promNoise = smoothstep(0.58, 0.88, snoise(dir * 10.5 + vec3(0.0, uTime * 0.14, uTime * 0.09)) * 0.5 + 0.5);
        float prominences = promMask * promNoise * (0.55 + 0.45 * (1.0 - abs(dir.y)));

        vec3 innerCol = vec3(1.18, 0.72, 0.24);
        vec3 outerCol = vec3(1.00, 0.46, 0.09);
        vec3 promCol  = vec3(1.45, 0.34, 0.06);

        vec3 col = outerCol * outerEnv * (0.28 + 0.95 * streamers)
                 + innerCol * innerGlow * 0.88
                 + promCol * prominences * 1.15;
        float alpha = clamp(outerEnv * (0.22 + 0.62 * streamers) + innerGlow * 0.54 + prominences * 0.68, 0.0, 0.92);
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false
  });
}

// Generic Concentric Planetary & Solar Interior Cutaway Shader (Multi-Planet)
export function createPlanetaryInteriorMaterial(layerCfg, timeUniform, sunDirUniform, highlightUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uSunDir: sunDirUniform,
      uInnerColor: { value: new THREE.Color(layerCfg.innerColor || '#ff6622') },
      uOuterColor: { value: new THREE.Color(layerCfg.outerColor || '#992211') },
      uEmissive: { value: layerCfg.emissive ?? 0.35 },
      uInnerR: { value: layerCfg.rIn },
      uOuterR: { value: layerCfg.rOut },
      uFlowSpeed: { value: layerCfg.flowSpeed ?? 0.05 },
      uHighlight: highlightUniforms.uHighlight,
      uSelected: highlightUniforms.uSelected,
      uHighlightColor: highlightUniforms.uHighlightColor,
      uWedgeAlpha: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_3D}
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uInnerColor;
      uniform vec3 uOuterColor;
      uniform float uEmissive;
      uniform float uInnerR;
      uniform float uOuterR;
      uniform float uFlowSpeed;
      uniform float uHighlight;
      uniform float uSelected;
      uniform vec3 uHighlightColor;
      uniform float uWedgeAlpha;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        float r = length(vLocalPos);
        float tNorm = clamp((r - uInnerR) / max(0.02, uOuterR - uInnerR), 0.0, 1.0);
        float n = fbm3(vLocalPos * 5.2 + vec3(uTime * uFlowSpeed, -uTime * uFlowSpeed * 0.6, 0.0)) * 0.5 + 0.5;
        float swirl = fbm3(vLocalPos * 9.5 + vec3(n * 1.4)) * 0.5 + 0.5;

        vec3 base = mix(uInnerColor, uOuterColor, smoothstep(0.05, 0.95, tNorm));
        base *= (0.82 + 0.36 * swirl);

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndl = max(dot(N, normalize(uSunDir)), 0.0);
        float light = mix(0.45 + 0.55 * ndl + 0.14 * max(dot(N, V), 0.0), 1.0, clamp(uEmissive * 0.65, 0.0, 0.9));

        vec3 col = base * light + mix(uInnerColor, uOuterColor, tNorm * 0.6) * uEmissive * (0.45 + 0.55 * n);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.3);
        float boost = max(uHighlight * 0.55, uSelected * 0.45);
        col += uHighlightColor * boost * (0.24 + 0.52 * rim);

        gl_FragColor = vec4(col, uWedgeAlpha);
      }
    `
  });
}

export function createPlanetaryAtmosphereMaterial(sunDirUniform, colorHex, intensity = 0.85, atmoOpacityUniform = null) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sunDirUniform,
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uOpacity: atmoOpacityUniform || { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uOpacity;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float rim = pow(clamp(0.70 - dot(-N, V), 0.0, 1.0), 3.0);
        float daySide = smoothstep(-0.35, 0.55, dot(N, normalize(uSunDir)));
        float alpha = rim * uIntensity * (0.12 + 0.88 * daySide) * uOpacity;
        gl_FragColor = vec4(uColor * 1.15, clamp(alpha, 0.0, 0.9));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false
  });
}

export function createPlanetaryRingMaterial(ringTex, sunDirUniform, innerR, outerR, radiusLimit = 2.0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRingMap: { value: ringTex },
      uSunDir: sunDirUniform,
      uInnerR: { value: innerR },
      uOuterR: { value: outerR },
      uPlanetR: { value: radiusLimit }
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uRingMap;
      uniform vec3 uSunDir;
      uniform float uInnerR;
      uniform float uOuterR;
      uniform float uPlanetR;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        float rad = length(vLocalPos.xy);
        float t = clamp((rad - uInnerR) / max(0.01, uOuterR - uInnerR), 0.0, 1.0);
        vec4 tex = texture2D(uRingMap, vec2(t, 0.5));
        if (tex.a < 0.015) discard;

        // Shadow cast by planet onto ring
        vec3 sunW = normalize(uSunDir);
        vec3 ringCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 rel = vWorldPos - ringCenter;
        float proj = dot(rel, sunW);
        float perpDist = length(rel - sunW * proj);
        float inShadow = (proj < 0.0) ? (1.0 - smoothstep(uPlanetR * 0.92, uPlanetR * 1.05, perpDist)) : 0.0;

        vec3 lit = tex.rgb * (1.0 - inShadow * 0.86);
        gl_FragColor = vec4(lit, tex.a);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false
  });
}
