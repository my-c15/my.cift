/**
 * Custom GLSL shaders for my.cift's Genshin-Paced Gacha Cutscene Reveal Engine:
 *  1. Deep starry twilight sky with drifting horizon clouds + tracked shooting-star bloom
 *     + spinning sacred-geometry Astrolabe + horizontal Anamorphic flare + Sky Pillar
 *     + Voronoi fracture + Anime Impact Frame + seamless 360° god-rays + triple shockwaves.
 *  2. 3D Sweeping Comet Tail ribbon streaming behind the arcing shooting-star medallion.
 *  3. 3D Hyperspace Star-Streaks (900 subtle drifting / accelerating warp starlines).
 *  4. 6,000-particle 3D GPU starfield with progressive tier gating & prismatic sparkle.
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
  uniform vec2  uCenter;       // Tracked shooting-star / medallion offset in UV space (-0.5..+0.5)
  uniform float uDark;
  uniform int   uMode;         // 0=newyear, 1=christmas, 2=lunar, 3=birthday, 4=archival
  uniform float uCutscene;     // 0..1 deep starry Genshin wishing-sky stage opacity
  uniform float uCharge;       // 0..1 syncing energy build
  uniform float uArmed;        // 0..1 vault armed ambient glow
  uniform float uArmWave;      // 0..1.4 subtle razor-thin lock-in ripple when armed
  uniform float uStagePulse;   // 0..1.4 crisp concentric surge wave on each rarity color-shift
  uniform float uEnergy;       // 0..2.0 accumulated buildup intensity across stages
  uniform float uAstrolabe;    // 0..1 sacred-geometry summoning circle visibility
  uniform float uTierLevel;    // 1..5 active gacha rarity stage
  uniform float uAnamorphic;   // 0..2.0 iconic horizontal gacha lens flare streak
  uniform float uPillar;       // 0..2.0 sky-piercing vertical pillar of light
  uniform float uPrismatic;    // 0..1 iridescent 6-star rainbow spectrum modulation
  uniform float uImpactFrame;  // 0..1 anime high-contrast black-and-white starburst hit-stop!
  uniform float uCrack;        // 0..1.6 Voronoi molten fracture intensity
  uniform float uRupture;      // 0..2.1 volumetric cathedral god-rays & nebula burst
  uniform float uShock;        // 0..1.9 primary prismatic shockwave
  uniform float uShock2;       // 0..1.9 secondary shockwave (Tier 3+)
  uniform float uShock3;       // 0..1.9 tertiary shockwave (Tier 4+)
  uniform float uFlash;        // 0..1.6 white-hot supernova peak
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

  vec3 rainbow(float t) {
    return 0.54 + 0.46 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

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

  float astrolabePattern(vec2 p, float dist, float angle, float level, float time) {
    float acc = 0.0;

    float r1 = exp(-abs(dist - 0.255) * 210.0);
    float ticks1 = exp(-abs(dist - 0.275) * 90.0) * smoothstep(0.86, 0.99, cos((angle + time * 0.32) * 12.0));
    acc += (r1 * 0.85 + ticks1 * 0.75);

    if (level >= 1.5) {
      float w2 = smoothstep(1.5, 2.0, level);
      float r2 = exp(-abs(dist - 0.365) * 190.0);
      float r2b = exp(-abs(dist - 0.388) * 240.0) * 0.6;
      float dashes = exp(-abs(dist - 0.376) * 110.0) * smoothstep(0.35, 0.85, cos((angle - time * 0.48) * 24.0));
      acc += (r2 + r2b + dashes * 0.7) * w2;
    }

    if (level >= 2.5) {
      float w3 = smoothstep(2.5, 3.0, level);
      float aRot = angle + time * 0.22;
      float oct1 = abs(cos(aRot * 4.0));
      float starRadius = 0.33 + 0.13 * pow(oct1, 1.5);
      float starLine = exp(-abs(dist - starRadius) * 125.0);
      float r3 = exp(-abs(dist - 0.485) * 180.0);
      float cardinal = exp(-abs(dist - 0.485) * 32.0) * pow(max(0.0, cos((angle - time * 0.28) * 4.0)), 14.0);
      acc += (starLine * 0.8 + r3 * 0.85 + cardinal * 1.1) * w3;
    }

    if (level >= 3.5) {
      float w4 = smoothstep(3.5, 4.0, level);
      float r4 = exp(-abs(dist - 0.62) * 165.0);
      float r4Ticks = exp(-abs(dist - 0.64) * 75.0) * smoothstep(0.75, 0.98, cos((angle + time * 0.6) * 36.0));
      float hex = exp(-abs(dist - (0.50 + 0.12 * abs(cos((angle - time * 0.38) * 3.0)))) * 110.0);
      acc += (r4 * 0.9 + r4Ticks * 0.85 + hex * 0.7) * w4;
    }

    return acc;
  }

  vec4 prismaticWave(float dist, float shock, float widthScale, float strength, vec3 colPrim, vec3 colAcc) {
    if (shock <= 0.001 || shock >= 1.92) return vec4(0.0);
    float fade = smoothstep(0.0, 0.05, shock) * (1.0 - smoothstep(0.95, 1.82, shock));
    float rad = shock * 1.24;
    float rR = exp(-pow((dist - (rad + 0.016)) * (30.0 * widthScale), 2.0));
    float rG = exp(-pow((dist - rad) * (34.0 * widthScale), 2.0));
    float rB = exp(-pow((dist - (rad - 0.016)) * (30.0 * widthScale), 2.0));
    vec3 prism = vec3(rR, rG, rB) * mix(vec3(1.0), colAcc * 1.45, 0.45);
    float echo = exp(-pow((dist - max(0.0, rad - 0.12)) * 40.0, 2.0)) * 0.45;
    vec3 c = (prism * 1.6 + colPrim * echo) * fade * strength;
    float a = clamp((rG + echo) * fade * 0.92 * strength, 0.0, 0.98);
    return vec4(c, a);
  }

  void main() {
    vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
    vec2 pScreen = (vUv - 0.5) * aspect;
    vec2 p = (vUv - (vec2(0.5) + uCenter)) * aspect;
    float dist = length(p);
    float angle = atan(p.y, p.x);

    float shockDist = dist - uShock * 1.24;
    float shockBand = exp(-shockDist * shockDist * 70.0) * smoothstep(0.0, 0.07, uShock) * (1.0 - smoothstep(1.05, 1.82, uShock));
    vec2 dir = dist > 0.0001 ? p / dist : vec2(0.0);
    vec2 pWarped = p - dir * shockBand * 0.075;

    vec3 prismSpec = rainbow(angle / 6.28318 + dist * 0.7 - uTime * 0.35);
    vec3 activePrim = mix(uColPrimary, mix(uColPrimary, prismSpec, 0.65), uPrismatic);
    vec3 activeAcc  = mix(uColAccent, mix(vec3(1.0, 0.97, 0.88), prismSpec, 0.45), uPrismatic);

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // ---------------------------------------------------------
    // 0. Genshin-Style Starry Wishing Sky + Drifting Twilight Horizon Clouds
    // ---------------------------------------------------------
    if (uCutscene > 0.001) {
      float horizon = smoothstep(0.55, -0.52, pScreen.y);
      float cloud1 = fbm(vec2(pScreen.x * 1.9 + uTime * 0.045, pScreen.y * 3.1 - uTime * 0.02));
      float cloud2 = fbm(vec2(pScreen.x * 3.8 - uTime * 0.03, pScreen.y * 5.2 + 1.4));
      float clouds = smoothstep(0.36, 0.78, cloud1 * 0.68 + cloud2 * 0.32) * smoothstep(0.35, -0.45, pScreen.y);

      // Deep midnight indigo zenith fading softly into rarity-tinted horizon twilight clouds
      vec3 zenith = mix(vec3(0.015, 0.024, 0.058), uColDeep * 0.42, 0.55);
      vec3 horizonCol = mix(vec3(0.04, 0.07, 0.16), activePrim * 0.32, 0.45 + 0.35 * min(uEnergy, 1.0));
      vec3 skyBase = mix(zenith, horizonCol, horizon * 0.82);

      // Soft silver-rarity drifting clouds near the lower sky (classic Genshin horizon!)
      skyBase += mix(activePrim * 0.35, activeAcc * 0.28, cloud2) * clouds * (0.45 + 0.35 * min(uEnergy, 1.2));

      // Crisp distant twinkling background stars across the deep sky
      vec2 starCell = floor(pScreen * 64.0);
      vec2 starF = fract(pScreen * 64.0) - 0.5;
      float starRnd = hash21(starCell);
      if (starRnd > 0.945) {
        float starD = length(starF - (hash22(starCell) - 0.5) * 0.55);
        float tw = 0.45 + 0.55 * sin(uTime * (1.8 + starRnd * 5.0) + starRnd * 40.0);
        float starDot = exp(-starD * starD * 95.0) * tw * smoothstep(-0.35, 0.35, pScreen.y);
        skyBase += mix(vec3(0.85, 0.93, 1.0), activeAcc, 0.35) * starDot * 1.25;
      }

      // Soft luminous star-comet halo tracking the arcing medallion across the sky
      float meteorHalo = exp(-dist * dist * (14.0 - min(uEnergy, 1.2) * 5.5));
      skyBase += mix(activePrim, activeAcc, 0.55) * meteorHalo * (0.42 + uEnergy * 0.28);

      col = mix(col, skyBase, uCutscene);
      alpha = max(alpha, uCutscene * 0.97);
    }

    // ---------------------------------------------------------
    // 1. Theme-Specific Ambient Field (Visible before & after cutscene)
    // ---------------------------------------------------------
    float radialMask = exp(-dist * dist * 2.4);
    float lightLift = mix(0.68, 0.0, max(uDark, uCutscene));
    vec3 primL = mix(activePrim, vec3(1.0, 0.96, 0.86), lightLift * 0.55);
    vec3 accL  = mix(activeAcc,  vec3(1.0, 0.98, 0.92), lightLift * 0.55);

    if (uMode == 1) {
      float wave1 = sin(pWarped.x * 2.8 + fbm(pWarped * 2.1 + uTime * 0.18) * 3.4 - uTime * 0.32);
      float wave2 = sin(pWarped.x * 4.5 - fbm(pWarped * 3.0 - uTime * 0.14) * 2.8 + uTime * 0.25);
      float curtain1 = exp(-abs(pWarped.y - 0.12 - wave1 * 0.22) * 5.2);
      float curtain2 = exp(-abs(pWarped.y + 0.08 - wave2 * 0.18) * 6.5);
      float shimmer = 0.65 + 0.35 * sin(pWarped.x * 16.0 + uTime * 1.2);
      vec3 aurora = primL * curtain1 * shimmer + accL * curtain2 * 0.8;
      col += aurora * (0.20 + 0.30 * uArmed + 0.24 * uEnergy + 0.60 * uRupture);
      alpha = max(alpha, (curtain1 * 0.22 + curtain2 * 0.16) * (0.28 + 0.72 * max(uDark, uCutscene)));
    } else if (uMode == 2) {
      float silk = fbm(vec2(pWarped.x * 2.6 + uTime * 0.14, pWarped.y * 1.9 - uTime * 0.11));
      float ribbon = smoothstep(0.46, 0.72, sin(silk * 7.5 + pWarped.y * 3.0) * 0.5 + 0.5);
      vec3 silkCol = mix(activePrim, accL, ribbon * 0.65);
      col += silkCol * radialMask * (0.22 + 0.30 * uArmed + 0.28 * uEnergy + 0.50 * uRupture);
      alpha = max(alpha, radialMask * (0.14 + 0.32 * max(uDark, uCutscene)));
    } else if (uMode == 3) {
      float c1 = fbm(pWarped * 3.4 + vec2(uTime * 0.16, -uTime * 0.12));
      float c2 = fbm(pWarped * 5.2 - vec2(uTime * 0.12, uTime * 0.18));
      float caustic = pow(clamp(c1 * c2 * 2.6, 0.0, 1.0), 2.2);
      col += mix(primL, accL, c1) * caustic * (0.38 + 0.35 * uEnergy + 0.78 * uRupture);
      alpha = max(alpha, caustic * (0.18 + 0.24 * max(uDark, uCutscene)));
    } else if (uMode == 4) {
      float ring = exp(-abs(dist - (0.22 + 0.015 * sin(uTime * 1.4))) * 68.0);
      float crossH = exp(-abs(pWarped.y) * 110.0) * exp(-dist * 3.4);
      col += accL * (ring * 0.55 + crossH * 0.4) * (0.35 + 0.65 * uArmed + 0.35 * uEnergy + 0.85 * uRupture);
      alpha = max(alpha, (ring + crossH) * (0.16 + 0.22 * max(uDark, uCutscene)));
    } else {
      vec2 angDir0 = vec2(cos(angle), sin(angle));
      float flow = fbm(angDir0 * 1.8 + vec2(dist * 3.2 - uTime * 0.35));
      float glow = exp(-dist * dist * 7.5) * (0.72 + 0.28 * flow);
      col += mix(primL, accL, 0.55 + 0.35 * flow) * glow * (0.38 + 0.38 * uArmed + 0.35 * uEnergy + 0.55 * uRupture);
      alpha = max(alpha, glow * (0.14 + 0.28 * max(uDark, uCutscene)));
    }

    // ---------------------------------------------------------
    // 2. Sync Charging Arc, Armed Ripple & Summoning Astrolabe
    // ---------------------------------------------------------
    if (uCharge > 0.001) {
      float chargeR = mix(0.32, 0.20, uCharge);
      float ringD = abs(dist - chargeR);
      float arc = smoothstep(-0.2, 0.85, sin(angle * 2.0 - uTime * 4.2));
      float chargeGlow = exp(-ringD * 68.0) * (0.35 + 0.65 * arc) * uCharge;
      col += mix(accL, vec3(1.0, 0.99, 0.94), 0.55) * chargeGlow * 1.45;
      alpha = max(alpha, chargeGlow * (0.35 + 0.35 * uDark));
    }

    if (uArmWave > 0.001 && uArmWave < 1.35) {
      float wFade = smoothstep(0.0, 0.08, uArmWave) * (1.0 - smoothstep(0.65, 1.32, uArmWave));
      float wRing = exp(-pow((dist - (0.18 + uArmWave * 0.42)) * 54.0, 2.0));
      col += mix(accL, vec3(1.0, 0.98, 0.92), 0.5) * wRing * wFade * 1.1;
      alpha = max(alpha, wRing * wFade * (0.32 + 0.38 * uDark));
    }

    if (uAstrolabe > 0.001) {
      float astro = astrolabePattern(pWarped, dist, angle, uTierLevel, uTime);
      vec3 astroCol = mix(activePrim * 1.45, activeAcc * 1.55, 0.55);
      col += astroCol * astro * uAstrolabe * (0.78 + uEnergy * 0.28);
      alpha = max(alpha, clamp(astro * uAstrolabe * 0.88, 0.0, 0.96));
    }

    if (uEnergy > 0.001) {
      float swAng = angle - uTime * (0.45 + uEnergy * 0.45);
      float swirl = fbm(vec2(cos(swAng), sin(swAng)) * 2.4 + vec2(dist * 3.5 - uTime * 0.85));
      float coronaR = 0.19 + 0.05 * min(uEnergy, 1.5);
      float corona = exp(-pow((dist - coronaR) * (9.2 - min(uEnergy, 1.2) * 2.4), 2.0)) * (0.5 + 0.6 * swirl);
      float eb = min(uEnergy, 1.7);
      col += mix(activePrim * 1.3, vec3(1.0, 0.98, 0.92), clamp(eb * 0.36, 0.0, 0.78)) * corona * eb * 0.85;
      alpha = max(alpha, clamp(corona * eb * 0.58, 0.0, 0.9));
    }

    if (uStagePulse > 0.001 && uStagePulse < 1.38) {
      float sFade = smoothstep(0.0, 0.06, uStagePulse) * (1.0 - smoothstep(0.45, 1.32, uStagePulse));
      float sRing = exp(-pow((dist - (0.08 + uStagePulse * 0.88)) * 84.0, 2.0));
      float sInner = exp(-pow((dist - (0.08 + uStagePulse * 0.68)) * 110.0, 2.0)) * 0.42;
      vec3 pulseCol = mix(activeAcc * 1.3, vec3(1.0, 0.99, 0.96), 0.45);
      col += pulseCol * (sRing + sInner) * sFade * (0.85 + uEnergy * 0.22);
      alpha = max(alpha, clamp((sRing + sInner) * sFade * 0.65, 0.0, 0.9));
    }

    // ---------------------------------------------------------
    // 3. Sky-Piercing Vertical Pillar & Horizontal Anamorphic Flare
    // ---------------------------------------------------------
    if (uPillar > 0.001) {
      float widthTight = mix(42.0, 18.0, clamp(uPillar * 0.55, 0.0, 1.0));
      float beamCore = exp(-abs(pWarped.x) * (widthTight * 2.4));
      float beamHalo = exp(-abs(pWarped.x) * widthTight) * 0.48;
      float beamNoise = 0.78 + 0.22 * fbm(vec2(pWarped.x * 12.0, pWarped.y * 3.0 - uTime * 2.6));
      vec3 pillarCol = mix(activePrim * 1.35, vec3(1.0, 0.99, 0.95), beamCore * 0.65);
      col += pillarCol * (beamCore * 1.15 + beamHalo * 0.65) * beamNoise * min(uPillar, 1.4);
      alpha = max(alpha, clamp((beamCore + beamHalo) * uPillar * 0.8, 0.0, 0.98));
    }

    if (uAnamorphic > 0.001) {
      float streakY = exp(-abs(pWarped.y) * 115.0) * exp(-abs(pWarped.x) * 1.3);
      float streakGlow = exp(-abs(pWarped.y) * 28.0) * exp(-abs(pWarped.x) * 2.4) * 0.36;
      float diamond = exp(-(abs(pWarped.x) + abs(pWarped.y)) * 16.0) * 0.55;
      vec3 flareCol = mix(activeAcc * 1.35, vec3(1.0, 0.99, 0.96), 0.55);
      col += flareCol * (streakY * 1.7 + streakGlow + diamond) * min(uAnamorphic, 1.5);
      alpha = max(alpha, clamp((streakY + streakGlow + diamond) * uAnamorphic * 0.84, 0.0, 0.98));
    }

    // ---------------------------------------------------------
    // 4. Voronoi Molten Fracture Web
    // ---------------------------------------------------------
    if (uCrack > 0.001) {
      float cNorm = min(uCrack, 1.45);
      float radiusMask = smoothstep(0.32 + cNorm * 1.15, 0.12 + cNorm * 0.22, dist);
      float edge1 = voronoiEdge(pWarped * 5.4 + vec2(0.4, -0.2));
      float edge2 = voronoiEdge(pWarped * 10.8 - vec2(1.1, 0.7));
      float crackLine1 = smoothstep(0.036 * (0.45 + cNorm * 0.7), 0.004, edge1);
      float crackLine2 = smoothstep(0.026 * cNorm, 0.003, edge2) * smoothstep(0.35, 1.0, cNorm) * 0.72;
      float crackEnergy = (crackLine1 + crackLine2) * radiusMask * cNorm;

      vec3 molten = mix(activePrim * 1.65, vec3(1.0, 0.98, 0.92), clamp(crackEnergy * 0.65, 0.0, 0.85));
      col += molten * crackEnergy * (1.75 + cNorm * 0.55);
      alpha = max(alpha, clamp(crackEnergy * 1.05, 0.0, 0.98));

      float coreImplode = exp(-dist * dist * 24.0) * cNorm * 0.55;
      col += mix(activeAcc, vec3(1.0, 0.99, 0.95), 0.55) * coreImplode;
      alpha = max(alpha, clamp(coreImplode * 0.75, 0.0, 0.95));
    }

    // ---------------------------------------------------------
    // 5. Seamless 360° Volumetric Crepuscular God-Rays
    // ---------------------------------------------------------
    if (uRupture > 0.001) {
      vec2 rayDir1 = vec2(cos(angle + uTime * 0.11), sin(angle + uTime * 0.11));
      vec2 rayDir2 = vec2(cos(angle - uTime * 0.08), sin(angle - uTime * 0.08));
      float rayNoise1 = fbm(rayDir1 * 2.8 + vec2(dist * 0.65 - uTime * 0.42, -dist * 0.4));
      float rayNoise2 = fbm(rayDir2 * 5.6 + vec2(-dist * 0.9 + uTime * 0.58, dist * 0.5));
      float rays = pow(clamp(rayNoise1 * 0.65 + rayNoise2 * 0.58, 0.0, 1.0), 1.85);
      float beams = 0.32 + 0.68 * pow(0.5 + 0.5 * sin(angle * 14.0 + rayNoise1 * 3.8), 2.3);
      float falloffScale = mix(1.65, 0.88, clamp(uRupture * 0.55, 0.0, 1.0));
      float rayFalloff = exp(-dist * falloffScale) * (0.28 + 0.72 * smoothstep(0.0, 0.09, dist));
      float volumetric = rays * beams * rayFalloff * uRupture;

      vec3 rayColor = mix(activePrim * 1.45, vec3(1.0, 0.98, 0.92), exp(-dist * 1.8));
      col += rayColor * volumetric * 3.4;
      alpha = max(alpha, clamp(volumetric * 1.48, 0.0, 0.98));

      float nebula = exp(-dist * dist * (3.2 - min(uRupture, 1.5) * 0.6)) * uRupture;
      col += mix(activePrim * 1.2, activeAcc, 0.55) * nebula * 0.78;
      alpha = max(alpha, clamp(nebula * 0.80, 0.0, 0.95));
    }

    // ---------------------------------------------------------
    // 6. Up to 3 Staggered Prismatic Gravitational Shockwaves
    // ---------------------------------------------------------
    vec4 w1 = prismaticWave(dist, uShock, 1.0, 1.0, activePrim, activeAcc);
    vec4 w2 = prismaticWave(dist, uShock2, 1.18, 0.88, activeAcc, vec3(1.0, 0.97, 0.88));
    vec4 w3 = prismaticWave(dist, uShock3, 1.32, 0.78, activePrim, vec3(1.0, 0.99, 0.95));
    col += w1.rgb + w2.rgb + w3.rgb;
    alpha = max(alpha, max(w1.a, max(w2.a, w3.a)));

    // ---------------------------------------------------------
    // 7. Supernova Peak Bloom
    // ---------------------------------------------------------
    if (uFlash > 0.001) {
      float bloom = exp(-dist * dist * max(0.32, 1.8 - uFlash * 1.05)) * uFlash;
      vec3 flashCol = mix(activeAcc * 1.15, vec3(1.0, 0.99, 0.96), 0.82);
      col += flashCol * bloom * 1.85;
      alpha = max(alpha, clamp(bloom * 0.98, 0.0, 0.99));
    }

    // ---------------------------------------------------------
    // 8. ANIME GACHA IMPACT FRAME / HIT-STOP (Stark graphic starburst!)
    // ---------------------------------------------------------
    if (uImpactFrame > 0.001) {
      float speedLines = smoothstep(0.62, 0.96, sin(angle * 42.0 + sin(angle * 11.0) * 2.5));
      float radialBurst = speedLines * smoothstep(0.14, 0.55, dist);
      float starCore = exp(-dist * dist * 46.0) * 3.5;
      float ringCut = exp(-pow((dist - mix(0.28, 0.11, uImpactFrame)) * 75.0, 2.0)) * 2.2;
      float horizSlash = exp(-abs(p.y) * 140.0) * 2.4;
      vec3 impactCol = vec3(0.015, 0.018, 0.03)
        + mix(activeAcc, vec3(1.0), 0.78) * (radialBurst * 1.5 + starCore + ringCut + horizSlash);
      col = mix(col, impactCol, clamp(uImpactFrame * 1.15, 0.0, 0.96));
      alpha = max(alpha, clamp(uImpactFrame * 0.98, 0.0, 0.99));
    }

    // Filmic ACES highlight compression (vivid sapphire/violet/gold/rainbow hue!)
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    alpha = clamp(alpha * uVisibility, 0.0, 0.99);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const COMET_TAIL_VERTEX = /* glsl */ `
  attribute float aProgress; // 0 = blazing head at medallion, 1 = fading stardust tail
  attribute float aSide;     // -1 or +1 across ribbon width

  varying float vProgress;
  varying float vSide;

  void main() {
    vProgress = aProgress;
    vSide = aSide;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const COMET_TAIL_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform vec3  uColPrimary;
  uniform vec3  uColAccent;
  uniform float uPrismatic;
  uniform float uTailAlpha;
  uniform float uTime;

  varying float vProgress;
  varying float vSide;

  vec3 rainbow(float t) {
    return 0.56 + 0.44 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    if (uTailAlpha <= 0.005) discard;
    float edge = exp(-vSide * vSide * 5.2);
    float core = exp(-vSide * vSide * 26.0);
    float along = pow(1.0 - vProgress, 1.55) * smoothstep(0.0, 0.04, vProgress);
    vec3 spec = rainbow(vProgress * 1.6 - uTime * 0.45);
    vec3 base = mix(uColAccent, uColPrimary, smoothstep(0.0, 0.7, vProgress));
    base = mix(base, spec, uPrismatic * 0.72);
    vec3 col = mix(base, vec3(1.0, 0.99, 0.96), core * 0.85);
    float alpha = (edge * 0.72 + core * 0.78) * along * uTailAlpha;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const WARP_STREAK_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aAngle;
  attribute float aRadius;
  attribute float aEnd;

  uniform float uTime;
  uniform float uWarpSpeed;
  uniform float uWarpAlpha;
  uniform float uImpactFrame;

  varying float vEnd;
  varying float vSeed;
  varying float vAlpha;

  void main() {
    float speed = max(0.16, uWarpSpeed * (1.0 - uImpactFrame * 0.88));
    float cycle = fract(aSeed + uTime * (0.18 + fract(aSeed * 7.3) * 0.24) * speed);
    float zHead = mix(-36.0, 6.2, cycle);
    float streakLen = (1.1 + uWarpSpeed * 1.25) * (0.55 + fract(aSeed * 13.7) * 0.75);
    float z = zHead - aEnd * streakLen;

    float twist = aAngle + z * 0.025 + uTime * 0.18;
    float r = aRadius * (1.0 + (1.0 - cycle) * 0.25);
    vec3 pos = vec3(cos(twist) * r, sin(twist) * r, z);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    vEnd = aEnd;
    vSeed = aSeed;
    vAlpha = uWarpAlpha * smoothstep(0.0, 0.16, cycle) * (1.0 - smoothstep(0.84, 1.0, cycle));
  }
`;

export const WARP_STREAK_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform vec3  uColPrimary;
  uniform vec3  uColAccent;
  uniform float uPrismatic;
  uniform float uTime;

  varying float vEnd;
  varying float vSeed;
  varying float vAlpha;

  vec3 rainbow(float t) {
    return 0.56 + 0.44 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    if (vAlpha <= 0.005) discard;
    float tailFade = pow(1.0 - vEnd, 1.65);
    vec3 base = mix(uColPrimary, uColAccent, fract(vSeed * 5.3));
    vec3 spec = rainbow(vSeed + uTime * 0.38);
    vec3 col = mix(base, spec, uPrismatic * 0.75);
    col = mix(col, vec3(1.0, 0.99, 0.96), (1.0 - vEnd) * 0.65);
    gl_FragColor = vec4(col, tailFade * vAlpha * 0.85);
  }
`;

export const PARTICLE_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aTierGate;
  attribute vec3  aBurstDir;
  attribute float aRadius;
  attribute float aSize;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3  uCenter3D;     // Tracks arcing shooting-star medallion in 3D space!
  uniform float uActiveRatio;
  uniform float uSyncPull;
  uniform float uImplode;
  uniform float uSingularity;
  uniform float uExplode;
  uniform float uBurstPower;
  uniform float uSettle;
  uniform int   uMode;

  varying float vAlpha;
  varying float vMix;
  varying float vBokeh;
  varying float vSeed;

  void main() {
    float gateAlpha = smoothstep(aTierGate - 0.04, aTierGate + 0.04, uActiveRatio);
    if (gateAlpha <= 0.001) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vMix = 0.0;
      vBokeh = 0.0;
      vSeed = 0.0;
      return;
    }

    float speedMult = 1.0 + uImplode * 1.15;
    float angle = aSeed * 6.2831853 + uTime * (0.22 + aSeed * 0.34) * speedMult;
    float r = aRadius * (1.0 + aTierGate * 0.35);

    vec3 pos = vec3(
      cos(angle) * r,
      sin(angle) * r * 0.86 + sin(uTime * 0.5 + aSeed * 12.0) * 0.25,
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

    if (uImplode > 0.001) {
      float imp = min(uImplode, 1.5);
      float tight = mix(1.0, 0.28, clamp(imp * 0.60, 0.0, 0.88));
      float twist = imp * (3.2 + aTierGate * 2.8);
      float ca = cos(twist);
      float sa = sin(twist);
      pos.xy = (mat2(ca, -sa, sa, ca) * pos.xy) * tight;
      pos.z *= mix(1.0, 0.35, min(imp, 1.0));
    }

    if (uSingularity > 0.001) {
      pos *= mix(1.0, 0.07, uSingularity * uSingularity);
    }

    if (uExplode > 0.001) {
      float easeOut = 1.0 - pow(1.0 - min(uExplode, 1.0), 3.0);
      float speed = (2.8 + fract(aSeed * 17.3) * 7.0) * (0.72 + uBurstPower * 0.55);
      vec3 burst = aBurstDir * (easeOut * speed);
      burst.y += (uMode == 2 ? 0.95 : (uMode == 1 ? -0.6 : -0.35)) * uExplode * uExplode;
      pos = mix(pos * 0.18, burst, smoothstep(0.0, 0.10, uExplode));
    }

    pos += uCenter3D;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(0.55, -mvPos.z);
    float twinkle = 0.65 + 0.35 * sin(uTime * 3.2 + aSeed * 41.0);
    float burstScale = 1.0 + uExplode * (0.65 + uBurstPower * 0.45) + min(uImplode, 1.5) * 0.32;
    gl_PointSize = clamp((aSize * burstScale * uPixelRatio * 18.0) / depth, 1.5, 48.0);

    vBokeh = smoothstep(3.2, 1.15, depth);
    vMix = fract(aSeed * 7.13);
    vSeed = aSeed;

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
  uniform float uPrismatic;
  uniform float uTime;

  varying float vAlpha;
  varying float vMix;
  varying float vBokeh;
  varying float vSeed;

  vec3 rainbow(float t) {
    return 0.56 + 0.44 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    if (vAlpha <= 0.001) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = smoothstep(0.24, 0.0, d);
    float halo = pow(max(0.0, 1.0 - d * 2.0), mix(2.2, 1.25, vBokeh));
    float shape = halo * 0.75 + core * 0.65;

    vec3 baseCol = mix(uColPrimary, uColAccent, vMix);
    vec3 prism = rainbow(vSeed + uTime * 0.32);
    baseCol = mix(baseCol, prism, uPrismatic * 0.72);
    vec3 finalCol = mix(baseCol, vec3(1.0, 0.99, 0.96), core * (0.45 + 0.38 * uDark));

    float alpha = shape * vAlpha * mix(0.72, 0.96, uDark);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(finalCol, alpha);
  }
`;
