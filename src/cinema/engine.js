import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/three/environments/RoomEnvironment.js';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import {
  PARTICLE_FRAGMENT,
  PARTICLE_VERTEX,
  VOLUMETRIC_FRAGMENT,
  VOLUMETRIC_VERTEX,
} from './shaders.js';

const THEME_MODE_MAP = {
  newyear: 0,
  christmas: 1,
  lunar: 2,
  birthday: 3,
  archival: 4,
};

// Carefully tuned PBR metal + volumetric shader palettes per Theme × Year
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

      // Procedural Studio Softbox PBR Environment Map (zero external HDRI fetch)
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = envTex;
      this.scene.environmentIntensity = 1.25;
      pmrem.dispose();

      // 3-Point Haute-Horlogerie Jewelry Lighting
      this.keyLight = new THREE.DirectionalLight(0xfff5e0, 2.8);
      this.keyLight.position.set(3.2, 3.8, 5.2);
      this.scene.add(this.keyLight);

      this.rimLight = new THREE.PointLight(0xbad6ff, 4.2, 18);
      this.rimLight.position.set(-3.8, -1.6, 2.8);
      this.scene.add(this.rimLight);

      this.orbitLight = new THREE.PointLight(0xffe1a0, 5.0, 16);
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
      uCrack: { value: 0 },
      uRupture: { value: 0 },
      uShock: { value: 0 },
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
    const count = 3400;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const burstDirs = new Float32Array(count * 3);
    const radii = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      seeds[i] = Math.random();
      radii[i] = 1.25 + Math.pow(Math.random(), 0.72) * 3.1;
      sizes[i] = 0.65 + Math.pow(Math.random(), 2.2) * 2.8;

      // Spherical + forward-biased 3D burst direction so particles fly past camera
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const bx = Math.sin(phi) * Math.cos(theta);
      const by = Math.sin(phi) * Math.sin(theta);
      const bz = Math.cos(phi) * 0.75 + 0.42; // Bias slightly toward viewer
      const len = Math.hypot(bx, by, bz) || 1;
      burstDirs[i * 3] = bx / len;
      burstDirs[i * 3 + 1] = by / len;
      burstDirs[i * 3 + 2] = bz / len;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aBurstDir', new THREE.BufferAttribute(burstDirs, 3));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.particleUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uCenterY: { value: 0 },
      uSyncPull: { value: 0 },
      uImplode: { value: 0 },
      uExplode: { value: 0 },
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
      () => {
        // Fallback: shaders & 3,400 GPU particles continue cleanly even if GLB fails to load.
      },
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
    }
    for (const m of this.materials.core) {
      m.color.set(pal.core);
      m.metalness = 0.88;
    }
    for (const m of this.materials.rim) {
      m.color.set(pal.rim);
      m.metalness = 1.0;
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
    // Exact fit: Blender medallion diameter including shards is 2.94 world units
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
      this.camera.position.set(0, 0, 5.6);
      this.volUniforms.uArmWave.value = 0;
      this.volUniforms.uCrack.value = 0;
      this.volUniforms.uRupture.value = 0;
      this.volUniforms.uShock.value = 0;
      this.volUniforms.uFlash.value = 0;
      this.volUniforms.uVisibility.value = 1;
      this.particleUniforms.uImplode.value = 0;
      this.particleUniforms.uExplode.value = 0;
      this.particleUniforms.uSettle.value = 0;
      this._startLoop();
    } else if (nextState === 'armed') {
      this.armShockTime = 0;
      this._startLoop();
    } else if (nextState === 'settled') {
      this.openTimeline = null;
      if (this.medallionRoot) this.medallionRoot.visible = false;
      this.volUniforms.uCharge.value = 0;
      this.volUniforms.uArmed.value = 0.25;
      this.volUniforms.uArmWave.value = 0;
      this.volUniforms.uCrack.value = 0;
      this.volUniforms.uRupture.value = 0;
      this.volUniforms.uShock.value = 0;
      this.volUniforms.uFlash.value = 0;
      this.volUniforms.uVisibility.value = 0.3;
      this.particleUniforms.uSyncPull.value = 0;
      this.particleUniforms.uImplode.value = 0;
      this.particleUniforms.uExplode.value = 0;
      this.particleUniforms.uSettle.value = 1;
      this._startLoop();
    }
  }

  /**
   * Runs the full 2.55s Luxury Cinema Open Sequence:
   *  - 0.00..0.58s : Camera dolly-zoom + medallion spin-up + Voronoi molten cracks + 3,400 particle implosion
   *  - 0.58..1.65s : 8 Blender VaultShards & rings shatter in 3D + Volumetric God-Rays + Prismatic Shockwave
   *  - 1.25s       : Fires onRevealStart() so my.cora Vault cards emerge seamlessly through the golden bloom
   *  - 2.55s       : Settles calmly into serene spatial atmosphere & fires onComplete()
   */
  playOpenSequence({ onRevealStart, onComplete } = {}) {
    if (!this.supported) {
      if (onRevealStart) onRevealStart();
      if (onComplete) onComplete();
      return;
    }
    this.state = 'opening';
    this.canvas.hidden = false;
    this.canvas.classList.add('is-climax');
    this.armShockTime = -1;

    this.openTimeline = {
      elapsed: 0,
      startY: this.medallionRoot ? this.medallionRoot.position.y : 0,
      startUvY: this.slotUvYOffset,
      startScale: this.medallionRoot ? this.medallionRoot.scale.x : this.slotScale,
      revealed: false,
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

    // Smooth pointer parallax damping
    this.pointer.smoothX += (this.pointer.x - this.pointer.smoothX) * Math.min(1, dt * 6);
    this.pointer.smoothY += (this.pointer.y - this.pointer.smoothY) * Math.min(1, dt * 6);

    // Subtle orbiting specular highlight light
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

      // Subtle razor-thin luxury specular ripple on arm lock-in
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

        // Vault shards click open subtly by +0.08 units showing the vault is armed & ready
        for (const s of this.parts.shards) {
          const target = s.userData.dir.clone().multiplyScalar(0.085);
          target.z = 0;
          s.position.lerp(target, Math.min(1, dt * 7));
        }
      }
      for (const m of this.materials.primary) m.roughness = 0.18;
      for (const m of this.materials.core) m.roughness = 0.30;
    } else if (this.state === 'opening' && this.openTimeline) {
      const tl = this.openTimeline;
      tl.elapsed += dt;
      const t = tl.elapsed;
      const ruptureT = 0.58;

      if (t < ruptureT) {
        // ACT III-A: Implosion, Dolly-Zoom, Micro-Tremor, Voronoi Molten Fracture
        const u = t / ruptureT; // 0 -> 1
        const easeIn = u * u * u;

        this.volUniforms.uCenterY.value = THREE.MathUtils.lerp(tl.startUvY, 0, Math.min(1, u * 1.4));
        this.particleUniforms.uCenterY.value = THREE.MathUtils.lerp(tl.startY, 0, Math.min(1, u * 1.4));
        this.volUniforms.uArmWave.value = 0;
        this.volUniforms.uCharge.value = 1.0 - u * 0.3;
        this.volUniforms.uCrack.value = Math.pow(u, 1.35);
        this.volUniforms.uRupture.value = 0;
        this.volUniforms.uShock.value = 0;
        this.volUniforms.uFlash.value = Math.pow(u, 4.5) * 0.65;
        this.volUniforms.uVisibility.value = 1.0;

        this.particleUniforms.uSyncPull.value = 0;
        this.particleUniforms.uImplode.value = u;
        this.particleUniforms.uExplode.value = 0;

        // Camera dolly push-in + subtle luxury tremor right before rupture
        const shake = Math.pow(u, 3.0) * 0.048;
        this.camera.position.set(
          (Math.random() - 0.5) * shake,
          (Math.random() - 0.5) * shake,
          THREE.MathUtils.lerp(5.6, 3.55, u * u),
        );

        this.orbitLight.intensity = 5.0 + easeIn * 22.0;

        if (root) {
          root.visible = true;
          root.position.y = THREE.MathUtils.lerp(tl.startY, 0, Math.min(1, u * 1.4));
          root.scale.setScalar(THREE.MathUtils.lerp(tl.startScale, scaleTarget * 1.48, u));
          root.rotation.y += dt * (2.5 + easeIn * 18.0);
          root.rotation.x = Math.sin(u * Math.PI) * 0.22;
          if (this.parts.innerRing) this.parts.innerRing.rotation.z += dt * (3.5 + easeIn * 14.0);
          if (this.parts.outerRing) this.parts.outerRing.rotation.z -= dt * (2.5 + easeIn * 11.0);
          // Clamp shards inward tightly before explosion
          for (const s of this.parts.shards) {
            s.position.multiplyScalar(0.88);
          }
        }
      } else {
        // ACT III-B & IV: THE RUPTURE -> 3D SHARD SHATTER + GOD-RAYS + PRISMATIC SHOCKWAVE -> SILK SETTLE
        const rt = t - ruptureT; // 0 -> ~1.97s
        const p = Math.min(1, rt / 1.95);
        const burstEase = 1 - Math.pow(1 - Math.min(1, rt / 1.25), 3);

        this.volUniforms.uCenterY.value = 0;
        this.particleUniforms.uCenterY.value = 0;
        this.volUniforms.uCrack.value = Math.max(0, 1 - rt * 3.8);
        this.volUniforms.uRupture.value = Math.sin(Math.min(1, rt / 1.55) * Math.PI) * 1.15;
        this.volUniforms.uShock.value = rt * 1.65;
        this.volUniforms.uFlash.value = Math.exp(-rt * 4.2) * 1.15;
        this.volUniforms.uVisibility.value = THREE.MathUtils.lerp(1.0, 0.26, Math.pow(p, 1.6));

        this.particleUniforms.uImplode.value = 0;
        this.particleUniforms.uExplode.value = Math.min(1, rt / 1.65);
        this.particleUniforms.uSettle.value = Math.max(0, (p - 0.55) / 0.45);

        // Camera glides smoothly back to serene rest
        const settleShake = Math.exp(-rt * 7.5) * 0.08;
        this.camera.position.set(
          (Math.random() - 0.5) * settleShake,
          (Math.random() - 0.5) * settleShake,
          THREE.MathUtils.lerp(3.55, 5.6, Math.min(1, rt / 1.15)),
        );
        this.orbitLight.intensity = THREE.MathUtils.lerp(24.0, 5.0, Math.min(1, rt / 1.2));

        // 3D Blender Medallion Shards & Rings EXPLODE outward in true 3D space,
        // dissolving cleanly before the minimal my.cora Vault emerges at t=1.22s
        if (root) {
          const pieceOpacity = Math.max(0, 1 - Math.max(0, rt - 0.26) / 0.34);
          root.visible = pieceOpacity > 0.01;
          root.position.y = 0;

          if (this.parts.coinCore && this.parts.btcEmblem) {
            const coinSpin = dt * (14.0 * Math.exp(-rt * 2.4));
            this.parts.coinCore.rotation.y += coinSpin;
            this.parts.btcEmblem.rotation.y += coinSpin;
            const coinScale = 1 + burstEase * 0.45;
            this.parts.coinCore.scale.setScalar(coinScale);
            this.parts.btcEmblem.scale.setScalar(coinScale);
            this.parts.coinCore.position.z = burstEase * 0.85;
            this.parts.btcEmblem.position.z = burstEase * 0.85;
          }

          if (this.parts.innerRing) {
            this.parts.innerRing.scale.setScalar(1 + burstEase * 2.4);
            this.parts.innerRing.rotation.x = burstEase * 1.4;
            this.parts.innerRing.rotation.z += dt * 8.0;
            this.parts.innerRing.position.z = burstEase * 1.9;
          }
          if (this.parts.outerRing) {
            this.parts.outerRing.scale.setScalar(1 + burstEase * 3.1);
            this.parts.outerRing.rotation.y = -burstEase * 1.2;
            this.parts.outerRing.rotation.z -= dt * 6.5;
            this.parts.outerRing.position.z = burstEase * 2.6;
          }

          for (const s of this.parts.shards) {
            const dist = burstEase * 6.2;
            s.position.copy(s.userData.dir).multiplyScalar(dist);
            s.rotation.x = s.userData.spin.x * burstEase;
            s.rotation.y = s.userData.spin.y * burstEase;
            s.rotation.z = s.userData.spin.z * burstEase;
          }

          for (const grp of [this.materials.primary, this.materials.core, this.materials.rim]) {
            for (const m of grp) m.opacity = pieceOpacity;
          }
        }

        // Reveal the serene minimal my.cora Vault right as the golden bloom softens
        if (!tl.revealed && t >= 1.22) {
          tl.revealed = true;
          this.canvas.classList.remove('is-climax');
          if (tl.onRevealStart) tl.onRevealStart();
        }

        if (t >= 2.55) {
          const done = tl.onComplete;
          this.setState('settled');
          if (done) done();
        }
      }
    } else if (this.state === 'settled') {
      // Quiet serene atmospheric backdrop behind my.cora minimal Vault
      this.volUniforms.uCenterY.value = 0;
      this.particleUniforms.uCenterY.value = 0;
      this.volUniforms.uVisibility.value = 0.24;
      this.volUniforms.uArmed.value = 0.22;
      this.particleUniforms.uSettle.value = 1.0;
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
