import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/three/environments/RoomEnvironment.js';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import {
  PARTICLE_FRAGMENT,
  PARTICLE_VERTEX,
  VOLUMETRIC_FRAGMENT,
  VOLUMETRIC_VERTEX,
} from './shaders.js?v=20261225g';
import { resolveGiftTier } from './tiers.js?v=20261225g';

const THEME_MODE_MAP = {
  newyear: 0,
  christmas: 1,
  lunar: 2,
  birthday: 3,
  archival: 4,
};

const CINEMA_PALETTES = {
  'newyear:2027': {
    metal: '#e5c57a', core: '#7a5e29', rim: '#fff0c4',
    primary: '#e0b85c', accent: '#fae4a4', deep: '#171108',
  },
  'newyear:2026': {
    metal: '#d8e0ec', core: '#526075', rim: '#ffffff',
    primary: '#c4d2e4', accent: '#f4f8ff', deep: '#0b1018',
  },
  'christmas:2026': {
    metal: '#e5bf65', core: '#24523c', rim: '#fff2cc',
    primary: '#3f996c', accent: '#f3d179', deep: '#071710',
  },
  'christmas:2027': {
    metal: '#c8def6', core: '#7a2538', rim: '#f2f8ff',
    primary: '#6bb0f0', accent: '#f2a4b6', deep: '#091224',
  },
  'lunar:2026': {
    metal: '#f2c155', core: '#8c171e', rim: '#ffebb0',
    primary: '#d92b30', accent: '#f7c85c', deep: '#1f0507',
  },
  'lunar:2027': {
    metal: '#ecc05c', core: '#6e122c', rim: '#ffedba',
    primary: '#a61c46', accent: '#f2c96b', deep: '#1a040c',
  },
  'birthday:2026': {
    metal: '#f0cc82', core: '#6e5230', rim: '#fff4d6',
    primary: '#e8bf72', accent: '#ffefd0', deep: '#16101c',
  },
  'birthday:2027': {
    metal: '#ebb0a4', core: '#6e3b46', rim: '#ffe6e0',
    primary: '#e69790', accent: '#ffdcd6', deep: '#190b15',
  },
  'archival:2026': {
    metal: '#d4dce6', core: '#444e5e', rim: '#ffffff',
    primary: '#b6c4d6', accent: '#eef4fc', deep: '#0a0d12',
  },
  'archival:2027': {
    metal: '#d1bfa6', core: '#544b40', rim: '#f7efe3',
    primary: '#c4ae90', accent: '#f2e6d5', deep: '#100f0d',
  },
};

function getCinemaPalette(themeId, year) {
  return (
    CINEMA_PALETTES[`${themeId}:${year}`] ||
    CINEMA_PALETTES[`${themeId}:2027`] ||
    CINEMA_PALETTES['newyear:2027']
  );
}

export class CinemaEngine {
  constructor(canvas, { modelUrl = './assets/models/vault_medallion.glb' } = {}) {
    this.canvas = canvas;
    this.modelUrl = modelUrl;
    this.supported = false;
    this.disposed = false;
    this.running = false;
    this.rafId = null;

    this.state = 'hidden'; // hidden | syncing | armed | opening | settled
    this.themeId = 'newyear';
    this.year = '2027';
    this.isDark = false;

    this.slotEl = null;
    this.slotYOffset = 0;
    this.slotUvYOffset = 0;
    this.slotScale = 0.52;

    this.pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
    this.clockStart = performance.now();
    this.lastFrame = this.clockStart;
    this.phaseTime = 0;
    this.armShockTime = -1;
    this.openTimeline = null;

    this._tmpColorPrim = new THREE.Color();
    this._tmpColorAcc = new THREE.Color();
    this._tmpColorDeep = new THREE.Color();
    this._tmpColorMetal = new THREE.Color();

    this.medallionRoot = null;
    this.parts = {
      coinCore: null,
      btcEmblem: null,
      innerRing: null,
      outerRing: null,
      shards: [],
    };
    this.materials = { primary: [], core: [], rim: [] };

    this._initWebGL();
  }

  _initWebGL() {
    try {
      const gl = this.canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
        premultipliedAlpha: true,
      }) || this.canvas.getContext('webgl', { alpha: true, antialias: true });

      if (!gl) return;

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        context: gl,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.22;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
      this.camera.position.set(0, 0, 5.6);

      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = envTex;
      this.scene.environmentIntensity = 1.25;
      pmrem.dispose();

      // 3-Point Museum Jewelry Lighting for the 3D Blender Medallion
      this.keyLight = new THREE.DirectionalLight(0xfff5e0, 2.9);
      this.keyLight.position.set(-2.8, 3.6, 5.2);
      this.scene.add(this.keyLight);

      this.rimLight = new THREE.PointLight(0xbad6ff, 4.0, 22);
      this.rimLight.position.set(3.8, -1.6, 3.0);
      this.scene.add(this.rimLight);

      this.orbitLight = new THREE.PointLight(0xffe4a8, 5.0, 22);
      this.orbitLight.position.set(2.2, 2.0, 3.6);
      this.scene.add(this.orbitLight);

      this._buildVolumetricPlane();
      this._buildGpuParticles();
      this._loadBlenderMedallion();

      this._onResize = () => this.resize();
      this._onPointerMove = (e) => {
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        this.pointer.x = ((e.clientX / w) - 0.5) * 2;
        this.pointer.y = ((e.clientY / h) - 0.5) * 2;
      };
      window.addEventListener('resize', this._onResize);
      window.addEventListener('pointermove', this._onPointerMove, { passive: true });

      this.resize();
      this.supported = true;
    } catch {
      this.supported = false;
    }
  }

  _buildVolumetricPlane() {
    this.volUniforms = {
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uCenter: { value: new THREE.Vector2(0, 0) },
      uDark: { value: 0 },
      uMode: { value: 0 },
      uCharge: { value: 0 },
      uArmed: { value: 0 },
      uArmWave: { value: 0 },
      uSkyAlpha: { value: 0 },
      uMeteorT: { value: 0 },
      uFlare: { value: 0 },
      uCompanions: { value: 2 },
      uAurora: { value: 0 },
      uPlunge: { value: 0 },
      uRelicAlpha: { value: 0 },
      uSunbeams: { value: 0 },
      uSunriseFlash: { value: 0 },
      uVisibility: { value: 1 },
      uColPrimary: { value: new THREE.Color('#e0b85c') },
      uColAccent: { value: new THREE.Color('#fae4a4') },
      uColDeep: { value: new THREE.Color('#171108') },
    };

    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_VERTEX,
      fragmentShader: VOLUMETRIC_FRAGMENT,
      uniforms: this.volUniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.volMesh = new THREE.Mesh(geo, mat);
    this.volMesh.frustumCulled = false;
    this.volMesh.renderOrder = -10;
    this.scene.add(this.volMesh);
  }

  _buildGpuParticles() {
    const count = 4200;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const tierGates = new Float32Array(count);
    const burstDirs = new Float32Array(count * 3);
    const radii = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      seeds[i] = Math.random();
      tierGates[i] = i / count;
      radii[i] = 1.2 + Math.pow(Math.random(), 0.72) * 3.1;
      sizes[i] = 0.60 + Math.pow(Math.random(), 2.2) * 2.6;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const bx = Math.sin(phi) * Math.cos(theta);
      const by = Math.sin(phi) * Math.sin(theta);
      const bz = Math.cos(phi) * 0.75 + 0.35;
      const len = Math.hypot(bx, by, bz) || 1;
      burstDirs[i * 3] = bx / len;
      burstDirs[i * 3 + 1] = by / len;
      burstDirs[i * 3 + 2] = bz / len;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aTierGate', new THREE.BufferAttribute(tierGates, 1));
    geo.setAttribute('aBurstDir', new THREE.BufferAttribute(burstDirs, 3));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.particleUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uCenter3D: { value: new THREE.Vector3(0, 0, 0) },
      uActiveRatio: { value: 0.36 },
      uSyncPull: { value: 0 },
      uSkyMode: { value: 0 },
      uRelicMode: { value: 0 },
      uSettle: { value: 0 },
      uMode: { value: 0 },
      uDark: { value: 0 },
      uColPrimary: { value: new THREE.Color('#e0b85c') },
      uColAccent: { value: new THREE.Color('#fae4a4') },
    };

    this.particleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      uniforms: this.particleUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.particles = new THREE.Points(geo, this.particleMat);
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 5;
    this.scene.add(this.particles);
  }

  _loadBlenderMedallion() {
    this.medallionRoot = new THREE.Group();
    this.scene.add(this.medallionRoot);

    const loader = new GLTFLoader();
    loader.load(
      this.modelUrl,
      (gltf) => {
        if (this.disposed) return;
        const root = gltf.scene;
        this.materials = { primary: [], core: [], rim: [] };
        this.parts.shards = [];

        root.traverse((obj) => {
          if (!obj.isMesh) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m) continue;
            m.transparent = true;
            m.opacity = 1;
            if (m.name.includes('SatinCore')) this.materials.core.push(m);
            else if (m.name.includes('AccentRim')) this.materials.rim.push(m);
            else this.materials.primary.push(m);
          }

          if (obj.name === 'CoinCore') this.parts.coinCore = obj;
          else if (obj.name === 'BtcEmblem') this.parts.btcEmblem = obj;
          else if (obj.name === 'InnerOrbitRing') this.parts.innerRing = obj;
          else if (obj.name === 'OuterRing') this.parts.outerRing = obj;
          else if (obj.name.startsWith('VaultShard_')) {
            const idx = Number(obj.name.split('_')[1]) || 0;
            const ang = (idx / 8) * Math.PI * 2;
            obj.userData.baseAngle = ang;
            obj.userData.dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0.12).normalize();
            this.parts.shards.push(obj);
          }
        });

        this.medallionRoot.add(root);
        this._applyThemeMaterials();
        this._updateSlotProjection();
        if (this.state === 'syncing' || this.state === 'armed') {
          this._resetMedallionTransforms();
        } else {
          this.medallionRoot.visible = false;
        }
      },
      undefined,
      () => {},
    );
  }

  _applyThemeMaterials() {
    const pal = getCinemaPalette(this.themeId, this.year);
    const mode = THEME_MODE_MAP[this.themeId] ?? 0;

    this.volUniforms.uMode.value = mode;
    this.volUniforms.uColPrimary.value.set(pal.primary);
    this.volUniforms.uColAccent.value.set(pal.accent);
    this.volUniforms.uColDeep.value.set(pal.deep);

    this.particleUniforms.uMode.value = mode;
    this.particleUniforms.uColPrimary.value.set(pal.primary);
    this.particleUniforms.uColAccent.value.set(pal.accent);

    this.orbitLight.color.set(pal.accent);
    this.rimLight.color.set(pal.primary);

    for (const m of this.materials.primary) {
      m.color.set(pal.metal);
      m.metalness = 0.96;
      m.roughness = 0.18;
      m.emissive.set(pal.primary);
      m.emissiveIntensity = 0;
    }
    for (const m of this.materials.core) {
      m.color.set(pal.core);
      m.metalness = 0.88;
      m.roughness = 0.30;
      m.emissive.set(pal.primary);
      m.emissiveIntensity = 0;
    }
    for (const m of this.materials.rim) {
      m.color.set(pal.rim);
      m.metalness = 1.0;
      m.roughness = 0.12;
      m.emissive.set(pal.accent);
      m.emissiveIntensity = 0;
    }
  }

  _blendRarityColors(stage, lerpAlpha) {
    this._tmpColorPrim.set(stage.colorPrimary);
    this._tmpColorAcc.set(stage.colorAccent);
    this._tmpColorDeep.set(stage.colorDeep);
    this._tmpColorMetal.set(stage.colorMetal);

    this.volUniforms.uColPrimary.value.lerp(this._tmpColorPrim, lerpAlpha);
    this.volUniforms.uColAccent.value.lerp(this._tmpColorAcc, lerpAlpha);
    this.volUniforms.uColDeep.value.lerp(this._tmpColorDeep, lerpAlpha);

    this.particleUniforms.uColPrimary.value.lerp(this._tmpColorPrim, lerpAlpha);
    this.particleUniforms.uColAccent.value.lerp(this._tmpColorAcc, lerpAlpha);

    this.orbitLight.color.lerp(this._tmpColorAcc, lerpAlpha);
    this.rimLight.color.lerp(this._tmpColorPrim, lerpAlpha);
  }

  setTheme(themeId, year) {
    this.themeId = themeId || 'newyear';
    this.year = String(year || '2027');
    if (!this.supported) return;
    this._applyThemeMaterials();
  }

  setAppearance(appearance) {
    this.isDark = appearance === 'dark';
    if (!this.supported) return;
    this.volUniforms.uDark.value = this.isDark ? 1.0 : 0.0;
    this.particleUniforms.uDark.value = this.isDark ? 1.0 : 0.0;
    this._syncParticleBlending();
    this.renderer.toneMappingExposure = this.isDark ? 1.30 : 1.18;
  }

  _syncParticleBlending() {
    if (!this.particleMat) return;
    const useAdditive = this.isDark || this.state === 'opening';
    this.particleMat.blending = useAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.particleMat.needsUpdate = true;
  }

  bindSlotElement(el) {
    this.slotEl = el;
    this._updateSlotProjection();
  }

  _updateSlotProjection() {
    if (!this.slotEl || !this.supported || this.state === 'opening' || this.state === 'settled') {
      this.slotYOffset = 0;
      this.slotUvYOffset = 0;
      return;
    }
    const rect = this.slotEl.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) {
      this.slotYOffset = 0;
      this.slotUvYOffset = 0;
      return;
    }
    const vh = window.innerHeight || 1;
    const ndcY = 1 - ((rect.top + rect.height * 0.5) / vh) * 2;
    const halfWorldH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * this.camera.position.z;
    this.slotYOffset = ndcY * halfWorldH;
    this.slotUvYOffset = ndcY * 0.5;
    const slotWorldDiameter = (rect.height / vh) * (2 * halfWorldH);
    this.slotScale = THREE.MathUtils.clamp((slotWorldDiameter * 0.92) / 2.94, 0.34, 0.85);
  }

  resize() {
    if (!this.renderer) return;
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.volUniforms.uRes.value.set(w * dpr, h * dpr);
    this.particleUniforms.uPixelRatio.value = dpr;
    this._updateSlotProjection();
  }

  _resetMedallionTransforms() {
    if (!this.medallionRoot) return;
    this.medallionRoot.visible = true;
    this.medallionRoot.position.set(0, this.slotYOffset, 0);
    this.medallionRoot.rotation.set(0, 0, 0);
    this.medallionRoot.scale.setScalar(this.slotScale);

    for (const part of [this.parts.coinCore, this.parts.btcEmblem, this.parts.innerRing, this.parts.outerRing]) {
      if (!part) continue;
      part.position.set(0, 0, 0);
      part.rotation.set(0, 0, 0);
      part.scale.setScalar(1);
    }
    for (const shard of this.parts.shards) {
      shard.position.set(0, 0, 0);
      shard.rotation.set(0, 0, 0);
      shard.scale.setScalar(1);
    }
    for (const grp of [this.materials.primary, this.materials.core, this.materials.rim]) {
      for (const m of grp) {
        m.opacity = 1;
        m.emissiveIntensity = 0;
      }
    }
  }

  _resetClimaxUniforms() {
    this.volUniforms.uCenter.value.set(0, 0);
    this.volUniforms.uArmWave.value = 0;
    this.volUniforms.uSkyAlpha.value = 0;
    this.volUniforms.uMeteorT.value = 0;
    this.volUniforms.uFlare.value = 0;
    this.volUniforms.uAurora.value = 0;
    this.volUniforms.uPlunge.value = 0;
    this.volUniforms.uRelicAlpha.value = 0;
    this.volUniforms.uSunbeams.value = 0;
    this.volUniforms.uSunriseFlash.value = 0;

    this.particleUniforms.uCenter3D.value.set(0, 0, 0);
    this.particleUniforms.uSkyMode.value = 0;
    this.particleUniforms.uRelicMode.value = 0;
    this.particleUniforms.uSettle.value = 0;

    this.camera.position.set(0, 0, 5.6);
    this.camera.rotation.set(0, 0, 0);
  }

  setState(nextState) {
    if (!this.supported) return;
    this.state = nextState;
    this.phaseTime = 0;
    this._syncParticleBlending();

    if (nextState === 'hidden') {
      this.openTimeline = null;
      this.canvas.classList.remove('is-climax');
      this.canvas.hidden = true;
      this._stopLoop();
      return;
    }

    this.canvas.hidden = false;
    this.canvas.classList.toggle('is-climax', nextState === 'opening');

    if (nextState === 'syncing') {
      this.openTimeline = null;
      this.armShockTime = -1;
      this._applyThemeMaterials();
      this._updateSlotProjection();
      this._resetMedallionTransforms();
      this._resetClimaxUniforms();
      this.volUniforms.uVisibility.value = 1;
      this.particleUniforms.uActiveRatio.value = 0.36;
      this._startLoop();
    } else if (nextState === 'armed') {
      this.armShockTime = 0;
      this.particleUniforms.uActiveRatio.value = 0.40;
      this._startLoop();
    } else if (nextState === 'settled') {
      this.openTimeline = null;
      if (this.medallionRoot) this.medallionRoot.visible = false;
      this._applyThemeMaterials();
      this._resetClimaxUniforms();
      this.volUniforms.uCharge.value = 0;
      this.volUniforms.uArmed.value = 0.25;
      this.volUniforms.uVisibility.value = 0.26;
      this.particleUniforms.uSyncPull.value = 0;
      this.particleUniforms.uSettle.value = 1;
      this.particleUniforms.uActiveRatio.value = 0.38;
      this._startLoop();
    }
  }

  /**
   * Directs the 3-Shot Genshin Painterly Sky-to-Relic Cutscene:
   *  - Shot 1: Painterly twilight sky + backlit sea of clouds + sweeping curved diagonal star-meteor
   *            mutating cleanly across luxury rarity colors (Sapphire -> Twilight -> 5★ Amber-Gold -> Celestial Aurora).
   *  - Shot 2: Meteor dives into the sunlit clouds -> silky warm golden-white sunrise bloom.
   *  - Shot 3: Huge, razor-sharp 3D Blender Gold Medallion unfolds heroically through diagonal
   *            cathedral sunbeams -> glides cleanly back into the minimal my.cora Spatial Vault.
   */
  playOpenSequence({ tier, onStageChange, onRupture, onRevealStart, onComplete } = {}) {
    const resolvedTier = tier || resolveGiftTier(null);
    if (!this.supported) {
      if (onRupture) onRupture(resolvedTier);
      if (onRevealStart) onRevealStart();
      if (onComplete) onComplete();
      return;
    }
    this.state = 'opening';
    this._syncParticleBlending();
    this.canvas.hidden = false;
    this.canvas.classList.add('is-climax');
    this.armShockTime = -1;
    this._resetClimaxUniforms();

    // Seed colors immediately to Stage 1 Starlight Sapphire so there's zero stale tint!
    const s0 = resolvedTier.stages[0];
    this._blendRarityColors(s0, 1.0);
    this.volUniforms.uCompanions.value = resolvedTier.companions || 2;
    this.particleUniforms.uDark.value = 1.0;

    // Hide the 3D coin cleanly during Shot 1 (pure painterly Genshin sky!)
    if (this.medallionRoot) this.medallionRoot.visible = false;

    this.openTimeline = {
      tier: resolvedTier,
      elapsed: 0,
      currentStage: -1,
      flareEnergy: 0,
      ruptured: false,
      revealed: false,
      relicInitialized: false,
      onStageChange,
      onRupture,
      onRevealStart,
      onComplete,
    };
    this._startLoop();
  }

  _startLoop() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    const tick = (now) => {
      if (!this.running || this.disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      if (!document.hidden) {
        this._step(dt, (now - this.clockStart) / 1000);
        this.renderer.render(this.scene, this.camera);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _stopLoop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _step(dt, elapsedTotal) {
    this.phaseTime += dt;
    this.volUniforms.uTime.value = elapsedTotal;
    this.particleUniforms.uTime.value = elapsedTotal;

    this.pointer.smoothX += (this.pointer.x - this.pointer.smoothX) * Math.min(1, dt * 6);
    this.pointer.smoothY += (this.pointer.y - this.pointer.smoothY) * Math.min(1, dt * 6);

    this.orbitLight.position.x = Math.cos(elapsedTotal * 0.55) * 3.0;
    this.orbitLight.position.y = Math.sin(elapsedTotal * 0.45) * 2.2;

    const root = this.medallionRoot;
    const scaleTarget = this.slotScale;

    if (this.state === 'syncing') {
      this._updateSlotProjection();
      const charge = Math.min(1, this.phaseTime / 1.05);
      this.volUniforms.uCenter.value.set(0, this.slotUvYOffset);
      this.particleUniforms.uCenter3D.value.set(0, this.slotYOffset, 0);
      this.volUniforms.uCharge.value = 0.45 + 0.55 * charge;
      this.volUniforms.uArmed.value = 0.15;
      this.volUniforms.uVisibility.value = 0.92;
      this.particleUniforms.uSyncPull.value = 1.0;

      if (root) {
        root.visible = true;
        root.position.set(0, root.position.y + (this.slotYOffset - root.position.y) * Math.min(1, dt * 10), 0);
        root.scale.setScalar(scaleTarget * (0.94 + 0.035 * Math.sin(elapsedTotal * 3.2)));
        root.rotation.y = Math.sin(elapsedTotal * 0.9) * 0.24 + this.pointer.smoothX * 0.22;
        root.rotation.x = Math.cos(elapsedTotal * 0.7) * 0.12 + this.pointer.smoothY * 0.18;

        if (this.parts.innerRing) this.parts.innerRing.rotation.z += dt * 1.45;
        if (this.parts.outerRing) this.parts.outerRing.rotation.z -= dt * 0.95;
        for (const s of this.parts.shards) {
          s.position.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, dt * 8));
        }
      }
      for (const m of this.materials.primary) m.roughness = 0.42;
      for (const m of this.materials.core) m.roughness = 0.50;
    } else if (this.state === 'armed') {
      this._updateSlotProjection();
      this.volUniforms.uCenter.value.set(0, this.slotUvYOffset);
      this.particleUniforms.uCenter3D.value.set(0, this.slotYOffset, 0);
      this.volUniforms.uCharge.value = Math.max(0, this.volUniforms.uCharge.value - dt * 2.8);
      this.volUniforms.uArmed.value = Math.min(1, this.volUniforms.uArmed.value + dt * 2.4);
      this.volUniforms.uVisibility.value = 0.95;
      this.particleUniforms.uSyncPull.value = Math.max(0, this.particleUniforms.uSyncPull.value - dt * 2.6);

      if (this.armShockTime >= 0) {
        this.armShockTime += dt * 1.55;
        this.volUniforms.uArmWave.value = this.armShockTime;
        if (this.armShockTime > 1.35) {
          this.armShockTime = -1;
          this.volUniforms.uArmWave.value = 0;
        }
      }

      if (root) {
        root.visible = true;
        const floatY = Math.sin(elapsedTotal * 1.6) * 0.055;
        root.position.set(0, root.position.y + ((this.slotYOffset + floatY) - root.position.y) * Math.min(1, dt * 8), 0);
        const pop = this.phaseTime < 0.45 ? 1 + Math.sin((this.phaseTime / 0.45) * Math.PI) * 0.09 : 1;
        root.scale.setScalar(scaleTarget * pop);
        root.rotation.y += ((this.pointer.smoothX * 0.38 + Math.sin(elapsedTotal * 0.65) * 0.14) - root.rotation.y) * Math.min(1, dt * 5);
        root.rotation.x += ((this.pointer.smoothY * 0.28 + Math.cos(elapsedTotal * 0.5) * 0.07) - root.rotation.x) * Math.min(1, dt * 5);

        if (this.parts.innerRing) this.parts.innerRing.rotation.z += dt * 0.28;
        if (this.parts.outerRing) this.parts.outerRing.rotation.z -= dt * 0.16;

        for (const s of this.parts.shards) {
          const target = s.userData.dir.clone().multiplyScalar(0.085);
          target.z = 0;
          s.position.lerp(target, Math.min(1, dt * 7));
        }
      }
      for (const m of this.materials.primary) m.roughness = 0.18;
      for (const m of this.materials.core) m.roughness = 0.30;
    } else if (this.state === 'opening' && this.openTimeline) {
      this._stepOpening(dt, elapsedTotal, root);
    } else if (this.state === 'settled') {
      this.volUniforms.uCenter.value.set(0, 0);
      this.particleUniforms.uCenter3D.value.set(0, 0, 0);
      this.volUniforms.uVisibility.value = 0.22;
      this.volUniforms.uArmed.value = 0.20;
      this.particleUniforms.uSettle.value = 1.0;
    }
  }

  _stepOpening(dt, elapsedTotal, root) {
    const tl = this.openTimeline;
    const tier = tl.tier;
    tl.elapsed += dt;
    const t = tl.elapsed;

    tl.flareEnergy = Math.max(0, tl.flareEnergy - dt * 1.45);

    if (t < tier.ruptureAt) {
      // =======================================================================
      // SHOT 1 & 2: GENSHIN PAINTERLY NIGHT SKY + CLOUDS + SWEEPING METEOR
      // =======================================================================
      if (root) root.visible = false;

      const uBuild = Math.min(1, t / tier.buildDuration);
      let stageIdx = 0;
      for (let i = 0; i < tier.stages.length; i++) {
        if (t >= tier.stages[i].startAt) stageIdx = i;
      }
      const activeStage = tier.stages[stageIdx];

      if (stageIdx > tl.currentStage) {
        tl.currentStage = stageIdx;
        tl.flareEnergy = stageIdx === 0 ? 0.45 : (0.85 + stageIdx * 0.12);
        if (tl.onStageChange) tl.onStageChange(activeStage, tier);
      }

      // Smooth painterly color blend across meteor, sky halo, and sunlit clouds!
      this._blendRarityColors(activeStage, Math.min(1, dt * 3.8));

      const skyIn = Math.min(1, t / 0.35);
      const plunge = THREE.MathUtils.smoothstep(uBuild, 0.74, 1.0);
      const inPause = t >= tier.buildDuration && tier.impactDuration > 0;
      const pauseU = inPause ? (t - tier.buildDuration) / tier.impactDuration : 0;

      this.volUniforms.uSkyAlpha.value = skyIn;
      this.volUniforms.uMeteorT.value = uBuild;
      this.volUniforms.uFlare.value = tl.flareEnergy + (inPause ? 0.9 : 0);
      this.volUniforms.uAurora.value += ((activeStage.aurora || 0) - this.volUniforms.uAurora.value) * Math.min(1, dt * 2.5);
      this.volUniforms.uPlunge.value = plunge + pauseU * 0.75;
      this.volUniforms.uRelicAlpha.value = 0;
      this.volUniforms.uSunbeams.value = 0;
      // Silky golden-white sunrise bloom rises cleanly right at the end of the cloud plunge!
      this.volUniforms.uSunriseFlash.value = inPause
        ? Math.pow(pauseU, 1.8) * 0.96
        : Math.pow(THREE.MathUtils.smoothstep(uBuild, 0.88, 1.0), 2.2) * (tier.impactDuration > 0 ? 0.35 : 0.95);
      this.volUniforms.uVisibility.value = 1.0;

      this.particleUniforms.uSkyMode.value = skyIn;
      this.particleUniforms.uRelicMode.value = 0;
      this.particleUniforms.uSyncPull.value = 0;
      this.particleUniforms.uActiveRatio.value = THREE.MathUtils.lerp(0.28, tier.particleRatio * 0.75, uBuild);
    } else {
      // =======================================================================
      // SHOT 3: HEROIC 3D BLENDER RELIC SPLASH SCREEN -> my.cora MINIMAL VAULT
      // =======================================================================
      if (!tl.ruptured) {
        tl.ruptured = true;
        if (tl.onRupture) tl.onRupture(tier);
      }
      const rt = t - tier.ruptureAt;
      const p = Math.min(1, rt / tier.ruptureDuration);
      const revealDelay = 2.05 + (tier.level - 1) * 0.16;

      // Initialize the huge gleaming 3D Blender Gold Medallion cleanly on the first frame of Shot 3!
      if (!tl.relicInitialized && root) {
        tl.relicInitialized = true;
        this._applyThemeMaterials(); // Restore true luxury metallic Gold / Theme PBR material!
        this._resetMedallionTransforms();
        root.visible = true;
        root.position.set(0, 0, 0);
        // Heroic close-up size filling ~54% of the cinema viewport height!
        const heroScale = THREE.MathUtils.clamp((window.innerWidth || 1200) / 1180, 0.62, 0.96);
        tl.heroScale = heroScale;
        root.scale.setScalar(heroScale * 0.82);
        root.rotation.set(0.08, -0.52, 0);
        // Apply subtle luxury rarity tint to the diagonal sunbeams behind the gold medallion
        const lastStage = tier.stages[tier.stages.length - 1];
        this._blendRarityColors(lastStage, 0.85);
      }

      // Silky golden-white sunrise bloom parts smoothly over the first 0.55s!
      this.volUniforms.uSkyAlpha.value = 0;
      this.volUniforms.uSunriseFlash.value = Math.exp(-rt * 4.4) * 1.02;

      // Sanctuary dark backdrop dissolves to 0 right as the my.cora Vault emerges cleanly!
      const sanctFade = 1 - THREE.MathUtils.smoothstep(rt, revealDelay * 0.58, revealDelay);
      this.volUniforms.uRelicAlpha.value = sanctFade;
      this.volUniforms.uSunbeams.value = Math.sin(Math.min(1, rt / (tier.ruptureDuration * 0.95)) * Math.PI) * tier.rayStrength * (0.45 + 0.55 * sanctFade);
      this.volUniforms.uVisibility.value = THREE.MathUtils.lerp(1.0, 0.24, Math.pow(p, 1.65));

      this.particleUniforms.uSkyMode.value = 0;
      this.particleUniforms.uRelicMode.value = 1.0;
      this.particleUniforms.uActiveRatio.value = tier.particleRatio;
      this.particleUniforms.uSettle.value = Math.max(0, (p - 0.55) / 0.45);

      // Smooth heroic slow-motion camera glide pulling gently back from the gleaming 3D relic
      this.camera.position.set(
        Math.sin(rt * 0.5) * 0.14,
        Math.cos(rt * 0.4) * 0.06,
        THREE.MathUtils.lerp(4.45, 5.25, Math.min(1, rt / 2.2)),
      );
      this.camera.lookAt(0, 0, 0);

      this.orbitLight.intensity = THREE.MathUtils.lerp(9.5, 5.0, Math.min(1, rt / 2.0));
      this.rimLight.intensity = THREE.MathUtils.lerp(7.5, 4.0, Math.min(1, rt / 2.0));

      if (root) {
        const unfold = 1 - Math.pow(1 - Math.min(1, rt / 1.45), 3);
        const fadeStart = revealDelay * 0.72;
        const fadeSpan = Math.max(0.35, revealDelay - fadeStart);
        const pieceOpacity = Math.max(0, 1 - Math.max(0, rt - fadeStart) / fadeSpan);
        root.visible = pieceOpacity > 0.01;
        root.position.set(0, Math.sin(rt * 1.2) * 0.04, 0);

        const baseHero = tl.heroScale || 0.86;
        root.scale.setScalar(baseHero * THREE.MathUtils.lerp(0.84, 1.02, unfold));
        // Slow, regal watch-commercial rotation catching warm studio light across the beveled ₿!
        root.rotation.y = THREE.MathUtils.lerp(-0.48, 0.22, Math.min(1, rt / 2.3)) + this.pointer.smoothX * 0.12;
        root.rotation.x = THREE.MathUtils.lerp(0.10, -0.04, unfold) + this.pointer.smoothY * 0.08;

        if (this.parts.innerRing) {
          this.parts.innerRing.rotation.z += dt * (0.85 * (1 - unfold * 0.55));
        }
        if (this.parts.outerRing) {
          this.parts.outerRing.rotation.z -= dt * (0.55 * (1 - unfold * 0.55));
        }

        // Haute-horlogerie mechanical bloom: 8 sculpted gold armor petals glide gracefully open!
        const bloomDist = unfold * (0.24 + tier.level * 0.075);
        for (let i = 0; i < this.parts.shards.length; i++) {
          const s = this.parts.shards[i];
          s.position.copy(s.userData.dir).multiplyScalar(bloomDist);
          s.rotation.z = unfold * 0.18 * (i % 2 ? 1 : -1);
        }

        for (const grp of [this.materials.primary, this.materials.core, this.materials.rim]) {
          for (const m of grp) {
            m.opacity = pieceOpacity;
            m.emissiveIntensity = Math.max(0, (1 - rt * 1.4) * 0.32);
          }
        }
      }

      if (!tl.revealed && rt >= revealDelay) {
        tl.revealed = true;
        this.canvas.classList.remove('is-climax');
        this.particleUniforms.uDark.value = this.isDark ? 1.0 : 0.0;
        this._syncParticleBlending();
        if (tl.onRevealStart) tl.onRevealStart();
      }

      if (t >= tier.totalDuration) {
        const done = tl.onComplete;
        this.setState('settled');
        if (done) done();
      }
    }
  }

  dispose() {
    this.disposed = true;
    this._stopLoop();
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    if (this.renderer) this.renderer.dispose();
  }
}
