import * as THREE from 'three';
import { yieldFrame } from '../core/math.js';
import {
  LAYER_ORDER,
  SOLAR_SYSTEM_BODIES,
  CELESTIAL_LABELS,
  LAYER_META_SHORT
} from '../data/educationalData.js';
import { EARTH_CONTENT } from '../data/earthContent.js';
import { drawPremProfileChart } from './premChart.js';

export function createHudController({
  camera,
  controls,
  uSunDir,
  sunLight,
  orrerySunLight,
  heroSunGroup,
  heroStageGroup,
  earthAssembly,
  solarManager
}) {
  const { earthTiltGroup, earthMoonPivot, earthSpinGroup } = earthAssembly;
  const { nonEarthHeroCache, buildNonEarthHero, getOrBuildSolarOrrery, getSolarOrrery } = solarManager;

  const state = {
    focusBody: 'earth',     // 'solar_system' | 'sun' | 'mercury' .. 'neptune'
    viewMode: 'full',       // 'full' | 'cutaway' | 'exploded'
    activeLayer: 'overview',
    hoveredLayer: null,
    cloudsEnabled: true,
    autoRotate: true,
    userAutoRotateOverride: null,
    hasInteractedOnce: false,
    sunAngleDeg: 35,
    openProgress: 0,
    explodeProgress: 0,
    drawerOffsetFrac: 0,
    isCameraAnimating: false,
    targetCamPos: new THREE.Vector3(),
    isDragging: false
  };

  // DOM Elements
  const bakeToastEl = document.getElementById('planet-bake-toast');
  const premBoxEl = document.getElementById('prem-profile-box');
  const sourcesCardEl = document.getElementById('sources-card');
  if (sourcesCardEl && EARTH_CONTENT.sourcesHtml) {
    sourcesCardEl.innerHTML = EARTH_CONTENT.sourcesHtml;
  }

  const hintBanner = document.getElementById('hint-banner');
  const hoverTooltip = document.getElementById('hover-tooltip');
  const tooltipSwatch = document.getElementById('tooltip-swatch');
  const tooltipText = document.getElementById('tooltip-text');
  const celestialNamePill = document.getElementById('celestial-name-pill');
  const celestialPillDot = document.getElementById('celestial-pill-dot');
  const celestialPillText = document.getElementById('celestial-pill-text');
  const btnClouds = document.getElementById('btn-clouds');
  const btnAutoRotate = document.getElementById('btn-autorotate');
  const autoRotateLabel = document.getElementById('autorotate-label');
  const sunSlider = document.getElementById('sun-angle-slider');
  const sunDegLabel = document.getElementById('sun-deg-label');
  const btnCloseDrawer = document.getElementById('btn-close-drawer');
  const sheetHandle = document.getElementById('sheet-handle');
  const modePills = document.querySelectorAll('.mode-pill[data-mode]');
  const bodyPills = document.querySelectorAll('.body-pill[data-body]');
  const btnPrevLayer = document.getElementById('btn-prev-layer');
  const btnNextLayer = document.getElementById('btn-next-layer');
  const btnOrreryAngle = document.getElementById('btn-orrery-angle');
  const btnOrreryTop = document.getElementById('btn-orrery-top');

  function updateSunDirection(deg) {
    state.sunAngleDeg = deg;
    sunDegLabel.textContent = `${Math.round(deg)}°`;
    const rad = THREE.MathUtils.degToRad(deg);
    uSunDir.value.set(Math.cos(rad), 0.28, Math.sin(rad)).normalize();
    sunLight.position.copy(uSunDir.value).multiplyScalar(25);
    heroSunGroup.position.set(Math.cos(rad), 0.06, Math.sin(rad)).normalize().multiplyScalar(82);
  }
  updateSunDirection(35);

  function dismissHintBanner() {
    if (!state.hasInteractedOnce) {
      state.hasInteractedOnce = true;
      hintBanner.classList.add('hidden');
    }
  }

  function getCurrentBodyLayers() {
    if (state.focusBody === 'earth' && EARTH_CONTENT.layerOrder?.length) {
      return EARTH_CONTENT.layerOrder;
    }
    const cfg = SOLAR_SYSTEM_BODIES[state.focusBody] || SOLAR_SYSTEM_BODIES.earth;
    return cfg.layers || LAYER_ORDER;
  }

  function getCurrentLayerEntry(layerId) {
    if (state.focusBody === 'solar_system') {
      const s = SOLAR_SYSTEM_BODIES.solar_system;
      return { ...s, title: s.titleTh, subtitle: s.titleEn, depthLabel: 'เส้นผ่านศูนย์กลางวงโคจร ~60 AU' };
    }
    if (state.focusBody === 'earth') {
      const firstId = EARTH_CONTENT.layerOrder[0] || 'overview';
      return EARTH_CONTENT.layersById[layerId] || EARTH_CONTENT.layersById[firstId];
    }
    const b = SOLAR_SYSTEM_BODIES[state.focusBody];
    const edu = b.edu[layerId] || b.edu.overview;
    const spec = b.layerSpecs?.[layerId];
    return {
      ...edu,
      color: spec ? spec.color : b.color
    };
  }

  function rebuildLayerNavigationForBody(bodyId) {
    const cfg = SOLAR_SYSTEM_BODIES[bodyId];
    const layers = bodyId === 'earth' && EARTH_CONTENT.layerOrder?.length
      ? EARTH_CONTENT.layerOrder
      : (cfg?.layers || LAYER_ORDER);
    const dockGroup = document.getElementById('dock-layers-group');
    const tabsEl = document.getElementById('drawer-tabs');
    const barTrack = document.getElementById('depth-bar-track');

    if (bodyId === 'solar_system') {
      dockGroup.innerHTML = '';
      tabsEl.style.display = 'none';
      document.querySelector('.depth-scale-block').style.display = 'none';
      return;
    }
    tabsEl.style.display = '';
    document.querySelector('.depth-scale-block').style.display = 'block';
    tabsEl.style.gridTemplateColumns = layers.length <= 4 ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)';

    const getMeta = (id) => {
      if (bodyId === 'earth') {
        const mdEntry = EARTH_CONTENT.layersById[id];
        if (mdEntry) {
          return { name: mdEntry.tabLabel, color: mdEntry.color, width: mdEntry.segmentWidth || '20%' };
        }
        if (id === 'overview') return { name: 'ภาพรวม', color: cfg.color, width: '0%' };
        return { name: LAYER_META_SHORT[id].nameTh, color: LAYER_META_SHORT[id].color, width: '20%' };
      }
      if (id === 'overview') return { name: 'ภาพรวม', color: cfg.color };
      const sp = cfg.layerSpecs[id];
      return { name: sp.nameTh, color: sp.color };
    };

    dockGroup.innerHTML = layers.map((id) => {
      const m = getMeta(id);
      return `<button class="layer-pill" data-layer="${id}" type="button"><span class="layer-bar-swatch" style="background:${m.color};"></span>${m.name}</button>`;
    }).join('');

    tabsEl.innerHTML = layers.map((id) => {
      const m = getMeta(id);
      return `<button class="drawer-tab" data-tab="${id}" type="button">${m.name}</button>`;
    }).join('');

    const innerKeys = layers.slice(1);
    barTrack.innerHTML = innerKeys.map((id) => {
      const m = getMeta(id);
      const sp = cfg.layerSpecs?.[id];
      const w = bodyId === 'earth'
        ? m.width
        : `${Math.round(((sp.rOut - sp.rIn) / 2.0) * 100)}%`;
      return `<div class="depth-segment" data-layer="${id}" style="width:${w};background:${m.color};" title="${m.name}"></div>`;
    }).join('');

    dockGroup.querySelectorAll('.layer-pill').forEach((btn) => {
      btn.addEventListener('click', () => selectLayer(btn.dataset.layer));
    });
    tabsEl.querySelectorAll('.drawer-tab').forEach((tab) => {
      tab.addEventListener('click', () => selectLayer(tab.dataset.tab));
    });
    barTrack.querySelectorAll('.depth-segment').forEach((seg) => {
      seg.addEventListener('click', () => selectLayer(seg.dataset.layer));
    });
  }

  function renderDrawerContent(layerId) {
    const data = getCurrentLayerEntry(layerId);
    if (!data) return;
    const layers = getCurrentBodyLayers();

    document.documentElement.style.setProperty('--layer-color', data.color);
    document.getElementById('drawer-kicker-text').textContent = data.kicker;
    document.getElementById('drawer-title').textContent = data.title;
    document.getElementById('drawer-subtitle').textContent = data.subtitle;
    document.getElementById('depth-indicator-label').textContent = data.depthLabel || '';

    const depthMinEl = document.querySelector('.depth-scale-labels span:first-child');
    const depthMaxEl = document.querySelector('.depth-scale-labels span:last-child');
    const cfg = SOLAR_SYSTEM_BODIES[state.focusBody];
    if (depthMinEl && depthMaxEl && cfg?.radiusKm) {
      depthMinEl.textContent = '0 กม.';
      depthMaxEl.textContent = `${cfg.radiusKm.toLocaleString()} กม.`;
    }

    // PREM Depth Profile Chart (Shown exclusively on Earth!)
    if (state.focusBody === 'earth') {
      premBoxEl.style.display = 'block';
      requestAnimationFrame(() => drawPremProfileChart(layerId));
    } else {
      premBoxEl.style.display = 'none';
    }

    // Tabular Scientific Properties (supports Markdown & LaTeX inline formatting)
    document.getElementById('metrics-grid').innerHTML = (data.metrics || []).map((m) => `
      <div class="prop-row">
        <span class="prop-key">${m.labelHtml ?? m.label}</span>
        <span class="prop-val">${m.valueHtml ?? m.value}</span>
      </div>
    `).join('');

    // Deep Educational Body (Markdown + KaTeX LaTeX for Earth .md files)
    const eduSectionEl = document.getElementById('edu-section');
    if (data.bodyHtml !== undefined) {
      const heading = data.sectionHeading ? `<h3>${data.sectionHeading}</h3>` : '';
      eduSectionEl.innerHTML = `${heading}${data.bodyHtml}`;
    } else {
      eduSectionEl.innerHTML = `
        <h3>ข้อมูลเชิงลึกทางวิทยาศาสตร์</h3>
        ${(data.paragraphs || []).map((p) => `<p>${p}</p>`).join('')}
      `;
    }

    // Did You Know Callout
    const dykBoxEl = document.getElementById('did-you-know');
    const dykTextEl = document.getElementById('dyk-text');
    if (data.didYouKnowHtml) {
      dykTextEl.innerHTML = data.didYouKnowHtml;
      if (dykBoxEl) dykBoxEl.style.display = '';
    } else if (data.didYouKnow) {
      dykTextEl.textContent = data.didYouKnow;
      if (dykBoxEl) dykBoxEl.style.display = '';
    } else if (dykBoxEl) {
      dykBoxEl.style.display = 'none';
    }

    if (sourcesCardEl && EARTH_CONTENT.sourcesHtml) {
      sourcesCardEl.innerHTML = EARTH_CONTENT.sourcesHtml;
    }

    document.querySelectorAll('.drawer-tab').forEach((t) => {
      const active = t.dataset.tab === layerId;
      t.classList.toggle('active', active);
      if (active) t.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    });
    document.querySelectorAll('.layer-pill').forEach((p) => {
      const active = p.dataset.layer === layerId;
      p.classList.toggle('active', active);
      if (active) p.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    });
    document.querySelectorAll('.depth-segment').forEach((seg) => {
      seg.classList.toggle('active', layerId === 'overview' || seg.dataset.layer === layerId);
    });

    const idx = layers.indexOf(layerId);
    btnPrevLayer.disabled = idx <= 0 || state.focusBody === 'solar_system';
    btnNextLayer.disabled = idx >= layers.length - 1 || state.focusBody === 'solar_system';
    document.getElementById('drawer-body').scrollTop = 0;
  }

  function getResponsiveDistMultiplier() {
    if (window.innerWidth >= 768) return 1.0;
    return Math.min(1.68, Math.max(1.26, 0.84 / Math.max(0.42, camera.aspect)));
  }

  function getMobileFullPortraitDist(baseDist) {
    if (window.innerWidth >= 768) return baseDist;
    const aspect = Math.max(0.40, window.innerWidth / Math.max(1, window.innerHeight));
    return Math.max(9.6, Math.min(14.2, Math.max(baseDist * 1.45, 5.85 / aspect)));
  }

  function getActiveHeroSpinGroup() {
    if (state.focusBody === 'earth') return earthSpinGroup;
    const h = nonEarthHeroCache.get(state.focusBody);
    return h ? h.spinGrp : earthSpinGroup;
  }

  function computeCutawayCameraTarget(distance, mode = 'cutaway') {
    const localLookDir = mode === 'exploded'
      ? new THREE.Vector3(1.45, 0.48, 0.34).normalize()
      : new THREE.Vector3(1.0, 0.56, 1.0).normalize();
    const spinG = getActiveHeroSpinGroup();
    spinG.updateMatrixWorld(true);
    const worldQuat = new THREE.Quaternion();
    spinG.getWorldQuaternion(worldQuat);
    return localLookDir.applyQuaternion(worldQuat).multiplyScalar(distance * getResponsiveDistMultiplier());
  }

  function clearCelestialName() {
    if (celestialNamePill) celestialNamePill.classList.remove('visible');
  }

  function showCelestialNameOnly(id) {
    const lbl = CELESTIAL_LABELS[id];
    if (!lbl || !celestialNamePill) return;
    dismissHintBanner();
    hoverTooltip.classList.remove('visible');
    if (celestialPillDot) {
      celestialPillDot.style.background = lbl.color;
      celestialPillDot.style.boxShadow = `0 0 8px ${lbl.color}`;
    }
    if (celestialPillText) {
      celestialPillText.textContent = `${lbl.th} (${lbl.en})`;
    }
    celestialNamePill.classList.add('visible');
  }

  function setViewMode(mode, focusLayer = null) {
    if (state.focusBody === 'solar_system') return;
    const prevMode = state.viewMode;
    state.viewMode = mode;
    hoverTooltip.classList.remove('visible');
    clearCelestialName();

    modePills.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === mode));
    const cfg = SOLAR_SYSTEM_BODIES[state.focusBody];

    if (mode === 'full') {
      document.body.classList.remove('drawer-open', 'sheet-expanded');
      const expandLabel = document.getElementById('expand-sheet-label');
      if (expandLabel) expandLabel.textContent = 'อ่านเพิ่ม';
      state.activeLayer = 'overview';
      renderDrawerContent('overview');
      if (state.userAutoRotateOverride !== false) {
        state.autoRotate = true;
        btnAutoRotate.classList.add('active');
      }
      const baseDist = cfg.hasRings ? 8.6 : 6.2;
      const curDir = camera.position.clone().normalize();
      if (curDir.lengthSq() < 0.1) curDir.set(0, 0.25, 1).normalize();
      state.targetCamPos.copy(curDir.multiplyScalar(getMobileFullPortraitDist(baseDist)));
      state.isCameraAnimating = true;
    } else {
      dismissHintBanner();
      document.body.classList.add('drawer-open');
      if (focusLayer) {
        state.activeLayer = focusLayer;
      }
      renderDrawerContent(state.activeLayer);

      if (prevMode === 'full' && state.userAutoRotateOverride !== true) {
        state.autoRotate = false;
        btnAutoRotate.classList.remove('active');
      }

      const targetDist = mode === 'exploded' ? 12.6 : (cfg.hasRings ? 8.85 : 7.85);
      state.targetCamPos.copy(computeCutawayCameraTarget(targetDist, mode));
      state.isCameraAnimating = true;
    }
  }

  function selectLayer(layerId) {
    dismissHintBanner();
    hoverTooltip.classList.remove('visible');
    clearCelestialName();
    state.activeLayer = layerId;
    if (state.focusBody === 'solar_system') return;
    if (state.viewMode === 'full') {
      setViewMode('cutaway', layerId);
    } else {
      document.body.classList.add('drawer-open');
      renderDrawerContent(layerId);
    }
  }

  async function switchBody(bodyId) {
    if (state.focusBody === bodyId && state.focusBody !== 'solar_system') return;
    dismissHintBanner();
    hoverTooltip.classList.remove('visible');
    clearCelestialName();

    const isPlanet = bodyId !== 'solar_system';
    if (isPlanet && bodyId !== 'earth' && !nonEarthHeroCache.has(bodyId)) {
      bakeToastEl.textContent = `กำลังสังเคราะห์พื้นผิว ${SOLAR_SYSTEM_BODIES[bodyId].titleTh}...`;
      bakeToastEl.classList.add('visible');
      await yieldFrame();
      buildNonEarthHero(bodyId);
      bakeToastEl.classList.remove('visible');
    }

    state.focusBody = bodyId;
    state.hoveredLayer = null;
    state.activeLayer = 'overview';
    state.viewMode = 'full';
    state.openProgress = 0;
    state.explodeProgress = 0;

    bodyPills.forEach((p) => p.classList.toggle('active', p.dataset.body === bodyId));

    const cfg = SOLAR_SYSTEM_BODIES[bodyId];
    document.getElementById('hud-body-title').textContent = bodyId === 'solar_system'
      ? 'ระบบสุริยะ (Solar System)'
      : `${cfg.titleEn} // ${cfg.titleTh}`;
    document.getElementById('hud-body-telemetry').textContent = cfg.telemetry;
    document.getElementById('sim-title-strip').style.borderLeftColor = cfg.color;

    rebuildLayerNavigationForBody(bodyId);

    if (bodyId === 'solar_system') {
      const orr = getOrBuildSolarOrrery();
      document.body.classList.add('mode-orrery');
      document.body.classList.remove('drawer-open', 'sheet-expanded');
      heroStageGroup.visible = false;
      heroSunGroup.visible = false;
      orr.root.visible = true;
      orrerySunLight.intensity = 4.2;
      sunLight.intensity = 0.0;

      controls.minDistance = 8.0;
      controls.maxDistance = 125.0;
      state.autoRotate = true;
      btnAutoRotate.classList.add('active');
      autoRotateLabel.textContent = 'โคจร';

      btnOrreryAngle.classList.add('active');
      btnOrreryTop.classList.remove('active');
      state.targetCamPos.set(0, 23.0, 44.0);
      state.isCameraAnimating = true;
    } else {
      document.body.classList.remove('mode-orrery', 'drawer-open', 'sheet-expanded');
      const solarOrrery = getSolarOrrery();
      if (solarOrrery) solarOrrery.root.visible = false;
      heroStageGroup.visible = true;
      heroSunGroup.visible = (bodyId !== 'sun');
      orrerySunLight.intensity = 0.0;
      sunLight.intensity = bodyId === 'sun' ? 0.5 : 3.1;

      earthTiltGroup.visible = (bodyId === 'earth');
      earthMoonPivot.visible = (bodyId === 'earth');
      for (const [k, asm] of nonEarthHeroCache.entries()) {
        asm.tiltGrp.visible = (k === bodyId);
      }

      btnClouds.disabled = !cfg.hasClouds;
      btnClouds.style.opacity = cfg.hasClouds ? '1' : '0.38';
      autoRotateLabel.textContent = 'หมุน';

      modePills.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === 'full'));
      controls.minDistance = 2.8;
      controls.maxDistance = 28.0;
      state.autoRotate = true;
      btnAutoRotate.classList.add('active');

      const camD = cfg.hasRings ? (window.innerWidth < 768 ? 11.8 : 8.6) : (window.innerWidth < 768 ? 9.4 : 6.2);
      state.targetCamPos.set(0, cfg.hasRings ? 2.4 : 1.35, camD);
      state.isCameraAnimating = true;
      renderDrawerContent('overview');
    }
  }

  // Initialize dynamic navigation and default drawer content for Earth
  rebuildLayerNavigationForBody('earth');
  renderDrawerContent('overview');

  // Event Bindings: HUD, Solar Bar & Drawer
  bodyPills.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchBody(btn.dataset.body);
    });
  });

  btnOrreryAngle.addEventListener('click', () => {
    btnOrreryAngle.classList.add('active');
    btnOrreryTop.classList.remove('active');
    state.targetCamPos.set(0, 23.0, 44.0);
    state.isCameraAnimating = true;
  });

  btnOrreryTop.addEventListener('click', () => {
    btnOrreryTop.classList.add('active');
    btnOrreryAngle.classList.remove('active');
    state.targetCamPos.set(0, 58.0, 4.0);
    state.isCameraAnimating = true;
  });

  btnClouds.addEventListener('click', () => {
    if (btnClouds.disabled) return;
    state.cloudsEnabled = !state.cloudsEnabled;
    btnClouds.classList.toggle('active', state.cloudsEnabled);
  });

  btnAutoRotate.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    state.userAutoRotateOverride = state.autoRotate;
    btnAutoRotate.classList.toggle('active', state.autoRotate);
  });

  sunSlider.addEventListener('input', (e) => {
    updateSunDirection(parseFloat(e.target.value));
  });

  modePills.forEach((btn) => {
    btn.addEventListener('click', () => {
      setViewMode(btn.dataset.mode);
    });
  });

  btnPrevLayer.addEventListener('click', () => {
    const layers = getCurrentBodyLayers();
    const idx = layers.indexOf(state.activeLayer);
    if (idx > 0) selectLayer(layers[idx - 1]);
  });

  btnNextLayer.addEventListener('click', () => {
    const layers = getCurrentBodyLayers();
    const idx = layers.indexOf(state.activeLayer);
    if (idx < layers.length - 1) selectLayer(layers[idx + 1]);
  });

  btnCloseDrawer.addEventListener('click', () => {
    if (state.focusBody === 'solar_system') {
      document.body.classList.remove('drawer-open', 'sheet-expanded');
    } else {
      setViewMode('full');
    }
  });

  const btnExpandSheet = document.getElementById('btn-expand-sheet');
  const expandLabelEl = document.getElementById('expand-sheet-label');
  const drawerHeaderEl = document.querySelector('.drawer-header');
  const setSheetExpanded = (expanded) => {
    document.body.classList.toggle('sheet-expanded', expanded);
    if (expandLabelEl) {
      expandLabelEl.textContent = expanded ? 'ย่อลง' : 'อ่านเพิ่ม';
    }
  };

  if (btnExpandSheet) {
    btnExpandSheet.addEventListener('click', () => {
      setSheetExpanded(!document.body.classList.contains('sheet-expanded'));
    });
  }

  let sheetTouchStartY = null;
  let sheetSwipeHandled = false;
  const attachSheetSwipe = (el) => {
    if (!el) return;
    el.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        sheetTouchStartY = e.touches[0].clientY;
        sheetSwipeHandled = false;
      }
    }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (sheetTouchStartY === null || sheetSwipeHandled || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - sheetTouchStartY;
      if (dy < -24) {
        setSheetExpanded(true);
        sheetSwipeHandled = true;
      } else if (dy > 24) {
        if (document.body.classList.contains('sheet-expanded')) {
          setSheetExpanded(false);
        } else {
          setViewMode('full');
        }
        sheetSwipeHandled = true;
      }
    }, { passive: true });
  };

  attachSheetSwipe(sheetHandle);
  attachSheetSwipe(drawerHeaderEl);
  sheetHandle.addEventListener('click', () => {
    if (sheetSwipeHandled) {
      sheetSwipeHandled = false;
      return;
    }
    setSheetExpanded(!document.body.classList.contains('sheet-expanded'));
  });

  return {
    state,
    dom: {
      hoverTooltip,
      tooltipSwatch,
      tooltipText,
      btnClouds,
      btnAutoRotate
    },
    setViewMode,
    selectLayer,
    switchBody,
    showCelestialNameOnly,
    clearCelestialName,
    renderDrawerContent
  };
}
