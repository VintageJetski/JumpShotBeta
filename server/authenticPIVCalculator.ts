import { PlayerRawStats } from "@shared/schema";

// Extended player interface for PIV calculations with CSV data
export interface ExtendedPlayerStats extends PlayerRawStats {
  tradeKills?: number;
  tradeDeaths?: number;
  kastTSide?: number;
  kastCtSide?: number;
  adrTSide?: number;
  adrCtSide?: number;
  adrTotal?: number;
  multiKill2k?: number;
  multiKill3k?: number;
  multiKill4k?: number;
  multiKill5k?: number;
  totalUtilityDamage?: number;
  pistolKills?: number;
  victimBlindKills?: number;
  tFirstKills?: number;
  ctFirstKills?: number;
  tFirstDeaths?: number;
  ctFirstDeaths?: number;
}

// Tournament baselines from IEM Katowice 2025 data
const TOURNAMENT_BASELINES = {
  adr_t: 72.5,
  adr_ct: 68.2,
  kast_avg: 0.721,
  trade_efficiency_avg: 0.456,
  utility_damage_avg: 1500,
  first_kill_success_avg: 0.52
};

export interface PIVComponents {
  rcs: number;
  icf: number;
  sc: number;
  osm: number;
  basicScore: number;
  finalPIV: number;
  tSideMetrics?: { [key: string]: number };
  ctSideMetrics?: { [key: string]: number };
}

export class AuthenticPIVCalculator {
  
  /**
   * Calculate PIV using the authentic framework:
   * PIV = ((RCS × 0.5 + BasicScore × 0.5) × ICF + SC) × OSM
   */
  calculatePIV(player: ExtendedPlayerStats, tRole: string, ctRole: string): PIVComponents {
    console.log(`\n=== AUTHENTIC PIV CALCULATION for ${player.userName} ===`);
    console.log(`T-Side Role: ${tRole}, CT-Side Role: ${ctRole}`);
    
    // Calculate role-specific RCS for both sides
    const tRCS = this.calculateTSideRCS(player, tRole);
    const ctRCS = this.calculateCTSideRCS(player, ctRole);
    
    // Average RCS across both sides (or use appropriate weighting)
    const rcs = (tRCS.value + ctRCS.value) / 2;
    
    // Calculate BasicScore (role-specific fundamental metrics)
    const basicScore = this.calculateBasicScore(player, tRole, ctRole);
    
    // Calculate ICF (Individual Capability Factor)
    const icf = this.calculateICF(player);
    
    // Calculate SC (Synergy Contribution)
    const sc = this.calculateSC(player);
    
    // OSM (Opponent Strength Modifier) - tournament context
    const osm = 1.0; // Baseline for IEM Katowice 2025
    
    // Apply the authentic PIV formula with NaN protection
    let finalPIV = ((rcs * 0.5 + basicScore * 0.5) * icf + sc) * osm;
    
    // Handle NaN cases - return a reasonable fallback based on available data
    if (isNaN(finalPIV)) {
      console.log(`⚠️ PIV calculation resulted in NaN for ${player.userName}, using fallback calculation`);
      finalPIV = (basicScore * icf) * osm; // Use BasicScore and ICF only if RCS or SC failed
      if (isNaN(finalPIV)) {
        finalPIV = 0.5; // Ultimate fallback
      }
    }
    
    console.log(`\n--- PIV COMPONENTS ---`);
    console.log(`T-RCS: ${tRCS.value.toFixed(3)} (${tRole})`);
    console.log(`CT-RCS: ${ctRCS.value.toFixed(3)} (${ctRole})`);
    console.log(`Average RCS: ${rcs.toFixed(3)}`);
    console.log(`BasicScore: ${basicScore.toFixed(3)}`);
    console.log(`ICF: ${icf.toFixed(3)}`);
    console.log(`SC: ${sc.toFixed(3)}`);
    console.log(`OSM: ${osm.toFixed(3)}`);
    console.log(`\n--- AUTHENTIC FORMULA ---`);
    console.log(`PIV = ((${rcs.toFixed(3)} × 0.5 + ${basicScore.toFixed(3)} × 0.5) × ${icf.toFixed(3)} + ${sc.toFixed(3)}) × ${osm.toFixed(3)}`);
    console.log(`PIV = ${finalPIV.toFixed(3)}`);
    
    return {
      rcs,
      icf,
      sc,
      osm,
      basicScore,
      finalPIV,
      tSideMetrics: tRCS.metrics,
      ctSideMetrics: ctRCS.metrics
    };
  }

  /**
   * Calculate T-Side RCS based on role-specific metrics
   */
  calculateTSideRCS(player: ExtendedPlayerStats, role: string): { value: number; metrics: { [key: string]: number } } {
    const metrics: { [key: string]: number } = {};
    
    switch (role) {
      case 'IGL':
        // Strategic ADR Leadership (30%)
        metrics.strategicADR = Math.min((player.adrTSide || 0) / TOURNAMENT_BASELINES.adr_t, 1.5);
        
        // Trade Command Efficiency (25%)
        metrics.tradeCommand = player.tradeKills / Math.max(player.tradeKills + player.tradeDeaths, 1);
        
        // Team Coordination (20%)
        metrics.teamCoordination = (player.assists + player.assistedFlashes) / Math.max(player.tRoundsWon, 1);
        
        // KAST Leadership (15%)
        metrics.kastLeadership = player.kastTSide || 0;
        
        // Economic Discipline (10%)
        metrics.economicDiscipline = player.pistolKills / Math.max(player.tRoundsWon * 0.25, 1); // ~25% of rounds are eco/pistol
        
        return {
          value: (metrics.strategicADR * 0.30 + metrics.tradeCommand * 0.25 + 
                 metrics.teamCoordination * 0.20 + metrics.kastLeadership * 0.15 + 
                 metrics.economicDiscipline * 0.10),
          metrics
        };
        
      case 'AWP':
        // ADR Sniper Performance (30%)
        metrics.sniperADR = Math.min((player.adrTSide || 0) / 85, 1.5); // High baseline for AWP
        
        // Opening Pick Success (25%)
        metrics.openingPicks = player.tFirstKills / Math.max(player.tFirstKills + player.tFirstDeaths, 1);
        
        // Multi-kill Context (20%)
        metrics.multikillContext = (player.multiKill2k * 1.4 + player.multiKill3k * 1.8 + 
                                   player.multiKill4k * 2.2 + player.multiKill5k * 2.6) / Math.max(player.tRoundsWon, 1);
        
        // Trade Avoidance (15%)
        metrics.tradeAvoidance = 1 - (player.tradeDeaths / Math.max(player.deaths, 1));
        
        // Economic Efficiency (10%)
        metrics.economicEfficiency = player.kastTSide || 0;
        
        return {
          value: (metrics.sniperADR * 0.30 + metrics.openingPicks * 0.25 + 
                 metrics.multikillContext * 0.20 + metrics.tradeAvoidance * 0.15 + 
                 metrics.economicEfficiency * 0.10),
          metrics
        };
        
      case 'Spacetaker':
        // ADR Combat Performance (35%)
        metrics.combatADR = Math.min((player.adrTSide || 0) / 80, 1.5); // High baseline for entry
        
        // Entry Frag Success Rate (25%)
        metrics.entrySuccess = player.tFirstKills / Math.max(player.tFirstKills + player.tFirstDeaths, 1);
        
        // Trade Kill Generation (20%)
        metrics.tradeGeneration = player.tradeKills / Math.max(player.kills, 1);
        
        // Multi-kill Context (15%)
        metrics.multikillContext = (player.multiKill2k * 1.6 + player.multiKill3k * 2.0 + 
                                   player.multiKill4k * 2.4 + player.multiKill5k * 2.8) / Math.max(player.tRoundsWon, 1);
        
        // KAST Foundation (5%)
        metrics.kastFoundation = player.kastTSide || 0;
        
        return {
          value: (metrics.combatADR * 0.35 + metrics.entrySuccess * 0.25 + 
                 metrics.tradeGeneration * 0.20 + metrics.multikillContext * 0.15 + 
                 metrics.kastFoundation * 0.05),
          metrics
        };
        
      case 'Lurker':
        // Non-Entry Impact (30%)
        metrics.nonEntryImpact = (player.kills - player.tFirstKills) / Math.max(player.tRoundsWon, 1);
        
        // KAST Lurk Foundation (25%)
        metrics.kastLurk = player.kastTSide || 0;
        
        // Multi-kill Lurk Context (20%)
        metrics.multikillLurk = (player.multiKill2k * 1.8 + player.multiKill3k * 2.2 + 
                                player.multiKill4k * 2.6 + player.multiKill5k * 3.0) / Math.max(player.tRoundsWon, 1);
        
        // Trade Avoidance (15%)
        metrics.tradeAvoidance = 1 - (player.tradeDeaths / Math.max(player.deaths, 1));
        
        // Flash Victim Elimination (10%)
        metrics.flashVictimElim = player.victimBlindKills / Math.max(player.kills, 1);
        
        return {
          value: (metrics.nonEntryImpact * 0.30 + metrics.kastLurk * 0.25 + 
                 metrics.multikillLurk * 0.20 + metrics.tradeAvoidance * 0.15 + 
                 metrics.flashVictimElim * 0.10),
          metrics
        };
        
      case 'Support':
        // Utility Damage Impact (35%)
        metrics.utilityDamage = Math.min((player.totalUtilityDamage || 0) / 1800, 1.0);
        
        // Flash Assist Efficiency (25%)
        metrics.flashAssists = (player.assistedFlashes || 0) / Math.max((player.totalUtilityThrown || 0) / 10, 1); // Estimate flashes thrown
        
        // Trade Support Generation (20%)
        metrics.tradeSupport = (player.tradeKills || 0) / Math.max(player.assists, 1);
        
        // KAST Support Foundation (15%)
        metrics.kastSupport = player.kastTSide || 0;
        
        // Economic Support (5%)
        metrics.economicSupport = (player.pistolKills || 0) / Math.max((player.tRoundsWon || 1) * 0.25, 1);
        
        const supportValue = (metrics.utilityDamage * 0.35 + metrics.flashAssists * 0.25 + 
                             metrics.tradeSupport * 0.20 + metrics.kastSupport * 0.15 + 
                             metrics.economicSupport * 0.05);
        
        return {
          value: isNaN(supportValue) ? 0.5 : supportValue, // Fallback to neutral value if calculation fails
          metrics
        };
        
      default:
        // Fallback for unknown roles
        metrics.basicPerformance = ((player.adrTSide || 0) / TOURNAMENT_BASELINES.adr_t + 
                                   (player.kastTSide || 0)) / 2;
        return { value: metrics.basicPerformance, metrics };
    }
  }

  /**
   * Calculate CT-Side RCS based on role-specific metrics
   */
  calculateCTSideRCS(player: ExtendedPlayerStats, role: string): { value: number; metrics: { [key: string]: number } } {
    const metrics: { [key: string]: number } = {};
    
    switch (role) {
      case 'IGL':
        // Defensive ADR (35%)
        metrics.defensiveADR = Math.min((player.adrCtSide || 0) / TOURNAMENT_BASELINES.adr_ct, 1.5);
        
        // Anti-Trade Positioning (25%)
        metrics.antiTrade = 1 - (player.tradeDeaths / Math.max(player.deaths, 1));
        
        // Information Gathering (20%)
        metrics.infoGathering = player.assists / Math.max(player.ctRoundsWon, 1);
        
        // KAST Consistency (15%)
        metrics.kastConsistency = player.kastCtSide || 0;
        
        // Multi-kill Defense (5%)
        metrics.multikillDefense = (player.multiKill2k + player.multiKill3k + 
                                   player.multiKill4k + player.multiKill5k) / Math.max(player.ctRoundsWon, 1);
        
        return {
          value: (metrics.defensiveADR * 0.35 + metrics.antiTrade * 0.25 + 
                 metrics.infoGathering * 0.20 + metrics.kastConsistency * 0.15 + 
                 metrics.multikillDefense * 0.05),
          metrics
        };
        
      case 'AWP':
        // ADR Impact Baseline (35%)
        metrics.adrImpact = Math.min((player.adrCtSide || 0) / 75, 1.5); // Defensive positioning
        
        // Entry Denial Rate (25%)
        metrics.entryDenial = player.ctFirstKills / Math.max(player.ctFirstKills + player.ctFirstDeaths, 1);
        
        // Multi-kill Defense (20%)
        metrics.multikillDefense = (player.multiKill2k * 1.2 + player.multiKill3k * 1.6 + 
                                   player.multiKill4k * 2.0 + player.multiKill5k * 2.4) / Math.max(player.ctRoundsWon, 1);
        
        // Anti-Trade Positioning (15%)
        metrics.antiTrade = 1 - (player.tradeDeaths / Math.max(player.deaths, 1));
        
        // KAST Consistency (5%)
        metrics.kastConsistency = player.kastCtSide || 0;
        
        return {
          value: (metrics.adrImpact * 0.35 + metrics.entryDenial * 0.25 + 
                 metrics.multikillDefense * 0.20 + metrics.antiTrade * 0.15 + 
                 metrics.kastConsistency * 0.05),
          metrics
        };
        
      case 'Anchor':
        // Utility Damage Effectiveness (35%)
        metrics.utilityEffectiveness = Math.min(player.totalUtilityDamage / 1500, 1.0);
        
        // Site Hold Success (30%)
        metrics.siteHold = player.ctFirstKills / Math.max(player.ctFirstKills + player.ctFirstDeaths, 1);
        
        // KAST Anchor Foundation (20%)
        metrics.kastAnchor = player.kastCtSide || 0;
        
        // Multi-kill Defense (10%)
        metrics.multikillDefense = (player.multiKill2k * 1.2 + player.multiKill3k * 1.5 + 
                                   player.multiKill4k * 1.8 + player.multiKill5k * 2.1) / Math.max(player.ctRoundsWon, 1);
        
        // Trade Avoidance (5%)
        metrics.tradeAvoidance = 1 - (player.tradeDeaths / Math.max(player.deaths, 1));
        
        return {
          value: (metrics.utilityEffectiveness * 0.35 + metrics.siteHold * 0.30 + 
                 metrics.kastAnchor * 0.20 + metrics.multikillDefense * 0.10 + 
                 metrics.tradeAvoidance * 0.05),
          metrics
        };
        
      case 'Rotator':
        // ADR Rotator Performance (30%)
        metrics.rotatorADR = Math.min((player.adrCtSide || 0) / 75, 1.5); // Flexible positioning
        
        // Entry Denial Success (25%)
        metrics.entryDenial = player.ctFirstKills / Math.max(player.ctFirstKills + player.ctFirstDeaths, 1);
        
        // KAST Rotation Foundation (20%)
        metrics.kastRotation = player.kastCtSide || 0;
        
        // Trade Efficiency (15%)
        metrics.tradeEfficiency = player.tradeKills / Math.max(player.tradeKills + player.tradeDeaths, 1);
        
        // Utility Damage Impact (10%)
        metrics.utilityImpact = Math.min(player.totalUtilityDamage / 1200, 1.0);
        
        return {
          value: (metrics.rotatorADR * 0.30 + metrics.entryDenial * 0.25 + 
                 metrics.kastRotation * 0.20 + metrics.tradeEfficiency * 0.15 + 
                 metrics.utilityImpact * 0.10),
          metrics
        };
        
      default:
        // Fallback for unknown roles or T-side only roles
        metrics.basicPerformance = ((player.adrCtSide || 0) / TOURNAMENT_BASELINES.adr_ct + 
                                   (player.kastCtSide || 0)) / 2;
        return { value: metrics.basicPerformance, metrics };
    }
  }

  /**
   * Calculate BasicScore (role-specific fundamental metrics)
   */
  calculateBasicScore(player: ExtendedPlayerStats, tRole: string, ctRole: string): number {
    // Combine basic performance metrics across both sides
    const adrPerformance = ((player.adrTSide || 0) + (player.adrCtSide || 0)) / (TOURNAMENT_BASELINES.adr_t + TOURNAMENT_BASELINES.adr_ct);
    const kastPerformance = ((player.kastTSide || 0) + (player.kastCtSide || 0)) / 2;
    const kdPerformance = Math.min(player.kd / 1.2, 1.0); // Cap at 1.2 K/D for normalization
    
    return (adrPerformance * 0.4 + kastPerformance * 0.4 + kdPerformance * 0.2);
  }

  /**
   * Calculate ICF (Individual Capability Factor)
   * ICF = (ADR/100 × 0.35) + (AuthenticKAST × 0.35) + (K/D_Factor × 0.20) + (TradeEfficiency × 0.10)
   */
  calculateICF(player: ExtendedPlayerStats): number {
    // ADR Performance (35%)
    const adrComponent = (player.adrTotal / 100) * 0.35;
    
    // Authentic KAST (35%)
    const kastComponent = ((player.kastTSide || 0) + (player.kastCtSide || 0)) / 2 * 0.35;
    
    // K/D Factor (20%) - capped at 1.4 for normalization
    const kdComponent = Math.min(player.kd / 1.4, 1.0) * 0.20;
    
    // Trade Efficiency (10%)
    const tradeComponent = (player.tradeKills / Math.max(player.tradeKills + player.tradeDeaths, 1)) * 0.10;
    
    return adrComponent + kastComponent + kdComponent + tradeComponent;
  }

  /**
   * Calculate SC (Synergy Contribution)
   * SC = (TradeGeneration × 0.4) + (UtilityDamage × 0.3) + (TeamPlay × 0.2) + (EconomicRounds × 0.1)
   */
  calculateSC(player: ExtendedPlayerStats): number {
    // Trade Generation (40%)
    const tradeGeneration = ((player.tradeKills || 0) / Math.max(player.kills, 1)) * 0.4;
    
    // Utility Damage Effectiveness (30%)
    const utilityDamage = Math.min((player.totalUtilityDamage || 0) / 3000, 1.0) * 0.3;
    
    // Team Play (20%) - assists per round
    const teamPlay = (player.assists / Math.max(player.totalRoundsWon, 1)) * 0.2;
    
    // Economic Performance (10%)
    const economicPerformance = ((player.pistolKills || 0) / 20) * 0.1; // Normalize pistol performance
    
    const scValue = tradeGeneration + utilityDamage + teamPlay + economicPerformance;
    return isNaN(scValue) ? 0.3 : Math.max(0, scValue); // Ensure non-negative and handle NaN
  }
}

export const authenticPIVCalculator = new AuthenticPIVCalculator();

// Export convenience functions for backwards compatibility
export function calculateAuthenticPIV(player: any, tRole: string, ctRole: string): number {
  // Convert the player data to ExtendedPlayerStats format
  const extendedPlayer: ExtendedPlayerStats = {
    ...player,
    tradeKills: player.trade_kills,
    tradeDeaths: player.trade_deaths,
    kastTSide: player.kast_t_side,
    kastCtSide: player.kast_ct_side,
    adrTSide: player.adr_t_side,
    adrCtSide: player.adr_ct_side,
    adrTotal: (player.adr_t_side + player.adr_ct_side) / 2,
    multiKill2k: player["2k"],
    multiKill3k: player["3k"],
    multiKill4k: player["4k"],
    multiKill5k: player["5k"],
    totalUtilityDamage: player.total_util_dmg,
    pistolKills: player.pistol_kills,
    victimBlindKills: player.victim_blind_kills,
    tFirstKills: player.t_first_kills,
    ctFirstKills: player.ct_first_kills,
    tFirstDeaths: player.t_first_deaths,
    ctFirstDeaths: player.ct_first_deaths
  };
  
  const result = authenticPIVCalculator.calculatePIV(extendedPlayer, tRole, ctRole);
  return result.finalPIV;
}

export function calculateSidePIV(player: any, role: string, side: 'ct' | 't'): number {
  // Convert the player data to ExtendedPlayerStats format
  const extendedPlayer: ExtendedPlayerStats = {
    ...player,
    tradeKills: player.trade_kills,
    tradeDeaths: player.trade_deaths,
    kastTSide: player.kast_t_side,
    kastCtSide: player.kast_ct_side,
    adrTSide: player.adr_t_side,
    adrCtSide: player.adr_ct_side,
    adrTotal: (player.adr_t_side + player.adr_ct_side) / 2,
    multiKill2k: player["2k"],
    multiKill3k: player["3k"],
    multiKill4k: player["4k"],
    multiKill5k: player["5k"],
    totalUtilityDamage: player.total_util_dmg,
    pistolKills: player.pistol_kills,
    victimBlindKills: player.victim_blind_kills,
    tFirstKills: player.t_first_kills,
    ctFirstKills: player.ct_first_kills,
    tFirstDeaths: player.t_first_deaths,
    ctFirstDeaths: player.ct_first_deaths
  };
  
  // Calculate side-specific PIV using only that side's RCS
  if (side === 't') {
    const tRCS = authenticPIVCalculator.calculateTSideRCS(extendedPlayer, role);
    const basicScore = authenticPIVCalculator.calculateBasicScore(extendedPlayer, role, role);
    const icf = authenticPIVCalculator.calculateICF(extendedPlayer);
    const sc = authenticPIVCalculator.calculateSC(extendedPlayer);
    const osm = 1.0;
    
    let sidePIV = ((tRCS.value * 0.5 + basicScore * 0.5) * icf + sc) * osm;
    if (isNaN(sidePIV)) {
      sidePIV = (basicScore * icf) * osm;
      if (isNaN(sidePIV)) sidePIV = 0.5;
    }
    return sidePIV;
  } else {
    const ctRCS = authenticPIVCalculator.calculateCTSideRCS(extendedPlayer, role);
    const basicScore = authenticPIVCalculator.calculateBasicScore(extendedPlayer, role, role);
    const icf = authenticPIVCalculator.calculateICF(extendedPlayer);
    const sc = authenticPIVCalculator.calculateSC(extendedPlayer);
    const osm = 1.0;
    
    let sidePIV = ((ctRCS.value * 0.5 + basicScore * 0.5) * icf + sc) * osm;
    if (isNaN(sidePIV)) {
      sidePIV = (basicScore * icf) * osm;
      if (isNaN(sidePIV)) sidePIV = 0.5;
    }
    return sidePIV;
  }
}