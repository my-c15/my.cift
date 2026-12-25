/**
 * Recent-transaction Gacha Rarity & Cumulative Escalation Model for my.cift.
 * Every reveal begins at Tier I (Sapphire) and mutates upward stage-by-stage
 * (Sapphire -> Amethyst -> Imperial Gold -> Solar Crimson -> Prismatic Mythic)
 * strictly up to the tier earned by the wallet's most recent incoming transaction.
 */

export const TIER_LEVELS = [
  {
    level: 1,
    id: 'spark',
    roman: 'I',
    stars: 1,
    name: 'Spark',
    minUsd: 0,
    buildDuration: 1.05,
    impactDuration: 0,
    ruptureDuration: 1.70,
    particleRatio: 0.34,
    warpSpeed: 1.2,
    shockwaves: 1,
    power: 0.68,
    crackStrength: 0.28,
    rayStrength: 0.72,
    shatterScale: 0.80,
    cameraZoom: 4.40,
    // Tier I Gacha Rarity Palette: Celestial Sapphire (3-star energy)
    colorPrimary: '#52b4ff',
    colorAccent: '#d6f0ff',
    colorMetal: '#c9e6ff',
    colorDeep: '#061124',
    prismatic: 0,
  },
  {
    level: 2,
    id: 'aurelia',
    roman: 'II',
    stars: 2,
    name: 'Aurelia',
    minUsd: 50,
    buildDuration: 1.85,
    impactDuration: 0,
    ruptureDuration: 1.95,
    particleRatio: 0.54,
    warpSpeed: 1.85,
    shockwaves: 1,
    power: 0.94,
    crackStrength: 0.55,
    rayStrength: 1.00,
    shatterScale: 0.98,
    cameraZoom: 3.95,
    // Tier II Gacha Rarity Palette: Royal Amethyst (4-star energy)
    colorPrimary: '#b56bff',
    colorAccent: '#f2d4ff',
    colorMetal: '#e4c2ff',
    colorDeep: '#140626',
    prismatic: 0,
  },
  {
    level: 3,
    id: 'crown',
    roman: 'III',
    stars: 3,
    name: 'Crown',
    minUsd: 250,
    buildDuration: 2.70,
    impactDuration: 0.14,
    ruptureDuration: 2.25,
    particleRatio: 0.74,
    warpSpeed: 2.6,
    shockwaves: 2,
    power: 1.26,
    crackStrength: 0.92,
    rayStrength: 1.35,
    shatterScale: 1.18,
    cameraZoom: 3.55,
    // Tier III Gacha Rarity Palette: Iconic 5-Star Imperial Gold!
    colorPrimary: '#ffc436',
    colorAccent: '#fff2be',
    colorMetal: '#f7d36b',
    colorDeep: '#1f1202',
    prismatic: 0,
  },
  {
    level: 4,
    id: 'sovereign',
    roman: 'IV',
    stars: 4,
    name: 'Sovereign',
    minUsd: 1000,
    buildDuration: 3.55,
    impactDuration: 0.22,
    ruptureDuration: 2.55,
    particleRatio: 0.90,
    warpSpeed: 3.4,
    shockwaves: 3,
    power: 1.58,
    crackStrength: 1.24,
    rayStrength: 1.68,
    shatterScale: 1.38,
    cameraZoom: 3.20,
    // Tier IV Gacha Rarity Palette: Solar Crimson-Gold Overdrive!
    colorPrimary: '#ff6d2e',
    colorAccent: '#ffe285',
    colorMetal: '#ffba66',
    colorDeep: '#240704',
    prismatic: 0.25,
  },
  {
    level: 5,
    id: 'celestial',
    roman: 'V',
    stars: 5,
    name: 'Celestial',
    minUsd: 5000,
    buildDuration: 4.35,
    impactDuration: 0.30,
    ruptureDuration: 2.90,
    particleRatio: 1.0,
    warpSpeed: 4.4,
    shockwaves: 3,
    power: 1.95,
    crackStrength: 1.55,
    rayStrength: 2.05,
    shatterScale: 1.62,
    cameraZoom: 2.90,
    // Tier V Gacha Rarity Palette: 6-Star Mythic Prismatic Rainbow + Liquid Gold!
    colorPrimary: '#ff5ce8',
    colorAccent: '#78f5ff',
    colorMetal: '#fff1c9',
    colorDeep: '#120521',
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

  // Weighted stage timing: early stages snap briskly while final high-tier mutation lingers for drama!
  const weights = [];
  for (let i = 0; i < matched.level; i++) {
    weights.push(1.0 + i * 0.22);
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
    singularityBeat: matched.impactDuration, // Backward-compatible alias
    recentTxUsd: txUsd,
    recentTxBtc: txBtc,
    hasRecentTx: Boolean(latestTx),
    stages,
    ruptureAt: Number((matched.buildDuration + matched.impactDuration).toFixed(3)),
    totalDuration: Number((matched.buildDuration + matched.impactDuration + matched.ruptureDuration).toFixed(3)),
  };
}
