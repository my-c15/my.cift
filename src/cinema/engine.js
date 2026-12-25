import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/three/environments/RoomEnvironment.js';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import {
  PARTICLE_FRAGMENT,
  PARTICLE_VERTEX,
  VOLUMETRIC_FRAGMENT,
  VOLUMETRIC_VERTEX,
} from './shaders.js?v=20261225d';
import { resolveGiftTier } from './tiers.js?v=20261225d';

const THEME_MODE_MAP = {
  newyear: 0,
  christmas: 1,
  lunar: 2,
  birthday: 3,
  archival: 4,
};

// Tuned PBR metal + volumetric shader palettes per Theme × Year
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
      this.renderer.toneMappingExposure = 1.24;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
      this.camera.position.set(0, 0, 5.6);

      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = envTex;
      this.scene.environmentIntensity = 1.25;
      pmrem.dispose();

      // 3-Point Haute-Horlogerie Jewelry Lighting
      this.keyLight = new THREE.DirectionalLight(0xfff5e0, 2.8);
      this.keyLight.position.set(3.2, 3.8, 5.2);
      this.scene.add(this.keyLight);

      this.rimLight = new THREE.PointLight(0xbad6ff, 4.2, 20);
      this.rimLight.position.set(-3.8, -1.6, 2.8);
      this.scene.add(this.rimLight);

      this.orbitLight = new THREE.PointLight(0xffe1a0, 5.0, 20);
      this.orbitLight.position.set(2.4, -2.0, 3.4);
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
      uCenterY: { value: 0 },
      uDark: { value: 0 },
      uMode: { value: 0 },
      uCharge: { value: 0 },
      uArmed: { value: 0 },
      uArmWave: { value: 0 },
      uStagePulse: { value: 0 },
      uEnergy: { value: 0 },
      uSingularity: { value: 0 },
      uCrack: { value: 0 },
      uRupture: { value: 0 },
      uShock: { value: 0 },
      uShock2: { value: 0 },
      uShock3: { value: 0 },
      uFlash: { value: 0 },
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
    const count = 6000;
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
      sizes[i] = 0.65 + Math.pow(Math.random(), 2.15) * 2.9;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const bx = Math.sin(phi) * Math.cos(theta);
      const by = Math.sin(phi) * Math.sin(theta);
      const bz = Math.cos(phi) * 0.75 + 0.44;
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
      uCenterY: { value: 0 },
      uActiveRatio: { value: 0.34 },
      uSyncPull: { value: 0 },
      uImplode: { value: 0 },
      uSingularity: { value: 0 },
      uExplode: { value: 0 },
      uBurstPower: { value: 1.0 },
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
            obj.userData.dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0.35 + (idx % 2) * 0.22).normalize();
            obj.userData.spin = new THREE.Vector3(
              (idx % 2 ? 1 : -1) * 3.8,
              (idx % 3 ? -1 : 1) * 4.4,
              (idx % 2 ? -2.2 : 2.6),
            );
            this.parts.shards.push(obj);
          }
        });

        this.medallionRoot.add(root);
        this._applyThemeMaterials();
        this._updateSlotProjection();
        if (this.state === 'syncing' || this.state === 'armed') {
          this._resetMedallionTransforms();
        } else if (this.state === 'settled' || this.state === 'hidden') {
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
      m.emissive.set(pal.primary);
      m.emissiveIntensity = 0;
    }
    for (const m of this.materials.core) {
      m.color.set(pal.core);
      m.metalness = 0.88;
      m.emissive.set(pal.primary);
      m.emissiveIntensity = 0;
    }
    for (const m of this.materials.rim) {
      m.color.set(pal.rim);
      m.metalness = 1.0;
      m.emissive.set(pal.accent);
      m.emissiveIntensity = 0;
    }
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
    this.particleMat.blending = this.isDark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.particleMat.needsUpdate = true;
    this.renderer.toneMappingExposure = this.isDark ? 1.32 : 1.18;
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
    this.volUniforms.uArmWave.value = 0;
    this.volUniforms.uStagePulse.value = 0;
    this.volUniforms.uEnergy.value = 0;
    this.volUniforms.uSingularity.value = 0;
    this.volUniforms.uCrack.value = 0;
    this.volUniforms.uRupture.value = 0;
    this.volUniforms.uShock.value = 0;
    this.volUniforms.uShock2.value = 0;
    this.volUniforms.uShock3.value = 0;
    this.volUniforms.uFlash.value = 0;

    this.particleUniforms.uImplode.value = 0;
    this.particleUniforms.uSingularity.value = 0;
    this.particleUniforms.uExplode.value = 0;
    this.particleUniforms.uSettle.value = 0;
  }

  setState(nextState) {
    if (!this.supported) return;
    this.state = nextState;
    this.phaseTime = 0;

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
      this._updateSlotProjection();
      this._resetMedallionTransforms();
      this._resetClimaxUniforms();
      this.camera.position.set(0, 0, 5.6);
      this.volUniforms.uVisibility.value = 1;
      this.particleUniforms.uActiveRatio.value = 0.34;
      this._startLoop();
    } else if (nextState === 'armed') {
      this.armShockTime = 0;
      this.particleUniforms.uActiveRatio.value = 0.38;
      this._startLoop();
    } else if (nextState === 'settled') {
      this.openTimeline = null;
      if (this.medallionRoot) this.medallionRoot.visible = false;
      this._resetClimaxUniforms();
      this.volUniforms.uCharge.value = 0;
      this.volUniforms.uArmed.value = 0.25;
      this.volUniforms.uVisibility.value = 0.28;
      this.particleUniforms.uSyncPull.value = 0;
      this.particleUniforms.uSettle.value = 1;
      this.particleUniforms.uActiveRatio.value = 0.42;
      this._startLoop();
    }
  }

  /**
   * Plays a cumulative multi-stage buildup scaled strictly by the gift's recent-transaction tier:
   *  - Stage 1 .. N  : Each stage stacks a surge pulse, wider levitating 3D shards, denser GPU
   *                    vortex particles, deeper Voronoi cracks, faster gyroscopic rings, & dolly zoom.
   *  - Singularity   : Tier 4/5 pause briefly as shards & particles snap into a blinding nucleus.
   *  - Rupture       : Tier-scaled 1..3 prismatic shockwaves, cathedral god-rays, and 3D shatter!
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
    this.canvas.hidden = false;
    this.canvas.classList.add('is-climax');
    this.armShockTime = -1;
    this._resetClimaxUniforms();

    this.particleUniforms.uBurstPower.value = resolvedTier.power;

    this.openTimeline = {
      tier: resolvedTier,
      elapsed: 0,
      currentStage: -1,
      stagePulse: 0,
      ruptured: false,
      startY: this.medallionRoot ? this.medallionRoot.position.y : 0,
      startUvY: this.slotUvYOffset,
      startScale: this.medallionRoot ? this.medallionRoot.scale.x : this.slotScale,
      revealed: false,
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

    this.orbitLight.position.x = Math.cos(elapsedTotal * 0.7) * 3.0;
    this.orbitLight.position.y = Math.sin(elapsedTotal * 0.55) * 2.2;

    const root = this.medallionRoot;
    const scaleTarget = this.slotScale;

    if (this.state === 'syncing') {
      this._updateSlotProjection();
      const charge = Math.min(1, this.phaseTime / 1.05);
      this.volUniforms.uCenterY.value = this.slotUvYOffset;
      this.particleUniforms.uCenterY.value = this.slotYOffset;
      this.volUniforms.uCharge.value = 0.45 + 0.55 * charge;
      this.volUniforms.uArmed.value = 0.15;
      this.volUniforms.uVisibility.value = 0.92;
      this.particleUniforms.uSyncPull.value = 1.0;

      if (root) {
        root.visible = true;
        root.position.y += (this.slotYOffset - root.position.y) * Math.min(1, dt * 10);
        root.scale.setScalar(scaleTarget * (0.94 + 0.035 * Math.sin(elapsedTotal * 3.2)));
        root.rotation.y = Math.sin(elapsedTotal * 0.9) * 0.24 + this.pointer.smoothX * 0.22;
        root.rotation.x = Math.cos(elapsedTotal * 0.7) * 0.12 + this.pointer.smoothY * 0.18;

        if (this.parts.innerRing) this.parts.innerRing.rotation.z += dt * 1.45;
        if (this.parts.outerRing) this.parts.outerRing.rotation.z -= dt * 0.95;
        for (const s of this.parts.shards) {
          s.position.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, dt * 8));
        }
      }
      for (const m of this.materials.primary) m.roughness = 0.44;
      for (const m of this.materials.core) m.roughness = 0.52;
    } else if (this.state === 'armed') {
      this._updateSlotProjection();
      this.volUniforms.uCenterY.value = this.slotUvYOffset;
      this.particleUniforms.uCenterY.value = this.slotYOffset;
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
        root.position.y += ((this.slotYOffset + floatY) - root.position.y) * Math.min(1, dt * 8);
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
      this._stepOpening(dt, elapsedTotal, root, scaleTarget);
    } else if (this.state === 'settled') {
      this.volUniforms.uCenterY.value = 0;
      this.particleUniforms.uCenterY.value = 0;
      this.volUniforms.uVisibility.value = 0.24;
      this.volUniforms.uArmed.value = 0.22;
      this.particleUniforms.uSettle.value = 1.0;
    }
  }

  _stepOpening(dt, elapsedTotal, root, scaleTarget) {
    const tl = this.openTimeline;
    const tier = tl.tier;
    tl.elapsed += dt;
    const t = tl.elapsed;

    // Advance stage-up pulse ring
    if (tl.stagePulse > 0) {
      tl.stagePulse += dt * 2.15;
      if (tl.stagePulse > 1.38) tl.stagePulse = 0;
      this.volUniforms.uStagePulse.value = tl.stagePulse;
    }

    if (t < tier.buildDuration) {
      // -------------------------------------------------------------
      // PHASE A: CUMULATIVE ESCALATING TIER BUILD-UP (Stage 1 -> N)
      // -------------------------------------------------------------
      const u = t / tier.buildDuration; // 0 -> 1 across ALL earned stages
      const stageIdx = Math.min(tier.stages.length - 1, Math.floor(u * tier.stages.length));
      if (stageIdx > tl.currentStage) {
        tl.currentStage = stageIdx;
        tl.stagePulse = 0.01;
        this.volUniforms.uStagePulse.value = 0.01;
        if (tl.onStageChange) tl.onStageChange(tier.stages[stageIdx], tier);
      }

      // Smoothly accumulating tier intensity (scales from 0.2 up to tier.power!)
      const currentLevelFloat = 1 + u * (tier.level - 1);
      const accumRatio = (currentLevelFloat / 5) * 0.65 + u * (tier.level / 5) * 0.35;
      const energy = (0.22 + u * 0.78) * tier.power;

      this.volUniforms.uCenterY.value = THREE.MathUtils.lerp(tl.startUvY, 0, Math.min(1, u * 2.2));
      this.particleUniforms.uCenterY.value = THREE.MathUtils.lerp(tl.startY, 0, Math.min(1, u * 2.2));
      this.volUniforms.uArmWave.value = 0;
      this.volUniforms.uCharge.value = Math.max(0, 1.0 - u * 0.5);
      this.volUniforms.uEnergy.value = energy;
      this.volUniforms.uSingularity.value = 0;
      this.volUniforms.uRupture.value = 0;
      this.volUniforms.uShock.value = 0;
      this.volUniforms.uShock2.value = 0;
      this.volUniforms.uShock3.value = 0;
      this.volUniforms.uVisibility.value = 1.0;

      // Voronoi cracks accumulate smoothly: faint shimmer at Tier 1, intense molten web by Stage 3-5
      const crackCurve = tier.level === 1 ? Math.pow(u, 2.2) : Math.pow(u, 1.35);
      this.volUniforms.uCrack.value = crackCurve * tier.crackStrength;
      this.volUniforms.uFlash.value = Math.pow(u, 4.2) * (0.35 + tier.power * 0.25);

      // GPU particles progressively awaken as tiers stack!
      this.particleUniforms.uSyncPull.value = 0;
      this.particleUniforms.uActiveRatio.value = THREE.MathUtils.lerp(0.24, tier.particleRatio, Math.pow(u, 0.8));
      this.particleUniforms.uImplode.value = u * (0.75 + tier.level * 0.14);
      this.particleUniforms.uSingularity.value = 0;
      this.particleUniforms.uExplode.value = 0;

      // Camera dolly pushes closer with higher tiers + micro-tremor builds in upper stages
      const shake = Math.pow(u, 2.6) * (0.015 + tier.power * 0.032);
      this.camera.position.set(
        (Math.random() - 0.5) * shake,
        (Math.random() - 0.5) * shake,
        THREE.MathUtils.lerp(5.6, tier.cameraZoom, u * u),
      );
      this.orbitLight.intensity = 5.0 + Math.pow(u, 1.8) * (10.0 + tier.power * 14.0);
      this.rimLight.intensity = 4.2 + accumRatio * 14.0;

      if (root) {
        root.visible = true;
        root.position.y = THREE.MathUtils.lerp(tl.startY, 0, Math.min(1, u * 2.2));
        root.scale.setScalar(THREE.MathUtils.lerp(tl.startScale, scaleTarget * (1.18 + tier.level * 0.09), u));
        root.rotation.y += dt * (1.8 + Math.pow(u, 2.0) * (8.0 + tier.level * 3.4));
        root.rotation.x = Math.sin(u * Math.PI * (0.6 + tier.level * 0.25)) * (0.16 + tier.level * 0.04);

        // Gimbal rings accelerate & unlock 3D gyroscopic armillary precession at Stage 3+
        if (this.parts.innerRing) {
          this.parts.innerRing.rotation.z += dt * (2.6 + u * (5.5 + tier.level * 2.2));
          if (currentLevelFloat >= 2.2) {
            const gyro = (currentLevelFloat - 2.2) * 0.28;
            this.parts.innerRing.rotation.x = Math.sin(elapsedTotal * 3.2) * gyro;
          }
        }
        if (this.parts.outerRing) {
          this.parts.outerRing.rotation.z -= dt * (1.9 + u * (4.2 + tier.level * 1.8));
          if (currentLevelFloat >= 3.0) {
            const gyro = (currentLevelFloat - 3.0) * 0.25;
            this.parts.outerRing.rotation.y = Math.cos(elapsedTotal * 2.7) * gyro;
          }
        }

        // 8 Blender VaultShards bloom outward step-by-step with each unlocked stage, then tighten right at peak!
        const bloomStep = 0.08 + (tl.currentStage / 4) * 0.58;
        const flarePulse = tl.stagePulse > 0 ? Math.sin(Math.min(1, tl.stagePulse) * Math.PI) * 0.14 : 0;
        const preClamp = u > 0.88 ? THREE.MathUtils.smoothstep(u, 0.88, 1.0) : 0;
        const shardDist = (bloomStep + flarePulse) * (1 - preClamp * 0.72);
        for (let i = 0; i < this.parts.shards.length; i++) {
          const s = this.parts.shards[i];
          const target = s.userData.dir.clone().multiplyScalar(shardDist);
          target.z = Math.sin(elapsedTotal * 4.0 + i) * 0.08 * (tl.currentStage / 4);
          s.position.lerp(target, Math.min(1, dt * 10));
          s.rotation.z = shardDist * 0.35 * (i % 2 ? 1 : -1);
        }

        // Subtle molten emissive glow building inside the metal at Tier 3-5
        const emissive = Math.max(0, (currentLevelFloat - 1.8) / 3.2) * u * 0.65;
        for (const m of this.materials.rim) m.emissiveIntensity = emissive * 1.3;
        for (const m of this.materials.primary) m.emissiveIntensity = emissive * 0.6;
      }
    } else if (t < tier.ruptureAt && tier.singularityBeat > 0) {
      // -------------------------------------------------------------
      // PHASE B: BREATHLESS SINGULARITY FREEZE (Tier 4 & Tier 5 ONLY)
      // -------------------------------------------------------------
      const su = (t - tier.buildDuration) / tier.singularityBeat; // 0 -> 1
      this.volUniforms.uCenterY.value = 0;
      this.particleUniforms.uCenterY.value = 0;
      this.volUniforms.uSingularity.value = Math.pow(su, 0.75);
      this.volUniforms.uCrack.value = tier.crackStrength * (1 - su * 0.55);
      this.volUniforms.uEnergy.value = tier.power * (1.0 + su * 0.4);
      this.volUniforms.uFlash.value = Math.pow(su, 2.2) * 1.15;

      this.particleUniforms.uActiveRatio.value = tier.particleRatio;
      this.particleUniforms.uSingularity.value = su;

      this.camera.position.set(0, 0, THREE.MathUtils.lerp(tier.cameraZoom, tier.cameraZoom - 0.35, su));

      if (root) {
        root.visible = true;
        root.position.y = 0;
        root.scale.setScalar(scaleTarget * THREE.MathUtils.lerp(1.55, 0.78, su * su));
        root.rotation.y += dt * (22.0 * (1 - su * 0.65));
        for (const s of this.parts.shards) {
          s.position.multiplyScalar(0.75);
        }
        for (const m of this.materials.rim) m.emissiveIntensity = 1.4 + su * 1.6;
      }
    } else {
      // -------------------------------------------------------------
      // PHASE C: TIER-SCALED GRAND RUPTURE & SHARD SHATTER
      // -------------------------------------------------------------
      if (!tl.ruptured) {
        tl.ruptured = true;
        if (tl.onRupture) tl.onRupture(tier);
      }
      const rt = t - tier.ruptureAt;
      const p = Math.min(1, rt / tier.ruptureDuration);
      const burstEase = 1 - Math.pow(1 - Math.min(1, rt / (1.05 + tier.level * 0.12)), 3);

      this.volUniforms.uCenterY.value = 0;
      this.particleUniforms.uCenterY.value = 0;
      this.volUniforms.uSingularity.value = 0;
      this.volUniforms.uEnergy.value = Math.max(0, tier.power * (1 - rt * 2.2));
      this.volUniforms.uCrack.value = Math.max(0, tier.crackStrength * (1 - rt * 3.8));
      this.volUniforms.uRupture.value = Math.sin(Math.min(1, rt / (1.35 + tier.level * 0.18)) * Math.PI) * tier.rayStrength;

      // 1, 2, or 3 staggered prismatic gravitational shockwaves depending on tier!
      this.volUniforms.uShock.value = rt * (1.45 + tier.power * 0.25);
      this.volUniforms.uShock2.value = tier.shockwaves >= 2 && rt > 0.14 ? (rt - 0.14) * 1.55 : 0;
      this.volUniforms.uShock3.value = tier.shockwaves >= 3 && rt > 0.28 ? (rt - 0.28) * 1.50 : 0;

      this.volUniforms.uFlash.value = Math.exp(-rt * 3.9) * (0.75 + tier.power * 0.42);
      this.volUniforms.uVisibility.value = THREE.MathUtils.lerp(1.0, 0.26, Math.pow(p, 1.55));

      this.particleUniforms.uActiveRatio.value = tier.particleRatio;
      this.particleUniforms.uImplode.value = 0;
      this.particleUniforms.uSingularity.value = 0;
      this.particleUniforms.uExplode.value = Math.min(1, rt / (1.45 + tier.level * 0.15));
      this.particleUniforms.uSettle.value = Math.max(0, (p - 0.55) / 0.45);

      const settleShake = Math.exp(-rt * 6.8) * (0.04 + tier.power * 0.065);
      this.camera.position.set(
        (Math.random() - 0.5) * settleShake,
        (Math.random() - 0.5) * settleShake,
        THREE.MathUtils.lerp(tier.cameraZoom, 5.6, Math.min(1, rt / 1.25)),
      );
      this.orbitLight.intensity = THREE.MathUtils.lerp(14 + tier.power * 14, 5.0, Math.min(1, rt / 1.2));
      this.rimLight.intensity = THREE.MathUtils.lerp(12 + tier.power * 8, 4.2, Math.min(1, rt / 1.2));

      // Dissolve 3D pieces cleanly right before the minimal my.cora Vault cards emerge
      const revealDelay = 0.62 + (tier.level - 1) * 0.065;
      if (root) {
        const fadeStart = revealDelay * 0.44;
        const fadeSpan = Math.max(0.24, revealDelay - fadeStart - 0.02);
        const pieceOpacity = Math.max(0, 1 - Math.max(0, rt - fadeStart) / fadeSpan);
        root.visible = pieceOpacity > 0.01;
        root.position.y = 0;

        const shScale = tier.shatterScale;
        if (this.parts.coinCore && this.parts.btcEmblem) {
          const coinSpin = dt * ((10 + tier.level * 3.5) * Math.exp(-rt * 2.2));
          this.parts.coinCore.rotation.y += coinSpin;
          this.parts.btcEmblem.rotation.y += coinSpin;
          const coinScale = 1 + burstEase * (0.32 * shScale);
          this.parts.coinCore.scale.setScalar(coinScale);
          this.parts.btcEmblem.scale.setScalar(coinScale);
          this.parts.coinCore.position.z = burstEase * (0.75 * shScale);
          this.parts.btcEmblem.position.z = burstEase * (0.75 * shScale);
        }

        if (this.parts.innerRing) {
          this.parts.innerRing.scale.setScalar(1 + burstEase * (2.0 * shScale));
          this.parts.innerRing.rotation.x = burstEase * (1.25 * shScale);
          this.parts.innerRing.rotation.z += dt * (6.5 + tier.level * 1.6);
          this.parts.innerRing.position.z = burstEase * (1.75 * shScale);
        }
        if (this.parts.outerRing) {
          this.parts.outerRing.scale.setScalar(1 + burstEase * (2.6 * shScale));
          this.parts.outerRing.rotation.y = -burstEase * (1.1 * shScale);
          this.parts.outerRing.rotation.z -= dt * (5.2 + tier.level * 1.4);
          this.parts.outerRing.position.z = burstEase * (2.35 * shScale);
        }

        for (const s of this.parts.shards) {
          const dist = burstEase * (4.8 * shScale);
          s.position.copy(s.userData.dir).multiplyScalar(dist);
          s.rotation.x = s.userData.spin.x * burstEase * shScale;
          s.rotation.y = s.userData.spin.y * burstEase * shScale;
          s.rotation.z = s.userData.spin.z * burstEase * shScale;
        }

        for (const grp of [this.materials.primary, this.materials.core, this.materials.rim]) {
          for (const m of grp) {
            m.opacity = pieceOpacity;
            m.emissiveIntensity = Math.max(0, (1 - rt * 2.4) * tier.power * 0.8);
          }
        }
      }

      if (!tl.revealed && rt >= revealDelay) {
        tl.revealed = true;
        this.canvas.classList.remove('is-climax');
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
