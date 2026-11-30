# 3D Earth & Geological Structure Explorer (โลก 3 มิติ และโครงสร้างทางธรณีวิทยา)

An interactive, 100% procedural **3D Earth & Internal Geological Structure** web application built with **Three.js (ES Modules)**, **HTML5 OffscreenCanvas**, and **custom GLSL shaders**, featuring a responsive **Thai-language (ภาษาไทย)** educational HUD.

## Key Highlights

- **Ultra-Accurate Real-World Earth Topography & Satellite Surface:**
  - Derived directly from **NOAA ETOPO 2022 (60 arc-second, `21,600×10,800` / ~1.85 km)** elevation & bathymetry paired with **NASA Blue Marble Next Generation (`8192×4096` desktop / `4096×2048` mobile)** unshaded satellite surface color, **VIIRS Black Marble** night city lights, and **UCSD/LLNL CRUST1.0** Moho crustal thickness (`4–78 km`).
  - **Canyon & Ridge Fidelity (Zero Procedural Simplification):** Canyon- and peak-preserving `4096×2048` 1-meter binary DEM (`assets/earth_dem_4096.bin.z`), full-`60s` derived `8192×4096` tangent-space Normal map (`earth_normal_8k.webp`), multi-scale Topographic Position Index (TPI canyon ambient occlusion + ridge crests + cliff slope exposure in `earth_aux_4k.webp`), true 3D orbital mountain vertex displacement, and real-time 4-tap GPU directional sun-horizon self-shadowing across gorges and mountain ranges (Grand Canyon, Yarlung Tsangpo, Alps, Himalayas, Zagros, Andes, Mariana Trench).
  - Multi-layer `2048×1024` procedural `CanvasTexture` synoptic weather cloud shell anchored to real land coastlines and desert clear-sky zones, plus `512×256` Milky Way dust band + 4,800-star 3D starfield.
- **Custom GLSL Shaders:**
  - Real-time ETOPO 2022 DEM vertex displacement, directional 4-tap ridge/canyon horizon self-shadowing, steep-cliff micro-strata detail, ocean/lake specular water shimmer, VIIRS night city lights, twilight terminator blending, and projected cloud shadows on `MeshStandardMaterial`.
  - Cloud-top directional relief self-shadowing and atmospheric scattering glow.
  - Sealed geological cross-sections showing oceanic vs. continental Moho crust thickness contrast, Upper Mantle convection streaks, Lower Mantle high-pressure gradient, animated liquid Outer Core geodynamo turbulence, and pulsing radiant Inner Core.
- **Interactive Exploration Modes:**
  - **Full Globe (`โลกเต็มใบ`)**, **1/8 Octant Cutaway (`ผ่าตัดโครงสร้าง`)**, and **Exploded View (`แยกชั้นโครงสร้าง`)**.
  - Smart click-vs-drag detection, `23.4°` axial tilt rotation, sun angle slider, cloud toggle, direct 3D layer raycasting with hover tooltips, and smooth camera viewport framing.
  - Universe Sandbox–inspired simulation HUD with a top-left telemetry strip, unified bottom control dock, and responsive right-side property inspector (`3×2` layer grid + `40vh` collapsible bottom sheet on mobile) detailing all 5 internal layers in Thai.

## Running Locally

Because the app uses native ES Modules (`<script type="module" src="./src/main.js">`), serve it with any static HTTP server (no build tools required):

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in a modern browser.

## Project Structure

```
.
├── index.html                  # Clean semantic HTML shell + Three.js importmap
├── assets/                     # Real-world ETOPO 2022 60s DEM, 8K Blue Marble NG, 60s Normals, Aux & Black Marble
│   ├── earth_albedo_8k.webp    # NASA Blue Marble NG + ETOPO 2022 ocean bathymetry & canyon AO (8192×4096)
│   ├── earth_normal_8k.webp    # Full-60s spherical gradients normal map (8192×4096)
│   ├── earth_aux_4k.webp       # Full-60s TPI canyon index, physical water/land roughness & cliff slope (4096×2048)
│   ├── earth_dem_4096.bin.z    # Lossless 1m ETOPO 2022 elevation binary (4096×2048, delta int16 + zlib)
│   └── earth_city_4k.webp      # Cleaned NASA VIIRS Black Marble nighttime lights (4096×2048)
├── styles/
│   ├── main.css                # Core simulation HUD, inspector drawer & responsive styles
│   └── impact.css              # Project Impactor simulator panel & overlay styles
└── src/
    ├── main.js                 # App bootstrap, WebGL renderer, input & 60fps loop
    ├── core/
    │   ├── math.js             # SimplexNoise3D & math/async helpers
    │   └── geometry.js         # 7/8 shell & 1/8 cutaway wedge procedural builders
    ├── data/
    │   ├── earthVectorAtlas.js # Natural Earth 1:50m polyline atlas & subduction trenches
    │   ├── scientificGeodata.js# Compressed ETOPO1, CRUST1.0 & PREM 1981 geophysical datasets
    │   └── educationalData.js  # Bilingual Thai/English geological layer & planetary data
    ├── graphics/
    │   ├── earthRealData.js    # ETOPO 2022 DEM decoder, 8K/4K adaptive surface loader & CRUST1.0 Moho
    │   ├── cloudSkyTextures.js # Synoptic orbital cloud layer & Milky Way backdrop anchored to DEM masks
    │   ├── earthTextures.js    # Public texture loader facade preserving API compatibility
    │   ├── earthShaders.js     # Custom GLSL materials for DEM displacement, canyon shadows, core & clouds
    │   ├── planetTextures.js   # Procedural maps & rings for other Solar System bodies
    │   ├── planetShaders.js    # Photosphere, interior cross-section, atmosphere & ring shaders
    │   └── starfield.js        # 4,800-star GPU-twinkling 3D backdrop
    ├── scene/
    │   ├── earthAssembly.js    # Earth & Moon 3D hierarchy (full globe, cutaway & wedge)
    │   └── solarSystemBuilder.js # Multi-planet hero builder & Solar System orrery
    ├── ui/
    │   ├── premChart.js        # PREM 1981 Vp/Vs/density canvas depth-profile chart
    │   └── hudController.js    # View modes, layer selection, camera framing & body switching
    └── impact/
        ├── constants.js        # SI physical constants, asteroid compositions, presets & terrain
        ├── physics.js          # RK4 + J2 + lunar gravity + atmospheric drag & Collins-Melosh scaling
        ├── audio.js            # Web Audio procedural impact & airburst synthesizer
        ├── effects.js          # 3D asteroid meshes, trajectory preview, craters, shockwaves & ejecta
        └── impactSimulator.js  # Project Impactor orchestrator, Roche tidal breakup & customizer UI
```
