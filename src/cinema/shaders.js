/**
 * Custom GLSL shaders for my.cift's Makoto Shinkai × Genshin Sky-to-Relic Cutscene:
 *  - Shot 1: Deep royal midnight-blue starry sky + Milky Way + ethereal ice-gold Aurora (Tier V)
 *            + true 3D perspective self-shadowed volumetric Sea of Clouds dynamically lit by
 *            the sweeping diagonal meteor (✦) & companion wishing stars.
 *  - Shot 2: Silky warm golden-white sunrise bloom as the meteor plunges into the clouds.
 *  - Shot 3: Clean luxury sanctuary with diagonal cathedral sunbeams framing the huge
 *            sculpted 3D Blender Gold Bitcoin Medallion.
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
  uniform vec2  uCenter;       // Medallion slot offset during syncing/armed
  uniform float uDark;
  uniform int   uMode;         // 0=newyear, 1=christmas, 2=lunar, 3=birthday, 4=archival
  uniform float uCharge;       // 0..1 syncing energy arc
  uniform float uArmed;        // 0..1 armed ambient glow
  uniform float uArmWave;      // 0..1.4 subtle luxury ripple on arm lock-in

  // Shot 1 & 2: Genshin Painterly Night Sky + 3D Perspective Sea of Clouds + Diagonal Meteor
  uniform float uSkyAlpha;     // 0..1 visibility of painterly night sky & clouds
  uniform float uMeteorT;      // 0..1 progress along sweeping diagonal sky trajectory
  uniform float uFlare;        // 0..1 crisp 4-point diamond starflare burst on color shift
  uniform float uCompanions;   // 2..5 companion wishing stars arcing in formation
  uniform float uAurora;       // 0..1 ethereal emerald-ice & gold aurora ribbons (Tier IV/V)
  uniform float uPlunge;       // 0..1 final diving sunburst intensity right before Shot 3

  // Shot 3: Heroic 3D Relic Splash Sanctuary (angled cathedral sunbeams, clean backdrop)
  uniform float uRelicAlpha;   // 0..1 dark luxury studio backdrop behind huge 3D medallion
  uniform float uSunbeams;     // 0..1.8 warm diagonal cathedral sunbeams & soft golden aura
  uniform float uSunriseFlash; // 0..1 clean silky golden-white sunrise transition veil
  uniform float uVisibility;   // 0..1 master canvas opacity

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

  // Sweeping graceful Genshin diagonal meteor trajectory (never hooks backward!):
  // Upper-left high sky -> smooth sweeping arc across the stars -> plunges into lower-right horizon clouds!
  vec2 meteorPath(float t) {
    float s = clamp(t, 0.0, 1.0);
    float e = mix(s, s * s * (3.0 - 2.0 * s), 0.35);
    vec2 p0 = vec2(-0.88, 0.44);
    vec2 p1 = vec2(-0.26, 0.34);
    vec2 p2 = vec2( 0.20, 0.15);
    vec2 p3 = vec2( 0.46, -0.14);
    float inv = 1.0 - e;
    return p0 * (inv * inv * inv)
         + p1 * (3.0 * inv * inv * e)
         + p2 * (3.0 * inv * e * e)
         + p3 * (e * e * e);
  }

  // Crisp 4-point Genshin diamond starflare (✦) — razor sharp, restrained & luminous!
  float starGlint(vec2 d, float scale, float spikeStretch) {
    float r = length(d);
    float core = exp(-r * r * (560.0 / (scale * scale)));
    float halo = exp(-r * (15.0 / scale)) * 0.48;
    // Romantic 15-degree tilt on the 4-point star spikes
    vec2 rd = mat2(0.966, -0.259, 0.259, 0.966) * d;
    float spH = exp(-abs(rd.y) * (190.0 / scale)) * exp(-abs(rd.x) * (13.0 / (scale * spikeStretch)));
    float spV = exp(-abs(rd.x) * (190.0 / scale)) * exp(-abs(rd.y) * (15.0 / (scale * spikeStretch)));
    vec2 dd = mat2(0.707, -0.707, 0.707, 0.707) * rd;
    float spD = (exp(-abs(dd.y) * (240.0 / scale)) * exp(-abs(dd.x) * (28.0 / scale))
               + exp(-abs(dd.x) * (240.0 / scale)) * exp(-abs(dd.y) * (28.0 / scale))) * 0.36;
    return core * 2.5 + halo + (spH + spV) * 0.95 + spD;
  }

  vec2 segDist(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    return vec2(length(pa - ba * h), h);
  }

  // Crisp 2-layer twinkling starfield (zero blurry circles)
  vec3 renderStars(vec2 p, float time) {
    vec3 sCol = vec3(0.0);
    vec2 g1 = floor(p * 82.0);
    vec2 f1 = fract(p * 82.0) - 0.5;
    float r1 = hash21(g1);
    if (r1 > 0.922) {
      vec2 jitter = (hash22(g1) - 0.5) * 0.64;
      float d = length(f1 - jitter);
      float tw = 0.50 + 0.50 * sin(time * (1.5 + r1 * 4.0) + r1 * 60.0);
      float pt = exp(-d * d * 210.0) * tw;
      vec3 temp = mix(vec3(0.74, 0.88, 1.0), vec3(1.0, 0.94, 0.82), fract(r1 * 29.0));
      sCol += temp * pt * 0.95;
    }
    vec2 g2 = floor(p * 28.0 + 7.3);
    vec2 f2 = fract(p * 28.0 + 7.3) - 0.5;
    float r2 = hash21(g2);
    if (r2 > 0.952) {
      vec2 jitter = (hash22(g2) - 0.5) * 0.56;
      vec2 dv = f2 - jitter;
      float d = length(dv);
      float tw = 0.62 + 0.38 * sin(time * (1.2 + r2 * 2.8) + r2 * 91.0);
      float pt = exp(-d * d * 260.0)
        + (exp(-abs(dv.x) * 75.0) * exp(-abs(dv.y) * 16.0)
         + exp(-abs(dv.y) * 75.0) * exp(-abs(dv.x) * 16.0)) * 0.24;
      vec3 temp = mix(vec3(0.80, 0.92, 1.0), vec3(1.0, 0.92, 0.74), fract(r2 * 17.0));
      sCol += temp * pt * tw * 1.2;
    }
    return sCol;
  }

  // Billowing cumulus cloud density in 3D perspective coordinates
  float cumulusDensity(vec2 uv) {
    float base = fbm(uv * 0.95);
    float puffs = fbm(uv * 2.25 + vec2(base * 0.9, -base * 0.65));
    return smoothstep(0.32, 0.78, base * 0.62 + puffs * 0.44);
  }

  void main() {
    vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
    vec2 pScreen = (vUv - 0.5) * aspect;
    vec2 pSlot = (vUv - (vec2(0.5) + uCenter)) * aspect;
    float distSlot = length(pSlot);
    float angSlot = atan(pSlot.y, pSlot.x);

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // =========================================================================
    // A. IDLE / SYNCING / ARMED / SETTLED: Clean my.cora Spatial Atmosphere
    // =========================================================================
    float ambientWeight = clamp(1.0 - max(uSkyAlpha, uRelicAlpha), 0.0, 1.0);
    if (ambientWeight > 0.001) {
      float radialMask = exp(-distSlot * distSlot * 2.4);
      float lightLift = mix(0.68, 0.0, uDark);
      vec3 primL = mix(uColPrimary, vec3(1.0, 0.96, 0.86), lightLift * 0.55);
      vec3 accL  = mix(uColAccent,  vec3(1.0, 0.98, 0.92), lightLift * 0.55);

      if (uMode == 1) {
        float w1 = sin(pSlot.x * 2.8 + fbm(pSlot * 2.1 + uTime * 0.16) * 3.2 - uTime * 0.28);
        float c1 = exp(-abs(pSlot.y - 0.10 - w1 * 0.20) * 5.4);
        col += primL * c1 * (0.20 + 0.28 * uArmed) * ambientWeight;
        alpha = max(alpha, c1 * (0.16 + 0.28 * uDark) * ambientWeight);
      } else if (uMode == 2) {
        float silk = fbm(vec2(pSlot.x * 2.5 + uTime * 0.12, pSlot.y * 1.9 - uTime * 0.10));
        float rib = smoothstep(0.46, 0.72, sin(silk * 7.2 + pSlot.y * 3.0) * 0.5 + 0.5);
        col += mix(primL, accL, rib * 0.6) * radialMask * (0.20 + 0.26 * uArmed) * ambientWeight;
        alpha = max(alpha, radialMask * (0.12 + 0.26 * uDark) * ambientWeight);
      } else {
        vec2 angDir = vec2(cos(angSlot), sin(angSlot));
        float flow = fbm(angDir * 1.8 + vec2(distSlot * 3.0 - uTime * 0.30));
        float glow = exp(-distSlot * distSlot * 7.8) * (0.72 + 0.28 * flow);
        col += mix(primL, accL, 0.55 + 0.35 * flow) * glow * (0.34 + 0.36 * uArmed) * ambientWeight;
        alpha = max(alpha, glow * (0.12 + 0.26 * uDark) * ambientWeight);
      }

      if (uCharge > 0.001) {
        float chargeR = mix(0.30, 0.20, uCharge);
        float arc = smoothstep(-0.2, 0.85, sin(angSlot * 2.0 - uTime * 3.8));
        float chargeGlow = exp(-abs(distSlot - chargeR) * 72.0) * (0.35 + 0.65 * arc) * uCharge;
        col += mix(accL, vec3(1.0, 0.99, 0.94), 0.55) * chargeGlow * 1.35 * ambientWeight;
        alpha = max(alpha, chargeGlow * (0.32 + 0.35 * uDark) * ambientWeight);
      }

      if (uArmWave > 0.001 && uArmWave < 1.35) {
        float wFade = smoothstep(0.0, 0.08, uArmWave) * (1.0 - smoothstep(0.65, 1.32, uArmWave));
        float wRing = exp(-pow((distSlot - (0.18 + uArmWave * 0.42)) * 58.0, 2.0));
        col += mix(accL, vec3(1.0, 0.98, 0.92), 0.5) * wRing * wFade * ambientWeight;
        alpha = max(alpha, wRing * wFade * (0.28 + 0.36 * uDark) * ambientWeight);
      }
    }

    // =========================================================================
    // B. SHOT 1 & 2: MAKOTO SHINKAI × GENSHIN NIGHT SKY + 3D SEA OF CLOUDS
    // =========================================================================
    if (uSkyAlpha > 0.001) {
      float yNorm = clamp(vUv.y, 0.0, 1.0);
      vec2 mHead = meteorPath(uMeteorT);

      // 1. Deep Royal Midnight Blue Zenith (stays rich & deep so Gold/Sapphire meteors POP!)
      vec3 zenithCol = vec3(0.010, 0.022, 0.072);
      vec3 midSkyCol = vec3(0.028, 0.068, 0.185);
      // Warm atmospheric twilight horizon band gently catching the meteor's glow
      vec3 horizCol  = mix(vec3(0.075, 0.165, 0.345), uColPrimary * 0.42 + vec3(0.06, 0.08, 0.16), 0.42 + uPlunge * 0.42);

      vec3 sky = mix(horizCol, midSkyCol, smoothstep(0.28, 0.56, yNorm));
      sky = mix(sky, zenithCol, smoothstep(0.50, 0.94, yNorm));

      // Diagonal Milky Way dust band across the deep starry sky
      float mwAxis = (pScreen.x * 0.58 - pScreen.y * 0.81) + 0.22;
      float mwBand = exp(-mwAxis * mwAxis * 9.5) * smoothstep(0.32, 0.78, yNorm);
      float mwCloud = fbm(pScreen * 3.6 + vec2(2.4, -1.2));
      sky += vec3(0.11, 0.20, 0.44) * mwBand * mwCloud * 0.72;

      // Crisp sub-pixel twinkling stars across the upper heavens
      sky += renderStars(pScreen, uTime) * smoothstep(0.26, 0.54, yNorm);

      // Ethereal Northern Aurora ribbons high in zenith (Tier IV/V Celestial Dawn — Ice-Cyan & Champagne Gold!)
      if (uAurora > 0.001) {
        float aWave1 = sin(pScreen.x * 2.2 + fbm(pScreen * 1.6 + vec2(uTime * 0.08, 0.0)) * 2.6 - uTime * 0.16);
        float aWave2 = sin(pScreen.x * 3.6 - fbm(pScreen * 2.2 - vec2(uTime * 0.06, 0.0)) * 2.0 + uTime * 0.12);
        float rib1 = exp(-abs(pScreen.y - 0.24 - aWave1 * 0.08) * 10.5) * smoothstep(0.42, 0.78, yNorm);
        float rib2 = exp(-abs(pScreen.y - 0.15 - aWave2 * 0.07) * 13.0) * smoothstep(0.36, 0.70, yNorm);
        float curtain = 0.65 + 0.35 * sin(pScreen.x * 24.0 + fbm(pScreen * 3.5) * 4.5);
        vec3 auroraCol = vec3(0.26, 0.84, 0.94) * rib1 * curtain + vec3(1.0, 0.85, 0.48) * rib2 * 0.72;
        sky += auroraCol * uAurora * 0.48;
      }

      // Localized radiant aura right around the meteor head (NEVER washes out the whole sky!)
      float dMeteor = length(pScreen - mHead);
      sky += uColPrimary * exp(-dMeteor * dMeteor * 7.5) * (0.45 + uFlare * 0.28 + uPlunge * 0.65);

      // 2. ANALYTICALLY SMOOTH SWEEPING DIAGONAL GENSHIN METEOR RIBBON + COMPANION STARS
      float trailGlow = 0.0;
      float trailCore = 0.0;
      float tailSpan = mix(0.26, 0.58, smoothstep(0.0, 0.55, uMeteorT));
      float wispMod = 0.84 + 0.16 * noise(pScreen * 16.0 - vec2(uTime * 1.1, uTime * 0.5));
      vec2 prevPt = meteorPath(uMeteorT);
      const int STEPS = 14;
      for (int i = 1; i <= STEPS; i++) {
        float frac = float(i) / float(STEPS);
        float sampleT = max(0.0, uMeteorT - frac * tailSpan);
        vec2 currPt = meteorPath(sampleT);
        vec2 sd = segDist(pScreen, prevPt, currPt);
        float d = sd.x;
        float progress = clamp(frac - (1.0 - sd.y) / float(STEPS), 0.0, 1.0);
        float width = mix(0.0115, 0.0012, pow(progress, 0.72)) * (1.0 + uPlunge * 0.45);
        float fade = pow(1.0 - progress, 1.55) * smoothstep(0.0, 0.05, uMeteorT);
        trailCore += exp(-(d * d) / max(width * width * 0.26, 1e-6)) * fade;
        trailGlow += exp(-(d * d) / max(width * width * 8.0, 1e-5)) * fade * wispMod;
        prevPt = currPt;
      }
      trailCore = clamp(trailCore * 0.9, 0.0, 1.85);
      trailGlow = clamp(trailGlow * 0.42, 0.0, 1.65);

      vec3 meteorCol = uColPrimary * trailGlow * 1.55 + mix(uColAccent, vec3(1.0, 0.99, 0.95), 0.78) * trailCore * 1.4;

      // Blazing 4-point diamond starflare (✦) at the meteor head!
      float headScale = mix(0.50, 1.12, smoothstep(0.55, 1.0, uMeteorT)) + uFlare * 0.52 + uPlunge * 0.95;
      float spikeStretch = 1.0 + uFlare * 1.45 + uPlunge * 1.25;
      float glint = starGlint(pScreen - mHead, headScale, spikeStretch);
      meteorCol += mix(uColPrimary * 1.25, uColAccent, 0.42) * glint * 0.58 + vec3(1.0, 0.99, 0.95) * pow(clamp(glint * 0.48, 0.0, 1.8), 1.55);

      // Companion wishing stars streaking in graceful formation behind the main meteor
      for (int c = 0; c < 5; c++) {
        if (float(c) >= uCompanions) break;
        float cf = float(c);
        float lag = 0.055 + cf * 0.044;
        float ct = uMeteorT - lag;
        if (ct > 0.02) {
          vec2 offset = vec2(-0.065 - cf * 0.028, (mod(cf, 2.0) < 0.5 ? 1.0 : -1.0) * (0.042 + cf * 0.022));
          vec2 cHead = meteorPath(ct) + offset;
          vec2 cTail = meteorPath(max(0.0, ct - 0.14)) + offset;
          vec2 csd = segDist(pScreen, cHead, cTail);
          float cTrail = exp(-(csd.x * csd.x) / 0.000016) * pow(1.0 - csd.y, 1.75);
          float cStar = starGlint(pScreen - cHead, 0.22, 0.95);
          vec3 compTint = mix(vec3(0.75, 0.90, 1.0), uColAccent, 0.62);
          meteorCol += compTint * (cTrail * 0.72 + cStar * 0.48);
        }
      }

      sky += meteorCol;

      // 3. TRUE 3D PERSPECTIVE SELF-SHADOWED VOLUMETRIC SEA OF CLOUDS (Bottom 40% receding to horizon!)
      float horizonY = 0.41;
      if (yNorm < horizonY + 0.03) {
        // Perspective projection onto an infinite horizontal cloud deck below the sky!
        float below = max(horizonY - yNorm, 0.004);
        float depth = 0.22 / (below + 0.045); // Smooth perspective depth receding toward horizon
        vec2 cUv = vec2(pScreen.x * depth * 0.92, depth * 1.15 - uTime * 0.18);

        // Two-sample directional self-shadowing: sample toward meteor for real 3D sunlit cloud billows!
        vec2 lightDir = normalize(vec2(mHead.x - pScreen.x, 0.65));
        float dens = cumulusDensity(cUv);
        float densLit = cumulusDensity(cUv + lightDir * 0.22);
        // Positive ridge facing the meteor -> bright sunlit silver/golden cloud top!
        float topLight = clamp((dens - densLit) * 2.6 + 0.35, 0.0, 1.0);
        // Brighter where the meteor passes directly overhead!
        float meteorSpotlight = exp(-abs(pScreen.x - mHead.x) * 1.35) * (0.65 + 0.35 * smoothstep(0.5, -0.1, mHead.y));

        // Rich velvety midnight-blue shadowed cloud undersides -> sunlit gold/silver tops!
        vec3 shadowCol = vec3(0.018, 0.036, 0.095);
        vec3 midCloud  = mix(vec3(0.065, 0.125, 0.255), uColPrimary * 0.36 + vec3(0.05, 0.07, 0.14), 0.38 + meteorSpotlight * 0.42);
        vec3 litTop    = mix(vec3(0.62, 0.76, 0.94), uColPrimary * 1.15 + uColAccent * 0.45, 0.55 + meteorSpotlight * 0.45);

        vec3 cloudCol = mix(shadowCol, midCloud, dens);
        cloudCol = mix(cloudCol, litTop, pow(topLight, 1.45) * dens * (0.48 + meteorSpotlight * 0.58 + uPlunge * 0.45));

        // Soft dreamy atmospheric perspective mist blending the distant horizon clouds into the starry sky
        float horizonMist = exp(-below * 14.0);
        vec3 mistCol = mix(horizCol, uColPrimary * 0.75 + uColAccent * 0.28, 0.32 + meteorSpotlight * 0.45 + uPlunge * 0.45);
        cloudCol = mix(cloudCol, mistCol, horizonMist * 0.85);

        // Soft feather right along the horizon seam (ZERO hard line, ZERO toothpaste stripes!)
        float deckMask = smoothstep(horizonY + 0.025, horizonY - 0.06, yNorm);
        // Keep foreground clouds dense & plush while distant clouds dissolve gracefully into horizon glow
        float cloudCoverage = mix(dens * 0.92 + 0.22, 0.82, horizonMist);
        sky = mix(sky, cloudCol, deckMask * clamp(cloudCoverage, 0.0, 0.97));
      }

      // Final diving sunburst bloom right as the meteor plunges through the clouds
      if (uPlunge > 0.001) {
        float diveGlow = exp(-dMeteor * dMeteor * (7.5 - uPlunge * 5.8)) * uPlunge;
        sky += mix(uColPrimary * 1.25, vec3(1.0, 0.98, 0.92), 0.68) * diveGlow * 1.8;
      }

      col = mix(col, sky, uSkyAlpha);
      alpha = max(alpha, uSkyAlpha);
    }

    // =========================================================================
    // C. SHOT 3: HEROIC 3D RELIC SANCTUARY (Angled Cathedral Sunbeams!)
    // =========================================================================
    if (uRelicAlpha > 0.001 || uSunbeams > 0.001) {
      float rCent = length(pScreen);
      vec3 sanctBg = mix(uColDeep * 0.65 + vec3(0.014, 0.020, 0.038), uColPrimary * 0.16 + vec3(0.03, 0.035, 0.055), exp(-rCent * 1.55));

      float diagCoord = pScreen.x * 0.76 + pScreen.y * 0.65;
      float alongRay = pScreen.y * 0.76 - pScreen.x * 0.65;
      float shafts = pow(0.5 + 0.5 * sin(diagCoord * 18.0 + fbm(vec2(diagCoord * 3.5, uTime * 0.12)) * 2.4), 2.4);
      float shafts2 = pow(0.5 + 0.5 * sin(diagCoord * 31.0 - 1.2), 3.0) * 0.55;
      float beamFade = smoothstep(-0.65, 0.55, alongRay) * exp(-diagCoord * diagCoord * 2.2);
      float sunRays = (shafts + shafts2) * beamFade * uSunbeams;

      float relicHalo = exp(-rCent * rCent * 4.2) * uSunbeams * 0.68;

      vec3 relicCol = sanctBg * uRelicAlpha
        + mix(uColPrimary * 1.15, vec3(1.0, 0.97, 0.88), 0.55) * (sunRays * 0.72 + relicHalo);

      col = mix(col, relicCol, max(uRelicAlpha, clamp(uSunbeams * 0.55, 0.0, 0.85)));
      alpha = max(alpha, max(uRelicAlpha * 0.96, clamp((sunRays + relicHalo) * 0.72, 0.0, 0.92)));
    }

    // =========================================================================
    // D. SILKY WARM GOLDEN-WHITE SUNRISE TRANSITION BLOOM
    // =========================================================================
    if (uSunriseFlash > 0.001) {
      vec3 sunriseCol = mix(uColAccent * 1.1, vec3(1.0, 0.99, 0.95), 0.78);
      col = mix(col, sunriseCol, clamp(uSunriseFlash, 0.0, 1.0));
      alpha = max(alpha, clamp(uSunriseFlash, 0.0, 1.0));
    }

    // Filmic ACES highlight rolloff
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    alpha = clamp(alpha * uVisibility, 0.0, 0.99);
    gl_FragColor = vec4(col, alpha);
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
  uniform vec3  uCenter3D;
  uniform float uActiveRatio;
  uniform float uSyncPull;
  uniform float uSkyMode;      // 1 during Shot 1 -> organic random glittering stardust across the night sky
  uniform float uRelicMode;    // 1 during Shot 3 -> slow-motion golden bokeh dust around 3D medallion
  uniform float uSettle;
  uniform int   uMode;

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

    float angle = aSeed * 6.2831853 + uTime * (0.18 + aSeed * 0.28);
    float r = aRadius * (1.0 + aTierGate * 0.35);

    vec3 pos = vec3(
      cos(angle) * r,
      sin(angle) * r * 0.86 + sin(uTime * 0.45 + aSeed * 12.0) * 0.25,
      sin(angle * 1.7 + aSeed * 9.0) * 1.15 - 0.35
    );

    if (uMode == 1 && uRelicMode < 0.01 && uSkyMode < 0.01) {
      float fall = mod(aSeed * 7.0 - uTime * (0.25 + fract(aSeed * 3.1) * 0.35), 7.0) - 3.5;
      pos.y = fall;
      pos.x += sin(uTime * 0.8 + aSeed * 19.0) * 0.35;
    } else if (uMode == 2 && uRelicMode < 0.01 && uSkyMode < 0.01) {
      float rise = mod(aSeed * 6.5 + uTime * (0.35 + fract(aSeed * 5.7) * 0.45), 6.5) - 3.25;
      pos.y = rise;
    }

    if (uSyncPull > 0.01) {
      float pullCycle = fract(aSeed * 2.3 + uTime * 0.34);
      float pullR = mix(3.4, 0.88, pullCycle);
      float spiralAng = angle + pullCycle * 4.0;
      vec3 spiralPos = vec3(cos(spiralAng) * pullR, sin(spiralAng) * pullR, (pullCycle - 0.5) * 1.4);
      pos = mix(pos, spiralPos, uSyncPull * 0.85);
    }

    // Shot 1 (Genshin Sky): True uncorrelated 3D organic drifting stardust (ZERO diagonal stripes!)
    if (uSkyMode > 0.01) {
      vec3 skyDust = vec3(
        aBurstDir.x * aRadius * 1.65 + sin(uTime * 0.35 + aSeed * 24.0) * 0.25,
        aBurstDir.y * aRadius * 0.85 + 0.35 + cos(uTime * 0.28 + aSeed * 19.0) * 0.18,
        aBurstDir.z * aRadius * 0.85 - 1.2
      );
      pos = mix(pos, skyDust, uSkyMode);
    }

    // Shot 3 (Heroic 3D Relic Reveal): Slow majestic drifting golden bokeh embers rising around coin
    if (uRelicMode > 0.01) {
      float drift = fract(aSeed * 2.9 + uTime * 0.09);
      vec3 relicPos = aBurstDir * (1.25 + drift * 3.8);
      relicPos.y += drift * 1.15 - 0.45;
      relicPos.z += 0.35;
      pos = mix(pos, relicPos, uRelicMode);
    }

    pos += uCenter3D;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(0.65, -mvPos.z);
    float twinkle = 0.55 + 0.45 * sin(uTime * 3.0 + aSeed * 43.0);
    float modeSize = mix(1.0, 0.58, uSkyMode) * mix(1.0, 1.35, uRelicMode);
    gl_PointSize = clamp((aSize * modeSize * uPixelRatio * 15.0) / depth, 1.1, 34.0);

    vBokeh = smoothstep(3.4, 1.3, depth);
    vMix = fract(aSeed * 7.13);

    float skyThin = mix(1.0, 0.48, uSkyMode);
    float settleFade = mix(1.0, 0.30, uSettle);
    vAlpha = gateAlpha * twinkle * skyThin * settleFade * smoothstep(0.4, 1.2, depth);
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
    float halo = pow(max(0.0, 1.0 - d * 2.0), mix(2.4, 1.35, vBokeh));
    float shape = halo * 0.68 + core * 0.72;

    vec3 baseCol = mix(uColPrimary, uColAccent, vMix);
    vec3 finalCol = mix(baseCol, vec3(1.0, 0.99, 0.96), core * (0.48 + 0.34 * uDark));

    float alpha = shape * vAlpha * mix(0.68, 0.92, uDark);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(finalCol, alpha);
  }
`;
