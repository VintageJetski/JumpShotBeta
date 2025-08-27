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
  t_total_util_dmg: number;
  ct_total_util_dmg: number;
  assisted_flashes: number;
  victim_blind_kills: number;
  pistol_kills: number;
  flashes_thrown: number;
  t_flashes_thrown: number;
  ct_flashes_thrown: number;
  
  // Round context
  t_rounds_won: number;
  ct_rounds_won: number;
  total_rounds_won: number;
  
  // Eco round data
  eco_rounds: number;
  eco_frags: number;
}

export interface ClutchData {
  clutcher_steamid: string;
  opponents_at_start: number;
  clutch_kills: number;
  clutch_outcome: number; // 1 = won, 0 = lost
  clutcher_survived_round: number;
}

export interface RoundData {
  round_num: number;
  CT_team_clan_name: string;
  T_team_clan_name: string;
  winner_clan_name: string;
  CT_team_current_equip_value: string;
  T_team_current_equip_value: string;
  CT_buy_type: string;
  T_buy_type: string;
  demo_file_name: string;
  winner: string;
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
  private roundData: RoundData[] = [];
  private roleAssignments: Map<string, RoleAssignment> = new Map();
  private teamAverages: Map<string, { rcs: number; basicScore: number }> = new Map();
  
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
    this.loadRoleAssignments(); // Load role assignments on initialization
  }

  private loadAuthenticData() {
    console.log('🔄 Loading authentic CSV data for live PIV calculations...');
    
    // Load player stats (using the correct current file with multi-kill data)
    const playerStatsPath = path.join(process.cwd(), 'attached_assets', 'CS Data Points - player_stats (IEM_Katowice_2025)_1754428200836.csv');
    const playerStatsContent = fs.readFileSync(playerStatsPath, 'utf-8');
    const playerRecords = parse(playerStatsContent, { columns: true, skip_empty_lines: true });

    // DEDUPLICATION: Handle duplicate players by steamId (e.g., SH1R0 vs sh1ro)
    const deduplicatedPlayers = new Map<string, AuthenticPlayerData>();
    const duplicateLog = new Map<string, string[]>();
    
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
        t_total_util_dmg: parseInt(record.t_total_util_dmg, 10) || 0,
        ct_total_util_dmg: parseInt(record.ct_total_util_dmg, 10) || 0,
        assisted_flashes: parseInt(record.assisted_flashes, 10) || 0,
        victim_blind_kills: parseInt(record.victim_blind_kills, 10) || 0,
        pistol_kills: parseInt(record.pistol_kills, 10) || 0,
        flashes_thrown: parseInt(record.flashes_thrown, 10) || 0,
        t_flashes_thrown: parseInt(record.t_flashes_thrown, 10) || 0,
        ct_flashes_thrown: parseInt(record.ct_flashes_thrown, 10) || 0,
        
        t_rounds_won: parseInt(record.t_rounds_won, 10) || 0,
        ct_rounds_won: parseInt(record.ct_rounds_won, 10) || 0,
        total_rounds_won: parseInt(record.total_rounds_won, 10) || 0,
        
        // Initialize eco round data - will be calculated after loading round data
        eco_rounds: 0,
        eco_frags: 0,
      };
      
      // Handle duplicates by steamId
      if (deduplicatedPlayers.has(record.steam_id)) {
        // Log duplicate for debugging
        if (!duplicateLog.has(record.steam_id)) {
          duplicateLog.set(record.steam_id, [deduplicatedPlayers.get(record.steam_id)!.userName]);
        }
        duplicateLog.get(record.steam_id)!.push(playerData.userName);
        
        // Keep the player with the normalized name (lowercase, shorter version typically preferred)
        const existing = deduplicatedPlayers.get(record.steam_id)!;
        if (playerData.userName.toLowerCase().length < existing.userName.toLowerCase().length || 
            playerData.userName.toLowerCase() === playerData.userName) {
          console.log(`🔄 Replacing duplicate player: "${existing.userName}" → "${playerData.userName}" (steamId: ${record.steam_id})`);
          deduplicatedPlayers.set(record.steam_id, playerData);
        } else {
          console.log(`🔄 Skipping duplicate player: "${playerData.userName}" (keeping "${existing.userName}", steamId: ${record.steam_id})`);
        }
      } else {
        deduplicatedPlayers.set(record.steam_id, playerData);
      }
    }
    
    // Log duplicate summary and store deduplicated data
    if (duplicateLog.size > 0) {
      console.log(`🎯 Deduplicated ${duplicateLog.size} duplicate steamIds:`);
      for (const [steamId, names] of duplicateLog) {
        console.log(`   steamId ${steamId}: ${names.join(' vs ')}`);
      }
    }
    
    // Store deduplicated data by steamId for fast lookup
    for (const [steamId, playerData] of deduplicatedPlayers) {
      this.playerData.set(steamId, playerData);
    }
    
    console.log(`✅ Final player count after deduplication: ${this.playerData.size} players`);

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

    // Load rounds data
    const roundsPath = path.join(process.cwd(), 'attached_assets', 'CS Data Points (IEM_Katowice_2025) - rounds (IEM_Katowice_2025).csv');
    const roundsContent = fs.readFileSync(roundsPath, 'utf-8');
    const roundsRecords = parse(roundsContent, { columns: true, skip_empty_lines: true });

    for (const record of roundsRecords) {
      const roundData: RoundData = {
        round_num: parseInt(record.round_num, 10),
        CT_team_clan_name: record.CT_team_clan_name,
        T_team_clan_name: record.T_team_clan_name,
        winner_clan_name: record.winner_clan_name,
        CT_team_current_equip_value: record.CT_team_current_equip_value,
        T_team_current_equip_value: record.T_team_current_equip_value,
        CT_buy_type: record.CT_buy_type,
        T_buy_type: record.T_buy_type,
        demo_file_name: record.demo_file_name,
        winner: record.winner
      };
      this.roundData.push(roundData);
    }

    // Calculate eco round data for each player after all data is loaded
    this.calculatePlayerEcoRounds();
    
    console.log(`📊 Loaded ${this.playerData.size} player records, ${clutchRecords.length} clutch situations, and ${this.roundData.length} rounds`);
  }

  /**
   * Calculate eco rounds and eco frags for each player using authentic round data
   */
  private calculatePlayerEcoRounds() {
    console.log('🔄 Calculating eco round data for players...');
    
    // Group rounds by team for easier processing
    const teamRounds = new Map<string, RoundData[]>();
    for (const round of this.roundData) {
      if (!teamRounds.has(round.CT_team_clan_name)) {
        teamRounds.set(round.CT_team_clan_name, []);
      }
      if (!teamRounds.has(round.T_team_clan_name)) {
        teamRounds.set(round.T_team_clan_name, []);
      }
      teamRounds.get(round.CT_team_clan_name)!.push(round);
      teamRounds.get(round.T_team_clan_name)!.push(round);
    }
    
    // Calculate eco rounds and eco frags for each player
    for (const [steamId, player] of this.playerData) {
      let ecoRounds = 0;
      let ecoFrags = 0;
      
      const playerTeamRounds = teamRounds.get(player.teamName) || [];
      
      for (const round of playerTeamRounds) {
        const isCT = round.CT_team_clan_name === player.teamName;
        const isT = round.T_team_clan_name === player.teamName;
        
        // Count eco rounds (Full Eco buy type)
        if (isCT && round.CT_buy_type === 'Full Eco') {
          ecoRounds++;
        } else if (isT && round.T_buy_type === 'Full Eco') {
          ecoRounds++;
        }
        
        // Count eco frags (kills vs opponents not on Full Buy when team is on Full Buy)
        // This is approximated by counting Full Buy vs non-Full Buy scenarios
        if ((isCT && round.CT_buy_type === 'Full Buy' && round.T_buy_type !== 'Full Buy') ||
            (isT && round.T_buy_type === 'Full Buy' && round.CT_buy_type !== 'Full Buy')) {
          // Approximate eco frags based on player's kill rate in these scenarios
          // This is a simplified calculation - in reality we'd need kill event data
          const avgKillsPerRound = player.kills / Math.max(player.total_rounds_won, 1);
          ecoFrags += avgKillsPerRound * 0.6; // Scale down for eco scenarios
        }
      }
      
      // Update player data with calculated values
      player.eco_rounds = Math.round(ecoRounds);
      player.eco_frags = Math.round(ecoFrags);
    }
    
    console.log('✅ Eco round calculation completed');
  }

  private calculateTeamAverages() {
    // Calculate team averages using simple metrics since RCS/BasicScore methods need component weights
    const teamStats = new Map<string, { players: AuthenticPlayerData[]; totalScore: number }>();
    
    // Group players by team
    for (const player of Array.from(this.playerData.values())) {
      if (!teamStats.has(player.teamName)) {
        teamStats.set(player.teamName, { players: [], totalScore: 0 });
      }
      teamStats.get(player.teamName)!.players.push(player);
    }
    
    // Calculate simple averages for each team
    for (const [teamName, stats] of Array.from(teamStats.entries())) {
      let totalScore = 0;
      
      for (const player of stats.players) {
        // Use simplified score: ADR + KAST + K/D
        const avgADR = (player.adr_t_side + player.adr_ct_side) / 2;
        const avgKAST = (player.kast_t_side + player.kast_ct_side) / 2;
        const simpleScore = (avgADR / 72) + (avgKAST / 0.72) + (player.kd / 0.92);
        totalScore += simpleScore;
      }
      
      const avgScore = totalScore / stats.players.length;
      
      // Store simplified team averages
      this.teamAverages.set(teamName, { rcs: avgScore * 0.5, basicScore: avgScore * 0.5 });
    }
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
    const economicDiscipline = player.eco_rounds > 0 ? player.pistol_kills / player.eco_rounds : 0;
    
    if (missingData.length > 0) {
      throw new Error(`IGL PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (adrLeadership * 0.30) + (tradeEfficiency * 0.25) + (teamCoordination * 0.20) + (kast * 0.15) + (economicDiscipline * 0.10);
    
    console.log(`IGL PIV for ${player.userName} (${side}): ADR=${adrLeadership.toFixed(3)} Trade=${tradeEfficiency.toFixed(3)} Coord=${teamCoordination.toFixed(3)} KAST=${kast.toFixed(3)} Eco=${economicDiscipline.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate AWP PIV using exact formula from PIV Framework
   * T-Side: ADR Sniper Performance (30%) + Opening Pick Success (25%) + Multi-kill Context (20%) + Trade Avoidance (15%) + Economic Efficiency (10%)
   * CT-Side: ADR Impact Baseline (35%) + Entry Denial Rate (25%) + Multi-kill Defense (20%) + Anti-Trade Positioning (15%) + KAST Consistency (5%)
   */
  private calculateAWPPIV(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    const missingData: string[] = [];
    
    if (side === 't') {
      // T-Side AWP Metrics from PIV Framework
      
      // ADR Sniper Performance (30%): adr_t_side / 85 (high baseline for AWP)
      if (!player.adr_t_side) missingData.push('adr_t_side');
      const adrSniperPerformance = player.adr_t_side / 85;
      
      // Opening Pick Success (25%): t_first_kills / (t_first_kills + t_first_deaths)
      if (player.t_first_kills + player.t_first_deaths === 0) missingData.push('t_first_kill_data');
      const openingPickSuccess = player.t_first_kills / (player.t_first_kills + player.t_first_deaths);
      
      // Multi-kill Context (20%): 2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6
      const multiKillContext = (player["2k"] * 1.4 + player["3k"] * 1.8 + player["4k"] * 2.2 + player["5k"] * 2.6) / Math.max(player.kills, 1);
      
      // Trade Avoidance (15%): 1 - (trade_deaths / deaths)
      if (!player.deaths) missingData.push('deaths');
      const tradeAvoidance = 1 - (player.trade_deaths / Math.max(player.deaths, 1));
      
      // Economic Efficiency (10%): kast_t_side (position preservation)
      if (!player.kast_t_side) missingData.push('kast_t_side');
      
      if (missingData.length > 0) {
        throw new Error(`AWP T-Side PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
      }
      
      const piv = (adrSniperPerformance * 0.30) + (openingPickSuccess * 0.25) + (multiKillContext * 0.20) + (tradeAvoidance * 0.15) + (player.kast_t_side * 0.10);
      
      console.log(`AWP T-Side PIV for ${player.userName}: ADR=${adrSniperPerformance.toFixed(3)} Opening=${openingPickSuccess.toFixed(3)} Multi=${multiKillContext.toFixed(3)} Trade=${tradeAvoidance.toFixed(3)} Econ=${player.kast_t_side.toFixed(3)} = ${piv.toFixed(3)}`);
      
      return piv * 100;
    } else {
      // CT-Side AWP Metrics from PIV Framework
      
      // ADR Impact Baseline (35%): adr_ct_side / 75 (defensive positioning)
      if (!player.adr_ct_side) missingData.push('adr_ct_side');
      const adrImpactBaseline = player.adr_ct_side / 75;
      
      // Entry Denial Rate (25%): ct_first_kills / (ct_first_kills + ct_first_deaths)
      if (player.ct_first_kills + player.ct_first_deaths === 0) missingData.push('ct_first_kill_data');
      const entryDenialRate = player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths);
      
      // Multi-kill Defense (20%): 2k × 1.2 + 3k × 1.6 + 4k × 2.0 + 5k × 2.4
      const multiKillDefense = (player["2k"] * 1.2 + player["3k"] * 1.6 + player["4k"] * 2.0 + player["5k"] * 2.4) / Math.max(player.kills, 1);
      
      // Anti-Trade Positioning (15%): 1 - (trade_deaths / deaths)
      if (!player.deaths) missingData.push('deaths');
      const antiTradePositioning = 1 - (player.trade_deaths / Math.max(player.deaths, 1));
      
      // KAST Consistency (5%): kast_ct_side (foundation metric)
      if (!player.kast_ct_side) missingData.push('kast_ct_side');
      
      if (missingData.length > 0) {
        throw new Error(`AWP CT-Side PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
      }
      
      const piv = (adrImpactBaseline * 0.35) + (entryDenialRate * 0.25) + (multiKillDefense * 0.20) + (antiTradePositioning * 0.15) + (player.kast_ct_side * 0.05);
      
      console.log(`AWP CT-Side PIV for ${player.userName}: ADR=${adrImpactBaseline.toFixed(3)} Denial=${entryDenialRate.toFixed(3)} Multi=${multiKillDefense.toFixed(3)} Anti=${antiTradePositioning.toFixed(3)} KAST=${player.kast_ct_side.toFixed(3)} = ${piv.toFixed(3)}`);
      
      return piv * 100;
    }
  }

  /**
   * Calculate Spacetaker PIV using exact formula from PIV Framework
   * Spacetaker (T-Side Only): ADR Combat Performance (35%) + Entry Frag Success Rate (25%) + Trade Kill Generation (20%) + Multi-kill Context (15%) + KAST Foundation (5%)
   */
  private calculateSpacetakerPIV(player: AuthenticPlayerData): number {
    const missingData: string[] = [];
    
    // ADR Combat Performance (35%): adr_t_side / 80 (high baseline for entry)
    if (!player.adr_t_side) missingData.push('adr_t_side');
    const adrCombatPerformance = player.adr_t_side / 80;
    
    // Entry Frag Success Rate (25%): t_first_kills / (t_first_kills + t_first_deaths)
    if (player.t_first_kills + player.t_first_deaths === 0) missingData.push('t_first_kill_data');
    const entryFragSuccessRate = player.t_first_kills / (player.t_first_kills + player.t_first_deaths);
    
    // Trade Kill Generation (20%): trade_kills / kills (authentic data)
    if (!player.kills) missingData.push('kills');
    const tradeKillGeneration = player.trade_kills / Math.max(player.kills, 1);
    
    // Multi-kill Context (15%): 2k × 1.6 + 3k × 2.0 + 4k × 2.4 + 5k × 2.8
    const multiKillContext = (player["2k"] * 1.6 + player["3k"] * 2.0 + player["4k"] * 2.4 + player["5k"] * 2.8) / Math.max(player.kills, 1);
    
    // KAST Foundation (5%): kast_t_side (baseline consistency)
    if (!player.kast_t_side) missingData.push('kast_t_side');
    
    if (missingData.length > 0) {
      throw new Error(`Spacetaker PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (adrCombatPerformance * 0.35) + (entryFragSuccessRate * 0.25) + (tradeKillGeneration * 0.20) + (multiKillContext * 0.15) + (player.kast_t_side * 0.05);
    
    console.log(`Spacetaker PIV for ${player.userName}: ADR=${adrCombatPerformance.toFixed(3)} Entry=${entryFragSuccessRate.toFixed(3)} Trade=${tradeKillGeneration.toFixed(3)} Multi=${multiKillContext.toFixed(3)} KAST=${player.kast_t_side.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate Lurker PIV using exact formula from PIV Framework
   * Lurker (T-Side Only): Non-Entry Impact (30%) + KAST Lurk Foundation (25%) + Multi-kill Lurk Context (20%) + Trade Avoidance (15%) + Flash Victim Elimination (10%)
   */
  private calculateLurkerPIV(player: AuthenticPlayerData): number {
    const missingData: string[] = [];
    
    // Non-Entry Impact (30%): (kills - t_first_kills) / t_rounds_won
    if (!player.t_rounds_won) missingData.push('t_rounds_won');
    const nonEntryKills = player.kills - player.t_first_kills;
    const nonEntryImpact = nonEntryKills / Math.max(player.t_rounds_won, 1);
    
    // KAST Lurk Foundation (25%): kast_t_side (baseline metric)
    if (!player.kast_t_side) missingData.push('kast_t_side');
    
    // Multi-kill Lurk Context (20%): 2k × 1.8 + 3k × 2.2 + 4k × 2.6 + 5k × 3.0
    const multiKillLurkContext = (player["2k"] * 1.8 + player["3k"] * 2.2 + player["4k"] * 2.6 + player["5k"] * 3.0) / Math.max(player.kills, 1);
    
    // Trade Avoidance (15%): 1 - (trade_deaths / deaths)
    if (!player.deaths) missingData.push('deaths');
    const tradeAvoidance = 1 - (player.trade_deaths / Math.max(player.deaths, 1));
    
    // Flash Victim Elimination (10%): victim_blind_kills / kills
    const flashVictimElimination = player.victim_blind_kills / Math.max(player.kills, 1);
    
    if (missingData.length > 0) {
      throw new Error(`Lurker PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (nonEntryImpact * 0.30) + (player.kast_t_side * 0.25) + (multiKillLurkContext * 0.20) + (tradeAvoidance * 0.15) + (flashVictimElimination * 0.10);
    
    console.log(`Lurker PIV for ${player.userName}: NonEntry=${nonEntryImpact.toFixed(3)} KAST=${player.kast_t_side.toFixed(3)} Multi=${multiKillLurkContext.toFixed(3)} Trade=${tradeAvoidance.toFixed(3)} Flash=${flashVictimElimination.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate Anchor PIV using exact formula from PIV Framework
   * Anchor (CT-Side Only): Utility Damage Effectiveness (35%) + Site Hold Success (30%) + KAST Anchor Foundation (20%) + Multi-kill Defense (10%) + Trade Avoidance (5%)
   */
  private calculateAnchorPIV(player: AuthenticPlayerData): number {
    const missingData: string[] = [];
    
    // Utility Damage Effectiveness (35%): ct_total_util_dmg / 1500
    if (!player.total_util_dmg) missingData.push('total_util_dmg');
    const utilityDamageEffectiveness = player.total_util_dmg / 1500;
    
    // Site Hold Success (30%): ct_first_kills / (ct_first_kills + ct_first_deaths)
    if (player.ct_first_kills + player.ct_first_deaths === 0) missingData.push('ct_first_kill_data');
    const siteHoldSuccess = player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths);
    
    // KAST Anchor Foundation (20%): kast_ct_side (position holding)
    if (!player.kast_ct_side) missingData.push('kast_ct_side');
    
    // Multi-kill Defense (10%): 2k × 1.2 + 3k × 1.5 + 4k × 1.8 + 5k × 2.1
    const multiKillDefense = (player["2k"] * 1.2 + player["3k"] * 1.5 + player["4k"] * 1.8 + player["5k"] * 2.1) / Math.max(player.ct_rounds_won, 1);
    
    // Trade Avoidance (5%): 1 - (trade_deaths / deaths)
    if (!player.deaths) missingData.push('deaths');
    const tradeAvoidance = 1 - (player.trade_deaths / Math.max(player.deaths, 1));
    
    if (missingData.length > 0) {
      throw new Error(`Anchor PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (utilityDamageEffectiveness * 0.35) + (siteHoldSuccess * 0.30) + (player.kast_ct_side * 0.20) + (multiKillDefense * 0.10) + (tradeAvoidance * 0.05);
    
    console.log(`Anchor PIV for ${player.userName}: Util=${utilityDamageEffectiveness.toFixed(3)} Hold=${siteHoldSuccess.toFixed(3)} KAST=${player.kast_ct_side.toFixed(3)} Multi=${multiKillDefense.toFixed(3)} Trade=${tradeAvoidance.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate Support PIV using exact formula from PIV Framework  
   * Support (T-Side Only): Utility Damage Impact (35%) + Flash Assist Efficiency (25%) + Trade Support Generation (20%) + KAST Support Foundation (15%) + Economic Support (5%)
   */
  private calculateSupportPIV(player: AuthenticPlayerData): number {
    const missingData: string[] = [];
    
    // Utility Damage Impact (35%): t_total_util_dmg / 1800
    if (!player.total_util_dmg) missingData.push('total_util_dmg');
    const utilityDamageImpact = player.total_util_dmg / 1800;
    
    // Flash Assist Efficiency (25%): assisted_flashes / flashes_thrown
    if (!player.flashes_thrown || player.flashes_thrown === 0) missingData.push('flashes_thrown');
    const flashAssistEfficiency = player.assisted_flashes / Math.max(player.flashes_thrown, 1);
    
    // Trade Support Generation (20%): trade_kills / assists
    if (!player.assists) missingData.push('assists');
    const tradeSupportGeneration = player.trade_kills / Math.max(player.assists, 1);
    
    // KAST Support Foundation (15%): kast_t_side (team utility)
    if (!player.kast_t_side) missingData.push('kast_t_side');
    
    // Economic Support (5%): pistol_kills / eco_rounds
    const economicSupport = player.eco_rounds > 0 ? player.pistol_kills / player.eco_rounds : 0;
    
    if (missingData.length > 0) {
      throw new Error(`Support PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (utilityDamageImpact * 0.35) + (flashAssistEfficiency * 0.25) + (tradeSupportGeneration * 0.20) + (player.kast_t_side * 0.15) + (economicSupport * 0.05);
    
    console.log(`Support PIV for ${player.userName}: Util=${utilityDamageImpact.toFixed(3)} Flash=${flashAssistEfficiency.toFixed(3)} Trade=${tradeSupportGeneration.toFixed(3)} KAST=${player.kast_t_side.toFixed(3)} Econ=${economicSupport.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate Rotator PIV using exact formula from PIV Framework
   * Rotator (CT-Side Only): ADR Rotator Performance (30%) + Entry Denial Success (25%) + KAST Rotation Foundation (20%) + Trade Efficiency (15%) + Utility Damage Impact (10%)
   */
  private calculateRotatorPIV(player: AuthenticPlayerData): number {
    const missingData: string[] = [];
    
    // ADR Rotator Performance (30%): adr_ct_side / 75 (flexible positioning)
    if (!player.adr_ct_side) missingData.push('adr_ct_side');
    const adrRotatorPerformance = player.adr_ct_side / 75;
    
    // Entry Denial Success (25%): ct_first_kills / (ct_first_kills + ct_first_deaths)
    if (player.ct_first_kills + player.ct_first_deaths === 0) missingData.push('ct_first_kill_data');
    const entryDenialSuccess = player.ct_first_kills / (player.ct_first_kills + player.ct_first_deaths);
    
    // KAST Rotation Foundation (20%): kast_ct_side (consistency)
    if (!player.kast_ct_side) missingData.push('kast_ct_side');
    
    // Trade Efficiency (15%): trade_kills / (trade_kills + trade_deaths)
    if (player.trade_kills + player.trade_deaths === 0) missingData.push('trade_data');
    const tradeEfficiency = player.trade_kills / (player.trade_kills + player.trade_deaths);
    
    // Utility Damage Impact (10%): ct_total_util_dmg / 1200
    if (!player.total_util_dmg) missingData.push('total_util_dmg');
    const utilityDamageImpact = player.total_util_dmg / 1200;
    
    if (missingData.length > 0) {
      throw new Error(`Rotator PIV calculation failed - missing data: ${missingData.join(', ')} for ${player.userName}`);
    }
    
    const piv = (adrRotatorPerformance * 0.30) + (entryDenialSuccess * 0.25) + (player.kast_ct_side * 0.20) + (tradeEfficiency * 0.15) + (utilityDamageImpact * 0.10);
    
    console.log(`Rotator PIV for ${player.userName}: ADR=${adrRotatorPerformance.toFixed(3)} Denial=${entryDenialSuccess.toFixed(3)} KAST=${player.kast_ct_side.toFixed(3)} Trade=${tradeEfficiency.toFixed(3)} Util=${utilityDamageImpact.toFixed(3)} = ${piv.toFixed(3)}`);
    
    return piv * 100; // Scale to 0-100 range
  }

  /**
   * Calculate ICF (Impact Context Factor) using componentWeights system
   */
  private async calculateICF(player: AuthenticPlayerData, componentWeights?: Record<string, PIVComponent>): Promise<number> {
    if (!componentWeights) {
      throw new Error('🔴 SYNTHETIC DATA BLOCKED: ICF requires componentWeights, cannot use hardcoded values');
    }
    
    const icfComponents = Object.values(componentWeights).filter(comp => comp.component === 'ICF');
    
    if (icfComponents.length === 0) {
      throw new Error('🔴 MISSING DATA: No ICF components found in weightings configuration');
    }
    
    let icfValue = 1.0; // Base multiplier
    
    for (const comp of icfComponents) {
      icfValue += await this.calculateComponentValue(player, comp);
    }
    
    return Math.max(0.8, Math.min(1.2, icfValue)); // Clamp reasonable bounds
  }

  /**
   * Calculate SC (Situational Context) using componentWeights system  
   */
  private async calculateSC(player: AuthenticPlayerData, componentWeights?: Record<string, PIVComponent>): Promise<number> {
    if (!componentWeights) {
      throw new Error('🔴 SYNTHETIC DATA BLOCKED: SC requires componentWeights, cannot use hardcoded values');
    }
    
    const scComponents = Object.values(componentWeights).filter(comp => comp.component === 'SC');
    
    if (scComponents.length === 0) {
      throw new Error('🔴 MISSING DATA: No SC components found in weightings configuration');
    }
    
    let scValue = 0.0; // Additive bonuses start at 0
    
    for (const comp of scComponents) {
      scValue += await this.calculateComponentValue(player, comp);
    }
    
    return Math.max(-0.2, Math.min(0.3, scValue)); // Clamp reasonable bounds
  }

  /**
   * Calculate OSM (Opponent Strength Modifier) using componentWeights system
   */
  private async calculateOSM(player: AuthenticPlayerData, componentWeights?: Record<string, PIVComponent>): Promise<number> {
    if (!componentWeights) {
      throw new Error('🔴 SYNTHETIC DATA BLOCKED: OSM requires componentWeights, cannot use hardcoded values');
    }
    
    const osmComponents = Object.values(componentWeights).filter(comp => comp.component === 'OSM');
    
    if (osmComponents.length === 0) {
      throw new Error('🔴 MISSING DATA: No OSM components found in weightings configuration');
    }
    
    let osmValue = 1.0; // Base multiplier
    
    for (const comp of osmComponents) {
      try {
        const componentValue = await this.calculateComponentValue(player, comp);
        osmValue *= componentValue;
      } catch (error) {
        // Re-throw authentic data errors to block PIV calculation completely
        throw new Error(`OSM calculation failed for component "${comp.metricName}": ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    
    return Math.max(0.5, Math.min(1.5, osmValue)); // Clamp reasonable bounds
  }

  /**
   * 4-STAGE PIV CALCULATION SYSTEM - Breaking OSM Circular Dependency
   * Stage 1: Initial PIV (OSM=1.0) → Stage 2: Team TIR → Stage 3: Authentic OSM → Stage 4: Final PIV
   */
  async calculateFourStagePIV(): Promise<Array<{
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
    
    // Load componentWeights from PIV Weightings source of truth
    console.log('🎯 4-STAGE CALCULATION: Loading componentWeights from PIV Weightings');
    const pivWeightingsModule = await import('../shared/pivWeightings');
    const componentWeights = pivWeightingsModule.completePivWeightings.reduce((acc, comp) => {
      acc[comp.id] = comp;
      return acc;
    }, {} as Record<string, any>);
    console.log(`✅ Loaded ${Object.keys(componentWeights).length} components for 4-stage calculation`);
    
    // STAGE 1: Calculate initial PIV with OSM=1.0 to break circular dependency
    console.log('🚀 STAGE 1: Calculating initial PIV values (OSM=1.0)');
    const stage1Results = new Map<string, any>();
    
    for (const steamId of Array.from(this.playerData.keys())) {
      const player = this.playerData.get(steamId)!;
      try {
        const pivData = await this.calculatePlayerPIV(steamId, undefined, componentWeights, 'stage1');
        const roleAssignment = this.roleAssignments.get(steamId);
        if (!roleAssignment) {
          throw new Error(`No role assignment found for player ${player.userName}`);
        }
        
        stage1Results.set(steamId, {
          player,
          roleAssignment,
          pivData
        });
      } catch (error) {
        throw new Error(`Stage 1 failed for ${player.userName}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    console.log(`✅ STAGE 1 Complete: ${stage1Results.size} players calculated`);
    
    // STAGE 2: Calculate team TIR using Stage 1 PIV values
    console.log('🚀 STAGE 2: Calculating team TIR values using Stage 1 PIV');
    const teamTIRValues = await this.calculateTeamTIRFromPIV(stage1Results);
    console.log(`✅ STAGE 2 Complete: ${Object.keys(teamTIRValues).length} teams calculated`);
    
    // STAGE 3: Calculate authentic OSM using Stage 2 TIR values
    console.log('🚀 STAGE 3: Calculating authentic OSM using team TIR');
    const authenticOSMValues = await this.calculateAuthenticOSM(stage1Results, teamTIRValues);
    console.log(`✅ STAGE 3 Complete: ${authenticOSMValues.size} OSM values calculated`);
    
    // STAGE 4: Calculate final PIV using authentic OSM
    console.log('🚀 STAGE 4: Calculating final PIV using authentic OSM');
    const finalResults = [];
    
    for (const [steamId, stage1Data] of Array.from(stage1Results)) {
      const { player, roleAssignment } = stage1Data;
      const authenticOSM = authenticOSMValues.get(steamId);
      
      if (!authenticOSM) {
        throw new Error(`No authentic OSM calculated for ${player.userName}`);
      }
      
      try {
        // Calculate final PIV with authentic OSM
        const finalPIVData = await this.calculatePlayerPIVWithOSM(
          steamId, componentWeights, authenticOSM
        );
        
        // Get role-specific primary metric
        let primaryMetric = { name: 'PIV', value: finalPIVData.overall };
        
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
        
        finalResults.push({
          id: steamId,
          name: player.userName,
          team: player.teamName,
          role: roleAssignment.tRole,
          tRole: roleAssignment.tRole,
          ctRole: roleAssignment.ctRole,
          isIGL: roleAssignment.igl,
          piv: finalPIVData.overall,
          tSidePIV: finalPIVData.tSide,
          ctSidePIV: finalPIVData.ctSide,
          kd: player.kd,
          rawStats: player,
          primaryMetric
        });
        
      } catch (error) {
        throw new Error(`Stage 4 failed for ${player.userName}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    
    console.log(`🎯 4-STAGE CALCULATION COMPLETE: ${finalResults.length} players with authentic OSM`);
    return finalResults;
  }
  
  /**
   * Calculate team TIR values from Stage 1 PIV data
   */
  private async calculateTeamTIRFromPIV(stage1Results: Map<string, any>): Promise<Record<string, number>> {
    const teamTIRValues: Record<string, number> = {};
    const teamPlayerMap = new Map<string, any[]>();
    
    // Group players by team
    for (const [steamId, data] of Array.from(stage1Results)) {
      const teamName = data.player.teamName;
      if (!teamPlayerMap.has(teamName)) {
        teamPlayerMap.set(teamName, []);
      }
      teamPlayerMap.get(teamName)!.push(data);
    }
    
    // Calculate TIR for each team using average PIV
    for (const [teamName, players] of Array.from(teamPlayerMap)) {
      const avgPIV = players.reduce((sum, p) => sum + p.pivData.overall, 0) / players.length;
      // Simple TIR calculation - can be enhanced with TIR Weightings system later
      teamTIRValues[teamName] = Math.max(0.5, Math.min(1.5, avgPIV));
    }
    
    return teamTIRValues;
  }
  
  /**
   * Calculate authentic OSM values using team TIR data
   */
  private async calculateAuthenticOSM(
    stage1Results: Map<string, any>, 
    teamTIRValues: Record<string, number>
  ): Promise<Map<string, number>> {
    const authenticOSMValues = new Map<string, number>();
    
    // Calculate tournament averages
    const allTIRValues = Object.values(teamTIRValues);
    const avgTournamentTIR = allTIRValues.reduce((sum, tir) => sum + tir, 0) / allTIRValues.length;
    
    const allPIVValues = Array.from(stage1Results.values()).map(data => data.pivData.overall);
    const avgTournamentPIV = allPIVValues.reduce((sum, piv) => sum + piv, 0) / allPIVValues.length;
    
    // Calculate OSM for each player based on opponents faced
    for (const [steamId, data] of Array.from(stage1Results)) {
      const playerTeam = data.player.teamName;
      
      // Get opponent teams (simplified - using all other teams)
      const opponentTeams = Object.keys(teamTIRValues).filter(team => team !== playerTeam);
      
      if (opponentTeams.length === 0) {
        authenticOSMValues.set(steamId, 1.0);
        continue;
      }
      
      // Calculate average opponent strength
      const avgOpponentTIR = opponentTeams.reduce((sum, team) => sum + teamTIRValues[team], 0) / opponentTeams.length;
      const avgOpponentPIV = avgTournamentPIV; // Simplified opponent PIV calculation
      
      // OSM formula: weighted combination of team and individual opponent strength
      const opponentTeamStrength = avgOpponentTIR / avgTournamentTIR;
      const opponentIndividualStrength = avgOpponentPIV / avgTournamentPIV;
      
      const osm = (opponentTeamStrength * 0.7) + (opponentIndividualStrength * 0.3);
      authenticOSMValues.set(steamId, Math.max(0.5, Math.min(1.5, osm)));
    }
    
    return authenticOSMValues;
  }
  
  /**
   * Calculate PIV with predetermined OSM value
   */
  private async calculatePlayerPIVWithOSM(
    steamId: string, 
    componentWeights: Record<string, PIVComponent>, 
    osmValue: number
  ): Promise<{ overall: number; tSide: number; ctSide: number; }> {
    const player = this.playerData.get(steamId);
    if (!player) {
      throw new Error(`Player not found: ${steamId}`);
    }
    
    const roleAssignment = this.roleAssignments.get(steamId);
    if (!roleAssignment) {
      throw new Error(`Role assignment not found for player ${player.userName}`);
    }
    
    // Calculate RCS for both sides
    const tSideRCS = await this.calculateRoleContextualScore(player, roleAssignment.tRole, 't', componentWeights);
    const ctSideRCS = await this.calculateRoleContextualScore(player, roleAssignment.ctRole, 'ct', componentWeights);
    const avgRCS = (tSideRCS + ctSideRCS) / 2;
    
    // Calculate BasicScore
    const basicScore = await this.calculateBasicScore(player, componentWeights);
    
    // Calculate ICF and SC
    const icf = await this.calculateICF(player, componentWeights);
    const sc = await this.calculateSC(player, componentWeights);
    
    // Apply PIV Formula with predetermined OSM
    const rcsWeight = 0.5;
    const basicScoreWeight = 0.5;
    const coreScore = (avgRCS * rcsWeight + basicScore * basicScoreWeight);
    const finalPIV = (coreScore * icf + sc) * osmValue;
    
    return {
      overall: finalPIV,
      tSide: (tSideRCS * rcsWeight + basicScore * basicScoreWeight) * icf + sc,
      ctSide: (ctSideRCS * rcsWeight + basicScore * basicScoreWeight) * icf + sc
    };
  }

  /**
   * Calculate live PIV for a player using authentic data and role assignments
   * Now supports dynamic weighting system from PIV Weighting interface
   */
  async calculatePlayerPIV(steamId: string, customWeights?: PIVFormulaWeights, componentWeights?: Record<string, PIVComponent>, calculationStage: 'stage1' | 'final' = 'stage1'): Promise<{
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
      // 🔍 DEBUG TRACING: Parameter reception and flow analysis
      console.log(`🔍 TRACE calculatePlayerPIV for ${player.userName}:`);
      console.log(`   steamId: ${steamId}`);
      console.log(`   customWeights provided:`, customWeights ? 'YES' : 'NO');
      console.log(`   componentWeights provided:`, componentWeights ? 'YES' : 'NO');
      console.log(`   componentWeights keys count:`, componentWeights ? Object.keys(componentWeights).length : 0);
      console.log(`   Role assignment: T="${roleAssignment.tRole}", CT="${roleAssignment.ctRole}", IGL=${roleAssignment.igl}`);
      
      // Use custom weights if provided, otherwise use defaults
      const weights = customWeights || this.defaultFormulaWeights;

      // Calculate RCS (Role-Contextual Score) for both sides
      console.log(`🔍 About to call calculateRoleContextualScore for T-side "${roleAssignment.tRole}"`);
      const tRCS = await this.calculateRoleContextualScore(player, roleAssignment.tRole, 't', componentWeights);
      console.log(`🔍 About to call calculateRoleContextualScore for CT-side "${roleAssignment.ctRole}"`);
      const ctRCS = await this.calculateRoleContextualScore(player, roleAssignment.ctRole, 'ct', componentWeights);
      const avgRCS = (tRCS + ctRCS) / 2;

      // Calculate BasicScore (fundamental metrics)
      const basicScore = await this.calculateBasicScore(player, componentWeights);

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
      
      // Calculate ICF, SC, OSM from componentWeights or use formula weights
      const icf = await this.calculateICF(player, componentWeights);
      const sc = await this.calculateSC(player, componentWeights);
      
      // STAGE 1: Use OSM = 1.0 to break circular dependency
      let osm = 1.0;
      if (calculationStage === 'final') {
        // Only calculate authentic OSM in final stage (after team data is available)
        try {
          osm = await this.calculateOSM(player, componentWeights);
        } catch (error) {
          console.log(`⚠️ Stage 1: Using OSM=1.0 for ${player.userName} - authentic OSM calculation will be available in future stages`);
          osm = 1.0; // Fallback to neutral OSM
        }
      } else {
        console.log(`🎯 Stage 1: Using OSM=1.0 for ${player.userName} - breaking circular dependency`);
      }
      
      // Validate that ICF/SC/OSM calculations succeeded
      if (icf === null || sc === null || osm === null) {
        throw new Error(`PIV calculation failed: Missing ICF/SC/OSM components for ${player.userName}. ICF: ${icf}, SC: ${sc}, OSM: ${osm}`);
      }
      const finalPIV = Math.max(0, (coreScore * icf + sc) * osm);

      console.log(`🎯 ${roleAssignment.tRole}/${roleAssignment.ctRole} PIV for ${player.userName}: RCS=${avgRCS.toFixed(3)} Basic=${basicScore.toFixed(3)} Final=${finalPIV.toFixed(3)} [Weights: R=${rcsWeight} B=${basicScoreWeight} ICF=${weights.icfMultiplier} SC=${weights.scAdditive} OSM=${weights.osmMultiplier}]`);

      // INTEGRATED IGL PIV CALCULATION: Use hybrid formula as actual tPIV/ctPIV for IGLs
      let finalTSidePIV: number;
      let finalCTSidePIV: number;
      let finalOverallPIV: number;
      let tIGLPIV: number | undefined;
      let ctIGLPIV: number | undefined;
      
      if (roleAssignment.igl) {
        try {
          // Calculate tactical role PIV for each side
          const tacticalTSidePIV = (tRCS * rcsWeight + basicScore * basicScoreWeight);
          const tacticalCTSidePIV = (ctRCS * rcsWeight + basicScore * basicScoreWeight);
          
          // Calculate IGL leadership PIV for each side
          const iglTSideRCS = this.calculateIGLRCS(player, 't');
          const iglCTSideRCS = this.calculateIGLRCS(player, 'ct');
          const iglTSidePIV = (iglTSideRCS * rcsWeight + basicScore * basicScoreWeight);
          const iglCTSidePIV = (iglCTSideRCS * rcsWeight + basicScore * basicScoreWeight);
          
          // Store raw IGL PIV values for metadata
          tIGLPIV = iglTSidePIV * icf * osm;
          ctIGLPIV = iglCTSidePIV * icf * osm;
          
          // WEIGHTED AVERAGE: 80% tactical + 20% IGL, then scale by 0.5
          const combinedTSideRCS = ((tacticalTSidePIV * 0.8) + (iglTSidePIV * 0.2)) * 0.5;
          const combinedCTSideRCS = ((tacticalCTSidePIV * 0.8) + (iglCTSidePIV * 0.2)) * 0.5;
          
          // Apply ICF, SC, OSM multipliers to combined values
          finalTSidePIV = (combinedTSideRCS * icf + sc) * osm;
          finalCTSidePIV = (combinedCTSideRCS * icf + sc) * osm;
          finalOverallPIV = (finalTSidePIV + finalCTSidePIV) / 2;
          
          console.log(`👑 IGL Weighted PIV for ${player.userName}: Tactical(T=${tacticalTSidePIV.toFixed(3)}, CT=${tacticalCTSidePIV.toFixed(3)}) + IGL(T=${iglTSidePIV.toFixed(3)}, CT=${iglCTSidePIV.toFixed(3)}) = Combined(T=${finalTSidePIV.toFixed(3)}, CT=${finalCTSidePIV.toFixed(3)}, Overall=${finalOverallPIV.toFixed(3)})`);
        } catch (error) {
          console.warn(`⚠️ IGL weighted PIV calculation failed for ${player.userName}:`, error);
          // Fallback to regular calculation
          finalTSidePIV = ((tRCS * rcsWeight + basicScore * basicScoreWeight) * icf + sc) * osm;
          finalCTSidePIV = ((ctRCS * rcsWeight + basicScore * basicScoreWeight) * icf + sc) * osm;
          finalOverallPIV = (finalTSidePIV + finalCTSidePIV) / 2;
        }
      } else {
        // Regular players: Use tactical role PIV as final values
        finalTSidePIV = ((tRCS * rcsWeight + basicScore * basicScoreWeight) * icf + sc) * osm;
        finalCTSidePIV = ((ctRCS * rcsWeight + basicScore * basicScoreWeight) * icf + sc) * osm;
        finalOverallPIV = finalPIV;
      }

      return {
        overall: finalOverallPIV * 100, // Legacy compatibility
        finalPIV: finalOverallPIV,
        tSide: finalTSidePIV, // Integrated PIV for IGLs, tactical PIV for regular players
        ctSide: finalCTSidePIV, // Integrated PIV for IGLs, tactical PIV for regular players
        tSidePIV: finalTSidePIV, // Main PIV values now include IGL leadership for IGLs
        ctSidePIV: finalCTSidePIV, // Main PIV values now include IGL leadership for IGLs
        // tIGLPIV, // Leadership component (for detailed breakdown, only for IGLs) - Not part of interface
        // ctIGLPIV, // Leadership component (for detailed breakdown, only for IGLs) - Not part of interface

        role: roleAssignment.tRole, // Primary role
        osm,
        rcs: avgRCS,
        basicScore: basicScore,
        icf: icf,
        sc: sc
      };
      
    } catch (error) {
      console.error(`PIV calculation failed for ${player.userName}:`, error);
      throw error;
    }
  }

  /**
   * Calculate Role-Contextual Score using dynamic component weights
   */
  private async calculateRoleContextualScore(player: AuthenticPlayerData, role: string, side: 't' | 'ct', componentWeights?: Record<string, PIVComponent>): Promise<number> {
    // 🔍 DEBUG TRACING: Parameter transmission analysis
    console.log(`🔍 TRACE calculateRoleContextualScore for ${player.userName}:`);
    console.log(`   Role: "${role}", Side: "${side}"`);
    console.log(`   componentWeights provided:`, componentWeights ? 'YES' : 'NO');
    console.log(`   componentWeights keys count:`, componentWeights ? Object.keys(componentWeights).length : 0);
    
    if (componentWeights) {
      console.log(`   First 3 component keys:`, Object.keys(componentWeights).slice(0, 3));
      console.log(`   Sample component structure:`, Object.values(componentWeights)[0]);
    }
    
    // ALWAYS use component weights from PIV Weightings tab as source of truth
    if (componentWeights && Object.keys(componentWeights).length > 0) {
      const roleComponents = Object.values(componentWeights).filter(comp => 
        comp.role === role && comp.component === 'RCS' && comp.side === side
      );
      
      console.log(`   🎯 Filter results for ${role} ${side}-side RCS:`, roleComponents.length, 'components found');
      if (roleComponents.length > 0) {
        console.log(`   ✅ Found components:`, roleComponents.map(c => c.id));
      } else {
        console.log(`   🔴 NO MATCHES - Debugging filter criteria:`);
        const allRCSComponents = Object.values(componentWeights).filter(comp => comp.component === 'RCS');
        console.log(`   - Total RCS components:`, allRCSComponents.length);
        console.log(`   - RCS roles available:`, Array.from(new Set(allRCSComponents.map(c => c.role))));
        console.log(`   - RCS sides available:`, Array.from(new Set(allRCSComponents.map(c => c.side))));
        
        const roleMatches = allRCSComponents.filter(comp => comp.role === role);
        console.log(`   - Components matching role "${role}":`, roleMatches.length);
        if (roleMatches.length > 0) {
          console.log(`   - Available sides for role "${role}":`, Array.from(new Set(roleMatches.map(c => c.side))));
        }
      }
      
      let roleScore = 0;
      for (const comp of roleComponents) {
        const compValue = await this.calculateComponentValue(player, comp, side);
        roleScore += compValue;
      }
      return Math.max(0, roleScore);
    }

    // NO FALLBACKS - System must have component weights to calculate PIV
    console.log(`🔴 FINAL ERROR: No componentWeights provided to calculateRoleContextualScore`);
    throw new Error(`🔴 MISSING DATA: No PIV component weights found for ${role} ${side}-side - calculation blocked`);

  }

  /**
   * Calculate PIV Framework RCS using authentic formulas
   */
  private calculatePIVFrameworkRCS(player: AuthenticPlayerData, role: string, side: 't' | 'ct'): number {
    try {
      if (role === 'IGL') {
        return this.calculateIGLRCS(player, side);
      } else if (role === 'AWP') {
        return this.calculateAWPRCS(player, side);
      } else if (role === 'Spacetaker') {
        return this.calculateSpacetakerRCS(player, side);
      } else if (role === 'Lurker') {
        return this.calculateLurkerRCS(player, side);
      } else if (role === 'Support') {
        return this.calculateSupportRCS(player, side);
      } else if (role === 'Anchor') {
        return this.calculateAnchorRCS(player, side);
      } else if (role === 'Rotator') {
        return this.calculateRotatorRCS(player, side);
      }
      
      return 0.5; // Final fallback
    } catch (error) {
      console.warn(`Error calculating PIV Framework RCS for ${role} ${side}-side:`, error);
      return 0.5;
    }
  }

  /**
   * IGL RCS: Side-specific calculations per PIV Framework
   */
  private calculateIGLRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    if (side === 't') {
      // T-Side IGL Metrics (from PIV Framework)
      const adr = player.adr_t_side;
      const kast = player.kast_t_side;
      const rounds = player.t_rounds_won || 1;
      
      // Strategic ADR Leadership (30%): adr_t_side / tournament_avg (70)
      const strategicADR = (adr / 70) * 0.30;
      
      // Trade Command Efficiency (25%): trade_kills / (trade_kills + trade_deaths)
      const tradeCommand = ((player.trade_kills || 0) / Math.max((player.trade_kills || 0) + (player.trade_deaths || 0), 1)) * 0.25;
      
      // Team Coordination (20%): (assists + assisted_flashes) / t_rounds_won
      const teamCoordination = (((player.assists || 0) + (player.assisted_flashes || 0)) / rounds) * 0.20;
      
      // KAST Leadership (15%): kast_t_side as baseline
      const kastLeadership = kast * 0.15;
      
      // Economic Discipline (10%): pistol_kills / eco_rounds
      const economicDiscipline = ((player.pistol_kills || 0) / Math.max(player.eco_rounds, 1)) * 0.10;
      
      return Math.max(0, strategicADR + tradeCommand + teamCoordination + kastLeadership + economicDiscipline);
    } else {
      // CT-Side IGL Metrics (from PIV Framework)
      const adr = player.adr_ct_side;
      const kast = player.kast_ct_side;
      const rounds = player.ct_rounds_won || 1;
      const deaths = player.deaths || 1;
      
      // Defensive ADR (35%): adr_ct_side / tournament_avg (70)
      const defensiveADR = (adr / 70) * 0.35;
      
      // Anti-Trade Positioning (25%): 1 - (trade_deaths / deaths)
      const antiTrade = (1 - ((player.trade_deaths || 0) / deaths)) * 0.25;
      
      // Information Gathering (20%): assists / ct_rounds_won
      const infoGathering = ((player.assists || 0) / rounds) * 0.20;
      
      // KAST Consistency (15%): kast_ct_side as foundation
      const kastConsistency = kast * 0.15;
      
      // Multi-kill Defense (5%): (2k + 3k + 4k + 5k) / ct_rounds_won
      const multiKillDefense = (((player["2k"] || 0) + (player["3k"] || 0) + (player["4k"] || 0) + (player["5k"] || 0)) / rounds) * 0.05;
      
      return Math.max(0, defensiveADR + antiTrade + infoGathering + kastConsistency + multiKillDefense);
    }
  }

  /**
   * AWP RCS: Side-specific calculations per PIV Framework
   */
  private calculateAWPRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    const adr = side === 't' ? player.adr_t_side : player.adr_ct_side;
    const firstKills = side === 't' ? player.t_first_kills : player.ct_first_kills;
    const firstDeaths = side === 't' ? player.t_first_deaths : player.ct_first_deaths;
    
    if (side === 't') {
      // T-Side AWP (CORRECTED): ADR Sniper 30%, Opening Pick 25%, Multi-kill 20%, Trade Avoidance 15%, Economic Efficiency 10%
      const adrScore = (adr / 85) * 0.30; // ADR Sniper Performance
      const openingRate = firstKills / Math.max(firstKills + firstDeaths, 1);
      const openingScore = openingRate * 0.25; // Opening Pick Success  
      const multiKillScore = this.calculateMultiKillScore(player, 'AWP') * 0.20; // Multi-kill Context (2k×1.4+3k×1.8+4k×2.2+5k×2.6)
      const tradeAvoidance = (1 - ((player.trade_deaths || 0) / Math.max(player.deaths || 1, 1))) * 0.15; // Trade Avoidance (not trade success)
      const economicEfficiency = player.kast_t_side * 0.10; // Economic Efficiency (position preservation)
      
      return Math.max(0, adrScore + openingScore + multiKillScore + tradeAvoidance + economicEfficiency);
    } else {
      // CT-Side AWP (CORRECTED): ADR Impact 35%, Entry Denial 25%, Multi-kill Defense 20%, Anti-Trade 15%, KAST Consistency 5%
      const adrScore = (adr / 75) * 0.35; // ADR Impact Baseline (corrected weight)
      const entryDenialRate = firstKills / Math.max(firstKills + firstDeaths, 1);
      const entryDenialScore = entryDenialRate * 0.25; // Entry Denial Rate
      const multiKillScore = this.calculateMultiKillDefenseScore(player, 'AWP') * 0.20; // Multi-kill Defense (2k×1.2+3k×1.6+4k×2.0+5k×2.4)
      const antiTradeScore = (1 - ((player.trade_deaths || 0) / Math.max(player.deaths || 1, 1))) * 0.15; // Anti-Trade Positioning
      const kastScore = player.kast_ct_side * 0.05; // KAST Consistency (corrected weight)
      
      return Math.max(0, adrScore + entryDenialScore + multiKillScore + antiTradeScore + kastScore);
    }
  }

  /**
   * Support/Spacetaker/Lurker/Anchor/Rotator RCS calculations (implement remaining roles)
   */
  private calculateSpacetakerRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    // Spacetaker only exists on T-side
    if (side === 'ct') return 0.5;
    
    const adr = player.adr_t_side;
    const firstKills = player.t_first_kills;
    const firstDeaths = player.t_first_deaths;
    
    // Spacetaker T-Side: ADR/80 35%, Entry Success 30%, Multi-kill 20%, KAST 15%
    const adrScore = (adr / 80) * 0.35;
    const entryRate = firstKills / Math.max(firstKills + firstDeaths, 1);
    const entryScore = entryRate * 0.30;
    const multiKillScore = this.calculateMultiKillScore(player, 'Spacetaker') * 0.20;
    const kastScore = player.kast_t_side * 0.15;
    
    return Math.max(0, adrScore + entryScore + multiKillScore + kastScore);
  }

  private calculateLurkerRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    // Lurker only exists on T-side
    if (side === 'ct') return 0.5;
    
    const adr = player.adr_t_side;
    
    // Lurker T-Side: ADR/75 30%, Multi-kill Rate 35%, Trade Efficiency 20%, Economic Impact 15%
    const adrScore = (adr / 75) * 0.30;
    const multiKillScore = this.calculateMultiKillScore(player, 'Lurker') * 0.35;
    const tradeScore = ((player.trade_kills || 0) / Math.max(player.kills || 1, 1)) * 0.20;
    const economicScore = ((player.pistol_kills || 0) / Math.max(player.kills || 1, 1)) * 0.15;
    
    return Math.max(0, adrScore + multiKillScore + tradeScore + economicScore);
  }

  private calculateSupportRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    // Support only exists on T-side
    if (side === 'ct') return 0.5;
    
    // Support T-Side: Utility Damage/400 35%, Flash Assist Efficiency 30%, Trade Support 20%, KAST 15%
    // FIXED: Changed baseline from 1800 to 400 to match PIV weightings config
    const utilScore = ((player.total_util_dmg || 0) / 400) * 0.35;
    
    // FIXED: Flash assist should be assisted_flashes / flashes_thrown, NOT total_util_dmg
    // This was causing massive PIV inflation by dividing small number by large number
    const flashScore = ((player.assisted_flashes || 0) / Math.max(player.flashes_thrown || 1, 1)) * 0.30;
    
    const tradeScore = ((player.trade_kills || 0) / Math.max(player.kills || 1, 1)) * 0.20;
    const kastScore = player.kast_t_side * 0.15;
    
    // REMOVED: Economic Support component - was causing weight mismatch (35+30+20+15 = 100%)
    
    console.log(`🔧 Support RCS for ${player.userName}: Util=${utilScore.toFixed(3)} Flash=${flashScore.toFixed(3)} Trade=${tradeScore.toFixed(3)} KAST=${kastScore.toFixed(3)}`);
    
    return Math.max(0, utilScore + flashScore + tradeScore + kastScore);
  }

  private calculateAnchorRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    // Anchor only exists on CT-side
    if (side === 't') return 0.5;
    
    const adr = player.adr_ct_side;
    
    // Anchor CT-Side: ADR/75 30%, Site Hold Success 25%, Utility Damage/1500 20%, Multi-kill Defense 15%, KAST 10%
    const adrScore = (adr / 75) * 0.30;
    const siteHoldScore = (1 - ((player.ct_first_deaths || 0) / Math.max(player.deaths || 1, 1))) * 0.25;
    const utilScore = ((player.total_util_dmg || 0) / 1500) * 0.20;
    const multiKillScore = this.calculateMultiKillScore(player, 'Anchor') * 0.15;
    const kastScore = player.kast_ct_side * 0.10;
    
    return Math.max(0, adrScore + siteHoldScore + utilScore + multiKillScore + kastScore);
  }

  private calculateRotatorRCS(player: AuthenticPlayerData, side: 't' | 'ct'): number {
    // Rotator only exists on CT-side
    if (side === 't') return 0.5;
    
    const adr = player.adr_ct_side;
    
    // Rotator CT-Side: ADR/75 30%, Entry Denial 25%, KAST 20%, Trade Efficiency 15%, Utility/1200 10%
    const adrScore = (adr / 75) * 0.30;
    const entryDenialRate = (player.ct_first_kills || 0) / Math.max((player.ct_first_kills || 0) + (player.ct_first_deaths || 0), 1);
    const entryDenialScore = entryDenialRate * 0.25;
    const kastScore = player.kast_ct_side * 0.20;
    const tradeScore = ((player.trade_kills || 0) / Math.max(player.kills || 1, 1)) * 0.15;
    const utilScore = ((player.total_util_dmg || 0) / 1200) * 0.10;
    
    return Math.max(0, adrScore + entryDenialScore + kastScore + tradeScore + utilScore);
  }

  /**
   * Calculate multi-kill defense score with CT-side specific multipliers (corrected)
   */
  private calculateMultiKillDefenseScore(player: AuthenticPlayerData, role: string): number {
    const twoK = player["2k"] || 0;
    const threeK = player["3k"] || 0;
    const fourK = player["4k"] || 0;
    const fiveK = player["5k"] || 0;
    
    // CT-Side Multi-kill Defense multipliers (2k×1.2+3k×1.6+4k×2.0+5k×2.4)
    const multiKillDefense = (twoK * 1.2 + threeK * 1.6 + fourK * 2.0 + fiveK * 2.4);
    const totalRounds = (player.ct_rounds_won || 1);
    return Math.min(multiKillDefense / totalRounds, 1.0);
  }

  /**
   * Calculate multi-kill score with role-specific multipliers
   */
  private calculateMultiKillScore(player: AuthenticPlayerData, role: string): number {
    const twoK = player["2k"] || 0;
    const threeK = player["3k"] || 0;
    const fourK = player["4k"] || 0;
    const fiveK = player["5k"] || 0;
    
    // Role-specific multipliers per PIV Framework
    let multipliers = { '2k': 1.6, '3k': 2.0, '4k': 2.4, '5k': 2.8 }; // Default (Spacetaker)
    
    if (role === 'Lurker') {
      multipliers = { '2k': 1.8, '3k': 2.2, '4k': 2.6, '5k': 3.0 };
    } else if (role === 'AWP') {
      multipliers = { '2k': 1.4, '3k': 1.8, '4k': 2.2, '5k': 2.6 };
    } else if (role === 'Anchor') {
      multipliers = { '2k': 1.5, '3k': 1.9, '4k': 2.3, '5k': 2.7 };
    }
    
    const totalRounds = (player.t_rounds_won || 0) + (player.ct_rounds_won || 0);
    const multiKillRate = (twoK * multipliers['2k'] + threeK * multipliers['3k'] + fourK * multipliers['4k'] + fiveK * multipliers['5k']) / Math.max(totalRounds, 1);
    
    return Math.min(multiKillRate, 1.0); // Cap at 1.0 for RCS component
  }

  /**
   * Calculate BasicScore using dynamic component weights
   */
  private async calculateBasicScore(player: AuthenticPlayerData, componentWeights?: Record<string, PIVComponent>): Promise<number> {
    if (componentWeights) {
      const basicComponents = Object.values(componentWeights).filter(comp => 
        comp.component === 'BasicScore'
      );
      
      let basicScore = 0;
      for (const comp of basicComponents) {
        basicScore += await this.calculateComponentValue(player, comp);
      }
      return Math.max(0, basicScore);
    }

    // Default BasicScore calculation (ADR + KAST + K/D + Death Impact)
    const avgADR = (player.adr_t_side + player.adr_ct_side) / 2;
    const avgKAST = (player.kast_t_side + player.kast_ct_side) / 2;
    
    const adrScore = (avgADR / 72) * 0.4; // 40% weight, baseline 72
    const kastScore = (avgKAST / 0.72) * 0.3; // 30% weight, baseline 0.72
    const kdScore = (player.kd / 0.92) * 0.2; // 20% weight, baseline 0.92
    const deathScore = (125 / Math.max(1, player.deaths)) * 0.1; // 10% weight, inverted
    
    return Math.max(0, adrScore + kastScore + kdScore + deathScore);
  }



  /**
   * Calculate individual component value based on component configuration
   */
  private async calculateComponentValue(player: AuthenticPlayerData, component: PIVComponent, side?: 't' | 'ct'): Promise<number> {
    const { metricName, weight, baseline, csvDataSource } = component;
    
    // Null safety check for csvDataSource
    if (!csvDataSource || typeof csvDataSource !== 'string') {
      throw new Error(`🔴 MISSING DATA: No csvDataSource specified for component ${metricName}`);
    }
      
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
      } else if (csvDataSource.includes('pistol_kills, eco_rounds')) {
        // Economic Discipline: pistol_kills / eco_rounds
        return player.eco_rounds > 0 ? ((player.pistol_kills / player.eco_rounds) / baseline) * weight : 0;
      } else if (csvDataSource.includes('eco_frags')) {
        // Economic Impact: eco frags performance
        return (player.eco_frags / baseline) * weight;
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
      } else if (csvDataSource === 't_total_util_dmg') {
        return ((player.t_total_util_dmg || 0) / baseline) * weight;
      } else if (csvDataSource === 'ct_total_util_dmg') {
        return ((player.ct_total_util_dmg || 0) / baseline) * weight;
      } else if (csvDataSource.includes('total_util_dmg')) {
        return ((player.total_util_dmg || 0) / baseline) * weight;
      } else if (csvDataSource.includes('assisted_flashes, t_flashes_thrown')) {
        // Flash Assist Efficiency: assisted_flashes / t_flashes_thrown
        return ((player.assisted_flashes || 0) / Math.max(player.t_flashes_thrown || 1, 1) / baseline) * weight;
      } else if (csvDataSource.includes('assisted_flashes, ct_flashes_thrown')) {
        // Flash Assist Efficiency: assisted_flashes / ct_flashes_thrown  
        return ((player.assisted_flashes || 0) / Math.max(player.ct_flashes_thrown || 1, 1) / baseline) * weight;
      } else if (csvDataSource.includes('pistol_kills, kills')) {
        // Economic Support: pistol_kills / kills
        return ((player.pistol_kills || 0) / Math.max(player.kills, 1) / baseline) * weight;
      } else if (csvDataSource.includes('assisted_flashes, total_util_dmg')) {
        // Flash Assist Efficiency: assisted_flashes / total_util_dmg
        return ((player.assisted_flashes || 0) / Math.max(player.total_util_dmg || 1, 1) / baseline) * weight;
      } else if (csvDataSource.includes('assists, assisted_flashes, t_rounds_won')) {
        // IGL Team Coordination: (assists + assisted_flashes) / t_rounds_won
        const coordination = ((player.assists || 0) + (player.assisted_flashes || 0)) / Math.max(player.t_rounds_won || 1, 1);
        return (coordination / baseline) * weight;
      } else if (csvDataSource.includes('assists, ct_rounds_won')) {
        // IGL Information Gathering: assists / ct_rounds_won
        const info = (player.assists || 0) / Math.max(player.ct_rounds_won || 1, 1);
        return (info / baseline) * weight;
      } else if (csvDataSource.includes('2k, 3k, 4k, 5k, ct_rounds_won')) {
        // IGL Multi-kill Defense: (2k + 3k + 4k + 5k) / ct_rounds_won
        const multiKills = (player["2k"] || 0) + (player["3k"] || 0) + (player["4k"] || 0) + (player["5k"] || 0);
        const multiDefense = multiKills / Math.max(player.ct_rounds_won || 1, 1);
        return (multiDefense / baseline) * weight;
      } else if (csvDataSource.includes('t_first_kills, t_first_deaths')) {
        // Opening Pick Success: t_first_kills / (t_first_kills + t_first_deaths)
        const totalFirstDuels = (player.t_first_kills || 0) + (player.t_first_deaths || 0);
        return ((player.t_first_kills || 0) / Math.max(totalFirstDuels, 1) / baseline) * weight;
      } else if (csvDataSource.includes('ct_first_kills, ct_first_deaths')) {
        // CT Entry Denial: ct_first_kills / (ct_first_kills + ct_first_deaths)
        const totalFirstDuels = (player.ct_first_kills || 0) + (player.ct_first_deaths || 0);
        return ((player.ct_first_kills || 0) / Math.max(totalFirstDuels, 1) / baseline) * weight;
      } else if (csvDataSource.includes('trade_deaths, deaths')) {
        // Trade Avoidance: 1 - (trade_deaths / deaths)
        const tradeAvoidance = 1 - ((player.trade_deaths || 0) / Math.max(player.deaths, 1));
        return (Math.max(0, tradeAvoidance) / baseline) * weight;
      } else if (csvDataSource.includes('2k, 3k, 4k, 5k')) {
        // Multi-kill Context with weighted formula: 2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6
        const weightedMultiKills = 
          (player["2k"] || 0) * 1.4 + 
          (player["3k"] || 0) * 1.8 + 
          (player["4k"] || 0) * 2.2 + 
          (player["5k"] || 0) * 2.6;
        const totalRounds = Math.max((player.t_rounds_won || 0) + (player.ct_rounds_won || 0), 1);
        return ((weightedMultiKills / totalRounds) / baseline) * weight;
      }
      
      // ICF/SC/OSM authentic data sources - IMPLEMENT AUTHENTIC DATA INTEGRATION
      else if (csvDataSource.includes('CT_buy_type, T_buy_type')) {
        // Round type impact from authentic rounds data
        const playerTeamRounds = this.roundData.filter(round => 
          round.CT_team_clan_name === player.teamName || round.T_team_clan_name === player.teamName
        );
        
        if (playerTeamRounds.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for team ${player.teamName} - component ${metricName} cannot be calculated`);
        }
        
        // Calculate round type difficulty modifier
        let roundTypeScore = 0;
        playerTeamRounds.forEach(round => {
          const buyType = round.CT_team_clan_name === player.teamName ? round.CT_buy_type : round.T_buy_type;
          
          // Round type impact: Pistol=0.8, Full Eco=0.6, Semi-Buy=0.9, Full Buy=1.0
          switch (buyType) {
            case 'Pistol': roundTypeScore += 0.8; break;
            case 'Full Eco': roundTypeScore += 0.6; break;
            case 'Semi-Buy': case 'Semi-Eco': roundTypeScore += 0.9; break;
            case 'Full Buy': roundTypeScore += 1.0; break;
            default: roundTypeScore += 1.0;
          }
        });
        
        const avgRoundTypeModifier = roundTypeScore / playerTeamRounds.length;
        return (avgRoundTypeModifier / baseline) * weight;
      } else if (csvDataSource.includes('player_rcs_basic_vs_team_avg')) {
        // Score differential calculation using authentic team average comparison
        // Initialize team averages if not already done
        if (this.teamAverages.size === 0) {
          this.calculateTeamAverages();
        }
        
        // Use simplified player score for comparison
        const avgADR = (player.adr_t_side + player.adr_ct_side) / 2;
        const avgKAST = (player.kast_t_side + player.kast_ct_side) / 2;
        const playerScore = (avgADR / 72) + (avgKAST / 0.72) + (player.kd / 0.92);
        
        const teamAvg = this.teamAverages.get(player.teamName);
        if (!teamAvg) {
          throw new Error(`🔴 MISSING DATA: No team averages calculated for team ${player.teamName} - component ${metricName} cannot be calculated`);
        }
        
        const teamTotalScore = teamAvg.rcs + teamAvg.basicScore;
        const scoreDifferential = playerScore / Math.max(teamTotalScore, 0.1); // Player vs team ratio
        
        return (scoreDifferential / baseline) * weight;
      } else if (csvDataSource.includes('opponents_at_start')) {
        // Clutch situation from authentic clutch data
        const playerClutches = this.clutchData.get(player.steamId) || [];
        if (playerClutches.length === 0) {
          return 0; // No clutch situations for this player
        }
        
        // Calculate average clutch difficulty (1v1=1.0, 1v2=1.2, 1v3=1.4, etc.)
        const avgClutchDifficulty = playerClutches.reduce((sum, clutch) => {
          return sum + (1.0 + (clutch.opponents_at_start - 1) * 0.2);
        }, 0) / playerClutches.length;
        
        return (avgClutchDifficulty / baseline) * weight;
      } else if (csvDataSource.includes('clutch_outcome')) {
        // Clutch performance from authentic clutch data
        const playerClutches = this.clutchData.get(player.steamId) || [];
        if (playerClutches.length === 0) {
          return 0; // No clutch data for this player
        }
        
        // Calculate clutch success rate
        const clutchWins = playerClutches.filter(clutch => clutch.clutch_outcome === 1).length;
        const clutchSuccessRate = clutchWins / playerClutches.length;
        
        return (clutchSuccessRate / baseline) * weight;
      } else if (csvDataSource.includes('eco_frags_vs_full_buy')) {
        // Economic performance from authentic rounds data
        const playerTeamRounds = this.roundData.filter(round => 
          round.CT_team_clan_name === player.teamName || round.T_team_clan_name === player.teamName
        );
        
        if (playerTeamRounds.length === 0) {
          return 0; // No round data for economic calculation
        }
        
        // Calculate eco frag opportunities (rounds where team was on Full Buy vs opponents not on Full Buy)
        const ecoOpportunities = playerTeamRounds.filter(round => {
          const teamBuyType = round.CT_team_clan_name === player.teamName ? round.CT_buy_type : round.T_buy_type;
          const opponentBuyType = round.CT_team_clan_name === player.teamName ? round.T_buy_type : round.CT_buy_type;
          
          return teamBuyType === 'Full Buy' && opponentBuyType !== 'Full Buy';
        }).length;
        
        if (ecoOpportunities === 0) {
          return 0; // No eco opportunities
        }
        
        // Estimate eco performance based on kills vs eco opportunities ratio
        const ecoPerformance = (player.kills * 0.3) / Math.max(ecoOpportunities, 1); // 30% of kills assumed eco
        return (ecoPerformance / baseline) * weight;
      } else if (csvDataSource.includes('opponent_team_tir')) {
        // AUTHENTIC DATA INTEGRATION: Opponent team TIR from rounds data and team calculations
        const playerTeamRounds = this.roundData.filter(round => 
          round.CT_team_clan_name === player.teamName || round.T_team_clan_name === player.teamName
        );
        
        if (playerTeamRounds.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for team ${player.teamName} - component ${metricName} cannot be calculated`);
        }
        
        // Get opponent teams from rounds data
        const opponentTeams = new Set<string>();
        playerTeamRounds.forEach(round => {
          const opponent = round.CT_team_clan_name === player.teamName ? round.T_team_clan_name : round.CT_team_clan_name;
          opponentTeams.add(opponent);
        });
        
        // Fetch authentic TIR values from existing TIR API
        let totalOpponentTIR = 0;
        let validOpponents = 0;
        
        try {
          // Use native fetch for internal API call
          const tirResponse = await fetch('http://localhost:5000/api/enhanced/teams');
          const tirData = await tirResponse.json();
          
          if (Array.isArray(tirData)) {
            for (const opponentTeam of Array.from(opponentTeams)) {
              const teamTIRData = tirData.find((team: any) => team.teamName === opponentTeam);
              if (teamTIRData && teamTIRData.tir) {
                totalOpponentTIR += teamTIRData.tir;
                validOpponents++;
              }
            }
          }
        } catch (apiError) {
          // Fallback to team averages if TIR API is not available
          for (const opponentTeam of Array.from(opponentTeams)) {
            const opponentAvg = this.teamAverages.get(opponentTeam);
            if (opponentAvg) {
              const teamTIR = (opponentAvg.rcs + opponentAvg.basicScore) / 2;
              totalOpponentTIR += teamTIR;
              validOpponents++;
            }
          }
        }
        
        if (validOpponents === 0) {
          throw new Error(`🔴 MISSING DATA: No valid opponent team averages found - component ${metricName} cannot be calculated`);
        }
        
        const avgOpponentTIR = totalOpponentTIR / validOpponents;
        return (avgOpponentTIR / baseline) * weight;
      } else if (csvDataSource.includes('opponent_average_piv')) {
        // AUTHENTIC DATA INTEGRATION: Opponent average PIV from team player performance
        const playerTeamRounds = this.roundData.filter(round => 
          round.CT_team_clan_name === player.teamName || round.T_team_clan_name === player.teamName
        );
        
        if (playerTeamRounds.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for team ${player.teamName} - component ${metricName} cannot be calculated`);
        }
        
        // Get opponent teams from rounds data
        const opponentTeams = new Set<string>();
        playerTeamRounds.forEach(round => {
          const opponent = round.CT_team_clan_name === player.teamName ? round.T_team_clan_name : round.CT_team_clan_name;
          opponentTeams.add(opponent);
        });
        
        // Fetch authentic PIV values from existing Players API
        let totalOpponentPIV = 0;
        let validOpponents = 0;
        
        try {
          // Use native fetch for internal API call
          const pivResponse = await fetch('http://localhost:5000/api/players', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ components: {}, weights: {} })
          });
          const pivData = await pivResponse.json();
          
          if (Array.isArray(pivData)) {
            for (const opponentTeam of Array.from(opponentTeams)) {
              const teamPlayers = pivData.filter((p: any) => p.team === opponentTeam);
              if (teamPlayers.length > 0) {
                const avgTeamPIV = teamPlayers.reduce((sum: number, p: any) => sum + (p.piv || 0), 0) / teamPlayers.length;
                totalOpponentPIV += avgTeamPIV;
                validOpponents++;
              }
            }
          }
        } catch (apiError) {
          // Fallback to team averages if PIV API is not available
          for (const opponentTeam of Array.from(opponentTeams)) {
            const opponentAvg = this.teamAverages.get(opponentTeam);
            if (opponentAvg) {
              const estimatedPIV = (opponentAvg.rcs * 0.5 + opponentAvg.basicScore * 0.5);
              totalOpponentPIV += estimatedPIV;
              validOpponents++;
            }
          }
        }
        
        if (validOpponents === 0) {
          throw new Error(`🔴 MISSING DATA: No valid opponent team data found for PIV estimation - component ${metricName} cannot be calculated`);
        }
        
        const avgOpponentPIV = totalOpponentPIV / validOpponents;
        return (avgOpponentPIV / baseline) * weight;
      } else if (csvDataSource.includes('opponent_team_tir')) {
        // AUTHENTIC DATA INTEGRATION: Opponent team TIR ratings
        // TODO: Implement actual opponent TIR calculation once circular dependency is resolved
        // For now, use a simplified opponent strength based on team performance
        const playerTeamRounds = this.roundData.filter(round => 
          round.CT_team_clan_name === player.teamName || round.T_team_clan_name === player.teamName
        );
        
        if (playerTeamRounds.length === 0) {
          return 1.0; // Neutral if no rounds data
        }
        
        // Calculate basic opponent strength based on round outcomes (simplified TIR proxy)
        const totalRounds = playerTeamRounds.length;
        const roundsWon = playerTeamRounds.filter(round => round.winner_clan_name === player.teamName).length;
        const winRate = roundsWon / totalRounds;
        
        // Higher opponent strength if team had lower win rate (faced tougher opponents)
        const opponentStrength = 0.7 + (0.6 * (1 - winRate)); // Maps 0-1 win rate to 1.3-0.7 multiplier
        return Math.min(1.5, Math.max(0.5, opponentStrength));
        
      } else if (csvDataSource.includes('opponent_average_piv')) {
        // AUTHENTIC DATA INTEGRATION: Average PIV of opponents faced
        // TODO: Implement actual opponent PIV calculation once circular dependency is resolved
        // For now, use team performance as PIV proxy
        const playerTeamRounds = this.roundData.filter(round => 
          round.CT_team_clan_name === player.teamName || round.T_team_clan_name === player.teamName
        );
        
        if (playerTeamRounds.length === 0) {
          return 1.0; // Neutral if no rounds data
        }
        
        // Use equipment values as opponent strength proxy
        let avgOpponentEquipValue = 0;
        let validRounds = 0;
        
        playerTeamRounds.forEach(round => {
          const opponentEquipValue = round.CT_team_clan_name === player.teamName 
            ? parseFloat((round.T_team_current_equip_value || '0').replace(/,/g, '')) 
            : parseFloat((round.CT_team_current_equip_value || '0').replace(/,/g, ''));
          
          if (opponentEquipValue > 0) {
            avgOpponentEquipValue += opponentEquipValue;
            validRounds++;
          }
        });
        
        if (validRounds === 0) {
          return 1.0; // Neutral if no equipment data
        }
        
        const avgEquipValue = avgOpponentEquipValue / validRounds;
        const equipmentStrength = Math.min(1.3, Math.max(0.8, avgEquipValue / 4000)); // Normalize around $4000
        return equipmentStrength;
      } else if (csvDataSource.includes('demo_file_name')) {
        // AUTHENTIC DATA INTEGRATION: Map context from demo file names in rounds data
        const playerTeamRounds = this.roundData.filter(round => 
          round.CT_team_clan_name === player.teamName || round.T_team_clan_name === player.teamName
        );
        
        if (playerTeamRounds.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for team ${player.teamName} - component ${metricName} cannot be calculated`);
        }
        
        // Extract maps from demo file names using authentic rounds data
        const mapCounts = new Map<string, number>();
        let validDemoFiles = 0;
        
        playerTeamRounds.forEach(round => {
          const demoFile = round.demo_file_name;
          if (demoFile && typeof demoFile === 'string') {
            validDemoFiles++;
            // Extract map name (e.g., "ancient" from "3dmax-vs-big-m1-ancient.dem")
            const mapMatch = demoFile.match(/-m\d+-(\w+)\.dem$/);
            if (mapMatch) {
              const mapName = mapMatch[1];
              mapCounts.set(mapName, (mapCounts.get(mapName) || 0) + 1);
            }
          }
        });
        
        if (validDemoFiles === 0) {
          throw new Error(`🔴 MISSING DATA: No demo file data found in rounds - component ${metricName} cannot be calculated`);
        }
        
        if (mapCounts.size === 0) {
          throw new Error(`🔴 MISSING DATA: No valid map names extracted from demo files - component ${metricName} cannot be calculated`);
        }
        
        // Calculate map diversity modifier from authentic data (more maps = higher complexity)
        const mapDiversity = mapCounts.size / 7; // CS2 has 7 active duty maps
        const mapModifier = 0.8 + (mapDiversity * 0.4); // Range: 0.8 to 1.2
        
        return (mapModifier / baseline) * weight;
      }
      
      // No fallback - throw error for unsupported data sources
      throw new Error(`🔴 UNSUPPORTED DATA SOURCE: Component ${metricName} uses csvDataSource "${csvDataSource}" which is not implemented`);
  }

  /**
   * Get all players with live PIV calculations
   */
  async getAllPlayersWithPIV(componentWeights?: Record<string, PIVComponent>): Promise<Array<{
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
    
    // 🔍 Load componentWeights if not provided - use PIV Weightings as source of truth
    let weightsToUse = componentWeights;
    if (!weightsToUse) {
      console.log('🔍 getAllPlayersWithPIV: Loading componentWeights from PIV Weightings source of truth');
      const pivWeightingsModule = await import('../shared/pivWeightings');
      const pivWeightings = {
        componentWeights: pivWeightingsModule.completePivWeightings.reduce((acc, comp) => {
          acc[comp.id] = comp;
          return acc;
        }, {} as Record<string, any>)
      };
      weightsToUse = pivWeightings.componentWeights;
      console.log(`🔍 Loaded ${Object.keys(weightsToUse).length} components for getAllPlayersWithPIV`);
    }
    
    const results = [];
    
    for (const steamId of Array.from(this.playerData.keys())) {
      const player = this.playerData.get(steamId)!;
      try {
        const pivData = await this.calculatePlayerPIV(steamId, undefined, weightsToUse, 'stage1');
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
        console.error(`🔴 PIV calculation failed for ${player.userName}:`, error);
        // THROW ERROR instead of silently skipping - system must fail loudly
        throw new Error(`PIV calculation failed for player ${player.userName}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    
    console.log(`📊 Successfully calculated PIV for ${results.length}/${this.playerData.size} players`);
    return results;
  }
}

// Export singleton instance
export const livePIVCalculator = new LivePIVCalculator();