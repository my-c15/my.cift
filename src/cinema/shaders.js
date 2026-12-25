/**
 * Custom GLSL shaders for my.cift's Tiered Luxury Cinema Reveal Engine:
 *  1. Volumetric backdrop + cumulative stage-surge ripples + coronal energy vortex
 *     + Voronoi molten fracture + singularity compression + cathedral god-rays
 *     + up to 3 staggered prismatic RGB shockwaves + theme-specific worlds.
 *  2. 6,000-particle 3D GPU particle system with progressive tier gating (`aTierGate`),
 *     cumulative vortex acceleration, singularity compression, and scaled bokeh burst.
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
  uniform float uCenterY;      // Medallion center Y offset in UV-height space (-0.5..+0.5)
  uniform float uDark;
  uniform int   uMode;         // 0=newyear, 1=christmas, 2=lunar, 3=birthday, 4=archival
  uniform float uCharge;       // 0..1 syncing energy build
  uniform float uArmed;        // 0..1 vault armed ambient glow
  uniform float uArmWave;      // 0..1.4 subtle razor-thin lock-in ripple when armed
  uniform float uStagePulse;   // 0..1.4 crisp concentric surge wave on each cumulative tier step
  uniform float uEnergy;       // 0..1.8 accumulated buildup intensity across stages
  uniform float uSingularity;  // 0..1 Tier 4/5 breathless compression right before detonation
  uniform float uCrack;        // 0..1.5 Voronoi molten fracture intensity
  uniform float uRupture;      // 0..2.0 volumetric cathedral god-rays & nebula burst
  uniform float uShock;        // 0..1.9 primary prismatic shockwave
  uniform float uShock2;       // 0..1.9 secondary shockwave (Tier 3+)
  uniform float uShock3;       // 0..1.9 tertiary shockwave (Tier 4+)
  uniform float uFlash;        // 0..1.5 white-hot supernova peak
  uniform float uVisibility;   // 0..1 master cinema opacity (settles cleanly into my.cora UI)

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

  // Cellular Voronoi returning crisp edge distance (d2 - d1) for molten crystal fractures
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

  vec4 prismaticWave(float dist, float shock, float widthScale, float strength, vec3 colPrim, vec3 colAcc) {
    if (shock <= 0.001 || shock >= 1.92) return vec4(0.0);
    float fade = smoothstep(0.0, 0.05, shock) * (1.0 - smoothstep(0.95, 1.82, shock));
    float rad = shock * 1.22;
    float rR = exp(-pow((dist - (rad + 0.015)) * (32.0 * widthScale), 2.0));
    float rG = exp(-pow((dist - rad) * (36.0 * widthScale), 2.0));
    float rB = exp(-pow((dist - (rad - 0.015)) * (32.0 * widthScale), 2.0));
    vec3 prism = vec3(rR, rG, rB) * mix(vec3(1.0), colAcc * 1.42, 0.5);
    float echo = exp(-pow((dist - max(0.0, rad - 0.12)) * 42.0, 2.0)) * 0.42;
    vec3 c = (prism * 1.65 + colPrim * echo) * fade * strength;
    float a = clamp((rG + echo) * fade * 0.9 * strength, 0.0, 0.96);
    return vec4(c, a);
  }

  void main() {
    vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
    vec2 p = (vUv - vec2(0.5, 0.5 + uCenterY)) * aspect;
    float dist = length(p);
    float angle = atan(p.y, p.x);

    // Gravitational shockwave & singularity UV lensing
    float shockDist = dist - uShock * 1.22;
    float shockBand = exp(-shockDist * shockDist * 70.0) * smoothstep(0.0, 0.07, uShock) * (1.0 - smoothstep(1.05, 1.82, uShock));
    vec2 dir = dist > 0.0001 ? p / dist : vec2(0.0);
    vec2 pWarped = p - dir * shockBand * 0.075;
    if (uSingularity > 0.001) {
      float pull = exp(-dist * 2.2) * uSingularity * 0.16;
      pWarped += dir * pull;
    }

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // ---------------------------------------------------------
    // 1. Theme-Specific Atmospheric Shader Field
    // ---------------------------------------------------------
    float radialMask = exp(-dist * dist * 2.4);
    float lightLift = mix(0.68, 0.0, uDark);
    vec3 primL = mix(uColPrimary, vec3(1.0, 0.96, 0.86), lightLift * 0.55);
    vec3 accL  = mix(uColAccent,  vec3(1.0, 0.98, 0.92), lightLift * 0.55);

    if (uMode == 1) {
      float wave1 = sin(pWarped.x * 2.8 + fbm(pWarped * 2.1 + uTime * 0.18) * 3.4 - uTime * 0.32);
      float wave2 = sin(pWarped.x * 4.5 - fbm(pWarped * 3.0 - uTime * 0.14) * 2.8 + uTime * 0.25);
      float curtain1 = exp(-abs(pWarped.y - 0.12 - wave1 * 0.22) * 5.2);
      float curtain2 = exp(-abs(pWarped.y + 0.08 - wave2 * 0.18) * 6.5);
      float shimmer = 0.65 + 0.35 * sin(pWarped.x * 16.0 + uTime * 1.2);
      vec3 aurora = primL * curtain1 * shimmer + accL * curtain2 * 0.8;
      col += aurora * (0.22 + 0.32 * uArmed + 0.38 * uEnergy + 0.65 * uRupture);
      alpha += (curtain1 * 0.22 + curtain2 * 0.16) * (0.28 + 0.72 * uDark);
    } else if (uMode == 2) {
      float silk = fbm(vec2(pWarped.x * 2.6 + uTime * 0.14, pWarped.y * 1.9 - uTime * 0.11));
      float ribbon = smoothstep(0.46, 0.72, sin(silk * 7.5 + pWarped.y * 3.0) * 0.5 + 0.5);
      vec3 silkCol = mix(uColPrimary, accL, ribbon * 0.65);
      col += silkCol * radialMask * (0.26 + 0.35 * uArmed + 0.42 * uEnergy + 0.55 * uRupture);
      col += accL * pow(ribbon, 3.0) * radialMask * (0.2 + 0.4 * uEnergy + 0.55 * uRupture);
      alpha += radialMask * (0.14 + 0.32 * uDark);
    } else if (uMode == 3) {
      float c1 = fbm(pWarped * 3.4 + vec2(uTime * 0.16, -uTime * 0.12));
      float c2 = fbm(pWarped * 5.2 - vec2(uTime * 0.12, uTime * 0.18));
      float caustic = pow(clamp(c1 * c2 * 2.6, 0.0, 1.0), 2.2);
      col += mix(primL, accL, c1) * caustic * (0.45 + 0.5 * uEnergy + 0.85 * uRupture);
      alpha += caustic * (0.18 + 0.24 * uDark);
    } else if (uMode == 4) {
      float ring = exp(-abs(dist - (0.22 + 0.015 * sin(uTime * 1.4))) * 68.0);
      float crossH = exp(-abs(pWarped.y) * 110.0) * exp(-dist * 3.4);
      col += accL * (ring * 0.55 + crossH * 0.4) * (0.35 + 0.65 * uArmed + 0.5 * uEnergy + 0.9 * uRupture);
      alpha += (ring + crossH) * (0.16 + 0.22 * uDark);
    } else {
      vec2 angDir0 = vec2(cos(angle), sin(angle));
      float flow = fbm(angDir0 * 1.8 + vec2(dist * 3.2 - uTime * 0.35));
      float glow = exp(-dist * dist * 7.5) * (0.72 + 0.28 * flow);
      col += mix(primL, accL, 0.55 + 0.35 * flow) * glow * (0.42 + 0.42 * uArmed + 0.5 * uEnergy + 0.6 * uRupture);
      alpha += glow * (0.14 + 0.28 * uDark);
    }

    // ---------------------------------------------------------
    // 2. Sync Charging Arc, Armed Lock-In Ripple & Cumulative Stage Surge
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

    // Cumulative stage-up energy corona + crisp step-up surge pulse ring
    if (uEnergy > 0.001) {
      float swAng = angle - uTime * (0.55 + uEnergy * 0.65);
      float swirl = fbm(vec2(cos(swAng), sin(swAng)) * 2.4 + vec2(dist * 3.5 - uTime * 1.1));
      float coronaR = 0.20 + 0.06 * min(uEnergy, 1.5);
      float corona = exp(-pow((dist - coronaR) * (8.5 - min(uEnergy, 1.2) * 2.5), 2.0)) * (0.5 + 0.65 * swirl);
      float energyBoost = min(uEnergy, 1.8);
      col += mix(uColPrimary * 1.3, vec3(1.0, 0.98, 0.90), clamp(energyBoost * 0.45, 0.0, 0.85)) * corona * energyBoost * 1.15;
      alpha = max(alpha, clamp(corona * energyBoost * (0.36 + 0.38 * uDark), 0.0, 0.9));
    }

    if (uStagePulse > 0.001 && uStagePulse < 1.38) {
      float sFade = smoothstep(0.0, 0.06, uStagePulse) * (1.0 - smoothstep(0.55, 1.34, uStagePulse));
      float sRing = exp(-pow((dist - (0.14 + uStagePulse * 0.72)) * 44.0, 2.0));
      float sInner = exp(-pow((dist - (0.14 + uStagePulse * 0.56)) * 62.0, 2.0)) * 0.5;
      vec3 pulseCol = mix(uColAccent * 1.35, vec3(1.0, 0.99, 0.94), 0.6);
      col += pulseCol * (sRing + sInner) * sFade * (1.25 + uEnergy * 0.45);
      alpha = max(alpha, clamp((sRing + sInner) * sFade * 0.78, 0.0, 0.94));
    }

    // ---------------------------------------------------------
    // 3. Voronoi Molten Fracture Web (Accumulates from Stage 2 -> Stage 5)
    // ---------------------------------------------------------
    if (uCrack > 0.001) {
      float cNorm = min(uCrack, 1.5);
      float veilDim = smoothstep(0.0, 1.0, cNorm) * (0.35 + 0.40 * uDark);
      col = mix(col, uColDeep * 0.38, veilDim * 0.72);
      alpha = max(alpha, veilDim * 0.80);

      float radiusMask = smoothstep(0.28 + cNorm * 1.18, 0.14 + cNorm * 0.22, dist);
      float edge1 = voronoiEdge(pWarped * 5.2 + vec2(0.4, -0.2));
      float edge2 = voronoiEdge(pWarped * 10.6 - vec2(1.1, 0.7));
      float crackLine1 = smoothstep(0.044 * (0.4 + cNorm), 0.004, edge1);
      float crackLine2 = smoothstep(0.032 * cNorm, 0.003, edge2) * smoothstep(0.35, 1.0, cNorm) * 0.78;
      float crackEnergy = (crackLine1 + crackLine2) * radiusMask * cNorm;

      vec3 molten = mix(uColPrimary * 1.85, vec3(1.0, 0.98, 0.90), clamp(crackEnergy * 0.85, 0.0, 1.0));
      col += molten * crackEnergy * (2.4 + cNorm * 0.8);
      alpha = max(alpha, clamp(crackEnergy * 1.15, 0.0, 0.98));

      float coreImplode = exp(-dist * dist * (20.0 - min(cNorm, 1.2) * 5.0)) * cNorm * 1.75;
      col += mix(uColAccent, vec3(1.0, 0.99, 0.94), 0.72) * coreImplode;
      alpha = max(alpha, clamp(coreImplode * 0.85, 0.0, 0.97));
    }

    // ---------------------------------------------------------
    // 3B. Singularity Freeze Compression (Tier 4/5 breathless pre-detonation beat)
    // ---------------------------------------------------------
    if (uSingularity > 0.001) {
      float darken = smoothstep(0.0, 1.0, uSingularity) * (0.58 + 0.32 * uDark);
      col = mix(col, uColDeep * 0.15, darken * (1.0 - exp(-dist * 4.5)));
      alpha = max(alpha, darken * 0.86);

      float pinpoint = exp(-dist * dist * (85.0 - uSingularity * 35.0)) * (1.5 + uSingularity * 2.8);
      float lensRing = exp(-pow((dist - mix(0.26, 0.09, uSingularity)) * 65.0, 2.0)) * uSingularity * 1.8;
      col += vec3(1.0, 0.99, 0.95) * pinpoint + mix(uColAccent, vec3(1.0), 0.65) * lensRing;
      alpha = max(alpha, clamp((pinpoint + lensRing) * 0.92, 0.0, 0.98));
    }

    // ---------------------------------------------------------
    // 4. Volumetric Crepuscular God-Rays (Seamless 360° polar sampling)
    // ---------------------------------------------------------
    if (uRupture > 0.001) {
      vec2 rayDir1 = vec2(cos(angle + uTime * 0.14), sin(angle + uTime * 0.14));
      vec2 rayDir2 = vec2(cos(angle - uTime * 0.10), sin(angle - uTime * 0.10));
      float rayNoise1 = fbm(rayDir1 * 2.8 + vec2(dist * 0.65 - uTime * 0.52, -dist * 0.4));
      float rayNoise2 = fbm(rayDir2 * 5.6 + vec2(-dist * 0.9 + uTime * 0.72, dist * 0.5));
      float rays = pow(clamp(rayNoise1 * 0.65 + rayNoise2 * 0.58, 0.0, 1.0), 1.85);
      float beams = 0.32 + 0.68 * pow(0.5 + 0.5 * sin(angle * 14.0 + rayNoise1 * 3.8), 2.3);
      float falloffScale = mix(1.65, 0.92, clamp(uRupture * 0.55, 0.0, 1.0));
      float rayFalloff = exp(-dist * falloffScale) * (0.28 + 0.72 * smoothstep(0.0, 0.09, dist));
      float volumetric = rays * beams * rayFalloff * uRupture;

      vec3 rayColor = mix(uColPrimary * 1.45, vec3(1.0, 0.98, 0.92), exp(-dist * 1.8));
      col += rayColor * volumetric * 3.5;
      alpha = max(alpha, clamp(volumetric * 1.5, 0.0, 0.97));

      float nebula = exp(-dist * dist * (2.6 - min(uRupture, 1.6) * 0.7)) * uRupture;
      col += mix(uColAccent, vec3(1.0, 0.98, 0.92), 0.55) * nebula * 1.25;
      alpha = max(alpha, clamp(nebula * 0.84, 0.0, 0.95));
    }

    // ---------------------------------------------------------
    // 5. Up to 3 Staggered Prismatic Gravitational Shockwaves (Scaled by Tier)
    // ---------------------------------------------------------
    vec4 w1 = prismaticWave(dist, uShock, 1.0, 1.0, uColPrimary, uColAccent);
    vec4 w2 = prismaticWave(dist, uShock2, 1.18, 0.85, uColAccent, vec3(1.0, 0.97, 0.88));
    vec4 w3 = prismaticWave(dist, uShock3, 1.32, 0.75, uColPrimary, vec3(1.0, 0.99, 0.94));
    col += w1.rgb + w2.rgb + w3.rgb;
    alpha = max(alpha, max(w1.a, max(w2.a, w3.a)));

    // ---------------------------------------------------------
    // 6. Supernova Peak Bloom
    // ---------------------------------------------------------
    if (uFlash > 0.001) {
      float bloom = exp(-dist * dist * max(0.35, 1.8 - uFlash * 1.05)) * uFlash;
      vec3 flashCol = mix(uColAccent * 1.15, vec3(1.0, 0.99, 0.96), 0.80);
      col += flashCol * bloom * 1.8;
      alpha = max(alpha, clamp(bloom * 0.97, 0.0, 0.99));
    }

    // Silky AgX-inspired highlight rolloff
    col = col / (1.0 + col * 0.42);
    alpha = clamp(alpha * uVisibility, 0.0, 0.99);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const PARTICLE_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aTierGate;   // 0..1 threshold -> particles progressively awaken as tiers accumulate
  attribute vec3  aBurstDir;
  attribute float aRadius;
  attribute float aSize;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uCenterY;
  uniform float uActiveRatio;  // 0.25..1.0 active fraction of the 6,000 GPU particles
  uniform float uSyncPull;     // 1 while charging -> magnetic helical spiral inward
  uniform float uImplode;      // 0..1.6 escalating cumulative vortex swirl
  uniform float uSingularity;  // 0..1 Tier 4/5 pinpoint snap-in right before rupture
  uniform float uExplode;      // 0..1 3D burst flying past camera
  uniform float uBurstPower;   // 0.6..1.8 tier-scaled burst velocity & bokeh size
  uniform float uSettle;       // 0..1 calm floating ambient after reveal
  uniform int   uMode;         // 1=snow, 2=embers, 3=confetti

  varying float vAlpha;
  varying float vMix;
  varying float vBokeh;

  void main() {
    float gateAlpha = smoothstep(aTierGate - 0.04, aTierGate + 0.04, uActiveRatio);
    if (gateAlpha <= 0.001) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vMix = 0.0;
      vBokeh = 0.0;
      return;
    }

    float speedMult = 1.0 + uImplode * 1.65;
    float angle = aSeed * 6.2831853 + uTime * (0.28 + aSeed * 0.44) * speedMult;
    float r = aRadius * (1.0 + aTierGate * 0.35);

    vec3 pos = vec3(
      cos(angle) * r,
      sin(angle) * r * 0.86 + sin(uTime * 0.6 + aSeed * 12.0) * 0.25,
      sin(angle * 1.7 + aSeed * 9.0) * 1.15 - 0.35
    );

    if (uMode == 1 && uExplode < 0.01) {
      float fall = mod(aSeed * 7.0 - uTime * (0.25 + fract(aSeed * 3.1) * 0.35), 7.0) - 3.5;
      pos.y = fall;
      pos.x += sin(uTime * 0.8 + aSeed * 19.0) * 0.35;
    } else if (uMode == 2 && uExplode < 0.01) {
      float rise = mod(aSeed * 6.5 + uTime * (0.35 + fract(aSeed * 5.7) * 0.45), 6.5) - 3.25;
      pos.y = rise;
    }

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

    // Cumulative multi-stage buildup vortex: tightens and whips faster each stage
    if (uImplode > 0.001) {
      float imp = min(uImplode, 1.4);
      float tight = mix(1.0, 0.24, clamp(imp * 0.68, 0.0, 0.92));
      float twist = imp * (4.2 + aTierGate * 3.8);
      float ca = cos(twist);
      float sa = sin(twist);
      pos.xy = (mat2(ca, -sa, sa, ca) * pos.xy) * tight;
      pos.z *= mix(1.0, 0.32, min(imp, 1.0));
    }

    // Singularity snap-in: compress into a blinding nucleus right before Celestial detonation
    if (uSingularity > 0.001) {
      pos *= mix(1.0, 0.07, uSingularity * uSingularity);
    }

    // Rupture explosion scaled dramatically by tier power
    if (uExplode > 0.001) {
      float easeOut = 1.0 - pow(1.0 - min(uExplode, 1.0), 3.0);
      float speed = (2.8 + fract(aSeed * 17.3) * 6.8) * (0.72 + uBurstPower * 0.55);
      vec3 burst = aBurstDir * (easeOut * speed);
      burst.y += (uMode == 2 ? 0.95 : (uMode == 1 ? -0.6 : -0.35)) * uExplode * uExplode;
      pos = mix(pos * 0.18, burst, smoothstep(0.0, 0.10, uExplode));
    }

    pos.y += uCenterY;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(0.55, -mvPos.z);
    float twinkle = 0.65 + 0.35 * sin(uTime * 3.8 + aSeed * 41.0);
    float burstScale = 1.0 + uExplode * (0.65 + uBurstPower * 0.45) + min(uImplode, 1.4) * 0.38;
    gl_PointSize = clamp((aSize * burstScale * uPixelRatio * 18.0) / depth, 1.5, 48.0);

    vBokeh = smoothstep(3.2, 1.15, depth);
    vMix = fract(aSeed * 7.13);

    float fadeOut = 1.0 - smoothstep(0.62, 1.0, uExplode) * 0.72;
    float settleFade = mix(1.0, 0.30, uSettle);
    vAlpha = gateAlpha * twinkle * fadeOut * settleFade * smoothstep(0.35, 1.1, depth);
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
    if (vAlpha <= 0.001) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = smoothstep(0.24, 0.0, d);
    float halo = pow(max(0.0, 1.0 - d * 2.0), mix(2.2, 1.25, vBokeh));
    float shape = halo * 0.75 + core * 0.65;

    vec3 baseCol = mix(uColPrimary, uColAccent, vMix);
    vec3 finalCol = mix(baseCol, vec3(1.0, 0.99, 0.95), core * (0.45 + 0.35 * uDark));

    float alpha = shape * vAlpha * mix(0.72, 0.96, uDark);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(finalCol, alpha);
  }
`;
