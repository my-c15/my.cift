/**
 * Recent-transaction Tier & Cumulative Escalation Model for my.cift.
 * Drives how many buildup stages accumulate before rupture and how massive the
 * 3D shatter, shader god-rays, particle density, and harmonic chord become.
 */

export const TIER_LEVELS = [
  {
    level: 1,
    id: 'spark',
    roman: 'I',
    name: 'Spark',
    minUsd: 0,
    buildDuration: 0.90,
    singularityBeat: 0,
    ruptureDuration: 1.55,
    particleRatio: 0.28,
    shockwaves: 1,
    power: 0.58,
    crackStrength: 0.32,
    rayStrength: 0.58,
    shatterScale: 0.72,
    cameraZoom: 4.55,
    accentBoost: '#f0d8a0',
  },
  {
    level: 2,
    id: 'aurelia',
    roman: 'II',
    name: 'Aurelia',
    minUsd: 50,
    buildDuration: 1.55,
    singularityBeat: 0,
    ruptureDuration: 1.75,
    particleRatio: 0.48,
    shockwaves: 1,
    power: 0.82,
    crackStrength: 0.58,
    rayStrength: 0.85,
    shatterScale: 0.92,
    cameraZoom: 4.10,
    accentBoost: '#f7d683',
  },
  {
    level: 3,
    id: 'crown',
    roman: 'III',
    name: 'Crown',
    minUsd: 250,
    buildDuration: 2.25,
    singularityBeat: 0,
    ruptureDuration: 2.00,
    particleRatio: 0.70,
    shockwaves: 2,
    power: 1.12,
    crackStrength: 0.85,
    rayStrength: 1.18,
    shatterScale: 1.12,
    cameraZoom: 3.65,
    accentBoost: '#ffe18c',
  },
  {
    level: 4,
    id: 'sovereign',
    roman: 'IV',
    name: 'Sovereign',
    minUsd: 1000,
    buildDuration: 2.95,
    singularityBeat: 0.14,
    ruptureDuration: 2.25,
    particleRatio: 0.88,
    shockwaves: 3,
    power: 1.42,
    crackStrength: 1.15,
    rayStrength: 1.50,
    shatterScale: 1.32,
    cameraZoom: 3.25,
    accentBoost: '#ffebb0',
  },
  {
    level: 5,
    id: 'celestial',
    roman: 'V',
    name: 'Celestial',
    minUsd: 5000,
    buildDuration: 3.65,
    singularityBeat: 0.28,
    ruptureDuration: 2.60,
    particleRatio: 1.0,
    shockwaves: 3,
    power: 1.80,
    crackStrength: 1.45,
    rayStrength: 1.90,
    shatterScale: 1.55,
    cameraZoom: 2.95,
    accentBoost: '#fff6d6',
  },
];

/**
 * Resolves the gift's cinematic tier strictly from its most recent transaction
 * (preferring the latest incoming deposit, valued at current spot price when available).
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

  // Evenly paced cumulative milestones from Stage 1 up to matched.level
  const stages = [];
  const stepDur = matched.buildDuration / matched.level;
  for (let i = 0; i < matched.level; i++) {
    const info = TIER_LEVELS[i];
    stages.push({
      level: info.level,
      roman: info.roman,
      name: info.name,
      startAt: Number((i * stepDur).toFixed(3)),
      endAt: Number(((i + 1) * stepDur).toFixed(3)),
    });
  }

  return {
    ...matched,
    recentTxUsd: txUsd,
    recentTxBtc: txBtc,
    hasRecentTx: Boolean(latestTx),
    stages,
    ruptureAt: Number((matched.buildDuration + matched.singularityBeat).toFixed(3)),
    totalDuration: Number((matched.buildDuration + matched.singularityBeat + matched.ruptureDuration).toFixed(3)),
  };
}
