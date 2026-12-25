/**
 * Recent-transaction Genshin-Paced Luxury Rarity Model for my.cift.
 * Every palette stays strictly refined & expensive (Sapphire -> Twilight Indigo
 * -> 5★ Amber-Gold -> Imperial Sunburst Gold -> Celestial Dawn Aurora White-Gold;
 * zero cheap neon pink). Timings lock dead-on to assets/audio/gacha_t1..t5.mp3.
 */

export const TIER_LEVELS = [
  {
    level: 1,
    id: 'spark',
    roman: 'I',
    stars: 1,
    name: 'Starlight',
    minUsd: 0,
    buildDuration: 3.20,
    impactDuration: 0,
    ruptureDuration: 3.00,
    particleRatio: 0.42,
    companions: 2,
    power: 0.72,
    rayStrength: 0.72,
    aurora: 0,
    colorPrimary: '#63b3ff',
    colorAccent: '#e2f4ff',
    colorMetal: '#d9ecff',
    colorDeep: '#040b1d',
  },
  {
    level: 2,
    id: 'aurelia',
    roman: 'II',
    stars: 2,
    name: 'Twilight',
    minUsd: 50,
    buildDuration: 4.60,
    impactDuration: 0,
    ruptureDuration: 3.20,
    particleRatio: 0.58,
    companions: 3,
    power: 0.94,
    rayStrength: 0.95,
    aurora: 0,
    colorPrimary: '#8d78ff',
    colorAccent: '#e6e0ff',
    colorMetal: '#dfd8ff',
    colorDeep: '#0b0824',
  },
  {
    level: 3,
    id: 'crown',
    roman: 'III',
    stars: 3,
    name: 'Solar Gold',
    minUsd: 250,
    buildDuration: 6.00,
    impactDuration: 0.28,
    ruptureDuration: 3.60,
    particleRatio: 0.78,
    companions: 4,
    power: 1.24,
    rayStrength: 1.28,
    aurora: 0,
    colorPrimary: '#ffba38',
    colorAccent: '#fff4c7',
    colorMetal: '#f5d273',
    colorDeep: '#120b05',
  },
  {
    level: 4,
    id: 'sovereign',
    roman: 'IV',
    stars: 4,
    name: 'Imperial',
    minUsd: 1000,
    buildDuration: 7.00,
    impactDuration: 0.34,
    ruptureDuration: 3.80,
    particleRatio: 0.90,
    companions: 5,
    power: 1.48,
    rayStrength: 1.52,
    aurora: 0.32,
    colorPrimary: '#ffa22b',
    colorAccent: '#fff7d6',
    colorMetal: '#f8d97c',
    colorDeep: '#140a04',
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
    ruptureDuration: 4.20,
    particleRatio: 1.0,
    companions: 5,
    power: 1.78,
    rayStrength: 1.75,
    aurora: 1.0,
    // Luxury Diamond White-Gold + Celestial Ice-Gold Aurora (zero cheap neon pink!)
    colorPrimary: '#ffd86b',
    colorAccent: '#fffbe6',
    colorMetal: '#fae6a2',
    colorDeep: '#050d1c',
  },
];

/**
 * Resolves the gift's rarity tier strictly from its most recent incoming transaction
 * (valued at live spot price when available, falling back to recorded tx USD).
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

  // Exact stage timings matched to the E-Major symphonic tracks in assets/audio/gacha_t1..t5.mp3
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
      aurora: info.aurora,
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
