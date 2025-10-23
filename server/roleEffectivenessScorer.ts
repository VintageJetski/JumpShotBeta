import { PlayerWithPIV } from '@shared/schema';
import { PlayerRole } from '@shared/types';
import { TeamDeficiency } from './deficiencyAnalyzer';

/**
 * Role effectiveness breakdown showing component scores
 */
export interface RoleEffectivenessScore {
  role: PlayerRole;
  effectiveness: number;
  componentBreakdown: {
    [metric: string]: number;
  };
  deficiencyCoverage: {
    [deficiency: string]: number;
  };
}

/**
 * Extract stats safely from player data
 */
function getPlayerStat(player: PlayerWithPIV, stat: string): number {
  if (!player.rawStats) return 0;
  return (player.rawStats as any)[stat] || 0;
}

/**
 * Calculate AWP role effectiveness
 * Weights: AWP Kills (3.0), T-side Opening Pick Rate (2.5), CT-side Entry Denial Rate (2.0), CT-PIV (1.5)
 */
export function calculateAWPEffectiveness(player: PlayerWithPIV): RoleEffectivenessScore {
  const awpKills = getPlayerStat(player, 'awpKills');
  const totalKills = getPlayerStat(player, 'totalKills') || 1;
  const awpKillRate = (awpKills / totalKills) * 100;
  
  // T-side opening pick rate (aggressive AWP play)
  const tFirstKills = getPlayerStat(player, 'tFirstKills');
  const tFirstDeaths = getPlayerStat(player, 'tFirstDeaths');
  const openingPickRate = tFirstKills + tFirstDeaths > 0
    ? (tFirstKills / (tFirstKills + tFirstDeaths)) * 100
    : 0;
  
  // CT-side entry denial rate (defensive AWP hold)
  const ctFirstKills = getPlayerStat(player, 'ctFirstKills');
  const ctFirstDeaths = getPlayerStat(player, 'ctFirstDeaths');
  const entryDenialRate = ctFirstKills + ctFirstDeaths > 0
    ? (ctFirstKills / (ctFirstKills + ctFirstDeaths)) * 100
    : 0;
  
  const ctSidePIV = player.ctSidePIV || player.ctPIV || 0;
  
  const effectiveness = (
    (awpKillRate / 100) * 3.0 +
    (openingPickRate / 100) * 2.5 +
    (entryDenialRate / 100) * 2.0 +
    ctSidePIV * 1.5
  ) / 9.0;
  
  return {
    role: PlayerRole.AWP,
    effectiveness: Math.round(effectiveness * 100),
    componentBreakdown: {
      awpKillRate,
      openingPickRate,
      entryDenialRate,
      ctSidePIV
    },
    deficiencyCoverage: {
      openingDuelWinRate: openingPickRate / 100,
      awpKillShare: awpKillRate / 100
    }
  };
}

/**
 * Calculate Spacetaker/Entry role effectiveness
 * Weights: T-side Opening Duel Win Rate (3.0), First Blood Impact (2.5), Trade Conversion (2.0), T-PIV (1.5)
 */
export function calculateSpacetakerEffectiveness(player: PlayerWithPIV): RoleEffectivenessScore {
  // T-side opening duel rate (entry fragging focus)
  const tFirstKills = getPlayerStat(player, 'tFirstKills');
  const tFirstDeaths = getPlayerStat(player, 'tFirstDeaths');
  const openingDuelWinRate = tFirstKills + tFirstDeaths > 0
    ? (tFirstKills / (tFirstKills + tFirstDeaths)) * 100
    : 0;
  
  const firstKills = tFirstKills; // Use T-side first kills for entry role
  const roundsPlayed = getPlayerStat(player, 'roundsPlayed') || 100;
  const firstBloodImpact = (firstKills / roundsPlayed) * 100;
  
  const tradeKills = getPlayerStat(player, 'tradeKills');
  const tradeDeaths = getPlayerStat(player, 'tradeDeaths');
  const tradeConversionRate = tradeKills + tradeDeaths > 0
    ? (tradeKills / (tradeKills + tradeDeaths)) * 100
    : 0;
  
  const tSidePIV = player.tSidePIV || player.tPIV || 0;
  
  const effectiveness = (
    (openingDuelWinRate / 100) * 3.0 +
    (firstBloodImpact / 10) * 2.5 +
    (tradeConversionRate / 100) * 2.0 +
    tSidePIV * 1.5
  ) / 9.0;
  
  return {
    role: PlayerRole.Spacetaker,
    effectiveness: Math.round(effectiveness * 100),
    componentBreakdown: {
      openingDuelWinRate,
      firstBloodImpact,
      tradeConversionRate,
      tSidePIV
    },
    deficiencyCoverage: {
      openingDuelWinRate: openingDuelWinRate / 100,
      tradeSuccessRate: tradeConversionRate / 100,
      tSideAvgPIV: tSidePIV
    }
  };
}

/**
 * Calculate Support role effectiveness
 * Weights: Flash Assist Rate (3.0), Utility Setup Efficiency (2.5), Trade Support (2.0), Economic Impact (1.5)
 */
export function calculateSupportEffectiveness(player: PlayerWithPIV): RoleEffectivenessScore {
  const flashAssists = getPlayerStat(player, 'flashAssists');
  const totalFlashes = getPlayerStat(player, 'totalFlashes') || 1;
  const flashAssistRate = (flashAssists / totalFlashes) * 100;
  
  const utilityDamage = getPlayerStat(player, 'totalUtilityDamage');
  const utilityThrown = getPlayerStat(player, 'totalUtility') || getPlayerStat(player, 'utilityThrown') || 1;
  const utilitySetupEfficiency = utilityDamage / utilityThrown;
  
  const tradeKills = getPlayerStat(player, 'tradeKills');
  const tradeDeaths = getPlayerStat(player, 'tradeDeaths');
  const tradeSupportRate = tradeKills + tradeDeaths > 0
    ? (tradeKills / (tradeKills + tradeDeaths)) * 100
    : 0;
  
  const kast = getPlayerStat(player, 'kast');
  const economicRating = getPlayerStat(player, 'economicRating') || kast || 70;
  
  const effectiveness = (
    (flashAssistRate / 100) * 3.0 +
    (utilitySetupEfficiency / 30) * 2.5 +
    (tradeSupportRate / 100) * 2.0 +
    (economicRating / 100) * 1.5
  ) / 9.0;
  
  return {
    role: PlayerRole.Support,
    effectiveness: Math.round(effectiveness * 100),
    componentBreakdown: {
      flashAssistRate,
      utilitySetupEfficiency,
      tradeSupportRate,
      economicRating
    },
    deficiencyCoverage: {
      flashAssistRate: flashAssistRate / 100,
      tradeSuccessRate: tradeSupportRate / 100
    }
  };
}

/**
 * Calculate IGL role effectiveness
 * Weights: Strategic ADR (3.0), Team Coordination (2.5), KAST Leadership (2.0), Overall PIV (1.5)
 */
export function calculateIGLEffectiveness(player: PlayerWithPIV): RoleEffectivenessScore {
  const adr = getPlayerStat(player, 'adr') || 70;
  const strategicADR = adr;
  
  const tradeKills = getPlayerStat(player, 'tradeKills');
  const assists = getPlayerStat(player, 'assists') || 0;
  const roundsPlayed = getPlayerStat(player, 'roundsPlayed') || 100;
  const teamCoordination = ((tradeKills + assists) / roundsPlayed) * 100;
  
  const kast = getPlayerStat(player, 'kast') || 70;
  const kastLeadership = kast;
  
  const overallPIV = ((player.tSidePIV || player.tPIV || 0) + (player.ctSidePIV || player.ctPIV || 0)) / 2;
  
  const effectiveness = (
    (strategicADR / 100) * 3.0 +
    (teamCoordination / 100) * 2.5 +
    (kastLeadership / 100) * 2.0 +
    overallPIV * 1.5
  ) / 9.0;
  
  return {
    role: PlayerRole.IGL,
    effectiveness: Math.round(effectiveness * 100),
    componentBreakdown: {
      strategicADR,
      teamCoordination,
      kastLeadership,
      overallPIV
    },
    deficiencyCoverage: {
      tradeSuccessRate: teamCoordination / 100,
      tSideAvgPIV: player.tSidePIV || player.tPIV || 0,
      ctSideAvgPIV: player.ctSidePIV || player.ctPIV || 0
    }
  };
}

/**
 * Calculate Lurker role effectiveness
 * Weights: Isolated Kill Success (3.0), Multi-kill Rate (2.5), Trade Efficiency (2.0), T-PIV (1.5)
 */
export function calculateLurkerEffectiveness(player: PlayerWithPIV): RoleEffectivenessScore {
  const kills = getPlayerStat(player, 'totalKills');
  const deaths = getPlayerStat(player, 'totalDeaths') || 1;
  const isolatedKillSuccess = (kills / deaths) * 50;
  
  const multiKills2k = getPlayerStat(player, '2k') || 0;
  const multiKills3k = getPlayerStat(player, '3k') || 0;
  const roundsPlayed = getPlayerStat(player, 'roundsPlayed') || 100;
  const multiKillRate = ((multiKills2k + multiKills3k) / roundsPlayed) * 100;
  
  const tradeKills = getPlayerStat(player, 'tradeKills');
  const tradeDeaths = getPlayerStat(player, 'tradeDeaths');
  const tradeEfficiency = tradeKills + tradeDeaths > 0
    ? (tradeKills / (tradeKills + tradeDeaths)) * 100
    : 0;
  
  const tSidePIV = player.tSidePIV || player.tPIV || 0;
  
  const effectiveness = (
    (isolatedKillSuccess / 100) * 3.0 +
    (multiKillRate / 10) * 2.5 +
    (tradeEfficiency / 100) * 2.0 +
    tSidePIV * 1.5
  ) / 9.0;
  
  return {
    role: PlayerRole.Lurker,
    effectiveness: Math.round(effectiveness * 100),
    componentBreakdown: {
      isolatedKillSuccess,
      multiKillRate,
      tradeEfficiency,
      tSidePIV
    },
    deficiencyCoverage: {
      clutchWinRate: isolatedKillSuccess / 100,
      tradeSuccessRate: tradeEfficiency / 100,
      tSideAvgPIV: tSidePIV
    }
  };
}

/**
 * Calculate Anchor role effectiveness
 * Weights: Site Hold Success (3.0), Multi-kill Defense (2.5), Utility Value (2.0), CT-PIV (1.5)
 */
export function calculateAnchorEffectiveness(player: PlayerWithPIV): RoleEffectivenessScore {
  const kills = getPlayerStat(player, 'totalKills');
  const deaths = getPlayerStat(player, 'totalDeaths') || 1;
  const siteHoldSuccess = (kills / deaths) * 50;
  
  const multiKills = getPlayerStat(player, '2k') || 0;
  const roundsPlayed = getPlayerStat(player, 'roundsPlayed') || 100;
  const multiKillDefense = (multiKills / roundsPlayed) * 100;
  
  const utilityDamage = getPlayerStat(player, 'totalUtilityDamage');
  const utilityThrown = getPlayerStat(player, 'totalUtility') || 1;
  const utilityValue = utilityDamage / utilityThrown;
  
  const ctSidePIV = player.ctSidePIV || player.ctPIV || 0;
  
  const effectiveness = (
    (siteHoldSuccess / 100) * 3.0 +
    (multiKillDefense / 10) * 2.5 +
    (utilityValue / 30) * 2.0 +
    ctSidePIV * 1.5
  ) / 9.0;
  
  return {
    role: PlayerRole.Anchor,
    effectiveness: Math.round(effectiveness * 100),
    componentBreakdown: {
      siteHoldSuccess,
      multiKillDefense,
      utilityValue,
      ctSidePIV
    },
    deficiencyCoverage: {
      ctSideAvgPIV: ctSidePIV
    }
  };
}

/**
 * Calculate Rotator role effectiveness
 * Weights: Rotation Timing (3.0), Defensive Flexibility (2.5), Multi-site Impact (2.0), CT-PIV (1.5)
 */
export function calculateRotatorEffectiveness(player: PlayerWithPIV): RoleEffectivenessScore {
  const kast = getPlayerStat(player, 'kast') || 70;
  const rotationTiming = kast;
  
  const kills = getPlayerStat(player, 'totalKills');
  const roundsPlayed = getPlayerStat(player, 'roundsPlayed') || 100;
  const defensiveFlexibility = (kills / roundsPlayed) * 100;
  
  const assists = getPlayerStat(player, 'assists') || 0;
  const multiSiteImpact = (assists / roundsPlayed) * 100;
  
  const ctSidePIV = player.ctSidePIV || player.ctPIV || 0;
  
  const effectiveness = (
    (rotationTiming / 100) * 3.0 +
    (defensiveFlexibility / 10) * 2.5 +
    (multiSiteImpact / 10) * 2.0 +
    ctSidePIV * 1.5
  ) / 9.0;
  
  return {
    role: PlayerRole.Rotator,
    effectiveness: Math.round(effectiveness * 100),
    componentBreakdown: {
      rotationTiming,
      defensiveFlexibility,
      multiSiteImpact,
      ctSidePIV
    },
    deficiencyCoverage: {
      ctSideAvgPIV: ctSidePIV
    }
  };
}

/**
 * Calculate role effectiveness for any player/role combination
 */
export function calculateRoleEffectiveness(
  player: PlayerWithPIV,
  role: PlayerRole
): RoleEffectivenessScore {
  switch (role) {
    case PlayerRole.AWP:
      return calculateAWPEffectiveness(player);
    case PlayerRole.Spacetaker:
      return calculateSpacetakerEffectiveness(player);
    case PlayerRole.Support:
      return calculateSupportEffectiveness(player);
    case PlayerRole.IGL:
      return calculateIGLEffectiveness(player);
    case PlayerRole.Lurker:
      return calculateLurkerEffectiveness(player);
    case PlayerRole.Anchor:
      return calculateAnchorEffectiveness(player);
    case PlayerRole.Rotator:
      return calculateRotatorEffectiveness(player);
    default:
      // Fallback to generic PIV-based scoring
      const overallPIV = ((player.tSidePIV || player.tPIV || 0) + (player.ctSidePIV || player.ctPIV || 0)) / 2;
      return {
        role,
        effectiveness: Math.round(overallPIV * 50),
        componentBreakdown: { overallPIV },
        deficiencyCoverage: {}
      };
  }
}

/**
 * Calculate how well a player addresses specific team deficiencies
 */
export function calculateDeficiencyCoverage(
  player: PlayerWithPIV,
  deficiencies: TeamDeficiency[]
): number {
  if (!deficiencies || deficiencies.length === 0) return 50;

  let totalCoverage = 0;
  let totalWeight = 0;

  for (const deficiency of deficiencies) {
    const weight = deficiency.priority / 10;
    let playerMetric = 0;

    // Extract player's value for this metric
    switch (deficiency.metric) {
      case 'openingDuelWinRate':
        const ok = getPlayerStat(player, 'openingKills');
        const od = getPlayerStat(player, 'openingDeaths');
        playerMetric = ok + od > 0 ? (ok / (ok + od)) * 100 : 0;
        break;
      case 'flashAssistRate':
        const fa = getPlayerStat(player, 'flashAssists');
        const tf = getPlayerStat(player, 'totalFlashes') || 1;
        playerMetric = (fa / tf) * 100;
        break;
      case 'awpKillShare':
        const awk = getPlayerStat(player, 'awpKills');
        const tk = getPlayerStat(player, 'totalKills') || 1;
        playerMetric = (awk / tk) * 100;
        break;
      case 'tradeSuccessRate':
        const trk = getPlayerStat(player, 'tradeKills');
        const trd = getPlayerStat(player, 'tradeDeaths');
        playerMetric = trk + trd > 0 ? (trk / (trk + trd)) * 100 : 0;
        break;
      case 'tSideAvgPIV':
        playerMetric = (player.tSidePIV || player.tPIV || 0) * 100;
        break;
      case 'ctSideAvgPIV':
        playerMetric = (player.ctSidePIV || player.ctPIV || 0) * 100;
        break;
      case 'clutchWinRate':
        const cw = getPlayerStat(player, 'clutchWins');
        const ca = getPlayerStat(player, 'clutchAttempts') || 1;
        playerMetric = (cw / ca) * 100;
        break;
      case 'clutch1v1WinRate':
        const c1v1w = (player as any).clutchByScenario?.['1v1']?.wins || 0;
        const c1v1a = (player as any).clutchByScenario?.['1v1']?.attempts || 1;
        playerMetric = (c1v1w / c1v1a) * 100;
        break;
      case 'clutch1v2WinRate':
        const c1v2w = (player as any).clutchByScenario?.['1v2']?.wins || 0;
        const c1v2a = (player as any).clutchByScenario?.['1v2']?.attempts || 1;
        playerMetric = (c1v2w / c1v2a) * 100;
        break;
      case 'clutch1v3WinRate':
        const c1v3w = (player as any).clutchByScenario?.['1v3']?.wins || 0;
        const c1v3a = (player as any).clutchByScenario?.['1v3']?.attempts || 1;
        playerMetric = (c1v3w / c1v3a) * 100;
        break;
    }

    // Calculate coverage as percentage of benchmark met
    const benchmarkValue = deficiency.metric.includes('PIV') 
      ? deficiency.benchmark * 100 
      : deficiency.benchmark;
    const coverageAmount = Math.min(1.0, playerMetric / benchmarkValue);
    
    totalCoverage += coverageAmount * weight;
    totalWeight += weight;
  }

  return totalWeight > 0 ? (totalCoverage / totalWeight) * 100 : 50;
}
