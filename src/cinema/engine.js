import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/three/environments/RoomEnvironment.js';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import {
  COMET_TAIL_FRAGMENT,
  COMET_TAIL_VERTEX,
  PARTICLE_FRAGMENT,
  PARTICLE_VERTEX,
  VOLUMETRIC_FRAGMENT,
  VOLUMETRIC_VERTEX,
  WARP_STREAK_FRAGMENT,
  WARP_STREAK_VERTEX,
} from './shaders.js?v=20261225f';
import { resolveGiftTier } from './tiers.js?v=20261225f';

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

const TRAIL_SEGMENTS = 84;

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
    this._tmpProj = new THREE.Vector3();
    this._trailHistory = Array.from({ length: TRAIL_SEGMENTS }, () => new THREE.Vector3());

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
      this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
      this.camera.position.set(0, 0, 5.6);

      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = envTex;
      this.scene.environmentIntensity = 1.25;
      pmrem.dispose();

      this.keyLight = new THREE.DirectionalLight(0xfff5e0, 2.8);
      this.keyLight.position.set(3.2, 3.8, 5.2);
      this.scene.add(this.keyLight);

      this.rimLight = new THREE.PointLight(0xbad6ff, 4.2, 24);
      this.rimLight.position.set(-3.8, -1.6, 2.8);
      this.scene.add(this.rimLight);

      this.orbitLight = new THREE.PointLight(0xffe1a0, 5.0, 24);
      this.orbitLight.position.set(2.4, -2.0, 3.4);
      this.scene.add(this.orbitLight);

      this._buildVolumetricPlane();
      this._buildCometTrail();
      this._buildWarpStreaks();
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
      uCutscene: { value: 0 },
      uCharge: { value: 0 },
      uArmed: { value: 0 },
      uArmWave: { value: 0 },
      uStagePulse: { value: 0 },
      uEnergy: { value: 0 },
      uAstrolabe: { value: 0 },
      uTierLevel: { value: 1 },
      uAnamorphic: { value: 0 },
      uPillar: { value: 0 },
      uPrismatic: { value: 0 },
      uImpactFrame: { value: 0 },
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

  _buildCometTrail() {
    // 56-segment glowing 3D tapered comet ribbon trailing behind the Genshin shooting-star arc!
    const vertCount = TRAIL_SEGMENTS * 2;
    const positions = new Float32Array(vertCount * 3);
    const progresses = new Float32Array(vertCount);
    const sides = new Float32Array(vertCount);
    const indices = [];

    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const p = i / (TRAIL_SEGMENTS - 1);
      progresses[i * 2] = p;
      progresses[i * 2 + 1] = p;
      sides[i * 2] = -1;
      sides[i * 2 + 1] = 1;
      if (i < TRAIL_SEGMENTS - 1) {
        const a = i * 2;
        const b = i * 2 + 1;
        const c = (i + 1) * 2;
        const d = (i + 1) * 2 + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aProgress', new THREE.BufferAttribute(progresses, 1));
    geo.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
    geo.setIndex(indices);

    this.trailUniforms = {
      uColPrimary: { value: new THREE.Color('#52b4ff') },
      uColAccent: { value: new THREE.Color('#d6f0ff') },
      uPrismatic: { value: 0 },
      uTailAlpha: { value: 0 },
      uTime: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: COMET_TAIL_VERTEX,
      fragmentShader: COMET_TAIL_FRAGMENT,
      uniforms: this.trailUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    this.cometTrail = new THREE.Mesh(geo, mat);
    this.cometTrail.frustumCulled = false;
    this.cometTrail.renderOrder = 3;
    this.scene.add(this.cometTrail);
  }

  _resetTrailHistory(pos) {
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      this._trailHistory[i].copy(pos);
    }
    this._updateCometTrailGeometry(0.18);
  }

  _pushTrailPosition(pos, halfWidth) {
    for (let i = TRAIL_SEGMENTS - 1; i > 0; i--) {
      this._trailHistory[i].copy(this._trailHistory[i - 1]);
    }
    this._trailHistory[0].copy(pos);
    this._updateCometTrailGeometry(halfWidth);
  }

  _updateCometTrailGeometry(baseHalfWidth) {
    const posAttr = this.cometTrail.geometry.attributes.position;
    const arr = posAttr.array;
    const tangent = new THREE.Vector3();
    const viewDir = new THREE.Vector3();
    const perp = new THREE.Vector3();

    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const curr = this._trailHistory[i];
      const next = this._trailHistory[Math.min(TRAIL_SEGMENTS - 1, i + 1)];
      const prev = this._trailHistory[Math.max(0, i - 1)];
      tangent.subVectors(prev, next);
      if (tangent.lengthSq() < 1e-6) tangent.set(1, 0.35, 0);
      tangent.normalize();

      viewDir.subVectors(this.camera.position, curr).normalize();
      perp.crossVectors(tangent, viewDir);
      if (perp.lengthSq() < 1e-6) perp.set(0, 1, 0);
      perp.normalize();

      const frac = i / (TRAIL_SEGMENTS - 1);
      const w = baseHalfWidth * Math.pow(1 - frac, 0.72);
      const idx = i * 6;
      arr[idx] = curr.x - perp.x * w;
      arr[idx + 1] = curr.y - perp.y * w;
      arr[idx + 2] = curr.z - perp.z * w;
      arr[idx + 3] = curr.x + perp.x * w;
      arr[idx + 4] = curr.y + perp.y * w;
      arr[idx + 5] = curr.z + perp.z * w;
    }
    posAttr.needsUpdate = true;
  }

  _buildWarpStreaks() {
    const streakCount = 900;
    const vertCount = streakCount * 2;
    const positions = new Float32Array(vertCount * 3);
    const seeds = new Float32Array(vertCount);
    const angles = new Float32Array(vertCount);
    const radii = new Float32Array(vertCount);
    const ends = new Float32Array(vertCount);

    for (let i = 0; i < streakCount; i++) {
      const seed = Math.random();
      const ang = Math.random() * Math.PI * 2;
      const rad = 1.55 + Math.pow(Math.random(), 0.65) * 6.5;
      for (let k = 0; k < 2; k++) {
        const vi = i * 2 + k;
        seeds[vi] = seed;
        angles[vi] = ang;
        radii[vi] = rad;
        ends[vi] = k;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));

    this.warpUniforms = {
      uTime: { value: 0 },
      uWarpSpeed: { value: 0.7 },
      uWarpAlpha: { value: 0 },
      uImpactFrame: { value: 0 },
      uPrismatic: { value: 0 },
      uColPrimary: { value: new THREE.Color('#52b4ff') },
      uColAccent: { value: new THREE.Color('#d6f0ff') },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: WARP_STREAK_VERTEX,
      fragmentShader: WARP_STREAK_FRAGMENT,
      uniforms: this.warpUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.warpLines = new THREE.LineSegments(geo, mat);
    this.warpLines.frustumCulled = false;
    this.warpLines.renderOrder = 2;
    this.scene.add(this.warpLines);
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
      uCenter3D: { value: new THREE.Vector3(0, 0, 0) },
      uActiveRatio: { value: 0.34 },
      uSyncPull: { value: 0 },
      uImplode: { value: 0 },
      uSingularity: { value: 0 },
      uExplode: { value: 0 },
      uBurstPower: { value: 1.0 },
      uSettle: { value: 0 },
      uMode: { value: 0 },
      uDark: { value: 0 },
      uPrismatic: { value: 0 },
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
              (idx % 2 ? 1 : -1) * 3.2,
              (idx % 3 ? -1 : 1) * 3.6,
              (idx % 2 ? -1.8 : 2.1),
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
    this.particleUniforms.uPrismatic.value = 0;

    this.warpUniforms.uColPrimary.value.set(pal.primary);
    this.warpUniforms.uColAccent.value.set(pal.accent);
    this.warpUniforms.uPrismatic.value = 0;

    this.trailUniforms.uColPrimary.value.set(pal.primary);
    this.trailUniforms.uColAccent.value.set(pal.accent);
    this.trailUniforms.uPrismatic.value = 0;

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

  _blendGachaRarityColors(stage, lerpAlpha) {
    this._tmpColorPrim.set(stage.colorPrimary);
    this._tmpColorAcc.set(stage.colorAccent);
    this._tmpColorDeep.set(stage.colorDeep);
    this._tmpColorMetal.set(stage.colorMetal);

    this.volUniforms.uColPrimary.value.lerp(this._tmpColorPrim, lerpAlpha);
    this.volUniforms.uColAccent.value.lerp(this._tmpColorAcc, lerpAlpha);
    this.volUniforms.uColDeep.value.lerp(this._tmpColorDeep, lerpAlpha);

    this.particleUniforms.uColPrimary.value.lerp(this._tmpColorPrim, lerpAlpha);
    this.particleUniforms.uColAccent.value.lerp(this._tmpColorAcc, lerpAlpha);
    this.warpUniforms.uColPrimary.value.lerp(this._tmpColorPrim, lerpAlpha);
    this.warpUniforms.uColAccent.value.lerp(this._tmpColorAcc, lerpAlpha);
    this.trailUniforms.uColPrimary.value.lerp(this._tmpColorPrim, lerpAlpha);
    this.trailUniforms.uColAccent.value.lerp(this._tmpColorAcc, lerpAlpha);

    this.orbitLight.color.lerp(this._tmpColorAcc, lerpAlpha);
    this.rimLight.color.lerp(this._tmpColorPrim, lerpAlpha);

    for (const m of this.materials.primary) {
      m.color.lerp(this._tmpColorMetal, lerpAlpha);
      m.emissive.lerp(this._tmpColorPrim, lerpAlpha);
    }
    for (const m of this.materials.rim) {
      m.emissive.lerp(this._tmpColorAcc, lerpAlpha);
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
    this._syncParticleBlending();
    this.renderer.toneMappingExposure = this.isDark ? 1.32 : 1.18;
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
    this.volUniforms.uCutscene.value = 0;
    this.volUniforms.uCenter.value.set(0, 0);
    this.volUniforms.uArmWave.value = 0;
    this.volUniforms.uStagePulse.value = 0;
    this.volUniforms.uEnergy.value = 0;
    this.volUniforms.uAstrolabe.value = 0;
    this.volUniforms.uTierLevel.value = 1;
    this.volUniforms.uAnamorphic.value = 0;
    this.volUniforms.uPillar.value = 0;
    this.volUniforms.uPrismatic.value = 0;
    this.volUniforms.uImpactFrame.value = 0;
    this.volUniforms.uCrack.value = 0;
    this.volUniforms.uRupture.value = 0;
    this.volUniforms.uShock.value = 0;
    this.volUniforms.uShock2.value = 0;
    this.volUniforms.uShock3.value = 0;
    this.volUniforms.uFlash.value = 0;

    this.trailUniforms.uTailAlpha.value = 0;
    this.trailUniforms.uPrismatic.value = 0;

    this.warpUniforms.uWarpAlpha.value = 0;
    this.warpUniforms.uWarpSpeed.value = 0.7;
    this.warpUniforms.uImpactFrame.value = 0;
    this.warpUniforms.uPrismatic.value = 0;

    this.particleUniforms.uCenter3D.value.set(0, 0, 0);
    this.particleUniforms.uImplode.value = 0;
    this.particleUniforms.uSingularity.value = 0;
    this.particleUniforms.uExplode.value = 0;
    this.particleUniforms.uSettle.value = 0;
    this.particleUniforms.uPrismatic.value = 0;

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
      this.particleUniforms.uActiveRatio.value = 0.34;
      this._startLoop();
    } else if (nextState === 'armed') {
      this.armShockTime = 0;
      this.particleUniforms.uActiveRatio.value = 0.38;
      this._startLoop();
    } else if (nextState === 'settled') {
      this.openTimeline = null;
      if (this.medallionRoot) this.medallionRoot.visible = false;
      this._applyThemeMaterials();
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
   * Directs an unhurried, suspenseful Genshin-style Gacha Cutscene:
   *  - Act I  : Slow shooting-star meteor glides gracefully across the starry twilight sky with a 3D comet tail.
   *  - Act II : Heart-stopping slow rarity color mutations (Sapphire -> Amethyst -> 5★ Gold -> Solar -> 6★ Prismatic)
   *             as the comet curves downward toward center and blooms into the sculpted 3D medallion + Astrolabe.
   *  - Act III: Breathless Anime Impact Frame silence (Tier 3/4/5) -> slow-mo symphonic detonation & Vault reveal.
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

    this.particleUniforms.uBurstPower.value = resolvedTier.power;
    this.particleUniforms.uDark.value = 1.0;

    // Seed the shooting star high in the upper-right cosmic sky for the slow Genshin meteor arc!
    const arcStart = new THREE.Vector3(3.1, 1.85, -11.5);
    this._resetTrailHistory(arcStart);

    this.openTimeline = {
      tier: resolvedTier,
      elapsed: 0,
      currentStage: -1,
      stagePulse: 0,
      anamorphicFlash: 0,
      camRollTarget: 0,
      ruptured: false,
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
    this.warpUniforms.uTime.value = elapsedTotal;
    this.trailUniforms.uTime.value = elapsedTotal;
    this.particleUniforms.uTime.value = elapsedTotal;

    this.pointer.smoothX += (this.pointer.x - this.pointer.smoothX) * Math.min(1, dt * 6);
    this.pointer.smoothY += (this.pointer.y - this.pointer.smoothY) * Math.min(1, dt * 6);

    this.orbitLight.position.x = Math.cos(elapsedTotal * 0.65) * 3.0;
    this.orbitLight.position.y = Math.sin(elapsedTotal * 0.5) * 2.2;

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
      for (const m of this.materials.primary) m.roughness = 0.44;
      for (const m of this.materials.core) m.roughness = 0.52;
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
      this._stepOpening(dt, elapsedTotal, root, scaleTarget);
    } else if (this.state === 'settled') {
      this.volUniforms.uCenter.value.set(0, 0);
      this.particleUniforms.uCenter3D.value.set(0, 0, 0);
      this.volUniforms.uVisibility.value = 0.24;
      this.volUniforms.uArmed.value = 0.22;
      this.particleUniforms.uSettle.value = 1.0;
    }
  }

  _evalMeteorArc(u) {
    // Graceful Genshin-style shooting star trajectory:
    // High upper-right distant night sky -> sweeping left-high arc -> heroic plunge dead-center!
    const p0 = new THREE.Vector3(3.1, 1.85, -11.5);
    const p1 = new THREE.Vector3(0.45, 1.45, -7.2);
    const p2 = new THREE.Vector3(-1.05, 0.42, -2.4);
    const p3 = new THREE.Vector3(0.0, 0.0, 0.0);

    // Smooth ease-in-out so the meteor glides slowly in the sky before arriving gracefully at center
    const s = u < 0.72 ? (u / 0.72) : 1.0;
    const e = s * s * (3 - 2 * s);
    const inv = 1 - e;

    const out = new THREE.Vector3()
      .addScaledVector(p0, inv * inv * inv)
      .addScaledVector(p1, 3 * inv * inv * e)
      .addScaledVector(p2, 3 * inv * e * e)
      .addScaledVector(p3, e * e * e);
    return out;
  }

  _stepOpening(dt, elapsedTotal, root, scaleTarget) {
    const tl = this.openTimeline;
    const tier = tl.tier;
    tl.elapsed += dt;
    const t = tl.elapsed;

    // Gentle, unhurried stage-up ripple and flare decay
    if (tl.stagePulse > 0) {
      tl.stagePulse += dt * 1.35;
      if (tl.stagePulse > 1.38) tl.stagePulse = 0;
      this.volUniforms.uStagePulse.value = tl.stagePulse;
    }
    tl.anamorphicFlash = Math.max(0, tl.anamorphicFlash - dt * 1.45);

    if (t < tier.buildDuration) {
      // -------------------------------------------------------------
      // ACT I & II: SLOW GENSHIN SHOOTING-STAR ARC + COLOR MUTATIONS
      // -------------------------------------------------------------
      const u = t / tier.buildDuration;
      let stageIdx = 0;
      for (let i = 0; i < tier.stages.length; i++) {
        if (t >= tier.stages[i].startAt) stageIdx = i;
      }
      const activeStage = tier.stages[stageIdx];

      if (stageIdx > tl.currentStage) {
        tl.currentStage = stageIdx;
        tl.stagePulse = 0.01;
        // Majestic anamorphic flash on every rarity color-shift!
        tl.anamorphicFlash = stageIdx === 0 ? 0.65 : (0.95 + stageIdx * 0.22);
        tl.camRollTarget = stageIdx === 0 ? 0 : (stageIdx % 2 ? 0.055 : -0.055) * (0.65 + stageIdx * 0.12);
        this.volUniforms.uStagePulse.value = 0.01;
        if (tl.onStageChange) tl.onStageChange(activeStage, tier);
      }

      // Smooth velvety color mutation across sky, comet tail, medallion, and particles
      const colorLerp = Math.min(1, dt * 4.5);
      this._blendGachaRarityColors(activeStage, colorLerp);

      const currentLevelFloat = 1 + u * (tier.level - 1);
      const arrival = THREE.MathUtils.smoothstep(u, 0.35, 0.85); // 0 in distant sky -> 1 centered close-up
      const energy = (0.20 + u * 0.80) * tier.power;
      const prismTarget = activeStage.prismatic || 0;

      // Compute 3D meteor position along the slow Genshin sky curve
      const meteorPos = this._evalMeteorArc(u);
      const tailAlpha = Math.min(1, t / 0.45) * (1 - THREE.MathUtils.smoothstep(u, 0.72, 0.96));
      this.trailUniforms.uTailAlpha.value = tailAlpha * (0.72 + Math.min(u, 0.7) * 0.45);
      this.trailUniforms.uPrismatic.value = this.volUniforms.uPrismatic.value;
      this._pushTrailPosition(meteorPos, 0.26 + currentLevelFloat * 0.065);

      // Project meteorPos into UV offset so halo/flare/Astrolabe track the comet across the sky!
      this.camera.updateMatrixWorld();
      this._tmpProj.copy(meteorPos).project(this.camera);
      const uvOffsetX = this._tmpProj.x * 0.5;
      const uvOffsetY = this._tmpProj.y * 0.5;

      const skyIn = Math.min(1, t / 0.26);
      this.volUniforms.uCutscene.value = skyIn;
      this.volUniforms.uCenter.value.set(uvOffsetX, uvOffsetY);
      this.particleUniforms.uCenter3D.value.copy(meteorPos);
      this.volUniforms.uArmWave.value = 0;
      this.volUniforms.uCharge.value = 0;
      this.volUniforms.uEnergy.value = energy * (0.45 + 0.55 * arrival);
      // Sacred Astrolabe emerges majestically once the meteor approaches center
      this.volUniforms.uAstrolabe.value = arrival * (0.55 + currentLevelFloat * 0.14);
      this.volUniforms.uTierLevel.value = currentLevelFloat;
      this.volUniforms.uAnamorphic.value = tl.anamorphicFlash + Math.pow(u, 2.2) * (0.32 + tier.level * 0.10);
      this.volUniforms.uPillar.value = currentLevelFloat >= 2.2
        ? Math.min(1.4, ((currentLevelFloat - 2.2) / 2.8) * arrival * 1.15 + tl.anamorphicFlash * 0.28)
        : 0;
      this.volUniforms.uPrismatic.value += (prismTarget - this.volUniforms.uPrismatic.value) * Math.min(1, dt * 4.5);
      this.volUniforms.uImpactFrame.value = 0;
      this.volUniforms.uRupture.value = 0;
      this.volUniforms.uShock.value = 0;
      this.volUniforms.uShock2.value = 0;
      this.volUniforms.uShock3.value = 0;
      this.volUniforms.uVisibility.value = 1.0;

      // Voronoi cracks only build gently during the final descent phase
      const crackCurve = Math.pow(THREE.MathUtils.smoothstep(u, 0.35, 1.0), 1.5);
      this.volUniforms.uCrack.value = crackCurve * tier.crackStrength;
      this.volUniforms.uFlash.value = Math.max(tl.anamorphicFlash * 0.16, Math.pow(u, 5.0) * (0.14 + tier.power * 0.12));

      // Gentle drifting star-streaks accelerating smoothly only as meteor plunges closer
      this.warpUniforms.uWarpAlpha.value = skyIn * (0.28 + arrival * 0.58);
      this.warpUniforms.uWarpSpeed.value = THREE.MathUtils.lerp(0.45, tier.warpSpeed, u * u);
      this.warpUniforms.uImpactFrame.value = 0;
      this.warpUniforms.uPrismatic.value = this.volUniforms.uPrismatic.value;

      this.particleUniforms.uSyncPull.value = 0;
      this.particleUniforms.uActiveRatio.value = THREE.MathUtils.lerp(0.28, tier.particleRatio, Math.pow(u, 0.85));
      this.particleUniforms.uImplode.value = arrival * (0.55 + tier.level * 0.14);
      this.particleUniforms.uSingularity.value = 0;
      this.particleUniforms.uExplode.value = 0;
      this.particleUniforms.uPrismatic.value = this.volUniforms.uPrismatic.value;

      // Slow, sweeping cinema camera gently tracking the meteor arc before gliding in close!
      const shake = Math.pow(THREE.MathUtils.smoothstep(u, 0.65, 1.0), 2.2) * (0.01 + tier.power * 0.025);
      const camX = THREE.MathUtils.lerp(0.45, 0, arrival) + (Math.random() - 0.5) * shake;
      const camY = THREE.MathUtils.lerp(-0.22, 0, arrival) + (Math.random() - 0.5) * shake;
      const camZ = THREE.MathUtils.lerp(6.2, tier.cameraZoom, arrival * arrival);
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(meteorPos.x * 0.25, meteorPos.y * 0.25, meteorPos.z * 0.18);
      this.camera.rotation.z += (tl.camRollTarget * arrival - this.camera.rotation.z) * Math.min(1, dt * 3.5);

      this.orbitLight.intensity = 5.5 + Math.pow(u, 1.8) * (10.0 + tier.power * 12.0) + tl.anamorphicFlash * 6.0;
      this.rimLight.intensity = 4.5 + u * 13.0;

      if (root) {
        root.visible = true;
        root.position.copy(meteorPos);
        // Starts small & glowing like a shooting star in the sky, swells majestically on arrival!
        const cometScale = THREE.MathUtils.lerp(scaleTarget * 0.42, scaleTarget * (1.18 + tier.level * 0.09), arrival);
        root.scale.setScalar(cometScale);
        // Calm, majestic rotation accelerating gracefully near climax (never frantic!)
        root.rotation.y += dt * (1.1 + Math.pow(u, 2.2) * (4.8 + tier.level * 1.8));
        root.rotation.x = Math.sin(u * Math.PI * 1.1) * 0.22;

        if (this.parts.innerRing) {
          this.parts.innerRing.rotation.z += dt * (1.2 + u * (3.2 + tier.level * 1.2));
          if (currentLevelFloat >= 2.0) {
            this.parts.innerRing.rotation.x = Math.sin(elapsedTotal * 1.8) * (currentLevelFloat - 2.0) * 0.28 * arrival;
          }
        }
        if (this.parts.outerRing) {
          this.parts.outerRing.rotation.z -= dt * (0.9 + u * (2.4 + tier.level * 0.95));
          if (currentLevelFloat >= 2.8) {
            this.parts.outerRing.rotation.y = Math.cos(elapsedTotal * 1.5) * (currentLevelFloat - 2.8) * 0.24 * arrival;
          }
        }

        const bloomStep = (0.06 + (tl.currentStage / 4) * 0.56) * arrival;
        const preClamp = u > 0.91 ? THREE.MathUtils.smoothstep(u, 0.91, 1.0) : 0;
        const shardDist = bloomStep * (1 - preClamp * 0.78);
        for (let i = 0; i < this.parts.shards.length; i++) {
          const s = this.parts.shards[i];
          const target = s.userData.dir.clone().multiplyScalar(shardDist);
          target.z = Math.sin(elapsedTotal * 2.4 + i) * 0.08 * arrival;
          s.position.lerp(target, Math.min(1, dt * 6));
          s.rotation.z = shardDist * 0.32 * (i % 2 ? 1 : -1);
        }

        const emissive = (0.28 + u * 0.58) * (0.5 + tl.currentStage * 0.2);
        for (const m of this.materials.rim) m.emissiveIntensity = emissive * 1.4;
        for (const m of this.materials.primary) m.emissiveIntensity = emissive * 0.65;
      }
    } else if (t < tier.ruptureAt && tier.impactDuration > 0) {
      // -------------------------------------------------------------
      // ACT III-A: BREATHLESS ANIME IMPACT FRAME SILENCE (Tier 3/4/5!)
      // -------------------------------------------------------------
      const iu = (t - tier.buildDuration) / tier.impactDuration;
      this.volUniforms.uCutscene.value = 1.0;
      this.volUniforms.uCenter.value.set(0, 0);
      this.particleUniforms.uCenter3D.value.set(0, 0, 0);
      this.trailUniforms.uTailAlpha.value = 0;
      this.volUniforms.uImpactFrame.value = Math.sin(Math.min(1, iu) * Math.PI * 0.85 + 0.2);
      this.volUniforms.uAstrolabe.value = 1.2;
      this.volUniforms.uAnamorphic.value = 1.8;
      this.volUniforms.uPillar.value = 1.6;
      this.volUniforms.uCrack.value = tier.crackStrength * (1 - iu * 0.45);
      this.volUniforms.uFlash.value = Math.pow(iu, 2.2) * 1.15;

      this.warpUniforms.uWarpAlpha.value = 0.75;
      this.warpUniforms.uImpactFrame.value = 1.0;
      this.particleUniforms.uActiveRatio.value = tier.particleRatio;
      this.particleUniforms.uSingularity.value = iu;

      this.camera.position.set(0, 0, THREE.MathUtils.lerp(tier.cameraZoom, tier.cameraZoom - 0.35, iu));
      this.camera.lookAt(0, 0, 0);
      this.camera.rotation.z = 0;

      if (root) {
        root.visible = true;
        root.position.set(0, 0, 0);
        root.scale.setScalar(scaleTarget * THREE.MathUtils.lerp(1.55, 0.86, iu * iu));
        root.rotation.y += dt * (1.8 * (1 - iu));
        for (const s of this.parts.shards) {
          s.position.multiplyScalar(0.76);
        }
        for (const m of this.materials.rim) m.emissiveIntensity = 2.2;
      }
    } else {
      // -------------------------------------------------------------
      // ACT III-B: SLOW-MOTION SYMPHONIC DETONATION -> SERENE VAULT
      // -------------------------------------------------------------
      if (!tl.ruptured) {
        tl.ruptured = true;
        if (tl.onRupture) tl.onRupture(tier);
      }
      const rt = t - tier.ruptureAt;
      const p = Math.min(1, rt / tier.ruptureDuration);
      const burstEase = 1 - Math.pow(1 - Math.min(1, rt / (1.45 + tier.level * 0.16)), 3);
      const revealDelay = 1.15 + (tier.level - 1) * 0.10;

      const skyFade = rt < revealDelay * 0.55
        ? 1.0
        : Math.max(0, 1 - (rt - revealDelay * 0.55) / (revealDelay * 0.8));
      this.volUniforms.uCutscene.value = skyFade;

      this.volUniforms.uCenter.value.set(0, 0);
      this.particleUniforms.uCenter3D.value.set(0, 0, 0);
      this.trailUniforms.uTailAlpha.value = 0;
      this.volUniforms.uImpactFrame.value = 0;
      this.volUniforms.uAstrolabe.value = Math.max(0, 1.15 - rt * 1.45);
      this.volUniforms.uAnamorphic.value = Math.exp(-rt * 2.4) * (1.3 + tier.power * 0.45);
      this.volUniforms.uPillar.value = Math.exp(-rt * 1.8) * (0.85 + tier.power * 0.8);
      this.volUniforms.uEnergy.value = Math.max(0, tier.power * (1 - rt * 1.5));
      this.volUniforms.uCrack.value = Math.max(0, tier.crackStrength * (1 - rt * 2.6));
      this.volUniforms.uRupture.value = Math.sin(Math.min(1, rt / (2.0 + tier.level * 0.25)) * Math.PI) * tier.rayStrength;

      this.volUniforms.uShock.value = rt * (1.05 + tier.power * 0.18);
      this.volUniforms.uShock2.value = tier.shockwaves >= 2 && rt > 0.22 ? (rt - 0.22) * 1.15 : 0;
      this.volUniforms.uShock3.value = tier.shockwaves >= 3 && rt > 0.44 ? (rt - 0.44) * 1.10 : 0;

      this.volUniforms.uFlash.value = Math.exp(-rt * 3.0) * (0.72 + tier.power * 0.34);
      this.volUniforms.uVisibility.value = THREE.MathUtils.lerp(1.0, 0.26, Math.pow(p, 1.45));

      this.warpUniforms.uWarpAlpha.value = Math.max(0, 0.78 - rt * 1.3);
      this.warpUniforms.uWarpSpeed.value = tier.warpSpeed * (1.15 - Math.min(1, rt) * 0.7);
      this.warpUniforms.uImpactFrame.value = 0;

      this.particleUniforms.uActiveRatio.value = tier.particleRatio;
      this.particleUniforms.uImplode.value = 0;
      this.particleUniforms.uSingularity.value = 0;
      this.particleUniforms.uExplode.value = Math.min(1, rt / (1.95 + tier.level * 0.18));
      this.particleUniforms.uSettle.value = Math.max(0, (p - 0.58) / 0.42);

      const settleShake = Math.exp(-rt * 5.2) * (0.04 + tier.power * 0.06);
      this.camera.position.set(
        (Math.random() - 0.5) * settleShake,
        (Math.random() - 0.5) * settleShake,
        THREE.MathUtils.lerp(tier.cameraZoom, 5.6, Math.min(1, rt / 1.7)),
      );
      this.camera.lookAt(0, 0, 0);
      this.camera.rotation.z *= 0.90;

      this.orbitLight.intensity = THREE.MathUtils.lerp(15 + tier.power * 13, 5.0, Math.min(1, rt / 1.6));
      this.rimLight.intensity = THREE.MathUtils.lerp(13 + tier.power * 8, 4.2, Math.min(1, rt / 1.6));

      if (root) {
        const fadeStart = revealDelay * 0.48;
        const fadeSpan = Math.max(0.32, revealDelay - fadeStart - 0.03);
        const pieceOpacity = Math.max(0, 1 - Math.max(0, rt - fadeStart) / fadeSpan);
        root.visible = pieceOpacity > 0.01;
        root.position.set(0, 0, 0);

        const shScale = tier.shatterScale;
        if (this.parts.coinCore && this.parts.btcEmblem) {
          const coinSpin = dt * ((7.5 + tier.level * 2.2) * Math.exp(-rt * 1.6));
          this.parts.coinCore.rotation.y += coinSpin;
          this.parts.btcEmblem.rotation.y += coinSpin;
          const coinScale = 1 + burstEase * (0.35 * shScale);
          this.parts.coinCore.scale.setScalar(coinScale);
          this.parts.btcEmblem.scale.setScalar(coinScale);
          this.parts.coinCore.position.z = burstEase * (0.82 * shScale);
          this.parts.btcEmblem.position.z = burstEase * (0.82 * shScale);
        }

        if (this.parts.innerRing) {
          this.parts.innerRing.scale.setScalar(1 + burstEase * (2.0 * shScale));
          this.parts.innerRing.rotation.x = burstEase * (1.25 * shScale);
          this.parts.innerRing.rotation.z += dt * (4.5 + tier.level * 1.1);
          this.parts.innerRing.position.z = burstEase * (1.75 * shScale);
        }
        if (this.parts.outerRing) {
          this.parts.outerRing.scale.setScalar(1 + burstEase * (2.6 * shScale));
          this.parts.outerRing.rotation.y = -burstEase * (1.1 * shScale);
          this.parts.outerRing.rotation.z -= dt * (3.6 + tier.level * 0.9);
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
            m.emissiveIntensity = Math.max(0, (1 - rt * 1.8) * tier.power * 0.85);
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
