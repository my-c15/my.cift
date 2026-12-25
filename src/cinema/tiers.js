/**
 * Recent-transaction Genshin-Paced Gacha Rarity & Escalation Model for my.cift.
 * Deliberately unhurried, breathing, suspenseful timing (~5.6s to ~11.8s) so
 * recipients watch the shooting-star meteor glide across the starry night sky
 * before mutating color stage-by-stage (Sapphire -> Amethyst -> 5★ Gold -> Solar -> 6★ Celestial).
 */

export const TIER_LEVELS = [
  {
    level: 1,
    id: 'spark',
    roman: 'I',
    stars: 1,
    name: 'Spark',
    minUsd: 0,
    buildDuration: 3.20,
    impactDuration: 0,
    ruptureDuration: 2.40,
    particleRatio: 0.36,
    warpSpeed: 0.72,
    shockwaves: 1,
    power: 0.68,
    crackStrength: 0.24,
    rayStrength: 0.78,
    shatterScale: 0.80,
    cameraZoom: 4.55,
    colorPrimary: '#52b4ff',
    colorAccent: '#d6f0ff',
    colorMetal: '#c9e6ff',
    colorDeep: '#050d1e',
    prismatic: 0,
  },
  {
    level: 2,
    id: 'aurelia',
    roman: 'II',
    stars: 2,
    name: 'Aurelia',
    minUsd: 50,
    buildDuration: 4.60,
    impactDuration: 0,
    ruptureDuration: 2.60,
    particleRatio: 0.56,
    warpSpeed: 1.05,
    shockwaves: 1,
    power: 0.96,
    crackStrength: 0.52,
    rayStrength: 1.05,
    shatterScale: 0.98,
    cameraZoom: 4.10,
    colorPrimary: '#b56bff',
    colorAccent: '#f2d4ff',
    colorMetal: '#e4c2ff',
    colorDeep: '#120524',
    prismatic: 0,
  },
  {
    level: 3,
    id: 'crown',
    roman: 'III',
    stars: 3,
    name: 'Crown',
    minUsd: 250,
    buildDuration: 6.00,
    impactDuration: 0.28,
    ruptureDuration: 2.85,
    particleRatio: 0.76,
    warpSpeed: 1.45,
    shockwaves: 2,
    power: 1.28,
    crackStrength: 0.88,
    rayStrength: 1.38,
    shatterScale: 1.18,
    cameraZoom: 3.65,
    colorPrimary: '#ffc436',
    colorAccent: '#fff2be',
    colorMetal: '#f7d36b',
    colorDeep: '#1a0f02',
    prismatic: 0,
  },
  {
    level: 4,
    id: 'sovereign',
    roman: 'IV',
    stars: 4,
    name: 'Sovereign',
    minUsd: 1000,
    buildDuration: 7.00,
    impactDuration: 0.34,
    ruptureDuration: 3.05,
    particleRatio: 0.90,
    warpSpeed: 1.90,
    shockwaves: 3,
    power: 1.60,
    crackStrength: 1.18,
    rayStrength: 1.70,
    shatterScale: 1.38,
    cameraZoom: 3.30,
    colorPrimary: '#ff6d2e',
    colorAccent: '#ffe285',
    colorMetal: '#ffba66',
    colorDeep: '#200604',
    prismatic: 0.25,
  },
  {
    level: 5,
    id: 'celestial',
    roman: 'V',
    stars: 5,
    name: 'Celestial',
    minUsd: 5000,
    buildDuration: 8.00,
    impactDuration: 0.40,
    ruptureDuration: 3.40,
    particleRatio: 1.0,
    warpSpeed: 2.40,
    shockwaves: 3,
    power: 1.95,
    crackStrength: 1.45,
    rayStrength: 2.05,
    shatterScale: 1.60,
    cameraZoom: 3.00,
    colorPrimary: '#ff5ce8',
    colorAccent: '#78f5ff',
    colorMetal: '#fff1c9',
    colorDeep: '#10041e',
    prismatic: 1.0,
  },
];

/**
 * Resolves the gift's gacha rarity tier strictly from its most recent transaction
 * (preferring the latest incoming deposit, valued at live spot price when available).
 */
export function resolveGiftTier(model) {
  const activity = Array.isArray(model?.recentActivity) ? model.recentActivity : [];
  const latestTx = activity.find((item) => item?.isPositive) || activity[0] || null;

  let txUsd = 0;
  let txBtc = 0;
  if (latestTx) {
    txBtc = Math.abs(Number(latestTx.amountBtc) || 0);
    const spot = Number(model?.currentPrice) || 0;
    const liveUsd = spot > 0 ? txBtc * spot : 0;
    txUsd = Math.max(liveUsd, Math.abs(Number(latestTx.valueUsd) || 0));
  }

  let matched = TIER_LEVELS[0];
  for (const tier of TIER_LEVELS) {
    if (txUsd >= tier.minUsd) {
      matched = tier;
    }
  }

  // Slow Genshin-style breathing intervals:
  // Opening sapphire arc lingers calmly (~1.7-2.4s) so the color-shift fake-out truly surprises!
  const weights = [];
  for (let i = 0; i < matched.level; i++) {
    weights.push(i === 0 ? 1.25 : (1.0 + i * 0.12));
  }
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const stages = [];
  let cursor = 0;
  for (let i = 0; i < matched.level; i++) {
    const info = TIER_LEVELS[i];
    const dur = (weights[i] / weightSum) * matched.buildDuration;
    const startAt = cursor;
    cursor += dur;
    stages.push({
      level: info.level,
      id: info.id,
      roman: info.roman,
      stars: info.stars,
      name: info.name,
      colorPrimary: info.colorPrimary,
      colorAccent: info.colorAccent,
      colorMetal: info.colorMetal,
      colorDeep: info.colorDeep,
      prismatic: info.prismatic,
      startAt: Number(startAt.toFixed(3)),
      endAt: Number(cursor.toFixed(3)),
    });
  }

  return {
    ...matched,
    singularityBeat: matched.impactDuration,
    recentTxUsd: txUsd,
    recentTxBtc: txBtc,
    hasRecentTx: Boolean(latestTx),
    stages,
    ruptureAt: Number((matched.buildDuration + matched.impactDuration).toFixed(3)),
    totalDuration: Number((matched.buildDuration + matched.impactDuration + matched.ruptureDuration).toFixed(3)),
  };
}
