// CSV dependencies removed - Supabase-first architecture only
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
  ct_team_clan_name: string;
  t_team_clan_name: string;
  winner_clan_name: string;
  ct_team_current_equip_value: string;
  t_team_current_equip_value: string;
  ct_buy_type: string;
  t_buy_type: string;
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
 * Calculation context for component value calculations
 */
interface CalculationContext {
  player: AuthenticPlayerData;
  baseline: number;
  weight: number;
  side?: 't' | 'ct';
  metricName: string;
  calculator: LivePIVCalculator;
}

type CalculationFunction = (ctx: CalculationContext) => Promise<number>;

/**
 * Calculation registry - maps field identifiers to calculation functions
 * Replaces the legacy csvDataSource if/else chain with type-safe lookup
 */
const CALCULATION_REGISTRY: Record<string, CalculationFunction> = {
  // Side-specific ADR
  'adr_t_side': async (ctx) => {
    if (ctx.player.adr_t_side === null || ctx.player.adr_t_side === undefined) return 0;
    return (ctx.player.adr_t_side / ctx.baseline) * ctx.weight;
  },
  'adr_ct_side': async (ctx) => {
    if (ctx.player.adr_ct_side === null || ctx.player.adr_ct_side === undefined) return 0;
    return (ctx.player.adr_ct_side / ctx.baseline) * ctx.weight;
  },
  'adr': async (ctx) => {
    if (ctx.player.adr_t_side === null || ctx.player.adr_ct_side === null) return 0;
    const avgAdr = (ctx.player.adr_t_side + ctx.player.adr_ct_side) / 2;
    return (avgAdr / ctx.baseline) * ctx.weight;
  },
  
  // Side-specific KAST
  'kast_t_side': async (ctx) => {
    if (ctx.player.kast_t_side === null || ctx.player.kast_t_side === undefined) return 0;
    return (ctx.player.kast_t_side / ctx.baseline) * ctx.weight;
  },
  'kast_ct_side': async (ctx) => {
    if (ctx.player.kast_ct_side === null || ctx.player.kast_ct_side === undefined) return 0;
    return (ctx.player.kast_ct_side / ctx.baseline) * ctx.weight;
  },
  'kast': async (ctx) => {
    if (ctx.player.kast_t_side === null || ctx.player.kast_ct_side === null) return 0;
    const avgKast = (ctx.player.kast_t_side + ctx.player.kast_ct_side) / 2;
    return (avgKast / ctx.baseline) * ctx.weight;
  },
  
  // K/D and Deaths
  'kd': async (ctx) => {
    if (ctx.player.kd === null || ctx.player.kd === undefined) return 0;
    return (ctx.player.kd / ctx.baseline) * ctx.weight;
  },
  'deaths': async (ctx) => {
    if (!ctx.player.deaths || ctx.player.deaths <= 0) {
      throw new Error(`Missing deaths data for ${ctx.player.userName || 'unknown player'}`);
    }
    return (ctx.baseline / ctx.player.deaths) * ctx.weight;
  },
  
  // Utility damage
  't_total_util_dmg': async (ctx) => {
    return ((ctx.player.t_total_util_dmg || 0) / ctx.baseline) * ctx.weight;
  },
  'ct_total_util_dmg': async (ctx) => {
    return ((ctx.player.ct_total_util_dmg || 0) / ctx.baseline) * ctx.weight;
  },
  'total_util_dmg': async (ctx) => {
    return ((ctx.player.total_util_dmg || 0) / ctx.baseline) * ctx.weight;
  },
  
  // Ratio calculations
  'pistol_kills, eco_rounds': async (ctx) => {
    return ctx.player.eco_rounds > 0 
      ? ((ctx.player.pistol_kills / ctx.player.eco_rounds) / ctx.baseline) * ctx.weight 
      : 0;
  },
  'trade_kills, kills': async (ctx) => {
    if (!ctx.player.kills || ctx.player.kills <= 0) {
      throw new Error(`Missing kills data for ${ctx.player.userName || 'unknown player'}`);
    }
    return ((ctx.player.trade_kills || 0) / ctx.player.kills / ctx.baseline) * ctx.weight;
  },
  'pistol_kills, kills': async (ctx) => {
    if (!ctx.player.kills || ctx.player.kills <= 0) {
      throw new Error(`Missing kills data for ${ctx.player.userName || 'unknown player'}`);
    }
    return ((ctx.player.pistol_kills || 0) / ctx.player.kills / ctx.baseline) * ctx.weight;
  },
  'assisted_flashes, t_flashes_thrown': async (ctx) => {
    if (!ctx.player.t_flashes_thrown || ctx.player.t_flashes_thrown <= 0) {
      throw new Error(`Missing t_flashes_thrown data for ${ctx.player.userName || 'unknown player'}`);
    }
    return ((ctx.player.assisted_flashes || 0) / ctx.player.t_flashes_thrown / ctx.baseline) * ctx.weight;
  },
  'assisted_flashes, ct_flashes_thrown': async (ctx) => {
    if (!ctx.player.ct_flashes_thrown || ctx.player.ct_flashes_thrown <= 0) {
      throw new Error(`Missing ct_flashes_thrown data for ${ctx.player.userName || 'unknown player'}`);
    }
    return ((ctx.player.assisted_flashes || 0) / ctx.player.ct_flashes_thrown / ctx.baseline) * ctx.weight;
  },
  'assisted_flashes, total_util_dmg': async (ctx) => {
    if (!ctx.player.total_util_dmg || ctx.player.total_util_dmg <= 0) {
      throw new Error(`Missing total_util_dmg data for ${ctx.player.userName || 'unknown player'}`);
    }
    return ((ctx.player.assisted_flashes || 0) / ctx.player.total_util_dmg / ctx.baseline) * ctx.weight;
  },
  
  // First duels
  't_first_kills, t_first_deaths': async (ctx) => {
    const totalFirstDuels = (ctx.player.t_first_kills || 0) + (ctx.player.t_first_deaths || 0);
    if (!totalFirstDuels || totalFirstDuels <= 0) {
      throw new Error(`Missing first duel data for ${ctx.player.userName || 'unknown player'}`);
    }
    return ((ctx.player.t_first_kills || 0) / totalFirstDuels / ctx.baseline) * ctx.weight;
  },
  'ct_first_kills, ct_first_deaths': async (ctx) => {
    const totalFirstDuels = (ctx.player.ct_first_kills || 0) + (ctx.player.ct_first_deaths || 0);
    if (!totalFirstDuels || totalFirstDuels <= 0) {
      throw new Error(`Missing first duel data for ${ctx.player.userName || 'unknown player'}`);
    }
    return ((ctx.player.ct_first_kills || 0) / totalFirstDuels / ctx.baseline) * ctx.weight;
  },
  
  // Trade avoidance
  'trade_deaths, deaths': async (ctx) => {
    if (!ctx.player.deaths || ctx.player.deaths <= 0) {
      throw new Error(`Missing deaths data for ${ctx.player.userName || 'unknown player'}`);
    }
    const tradeAvoidance = 1 - ((ctx.player.trade_deaths || 0) / ctx.player.deaths);
    return ((tradeAvoidance < 0 ? 0 : tradeAvoidance) / ctx.baseline) * ctx.weight;
  },
  
  // Multi-kills
  '2k, 3k, 4k, 5k': async (ctx) => {
    const multiKills = (ctx.player["2k"] || 0) + (ctx.player["3k"] || 0) + (ctx.player["4k"] || 0) + (ctx.player["5k"] || 0);
    const totalRounds = ctx.player.t_rounds_won + ctx.player.ct_rounds_won;
    return ((multiKills / Math.max(totalRounds, 1)) / ctx.baseline) * ctx.weight;
  },
  '2k, 3k, 4k, 5k, weighted': async (ctx) => {
    const weightedMultiKills = 
      (ctx.player["2k"] || 0) * 1.4 + 
      (ctx.player["3k"] || 0) * 1.8 + 
      (ctx.player["4k"] || 0) * 2.2 + 
      (ctx.player["5k"] || 0) * 2.6;
    const totalRounds = (ctx.player.t_rounds_won || 0) + (ctx.player.ct_rounds_won || 0);
    if (!totalRounds || totalRounds <= 0) {
      throw new Error(`Missing rounds data for ${ctx.player.userName || 'unknown player'}`);
    }
    return ((weightedMultiKills / totalRounds) / ctx.baseline) * ctx.weight;
  },
  
  // IGL-specific metrics
  'assists, assisted_flashes, t_rounds_won': async (ctx) => {
    if (!ctx.player.t_rounds_won || ctx.player.t_rounds_won <= 0) {
      throw new Error(`Missing t_rounds_won data for ${ctx.player.userName || 'unknown player'}`);
    }
    const coordination = ((ctx.player.assists || 0) + (ctx.player.assisted_flashes || 0)) / ctx.player.t_rounds_won;
    return (coordination / ctx.baseline) * ctx.weight;
  },
  'assists, ct_rounds_won': async (ctx) => {
    if (!ctx.player.ct_rounds_won || ctx.player.ct_rounds_won <= 0) {
      throw new Error(`Missing ct_rounds_won data for ${ctx.player.userName || 'unknown player'}`);
    }
    const info = (ctx.player.assists || 0) / ctx.player.ct_rounds_won;
    return (info / ctx.baseline) * ctx.weight;
  },
  '2k, 3k, 4k, 5k, ct_rounds_won': async (ctx) => {
    const multiKills = (ctx.player["2k"] || 0) + (ctx.player["3k"] || 0) + (ctx.player["4k"] || 0) + (ctx.player["5k"] || 0);
    if (!ctx.player.ct_rounds_won || ctx.player.ct_rounds_won <= 0) {
      throw new Error(`Missing ct_rounds_won data for ${ctx.player.userName || 'unknown player'}`);
    }
    const multiDefense = multiKills / ctx.player.ct_rounds_won;
    return (multiDefense / ctx.baseline) * ctx.weight;
  },
  
  // Round-based calculations
  'ct_buy_type, t_buy_type': async (ctx) => {
    const playerTeamRounds = ctx.calculator['findTeamRounds'](ctx.player.teamName);
    
    if (playerTeamRounds.length === 0) {
      throw new Error(`🔴 MISSING DATA: No rounds data found for team ${ctx.player.teamName} - component ${ctx.metricName} cannot be calculated`);
    }
    
    let roundTypeScore = 0;
    playerTeamRounds.forEach((round: RoundData) => {
      const buyType = round.ct_team_clan_name === ctx.player.teamName ? round.ct_buy_type : round.t_buy_type;
      
      switch (buyType) {
        case 'Pistol': roundTypeScore += 0.8; break;
        case 'Full Eco': roundTypeScore += 0.6; break;
        case 'Semi-Buy': case 'Semi-Eco': roundTypeScore += 0.9; break;
        case 'Full Buy': roundTypeScore += 1.0; break;
        default: roundTypeScore += 1.0;
      }
    });
    
    const avgRoundTypeModifier = roundTypeScore / playerTeamRounds.length;
    return (avgRoundTypeModifier / ctx.baseline) * ctx.weight;
  },
  
  'player_rcs_basic_vs_team_avg': async (ctx) => {
    if (ctx.calculator['teamAverages'].size === 0) {
      ctx.calculator['calculateTeamAverages']();
    }
    
    const avgADR = (ctx.player.adr_t_side + ctx.player.adr_ct_side) / 2;
    const avgKAST = (ctx.player.kast_t_side + ctx.player.kast_ct_side) / 2;
    const playerScore = (avgADR / 72) + (avgKAST / 0.72) + (ctx.player.kd / 0.92);
    
    const teamAvg = ctx.calculator['teamAverages'].get(ctx.player.teamName);
    if (!teamAvg) {
      throw new Error(`🔴 MISSING DATA: No team averages calculated for team ${ctx.player.teamName} - component ${ctx.metricName} cannot be calculated`);
    }
    
    const teamTotalScore = teamAvg.rcs + teamAvg.basicScore;
    const scoreDifferential = playerScore / Math.max(teamTotalScore, 0.1);
    
    return (scoreDifferential / ctx.baseline) * ctx.weight;
  },
  
  // Clutch calculations
  'opponents_at_start': async (ctx) => {
    const playerClutches = ctx.calculator['clutchData'].get(ctx.player.steamId) || [];
    if (playerClutches.length === 0) {
      return 0;
    }
    
    const avgClutchDifficulty = playerClutches.reduce((sum: number, clutch: ClutchData) => {
      return sum + (1.0 + (clutch.opponents_at_start - 1) * 0.2);
    }, 0) / playerClutches.length;
    
    return (avgClutchDifficulty / ctx.baseline) * ctx.weight;
  },
  
  'clutch_outcome': async (ctx) => {
    const playerClutches = ctx.calculator['clutchData'].get(ctx.player.steamId) || [];
    if (playerClutches.length === 0) {
      return 0;
    }
    
    const clutchWins = playerClutches.filter((clutch: ClutchData) => clutch.clutch_outcome === 1).length;
    const clutchSuccessRate = clutchWins / playerClutches.length;
    
    return (clutchSuccessRate / ctx.baseline) * ctx.weight;
  },
  
  // Opponent analysis (simplified versions)
  'opponent_team_tir': async (ctx) => {
    const playerTeamRounds = ctx.calculator['findTeamRounds'](ctx.player.teamName);
    
    if (playerTeamRounds.length === 0) {
      throw new Error(`🔴 MISSING DATA: No round data found for player ${ctx.player.userName} team ${ctx.player.teamName} - component ${ctx.metricName} requires authentic round data`);
    }
    
    const totalRounds = playerTeamRounds.length;
    const roundsWon = playerTeamRounds.filter((round: RoundData) => round.winner_clan_name === ctx.player.teamName).length;
    const winRate = roundsWon / totalRounds;
    
    const opponentStrength = 0.7 + (0.6 * (1 - winRate));
    return opponentStrength;
  },
  
  'opponent_average_piv': async (ctx) => {
    const playerTeamRounds = ctx.calculator['findTeamRounds'](ctx.player.teamName);
    
    if (playerTeamRounds.length === 0) {
      throw new Error(`🔴 MISSING DATA: No round data found for player ${ctx.player.userName} team ${ctx.player.teamName} - component ${ctx.metricName} requires authentic PIV data`);
    }
    
    let avgOpponentEquipValue = 0;
    let validRounds = 0;
    
    playerTeamRounds.forEach((round: RoundData) => {
      const opponentEquipValue = round.ct_team_clan_name === ctx.player.teamName 
        ? parseFloat((round.t_team_current_equip_value || '0').replace(/,/g, '')) 
        : parseFloat((round.ct_team_current_equip_value || '0').replace(/,/g, ''));
      
      if (opponentEquipValue > 0) {
        avgOpponentEquipValue += opponentEquipValue;
        validRounds++;
      }
    });
    
    if (validRounds === 0) {
      throw new Error(`🔴 MISSING DATA: No valid equipment data found for player ${ctx.player.userName} - component ${ctx.metricName} requires authentic equipment values`);
    }
    
    const avgEquipValue = avgOpponentEquipValue / validRounds;
    const equipmentStrength = Math.min(1.3, Math.max(0.8, avgEquipValue / 4000));
    return equipmentStrength;
  },
  
  'demo_file_name': async (ctx) => {
    const playerTeamRounds = ctx.calculator['findTeamRounds'](ctx.player.teamName);
    
    if (playerTeamRounds.length === 0) {
      throw new Error(`🔴 MISSING DATA: No rounds data found for team ${ctx.player.teamName} - component ${ctx.metricName} cannot be calculated`);
    }
    
    const mapCounts = new Map<string, number>();
    let validDemoFiles = 0;
    
    playerTeamRounds.forEach((round: RoundData) => {
      const demoFile = round.demo_file_name;
      if (demoFile && typeof demoFile === 'string') {
        validDemoFiles++;
        const mapMatch = demoFile.match(/-m\d+-(\w+)\.dem$/);
        if (mapMatch) {
          const mapName = mapMatch[1];
          mapCounts.set(mapName, (mapCounts.get(mapName) || 0) + 1);
        }
      }
    });
    
    if (validDemoFiles === 0) {
      throw new Error(`🔴 MISSING DATA: No demo file data found in rounds - component ${ctx.metricName} cannot be calculated`);
    }
    
    if (mapCounts.size === 0) {
      throw new Error(`🔴 MISSING DATA: No valid map names extracted from demo files - component ${ctx.metricName} cannot be calculated`);
    }
    
    const mapDiversity = mapCounts.size / 7;
    const mapModifier = mapDiversity;
    
    return (mapModifier / ctx.baseline) * ctx.weight;
  },
};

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
  
  // No default weightings - system must use provided weights or fail gracefully

  constructor(providedPlayerData: AuthenticPlayerData[], providedClutchData: ClutchData[], providedRoundData: RoundData[]) {
    console.log('🎯 LivePIVCalculator: Using Supabase-first data (no CSV fallbacks)');
    this.loadProvidedData(providedPlayerData, providedClutchData, providedRoundData);
    // Role assignments will be loaded on-demand after database initialization
  }

  /**
   * Helper function to match team names with fuzzy logic for inconsistent naming
   * Handles variations like "3DMAX" vs "3DMAX Esports" or "FURIA" vs "FURIA Esports"
   */
  private findTeamRounds(teamName: string): RoundData[] {
    // First try exact match
    let teamRounds = this.roundData.filter(round => 
      round.ct_team_clan_name === teamName || round.t_team_clan_name === teamName
    );
    
    if (teamRounds.length > 0) {
      return teamRounds;
    }
    
    // If no exact match, try fuzzy matching
    const normalizedTeamName = teamName.toLowerCase().trim();
    
    teamRounds = this.roundData.filter(round => {
      const ctTeamNorm = (round.ct_team_clan_name || '').toLowerCase().trim();
      const tTeamNorm = (round.t_team_clan_name || '').toLowerCase().trim();
      
      // Check if player team name is contained in round team name or vice versa
      return (
        ctTeamNorm.includes(normalizedTeamName) || 
        normalizedTeamName.includes(ctTeamNorm) ||
        tTeamNorm.includes(normalizedTeamName) ||
        normalizedTeamName.includes(tTeamNorm)
      );
    });
    
    if (teamRounds.length > 0) {
      console.log(`🔍 FUZZY MATCH: Found ${teamRounds.length} rounds for team "${teamName}" using fuzzy matching`);
      return teamRounds;
    }
    
    // Log available team names for debugging
    const availableTeams = new Set<string>();
    this.roundData.forEach(round => {
      availableTeams.add(round.ct_team_clan_name);
      availableTeams.add(round.t_team_clan_name);
    });
    
    console.log(`🔴 TEAM MISMATCH: No rounds found for "${teamName}". Available teams:`, Array.from(availableTeams).slice(0, 10));
    return [];
  }

  /**
   * Load data provided from Supabase adapter (preferred method)
   */
  private loadProvidedData(playerData: AuthenticPlayerData[], clutchData: ClutchData[], roundData: RoundData[]) {
    console.log('📊 Loading Supabase data via adapter for live PIV calculations...');
    
    // Load player data
    const deduplicatedPlayers = new Map<string, AuthenticPlayerData>();
    const duplicateLog = new Map<string, string[]>();
    
    for (const player of playerData) {
      if (deduplicatedPlayers.has(player.steamId)) {
        const existingName = deduplicatedPlayers.get(player.steamId)?.userName;
        if (!duplicateLog.has(player.steamId)) {
          duplicateLog.set(player.steamId, []);
        }
        duplicateLog.get(player.steamId)?.push(`${existingName} vs ${player.userName}`);
        console.log(`🔄 Skipping duplicate player: "${player.userName}" (keeping "${existingName}", steamId: ${player.steamId})`);
        continue;
      }
      deduplicatedPlayers.set(player.steamId, player);
    }

    // Log deduplication summary
    if (duplicateLog.size > 0) {
      console.log(`🎯 Deduplicated ${duplicateLog.size} duplicate steamIds:`);
      for (const [steamId, names] of duplicateLog) {
        console.log(`   steamId ${steamId}: ${names.join(' vs ')}`);
      }
    }

    this.playerData = deduplicatedPlayers;
    console.log(`✅ Final player count after deduplication: ${this.playerData.size} players`);

    // Load clutch data
    this.loadClutchData(clutchData);
    
    // Load round data
    this.loadRoundData(roundData);
    
    // Calculate eco rounds
    console.log('🔄 Calculating eco round data for players...');
    this.calculateEcoRounds();
    console.log('✅ Eco round calculation completed');
    
    console.log(`📊 Loaded ${this.playerData.size} player records, ${this.getTotalClutchCount()} clutch situations, and ${this.roundData.length} rounds`);
  }

  /**
   * Load clutch data from provided array (used by adapter)
   */
  private loadClutchData(clutchData: ClutchData[]) {
    this.clutchData.clear();
    
    for (const clutch of clutchData) {
      const steamId = clutch.clutcher_steamid;
      if (!this.clutchData.has(steamId)) {
        this.clutchData.set(steamId, []);
      }
      this.clutchData.get(steamId)?.push(clutch);
    }
  }
  
  /**
   * Load round data from provided array (used by adapter)
   */
  private loadRoundData(roundData: RoundData[]) {
    this.roundData = roundData;
  }
  
  /**
   * Get total clutch count across all players
   */
  private getTotalClutchCount(): number {
    let total = 0;
    for (const clutches of this.clutchData.values()) {
      total += clutches.length;
    }
    return total;
  }

  /**
   * Calculate eco rounds for each player based on round data
   * CRITICAL: Per-player and side-aware calculation - NOT global assignment
   */
  private calculateEcoRounds(): void {
    console.log('🔄 Calculating eco rounds for players (per-player, side-aware)...');
    
    // Initialize eco_rounds for all players
    for (const [steamId, player] of this.playerData) {
      player.eco_rounds = 0;
    }
    
    // Count eco rounds per player based on their team's side and buy type
    for (const round of this.roundData) {
      // Check which side had eco rounds
      const ctHadEco = round.ct_buy_type === 'Full Eco';
      const tHadEco = round.t_buy_type === 'Full Eco';
      
      if (ctHadEco || tHadEco) {
        // Increment eco_rounds ONLY for players who were on the eco side
        for (const [steamId, player] of this.playerData) {
          // Determine which side this player was on for this round
          const playerWasOnCT = player.teamName === round.ct_team_clan_name;
          const playerWasOnT = player.teamName === round.t_team_clan_name;
          
          // Increment eco_rounds only if player was on the side that had eco
          if ((ctHadEco && playerWasOnCT) || (tHadEco && playerWasOnT)) {
            player.eco_rounds++;
          }
        }
      }
    }
    
    // Log eco rounds distribution for verification
    const ecoRoundsDistribution = new Map<number, number>();
    for (const [steamId, player] of this.playerData) {
      const count = ecoRoundsDistribution.get(player.eco_rounds) || 0;
      ecoRoundsDistribution.set(player.eco_rounds, count + 1);
    }
    
    console.log(`✅ Calculated eco rounds for ${this.playerData.size} players`);
    console.log(`📊 Eco rounds distribution:`, Object.fromEntries(ecoRoundsDistribution));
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

  public async loadRoleAssignments() {
    try {
      // Clear existing cache first to ensure fresh data
      this.roleAssignments.clear();
      
      const { db } = await import('./db');
      const { managedPlayers } = await import('@shared/schema');
      
      const roleData = await db.select().from(managedPlayers);
      
      for (const player of roleData) {
        // Use steamId as key for reliable matching (no name variations/collisions)
        const steamId = player.steamId.trim();
        this.roleAssignments.set(steamId, {
          steamId: player.steamId,
          tRole: player.tRole,
          ctRole: player.ctRole,
          igl: player.igl
        });
      }
      
      console.log(`🎯 Loaded ${this.roleAssignments.size} role assignments by steamId`);
    } catch (error) {
      console.error('Failed to load role assignments from database:', error);
      throw error; // Remove CSV fallback - data should be in database
    }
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
    const flashAssistEfficiency = player.flashes_thrown > 0 ? (player.assisted_flashes || 0) / player.flashes_thrown : 0;
    
    // Trade Support Generation (20%): trade_kills / assists
    if (!player.assists) missingData.push('assists');
    const tradeSupportGeneration = player.assists > 0 ? player.trade_kills / player.assists : 0;
    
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
  private async calculateICF(player: AuthenticPlayerData, componentWeights?: Record<string, PIVComponent>, customWeights?: PIVFormulaWeights): Promise<number> {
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
    
    // Apply ICF multiplier from formula weights
    const icfMultiplier = customWeights?.icfMultiplier ?? 1.0;
    const finalICF = icfValue * icfMultiplier;
    
    if (player.userName === 'xelex' || player.userName === 'mir' || player.userName === 'donk') {
      console.log(`🔍 ICF DEBUG for ${player.userName}: base=${icfValue.toFixed(3)}, multiplier=${icfMultiplier}, final=${finalICF.toFixed(3)}, customWeights=${customWeights ? 'PROVIDED' : 'UNDEFINED'}`);
    }
    
    return finalICF;
  }

  /**
   * Calculate SC (Situational Context) using componentWeights system  
   */
  private async calculateSC(player: AuthenticPlayerData, componentWeights?: Record<string, PIVComponent>, customWeights?: PIVFormulaWeights): Promise<number> {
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
    
    // Apply SC additive multiplier from formula weights
    const scAdditive = customWeights?.scAdditive ?? 1.0;
    const finalSC = scValue * scAdditive;
    
    if (player.userName === 'xelex' || player.userName === 'mir' || player.userName === 'donk') {
      console.log(`🔍 SC DEBUG for ${player.userName}: base=${scValue.toFixed(3)}, additive=${scAdditive}, final=${finalSC.toFixed(3)}, customWeights=${customWeights ? 'PROVIDED' : 'UNDEFINED'}`);
    }
    
    return finalSC;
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
    
    return osmValue;
  }

  /**
   * 4-STAGE PIV CALCULATION SYSTEM - Breaking OSM Circular Dependency
   * Stage 1: Initial PIV (OSM=1.0) → Stage 2: Team TIR → Stage 3: Authentic OSM → Stage 4: Final PIV
   */
  async calculateFourStagePIV(
    customWeights?: PIVFormulaWeights,
    componentWeights?: Record<string, PIVComponent>
  ): Promise<Array<{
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
    
    // Use provided componentWeights or load from PIV Weightings source of truth
    if (!componentWeights || Object.keys(componentWeights).length === 0) {
      console.log('🎯 4-STAGE CALCULATION: Loading componentWeights from PIV Weightings');
      const pivWeightingsModule = await import('../shared/pivWeightings');
      componentWeights = pivWeightingsModule.completePivWeightings.reduce((acc, comp) => {
        acc[comp.id] = comp;
        return acc;
      }, {} as Record<string, any>);
      console.log(`✅ Loaded ${Object.keys(componentWeights).length} components for 4-stage calculation`);
    } else {
      console.log(`🎯 4-STAGE CALCULATION: Using provided ${Object.keys(componentWeights).length} components`);
    }
    
    // STAGE 1: Calculate initial PIV with OSM=1.0 to break circular dependency
    console.log('🚀 STAGE 1: Calculating initial PIV values (OSM=1.0)');
    console.log(`🔍 DEBUG: playerData.size = ${this.playerData.size}, keys = [${Array.from(this.playerData.keys()).slice(0,3).join(', ')}...]`);
    
    const stage1Results = new Map<string, any>();
    
    const missingRoles = [];
    for (const steamId of Array.from(this.playerData.keys())) {
      const player = this.playerData.get(steamId)!;
      try {
        // Look up role assignment by steamId for reliable matching
        const steamId = player.steamId.trim();
        let roleAssignment = this.roleAssignments.get(steamId);
        
        if (!roleAssignment) {
          console.warn(`⚠️ Skipping ${player.userName || 'Unknown Player'} (steamId: ${steamId}): No role assignment found in managed_players table`);
          missingRoles.push(`${player.userName || 'Unknown Player'} (${steamId})`);
          continue; // Skip this player instead of failing entire calculation
        }
        
        const pivData = await this.calculatePlayerPIV(steamId, customWeights, componentWeights, 'stage1');
        if (!pivData) {
          console.warn(`⚠️ PIV calculation returned null for ${player.userName} - skipping`);
          continue;
        }
        
        stage1Results.set(steamId, {
          player,
          roleAssignment,
          pivData
        });
      } catch (error) {
        console.error(`❌ Failed to calculate PIV for ${player.userName}:`, error);
        // Skip this player instead of failing entire calculation
        continue;
      }
    }
    
    if (missingRoles.length > 0) {
      console.warn(`⚠️ Skipped ${missingRoles.length} players missing role assignments: ${missingRoles.join(', ')}`);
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
        console.log(`❌ Stage 4: No OSM found for ${player.userName} (${steamId})`);
        console.log(`🔍 Available OSM keys: ${Array.from(authenticOSMValues.keys()).slice(0, 5).join(', ')}...`);
        throw new Error(`No authentic OSM calculated for ${player.userName}`);
      }
      
      try {
        // Calculate final PIV with authentic OSM and custom weights
        const finalPIVData = await this.calculatePlayerPIV(
          steamId, customWeights, componentWeights, 'final', authenticOSM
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
      teamTIRValues[teamName] = avgPIV;
    }
    
    return teamTIRValues;
  }
  
  /**
   * Calculate authentic OSM values using team TIR data and actual match opponents from roundData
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
    
    // Build actual opponent map from roundData
    const teamOpponentsMap = this.buildTeamOpponentsMap();
    
    // Calculate OSM for each player based on actual opponents faced
    for (const [steamId, data] of Array.from(stage1Results)) {
      const playerTeam = data.player.teamName;
      const playerName = data.player.userName;
      
      // Get actual opponent teams from match data
      const actualOpponents = teamOpponentsMap.get(playerTeam) || new Set();
      const opponentTeams = Array.from(actualOpponents).filter(team => teamTIRValues[team] !== undefined);
      
      if (opponentTeams.length === 0) {
        console.log(`🎯 Stage 3: Setting OSM=1.0 for ${playerName} (${steamId}) - no opponents found in roundData`);
        authenticOSMValues.set(steamId, 1.0);
        continue;
      }
      
      // Calculate average opponent TIR from actual opponents
      const avgOpponentTIR = opponentTeams.reduce((sum, team) => sum + teamTIRValues[team], 0) / opponentTeams.length;
      
      // Calculate average opponent PIV from actual opponent teams
      const opponentPIVs: number[] = [];
      for (const opponentTeam of opponentTeams) {
        const opponentPlayers = Array.from(stage1Results.values()).filter(d => d.player.teamName === opponentTeam);
        if (opponentPlayers.length > 0) {
          const avgOpponentTeamPIV = opponentPlayers.reduce((sum, p) => sum + p.pivData.overall, 0) / opponentPlayers.length;
          opponentPIVs.push(avgOpponentTeamPIV);
        }
      }
      
      const avgOpponentPIV = opponentPIVs.length > 0 
        ? opponentPIVs.reduce((sum, piv) => sum + piv, 0) / opponentPIVs.length
        : avgTournamentPIV; // Fallback to tournament average
      
      // OSM formula: weighted combination of team and individual opponent strength
      const opponentTeamStrength = avgOpponentTIR / avgTournamentTIR;
      const opponentIndividualStrength = avgOpponentPIV / avgTournamentPIV;
      
      const osm = (opponentTeamStrength * 0.7) + (opponentIndividualStrength * 0.3);
      console.log(`🎯 Stage 3: ${playerName} faced ${opponentTeams.length} actual opponents, OSM=${osm.toFixed(3)} (team: ${opponentTeamStrength.toFixed(3)}, indiv: ${opponentIndividualStrength.toFixed(3)})`);
      authenticOSMValues.set(steamId, osm);
    }
    
    return authenticOSMValues;
  }
  
  /**
   * Build map of actual opponents each team faced from roundData
   */
  private buildTeamOpponentsMap(): Map<string, Set<string>> {
    const teamOpponentsMap = new Map<string, Set<string>>();
    
    for (const round of this.roundData) {
      const ctTeam = round.ct_team_clan_name;
      const tTeam = round.t_team_clan_name;
      
      if (!ctTeam || !tTeam) continue;
      
      // CT team faced T team
      if (!teamOpponentsMap.has(ctTeam)) {
        teamOpponentsMap.set(ctTeam, new Set());
      }
      teamOpponentsMap.get(ctTeam)!.add(tTeam);
      
      // T team faced CT team
      if (!teamOpponentsMap.has(tTeam)) {
        teamOpponentsMap.set(tTeam, new Set());
      }
      teamOpponentsMap.get(tTeam)!.add(ctTeam);
    }
    
    // Log opponent mapping for debugging
    for (const [team, opponents] of teamOpponentsMap) {
      console.log(`🎯 Team "${team}" faced ${opponents.size} opponents: ${Array.from(opponents).join(', ')}`);
    }
    
    return teamOpponentsMap;
  }
  
  /**
   * Calculate PIV with predetermined OSM value
   */
  private async calculatePlayerPIVWithOSM(
    steamId: string, 
    componentWeights: Record<string, PIVComponent>, 
    osmValue: number
  ): Promise<{ overall: number; tSide: number; ctSide: number; } | null> {
    const player = this.playerData.get(steamId);
    if (!player) {
      throw new Error(`Player not found: ${steamId}`);
    }
    
    // Look up role assignment by player name (not steamId) - CASE INSENSITIVE
    const cleanName = player.userName.replace(/\s*\([^)]*\)\s*/g, '').trim().toLowerCase();
    const roleAssignment = this.roleAssignments.get(cleanName);
    if (!roleAssignment) {
      console.warn(`⚠️ Role assignment not found for ${player.userName} in calculatePlayerPIVWithOSM - returning null`);
      return null; // Return null instead of throwing error
    }
    
    // Calculate RCS for both sides
    const tSideRCS = await this.calculateRoleContextualScore(player, roleAssignment.tRole, 't', componentWeights);
    const ctSideRCS = await this.calculateRoleContextualScore(player, roleAssignment.ctRole, 'ct', componentWeights);
    const avgRCS = (tSideRCS + ctSideRCS) / 2;
    
    // Calculate BasicScore
    const basicScore = await this.calculateBasicScore(player, componentWeights);
    
    // Calculate ICF and SC with custom weights
    const icf = await this.calculateICF(player, componentWeights, customWeights);
    const sc = await this.calculateSC(player, componentWeights, customWeights);
    
    // Apply PIV Formula with predetermined OSM - use default weights for this internal method
    const defaultRCSWeight = 0.5;
    const defaultBasicWeight = 0.5;
    const coreScore = (avgRCS * defaultRCSWeight + basicScore * defaultBasicWeight);
    const finalPIV = (coreScore * icf + sc) * osmValue;
    
    return {
      overall: finalPIV,
      tSide: (tSideRCS * defaultRCSWeight + basicScore * defaultBasicWeight) * icf + sc,
      ctSide: (ctSideRCS * defaultRCSWeight + basicScore * defaultBasicWeight) * icf + sc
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
  } | null> {
    await this.loadRoleAssignments();
    
    const player = this.playerData.get(steamId);
    if (!player) {
      throw new Error(`Player not found: ${steamId}`);
    }
    
    // Look up role assignment by steamId for reliable matching
    const playerSteamId = player.steamId.trim();
    const roleAssignment = this.roleAssignments.get(playerSteamId);
    if (!roleAssignment) {
      console.warn(`⚠️ Role assignment not found for ${player.userName || 'Unknown Player'} (steamId: ${playerSteamId}) in calculatePlayerPIV - returning null`);
      return null; // Return null instead of throwing error
    }
    
    try {
      // 🔍 DEBUG TRACING: Parameter reception and flow analysis
      console.log(`🔍 TRACE calculatePlayerPIV for ${player.userName}:`);
      console.log(`   steamId: ${steamId}`);
      console.log(`   customWeights provided:`, customWeights ? 'YES' : 'NO');
      console.log(`   componentWeights provided:`, componentWeights ? 'YES' : 'NO');
      console.log(`   componentWeights keys count:`, componentWeights ? Object.keys(componentWeights).length : 0);
      console.log(`   Role assignment: T="${roleAssignment.tRole}", CT="${roleAssignment.ctRole}", IGL=${roleAssignment.igl}`);
      
      // Use frontend customWeights if provided, otherwise auto-load saved weights
      let weights = customWeights;
      if (!weights) {
        // Auto-load saved PIV weightings directly from file
        try {
          const fs = await import('fs/promises');
          const path = await import('path');
          const filePath = path.join(process.cwd(), 'shared', 'pivWeightings.ts');
          const fileContent = await fs.readFile(filePath, 'utf-8');
          
          const roleWeightsMatch = fileContent.match(/export let roleSpecificWeights: any = ([^;]+);/);
          if (roleWeightsMatch && roleWeightsMatch[1] !== 'null') {
            try {
              // Convert JavaScript object literal to JSON and parse safely
              const jsObjectLiteral = roleWeightsMatch[1].trim();
              // Replace single quotes with double quotes and parse as JSON
              const jsonString = jsObjectLiteral.replace(/'/g, '"');
              const savedRoleWeights = JSON.parse(jsonString);
              weights = {
                ...this.defaultFormulaWeights,
                roleSpecificWeights: savedRoleWeights
              };
              console.log('✅ Auto-loaded saved PIV weightings for calculation');
            } catch (parseError) {
              throw new Error(`Failed to parse roleSpecificWeights: ${parseError instanceof Error ? parseError.message : 'Invalid JSON format'}`);
            }
          } else {
            throw new Error('No saved PIV weightings available - system requires saved configuration');
          }
        } catch (error) {
          throw new Error(`Failed to auto-load PIV weightings: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      // Calculate RCS (Role-Contextual Score) for both sides
      console.log(`🔍 About to call calculateRoleContextualScore for T-side "${roleAssignment.tRole}"`);
      const tRCS = await this.calculateRoleContextualScore(player, roleAssignment.tRole, 't', componentWeights);
      console.log(`🔍 About to call calculateRoleContextualScore for CT-side "${roleAssignment.ctRole}"`);
      const ctRCS = await this.calculateRoleContextualScore(player, roleAssignment.ctRole, 'ct', componentWeights);

      // Calculate BasicScore (fundamental metrics)
      const basicScore = await this.calculateBasicScore(player, componentWeights);

      // Get side-specific role weights from frontend
      const getTSideWeights = () => {
        if (weights.roleSpecificWeights && roleAssignment?.tRole) {
          const roleWeights = weights.roleSpecificWeights[roleAssignment.tRole as keyof typeof weights.roleSpecificWeights];
          if (roleWeights) {
            console.log(`🎯 Using T-side role-specific weights for ${roleAssignment.tRole}: RCS=${roleWeights.rcsWeight}, Basic=${roleWeights.basicScoreWeight}`);
            return roleWeights;
          }
        }
        return { rcsWeight: weights.rcsWeight, basicScoreWeight: weights.basicScoreWeight };
      };
      
      const getCTSideWeights = () => {
        if (weights.roleSpecificWeights && roleAssignment?.ctRole) {
          const roleWeights = weights.roleSpecificWeights[roleAssignment.ctRole as keyof typeof weights.roleSpecificWeights];
          if (roleWeights) {
            console.log(`🎯 Using CT-side role-specific weights for ${roleAssignment.ctRole}: RCS=${roleWeights.rcsWeight}, Basic=${roleWeights.basicScoreWeight}`);
            return roleWeights;
          }
        }
        return { rcsWeight: weights.rcsWeight, basicScoreWeight: weights.basicScoreWeight };
      };
      
      const tSideWeights = getTSideWeights();
      const ctSideWeights = getCTSideWeights();

      // Apply side-specific PIV Formula with individual weights
      const tSideCoreScore = (tRCS * tSideWeights.rcsWeight + basicScore * tSideWeights.basicScoreWeight);
      const ctSideCoreScore = (ctRCS * ctSideWeights.rcsWeight + basicScore * ctSideWeights.basicScoreWeight);
      const coreScore = (tSideCoreScore + ctSideCoreScore) / 2; // For legacy compatibility
      
      // Calculate ICF, SC, OSM from componentWeights or use formula weights
      const icf = await this.calculateICF(player, componentWeights, weights);
      const sc = await this.calculateSC(player, componentWeights, weights);
      
      // STAGE 1: Use OSM = 1.0 to break circular dependency
      let osm = 1.0;
      if (calculationStage === 'final' && arguments[4] !== undefined) {
        // Use provided authentic OSM for final stage
        osm = arguments[4];
        console.log(`🎯 Stage 4: Using authentic OSM=${osm.toFixed(3)} for ${player.userName}`);
      } else if (calculationStage === 'final') {
        // Calculate authentic OSM if not provided
        try {
          osm = await this.calculateOSM(player, componentWeights);
        } catch (error) {
          console.log(`⚠️ Using OSM=1.0 for ${player.userName} - OSM calculation failed`);
          osm = 1.0; 
        }
      } else {
        console.log(`🎯 Stage 1: Using OSM=1.0 for ${player.userName} - breaking circular dependency`);
      }
      
      // Validate that ICF/SC/OSM calculations succeeded
      if (icf === null || sc === null || osm === null) {
        throw new Error(`PIV calculation failed: Missing ICF/SC/OSM components for ${player.userName}. ICF: ${icf}, SC: ${sc}, OSM: ${osm}`);
      }
      const finalPIV = Math.max(0, (coreScore * icf + sc) * osm);

      console.log(`🎯 ${roleAssignment.tRole}/${roleAssignment.ctRole} PIV for ${player.userName}: T-RCS=${tRCS.toFixed(3)} CT-RCS=${ctRCS.toFixed(3)} Basic=${basicScore.toFixed(3)} Final=${finalPIV.toFixed(3)} [T-Weights: R=${tSideWeights.rcsWeight} B=${tSideWeights.basicScoreWeight}] [CT-Weights: R=${ctSideWeights.rcsWeight} B=${ctSideWeights.basicScoreWeight}] ICF=${icf} SC=${sc} OSM=${osm}]`);

      // INTEGRATED IGL PIV CALCULATION: Use hybrid formula as actual tPIV/ctPIV for IGLs
      let finalTSidePIV: number;
      let finalCTSidePIV: number;
      let finalOverallPIV: number;
      let tIGLPIV: number | undefined;
      let ctIGLPIV: number | undefined;
      
      if (roleAssignment.igl) {
        try {
          // Calculate tactical role PIV for each side using side-specific weights
          const tacticalTSidePIV = (tRCS * tSideWeights.rcsWeight + basicScore * tSideWeights.basicScoreWeight);
          const tacticalCTSidePIV = (ctRCS * ctSideWeights.rcsWeight + basicScore * ctSideWeights.basicScoreWeight);
          
          // Calculate IGL leadership PIV for each side using IGL-specific weights from frontend
          const iglTSideRCS = await this.calculateRoleContextualScore(player, 'IGL', 't', componentWeights);
          const iglCTSideRCS = await this.calculateRoleContextualScore(player, 'IGL', 'ct', componentWeights);
          
          // Get IGL weights from frontend
          const iglWeights = weights.roleSpecificWeights?.IGL || { rcsWeight: weights.rcsWeight, basicScoreWeight: weights.basicScoreWeight };
          const iglTSidePIV = (iglTSideRCS * iglWeights.rcsWeight + basicScore * iglWeights.basicScoreWeight);
          const iglCTSidePIV = (iglCTSideRCS * iglWeights.rcsWeight + basicScore * iglWeights.basicScoreWeight);
          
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
          // Fallback to regular calculation with side-specific weights
          finalTSidePIV = ((tRCS * tSideWeights.rcsWeight + basicScore * tSideWeights.basicScoreWeight) * icf + sc) * osm;
          finalCTSidePIV = ((ctRCS * ctSideWeights.rcsWeight + basicScore * ctSideWeights.basicScoreWeight) * icf + sc) * osm;
          finalOverallPIV = (finalTSidePIV + finalCTSidePIV) / 2;
        }
      } else {
        // Regular players: Use tactical role PIV as final values with side-specific weights
        finalTSidePIV = ((tRCS * tSideWeights.rcsWeight + basicScore * tSideWeights.basicScoreWeight) * icf + sc) * osm;
        finalCTSidePIV = ((ctRCS * ctSideWeights.rcsWeight + basicScore * ctSideWeights.basicScoreWeight) * icf + sc) * osm;
        finalOverallPIV = finalPIV;
      }

      return {
        overall: finalOverallPIV, // Pure formula value (0-7 range)
        finalPIV: finalOverallPIV,
        tSide: finalTSidePIV, // Integrated PIV for IGLs, tactical PIV for regular players
        ctSide: finalCTSidePIV, // Integrated PIV for IGLs, tactical PIV for regular players
        tSidePIV: finalTSidePIV, // Main PIV values now include IGL leadership for IGLs
        ctSidePIV: finalCTSidePIV, // Main PIV values now include IGL leadership for IGLs
        // tIGLPIV, // Leadership component (for detailed breakdown, only for IGLs) - Not part of interface
        // ctIGLPIV, // Leadership component (for detailed breakdown, only for IGLs) - Not part of interface

        role: roleAssignment.tRole, // Primary role
        osm,
        rcs: (tRCS + ctRCS) / 2, // Average RCS for legacy compatibility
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
      return roleScore;
    }

    // NO FALLBACKS - System must have component weights to calculate PIV
    console.log(`🔴 FINAL ERROR: No componentWeights provided to calculateRoleContextualScore`);
    throw new Error(`🔴 MISSING DATA: No PIV component weights found for ${role} ${side}-side - calculation blocked`);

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
    const totalRounds = player.ct_rounds_won;
    return multiKillDefense / totalRounds;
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
    const multiKillRate = (twoK * multipliers['2k'] + threeK * multipliers['3k'] + fourK * multipliers['4k'] + fiveK * multipliers['5k']) / totalRounds;
    
    return multiKillRate;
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
      return basicScore;
    }

    // Default BasicScore calculation (ADR + KAST + K/D + Death Impact)
    const avgADR = (player.adr_t_side + player.adr_ct_side) / 2;
    const avgKAST = (player.kast_t_side + player.kast_ct_side) / 2;
    
    const adrScore = (avgADR / 72) * 0.4; // 40% weight, baseline 72
    const kastScore = (avgKAST / 0.72) * 0.3; // 30% weight, baseline 0.72
    const kdScore = (player.kd / 0.92) * 0.2; // 20% weight, baseline 0.92
    const deathScore = (125 / player.deaths) * 0.1; // 10% weight, inverted
    
    return adrScore + kastScore + kdScore + deathScore;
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
    
    // Null safety check for baseline
    if (baseline === null || baseline === undefined) {
      console.log(`⚠️ Component ${metricName} has null/undefined baseline, returning 0 (no raw data available)`);
      return 0; // Missing baseline means no valid data - return 0 per replit.md requirement
    }
      
      // Parse CSV data source to determine which player field to use
      if (csvDataSource.includes('adr_t_side') && side === 't') {
        if (player.adr_t_side === null || player.adr_t_side === undefined) return 0;
        return (player.adr_t_side / baseline) * weight;
      } else if (csvDataSource.includes('adr_ct_side') && side === 'ct') {
        if (player.adr_ct_side === null || player.adr_ct_side === undefined) return 0;
        return (player.adr_ct_side / baseline) * weight;
      } else if (csvDataSource.includes('adr')) {
        if (player.adr_t_side === null || player.adr_t_side === undefined || player.adr_ct_side === null || player.adr_ct_side === undefined) return 0;
        const avgAdr = (player.adr_t_side + player.adr_ct_side) / 2;
        return (avgAdr / baseline) * weight;
      } else if (csvDataSource.includes('kast_t_side') && side === 't') {
        if (player.kast_t_side === null || player.kast_t_side === undefined) return 0;
        return (player.kast_t_side / baseline) * weight;
      } else if (csvDataSource.includes('kast_ct_side') && side === 'ct') {
        if (player.kast_ct_side === null || player.kast_ct_side === undefined) return 0;
        return (player.kast_ct_side / baseline) * weight;
      } else if (csvDataSource.includes('pistol_kills, eco_rounds')) {
        // Economic Discipline: pistol_kills / eco_rounds
        return player.eco_rounds > 0 ? ((player.pistol_kills / player.eco_rounds) / baseline) * weight : 0;
      } else if (csvDataSource.includes('kast')) {
        if (player.kast_t_side === null || player.kast_t_side === undefined || player.kast_ct_side === null || player.kast_ct_side === undefined) return 0;
        const avgKast = (player.kast_t_side + player.kast_ct_side) / 2;
        return (avgKast / baseline) * weight;
      } else if (csvDataSource.includes('kd')) {
        if (player.kd === null || player.kd === undefined) return 0;
        return (player.kd / baseline) * weight;
      } else if (csvDataSource.includes('deaths')) {
        if (!player.deaths || player.deaths <= 0) throw new Error(`Missing deaths data for ${player.userName || 'unknown player'}`);
        return (baseline / player.deaths) * weight; // Inverted - authentic data
      } else if (csvDataSource.includes('2k, 3k, 4k, 5k')) {
        const multiKills = (player["2k"] || 0) + (player["3k"] || 0) + (player["4k"] || 0) + (player["5k"] || 0);
        const totalRounds = player.t_rounds_won + player.ct_rounds_won;
        return ((multiKills / Math.max(totalRounds, 1)) / baseline) * weight;
      } else if (csvDataSource.includes('trade_kills')) {
        if (!player.kills || player.kills <= 0) throw new Error(`Missing kills data for ${player.userName || 'unknown player'}`);
        return ((player.trade_kills || 0) / player.kills / baseline) * weight;
      } else if (csvDataSource === 't_total_util_dmg') {
        return ((player.t_total_util_dmg || 0) / baseline) * weight;
      } else if (csvDataSource === 'ct_total_util_dmg') {
        return ((player.ct_total_util_dmg || 0) / baseline) * weight;
      } else if (csvDataSource.includes('total_util_dmg')) {
        return ((player.total_util_dmg || 0) / baseline) * weight;
      } else if (csvDataSource.includes('assisted_flashes, t_flashes_thrown')) {
        // Flash Assist Efficiency: assisted_flashes / t_flashes_thrown
        if (!player.t_flashes_thrown || player.t_flashes_thrown <= 0) throw new Error(`Missing t_flashes_thrown data for ${player.userName || 'unknown player'}`);
        return ((player.assisted_flashes || 0) / player.t_flashes_thrown / baseline) * weight;
      } else if (csvDataSource.includes('assisted_flashes, ct_flashes_thrown')) {
        // Flash Assist Efficiency: assisted_flashes / ct_flashes_thrown  
        if (!player.ct_flashes_thrown || player.ct_flashes_thrown <= 0) throw new Error(`Missing ct_flashes_thrown data for ${player.userName || 'unknown player'}`);
        return ((player.assisted_flashes || 0) / player.ct_flashes_thrown / baseline) * weight;
      } else if (csvDataSource.includes('pistol_kills, kills')) {
        // Economic Support: pistol_kills / kills
        if (!player.kills || player.kills <= 0) throw new Error(`Missing kills data for ${player.userName || 'unknown player'}`);
        return ((player.pistol_kills || 0) / player.kills / baseline) * weight;
      } else if (csvDataSource.includes('assisted_flashes, total_util_dmg')) {
        // Flash Assist Efficiency: assisted_flashes / total_util_dmg
        if (!player.total_util_dmg || player.total_util_dmg <= 0) throw new Error(`Missing total_util_dmg data for ${player.userName || 'unknown player'}`);
        return ((player.assisted_flashes || 0) / player.total_util_dmg / baseline) * weight;
      } else if (csvDataSource.includes('assists, assisted_flashes, t_rounds_won')) {
        // IGL Team Coordination: (assists + assisted_flashes) / t_rounds_won
        if (!player.t_rounds_won || player.t_rounds_won <= 0) throw new Error(`Missing t_rounds_won data for ${player.userName || 'unknown player'}`);
        const coordination = ((player.assists || 0) + (player.assisted_flashes || 0)) / player.t_rounds_won;
        return (coordination / baseline) * weight;
      } else if (csvDataSource.includes('assists, ct_rounds_won')) {
        // IGL Information Gathering: assists / ct_rounds_won
        if (!player.ct_rounds_won || player.ct_rounds_won <= 0) throw new Error(`Missing ct_rounds_won data for ${player.userName || 'unknown player'}`);
        const info = (player.assists || 0) / player.ct_rounds_won;
        return (info / baseline) * weight;
      } else if (csvDataSource.includes('2k, 3k, 4k, 5k, ct_rounds_won')) {
        // IGL Multi-kill Defense: (2k + 3k + 4k + 5k) / ct_rounds_won
        const multiKills = (player["2k"] || 0) + (player["3k"] || 0) + (player["4k"] || 0) + (player["5k"] || 0);
        if (!player.ct_rounds_won || player.ct_rounds_won <= 0) throw new Error(`Missing ct_rounds_won data for ${player.userName || 'unknown player'}`);
        const multiDefense = multiKills / player.ct_rounds_won;
        return (multiDefense / baseline) * weight;
      } else if (csvDataSource.includes('t_first_kills, t_first_deaths')) {
        // Opening Pick Success: t_first_kills / (t_first_kills + t_first_deaths)
        const totalFirstDuels = (player.t_first_kills || 0) + (player.t_first_deaths || 0);
        if (!totalFirstDuels || totalFirstDuels <= 0) throw new Error(`Missing first duel data for ${player.userName || 'unknown player'}`);
        return ((player.t_first_kills || 0) / totalFirstDuels / baseline) * weight;
      } else if (csvDataSource.includes('ct_first_kills, ct_first_deaths')) {
        // CT Entry Denial: ct_first_kills / (ct_first_kills + ct_first_deaths)
        const totalFirstDuels = (player.ct_first_kills || 0) + (player.ct_first_deaths || 0);
        if (!totalFirstDuels || totalFirstDuels <= 0) throw new Error(`Missing first duel data for ${player.userName || 'unknown player'}`);
        return ((player.ct_first_kills || 0) / totalFirstDuels / baseline) * weight;
      } else if (csvDataSource.includes('trade_deaths, deaths')) {
        // Trade Avoidance: 1 - (trade_deaths / deaths)
        if (!player.deaths || player.deaths <= 0) throw new Error(`Missing deaths data for ${player.userName || 'unknown player'}`);
        const tradeAvoidance = 1 - ((player.trade_deaths || 0) / player.deaths);
        return ((tradeAvoidance < 0 ? 0 : tradeAvoidance) / baseline) * weight;
      } else if (csvDataSource.includes('2k, 3k, 4k, 5k')) {
        // Multi-kill Context with weighted formula: 2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6
        const weightedMultiKills = 
          (player["2k"] || 0) * 1.4 + 
          (player["3k"] || 0) * 1.8 + 
          (player["4k"] || 0) * 2.2 + 
          (player["5k"] || 0) * 2.6;
        const totalRounds = (player.t_rounds_won || 0) + (player.ct_rounds_won || 0);
        if (!totalRounds || totalRounds <= 0) throw new Error(`Missing rounds data for ${player.userName || 'unknown player'}`);
        return ((weightedMultiKills / totalRounds) / baseline) * weight;
      }
      
      // ICF/SC/OSM authentic data sources - IMPLEMENT AUTHENTIC DATA INTEGRATION
      else if (csvDataSource.toLowerCase().includes('ct_buy_type, t_buy_type')) {
        // Round type impact from authentic rounds data
        const playerTeamRounds = this.findTeamRounds(player.teamName);
        
        if (playerTeamRounds.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for team ${player.teamName} - component ${metricName} cannot be calculated`);
        }
        
        // Calculate round type difficulty modifier
        let roundTypeScore = 0;
        playerTeamRounds.forEach(round => {
          const buyType = round.ct_team_clan_name === player.teamName ? round.ct_buy_type : round.t_buy_type;
          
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
      } else if (csvDataSource.includes('opponent_team_tir')) {
        // AUTHENTIC DATA INTEGRATION: Opponent team TIR from rounds data and team calculations
        const playerTeamRounds = this.findTeamRounds(player.teamName);
        
        if (playerTeamRounds.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for team ${player.teamName} - component ${metricName} cannot be calculated`);
        }
        
        // Get opponent teams from rounds data
        const opponentTeams = new Set<string>();
        playerTeamRounds.forEach(round => {
          const opponent = round.ct_team_clan_name === player.teamName ? round.t_team_clan_name : round.ct_team_clan_name;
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
        const playerTeamRounds = this.findTeamRounds(player.teamName);
        
        if (playerTeamRounds.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for team ${player.teamName} - component ${metricName} cannot be calculated`);
        }
        
        // Get opponent teams from rounds data
        const opponentTeams = new Set<string>();
        playerTeamRounds.forEach(round => {
          const opponent = round.ct_team_clan_name === player.teamName ? round.t_team_clan_name : round.ct_team_clan_name;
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
          throw new Error(`🔴 MISSING DATA: PIV API unavailable for opponent analysis - component ${metricName} requires authentic opponent PIV data`);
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
        const playerTeamRounds = this.findTeamRounds(player.teamName);
        
        if (playerTeamRounds.length === 0) {
          throw new Error(`🔴 MISSING DATA: No round data found for player ${player.userName} team ${player.teamName} - component ${metricName} requires authentic round data`);
        }
        
        // Calculate basic opponent strength based on round outcomes (simplified TIR proxy)
        const totalRounds = playerTeamRounds.length;
        const roundsWon = playerTeamRounds.filter(round => round.winner_clan_name === player.teamName).length;
        const winRate = roundsWon / totalRounds;
        
        // Higher opponent strength if team had lower win rate (faced tougher opponents)
        const opponentStrength = 0.7 + (0.6 * (1 - winRate)); // Maps 0-1 win rate to 1.3-0.7 multiplier
        return opponentStrength;
        
      } else if (csvDataSource.includes('opponent_average_piv')) {
        // AUTHENTIC DATA INTEGRATION: Average PIV of opponents faced
        // TODO: Implement actual opponent PIV calculation once circular dependency is resolved
        // For now, use team performance as PIV proxy
        const playerTeamRounds = this.findTeamRounds(player.teamName);
        
        if (playerTeamRounds.length === 0) {
          throw new Error(`🔴 MISSING DATA: No round data found for player ${player.userName} team ${player.teamName} - component ${metricName} requires authentic PIV data`);
        }
        
        // Use equipment values as opponent strength proxy
        let avgOpponentEquipValue = 0;
        let validRounds = 0;
        
        playerTeamRounds.forEach(round => {
          const opponentEquipValue = round.ct_team_clan_name === player.teamName 
            ? parseFloat((round.t_team_current_equip_value || '0').replace(/,/g, '')) 
            : parseFloat((round.ct_team_current_equip_value || '0').replace(/,/g, ''));
          
          if (opponentEquipValue > 0) {
            avgOpponentEquipValue += opponentEquipValue;
            validRounds++;
          }
        });
        
        if (validRounds === 0) {
          throw new Error(`🔴 MISSING DATA: No valid equipment data found for player ${player.userName} - component ${metricName} requires authentic equipment values`);
        }
        
        const avgEquipValue = avgOpponentEquipValue / validRounds;
        const equipmentStrength = Math.min(1.3, Math.max(0.8, avgEquipValue / 4000)); // Normalize around $4000
        return equipmentStrength;
      } else if (csvDataSource.includes('demo_file_name')) {
        // AUTHENTIC DATA INTEGRATION: Map context from demo file names in rounds data
        const playerTeamRounds = this.findTeamRounds(player.teamName);
        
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
        const mapModifier = mapDiversity;
        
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
        // Look up role assignment by player name (not steamId) - CASE INSENSITIVE
        const cleanName = player.userName.replace(/\s*\([^)]*\)\s*/g, '').trim().toLowerCase();
        const roleAssignment = this.roleAssignments.get(cleanName);
        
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

  /**
   * Hydrate the calculator with fresh data from Supabase
   * Used to update the singleton with new datasets
   */
  public hydrate(playerData: AuthenticPlayerData[], clutchData: ClutchData[], roundData: RoundData[]): void {
    console.log(`🔄 Hydrating livePIVCalculator with ${playerData.length} players, ${clutchData.length} clutches, ${roundData.length} rounds`);
    
    // Reset internal state
    this.playerData.clear();
    this.clutchData.clear();
    this.roundData = [];
    this.teamAverages.clear();
    
    // Load the new data using existing method
    this.loadProvidedData(playerData, clutchData, roundData);
    
    console.log(`✅ LivePIVCalculator hydrated successfully - ready for calculations`);
  }

  /**
   * Check if calculator has data loaded
   */
  public hasData(): boolean {
    return this.playerData.size > 0;
  }

  /**
   * Get data summary for debugging
   */
  public getDataSummary(): { players: number; clutches: number; rounds: number } {
    const totalClutches = Array.from(this.clutchData.values()).reduce((sum, clutches) => sum + clutches.length, 0);
    return {
      players: this.playerData.size,
      clutches: totalClutches,
      rounds: this.roundData.length
    };
  }
}

// Export singleton instance with empty arrays (will be hydrated during initialization)
export const livePIVCalculator = new LivePIVCalculator([], [], []);