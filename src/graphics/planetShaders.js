import * as THREE from 'three';
import { GLSL_NOISE_3D } from './earthShaders.js';

// Solar System Radiant Photosphere & Corona Shader (100% Procedural)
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

      void main() {
        vec3 dir = normalize(vLocalPos);
        vec3 p = dir * 5.2 + vec3(uTime * 0.045, -uTime * 0.02, uTime * 0.03);
        float gran1 = fbm3(p * 3.4);
        float gran2 = snoise(p * 11.0 - vec3(uTime * 0.14));
        float sunspots = smoothstep(-0.38, -0.62, fbm3(dir * 2.8 + vec3(2.4, 0.0, 1.1))) * smoothstep(0.65, 0.05, abs(dir.y));

        float cells = clamp(0.54 + gran1 * 0.45 + gran2 * 0.18 - sunspots * 0.72, 0.0, 1.0);
        vec3 coolSpot = vec3(0.42, 0.10, 0.01);
        vec3 orangePlasma = vec3(0.98, 0.42, 0.04);
        vec3 brightGold = vec3(1.00, 0.78, 0.24);
        vec3 hotWhite = vec3(1.00, 0.96, 0.80);

        vec3 col = mix(coolSpot, orangePlasma, smoothstep(0.05, 0.38, cells));
        col = mix(col, brightGold, smoothstep(0.36, 0.72, cells));
        col = mix(col, hotWhite, smoothstep(0.72, 0.98, cells));

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float limb = pow(ndv, 0.42);
        col *= (0.48 + 0.65 * limb);

        // Radiant chromosphere rim
        float rim = pow(1.0 - ndv, 3.0);
        col += vec3(1.0, 0.46, 0.08) * rim * 0.85;

        float boost = max(uHighlight * 0.5, uSelected * 0.4);
        col += uHighlightColor * boost * (0.18 + 0.4 * rim);

        gl_FragColor = vec4(col, uWedgeAlpha);
      }
    `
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
