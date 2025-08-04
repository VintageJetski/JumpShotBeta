import { PlayerRawStats } from '../shared/schema';

interface RoleMetrics {
  tSideMetrics: { [key: string]: number };
  ctSideMetrics: { [key: string]: number };
  roleModifier: number;
  expectedRange: [number, number];
}

interface PIVResult {
  tRCS: number;
  ctRCS: number;
  icf: number;
  baselineScore: number;
  finalPIV: number;
  scaledPIV: number;
  components: {
    tSideMetrics: { [key: string]: number };
    ctSideMetrics: { [key: string]: number };
  };
}

export class AuthenticRoleCalculator {
  private readonly OSM = 0.96; // IEM Katowice tournament strength

  calculateRoleSpecificPIV(player: PlayerRawStats, role: string, tRole: string, ctRole: string): PIVResult {
    // Calculate ICF (Individual Consistency Factor)
    const kdNormalized = Math.min(player.kd / 1.3, 1.0) * 0.6;
    const kastAverage = ((player.kastTSide + player.kastCtSide) / 2) * 0.4;
    const icf = kdNormalized + kastAverage;

    // Calculate Baseline Score
    const baselineScore = (
      Math.min(player.kd / 1.3, 1.0) + 
      Math.min(player.adrTotal / 90, 1.0) + 
      ((player.kastTSide + player.kastCtSide) / 2)
    ) / 3;

    // Calculate role-specific metrics
    const tSideMetrics = this.calculateTSideMetrics(player, tRole);
    const ctSideMetrics = this.calculateCTSideMetrics(player, ctRole);
    
    // Calculate RCS (Role Capability Score)
    const tRCS = this.calculateTRCS(tSideMetrics, tRole);
    const ctRCS = this.calculateCTRCS(ctSideMetrics, ctRole);

    // Calculate PIV components
    const tSidePIV = tRCS + (icf * this.OSM * baselineScore);
    const ctSidePIV = ctRCS + (icf * this.OSM * baselineScore);
    
    const overallPIV = ((tSidePIV + ctSidePIV) / 2) * 0.8 + baselineScore * 0.2;
    const finalPIV = overallPIV * 100;

    // Scale to expected range for role
    const expectedRange = this.getExpectedRange(role);
    const scaledPIV = this.scaleToRange(finalPIV, expectedRange);

    return {
      tRCS,
      ctRCS,
      icf,
      baselineScore,
      finalPIV,
      scaledPIV,
      components: {
        tSideMetrics,
        ctSideMetrics
      }
    };
  }

  private calculateTSideMetrics(player: PlayerRawStats, tRole: string): { [key: string]: number } {
    const metrics: { [key: string]: number } = {};

    switch (tRole) {
      case 'Spacetaker':
        // Entry Frag Success Rate
        metrics.entryFragSuccess = player.tFirstKills > 0 || player.tFirstDeaths > 0 
          ? player.tFirstKills / (player.tFirstKills + player.tFirstDeaths) 
          : 0;
        
        // Trade Kill Generation
        metrics.tradeKillGeneration = player.kills > 0 
          ? player.tradeKills / player.kills 
          : 0;
        
        // Round Impact Frequency
        metrics.roundImpactFreq = player.tRoundsWon > 0 
          ? player.tFirstKills / player.tRoundsWon 
          : 0;
        
        // Utility Coordination
        metrics.utilityCoordination = player.totalUtilityThrown > 0 
          ? player.assistedFlashes / player.totalUtilityThrown 
          : 0;
        break;

      case 'Support':
        // Flash Assist Efficiency (logical proxy: total flashes assumed from utility usage patterns)
        const estimatedFlashes = Math.max(1, Math.floor(player.totalUtilityThrown * 0.4)); // 40% of utility typically flashes
        metrics.flashAssistEfficiency = estimatedFlashes > 0 
          ? player.assistedFlashes / estimatedFlashes 
          : 0;
        
        // Trade Kill Success
        metrics.tradeKillSuccess = player.tRoundsWon > 0 
          ? player.tradeKills / player.tRoundsWon 
          : 0;
        
        // Utility Distribution
        metrics.utilityDistribution = player.tRoundsWon > 0 
          ? player.totalUtilityThrown / player.tRoundsWon 
          : 0;
        
        // Team Play Impact
        metrics.teamPlayImpact = player.kills > 0 
          ? player.assists / player.kills 
          : 0;
        break;

      case 'IGL':
        // Strategic Round Win Rate
        metrics.strategicRoundWinRate = (player.tRoundsWon + player.ctRoundsWon) > 0 
          ? player.tRoundsWon / (player.tRoundsWon + (player.totalRoundsWon - player.tRoundsWon - player.ctRoundsWon)) 
          : 0;
        
        // Team Coordination
        metrics.teamCoordination = player.tRoundsWon > 0 
          ? (player.assists + player.assistedFlashes) / player.tRoundsWon 
          : 0;
        
        // Clutch Leadership (using KAST as survival proxy)
        metrics.clutchLeadership = player.kastTSide;
        
        // Economic Management (using consistency of performance)
        metrics.economicManagement = player.kills > 0 
          ? player.headshots / player.kills 
          : 0;
        break;

      case 'AWP':
        // Opening Pick Success
        metrics.openingPickSuccess = player.tFirstKills > 0 || player.tFirstDeaths > 0 
          ? player.tFirstKills / (player.tFirstKills + player.tFirstDeaths) 
          : 0;
        
        // Pick Impact Rate
        metrics.pickImpactRate = player.tRoundsWon > 0 
          ? player.tFirstKills / player.tRoundsWon 
          : 0;
        
        // Multi-Pick Potential (non-entry kills)
        const nonEntryKills = Math.max(0, player.kills - player.tFirstKills);
        metrics.multiPickPotential = player.tRoundsWon > 0 
          ? nonEntryKills / player.tRoundsWon 
          : 0;
        
        // Economic Efficiency (survival rate proxy)
        metrics.economicEfficiency = player.kastTSide;
        break;

      default:
        // Standard metrics for undefined roles
        metrics.basicPerformance = player.kastTSide;
        break;
    }

    return metrics;
  }

  private calculateCTSideMetrics(player: PlayerRawStats, ctRole: string): { [key: string]: number } {
    const metrics: { [key: string]: number } = {};

    switch (ctRole) {
      case 'Anchor':
        // Site Hold Success
        metrics.siteHoldSuccess = player.ctFirstKills > 0 || player.ctFirstDeaths > 0 
          ? player.ctFirstKills / (player.ctFirstKills + player.ctFirstDeaths) 
          : 0;
        
        // Delay Effectiveness (survival proxy)
        metrics.delayEffectiveness = player.kastCtSide;
        
        // Multi-Kill Defense (impact per round)
        metrics.multiKillDefense = player.ctRoundsWon > 0 
          ? (player.kills * 0.7) / player.ctRoundsWon 
          : 0;
        
        // Information Provision
        metrics.informationProvision = player.ctRoundsWon > 0 
          ? player.assists / player.ctRoundsWon 
          : 0;
        break;

      case 'Rotator':
        // Entry Denial Success
        metrics.entryDenialSuccess = player.ctFirstKills > 0 || player.ctFirstDeaths > 0 
          ? player.ctFirstKills / (player.ctFirstKills + player.ctFirstDeaths) 
          : 0;
        
        // Rotation Impact Rate
        metrics.rotationImpactRate = player.ctRoundsWon > 0 
          ? player.ctFirstKills / player.ctRoundsWon 
          : 0;
        
        // CT Survival Impact
        metrics.ctSurvivalImpact = player.kastCtSide;
        
        // Defensive Utility Usage
        const nonFlashUtility = Math.max(0, player.totalUtilityThrown - player.assistedFlashes);
        metrics.defensiveUtilityUsage = player.ctRoundsWon > 0 
          ? Math.min(nonFlashUtility / player.ctRoundsWon / 3, 1.0) 
          : 0;
        break;

      case 'IGL':
        // Defensive Coordination
        metrics.defensiveCoordination = (player.tRoundsWon + player.ctRoundsWon) > 0 
          ? player.ctRoundsWon / (player.ctRoundsWon + (player.totalRoundsWon - player.tRoundsWon - player.ctRoundsWon)) 
          : 0;
        
        // Information Gathering
        metrics.informationGathering = player.ctRoundsWon > 0 
          ? player.assists / player.ctRoundsWon 
          : 0;
        
        // Site Anchor Backup
        metrics.siteAnchorBackup = player.ctRoundsWon > 0 
          ? player.ctFirstKills / player.ctRoundsWon 
          : 0;
        
        // Rotation Efficiency
        metrics.rotationEfficiency = player.kastCtSide;
        break;

      case 'AWP':
        // Entry Denial Rate
        metrics.entryDenialRate = player.ctFirstKills > 0 || player.ctFirstDeaths > 0 
          ? player.ctFirstKills / (player.ctFirstKills + player.ctFirstDeaths) 
          : 0;
        
        // Map Control Contribution
        metrics.mapControlContribution = player.ctRoundsWon > 0 
          ? player.ctFirstKills / player.ctRoundsWon 
          : 0;
        
        // Rotation Value (non-entry kills)
        const ctNonEntryKills = Math.max(0, player.kills - player.ctFirstKills);
        metrics.rotationValue = player.ctRoundsWon > 0 
          ? ctNonEntryKills / player.ctRoundsWon 
          : 0;
        
        // Economic Preservation
        metrics.economicPreservation = player.kastCtSide;
        break;

      default:
        // Standard metrics for undefined roles
        metrics.basicPerformance = player.kastCtSide;
        break;
    }

    return metrics;
  }

  private calculateTRCS(metrics: { [key: string]: number }, tRole: string): number {
    switch (tRole) {
      case 'Spacetaker':
        return (
          (metrics.entryFragSuccess || 0) * 0.40 +
          (metrics.tradeKillGeneration || 0) * 0.30 +
          (metrics.roundImpactFreq || 0) * 0.20 +
          (metrics.utilityCoordination || 0) * 0.10
        );
      
      case 'Support':
        return (
          (metrics.flashAssistEfficiency || 0) * 0.35 +
          (metrics.tradeKillSuccess || 0) * 0.30 +
          Math.min((metrics.utilityDistribution || 0) / 3, 1.0) * 0.20 +
          Math.min((metrics.teamPlayImpact || 0), 1.0) * 0.15
        );
      
      case 'IGL':
        return (
          (metrics.strategicRoundWinRate || 0) * 0.35 +
          Math.min((metrics.teamCoordination || 0) / 2, 1.0) * 0.25 +
          (metrics.clutchLeadership || 0) * 0.25 +
          (metrics.economicManagement || 0) * 0.15
        );
      
      case 'AWP':
        return (
          (metrics.openingPickSuccess || 0) * 0.35 +
          Math.min((metrics.pickImpactRate || 0), 1.0) * 0.30 +
          Math.min((metrics.multiPickPotential || 0), 1.0) * 0.20 +
          (metrics.economicEfficiency || 0) * 0.15
        );
      
      default:
        return (metrics.basicPerformance || 0) * 0.5;
    }
  }

  private calculateCTRCS(metrics: { [key: string]: number }, ctRole: string): number {
    switch (ctRole) {
      case 'Anchor':
        return (
          (metrics.siteHoldSuccess || 0) * 0.40 +
          (metrics.delayEffectiveness || 0) * 0.25 +
          Math.min((metrics.multiKillDefense || 0), 1.0) * 0.20 +
          Math.min((metrics.informationProvision || 0), 1.0) * 0.15
        );
      
      case 'Rotator':
        return (
          (metrics.entryDenialSuccess || 0) * 0.35 +
          Math.min((metrics.rotationImpactRate || 0), 1.0) * 0.25 +
          (metrics.ctSurvivalImpact || 0) * 0.25 +
          (metrics.defensiveUtilityUsage || 0) * 0.15
        );
      
      case 'IGL':
        return (
          (metrics.defensiveCoordination || 0) * 0.40 +
          Math.min((metrics.informationGathering || 0), 1.0) * 0.25 +
          Math.min((metrics.siteAnchorBackup || 0), 1.0) * 0.20 +
          (metrics.rotationEfficiency || 0) * 0.15
        );
      
      case 'AWP':
        return (
          (metrics.entryDenialRate || 0) * 0.40 +
          Math.min((metrics.mapControlContribution || 0), 1.0) * 0.25 +
          Math.min((metrics.rotationValue || 0), 1.0) * 0.20 +
          (metrics.economicPreservation || 0) * 0.15
        );
      
      default:
        return (metrics.basicPerformance || 0) * 0.5;
    }
  }

  private getExpectedRange(role: string): [number, number] {
    const ranges: { [key: string]: [number, number] } = {
      'Spacetaker': [65, 85],
      'Support': [50, 70],
      'IGL': [55, 75],
      'AWP': [70, 95],
      'Anchor': [65, 85],
      'Rotator': [60, 80],
      'Lurker': [55, 75]
    };
    
    return ranges[role] || [50, 80];
  }

  private scaleToRange(value: number, expectedRange: [number, number]): number {
    const [min, max] = expectedRange;
    const range = max - min;
    
    // Normalize to 0-1, then scale to expected range
    const normalized = Math.max(0, Math.min(1, value / 100));
    return min + (normalized * range);
  }
}

export const authenticRoleCalculator = new AuthenticRoleCalculator();