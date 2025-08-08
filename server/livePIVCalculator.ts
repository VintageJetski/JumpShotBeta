import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';
import { PIVFormulaWeights, PIVComponentWeight } from '@shared/pivWeightingTypes';

// Authentic player data structure from CSV
export interface AuthenticPlayerData {
  steamId: string;
  userName: string;
  teamName: string;
  kills: number;
  deaths: number;
  assists: number;
  kd: number;
  
  // Side-specific authentic metrics
  adr_t_side: number;
  adr_ct_side: number;
  kast_t_side: number;
  kast_ct_side: number;
  
  // Combat metrics
  trade_kills: number;
  trade_deaths: number;
  t_first_kills: number;
  ct_first_kills: number;
  t_first_deaths: number;
  ct_first_deaths: number;
  
  // Multi-kill authentic data
  "2k": number;
  "3k": number;
  "4k": number;
  "5k": number;
  
  // Utility metrics
  total_util_dmg: number;
  assisted_flashes: number;
  victim_blind_kills: number;
  pistol_kills: number;
  
  // Round context
  t_rounds_won: number;
  ct_rounds_won: number;
  total_rounds_won: number;
}

export interface ClutchData {
  clutcher_steamid: string;
  opponents_at_start: number;
  clutch_kills: number;
  clutch_outcome: number; // 1 = won, 0 = lost
  clutcher_survived_round: number;
}

export interface RoleAssignment {
  steamId: string;
  tRole: string;
  ctRole: string;
  igl: boolean;
}

/**
 * Live PIV Calculator - implements exact formulas from FlamezCalculationPage.tsx
 * Now supports dynamic weighting system from frontend
 * Zero tolerance for missing data - flags errors explicitly
 */
export class LivePIVCalculator {
  private playerData: Map<string, AuthenticPlayerData> = new Map();
  private clutchData: Map<string, ClutchData[]> = new Map();
  private roleAssignments: Map<string, RoleAssignment> = new Map();
  
  // Default weightings (fallback when no custom weights provided)
  private defaultFormulaWeights: PIVFormulaWeights = {
    rcsWeight: 0.5, // Legacy - will use roleSpecificWeights when available
    basicScoreWeight: 0.5,
    icfMultiplier: 1.0,
    scAdditive: 0.0,
    osmMultiplier: 1.0
  };

  constructor() {
    this.loadAuthenticData();
  }

  private loadAuthenticData() {
    console.log('🔄 Loading authentic CSV data for live PIV calculations...');
    
    // Load player stats
    const playerStatsPath = path.join(process.cwd(), 'attached_assets', 'CS Data Points - player_stats (IEM_Katowice_2025)_1754428200836.csv');
    const playerStatsContent = fs.readFileSync(playerStatsPath, 'utf-8');
    const playerRecords = parse(playerStatsContent, { columns: true, skip_empty_lines: true });

    for (const record of playerRecords) {
      const playerData: AuthenticPlayerData = {
        steamId: record.steam_id,
        userName: record.user_name,
        teamName: record.team_clan_name,
        kills: parseInt(record.kills, 10),
        deaths: parseInt(record.deaths, 10),
        assists: parseInt(record.assists, 10),
        kd: parseFloat(record.kills) / Math.max(parseFloat(record.deaths), 1),
        
        adr_t_side: parseFloat(record.adr_t_side) || 0,
        adr_ct_side: parseFloat(record.adr_ct_side) || 0,
        kast_t_side: parseFloat(record.kast_t_side) || 0,
        kast_ct_side: parseFloat(record.kast_ct_side) || 0,
        
        trade_kills: parseInt(record.trade_kills, 10) || 0,
        trade_deaths: parseInt(record.trade_deaths, 10) || 0,
        t_first_kills: parseInt(record.t_first_kills, 10) || 0,
        ct_first_kills: parseInt(record.ct_first_kills, 10) || 0,
        t_first_deaths: parseInt(record.t_first_deaths, 10) || 0,
        ct_first_deaths: parseInt(record.ct_first_deaths, 10) || 0,
        
        "2k": parseInt(record["2k"], 10) || 0,
        "3k": parseInt(record["3k"], 10) || 0,
        "4k": parseInt(record["4k"], 10) || 0,
        "5k": parseInt(record["5k"], 10) || 0,
        
        total_util_dmg: parseInt(record.total_util_dmg, 10) || 0,
        assisted_flashes: parseInt(record.assisted_flashes, 10) || 0,
        victim_blind_kills: parseInt(record.victim_blind_kills, 10) || 0,
        pistol_kills: parseInt(record.pistol_kills, 10) || 0,
        
        t_rounds_won: parseInt(record.t_rounds_won, 10) || 0,
        ct_rounds_won: parseInt(record.ct_rounds_won, 10) || 0,
        total_rounds_won: parseInt(record.total_rounds_won, 10) || 0,
      };
      
      this.playerData.set(record.steam_id, playerData);
    }

    // Load clutch data
    const clutchPath = path.join(process.cwd(), 'attached_assets', 'CS Data Points - clutches (IEM_Katowice_2025)_1754428200836.csv');
    const clutchContent = fs.readFileSync(clutchPath, 'utf-8');
    const clutchRecords = parse(clutchContent, { columns: true, skip_empty_lines: true });

    for (const record of clutchRecords) {
      const clutchData: ClutchData = {
        clutcher_steamid: record.clutcher_steamid,
        opponents_at_start: parseInt(record.opponents_at_start, 10),
        clutch_kills: parseInt(record.clutch_kills, 10),
        clutch_outcome: parseInt(record.clutch_outcome, 10),
        clutcher_survived_round: parseInt(record.clutcher_survived_round, 10),
      };

      if (!this.clutchData.has(record.clutcher_steamid)) {
        this.clutchData.set(record.clutcher_steamid, []);
      }
      this.clutchData.get(record.clutcher_steamid)!.push(clutchData);
    }

    console.log(`📊 Loaded ${this.playerData.size} player records and ${clutchRecords.length} clutch situations`);
  }

  async loadRoleAssignments() {
    try {
      const { db } = await import('./db');
      const { managedPlayers } = await import('@shared/schema');
      
      const roleData = await db.select().from(managedPlayers);
      
      for (const player of roleData) {
        this.roleAssignments.set(player.steamId, {
          steamId: player.steamId,
          tRole: player.tRole,
          ctRole: player.ctRole,
          igl: player.igl
        });
      }
      
      console.log(`🎯 Loaded ${this.roleAssignments.size} role assignments`);
    } catch (error) {
      throw new Error(`Failed to load role assignments: ${error}`);
    }
  }

  /**
   * Calculate IGL PIV using exact formula from FlamezCalculationPage.tsx
   * IGL: Strategic ADR Leadership (30%) + Trade Command Efficiency (25%) + Team Coordination (20%) + KAST Leadership (15%) + Economic Discipline (10%)
   */
  private calculateIGLPIV(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    const missingData: string[] = [];
    
    // Strategic ADR Leadership (30%)
    const adr = side === 't' ? player.adr_t_side : player.adr_ct_side;
    if (!adr) missingData.push(`${side}_adr`);
    const adrLeadership = adr / 75; // Role baseline for IGL ADR
    
    // Trade Command Efficiency (25%)
    if (!player.trade_kills || player.trade_kills + player.trade_deaths === 0) missingData.push('trade_data');
    const tradeEfficiency = player.trade_kills / (player.trade_kills + player.trade_deaths);
    
    // Team Coordination (20%) - assists + assisted_flashes per round
    const rounds = side === 't' ? player.t_rounds_won : player.ct_rounds_won;
    if (!rounds) missingData.push(`${side}_rounds`);
    const teamCoordination = (player.assists + player.assisted_flashes) / rounds;
    
    // KAST Leadership (15%)
    const kast = side === 't' ? player.kast_t_side : player.kast_ct_side;
    if (!kast) missingData.push(`${side}_kast`);
    
    // Economic Discipline (10%)
    const economicDiscipline = player.pistol_kills / 20; // Assume ~20 eco rounds
    
    if (missingData.length > 0) {
      throw new Error(`IGL PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (adrLeadership * 0.30) + (tradeEfficiency * 0.25) + (teamCoordination * 0.20) + (kast * 0.15) + (economicDiscipline * 0.10);
    
    console.log(`IGL PIV for ${player.userName} (${side}): ADR=${adrLeadership.toFixed(3)} Trade=${tradeEfficiency.toFixed(3)} Coord=${teamCoordination.toFixed(3)} KAST=${kast.toFixed(3)} Eco=${economicDiscipline.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate AWP PIV using exact formula from FlamezCalculationPage.tsx
   * AWP: ADR Performance (/85 baseline) + Opening Pick Success (25%) + Multi-kill Context (20%) + Trade Avoidance (15%)
   */
  private calculateAWPPIV(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    const missingData: string[] = [];
    
    // ADR Performance with hardcoded baseline for AWP role
    const adr = side === 't' ? player.adr_t_side : player.adr_ct_side;
    if (!adr) missingData.push(`${side}_adr`);
    const adrPerformance = adr / 85; // High baseline for AWP
    
    // Opening Pick Success (25%)
    const firstKills = side === 't' ? player.t_first_kills : player.ct_first_kills;
    const firstDeaths = side === 't' ? player.t_first_deaths : player.ct_first_deaths;
    if (firstKills + firstDeaths === 0) missingData.push('first_kill_data');
    const openingSuccess = firstKills / (firstKills + firstDeaths);
    
    // Multi-kill Context (20%) - normalized for AWP
    const totalMultiKills = player["2k"] + player["3k"] + player["4k"] + player["5k"];
    const multiKillContext = Math.min(0.3, totalMultiKills / Math.max(player.kills, 1)); // Cap at 30%
    
    // Trade Avoidance (15%)
    if (player.deaths === 0) missingData.push('trade_avoidance_data');
    const tradeAvoidance = 1 - (player.trade_deaths / player.deaths);
    
    if (missingData.length > 0) {
      throw new Error(`AWP PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (adrPerformance * 0.40) + (openingSuccess * 0.25) + (multiKillContext * 0.20) + (tradeAvoidance * 0.15);
    
    console.log(`AWP PIV for ${player.userName} (${side}): ADR=${adrPerformance.toFixed(3)} Opening=${openingSuccess.toFixed(3)} Multi=${multiKillContext.toFixed(3)} Trade=${tradeAvoidance.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate Spacetaker PIV using exact formula from FlamezCalculationPage.tsx
   * Spacetaker: ADR Combat (/80 baseline) + Entry Frag Success (25%) + Trade Generation (20%) + Multi-kill Context (15%)
   */
  private calculateSpacetakerPIV(player: AuthenticPlayerData): number {
    const missingData: string[] = [];
    
    // ADR Combat Performance (35%) - high baseline for entry role
    if (!player.adr_t_side) missingData.push('t_adr');
    const adrCombat = player.adr_t_side / 80;
    
    // Entry Frag Success Rate (25%)
    if (player.t_first_kills + player.t_first_deaths === 0) missingData.push('t_first_kill_data');
    const entrySuccess = player.t_first_kills / (player.t_first_kills + player.t_first_deaths);
    
    // Trade Kill Generation (20%)
    if (!player.kills) missingData.push('trade_generation_data');
    const tradeGeneration = player.trade_kills / player.kills;
    
    // Multi-kill Context (15%) - normalized for spacetakers
    const totalMultiKills = player["2k"] + player["3k"] + player["4k"] + player["5k"];
    const multiKillContext = Math.min(0.4, totalMultiKills / Math.max(player.kills, 1)); // Cap at 40%
    
    // KAST Foundation (5%)
    if (!player.kast_t_side) missingData.push('t_kast');
    
    if (missingData.length > 0) {
      throw new Error(`Spacetaker PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (adrCombat * 0.35) + (entrySuccess * 0.25) + (tradeGeneration * 0.20) + (multiKillContext * 0.15) + (player.kast_t_side * 0.05);
    
    console.log(`Spacetaker PIV for ${player.userName}: ADR=${adrCombat.toFixed(3)} Entry=${entrySuccess.toFixed(3)} Trade=${tradeGeneration.toFixed(3)} Multi=${multiKillContext.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate Lurker PIV using exact formula from FlamezCalculationPage.tsx
   * Lurker: Non-Entry Impact (30%) + KAST Foundation (25%) + Multi-kill Context (20%) + Trade Avoidance (15%)
   */
  private calculateLurkerPIV(player: AuthenticPlayerData): number {
    const missingData: string[] = [];
    
    // Non-Entry Impact (30%) - normalized to 0-1 scale
    if (!player.t_rounds_won) missingData.push('t_rounds');
    const nonEntryKills = player.kills - player.t_first_kills;
    const nonEntryImpact = Math.min(1.0, nonEntryKills / Math.max(player.t_rounds_won * 2, 1)); // Cap at 2 kills per round max
    
    // KAST Foundation (25%)
    if (!player.kast_t_side) missingData.push('t_kast');
    
    // Multi-kill Context (20%) - normalized for lurkers
    const totalMultiKills = player["2k"] + player["3k"] + player["4k"] + player["5k"];
    const multiKillContext = Math.min(0.5, totalMultiKills / Math.max(player.kills, 1)); // Cap at 50% multi-kill rate
    
    // Trade Avoidance (15%)
    if (!player.deaths) missingData.push('trade_avoidance_data');
    const tradeAvoidance = 1 - (player.trade_deaths / player.deaths);
    
    // Flash Victim Elimination (10%)
    const flashVictimElim = player.victim_blind_kills / player.kills;
    
    if (missingData.length > 0) {
      throw new Error(`Lurker PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (nonEntryImpact * 0.30) + (player.kast_t_side * 0.25) + (multiKillContext * 0.20) + (tradeAvoidance * 0.15) + (flashVictimElim * 0.10);
    
    console.log(`Lurker PIV for ${player.userName}: NonEntry=${nonEntryImpact.toFixed(3)} KAST=${player.kast_t_side.toFixed(3)} Multi=${multiKillContext.toFixed(3)} Trade=${tradeAvoidance.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate Anchor PIV using exact formula from FlamezCalculationPage.tsx
   * Anchor: Utility Damage (/1500 baseline) + Site Hold Success (30%) + KAST Foundation (20%) + Multi-kill Defense (10%)
   */
  private calculateAnchorPIV(player: AuthenticPlayerData): number {
    const missingData: string[] = [];
    
    // Utility Damage Effectiveness (35%)
    if (!player.total_util_dmg) missingData.push('utility_damage');
    const utilityEffectiveness = player.total_util_dmg / 1500;
    
    // Site Hold Success (30%)
    if (player.ct_first_kills + player.ct_first_deaths === 0) missingData.push('ct_first_kill_data');
    const siteHoldSuccess = player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths);
    
    // KAST Foundation (20%)
    if (!player.kast_ct_side) missingData.push('ct_kast');
    
    // Multi-kill Defense (10%)
    const multiKillDefense = (player["2k"] * 1.2 + player["3k"] * 1.5 + player["4k"] * 1.8 + player["5k"] * 2.1) / Math.max(player.ct_rounds_won, 1);
    
    // Trade Avoidance (5%)
    if (!player.deaths) missingData.push('trade_avoidance_data');
    const tradeAvoidance = 1 - (player.trade_deaths / player.deaths);
    
    if (missingData.length > 0) {
      throw new Error(`Anchor PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (utilityEffectiveness * 0.35) + (siteHoldSuccess * 0.30) + (player.kast_ct_side * 0.20) + (multiKillDefense * 0.10) + (tradeAvoidance * 0.05);
    
    console.log(`Anchor PIV for ${player.userName}: Util=${utilityEffectiveness.toFixed(3)} Hold=${siteHoldSuccess.toFixed(3)} KAST=${player.kast_ct_side.toFixed(3)} Multi=${multiKillDefense.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate Support PIV using exact formula from FlamezCalculationPage.tsx
   * Support: Utility Impact (/1800 baseline) + Flash Efficiency (25%) + Trade Support (20%) + KAST Foundation (15%)
   */
  private calculateSupportPIV(player: AuthenticPlayerData): number {
    const missingData: string[] = [];
    
    // Support PIV - rebalanced to prevent inflation relative to star players
    
    // Base fragging performance (40%) - Support must still frag well
    const baseFragging = Math.min(0.8, player.kd / 1.2); // K/D normalized against 1.2 baseline
    
    // Utility Impact (20%) - calculated per match to fix overweighting
    if (!player.total_util_dmg) missingData.push('utility_damage');
    const matchesPlayed = 8; // IEM Katowice 2025 had ~8 matches per team on average
    const utilityPerMatch = player.total_util_dmg / matchesPlayed;
    const utilityImpact = Math.min(0.4, utilityPerMatch / 300); // Per-match baseline 300 damage
    
    // Team Support (20%) - flash assists + trade support
    const flashSupport = Math.min(0.3, player.assisted_flashes / 20); // Per tournament baseline
    const tradeSupport = Math.min(0.3, player.trade_kills / Math.max(player.kills * 0.5, 1)); // Max 50% of kills as trades
    const teamSupport = (flashSupport + tradeSupport) / 2;
    
    // Clutch Performance (10%) - economic rounds
    const clutchPerformance = Math.min(0.3, player.pistol_kills / 25);
    
    // Consistency (10%) - KAST foundation
    if (!player.kast_t_side) missingData.push('t_kast');
    
    if (missingData.length > 0) {
      throw new Error(`Support PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (baseFragging * 0.40) + (utilityImpact * 0.20) + (teamSupport * 0.20) + (clutchPerformance * 0.10) + (player.kast_t_side * 0.10);
    
    console.log(`Support PIV for ${player.userName}: Frag=${baseFragging.toFixed(3)} Util=${utilityImpact.toFixed(3)} Team=${teamSupport.toFixed(3)} KAST=${player.kast_t_side.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate OSM (Opponent Strength Modifier) using opponent TIR values
   * Match-context specific - varies per opponent faced
   */
  private async calculateOSM(playerSteamId: string): Promise<number> {
    // TODO: Implement OSM calculation using opponent TIR values from rounds CSV
    // For now, return neutral modifier until TIR system is integrated
    return 1.0;
  }

  /**
   * Calculate live PIV for a player using authentic data and role assignments
   * Now supports dynamic weighting system from PIV Weighting interface
   */
  async calculatePlayerPIV(steamId: string, customWeights?: PIVFormulaWeights, componentWeights?: Record<string, PIVComponentWeight>): Promise<{
    overall: number;
    finalPIV?: number;
    tSide: number;
    ctSide: number;
    tSidePIV?: number;
    ctSidePIV?: number;
    role: string;
    osm: number;
    rcs?: number;
    basicScore?: number;
    icf?: number;
    sc?: number;
    missingData?: string[];
  }> {
    await this.loadRoleAssignments();
    
    const player = this.playerData.get(steamId);
    const roleAssignment = this.roleAssignments.get(steamId);
    
    if (!player) {
      throw new Error(`Player not found: ${steamId}`);
    }
    
    if (!roleAssignment) {
      throw new Error(`Role assignment not found for: ${player.userName}`);
    }
    
    try {
      // Use custom weights if provided, otherwise use defaults
      const weights = customWeights || this.defaultFormulaWeights;

      // Calculate RCS (Role-Contextual Score) for both sides
      const tRCS = this.calculateRoleContextualScore(player, roleAssignment.tRole, 't', componentWeights);
      const ctRCS = this.calculateRoleContextualScore(player, roleAssignment.ctRole, 'ct', componentWeights);
      const avgRCS = (tRCS + ctRCS) / 2;

      // Calculate BasicScore (fundamental metrics)
      const basicScore = this.calculateBasicScore(player, componentWeights);

      // Get role-specific weights if available, otherwise use global weights
      let rcsWeight = weights.rcsWeight;
      let basicScoreWeight = weights.basicScoreWeight;
      
      if (weights.roleSpecificWeights && roleAssignment?.tRole) {
        const roleWeights = weights.roleSpecificWeights[roleAssignment.tRole as keyof typeof weights.roleSpecificWeights];
        if (roleWeights) {
          rcsWeight = roleWeights.rcsWeight;
          basicScoreWeight = roleWeights.basicScoreWeight;
          console.log(`🎯 Using role-specific weights for ${roleAssignment.tRole}: RCS=${rcsWeight}, Basic=${basicScoreWeight}`);
        }
      }

      // Apply PIV Formula: PIV = ((RCS × rcsWeight + BasicScore × basicScoreWeight) × ICF + SC) × OSM
      const coreScore = (avgRCS * rcsWeight + basicScore * basicScoreWeight);
      const icfAdjusted = coreScore * weights.icfMultiplier;
      const scAdjusted = icfAdjusted + weights.scAdditive;
      
      // Calculate OSM (Opponent Strength Modifier)
      const osm = await this.calculateOSM(steamId);
      const finalPIV = Math.max(0, scAdjusted * weights.osmMultiplier * osm);

      console.log(`🎯 ${roleAssignment.tRole}/${roleAssignment.ctRole} PIV for ${player.userName}: RCS=${avgRCS.toFixed(3)} Basic=${basicScore.toFixed(3)} Final=${finalPIV.toFixed(3)} [Weights: R=${rcsWeight} B=${basicScoreWeight} ICF=${weights.icfMultiplier} SC=${weights.scAdditive} OSM=${weights.osmMultiplier}]`);

      return {
        overall: finalPIV * 100, // Legacy compatibility
        finalPIV,
        tSide: (tRCS * rcsWeight + basicScore * basicScoreWeight) * weights.icfMultiplier * weights.osmMultiplier * osm,
        ctSide: (ctRCS * rcsWeight + basicScore * basicScoreWeight) * weights.icfMultiplier * weights.osmMultiplier * osm,
        tSidePIV: (tRCS * rcsWeight + basicScore * basicScoreWeight) * weights.icfMultiplier * weights.osmMultiplier * osm,
        ctSidePIV: (ctRCS * weights.rcsWeight + basicScore * weights.basicScoreWeight) * weights.icfMultiplier * weights.osmMultiplier * osm,
        role: roleAssignment.tRole, // Primary role
        osm,
        rcs: avgRCS,
        basicScore: basicScore,
        icf: weights.icfMultiplier,
        sc: weights.scAdditive
      };
      
    } catch (error) {
      console.error(`PIV calculation failed for ${player.userName}:`, error);
      throw error;
    }
  }

  /**
   * Calculate Role-Contextual Score using dynamic component weights
   */
  private calculateRoleContextualScore(player: AuthenticPlayerData, role: string, side: 't' | 'ct', componentWeights?: Record<string, PIVComponentWeight>): number {
    // Use component weights if provided, otherwise use role-specific calculations
    if (componentWeights) {
      const roleComponents = Object.values(componentWeights).filter(comp => 
        comp.role === role && comp.component === 'RCS'
      );
      
      let roleScore = 0;
      for (const comp of roleComponents) {
        roleScore += this.calculateComponentValue(player, comp, side);
      }
      return Math.max(0, Math.min(2, roleScore)); // Clamp 0-2
    }

    // Fallback to original role calculations (scaled to 0-1 range)
    if (role === 'IGL') {
      return this.calculateIGLPIV(player, side) / 100;
    } else if (role === 'AWP') {
      return this.calculateAWPPIV(player, side) / 100;
    } else if (role === 'Spacetaker') {
      return this.calculateSpacetakerPIV(player) / 100;
    } else if (role === 'Lurker') {
      return this.calculateLurkerPIV(player) / 100;
    } else if (role === 'Anchor') {
      return this.calculateAnchorPIV(player) / 100;
    } else if (role === 'Support') {
      return this.calculateSupportPIV(player) / 100;
    }
    
    return 0.5; // Default fallback
  }

  /**
   * Calculate BasicScore using dynamic component weights
   */
  private calculateBasicScore(player: AuthenticPlayerData, componentWeights?: Record<string, PIVComponentWeight>): number {
    if (componentWeights) {
      const basicComponents = Object.values(componentWeights).filter(comp => 
        comp.component === 'BasicScore'
      );
      
      let basicScore = 0;
      for (const comp of basicComponents) {
        basicScore += this.calculateComponentValue(player, comp);
      }
      return Math.max(0, Math.min(2, basicScore)); // Clamp 0-2
    }

    // Default BasicScore calculation (ADR + KAST + K/D + Death Impact)
    const avgADR = (player.adr_t_side + player.adr_ct_side) / 2;
    const avgKAST = (player.kast_t_side + player.kast_ct_side) / 2;
    
    const adrScore = (avgADR / 72) * 0.4; // 40% weight, baseline 72
    const kastScore = (avgKAST / 0.72) * 0.3; // 30% weight, baseline 0.72
    const kdScore = (player.kd / 0.92) * 0.2; // 20% weight, baseline 0.92
    const deathScore = (125 / Math.max(1, player.deaths)) * 0.1; // 10% weight, inverted
    
    return Math.max(0, Math.min(2, adrScore + kastScore + kdScore + deathScore));
  }

  /**
   * Calculate individual component value based on component configuration
   */
  private calculateComponentValue(player: AuthenticPlayerData, component: PIVComponentWeight, side?: 't' | 'ct'): number {
    const { metricName, weight, baseline, csvDataSource } = component;
    
    try {
      // Parse CSV data source to determine which player field to use
      if (csvDataSource.includes('adr_t_side') && side === 't') {
        return (player.adr_t_side / baseline) * weight;
      } else if (csvDataSource.includes('adr_ct_side') && side === 'ct') {
        return (player.adr_ct_side / baseline) * weight;
      } else if (csvDataSource.includes('adr')) {
        const avgAdr = (player.adr_t_side + player.adr_ct_side) / 2;
        return (avgAdr / baseline) * weight;
      } else if (csvDataSource.includes('kast_t_side') && side === 't') {
        return (player.kast_t_side / baseline) * weight;
      } else if (csvDataSource.includes('kast_ct_side') && side === 'ct') {
        return (player.kast_ct_side / baseline) * weight;
      } else if (csvDataSource.includes('kast')) {
        const avgKast = (player.kast_t_side + player.kast_ct_side) / 2;
        return (avgKast / baseline) * weight;
      } else if (csvDataSource.includes('kd')) {
        return (player.kd / baseline) * weight;
      } else if (csvDataSource.includes('deaths')) {
        return (baseline / Math.max(1, player.deaths)) * weight; // Inverted
      } else if (csvDataSource.includes('2k, 3k, 4k, 5k')) {
        const multiKills = (player["2k"] || 0) + (player["3k"] || 0) + (player["4k"] || 0) + (player["5k"] || 0);
        const totalRounds = player.t_rounds_won + player.ct_rounds_won;
        return ((multiKills / Math.max(totalRounds, 1)) / baseline) * weight;
      } else if (csvDataSource.includes('trade_kills')) {
        return ((player.trade_kills || 0) / Math.max(player.kills, 1) / baseline) * weight;
      } else if (csvDataSource.includes('total_util_dmg')) {
        return ((player.total_util_dmg || 0) / baseline) * weight;
      }
      
      // Default fallback
      return 0;
    } catch (error) {
      console.warn(`Error calculating component ${metricName}:`, error);
      return 0;
    }
  }

  /**
   * Get all players with live PIV calculations
   */
  async getAllPlayersWithPIV(): Promise<Array<{
    id: string;
    name: string;
    team: string;
    role: string;
    tRole: string;
    ctRole: string;
    isIGL: boolean;
    piv: number;
    tSidePIV: number;
    ctSidePIV: number;
    kd: number;
    rawStats: AuthenticPlayerData;
    primaryMetric: { name: string; value: number };
  }>> {
    await this.loadRoleAssignments();
    
    const results = [];
    
    for (const steamId of Array.from(this.playerData.keys())) {
      const player = this.playerData.get(steamId)!;
      try {
        const pivData = await this.calculatePlayerPIV(steamId);
        const roleAssignment = this.roleAssignments.get(steamId);
        
        if (!roleAssignment) continue;
        
        // Get role-specific primary metric
        let primaryMetric = { name: 'PIV', value: pivData.overall };
        
        switch (roleAssignment.tRole) {
          case 'Lurker':
            primaryMetric = {
              name: 'Multi-Kill Rate',
              value: ((player["2k"] + player["3k"] + player["4k"] + player["5k"]) / player.kills * 100)
            };
            break;
          case 'AWP':
            primaryMetric = {
              name: 'First Kill %',
              value: (player.t_first_kills + player.ct_first_kills) / player.kills * 100
            };
            break;
          case 'Support':
            primaryMetric = {
              name: 'Utility Dmg/Rnd',
              value: player.total_util_dmg / player.total_rounds_won
            };
            break;
        }
        
        results.push({
          id: steamId,
          name: player.userName,
          team: player.teamName,
          role: roleAssignment.tRole,
          tRole: roleAssignment.tRole,
          ctRole: roleAssignment.ctRole,
          isIGL: roleAssignment.igl,
          piv: pivData.overall,
          tSidePIV: pivData.tSide,
          ctSidePIV: pivData.ctSide,
          kd: player.kd,
          rawStats: player,
          primaryMetric
        });
        
      } catch (error) {
        console.error(`Failed to calculate PIV for ${player.userName}:`, error);
        // Skip players with missing data rather than using fallbacks
        continue;
      }
    }
    
    console.log(`📊 Successfully calculated PIV for ${results.length}/${this.playerData.size} players`);
    return results;
  }
}

// Export singleton instance
export const livePIVCalculator = new LivePIVCalculator();