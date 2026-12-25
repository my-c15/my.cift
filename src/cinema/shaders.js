/**
 * Custom GLSL shaders for my.cift's Luxury Cinema Reveal Engine:
 *  1. Full-screen volumetric backdrop + Voronoi molten fracture + crepuscular god-rays
 *     + prismatic gravitational shockwave + theme-specific shader worlds (Aurora, Silk, Caustics).
 *  2. 3,600-particle 3D GPU particle system with magnetic sync pull, implosion vortex,
 *     and perspective depth-of-field bokeh rupture burst.
 */

export const VOLUMETRIC_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const VOLUMETRIC_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform vec2  uRes;
  uniform float uCenterY;    // Medallion center Y offset in UV-height space (-0.5..+0.5)
  uniform float uDark;
  uniform int   uMode;       // 0=newyear, 1=christmas, 2=lunar, 3=birthday, 4=archival
  uniform float uCharge;     // 0..1 syncing energy build
  uniform float uArmed;      // 0..1 vault armed ambient glow
  uniform float uArmWave;    // 0..1.4 subtle razor-thin lock-in ripple when armed
  uniform float uCrack;      // 0..1 Voronoi fracture intensity (0.0 - 0.58s)
  uniform float uRupture;    // 0..1 volumetric god-rays & nebula burst (0.55 - 1.9s)
  uniform float uShock;      // 0..1.8 expanding prismatic shockwave (OPEN climax only)
  uniform float uFlash;      // 0..1 white-hot supernova peak
  uniform float uVisibility; // 0..1 master cinema opacity (settles cleanly into my.cora UI)

  uniform vec3  uColPrimary;
  uniform vec3  uColAccent;
  uniform vec3  uColDeep;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  // Cellular Voronoi returning true edge distance (d2 - d1) for crisp molten crystal cracks
  float voronoiEdge(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        o = 0.5 + 0.42 * sin(uTime * 0.35 + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    return sqrt(d2) - sqrt(d1);
  }

  void main() {
    vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
    vec2 p = (vUv - vec2(0.5, 0.5 + uCenterY)) * aspect;
    float dist = length(p);
    float angle = atan(p.y, p.x);

    // Subtle gravitational shockwave UV distortion
    float shockDist = dist - uShock * 1.15;
    float shockBand = exp(-shockDist * shockDist * 75.0) * smoothstep(0.0, 0.08, uShock) * (1.0 - smoothstep(1.05, 1.75, uShock));
    vec2 dir = dist > 0.0001 ? p / dist : vec2(0.0);
    vec2 pWarped = p - dir * shockBand * 0.065;

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // ---------------------------------------------------------
    // 1. Theme-Specific Atmospheric Shader Field
    //    (Luminous & silky in Light mode; rich & atmospheric in Dark mode)
    // ---------------------------------------------------------
    float radialMask = exp(-dist * dist * 2.4);
    float lightLift = mix(0.68, 0.0, uDark);
    vec3 primL = mix(uColPrimary, vec3(1.0, 0.96, 0.86), lightLift * 0.55);
    vec3 accL  = mix(uColAccent,  vec3(1.0, 0.98, 0.92), lightLift * 0.55);

    if (uMode == 1) {
      // CHRISTMAS: Real-time Volumetric Aurora Borealis Curtains
      float wave1 = sin(pWarped.x * 2.8 + fbm(pWarped * 2.1 + uTime * 0.18) * 3.4 - uTime * 0.32);
      float wave2 = sin(pWarped.x * 4.5 - fbm(pWarped * 3.0 - uTime * 0.14) * 2.8 + uTime * 0.25);
      float curtain1 = exp(-abs(pWarped.y - 0.12 - wave1 * 0.22) * 5.2);
      float curtain2 = exp(-abs(pWarped.y + 0.08 - wave2 * 0.18) * 6.5);
      float shimmer = 0.65 + 0.35 * sin(pWarped.x * 16.0 + uTime * 1.2);
      vec3 aurora = primL * curtain1 * shimmer + accL * curtain2 * 0.8;
      float auroraStrength = 0.22 + 0.32 * uArmed + 0.65 * uRupture;
      col += aurora * auroraStrength;
      alpha += (curtain1 * 0.22 + curtain2 * 0.16) * (0.28 + 0.72 * uDark);
    } else if (uMode == 2) {
      // LUNAR ANGPAO: Flowing Imperial Crimson Silk & Liquid Gold Wave
      float silk = fbm(vec2(pWarped.x * 2.6 + uTime * 0.14, pWarped.y * 1.9 - uTime * 0.11));
      float ribbon = smoothstep(0.46, 0.72, sin(silk * 7.5 + pWarped.y * 3.0) * 0.5 + 0.5);
      vec3 silkCol = mix(uColPrimary, accL, ribbon * 0.65);
      col += silkCol * radialMask * (0.26 + 0.35 * uArmed + 0.55 * uRupture);
      col += accL * pow(ribbon, 3.0) * radialMask * (0.2 + 0.55 * uRupture);
      alpha += radialMask * (0.14 + 0.32 * uDark);
    } else if (uMode == 3) {
      // BIRTHDAY: Iridescent Champagne Bokeh Caustics
      float c1 = fbm(pWarped * 3.4 + vec2(uTime * 0.16, -uTime * 0.12));
      float c2 = fbm(pWarped * 5.2 - vec2(uTime * 0.12, uTime * 0.18));
      float caustic = pow(clamp(c1 * c2 * 2.6, 0.0, 1.0), 2.2);
      col += mix(primL, accL, c1) * caustic * (0.45 + 0.85 * uRupture);
      alpha += caustic * (0.18 + 0.24 * uDark);
    } else if (uMode == 4) {
      // ARCHIVAL: Precision Laser Horizon & Radial Cadence
      float ring = exp(-abs(dist - (0.22 + 0.015 * sin(uTime * 1.4))) * 68.0);
      float crossH = exp(-abs(pWarped.y) * 110.0) * exp(-dist * 3.4);
      col += accL * (ring * 0.55 + crossH * 0.4) * (0.35 + 0.65 * uArmed + 0.9 * uRupture);
      alpha += (ring + crossH) * (0.16 + 0.22 * uDark);
    } else {
      // NEW YEAR (2027 Molten Gold / 2026 Platinum): Soft Luminous Back-Glow (never muddy)
      float flow = fbm(vec2(angle * 2.0, dist * 3.6 - uTime * 0.35));
      float glow = exp(-dist * dist * 7.5) * (0.72 + 0.28 * flow);
      col += mix(primL, accL, 0.55 + 0.35 * flow) * glow * (0.42 + 0.42 * uArmed + 0.6 * uRupture);
      alpha += glow * (0.14 + 0.28 * uDark);
    }

    // ---------------------------------------------------------
    // 2. Sync Charging Energy Arc + Subtle Armed Lock-In Ripple
    // ---------------------------------------------------------
    if (uCharge > 0.001) {
      float chargeR = mix(0.32, 0.20, uCharge);
      float ringD = abs(dist - chargeR);
      float arc = smoothstep(-0.2, 0.85, sin(angle * 2.0 - uTime * 4.2));
      float chargeGlow = exp(-ringD * 68.0) * (0.35 + 0.65 * arc) * uCharge;
      col += mix(accL, vec3(1.0, 0.99, 0.94), 0.55) * chargeGlow * 1.45;
      alpha += chargeGlow * (0.35 + 0.35 * uDark);
    }

    if (uArmWave > 0.001 && uArmWave < 1.35) {
      float wFade = smoothstep(0.0, 0.08, uArmWave) * (1.0 - smoothstep(0.65, 1.32, uArmWave));
      float wRing = exp(-pow((dist - (0.18 + uArmWave * 0.42)) * 54.0, 2.0));
      col += mix(accL, vec3(1.0, 0.98, 0.92), 0.5) * wRing * wFade * 1.1;
      alpha += wRing * wFade * (0.32 + 0.38 * uDark);
    }

    // ---------------------------------------------------------
    // 3. Voronoi Molten Fracture Web (0.0 -> 0.58s Implosion)
    // ---------------------------------------------------------
    if (uCrack > 0.001) {
      // Deepen theatrical contrast briefly right before the rupture explodes
      float veilDim = smoothstep(0.0, 1.0, uCrack) * (0.38 + 0.36 * uDark);
      col = mix(col, uColDeep * 0.42, veilDim * 0.72);
      alpha = max(alpha, veilDim * 0.78);

      float radiusMask = smoothstep(uCrack * 1.42 + 0.06, uCrack * 0.38, dist);
      float edge1 = voronoiEdge(pWarped * 5.4 + vec2(0.4, -0.2));
      float edge2 = voronoiEdge(pWarped * 10.8 - vec2(1.1, 0.7));
      float crackLine1 = smoothstep(0.052 * (0.45 + uCrack), 0.004, edge1);
      float crackLine2 = smoothstep(0.035 * uCrack, 0.003, edge2) * 0.72;
      float crackEnergy = (crackLine1 + crackLine2) * radiusMask * uCrack;

      // White-hot core transitioning to molten theme gold
      vec3 molten = mix(uColPrimary * 1.85, vec3(1.0, 0.98, 0.90), clamp(crackEnergy * 0.95, 0.0, 1.0));
      col += molten * crackEnergy * 2.8;
      alpha = max(alpha, clamp(crackEnergy * 1.15, 0.0, 0.98));

      // Intense imploding core glow
      float coreImplode = exp(-dist * dist * 18.0) * uCrack * 1.9;
      col += mix(uColAccent, vec3(1.0, 0.99, 0.94), 0.68) * coreImplode;
      alpha = max(alpha, clamp(coreImplode * 0.85, 0.0, 0.96));
    }

    // ---------------------------------------------------------
    // 4. Volumetric Crepuscular God-Rays (0.55 -> 1.85s Rupture)
    // ---------------------------------------------------------
    if (uRupture > 0.001) {
      float rayNoise1 = fbm(vec2(angle * 4.5 + uTime * 0.25, dist * 1.15 - uTime * 0.75));
      float rayNoise2 = fbm(vec2(angle * 9.5 - uTime * 0.18, dist * 1.8 - uTime * 1.1));
      float rays = pow(clamp(rayNoise1 * 0.65 + rayNoise2 * 0.58, 0.0, 1.0), 1.9);
      // Crisp cathedral light beams radiating from center
      float beams = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(angle * 14.0 + rayNoise1 * 3.8), 2.4);
      float rayFalloff = exp(-dist * 1.35) * (0.28 + 0.72 * smoothstep(0.0, 0.10, dist));
      float volumetric = rays * beams * rayFalloff * uRupture;

      vec3 rayColor = mix(uColPrimary * 1.45, vec3(1.0, 0.98, 0.92), exp(-dist * 2.0));
      col += rayColor * volumetric * 3.6;
      alpha = max(alpha, clamp(volumetric * 1.55, 0.0, 0.96));

      // Warm central golden nebula wash
      float nebula = exp(-dist * dist * 2.4) * uRupture;
      col += mix(uColAccent, vec3(1.0, 0.98, 0.92), 0.52) * nebula * 1.3;
      alpha = max(alpha, clamp(nebula * 0.82, 0.0, 0.94));
    }

    // ---------------------------------------------------------
    // 5. Prismatic Gravitational Shockwave Ring (OPEN Climax Only)
    // ---------------------------------------------------------
    if (uShock > 0.001 && uShock < 1.85) {
      float fade = smoothstep(0.0, 0.05, uShock) * (1.0 - smoothstep(0.85, 1.68, uShock));
      float rR = exp(-pow((dist - (uShock * 1.18 + 0.014)) * 34.0, 2.0));
      float rG = exp(-pow((dist - (uShock * 1.18)) * 38.0, 2.0));
      float rB = exp(-pow((dist - (uShock * 1.18 - 0.014)) * 34.0, 2.0));
      vec3 prism = vec3(rR, rG, rB) * mix(vec3(1.0), uColAccent * 1.4, 0.5);
      float echo = exp(-pow((dist - max(0.0, uShock * 1.18 - 0.14)) * 42.0, 2.0)) * 0.45;
      col += (prism * 1.65 + uColPrimary * echo) * fade;
      alpha = max(alpha, clamp((rG + echo) * fade * 0.9, 0.0, 0.96));
    }

    // ---------------------------------------------------------
    // 6. Supernova Peak Bloom (Clean Luxury White-Champagne Flash)
    // ---------------------------------------------------------
    if (uFlash > 0.001) {
      float bloom = exp(-dist * dist * (1.8 - uFlash * 1.2)) * uFlash;
      vec3 flashCol = mix(uColAccent * 1.15, vec3(1.0, 0.99, 0.96), 0.78);
      col += flashCol * bloom * 1.75;
      alpha = max(alpha, clamp(bloom * 0.96, 0.0, 0.98));
    }

    // Tone-map gently so highlights stay silky & luminous (AgX-inspired rolloff)
    col = col / (1.0 + col * 0.45);
    alpha = clamp(alpha * uVisibility, 0.0, 0.98);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const PARTICLE_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute vec3  aBurstDir;
  attribute float aRadius;
  attribute float aSize;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uCenterY;    // Medallion world Y offset
  uniform float uSyncPull;   // 1 while charging -> magnetic helical spiral inward
  uniform float uImplode;    // 0..1 intense vortex compression
  uniform float uExplode;    // 0..1 3D burst flying past camera
  uniform float uSettle;     // 0..1 calm floating ambient after reveal
  uniform int   uMode;       // 1=snow, 2=embers, 3=confetti

  varying float vAlpha;
  varying float vMix;
  varying float vBokeh;

  void main() {
    float angle = aSeed * 6.2831853 + uTime * (0.28 + aSeed * 0.42);
    float r = aRadius;

    // Default calm 3D orbital halo
    vec3 pos = vec3(
      cos(angle) * r,
      sin(angle) * r * 0.86 + sin(uTime * 0.6 + aSeed * 12.0) * 0.25,
      sin(angle * 1.7 + aSeed * 9.0) * 1.1 - 0.35
    );

    if (uMode == 1 && uExplode < 0.01) {
      // Gentle 3D falling parallax snow
      float fall = mod(aSeed * 7.0 - uTime * (0.25 + fract(aSeed * 3.1) * 0.35), 7.0) - 3.5;
      pos.y = fall;
      pos.x += sin(uTime * 0.8 + aSeed * 19.0) * 0.35;
    } else if (uMode == 2 && uExplode < 0.01) {
      // Rising imperial golden embers
      float rise = mod(aSeed * 6.5 + uTime * (0.35 + fract(aSeed * 5.7) * 0.45), 6.5) - 3.25;
      pos.y = rise;
    }

    // Syncing phase: magnetic helical inward pull into the 3D coin
    if (uSyncPull > 0.01) {
      float pullCycle = fract(aSeed * 2.3 + uTime * 0.36);
      float pullR = mix(3.4, 0.88, pullCycle);
      float spiralAng = angle + pullCycle * 4.2;
      vec3 spiralPos = vec3(
        cos(spiralAng) * pullR,
        sin(spiralAng) * pullR,
        (pullCycle - 0.5) * 1.4
      );
      pos = mix(pos, spiralPos, uSyncPull * 0.85);
    }

    // Implosion phase (0.0 -> 0.58s): compress tightly with fast swirl
    if (uImplode > 0.001) {
      float tight = mix(1.0, 0.16, uImplode * uImplode);
      float twist = uImplode * 5.5;
      float ca = cos(twist);
      float sa = sin(twist);
      vec2 rotXY = mat2(ca, -sa, sa, ca) * pos.xy;
      pos.xy = rotXY * tight;
      pos.z *= mix(1.0, 0.25, uImplode);
    }

    // Explosion phase (0.58 -> 2.6s): 3D burst flying past camera with smooth drag
    if (uExplode > 0.001) {
      float easeOut = 1.0 - pow(1.0 - min(uExplode, 1.0), 3.0);
      float speed = 3.2 + fract(aSeed * 17.3) * 6.8;
      vec3 burst = aBurstDir * (easeOut * speed);
      // Slight celebratory swirl & vertical drift
      burst.y += (uMode == 2 ? 0.9 : (uMode == 1 ? -0.6 : -0.35)) * uExplode * uExplode;
      pos = mix(pos * 0.22, burst, smoothstep(0.0, 0.12, uExplode));
    }

    // Offset particle system cleanly around the 3D medallion's actual vertical slot
    pos.y += uCenterY;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(0.6, -mvPos.z);
    float twinkle = 0.65 + 0.35 * sin(uTime * 3.8 + aSeed * 41.0);
    float burstScale = 1.0 + uExplode * 0.85 + uImplode * 0.45;
    gl_PointSize = clamp((aSize * burstScale * uPixelRatio * 18.0) / depth, 1.5, 42.0);

    vBokeh = smoothstep(3.2, 1.2, depth);
    vMix = fract(aSeed * 7.13);

    float fadeOut = 1.0 - smoothstep(0.62, 1.0, uExplode) * 0.72;
    float settleFade = mix(1.0, 0.32, uSettle);
    vAlpha = twinkle * fadeOut * settleFade * smoothstep(0.35, 1.1, depth);
  }
`;

export const PARTICLE_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform vec3  uColPrimary;
  uniform vec3  uColAccent;
  uniform float uDark;

  varying float vAlpha;
  varying float vMix;
  varying float vBokeh;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    // Crisp hot core + silky bokeh halo
    float core = smoothstep(0.24, 0.0, d);
    float halo = pow(max(0.0, 1.0 - d * 2.0), mix(2.2, 1.25, vBokeh));
    float shape = halo * 0.75 + core * 0.65;

    vec3 baseCol = mix(uColPrimary, uColAccent, vMix);
    vec3 finalCol = mix(baseCol, vec3(1.0, 0.99, 0.95), core * (0.45 + 0.35 * uDark));

    float alpha = shape * vAlpha * mix(0.72, 0.95, uDark);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(finalCol, alpha);
  }
`;
