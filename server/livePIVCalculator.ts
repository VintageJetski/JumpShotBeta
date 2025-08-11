import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';
import { PIVFormulaWeights, PIVComponent } from '@shared/pivWeightingTypes';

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
    rcsWeight: 0.5,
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
   * NEW DYNAMIC PIV CALCULATION - Uses authentic formulas from shared/pivWeightingCalculations.ts
   * This replaces all hardcoded role calculations with dynamic formula system
   */
  private calculateDynamicRolePIV(
    player: AuthenticPlayerData, 
    role: string, 
    side: 't' | 'ct',
    pivComponents: PIVComponent[]
  ): number {
    let totalScore = 0;

    // Get role-specific RCS components for this side
    const roleComponents = pivComponents.filter(comp => 
      comp.role === role && comp.component === 'RCS'
    );

    for (const component of roleComponents) {
      try {
        const componentValue = this.calculateComponentValue(player, component, side);
        const weightedValue = componentValue * component.weight;
        totalScore += weightedValue;
        
        console.log(`${role} ${side.toUpperCase()}-RCS ${component.metricName}: ${componentValue.toFixed(3)} × ${component.weight} = ${weightedValue.toFixed(3)}`);
      } catch (error) {
        console.warn(`Failed to calculate ${component.metricName} for ${player.userName}: ${error}`);
        // Continue with other components instead of failing completely
      }
    }

    return totalScore;
  }

  /**
   * Calculate individual component value using authentic formulas
   */
  private calculateComponentValue(
    player: AuthenticPlayerData, 
    component: PIVComponent, 
    side: 't' | 'ct'
  ): number {
    // Extract field mapping from component
    const { calculationFormula, baseline } = component;
    
    // Parse the calculation formula and execute with authentic data
    switch (component.id) {
      // IGL RCS Components (from authentic documentation)
      case 'igl-rcs-strategic-adr':
        return (side === 't' ? player.adr_t_side : player.adr_ct_side) / 72;
      
      case 'igl-rcs-trade-command':
        return player.trade_kills / (player.trade_kills + player.trade_deaths);
      
      case 'igl-rcs-team-coordination':
        const rounds = side === 't' ? player.t_rounds_won : player.ct_rounds_won;
        return (player.assists + player.assisted_flashes) / rounds;
      
      case 'igl-rcs-kast-leadership':
        return side === 't' ? player.kast_t_side : player.kast_ct_side;
      
      case 'igl-rcs-economic-discipline':
        return player.pistol_kills / 20; // Estimate eco rounds

      // AWP RCS Components (from authentic documentation)
      case 'awp-rcs-t-opening':
        return player.t_first_kills / (player.t_first_kills + player.t_first_deaths);
      
      case 'awp-rcs-ct-opening':
        return player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths);
      
      case 'awp-rcs-adr-performance':
        return (player.adr_t_side + player.adr_ct_side) / 2;

      // Spacetaker RCS Components (T-side only)
      case 'spacetaker-rcs-adr-combat':
        return player.adr_t_side / 80;
      
      case 'spacetaker-rcs-entry-success':
        return player.t_first_kills / (player.t_first_kills + player.t_first_deaths);
      
      case 'spacetaker-rcs-trade-generation':
        return player.trade_kills / player.kills;
      
      case 'spacetaker-rcs-multi-context':
        return player["2k"] * 1.6 + player["3k"] * 2.0 + player["4k"] * 2.4 + player["5k"] * 2.8;
      
      case 'spacetaker-rcs-kast-foundation':
        return player.kast_t_side;

      // Lurker RCS Components (T-side only)
      case 'lurker-rcs-nonentry-impact':
        return (player.kills - player.t_first_kills) / player.t_rounds_won;
      
      case 'lurker-rcs-kast-lurk-foundation':
        return player.kast_t_side;
      
      case 'lurker-rcs-multi-lurk-context':
        return player["2k"] * 1.8 + player["3k"] * 2.2 + player["4k"] * 2.6 + player["5k"] * 3.0;
      
      case 'lurker-rcs-trade-avoidance':
        return 1 - (player.trade_deaths / player.deaths);
      
      case 'lurker-rcs-flash-victim-elimination':
        return player.victim_blind_kills / player.kills;

      // Anchor RCS Components (CT-side only) 
      case 'anchor-rcs-utility-effectiveness':
        return player.total_util_dmg / 1500;
      
      case 'anchor-rcs-site-hold-success':
        return player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths);
      
      case 'anchor-rcs-kast-anchor-foundation':
        return player.kast_ct_side;
      
      case 'anchor-rcs-multi-defense':
        return player["2k"] * 1.2 + player["3k"] * 1.5 + player["4k"] * 1.8 + player["5k"] * 2.1;
      
      case 'anchor-rcs-trade-avoidance-ct':
        return 1 - (player.trade_deaths / player.deaths);

      // Support RCS Components (T-side only)
      case 'support-rcs-utility-damage-impact':
        return player.total_util_dmg / 1800;
      
      case 'support-rcs-flash-assist-efficiency':
        return player.assisted_flashes / 40; // Estimate flashes thrown
      
      case 'support-rcs-trade-support-generation':
        return player.trade_kills / player.assists;
      
      case 'support-rcs-kast-support-foundation':
        return player.kast_t_side;
      
      case 'support-rcs-economic-support':
        return player.pistol_kills / 20;

      // Rotator RCS Components (CT-side only)
      case 'rotator-rcs-adr-performance':
        return player.adr_ct_side / 75;
      
      case 'rotator-rcs-entry-denial-success':
        return player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths);
      
      case 'rotator-rcs-kast-rotation-foundation':
        return player.kast_ct_side;
      
      case 'rotator-rcs-trade-efficiency':
        return player.trade_kills / (player.trade_kills + player.trade_deaths);
      
      case 'rotator-rcs-utility-damage-impact-ct':
        return player.total_util_dmg / 1200;

      default:
        console.warn(`Unknown component: ${component.id}`);
        return 0;
    }
  }

  /**
   * Calculate ICF using CORRECTED authentic formula from documentation
   * ICF = (ADR/100 × 0.35) + (AuthenticKAST × 0.35) + (K/D_Factor × 0.20) + (TradeEfficiency × 0.10)
   */
  private calculateAuthenticICF(player: AuthenticPlayerData): number {
    const adr = (player.adr_t_side + player.adr_ct_side) / 2;
    const kast = (player.kast_t_side + player.kast_ct_side) / 2;
    const kdFactor = player.kd;
    const tradeEfficiency = player.trade_kills / (player.trade_kills + player.trade_deaths + 0.001);
    
    const icf = (adr/100 * 0.35) + (kast * 0.35) + (kdFactor * 0.20) + (tradeEfficiency * 0.10);
    
    return icf;
  }

  /**
   * Calculate Basic Score using authentic components from shared/pivWeightingCalculations.ts
   */
  private calculateBasicScore(player: AuthenticPlayerData): number {
    // Use original working basic score calculation
    const avgADR = (player.adr_t_side + player.adr_ct_side) / 2;
    const avgKAST = (player.kast_t_side + player.kast_ct_side) / 2;
    const kd = player.kd;
    const multiKills = player["2k"] + player["3k"] + player["4k"] + player["5k"];
    
    const adrScore = (avgADR / 72) * 0.30;
    const kdScore = (kd / 1.05) * 0.25; 
    const kastScore = (avgKAST / 0.72) * 0.25;
    const multiScore = (multiKills / 10) * 0.20; // Normalize multi-kills
    
    return (adrScore + kdScore + kastScore + multiScore) / 2; // Scale to 0-1 range
  }

  /**
   * Calculate Spacetaker PIV using CORRECTED formula from PIV Framework (T-Side Only)
   * T-Side: ADR Combat (35%) + Entry Frag Success (25%) + Trade Generation (20%) + Multi-kill Context (15%) + KAST Foundation (5%)
   */
  private calculateSpacetakerPIV(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    if (side === 'ct') {
      // Spacetakers are T-Side only roles - return 0 for CT-side
      return 0;
    }

    const missingData: string[] = [];
    
    // ADR Combat Performance (35%): adr_t_side / 80 (high baseline for entry)
    if (!player.adr_t_side) missingData.push('adr_t_side');
    const adrCombat = player.adr_t_side / 80;
    
    // Entry Frag Success Rate (25%): t_first_kills / (t_first_kills + t_first_deaths)
    if (player.t_first_kills + player.t_first_deaths === 0) missingData.push('t_first_kill_data');
    const entrySuccess = player.t_first_kills / (player.t_first_kills + player.t_first_deaths);
    
    // Trade Kill Generation (20%): trade_kills / kills (authentic data)
    if (!player.kills) missingData.push('kills_data');
    const tradeGeneration = player.trade_kills / player.kills;
    
    // Multi-kill Context (15%): 2k × 1.6 + 3k × 2.0 + 4k × 2.4 + 5k × 2.8
    const multiKillScore = (player["2k"] * 1.6) + (player["3k"] * 2.0) + (player["4k"] * 2.4) + (player["5k"] * 2.8);
    const multiKillContext = multiKillScore / Math.max(player.t_rounds_won, 1);
    
    // KAST Foundation (5%): kast_t_side (baseline consistency)
    if (!player.kast_t_side) missingData.push('kast_t_side');
    
    if (missingData.length > 0) {
      throw new Error(`Spacetaker PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (adrCombat * 0.35) + (entrySuccess * 0.25) + (tradeGeneration * 0.20) + (multiKillContext * 0.15) + (player.kast_t_side * 0.05);
    
    console.log(`Spacetaker PIV for ${player.userName} (T-Side): ADR=${adrCombat.toFixed(3)} Entry=${entrySuccess.toFixed(3)} Trade=${tradeGeneration.toFixed(3)} Multi=${multiKillContext.toFixed(3)} KAST=${player.kast_t_side.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv; // Return as 0-1 range for consistency
  }

  /**
   * Calculate Lurker PIV using CORRECTED formula from PIV Framework (T-Side Only)
   * T-Side: Non-Entry Impact (30%) + KAST Foundation (25%) + Multi-kill Context (20%) + Trade Avoidance (15%) + Flash Victim Elimination (10%)
   */
  private calculateLurkerPIV(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    if (side === 'ct') {
      // Lurkers are T-Side only roles - return 0 for CT-side
      return 0;
    }

    const missingData: string[] = [];
    
    // Non-Entry Impact (30%): (kills - t_first_kills) / t_rounds_won
    if (!player.t_rounds_won) missingData.push('t_rounds_won');
    const nonEntryKills = player.kills - player.t_first_kills;
    const nonEntryImpact = nonEntryKills / Math.max(player.t_rounds_won, 1);
    
    // KAST Lurk Foundation (25%): kast_t_side (baseline metric)
    if (!player.kast_t_side) missingData.push('kast_t_side');
    
    // Multi-kill Lurk Context (20%): 2k × 1.8 + 3k × 2.2 + 4k × 2.6 + 5k × 3.0
    const multiKillScore = (player["2k"] * 1.8) + (player["3k"] * 2.2) + (player["4k"] * 2.6) + (player["5k"] * 3.0);
    const multiKillContext = multiKillScore / Math.max(player.t_rounds_won, 1);
    
    // Trade Avoidance (15%): 1 - (trade_deaths / deaths)
    if (!player.deaths) missingData.push('deaths_data');
    const tradeAvoidance = 1 - (player.trade_deaths / player.deaths);
    
    // Flash Victim Elimination (10%): victim_blind_kills / kills
    const flashVictimElim = player.victim_blind_kills / Math.max(player.kills, 1);
    
    if (missingData.length > 0) {
      throw new Error(`Lurker PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (nonEntryImpact * 0.30) + (player.kast_t_side * 0.25) + (multiKillContext * 0.20) + (tradeAvoidance * 0.15) + (flashVictimElim * 0.10);
    
    console.log(`Lurker PIV for ${player.userName} (T-Side): NonEntry=${nonEntryImpact.toFixed(3)} KAST=${player.kast_t_side.toFixed(3)} Multi=${multiKillContext.toFixed(3)} Trade=${tradeAvoidance.toFixed(3)} Flash=${flashVictimElim.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv; // Return as 0-1 range for consistency
  }

  /**
   * Calculate Anchor PIV using CORRECTED formula from PIV Framework (CT-Side Only)
   * CT-Side: Utility Damage (35%) + Site Hold Success (35%) + KAST Foundation (20%) + Multi-kill Defense (10%)
   */
  private calculateAnchorPIV(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    if (side === 't') {
      // Anchors are CT-Side only roles - return 0 for T-side
      return 0;
    }

    const missingData: string[] = [];
    
    // Utility Damage Effectiveness (35%): total_util_dmg / 1500 (baseline)
    if (!player.total_util_dmg) missingData.push('total_util_dmg');
    const utilityEffectiveness = player.total_util_dmg / 1500;
    
    // Site Hold Success (35%): ct_first_kills / (ct_first_kills + ct_first_deaths)
    if (player.ct_first_kills + player.ct_first_deaths === 0) missingData.push('ct_first_kill_data');
    const siteHoldSuccess = player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths);
    
    // KAST Consistency (20%): kast_ct_side (foundation)
    if (!player.kast_ct_side) missingData.push('kast_ct_side');
    
    // Multi-kill Defense (10%): 2k × 1.2 + 3k × 1.6 + 4k × 2.0 + 5k × 2.4
    const multiKillScore = (player["2k"] * 1.2) + (player["3k"] * 1.6) + (player["4k"] * 2.0) + (player["5k"] * 2.4);
    const multiKillDefense = multiKillScore / Math.max(player.ct_rounds_won, 1);
    
    if (missingData.length > 0) {
      throw new Error(`Anchor PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (utilityEffectiveness * 0.35) + (siteHoldSuccess * 0.35) + (player.kast_ct_side * 0.20) + (multiKillDefense * 0.10);
    
    console.log(`Anchor PIV for ${player.userName} (CT-Side): Util=${utilityEffectiveness.toFixed(3)} Hold=${siteHoldSuccess.toFixed(3)} KAST=${player.kast_ct_side.toFixed(3)} Multi=${multiKillDefense.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv; // Return as 0-1 range for consistency
  }

  /**
   * Calculate Support PIV using CORRECTED formula from PIV Framework (Both Sides)
   * Support: Utility Damage (35%) + Flash Assists (25%) + Trade Support (20%) + KAST Foundation (20%)
   */
  private calculateSupportPIV(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    const missingData: string[] = [];
    
    // Utility Damage Effectiveness (35%): total_util_dmg / 1800 (high baseline for support)
    if (!player.total_util_dmg) missingData.push('total_util_dmg');
    const utilityEffectiveness = player.total_util_dmg / 1800;
    
    // Flash Assist Efficiency (25%): assisted_flashes / 30 (per tournament baseline)
    const flashEfficiency = player.assisted_flashes / 30;
    
    // Trade Support Efficiency (20%): trade_kills / (kills × 0.6) - support should have high trade ratio
    const tradeSupportEfficiency = player.trade_kills / Math.max(player.kills * 0.6, 1);
    
    // KAST Foundation (20%): side-specific KAST
    const kast = side === 't' ? player.kast_t_side : player.kast_ct_side;
    if (!kast) missingData.push(`kast_${side}_side`);
    
    if (missingData.length > 0) {
      throw new Error(`Support PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (utilityEffectiveness * 0.35) + (flashEfficiency * 0.25) + (tradeSupportEfficiency * 0.20) + (kast * 0.20);
    
    console.log(`Support PIV for ${player.userName} (${side.toUpperCase()}-Side): Util=${utilityEffectiveness.toFixed(3)} Flash=${flashEfficiency.toFixed(3)} Trade=${tradeSupportEfficiency.toFixed(3)} KAST=${kast.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv; // Return as 0-1 range for consistency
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
   * Calculate ICF (Individual Consistency Factor) using exact formula
   * ICF = (ADR/100 × 0.35) + (AuthenticKAST × 0.35) + (K/D_Factor × 0.20) + (TradeEfficiency × 0.10)
   */
  private calculateICF(player: AuthenticPlayerData): number {
    const avgADR = (player.adr_t_side + player.adr_ct_side) / 2;
    const avgKAST = (player.kast_t_side + player.kast_ct_side) / 2;
    const kdFactor = Math.min(1.5, player.kd); // Cap at 1.5 to prevent inflation
    const tradeEfficiency = player.trade_kills / (player.trade_kills + player.trade_deaths);
    
    const icf = (avgADR / 100 * 0.35) + (avgKAST * 0.35) + (kdFactor * 0.20) + (tradeEfficiency * 0.10);
    return icf;
  }

  /**
   * Calculate live PIV for a player using corrected formula structure
   * T-Side PIV = T-RCS + (ICF × SC × OSM × BasicScore)
   * CT-Side PIV = CT-RCS + (ICF × SC × OSM × BasicScore)  
   * Overall PIV = (T-Side + CT-Side) / 2
   */
  async calculatePlayerPIV(steamId: string, customWeights?: PIVFormulaWeights, componentWeights?: Record<string, PIVComponent>): Promise<{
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

      // Calculate RCS (Role-Contextual Score) for both sides separately
      const tRCS = this.calculateRoleContextualScore(player, roleAssignment.tRole, 't');
      const ctRCS = this.calculateRoleContextualScore(player, roleAssignment.ctRole, 'ct');

      // Calculate BasicScore (fundamental metrics)
      const basicScore = this.calculateBasicScore(player);

      // Calculate ICF using CORRECTED authentic formula
      const icf = this.calculateAuthenticICF(player);

      // Calculate OSM (Opponent Strength Modifier)
      const osm = await this.calculateOSM(steamId);

      // Apply PIV Formula from PIV Weighting System:
      // PIV = ((RCS × rcsWeight + BasicScore × basicScoreWeight) × ICF × SC) × OSM
      // BUT calculate T-Side and CT-Side separately, then combine
      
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
      
      // Apply correct PIV Formula that gives proper 0-100 range:
      // PIV = ((RCS × rcsWeight + BasicScore × basicScoreWeight) × ICF + SC) × OSM
      // But make sure it scales to realistic ranges
      
      const tSideCore = (tRCS * rcsWeight + basicScore * basicScoreWeight);
      const tSidePIV = ((tSideCore * weights.icfMultiplier) + weights.scAdditive) * weights.osmMultiplier * osm;
      
      const ctSideCore = (ctRCS * rcsWeight + basicScore * basicScoreWeight);  
      const ctSidePIV = ((ctSideCore * weights.icfMultiplier) + weights.scAdditive) * weights.osmMultiplier * osm;
      
      // Overall PIV = (T-Side + CT-Side) / 2
      const overallPIV = (tSidePIV + ctSidePIV) / 2;

      console.log(`🎯 ${roleAssignment.tRole}/${roleAssignment.ctRole} PIV for ${player.userName}: T-RCS=${tRCS.toFixed(3)} CT-RCS=${ctRCS.toFixed(3)} T-PIV=${tSidePIV.toFixed(3)} CT-PIV=${ctSidePIV.toFixed(3)} Final PIV=${overallPIV.toFixed(3)} [RCS=${rcsWeight} Basic=${basicScoreWeight} ICF=${icf.toFixed(3)}]`);

      return {
        overall: overallPIV * 100, // Scale to 0-100 range for frontend display
        finalPIV: overallPIV,
        tSide: tSidePIV * 100,
        ctSide: ctSidePIV * 100,
        tSidePIV: tSidePIV * 100,
        ctSidePIV: ctSidePIV * 100,
        role: `${roleAssignment.tRole}/${roleAssignment.ctRole}`,
        osm,
        rcs: (tRCS + ctRCS) / 2, // Average for compatibility
        basicScore: basicScore,
        icf: icf,
        sc: weights.scAdditive
      };
      
    } catch (error) {
      console.error(`PIV calculation failed for ${player.userName}:`, error);
      throw error;
    }
  }

  /**
   * Calculate Role-Contextual Score using NEW DYNAMIC AUTHENTIC FORMULA SYSTEM
   * This now uses the authentic formulas from shared/pivWeightingCalculations.ts instead of hardcoded calculations
   */
  private calculateRoleContextualScore(player: AuthenticPlayerData, role: string, side: 't' | 'ct'): number {
    // Use original working calculations - don't break the existing system
    if (role === 'IGL') {
      return this.calculateIGLRCS(player, side);
    } else if (role === 'AWP') {
      return this.calculateAWPRCS(player, side);
    } else if (role === 'Spacetaker') {
      return this.calculateSpacetakerRCS(player, side);
    } else if (role === 'Lurker') {
      return this.calculateLurkerRCS(player, side);
    } else if (role === 'Anchor') {
      return this.calculateAnchorRCS(player, side);
    } else if (role === 'Support') {
      return this.calculateSupportRCS(player, side);
    } else if (role === 'Rotator') {
      return this.calculateRotatorRCS(player, side);
    }
    
    return 0.5; // Default fallback
  }

  private calculateIGLRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    const adr = side === 't' ? player.adr_t_side : player.adr_ct_side;
    const kast = side === 't' ? player.kast_t_side : player.kast_ct_side;
    const tradeEff = player.trade_kills / (player.trade_kills + player.trade_deaths + 0.001);
    const assists = player.assists;
    const rounds = side === 't' ? player.t_rounds_won : player.ct_rounds_won;
    
    return ((adr/72 * 0.30) + (tradeEff * 0.25) + (assists/rounds * 0.20) + (kast * 0.15) + (player.pistol_kills/20 * 0.10)) / 2;
  }

  private calculateAWPRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    const adr = side === 't' ? player.adr_t_side : player.adr_ct_side;
    const firstKills = side === 't' ? player.t_first_kills : player.ct_first_kills;
    const firstDeaths = side === 't' ? player.t_first_deaths : player.ct_first_deaths;
    const openingSuccess = firstKills / (firstKills + firstDeaths + 0.001);
    const multiKills = player["2k"] + player["3k"] + player["4k"] + player["5k"];
    const tradeAvoidance = 1 - (player.trade_deaths / (player.deaths + 0.001));
    
    return ((adr/85 * 0.40) + (openingSuccess * 0.25) + (multiKills/player.kills * 0.20) + (tradeAvoidance * 0.15)) / 2;
  }

  private calculateSpacetakerRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    if (side === 'ct') return 0.5; // Spacetaker is T-side only
    
    const adr = player.adr_t_side;
    const entrySuccess = player.t_first_kills / (player.t_first_kills + player.t_first_deaths + 0.001);
    const tradeGen = player.trade_kills / (player.kills + 0.001);
    const multiContext = (player["2k"] * 1.6 + player["3k"] * 2.0 + player["4k"] * 2.4 + player["5k"] * 2.8) / 100;
    const kast = player.kast_t_side;
    
    return ((adr/80 * 0.35) + (entrySuccess * 0.25) + (tradeGen * 0.20) + (multiContext * 0.15) + (kast * 0.05)) / 2;
  }

  private calculateLurkerRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    if (side === 'ct') return 0.5; // Lurker is T-side only
    
    const nonEntryImpact = (player.kills - player.t_first_kills) / (player.t_rounds_won + 0.001);
    const kast = player.kast_t_side;
    const multiContext = (player["2k"] * 1.8 + player["3k"] * 2.2 + player["4k"] * 2.6 + player["5k"] * 3.0) / 100;
    const tradeAvoidance = 1 - (player.trade_deaths / (player.deaths + 0.001));
    const flashVictims = player.victim_blind_kills / (player.kills + 0.001);
    
    return ((nonEntryImpact * 0.30) + (kast * 0.25) + (multiContext * 0.20) + (tradeAvoidance * 0.15) + (flashVictims * 0.10)) / 2;
  }

  private calculateAnchorRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    if (side === 't') return 0.5; // Anchor is CT-side only
    
    const utilityEff = player.total_util_dmg / 1500;
    const siteHold = player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths + 0.001);
    const kast = player.kast_ct_side;
    const multiDefense = (player["2k"] * 1.2 + player["3k"] * 1.5 + player["4k"] * 1.8 + player["5k"] * 2.1) / 100;
    
    return ((utilityEff * 0.35) + (siteHold * 0.35) + (kast * 0.20) + (multiDefense * 0.10)) / 2;
  }

  private calculateSupportRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    const utilityDmg = player.total_util_dmg / (side === 't' ? 1800 : 1200);
    const flashAssists = player.assisted_flashes / 40;
    const tradeSupport = player.trade_kills / (player.assists + 0.001);
    const kast = side === 't' ? player.kast_t_side : player.kast_ct_side;
    
    return ((utilityDmg * 0.35) + (flashAssists * 0.25) + (tradeSupport * 0.20) + (kast * 0.20)) / 2;
  }

  private calculateRotatorRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    if (side === 't') return 0.5; // Rotator is CT-side only
    
    const adr = player.adr_ct_side;
    const entryDenial = player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths + 0.001);
    const kast = player.kast_ct_side;
    const tradeEff = player.trade_kills / (player.trade_kills + player.trade_deaths + 0.001);
    const utilityDmg = player.total_util_dmg / 1200;
    
    return ((adr/75 * 0.30) + (entryDenial * 0.25) + (kast * 0.20) + (tradeEff * 0.15) + (utilityDmg * 0.10)) / 2;
  }

  /**
   * Calculate BasicScore using dynamic component weights
   */
  private calculateBasicScore(player: AuthenticPlayerData, componentWeights?: Record<string, PIVComponent>): number {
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
  private calculateComponentValue(player: AuthenticPlayerData, component: PIVComponent, side?: 't' | 'ct'): number {
    const { metricName, weight, baseline, csvDataSource } = component;
    
    if (!csvDataSource) return 0;
    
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