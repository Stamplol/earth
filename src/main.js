import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp01, smoothstep, lerp } from './core/math.js';
import { SOLAR_SYSTEM_BODIES, CELESTIAL_LABELS, LAYER_META_SHORT } from './data/educationalData.js';
import { EARTH_CONTENT, loadEarthMarkdownContent } from './data/earthContent.js';
import { generateAllProceduralTextures } from './graphics/earthTextures.js';
import { createSunPhotosphereMaterial, createSunCoronaMaterial } from './graphics/planetShaders.js';
import { createStarfield } from './graphics/starfield.js';
import { createEarthAssembly } from './scene/earthAssembly.js';
import { createSunHaloCanvas, createSolarSystemManager } from './scene/solarSystemBuilder.js';
import { drawPremProfileChart } from './ui/premChart.js';
import { createHudController } from './ui/hudController.js';
import { createImpactSimulator } from './impact/impactSimulator.js';

async function initApp() {
  const loadingScreen = document.getElementById('loading-screen');
  const loaderStatus = document.getElementById('loader-status');
  const loaderFill = document.getElementById('loader-bar-fill');

  const updateLoader = (pct, msg) => {
    const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
    loaderFill.style.width = `${safePct}%`;
    if (loadingScreen) loadingScreen.style.setProperty('--load-p', (safePct / 100).toFixed(3));
    loaderStatus.textContent = msg;
  };

  // Generate procedural textures and fetch internal Earth Markdown (.md) knowledge base in parallel
  const [textures] = await Promise.all([
    generateAllProceduralTextures(updateLoader),
    loadEarthMarkdownContent()
  ]);

  // Setup WebGLRenderer
  const container = document.getElementById('canvas-container');
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  // Scene & Camera
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02050c);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 520);
  const initAspect = Math.max(0.40, window.innerWidth / Math.max(1, window.innerHeight));
  const initCamZ = window.innerWidth < 768 ? Math.max(9.6, Math.min(14.2, 5.85 / initAspect)) : 6.2;
  camera.position.set(0, 1.35, initCamZ);

  // OrbitControls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.enablePan = false;
  controls.minDistance = 2.8;
  controls.maxDistance = 24.0;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.85;
  controls.minPolarAngle = 0.06;
  controls.maxPolarAngle = Math.PI - 0.06;

  // Deep Space Backdrop (Milky Way Skybox + 3D Starfield)
  const skyGeo = new THREE.SphereGeometry(210, 48, 32);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.milkyWayMap,
    side: THREE.BackSide,
    depthWrite: false
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  const starfield = createStarfield(4800);
  scene.add(starfield);

  // Shared Uniforms
  const uTime = { value: 0 };
  const uSunDir = { value: new THREE.Vector3(0.82, 0.25, 0.52).normalize() };
  const uCloudOpacity = { value: 1.0 };
  const uCloudOffset = { value: 0.0 };
  const uAtmoOpacity = { value: 1.0 };

  // Lighting Setup
  const sunLight = new THREE.DirectionalLight(0xfff6ea, 3.1);
  sunLight.position.copy(uSunDir.value).multiplyScalar(25);
  scene.add(sunLight);

  const spaceAmbient = new THREE.AmbientLight(0x1b2d4d, 0.44);
  scene.add(spaceAmbient);

  const hemiFill = new THREE.HemisphereLight(0x2d5494, 0x050a18, 0.28);
  scene.add(hemiFill);

  // Hero Stage Group
  const heroStageGroup = new THREE.Group();
  scene.add(heroStageGroup);

  // Visible Distant 3D Sun in Hero Sky
  const heroSunGroup = new THREE.Group();
  const distantSunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.15, 48, 36),
    createSunPhotosphereMaterial(uTime)
  );
  heroSunGroup.add(distantSunMesh);

  const distantSunCoronaMesh = new THREE.Mesh(
    new THREE.SphereGeometry(3.05, 44, 32),
    createSunCoronaMaterial(uTime)
  );
  heroSunGroup.add(distantSunCoronaMesh);

  const sunHaloCanvas = createSunHaloCanvas();
  const heroSunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(sunHaloCanvas),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  heroSunSprite.scale.set(16.5, 16.5, 1.0);
  heroSunGroup.add(heroSunSprite);

  const distantSunHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 24, 18),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
  );
  heroSunGroup.add(distantSunHitMesh);
  scene.add(heroSunGroup);

  // Solar System Orrery PointLight
  const orrerySunLight = new THREE.PointLight(0xfff5e4, 0.0, 0, 0);
  scene.add(orrerySunLight);

  // Earth + Moon 3D Assembly
  const earthAssembly = createEarthAssembly({
    heroStageGroup,
    textures,
    uTime,
    uSunDir,
    uCloudOffset,
    uCloudOpacity,
    uAtmoOpacity
  });

  // Solar System Manager
  const solarLabelsEl = document.getElementById('solar-labels');
  let hud = null;
  const solarManager = createSolarSystemManager({
    scene,
    heroStageGroup,
    textures,
    sunHaloCanvas,
    uTime,
    uSunDir,
    uAtmoOpacity,
    solarLabelsEl,
    onSelectBody: (id) => hud && hud.showCelestialNameOnly(id)
  });

  // HUD & Educational Drawer Controller
  hud = createHudController({
    camera,
    controls,
    uSunDir,
    sunLight,
    orrerySunLight,
    heroSunGroup,
    heroStageGroup,
    earthAssembly,
    solarManager
  });

  const { state, dom: hudDom, setViewMode, selectLayer, switchBody } = hud;
  const { hoverTooltip, tooltipSwatch, tooltipText } = hudDom;
  const {
    earthSpinGroup,
    earthMoonPivot,
    layerUniforms,
    fullGlobeGroup,
    fullEarthMesh,
    fullCloudMesh,
    cutawayGroup,
    layerGroups,
    cutCloudMesh,
    selectableMeshes,
    wedgeGroup,
    wedgeEarthMat,
    wedgeShaderMaterials,
    explodeAxis,
    explodeOffsets
  } = earthAssembly;
  const { nonEarthHeroCache, getSolarOrrery } = solarManager;

  // Raycaster & Hidden Asteroid Impact Simulator
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerDownInfo = null;

  const impactSim = createImpactSimulator({
    camera,
    controls,
    renderer,
    raycaster,
    uTime,
    textures,
    heroStageGroup,
    earthAssembly,
    hud
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (impactSim.isSettingsOpen) {
        e.preventDefault();
        impactSim.closeSettings();
        return;
      }
      if (impactSim.isActive) {
        e.preventDefault();
        impactSim.exit();
        return;
      }
      if (state.focusBody === 'solar_system') {
        document.body.classList.remove('drawer-open', 'sheet-expanded');
      } else if (state.viewMode !== 'full') {
        setViewMode('full');
      }
    }
  });

  // Cancel automatic camera flight as soon as user grabs controls
  controls.addEventListener('start', () => {
    state.isDragging = true;
    state.isCameraAnimating = false;
  });
  controls.addEventListener('end', () => {
    state.isDragging = false;
  });

  function updatePointerNdc(clientX, clientY) {
    pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownInfo = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      pointerId: e.pointerId
    };
    if (impactSim.isActive && impactSim.handlePointerDown) {
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      if (impactSim.handlePointerDown(raycaster.ray)) {
        controls.enabled = false;
      }
    }
  });

  window.addEventListener('pointerup', () => {
    if (!controls.enabled) controls.enabled = true;
    if (impactSim.isActive && impactSim.handlePointerUp) {
      impactSim.handlePointerUp();
    }
  });
  window.addEventListener('pointercancel', () => {
    if (!controls.enabled) controls.enabled = true;
    if (impactSim.isActive && impactSim.handlePointerUp) {
      impactSim.handlePointerUp();
    }
  });

  renderer.domElement.addEventListener('pointermove', (e) => {
    if (state.isDragging && !impactSim.isBeamActive) {
      hoverTooltip.classList.remove('visible');
      return;
    }
    updatePointerNdc(e.clientX, e.clientY);
    raycaster.setFromCamera(pointerNdc, camera);

    if (impactSim.isActive) {
      impactSim.handlePointerMove(raycaster.ray);
      return;
    }

    if (state.focusBody === 'solar_system') {
      const orr = getSolarOrrery();
      const hits = orr ? raycaster.intersectObjects(orr.clickables, false) : [];
      if (hits.length > 0) {
        const bid = hits[0].object.userData.solarBodyId;
        const lbl = CELESTIAL_LABELS[bid];
        if (lbl) {
          renderer.domElement.style.cursor = 'pointer';
          hoverTooltip.style.left = `${e.clientX}px`;
          hoverTooltip.style.top = `${e.clientY}px`;
          tooltipSwatch.style.background = lbl.color;
          tooltipText.textContent = `${lbl.th} (${lbl.en})`;
          hoverTooltip.classList.add('visible');
        }
      } else {
        renderer.domElement.style.cursor = 'grab';
        hoverTooltip.classList.remove('visible');
      }
      state.hoveredLayer = null;
      return;
    }

    const curAsm = state.focusBody === 'earth' ? null : nonEarthHeroCache.get(state.focusBody);
    const curFullMesh = curAsm ? curAsm.fullMesh : earthAssembly.getActiveEarthMesh();
    const curSelectables = curAsm ? curAsm.pSelectable : selectableMeshes;
    const curMetaMap = curAsm ? curAsm.metaShort : (EARTH_CONTENT.loaded ? EARTH_CONTENT.metaById : LAYER_META_SHORT);
    const curTitle = SOLAR_SYSTEM_BODIES[state.focusBody].titleTh;

    if (state.viewMode === 'full') {
      if (state.focusBody === 'earth') {
        const activeMoonMesh = earthAssembly.getActiveMoonMesh();
        const pickTargets = [curFullMesh, activeMoonMesh, distantSunHitMesh].filter(Boolean);
        const hits = raycaster.intersectObjects(pickTargets, false);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          renderer.domElement.style.cursor = 'pointer';
          hoverTooltip.style.left = `${e.clientX}px`;
          hoverTooltip.style.top = `${e.clientY}px`;
          if (hitObj === activeMoonMesh || hitObj === distantSunHitMesh) {
            const bid = hitObj === activeMoonMesh ? 'moon' : 'sun';
            const lbl = CELESTIAL_LABELS[bid];
            tooltipSwatch.style.background = lbl.color;
            tooltipText.textContent = `${lbl.th} (${lbl.en})`;
          } else {
            tooltipSwatch.style.background = SOLAR_SYSTEM_BODIES[state.focusBody].color;
            tooltipText.textContent = `คลิกเพื่อผ่าดูโครงสร้างภายในของ${curTitle}`;
          }
          hoverTooltip.classList.add('visible');
        } else {
          renderer.domElement.style.cursor = 'grab';
          hoverTooltip.classList.remove('visible');
        }
      } else {
        const hits = raycaster.intersectObject(curFullMesh, false);
        if (hits.length > 0) {
          renderer.domElement.style.cursor = 'pointer';
          hoverTooltip.style.left = `${e.clientX}px`;
          hoverTooltip.style.top = `${e.clientY}px`;
          tooltipSwatch.style.background = SOLAR_SYSTEM_BODIES[state.focusBody].color;
          tooltipText.textContent = `คลิกเพื่อผ่าดูโครงสร้างภายในของ${curTitle}`;
          hoverTooltip.classList.add('visible');
        } else {
          renderer.domElement.style.cursor = 'grab';
          hoverTooltip.classList.remove('visible');
        }
      }
      state.hoveredLayer = null;
    } else {
      const hits = raycaster.intersectObjects(curSelectables, false);
      if (hits.length > 0) {
        const layerId = hits[0].object.userData.layerId;
        state.hoveredLayer = layerId;
        const meta = curMetaMap[layerId];
        renderer.domElement.style.cursor = 'pointer';
        hoverTooltip.style.left = `${e.clientX}px`;
        hoverTooltip.style.top = `${e.clientY}px`;
        tooltipSwatch.style.background = meta.color;
        tooltipText.textContent = `${meta.nameTh} • ${meta.nameEn}`;
        hoverTooltip.classList.add('visible');
      } else {
        state.hoveredLayer = null;
        renderer.domElement.style.cursor = 'grab';
        hoverTooltip.classList.remove('visible');
      }
    }
  });

  renderer.domElement.addEventListener('pointerleave', () => {
    state.hoveredLayer = null;
    hoverTooltip.classList.remove('visible');
    if (impactSim.isActive) impactSim.handlePointerLeave();
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!pointerDownInfo || pointerDownInfo.pointerId !== e.pointerId) return;
    const moveDist = Math.hypot(e.clientX - pointerDownInfo.x, e.clientY - pointerDownInfo.y);
    const duration = performance.now() - pointerDownInfo.time;
    pointerDownInfo = null;

    if (moveDist >= 5 || duration > 380) return;

    updatePointerNdc(e.clientX, e.clientY);
    raycaster.setFromCamera(pointerNdc, camera);

    if (impactSim.isActive) {
      const wasBeam = impactSim.handlePointerUp ? impactSim.handlePointerUp() : false;
      controls.enabled = true;
      if (!wasBeam) {
        impactSim.handlePointerClick(raycaster.ray);
      }
      return;
    }

    if (state.focusBody === 'solar_system') {
      const orr = getSolarOrrery();
      const hits = orr ? raycaster.intersectObjects(orr.clickables, false) : [];
      if (hits.length > 0) {
        hud.showCelestialNameOnly(hits[0].object.userData.solarBodyId);
      } else {
        hud.clearCelestialName();
      }
      return;
    }

    const curAsm = state.focusBody === 'earth' ? null : nonEarthHeroCache.get(state.focusBody);
    const curFullMesh = curAsm ? curAsm.fullMesh : earthAssembly.getActiveEarthMesh();
    const curSelectables = curAsm ? curAsm.pSelectable : selectableMeshes;

    if (state.viewMode === 'full') {
      if (state.focusBody === 'earth') {
        const activeMoonMesh = earthAssembly.getActiveMoonMesh();
        const pickTargets = [curFullMesh, activeMoonMesh, distantSunHitMesh].filter(Boolean);
        const hits = raycaster.intersectObjects(pickTargets, false);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          if (hitObj === activeMoonMesh) {
            hud.showCelestialNameOnly('moon');
          } else if (hitObj === distantSunHitMesh) {
            hud.showCelestialNameOnly('sun');
          } else {
            hud.clearCelestialName();
            setViewMode('cutaway', 'overview');
          }
        } else {
          hud.clearCelestialName();
        }
      } else {
        const hits = raycaster.intersectObject(curFullMesh, false);
        if (hits.length > 0) {
          setViewMode('cutaway', 'overview');
        }
      }
    } else {
      const hits = raycaster.intersectObjects(curSelectables, false);
      if (hits.length > 0) {
        selectLayer(hits[0].object.userData.layerId);
      } else {
        setViewMode('full');
      }
    }
  });

  // Responsive Resize Handling
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    starfield.material.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
    if (state.focusBody === 'earth' && document.body.classList.contains('drawer-open')) {
      drawPremProfileChart(state.activeLayer);
    }
  });

  // Pre-compile cutaway & internal GLSL shaders cleanly on startup
  cutawayGroup.visible = true;
  renderer.compile(scene, camera);
  cutawayGroup.visible = false;

  // Render one warm frame & fade out loading screen cleanly
  renderer.render(scene, camera);
  updateLoader(100, 'พร้อมสำรวจโครงสร้างโลก 3 มิติและธรณีวิทยา');
  setTimeout(() => {
    loadingScreen.classList.add('hidden');
  }, 300);

  // =========================================================================
  // 60 FPS ANIMATION & TRANSITION LOOP
  // =========================================================================

  const clock = new THREE.Clock();
  const projTmp = new THREE.Vector3();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    uTime.value += dt;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const solarOrrery = getSolarOrrery();

    if (state.focusBody === 'solar_system' && solarOrrery) {
      if (state.autoRotate && !state.isDragging) {
        solarOrrery.sunMesh.rotation.y += dt * 0.04;
        for (const p of solarOrrery.planets) {
          p.angle = (p.angle + dt * p.speed * 0.14) % (Math.PI * 2);
          p.pTilt.position.set(p.a * Math.cos(p.angle) - p.cFocus, 0, p.b * Math.sin(p.angle));
          p.pMesh.rotation.y += dt * (p.cfg.rotSpeed || 0.08);
        }
      } else {
        for (const p of solarOrrery.planets) {
          p.pTilt.position.set(p.a * Math.cos(p.angle) - p.cFocus, 0, p.b * Math.sin(p.angle));
        }
      }

      camera.updateMatrixWorld();
      for (const lbl of solarOrrery.labelNodes) {
        lbl.mesh.getWorldPosition(projTmp);
        projTmp.project(camera);
        if (projTmp.z < 1.0 && projTmp.z > -1.0) {
          const sx = (projTmp.x * 0.5 + 0.5) * vw;
          const sy = (-projTmp.y * 0.5 + 0.5) * vh;
          lbl.el.style.left = `${sx.toFixed(1)}px`;
          lbl.el.style.top = `${sy.toFixed(1)}px`;
          const topGuard = 98;
          const botGuard = vw < 768 ? vh - 92 : vh - 58;
          lbl.el.style.display = (sx > -40 && sx < vw + 40 && sy > topGuard && sy < botGuard) ? 'block' : 'none';
        } else {
          lbl.el.style.display = 'none';
        }
      }
    } else if (state.focusBody === 'earth') {
      const rotMult = impactSim.rotSpeedMult ?? 1.0;
      const spinMul = (impactSim.isActive ? Math.min(4.0, impactSim.timeScale) : 1.0) * rotMult;
      if (state.autoRotate && !state.isDragging) {
        earthSpinGroup.rotation.y += dt * 0.085 * spinMul;
        earthMoonPivot.rotation.y += dt * 0.025 * spinMul;
      }
      distantSunMesh.rotation.y += dt * 0.025;
      distantSunCoronaMesh.rotation.y -= dt * 0.015;
      uCloudOffset.value = (uCloudOffset.value + dt * 0.0042 * (impactSim.isActive ? Math.max(0, Math.min(4, impactSim.timeScale)) * rotMult : rotMult)) % 1.0;

      const targetOpen = state.viewMode === 'full' ? 0.0 : 1.0;
      state.openProgress = lerp(state.openProgress, targetOpen, 1 - Math.exp(-5.5 * dt));

      const targetExplode = state.viewMode === 'exploded' ? 1.0 : 0.0;
      state.explodeProgress = lerp(state.explodeProgress, targetExplode, 1 - Math.exp(-5.2 * dt));

      const showCutaway = state.openProgress > 0.004;
      const useLowPolyEarth = !showCutaway && earthAssembly.isLowPoly;
      const useLowPolyMoon = earthAssembly.isLowPoly;
      const targetCloudOp = state.cloudsEnabled ? (state.viewMode === 'exploded' ? 0.35 : 0.92) : 0.0;
      uCloudOpacity.value = lerp(uCloudOpacity.value, targetCloudOp, 1 - Math.exp(-14 * dt));
      fullCloudMesh.visible = !useLowPolyEarth && uCloudOpacity.value > 0.01;
      cutCloudMesh.visible = uCloudOpacity.value > 0.01;

      const targetAtmoOp = state.viewMode === 'exploded' ? 0.15 : (state.viewMode === 'cutaway' ? 0.55 : 1.0);
      uAtmoOpacity.value = lerp(uAtmoOpacity.value, targetAtmoOp, 1 - Math.exp(-6 * dt));

      earthAssembly.syncLowPolyVisibility(useLowPolyEarth, useLowPolyMoon);
      fullGlobeGroup.visible = !showCutaway && !useLowPolyEarth;
      earthAssembly.atmoMesh.visible = !useLowPolyEarth;
      earthAssembly.earthMoonMesh.visible = !useLowPolyMoon;
      cutawayGroup.visible = showCutaway;
      if (useLowPolyEarth) {
        earthAssembly.updateLowPoly(dt, spinMul, state.cloudsEnabled);
      }

      if (showCutaway) {
        const easeWedge = 1.0 - Math.pow(1.0 - state.openProgress, 3.0);
        const slideDist = easeWedge * 1.9;
        wedgeGroup.position.set(slideDist * 0.72, slideDist * 0.52, slideDist * 0.72);
        const wedgeAlpha = clamp01(1.0 - smoothstep(0.08, 0.72, state.openProgress));
        wedgeGroup.visible = wedgeAlpha > 0.015;
        wedgeEarthMat.opacity = wedgeAlpha;
        for (const mat of wedgeShaderMaterials) {
          mat.uniforms.uWedgeAlpha.value = wedgeAlpha;
        }
        const expT = state.explodeProgress;
        for (const [id, grp] of Object.entries(layerGroups)) {
          grp.position.copy(explodeAxis).multiplyScalar(explodeOffsets[id] * expT);
        }
      }

      for (const id of Object.keys(layerUniforms)) {
        const u = layerUniforms[id];
        u.uHighlight.value = lerp(u.uHighlight.value, state.hoveredLayer === id ? 1.0 : 0.0, 1 - Math.exp(-12 * dt));
        u.uSelected.value = lerp(u.uSelected.value, (state.viewMode !== 'full' && state.activeLayer === id) ? 1.0 : 0.0, 1 - Math.exp(-8 * dt));
      }

      impactSim.update(dt);
    } else {
      const asm = nonEarthHeroCache.get(state.focusBody);
      if (asm) {
        if (state.autoRotate && !state.isDragging) {
          asm.spinGrp.rotation.y += dt * asm.cfg.rotSpeed;
        }
        if (asm.cloudFullMesh) {
          asm.cloudFullMesh.rotation.y += dt * (asm.cfg.cloudSpeed || -0.008) * 1.6;
          const targetV = state.cloudsEnabled ? (state.viewMode === 'exploded' ? 0.35 : 0.94) : 0.0;
          asm.cloudFullMesh.material.opacity = lerp(asm.cloudFullMesh.material.opacity, targetV, 1 - Math.exp(-12 * dt));
          asm.cloudFullMesh.visible = asm.cloudFullMesh.material.opacity > 0.02;
          if (asm.cloudCutMesh) {
            asm.cloudCutMesh.material.opacity = asm.cloudFullMesh.material.opacity;
            asm.cloudCutMesh.visible = asm.cloudFullMesh.visible;
          }
        }

        const targetAtmoOp = state.viewMode === 'exploded' ? 0.15 : (state.viewMode === 'cutaway' ? 0.55 : 1.0);
        uAtmoOpacity.value = lerp(uAtmoOpacity.value, targetAtmoOp, 1 - Math.exp(-6 * dt));

        const targetOpen = state.viewMode === 'full' ? 0.0 : 1.0;
        state.openProgress = lerp(state.openProgress, targetOpen, 1 - Math.exp(-5.5 * dt));

        const targetExplode = state.viewMode === 'exploded' ? 1.0 : 0.0;
        state.explodeProgress = lerp(state.explodeProgress, targetExplode, 1 - Math.exp(-5.2 * dt));

        const showCutaway = state.openProgress > 0.004;
        asm.fullGrp.visible = !showCutaway;
        asm.cutGrp.visible = showCutaway;
        if (asm.ringMesh) asm.ringMesh.visible = state.viewMode !== 'exploded';

        if (showCutaway) {
          const easeWedge = 1.0 - Math.pow(1.0 - state.openProgress, 3.0);
          const slideDist = easeWedge * 1.85;
          asm.pWedgeGroup.position.set(slideDist * 0.72, slideDist * 0.52, slideDist * 0.72);
          const wedgeAlpha = clamp01(1.0 - smoothstep(0.08, 0.72, state.openProgress));
          asm.pWedgeGroup.visible = wedgeAlpha > 0.015;
          for (const m of asm.pWedgeMats) {
            if (m.uniforms && m.uniforms.uWedgeAlpha) m.uniforms.uWedgeAlpha.value = wedgeAlpha;
            else m.opacity = wedgeAlpha;
          }
          const expT = state.explodeProgress;
          for (const [lid, grp] of Object.entries(asm.pLayerGroups)) {
            grp.position.copy(explodeAxis).multiplyScalar(asm.explodeDist[lid] * expT);
          }
        }

        for (const [id, u] of Object.entries(asm.pLayerUniforms)) {
          u.uHighlight.value = lerp(u.uHighlight.value, state.hoveredLayer === id ? 1.0 : 0.0, 1 - Math.exp(-12 * dt));
          u.uSelected.value = lerp(u.uSelected.value, (state.viewMode !== 'full' && state.activeLayer === id) ? 1.0 : 0.0, 1 - Math.exp(-8 * dt));
        }
      }
    }

    if (state.isCameraAnimating) {
      const k = 1 - Math.exp(-4.6 * dt);
      camera.position.lerp(state.targetCamPos, k);
      if (camera.position.distanceTo(state.targetCamPos) < 0.015) {
        camera.position.copy(state.targetCamPos);
        state.isCameraAnimating = false;
      }
    }

    const isDrawerVisible = document.body.classList.contains('drawer-open') && !impactSim.isActive;
    const targetFrac = isDrawerVisible ? 1.0 : 0.0;
    state.drawerOffsetFrac = lerp(state.drawerOffsetFrac, targetFrac, 1 - Math.exp(-5.5 * dt));

    if (state.drawerOffsetFrac > 0.002) {
      if (vw >= 768) {
        const offsetX = Math.round(384 * 0.52 * state.drawerOffsetFrac);
        camera.setViewOffset(vw, vh, offsetX, 0, vw, vh);
      } else {
        const sheetFrac = document.body.classList.contains('sheet-expanded') ? 0.36 : 0.25;
        const offsetY = Math.round(vh * sheetFrac * state.drawerOffsetFrac);
        camera.setViewOffset(vw, vh, 0, offsetY, vw, vh);
      }
    } else {
      camera.clearViewOffset();
    }

    starfield.material.uniforms.uTime.value = uTime.value;
    controls.update();

    const sh = impactSim.shakeOffset;
    const hasShake = (sh.x !== 0 || sh.y !== 0 || sh.z !== 0);
    if (hasShake) camera.position.add(sh);
    renderer.toneMappingExposure = 1.08 + (impactSim.isActive ? (impactSim.exposureBoost || 0) : 0);
    renderer.render(scene, camera);
    if (hasShake) camera.position.sub(sh);
  }

  animate();
}

initApp().catch((err) => {
  console.error('Initialization error:', err);
  const screen = document.getElementById('loading-screen');
  if (screen) screen.classList.add('is-error');
  const status = document.getElementById('loader-status');
  if (status) status.textContent = 'เกิดข้อผิดพลาดในการสร้างฉาก WebGL กรุณารีเฟรชหน้าเว็บ';
});
