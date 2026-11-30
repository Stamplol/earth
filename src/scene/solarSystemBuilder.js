import * as THREE from 'three';
import { build78ShellGeometry, build18WedgeGeometry, build78CloudGeometry } from '../core/geometry.js';
import { SOLAR_SYSTEM_BODIES, BODY_SWITCH_ORDER } from '../data/educationalData.js';
import {
  createSunPhotosphereMaterial,
  createPlanetaryInteriorMaterial,
  createPlanetaryAtmosphereMaterial,
  createPlanetaryRingMaterial
} from '../graphics/planetShaders.js';
import { getProceduralPlanetTextures, getProceduralRingTexture } from '../graphics/planetTextures.js';

export function createSunHaloCanvas() {
  const sunHaloCanvas = new OffscreenCanvas(128, 128);
  const shCtx = sunHaloCanvas.getContext('2d');
  const shGrad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 64);
  shGrad.addColorStop(0.0, 'rgba(255, 244, 210, 0.92)');
  shGrad.addColorStop(0.28, 'rgba(255, 196, 85, 0.42)');
  shGrad.addColorStop(0.62, 'rgba(255, 125, 30, 0.12)');
  shGrad.addColorStop(1.0, 'rgba(255, 90, 0, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  return sunHaloCanvas;
}

export function createSolarSystemManager({
  scene,
  heroStageGroup,
  textures,
  sunHaloCanvas,
  uTime,
  uSunDir,
  uAtmoOpacity,
  solarLabelsEl,
  onSelectBody
}) {
  const nonEarthHeroCache = new Map();
  let solarOrrery = null;

  function buildNonEarthHero(bodyId) {
    if (nonEarthHeroCache.has(bodyId)) return nonEarthHeroCache.get(bodyId);
    const cfg = SOLAR_SYSTEM_BODIES[bodyId];
    const tex = bodyId === 'sun' ? null : getProceduralPlanetTextures(bodyId, true);

    const tiltGrp = new THREE.Group();
    tiltGrp.rotation.z = THREE.MathUtils.degToRad(-cfg.tiltDeg);
    heroStageGroup.add(tiltGrp);

    const spinGrp = new THREE.Group();
    spinGrp.rotation.y = bodyId === 'uranus' ? 0.35 : -0.35;
    tiltGrp.add(spinGrp);

    const fullGrp = new THREE.Group();
    const cutGrp = new THREE.Group();
    cutGrp.visible = false;
    spinGrp.add(fullGrp, cutGrp);

    // Outer Sphere / Surface Material
    let surfaceMat;
    const highlightFullUniform = { uHighlight: { value: 0 }, uSelected: { value: 0 }, uHighlightColor: { value: new THREE.Color(cfg.color) } };
    if (bodyId === 'sun') {
      surfaceMat = createSunPhotosphereMaterial(uTime, highlightFullUniform);
    } else {
      surfaceMat = new THREE.MeshStandardMaterial({
        map: tex.albedoMap,
        bumpMap: tex.bumpMap,
        bumpScale: bodyId === 'mercury' || bodyId === 'mars' ? 0.035 : 0.014,
        roughness: bodyId === 'venus' || bodyId === 'jupiter' || bodyId === 'saturn' || bodyId === 'uranus' || bodyId === 'neptune' ? 0.68 : 0.88,
        metalness: 0.03
      });
    }

    const outerKey = cfg.layers[1];
    const fullMesh = new THREE.Mesh(new THREE.SphereGeometry(2.00, 84, 56), surfaceMat);
    fullMesh.userData.layerId = outerKey;
    fullGrp.add(fullMesh);

    // Venus super-rotating H2SO4 cloud deck (toggleable cleanly via ชั้นเมฆ!)
    let cloudFullMesh = null, cloudCutMesh = null;
    if (bodyId === 'venus' && tex.cloudMap) {
      const vCloudMatFull = new THREE.MeshStandardMaterial({
        map: tex.cloudMap,
        transparent: true,
        opacity: 0.94,
        roughness: 0.72,
        metalness: 0.02
      });
      cloudFullMesh = new THREE.Mesh(new THREE.SphereGeometry(2.024, 72, 48), vCloudMatFull);
      fullGrp.add(cloudFullMesh);
      const vCloudMatCut = vCloudMatFull.clone();
      cloudCutMesh = new THREE.Mesh(build78CloudGeometry(2.024, 64), vCloudMatCut);
    }

    // Outer Corona or Atmosphere Halo
    let atmoHalo = null;
    if (bodyId === 'sun') {
      atmoHalo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(sunHaloCanvas),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      atmoHalo.scale.set(7.6, 7.6, 1.0);
      tiltGrp.add(atmoHalo);
    } else if (cfg.atmoIntensity > 0.05) {
      const aMat = createPlanetaryAtmosphereMaterial(uSunDir, cfg.atmoColor, cfg.atmoIntensity, uAtmoOpacity);
      atmoHalo = new THREE.Mesh(new THREE.SphereGeometry(2.14, 56, 40), aMat);
      spinGrp.add(atmoHalo);
    }

    // Planetary Ring System (Saturn & Uranus)
    let ringMesh = null;
    if (cfg.hasRings) {
      const rTex = getProceduralRingTexture(bodyId);
      const rGeo = new THREE.RingGeometry(cfg.ringInner, cfg.ringOuter, 128, 1);
      const rMat = createPlanetaryRingMaterial(rTex, uSunDir, cfg.ringInner, cfg.ringOuter, 2.0);
      ringMesh = new THREE.Mesh(rGeo, rMat);
      ringMesh.rotation.x = Math.PI / 2;
      spinGrp.add(ringMesh);
    }

    // 3 Concentric Scientific Cutaway Layers + Wedge
    const pLayerGroups = {};
    const pLayerUniforms = {};
    const pSelectable = [];
    const pWedgeGroup = new THREE.Group();
    cutGrp.add(pWedgeGroup);
    const pWedgeMats = [];
    const layerKeys = cfg.layers.slice(1); // [outer, middle, inner]

    const makeH = (hex) => ({ uHighlight: { value: 0 }, uSelected: { value: 0 }, uHighlightColor: { value: new THREE.Color(hex) } });

    layerKeys.forEach((lk, idx) => {
      pLayerGroups[lk] = new THREE.Group();
      pLayerUniforms[lk] = makeH(cfg.layerSpecs[lk].color);
      cutGrp.add(pLayerGroups[lk]);

      const sp = cfg.layerSpecs[lk];
      let shellMat;
      if (bodyId === 'sun' && idx === 0) {
        shellMat = createSunPhotosphereMaterial(uTime, pLayerUniforms[lk]);
      } else {
        shellMat = createPlanetaryInteriorMaterial(sp, uTime, uSunDir, pLayerUniforms[lk]);
      }
      const outerSurMat = idx === 0 ? surfaceMat : shellMat;

      if (idx === layerKeys.length - 1) {
        const cMesh = new THREE.Mesh(new THREE.SphereGeometry(sp.rOut, 48, 36), shellMat);
        cMesh.userData.layerId = lk;
        pLayerGroups[lk].add(cMesh);
        pSelectable.push(cMesh);
      } else {
        const m = new THREE.Mesh(
          build78ShellGeometry(sp.rIn, sp.rOut, idx === 0 ? 72 : 56),
          [outerSurMat, shellMat]
        );
        m.userData.layerId = lk;
        pLayerGroups[lk].add(m);
        pSelectable.push(m);
        if (idx === 0 && cloudCutMesh) pLayerGroups[lk].add(cloudCutMesh);

        // Removable 1/8 Wedge
        const wMatOut = outerSurMat.clone();
        wMatOut.transparent = true;
        if (wMatOut.uniforms) { wMatOut.uniforms.uTime = uTime; if (wMatOut.uniforms.uSunDir) wMatOut.uniforms.uSunDir = uSunDir; }
        const wMatCut = shellMat.clone();
        wMatCut.transparent = true;
        if (wMatCut.uniforms) { wMatCut.uniforms.uTime = uTime; if (wMatCut.uniforms.uSunDir) wMatCut.uniforms.uSunDir = uSunDir; }
        const wMesh = new THREE.Mesh(build18WedgeGeometry(sp.rIn, sp.rOut, 28), [wMatOut, wMatCut]);
        pWedgeGroup.add(wMesh);
        pWedgeMats.push(wMatOut, wMatCut);
      }
    });

    const explodeDist = { [layerKeys[0]]: -2.85, [layerKeys[1]]: 0.15, [layerKeys[2]]: 2.75 };
    tiltGrp.visible = false;

    const assembly = {
      bodyId, cfg, tiltGrp, spinGrp, fullGrp, cutGrp, fullMesh,
      cloudFullMesh, cloudCutMesh, ringMesh, atmoHalo,
      pLayerGroups, pLayerUniforms, pSelectable,
      pWedgeGroup, pWedgeMats, explodeDist,
      metaShort: Object.fromEntries(layerKeys.map((k) => [k, { nameTh: cfg.layerSpecs[k].nameTh, nameEn: cfg.layerSpecs[k].nameEn, color: cfg.layerSpecs[k].color }]))
    };
    nonEarthHeroCache.set(bodyId, assembly);
    return assembly;
  }

  // Solar System Heliocentric Orrery (Lazily constructed on first overview click)
  function getOrBuildSolarOrrery() {
    if (solarOrrery) return solarOrrery;
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);

    const moonTex = getProceduralPlanetTextures('moon', false);

    // Central Animated Radiant Sun
    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.35, 48, 32),
      createSunPhotosphereMaterial(uTime)
    );
    sunMesh.userData.solarBodyId = 'sun';
    root.add(sunMesh);

    const corona = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(sunHaloCanvas),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    corona.scale.set(9.8, 9.8, 1.0);
    root.add(corona);

    const clickables = [sunMesh];
    const planets = [];
    const labelNodes = [];

    const makeLabel = (id, nameTh, color) => {
      const el = document.createElement('button');
      el.className = 'solar-tag';
      el.type = 'button';
      el.style.setProperty('--tag-col', color);
      el.textContent = nameTh;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectBody(id);
      });
      solarLabelsEl.appendChild(el);
      return el;
    };

    labelNodes.push({ id: 'sun', mesh: sunMesh, el: makeLabel('sun', '☀ ดวงอาทิตย์', '#fbbf24') });

    const startAngles = {
      mercury: 0.9, venus: 2.3, earth: 0.25, mars: 3.85,
      jupiter: 5.1, saturn: 1.45, uranus: 3.15, neptune: 4.45
    };

    for (const id of BODY_SWITCH_ORDER) {
      if (id === 'sun') continue;
      const cfg = SOLAR_SYSTEM_BODIES[id];
      const a = cfg.orreryDist;
      const e = cfg.orbitEcc;
      const b = a * Math.sqrt(1 - e * e);
      const cFocus = a * e;
      const incRad = THREE.MathUtils.degToRad(cfg.orbitIncDeg);

      const orbitPlane = new THREE.Group();
      orbitPlane.rotation.z = incRad;
      orbitPlane.rotation.y = (id.charCodeAt(0) % 5) * 0.42;
      root.add(orbitPlane);

      const pts = [];
      const segs = 128;
      for (let s = 0; s <= segs; s++) {
        const E = (s / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(a * Math.cos(E) - cFocus, 0, b * Math.sin(E)));
      }
      const orbitLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: cfg.color, transparent: true, opacity: 0.34 })
      );
      orbitPlane.add(orbitLine);

      const pTilt = new THREE.Group();
      pTilt.rotation.z = THREE.MathUtils.degToRad(-cfg.tiltDeg);
      orbitPlane.add(pTilt);

      const tex = id === 'earth'
        ? { albedoMap: textures.albedoMap }
        : getProceduralPlanetTextures(id, false);
      const pMat = new THREE.MeshStandardMaterial({
        map: tex.albedoMap,
        roughness: 0.72,
        metalness: 0.04
      });
      const pMesh = new THREE.Mesh(new THREE.SphereGeometry(cfg.orreryRadius, 36, 24), pMat);
      pMesh.userData.solarBodyId = id;
      pTilt.add(pMesh);
      clickables.push(pMesh);

      if (id === 'venus') {
        const vTex = getProceduralPlanetTextures('venus', false);
        if (vTex.cloudMap) {
          pMesh.material.map = vTex.cloudMap;
          pMesh.material.needsUpdate = true;
        }
      }

      if (cfg.hasRings) {
        const rIn = cfg.orreryRadius * (cfg.ringInner / 2.0);
        const rOut = cfg.orreryRadius * (cfg.ringOuter / 2.0);
        const rGeo = new THREE.RingGeometry(rIn, rOut, 72, 1);
        const rMat = new THREE.MeshBasicMaterial({
          map: getProceduralRingTexture(id),
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const rM = new THREE.Mesh(rGeo, rMat);
        rM.rotation.x = Math.PI / 2;
        pTilt.add(rM);
      }

      if (id === 'earth') {
        const mTiny = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 20, 14),
          new THREE.MeshStandardMaterial({ map: moonTex.albedoMap, roughness: 0.9 })
        );
        mTiny.position.set(0.82, 0.05, 0);
        pTilt.add(mTiny);
      }

      const angle0 = startAngles[id] || 0;
      const speed = 0.65 / Math.pow(cfg.orbitDays / 88.0, 0.52);

      planets.push({ id, cfg, a, b, cFocus, pTilt, pMesh, angle: angle0, speed });
      labelNodes.push({ id, mesh: pMesh, el: makeLabel(id, cfg.titleTh, cfg.color) });
    }

    solarOrrery = { root, sunMesh, clickables, planets, labelNodes };
    return solarOrrery;
  }

  return {
    nonEarthHeroCache,
    buildNonEarthHero,
    getOrBuildSolarOrrery,
    getSolarOrrery: () => solarOrrery
  };
}
