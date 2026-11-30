import * as THREE from 'three';

export const GLSL_NOISE_3D = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  float snoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);
    return mix(nxy0, nxy1, u.z) * 2.0 - 1.0;
  }

  float fbm3(vec3 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 3; i++) {
      sum += amp * snoise(p);
      p = p.yzx * 2.07 + vec3(13.1, 7.7, 5.3);
      amp *= 0.5;
    }
    return sum;
  }
`;

export function createEarthSurfaceMaterial(textures, sunDirUniform, highlightUniforms, cloudOffsetUniform, cloudOpacityUniform, impactUniforms = null, isCutaway = false) {
  const mat = new THREE.MeshStandardMaterial({
    map: textures.albedoMap,
    normalMap: textures.normalMap,
    normalScale: new THREE.Vector2(1.36, 1.36),
    roughnessMap: textures.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    transparent: false
  });

  const impU = impactUniforms || {
    uImpactCount: { value: 0 },
    uImpacts: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 1, 0, 0)) },
    uImpactMeta: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uGlobalMelt: { value: 0.0 },
    uImpactTime: { value: 0.0 }
  };

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = sunDirUniform;
    shader.uniforms.uDemTex = { value: textures.demTex };
    shader.uniforms.uAuxTex = { value: textures.auxTex || textures.roughnessMap };
    shader.uniforms.uDemTexel = { value: new THREE.Vector2(1.0 / (textures.texW || 4096), 1.0 / (textures.texH || 2048)) };
    shader.uniforms.uIsCutaway = { value: isCutaway ? 1.0 : 0.0 };
    shader.uniforms.uCityLights = { value: textures.cityLightsMap };
    shader.uniforms.uCloudMap = { value: textures.cloudMap };
    shader.uniforms.uCloudOffset = cloudOffsetUniform;
    shader.uniforms.uCloudOpacity = cloudOpacityUniform;
    shader.uniforms.uHighlight = highlightUniforms.uHighlight;
    shader.uniforms.uHighlightColor = highlightUniforms.uHighlightColor;
    shader.uniforms.uImpactCount = impU.uImpactCount;
    shader.uniforms.uImpacts = impU.uImpacts;
    shader.uniforms.uImpactMeta = impU.uImpactMeta;
    shader.uniforms.uGlobalMelt = impU.uGlobalMelt;
    shader.uniforms.uImpactTime = impU.uImpactTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform sampler2D uDemTex;
        uniform vec2 uDemTexel;
        uniform float uIsCutaway;
        varying vec3 vWorldPosEarth;
        varying vec3 vWorldNormEarth;
        varying vec3 vWorldTanEarth;
        varying vec3 vWorldBitanEarth;
        varying vec3 vLocalDirEarth;
        varying vec2 vEarthUv;
        varying float vElevM;

        float unpackDemVertM(vec2 uvCoord) {
          vec4 t = texture2D(uDemTex, vec2(fract(uvCoord.x), clamp(uvCoord.y, 0.0004, 0.9996)));
          return floor(t.r * 255.0 + 0.5) * 256.0 + floor(t.g * 255.0 + 0.5) - 11500.0;
        }

        float sampleDemVertBilinear(vec2 uvCoord) {
          vec2 texSize = 1.0 / uDemTexel;
          vec2 p = uvCoord * texSize - 0.5;
          vec2 f = fract(p);
          vec2 b = (floor(p) + 0.5) * uDemTexel;
          float h00 = unpackDemVertM(b);
          float h10 = unpackDemVertM(b + vec2(uDemTexel.x, 0.0));
          float h01 = unpackDemVertM(b + vec2(0.0, uDemTexel.y));
          float h11 = unpackDemVertM(b + uDemTexel);
          return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
        }
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float demVertM = sampleDemVertBilinear(uv);
        vElevM = demVertM;
        if (length(position) > 1.98) {
          float normLand = clamp(demVertM / 8850.0, 0.0, 1.0);
          float dispR = pow(normLand, 0.82) * 0.0175;
          if (uIsCutaway > 0.5) {
            float nearYCut = (position.x >= -0.06 && position.z >= -0.06) ? abs(position.y) : 9.9;
            float nearXCut = (position.y >= -0.06 && position.z >= -0.06) ? abs(position.x) : 9.9;
            float nearZCut = (position.x >= -0.06 && position.y >= -0.06) ? abs(position.z) : 9.9;
            dispR *= smoothstep(0.0, 0.08, min(nearYCut, min(nearXCut, nearZCut)));
          }
          transformed += normalize(position) * dispR;
        }
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 eWorldPos = modelMatrix * vec4(transformed, 1.0);
        vWorldPosEarth = eWorldPos.xyz;
        vWorldNormEarth = normalize(mat3(modelMatrix) * objectNormal);
        vLocalDirEarth = normalize(position);
        vec3 localTan = length(transformed.xz) > 0.001
          ? normalize(vec3(transformed.z, 0.0, -transformed.x))
          : vec3(1.0, 0.0, 0.0);
        vWorldTanEarth = normalize(mat3(modelMatrix) * localTan);
        vWorldBitanEarth = normalize(cross(vWorldNormEarth, vWorldTanEarth));
        vEarthUv = uv;
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        ${GLSL_NOISE_3D}
        uniform vec3 uSunDir;
        uniform sampler2D uDemTex;
        uniform sampler2D uAuxTex;
        uniform vec2 uDemTexel;
        uniform sampler2D uCityLights;
        uniform sampler2D uCloudMap;
        uniform float uCloudOffset;
        uniform float uCloudOpacity;
        uniform float uHighlight;
        uniform vec3 uHighlightColor;
        uniform int uImpactCount;
        uniform vec4 uImpacts[24];
        uniform vec4 uImpactMeta[24];
        uniform float uGlobalMelt;
        uniform float uImpactTime;
        varying vec3 vWorldPosEarth;
        varying vec3 vWorldNormEarth;
        varying vec3 vWorldTanEarth;
        varying vec3 vWorldBitanEarth;
        varying vec3 vLocalDirEarth;
        varying vec2 vEarthUv;
        varying float vElevM;

        float unpackDemFragM(vec2 uvCoord) {
          vec4 t = texture2D(uDemTex, vec2(fract(uvCoord.x), clamp(uvCoord.y, 0.0004, 0.9996)));
          return floor(t.r * 255.0 + 0.5) * 256.0 + floor(t.g * 255.0 + 0.5) - 11500.0;
        }
        `
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        vec3 auxSample = texture2D(uAuxTex, vEarthUv).rgb;
        float tpiSigned = (auxSample.r - 0.5) * 2.0;
        float surfRoughVal = auxSample.g;
        float cliffSlope = auxSample.b;

        vec3 sunW = normalize(uSunDir);
        vec3 nW = normalize(vWorldNormEarth);
        float nSun = dot(nW, sunW);
        vec3 tW = normalize(vWorldTanEarth);
        vec3 bW = normalize(vWorldBitanEarth);
        float cosLatE = max(0.24, sin(vEarthUv.y * 3.14159265));

        // 1) Full-60s Topographic Canyon Incision AO + Steep Escarpment Strata Detail
        if (surfRoughVal > 0.42) {
          float canyonAO = mix(1.0, 0.72, smoothstep(-0.06, -0.78, tpiSigned));
          float crestCatch = mix(1.0, 1.07, smoothstep(0.10, 0.65, tpiSigned));
          diffuseColor.rgb *= canyonAO * crestCatch;

          if (cliffSlope > 0.14) {
            float strataNoise = snoise(vLocalDirEarth * 240.0 + vec3(vElevM * 0.008));
            diffuseColor.rgb *= (1.0 + strataNoise * 0.11 * smoothstep(0.14, 0.55, cliffSlope));
          }
        }

        // 2) Real-Time 4-Tap Directional Terrain & Canyon Rim Self-Shadowing against ETOPO 2022 DEM
        if (nSun > -0.02 && surfRoughVal > 0.42) {
          vec2 sunStepDir = vec2(dot(sunW, tW) / cosLatE, dot(sunW, bW) * 2.0);
          float sDirLen = length(sunStepDir);
          if (sDirLen > 0.0001) {
            sunStepDir /= sDirLen;
            float sinElev = clamp(nSun, 0.02, 0.99);
            float cosElev = sqrt(max(0.02, 1.0 - sinElev * sinElev));
            float raySlope = sinElev / cosElev;
            float rayMetersPerTexel = (9780.0 * raySlope) / 2.8;
            float centerM = unpackDemFragM(vEarthUv);
            float maxOcc = 0.0;
            for (int st = 0; st < 4; st++) {
              float distT = st == 0 ? 1.1 : (st == 1 ? 2.4 : (st == 2 ? 4.4 : 7.5));
              vec2 sUv = vec2(
                fract(vEarthUv.x + sunStepDir.x * distT * uDemTexel.x),
                clamp(vEarthUv.y + sunStepDir.y * distT * uDemTexel.y, 0.001, 0.999)
              );
              float sElev = unpackDemFragM(sUv);
              float rayH = centerM + distT * rayMetersPerTexel;
              float occ = smoothstep(0.0, 320.0, sElev - rayH);
              maxOcc = max(maxOcc, occ * (1.0 - float(st) * 0.14));
            }
            diffuseColor.rgb *= (1.0 - maxOcc * 0.60);
          }
        }

        // 3) Projected Multi-Tap Cloud Parallax Shadow on Continents & Oceans below cloud shell
        float cloudShadowAtten = 0.0;
        if (nSun > -0.05 && uCloudOpacity > 0.01) {
          vec2 sunProj = vec2(dot(sunW, tW) / cosLatE, dot(sunW, bW) * 2.0);
          float parallax = 0.0046 / max(0.22, nSun + 0.16);
          vec2 shadowUv1 = vec2(
            fract(vEarthUv.x + uCloudOffset + sunProj.x * parallax),
            clamp(vEarthUv.y + sunProj.y * parallax, 0.002, 0.998)
          );
          vec2 shadowUv2 = vec2(
            fract(vEarthUv.x + uCloudOffset + sunProj.x * (parallax * 0.72)),
            clamp(vEarthUv.y + sunProj.y * (parallax * 0.72), 0.002, 0.998)
          );
          vec4 cs1 = texture2D(uCloudMap, shadowUv1);
          vec4 cs2 = texture2D(uCloudMap, shadowUv2);
          float cCov = clamp((cs1.a * 0.65 + cs2.a * 0.35 + cs1.r * 0.25) * uCloudOpacity, 0.0, 1.0);
          float dayStr = smoothstep(-0.04, 0.26, nSun);
          cloudShadowAtten = cCov * dayStr;
          diffuseColor.rgb *= (1.0 - 0.38 * cloudShadowAtten);
        }

        // 4) Procedural Rotating Asteroid Impact Scars, Ejecta Blankets & Crustal Melt
        float impCharMask = 0.0;
        vec3 impMagmaGlow = vec3(0.0);
        if (uImpactCount > 0 || uGlobalMelt > 0.001) {
          vec3 lDir = normalize(vLocalDirEarth);
          float nDetail = fbm3(lDir * 24.0);
          float nFine = snoise(lDir * 64.0);

          for (int i = 0; i < 24; i++) {
            if (i >= uImpactCount) break;
            vec4 imp = uImpacts[i];
            vec4 meta = uImpactMeta[i];
            float rad = imp.w;
            if (rad <= 0.0001) continue;

            float cosAng = clamp(dot(lDir, imp.xyz), -1.0, 1.0);
            float maxCos = cos(min(3.14, rad * 3.0));
            if (cosAng < maxCos) continue;

            float ang = acos(cosAng);
            float roughEdge = rad * (0.86 + 0.24 * nDetail + 0.08 * nFine);
            float normDist = ang / max(0.0005, roughEdge);

            float age = meta.x;
            float heatPower = meta.y;
            float isOcean = meta.z;
            float isAirburst = meta.w;

            float coolRate = mix(0.055, 0.004, clamp(rad * 4.5, 0.0, 1.0));
            float heat = heatPower * exp(-age * coolRate);

            if (isAirburst > 0.5) {
              float scorch = smoothstep(1.35, 0.15, normDist) * 0.52;
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.09, 0.08), scorch * (1.0 - isOcean * 0.7));
              float airGlow = smoothstep(1.15, 0.0, normDist) * heat * exp(-age * 0.28);
              impMagmaGlow += vec3(1.0, 0.62, 0.25) * airGlow * 2.2;
              impCharMask = max(impCharMask, scorch);
            } else {
              float insidePit = smoothstep(1.04, 0.68, normDist);
              float rimBand = exp(-pow((normDist - 0.96) / 0.16, 2.0));
              float ejectaRay = smoothstep(2.55, 0.95, normDist) * smoothstep(-0.15, 0.55, fbm3(lDir * 38.0 + imp.xyz * 9.0));

              vec3 basaltCol = vec3(0.055, 0.048, 0.045);
              vec3 rimCol = mix(vec3(0.26, 0.22, 0.18), vec3(0.75, 0.86, 0.92), isOcean * exp(-age * 0.08));
              vec3 ejectaCol = mix(vec3(0.22, 0.18, 0.15), vec3(0.45, 0.58, 0.66), isOcean * 0.65);

              diffuseColor.rgb = mix(diffuseColor.rgb, ejectaCol, ejectaRay * 0.42);
              diffuseColor.rgb = mix(diffuseColor.rgb, rimCol, rimBand * 0.62);
              diffuseColor.rgb = mix(diffuseColor.rgb, basaltCol, insidePit * 0.92);

              float crackPattern = smoothstep(0.18, 0.62, abs(fbm3(lDir * 44.0 + vec3(uImpactTime * 0.04))));
              float coreHeat = smoothstep(0.95, 0.08, normDist) * heat;
              float veinHeat = smoothstep(1.38, 0.35, normDist) * (1.0 - crackPattern) * heat * 0.85;
              float rimHeat = rimBand * heat * 0.48;
              float totalH = clamp(coreHeat + veinHeat + rimHeat, 0.0, 2.6);

              vec3 lavaCol = mix(vec3(0.95, 0.14, 0.02), vec3(1.0, 0.62, 0.12), clamp(totalH * 0.72, 0.0, 1.0));
              lavaCol = mix(lavaCol, vec3(1.0, 0.97, 0.84), smoothstep(0.95, 2.1, totalH));
              impMagmaGlow += lavaCol * totalH * 2.1;
              impCharMask = max(impCharMask, clamp(insidePit + rimBand * 0.6 + ejectaRay * 0.35, 0.0, 1.0));
            }
          }

          if (uGlobalMelt > 0.001) {
            float gm = clamp(uGlobalMelt, 0.0, 1.0);
            float plateNoise = fbm3(lDir * 10.5 + vec3(uImpactTime * 0.015));
            float fissure = 1.0 - smoothstep(0.0, 0.24 + gm * 0.25, abs(plateNoise));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.03), gm * 0.88);
            vec3 globalLava = mix(vec3(0.95, 0.16, 0.02), vec3(1.0, 0.75, 0.22), clamp(gm * 1.15, 0.0, 1.0));
            impMagmaGlow += globalLava * (fissure * (0.65 + gm * 2.0) + gm * gm * 1.15) * gm;
            impCharMask = max(impCharMask, gm);
          }
        }
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float waterMaskFrag = smoothstep(0.45, 0.36, surfRoughVal);
        float smoothSeaRough = clamp(0.37 + snoise(vLocalDirEarth * 85.0) * 0.025 + snoise(vLocalDirEarth * 210.0) * 0.015, 0.31, 0.43);
        roughnessFactor = mix(roughnessFactor, smoothSeaRough, waterMaskFrag);
        roughnessFactor = mix(roughnessFactor, 0.94, clamp(cloudShadowAtten * 1.15, 0.0, 0.95));
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec3 smoothWaterGeomN = normal;
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, smoothWaterGeomN, waterMaskFrag));
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        vec3 wNorm = normalize(vWorldNormEarth);
        float sunDot = dot(wNorm, normalize(uSunDir));
        float nightMask = smoothstep(0.08, -0.22, sunDot);
        vec3 cityCol = texture2D(uCityLights, vEarthUv).rgb;
        totalEmissiveRadiance += cityCol * nightMask * 2.15 * (1.0 - clamp(impCharMask, 0.0, 1.0));
        totalEmissiveRadiance += impMagmaGlow;

        vec3 viewDirW = normalize(cameraPosition - vWorldPosEarth);
        float fresnel = pow(1.0 - max(dot(wNorm, viewDirW), 0.0), 3.6);
        float dayGlow = smoothstep(-0.25, 0.45, sunDot);
        float twilightBand = exp(-pow((sunDot + 0.02) / 0.14, 2.0));
        vec3 atmoRim = mix(vec3(0.18, 0.56, 1.0), vec3(0.95, 0.42, 0.16), clamp(twilightBand * 0.45 + uGlobalMelt * 0.85, 0.0, 1.0));
        totalEmissiveRadiance += atmoRim * fresnel * (0.08 + 0.52 * dayGlow);

        totalEmissiveRadiance += uHighlightColor * uHighlight * 0.35;
        `
      );
  };

  return mat;
}

export function createAtmosphereMaterial(sunDirUniform, atmoOpacityUniform) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sunDirUniform,
      uOpacity: atmoOpacityUniform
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
      uniform float uOpacity;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        // BackSide sphere: -dot(N, V) is 0.0 at outer edge -> ~0.39 at Earth surface limb -> 1.0 at center
        float d = clamp(-dot(N, V), 0.0, 1.0);
        float outerFade = pow(smoothstep(0.0, 0.38, d), 2.1);
        float innerFade = pow(clamp(1.0 - d, 0.0, 1.0), 5.2);
        float halo = outerFade * innerFade * 3.1;
        float sunDot = dot(N, normalize(uSunDir));
        float sunFactor = smoothstep(-0.42, 0.45, sunDot);
        float twilight = exp(-pow((sunDot + 0.05) / 0.22, 2.0));
        vec3 dayBlue = vec3(0.24, 0.68, 1.0);
        vec3 sunsetWarm = vec3(0.95, 0.48, 0.22);
        vec3 col = mix(dayBlue, sunsetWarm, twilight * 0.28);
        float alpha = halo * (0.08 + 0.92 * sunFactor) * uOpacity;
        gl_FragColor = vec4(col * (0.75 + 0.5 * sunFactor), clamp(alpha, 0.0, 0.80));
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
}

export function createCloudMaterial(cloudMap, sunDirUniform, cloudOpacityUniform, cloudOffsetUniform) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCloudMap: { value: cloudMap },
      uSunDir: sunDirUniform,
      uOffset: cloudOffsetUniform,
      uOpacity: cloudOpacityUniform
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vLocalDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vWorldTan;
      varying vec3 vWorldBitan;
      void main() {
        vUv = uv;
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec3 localTan = length(position.xz) > 0.001
          ? normalize(vec3(position.z, 0.0, -position.x))
          : vec3(1.0, 0.0, 0.0);
        vWorldTan = normalize(mat3(modelMatrix) * localTan);
        vWorldBitan = normalize(cross(vWorldNormal, vWorldTan));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_3D}
      uniform sampler2D uCloudMap;
      uniform vec3 uSunDir;
      uniform float uOffset;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vLocalDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vWorldTan;
      varying vec3 vWorldBitan;
      void main() {
        vec2 scrolledUv = vec2(fract(vUv.x + uOffset), vUv.y);
        vec4 tex = texture2D(uCloudMap, scrolledUv);

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 T = normalize(vWorldTan);
        vec3 B = normalize(vWorldBitan);
        float cosLat = max(0.30, sin(vUv.y * 3.14159265));

        // High-altitude cirrus deck parallax + gentle differential shear
        vec2 viewShift = vec2(dot(V, T) / cosLat, dot(V, B) * 2.0) * 0.0020;
        vec2 highUv = vec2(fract(vUv.x + uOffset * 1.14 - viewShift.x), clamp(vUv.y - viewShift.y, 0.002, 0.998));
        float highCirrus = texture2D(uCloudMap, highUv).g;

        if (max(tex.a, highCirrus * 0.72) * uOpacity < 0.015) discard;

        // Co-rotating 3D spherical micro-turbulence keeps cloud borders tack-sharp at any zoom
        float ang = uOffset * 6.2831853;
        float ca = cos(ang), sa = sin(ang);
        vec3 flowDir = vec3(vLocalDir.x * ca + vLocalDir.z * sa, vLocalDir.y, vLocalDir.z * ca - vLocalDir.x * sa);
        float billowFine = snoise(flowDir * 30.0) * 0.68 + snoise(flowDir * 64.0) * 0.32;
        float wispFine = smoothstep(-0.35, 0.75, snoise(flowDir * 20.0 + vec3(billowFine * 0.35)));

        // Erode soft texel borders into fluffy popcorn puffs & fine icy cirrus strands
        float coreEnv = smoothstep(0.05, 0.86, tex.a + billowFine * 0.10 * smoothstep(0.05, 0.48, tex.a));
        float cellCrisp = tex.b * (0.82 + 0.26 * billowFine);
        float cirrusAlpha = smoothstep(0.24, 0.88, highCirrus * (0.76 + 0.32 * wispFine)) * 0.54;
        float sculptedAlpha = clamp(max(max(coreEnv, cellCrisp * 0.80), cirrusAlpha), 0.0, 0.96);
        if (sculptedAlpha * uOpacity < 0.012) discard;

        vec3 sunW = normalize(uSunDir);
        float sunDot = dot(N, sunW);
        float dayLit = smoothstep(-0.18, 0.34, sunDot);
        float twilight = exp(-pow((sunDot + 0.025) / 0.125, 2.0));

        // 2-Tap Beer-Lambert directional self-shadowing toward uSunDir
        vec2 sunDirUv = vec2(dot(sunW, T) / cosLat, dot(sunW, B) * 2.0);
        float hCenter = clamp(tex.r + billowFine * 0.07 * smoothstep(0.15, 0.8, tex.r), 0.0, 1.0);
        float hSun1 = texture2D(uCloudMap, vec2(fract(scrolledUv.x + sunDirUv.x * 0.0020), clamp(scrolledUv.y + sunDirUv.y * 0.0020, 0.002, 0.998))).r;
        float hSun2 = texture2D(uCloudMap, vec2(fract(scrolledUv.x + sunDirUv.x * 0.0052), clamp(scrolledUv.y + sunDirUv.y * 0.0052, 0.002, 0.998))).r;
        float sunOcclusion = clamp((hSun1 * 0.65 + hSun2 * 0.35) - hCenter * 0.74, 0.0, 1.0);
        float beerLight = exp(-sunOcclusion * 2.1);
        float crestSlope = clamp((hCenter - hSun1) * 3.4 + billowFine * 0.14, -0.42, 0.62);
        float shadeMix = clamp(beerLight * (0.76 + crestSlope * 0.48), 0.22, 1.0);

        float thickWeight = smoothstep(0.18, 0.76, hCenter);
        vec3 crestWhite  = vec3(1.03, 1.035, 1.05);
        vec3 shadowSlate = vec3(0.66, 0.74, 0.85);
        vec3 stormLit    = mix(shadowSlate, crestWhite, shadeMix);
        vec3 cirrusCol   = vec3(0.95, 0.97, 1.02);
        vec3 dayCloud    = mix(cirrusCol, stormLit, clamp(thickWeight * 0.88 + coreEnv * 0.25, 0.0, 1.0));

        // Subtle forward-scattering silver lining near solar horizon
        float forwardScatter = pow(clamp(-dot(V, sunW), 0.0, 1.0), 3.0) * (1.0 - thickWeight * 0.65) * dayLit;
        dayCloud += vec3(0.18, 0.20, 0.24) * forwardScatter;

        vec3 nightCloud = vec3(0.045, 0.08, 0.15);
        vec3 cloudCol = mix(nightCloud, dayCloud, dayLit);
        // Golden-peach & crimson twilight alpenglow caught on storm tops across terminator
        vec3 twilightCol = mix(vec3(1.00, 0.56, 0.30), vec3(0.95, 0.38, 0.24), clamp(twilight * 0.6, 0.0, 1.0));
        cloudCol = mix(cloudCol, twilightCol, twilight * (0.28 + 0.34 * thickWeight));

        // Soft Rayleigh atmospheric limb feathering so clouds blend naturally into sky glow
        float ndv = max(dot(N, V), 0.0);
        float limbBlend = 1.0 - smoothstep(0.02, 0.26, ndv);
        cloudCol = mix(cloudCol, mix(vec3(0.24, 0.62, 0.98), twilightCol, twilight * 0.5) * dayLit, limbBlend * 0.35);

        float alpha = sculptedAlpha * (0.055 + 0.945 * dayLit) * mix(1.0, 0.68, limbBlend) * uOpacity;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(cloudCol, alpha);
      }
    `,
    transparent: true,
    depthWrite: false
  });
}

// Procedural Geological Cross-Section Shader for Crust, Upper Mantle & Lower Mantle
export function createGeologicalSectionMaterial(layerType, textures, sunDirUniform, timeUniform, highlightUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uSunDir: sunDirUniform,
      uCrustDepthMap: { value: textures.crustDepthMap },
      uHighlight: highlightUniforms.uHighlight,
      uSelected: highlightUniforms.uSelected,
      uHighlightColor: highlightUniforms.uHighlightColor,
      uLayerType: { value: layerType }, // 0 = crust cut, 1 = upper mantle, 2 = lower mantle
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
      uniform sampler2D uCrustDepthMap;
      uniform float uHighlight;
      uniform float uSelected;
      uniform vec3 uHighlightColor;
      uniform int uLayerType;
      uniform float uWedgeAlpha;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        float r = length(vLocalPos);
        vec3 dir = normalize(vLocalPos);
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndl = max(dot(N, normalize(uSunDir)), 0.0);
        float fillLight = 0.45 + 0.55 * ndl + 0.16 * max(dot(N, V), 0.0);

        vec3 baseColor = vec3(0.5);
        vec3 emissive = vec3(0.0);

        if (uLayerType == 0) {
          // CRUST CROSS-SECTION (1.91 -> 2.00): Oceanic thin basalt vs Continental thick granite roots
          float u = fract(atan(dir.z, -dir.x) / 6.2831853 + 1.0);
          float v = 1.0 - acos(clamp(dir.y, -1.0, 1.0)) / 3.14159265;
          float contFactor = texture2D(uCrustDepthMap, vec2(u, v)).r;
          float rockNoise = fbm3(vLocalPos * 26.0) * 0.5 + 0.5;
          float fineGrain = snoise(vLocalPos * 75.0) * 0.5 + 0.5;

          float tNorm = clamp((r - 1.91) / 0.09, 0.0, 1.0);
          float mohoLevel = mix(0.56, 0.10, smoothstep(0.2, 0.75, contFactor));
          vec3 contGranite = mix(vec3(0.54, 0.46, 0.39), vec3(0.70, 0.62, 0.52), rockNoise);
          vec3 oceanBasalt = mix(vec3(0.18, 0.24, 0.31), vec3(0.32, 0.38, 0.46), fineGrain);
          vec3 lithoLid = mix(vec3(0.42, 0.15, 0.09), vec3(0.58, 0.22, 0.11), rockNoise);

          vec3 crustRock = mix(oceanBasalt, contGranite, smoothstep(0.25, 0.7, contFactor));
          float isAboveMoho = smoothstep(mohoLevel - 0.06, mohoLevel + 0.06, tNorm);
          baseColor = mix(lithoLid, crustRock, isAboveMoho);
          float mohoLine = exp(-pow((tNorm - mohoLevel) / 0.055, 2.0));
          baseColor = mix(baseColor, vec3(0.14, 0.11, 0.12), mohoLine * 0.45);
          emissive = vec3(0.22, 0.05, 0.02) * (1.0 - isAboveMoho) * 0.35;
        }
        else if (uLayerType == 1) {
          // UPPER MANTLE / ASTHENOSPHERE (1.62 -> 1.91): Crimson-orange silicate with glowing convection streaks
          float tNorm = clamp((r - 1.62) / 0.29, 0.0, 1.0);
          vec3 pWarp = vLocalPos * 3.8 + vec3(0.0, uTime * 0.035, 0.0);
          float warp = fbm3(pWarp);
          float plume = fbm3(vLocalPos * 6.5 + vec3(warp * 1.4));
          float streak = smoothstep(0.05, 0.48, plume);

          vec3 deepSilicate = vec3(0.44, 0.07, 0.03);
          vec3 midCrimson   = vec3(0.76, 0.19, 0.06);
          vec3 hotConvect   = vec3(0.98, 0.44, 0.11);

          baseColor = mix(midCrimson, deepSilicate, smoothstep(0.25, 0.95, tNorm));
          baseColor = mix(baseColor, hotConvect, streak * 0.72);
          float shimmer = 0.85 + 0.15 * sin(uTime * 1.6 + warp * 5.0);
          emissive = hotConvect * (0.28 + 0.48 * streak) * (1.15 - 0.55 * tNorm) * shimmer;
        }
        else {
          // LOWER MANTLE (1.08 -> 1.62): High-pressure molten-orange to dark-amber gradient
          float tNorm = clamp((r - 1.08) / 0.54, 0.0, 1.0);
          float marble = fbm3(vLocalPos * 4.5 + vec3(snoise(vLocalPos * 2.2) * 0.8)) * 0.5 + 0.5;
          vec3 innerDpp  = vec3(1.0, 0.48, 0.09);
          vec3 midAmber  = vec3(0.84, 0.28, 0.06);
          vec3 outerDark = vec3(0.56, 0.14, 0.04);

          baseColor = mix(innerDpp, midAmber, smoothstep(0.0, 0.55, tNorm));
          baseColor = mix(baseColor, outerDark, smoothstep(0.5, 1.0, tNorm));
          baseColor *= (0.85 + 0.30 * marble);
          emissive = innerDpp * (0.62 * (1.0 - smoothstep(0.0, 0.75, tNorm)) + 0.14 * marble);
        }

        vec3 col = baseColor * fillLight + emissive;
        float boost = max(uHighlight * 0.55, uSelected * 0.45);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4);
        col += uHighlightColor * boost * (0.26 + 0.55 * rim);

        gl_FragColor = vec4(col, uWedgeAlpha);
      }
    `
  });
}

// Animated Liquid Outer Core Geodynamo Shader
export function createOuterCoreMaterial(timeUniform, highlightUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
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
      uniform float uHighlight;
      uniform float uSelected;
      uniform vec3 uHighlightColor;
      uniform float uWedgeAlpha;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        float r = length(vLocalPos);
        float tNorm = clamp((r - 0.46) / 0.62, 0.0, 1.0);

        float angle = uTime * 0.14;
        mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
        vec3 p = vLocalPos * 4.2;
        p.xz = rot * p.xz;

        float w1 = fbm3(p + vec3(0.0, uTime * 0.16, 0.0));
        float w2 = fbm3(p * 1.9 + vec3(w1 * 1.8) - vec3(uTime * 0.12));
        float flow = clamp(w2 * 0.5 + 0.5 + (1.0 - tNorm) * 0.22, 0.0, 1.0);

        vec3 darkGold  = vec3(0.76, 0.28, 0.02);
        vec3 brightOrb = vec3(1.00, 0.62, 0.10);
        vec3 whiteGold = vec3(1.00, 0.90, 0.44);

        vec3 col = mix(darkGold, brightOrb, smoothstep(0.18, 0.62, flow));
        col = mix(col, whiteGold, smoothstep(0.62, 0.95, flow));
        col *= (1.18 - 0.28 * tNorm);

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2);
        float boost = max(uHighlight * 0.6, uSelected * 0.5);
        col += uHighlightColor * boost * (0.25 + 0.5 * rim);

        gl_FragColor = vec4(col, uWedgeAlpha);
      }
    `
  });
}

// Radiant White-Hot Solid Inner Core Shader
export function createInnerCoreMaterial(timeUniform, highlightUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uHighlight: highlightUniforms.uHighlight,
      uSelected: highlightUniforms.uSelected,
      uHighlightColor: highlightUniforms.uHighlightColor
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
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);
        float pulse = 0.94 + 0.06 * sin(uTime * 2.1);

        // Subtle crystalline iron lattice facets
        float crystal = abs(snoise(vLocalPos * 10.0 + vec3(uTime * 0.04)));
        vec3 coreWhite = vec3(1.0, 0.96, 0.82) * 1.18;
        vec3 coreGold  = vec3(1.0, 0.72, 0.25) * 0.95;

        vec3 col = mix(coreWhite, coreGold, fresnel * 0.85 + crystal * 0.14) * pulse;
        float boost = max(uHighlight * 0.5, uSelected * 0.45);
        col += vec3(1.0, 0.92, 0.65) * boost * (0.28 + 0.45 * fresnel);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}
