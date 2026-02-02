// CSV dependencies removed - Supabase-first architecture only
import { PIVFormulaWeights, PIVComponent } from '@shared/pivWeightingTypes';
import { normalizeTeamName } from './roundAnalytics';
import { safeSteamId } from './steamIdUtils.js';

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
  t_assisted_flashes?: number;  // T-side flash assists from kill_stats table
  ct_assisted_flashes?: number; // CT-side flash assists from kill_stats table
  victim_blind_kills: number;
  blind_kills: number;
  
  // Weapon-specific kills
  pistol_kills: number;
  awp_kills: number;
  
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
  one_v_one_situation?: boolean; // True when clutch situation became 1v1 (regardless of starting opponents)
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
  file_id?: string; // Match file_id for linking to player_match_summary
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
  private opponent1v1Map: Map<string, Array<{outcome: number}>> = new Map(); // NEW: Track 1v1s from defender perspective
  private roundData: RoundData[] = [];
  private roleAssignments: Map<string, RoleAssignment> = new Map();
  private teamAverages: Map<string, { rcs: number; basicScore: number }> = new Map();
  private exactTotalRounds: Map<string, number> = new Map(); // Exact total rounds from matches table
  private teamSideRounds: Map<string, { tRounds: number; ctRounds: number }> = new Map(); // Exact T/CT rounds per team
  private roleLeagueAverages: Map<string, number> = new Map(); // League average BasicScore by role
  private playerFileIds: Map<string, Set<string>> = new Map(); // Player → file_ids for match-level round filtering
  
  // No default weightings - system must use provided weights or fail gracefully
  
  /**
   * Apply soft cap with diminishing returns for values above 1.0
   * Prevents RCS metrics from overwhelming BasicScore while preserving role differentiation
   * Formula: if ratio > 1.0: output = 1.0 + log(1 + (ratio - 1.0) * 0.5) * 0.7
   */
  private applySoftCap(ratio: number): number {
    if (ratio <= 1.0) {
      return ratio; // No change below baseline
    }
    // Diminishing returns above 1.0
    return 1.0 + Math.log(1 + (ratio - 1.0) * 0.5) * 0.7;
  }

  constructor(providedPlayerData: AuthenticPlayerData[], providedClutchData: ClutchData[], providedRoundData: RoundData[]) {
    console.log('🎯 LivePIVCalculator: Using Supabase-first data (no CSV fallbacks)');
    this.loadProvidedData(providedPlayerData, providedClutchData, providedRoundData);
    // Role assignments will be loaded on-demand after database initialization
  }

  /**
   * Helper function to match team names using normalizeTeamName for consistent matching
   * Uses the shared alias map from roundAnalytics.ts to handle team name variations
   */
  private findTeamRounds(teamName: string): RoundData[] {
    const normalizedPlayerTeam = normalizeTeamName(teamName);
    
    // If team name normalizes to null, return empty array
    if (!normalizedPlayerTeam) {
      return [];
    }
    
    // Match using normalized team names
    const teamRounds = this.roundData.filter(round => {
      const ctTeamNorm = normalizeTeamName(round.ct_team_clan_name || '');
      const tTeamNorm = normalizeTeamName(round.t_team_clan_name || '');
      return ctTeamNorm === normalizedPlayerTeam || tTeamNorm === normalizedPlayerTeam;
    });
    
    if (teamRounds.length > 0) {
      return teamRounds;
    }
    
    // Log available team names for debugging
    const availableTeams = new Set<string>();
    this.roundData.forEach(round => {
      const ctNorm = normalizeTeamName(round.ct_team_clan_name || '');
      const tNorm = normalizeTeamName(round.t_team_clan_name || '');
      if (ctNorm) availableTeams.add(ctNorm);
      if (tNorm) availableTeams.add(tNorm);
    });
    
    console.log(`🔴 TEAM MISMATCH: No rounds found for "${teamName}" (normalized: "${normalizedPlayerTeam}"). Available normalized teams:`, Array.from(availableTeams).slice(0, 10));
    return [];
  }

  /**
   * Set player → file_ids mapping for match-level round filtering
   * This must be called before PIV calculations to enable findPlayerRounds
   */
  setPlayerFileIds(playerFileIds: Map<string, Set<string>>): void {
    this.playerFileIds = playerFileIds;
    console.log(`🎯 Loaded player file_ids for ${playerFileIds.size} players (for match-level round filtering)`);
  }

  /**
   * Find rounds from matches the player actually participated in
   * Uses player_match_summary.file_id to filter rounds to only those from matches
   * where this specific player appeared
   * 
   * This replaces findTeamRounds() for accurate historical team data
   */
  private findPlayerRounds(steamId: string): RoundData[] {
    // Normalize steamId to ensure consistent lookup (handles BigInt/string inconsistencies)
    const normalizedSteamId = safeSteamId(steamId);
    const playerFiles = this.playerFileIds.get(normalizedSteamId);
    
    if (!playerFiles || playerFiles.size === 0) {
      // Don't log warning - fallback to team-based filtering will handle it
      return [];
    }
    
    // Filter rounds to only those from matches this player participated in
    const playerRounds = this.roundData.filter(round => {
      const roundFileId = round.file_id;
      return roundFileId && playerFiles.has(roundFileId);
    });
    
    if (playerRounds.length === 0) {
      console.log(`⚠️ No rounds matched for player ${steamId} (has ${playerFiles.size} file_ids, but no matching rounds)`);
    }
    
    return playerRounds;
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
    
    // Calculate exact total rounds per player from roundData
    this.calculatePlayerTotalRoundsFromRoundData();
    
    console.log(`📊 Loaded ${this.playerData.size} player records, ${this.getTotalClutchCount()} clutch situations, and ${this.roundData.length} rounds`);
  }

  /**
   * Load clutch data from provided array (used by adapter)
   * Also builds opponent perspective for 1v1 clutches
   */
  private loadClutchData(clutchData: ClutchData[]) {
    this.clutchData.clear();
    this.opponent1v1Map.clear();
    
    let opponent1v1Count = 0;
    let total1v1Situations = 0;
    let missingOpponentSteamId = 0;
    
    for (const clutch of clutchData) {
      const steamId = clutch.clutcher_steamid;
      if (!this.clutchData.has(steamId)) {
        this.clutchData.set(steamId, []);
      }
      this.clutchData.get(steamId)?.push(clutch);
      
      // Track 1v1 situations for debugging
      if (clutch.one_v_one_situation === true) {
        total1v1Situations++;
        if (!clutch.opponent_steamid) {
          missingOpponentSteamId++;
        }
      }
      
      // Build opponent perspective for 1v1 clutches
      if (clutch.one_v_one_situation === true && clutch.opponent_steamid) {
        const opponentId = clutch.opponent_steamid;
        
        if (!this.opponent1v1Map.has(opponentId)) {
          this.opponent1v1Map.set(opponentId, []);
        }
        
        // Opponent's outcome is INVERSE of clutcher's outcome
        // If clutcher won (1), opponent lost (0)
        // If clutcher lost (0), opponent won (1)
        const opponentOutcome = clutch.clutch_outcome === 1 ? 0 : 1;
        
        this.opponent1v1Map.get(opponentId)?.push({ outcome: opponentOutcome });
        opponent1v1Count++;
      }
    }
    
    console.log(`📊 1v1 Clutch Data: Total=${total1v1Situations}, With opponent_steamid=${opponent1v1Count}, Missing opponent_steamid=${missingOpponentSteamId}`);
    if (opponent1v1Count > 0) {
      console.log(`🎯 Built opponent perspective for ${opponent1v1Count} 1v1 clutches`);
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
   * Calculate total rounds per player from roundData
   * This uses the already-loaded roundData to count how many rounds each player participated in
   * by matching their team name to rounds where that team was playing
   * Also calculates exact T-side and CT-side rounds per team for accurate per-round normalization
   */
  private calculatePlayerTotalRoundsFromRoundData(): void {
    console.log('🔄 Calculating total rounds per player from roundData (with side-specific tracking)...');
    
    // Build a map of team name -> total rounds for that team
    const teamRoundCounts = new Map<string, number>();
    
    // NEW: Build a map of team name -> {tRounds, ctRounds} for side-specific tracking
    this.teamSideRounds.clear();
    
    for (const round of this.roundData) {
      // Count rounds for CT team (this team played CT-side for this round)
      if (round.ct_team_clan_name) {
        const currentCount = teamRoundCounts.get(round.ct_team_clan_name) || 0;
        teamRoundCounts.set(round.ct_team_clan_name, currentCount + 1);
        
        // Track CT-side rounds for this team
        const sideRounds = this.teamSideRounds.get(round.ct_team_clan_name) || { tRounds: 0, ctRounds: 0 };
        sideRounds.ctRounds++;
        this.teamSideRounds.set(round.ct_team_clan_name, sideRounds);
      }
      // Count rounds for T team (this team played T-side for this round)
      if (round.t_team_clan_name) {
        const currentCount = teamRoundCounts.get(round.t_team_clan_name) || 0;
        teamRoundCounts.set(round.t_team_clan_name, currentCount + 1);
        
        // Track T-side rounds for this team
        const sideRounds = this.teamSideRounds.get(round.t_team_clan_name) || { tRounds: 0, ctRounds: 0 };
        sideRounds.tRounds++;
        this.teamSideRounds.set(round.t_team_clan_name, sideRounds);
      }
    }
    
    console.log(`📊 Calculated round counts for ${teamRoundCounts.size} teams from ${this.roundData.length} rounds`);
    console.log(`📊 Side-specific rounds tracked for ${this.teamSideRounds.size} teams`);
    
    // Log sample side-specific data for verification
    let sampleTeamCount = 0;
    for (const [teamName, sideRounds] of this.teamSideRounds) {
      if (sampleTeamCount < 3) {
        console.log(`   ${teamName}: T-side=${sideRounds.tRounds}, CT-side=${sideRounds.ctRounds}, Total=${sideRounds.tRounds + sideRounds.ctRounds}`);
        sampleTeamCount++;
      }
    }
    
    // Assign total rounds to each player based on their team (divided by 5 for per-player share)
    // CS2 teams have exactly 5 players, so each player's rounds = team rounds / 5
    let playersWithRounds = 0;
    let sampleCount = 0;
    
    for (const [steamId, player] of this.playerData) {
      const teamRounds = teamRoundCounts.get(player.teamName) || 0;
      
      if (teamRounds > 0) {
        // Per-player rounds = team rounds / 5 (authentic CS2 roster size)
        const playerRounds = Math.round(teamRounds / 5);
        this.exactTotalRounds.set(steamId, playerRounds);
        playersWithRounds++;
        
        // Log sample comparisons
        if (sampleCount < 5) {
          console.log(`   ${player.userName} (${player.teamName}): teamRounds=${teamRounds}, playerShare=${playerRounds}`);
          sampleCount++;
        }
      }
    }
    
    console.log(`✅ Assigned per-player rounds (team÷5) to ${playersWithRounds}/${this.playerData.size} players from roundData`);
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

  /**
   * Calculate league average BasicScore BY ROLE for Score-Context comparison
   * This replaces team average comparison to avoid punishing elite team players
   */
  private calculateRoleLeagueAverages() {
    const roleStats = new Map<string, { totalScore: number; count: number }>();
    
    // Calculate average BasicScore for each role (T-side roles)
    for (const player of Array.from(this.playerData.values())) {
      const roleAssignment = this.roleAssignments.get(player.steamId);
      const tRole = roleAssignment?.tRole || 'Unknown';
      
      if (tRole === 'Unknown') continue;
      
      if (!roleStats.has(tRole)) {
        roleStats.set(tRole, { totalScore: 0, count: 0 });
      }
      
      // Calculate simplified BasicScore for this player
      const avgADR = (player.adr_t_side + player.adr_ct_side) / 2;
      const avgKAST = (player.kast_t_side + player.kast_ct_side) / 2;
      const simpleScore = (avgADR / 72) + (avgKAST / 0.72) + (player.kd / 0.92);
      
      roleStats.get(tRole)!.totalScore += simpleScore;
      roleStats.get(tRole)!.count += 1;
    }
    
    // Store role averages
    for (const [role, stats] of Array.from(roleStats.entries())) {
      if (stats.count > 0) {
        const avgScore = stats.totalScore / stats.count;
        this.roleLeagueAverages.set(role, avgScore);
        console.log(`🎯 Role league average for ${role}: ${avgScore.toFixed(3)} (n=${stats.count})`);
      }
    }
  }

  public async loadRoleAssignments() {
    try {
      // Clear existing cache first to ensure fresh data
      this.roleAssignments.clear();
      
      // Load role data from Supabase managed_players
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const roleData = await supabaseDataLoader.loadManagedPlayers();
      
      for (const player of roleData) {
        // Use steamId as key for reliable matching (no name variations/collisions)
        const steamId = (player.steamId || '').trim();
        if (steamId) {
          this.roleAssignments.set(steamId, {
            steamId: player.steamId || '',
            tRole: player.tRole,
            ctRole: player.ctRole,
            igl: player.igl
          });
        }
      }
      
      console.log(`🎯 Loaded ${this.roleAssignments.size} role assignments by steamId`);
    } catch (error) {
      console.error('Failed to load role assignments from Supabase:', error);
      throw error; // No fallback - data should be in Supabase
    }
  }

  /**
   * Load exact total rounds per player from matches table via player_match_summary
   * This tracks ALL teams a player has ever been on via steam_id linking,
   * providing accurate round counts for death impact normalization and sample confidence
   */
  public async loadExactTotalRounds(eventFilter?: string): Promise<void> {
    try {
      console.log('🎯 Loading exact total rounds via player_match_summary.file_id linking...');
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const exactRounds = await supabaseDataLoader.loadPlayerTotalRounds(eventFilter);
      
      // Merge with existing exactTotalRounds (overwrite with Supabase data)
      let abnormalCount = 0;
      exactRounds.forEach((rounds, steamId) => {
        this.exactTotalRounds.set(steamId, rounds);
        
        // Sanity check: warn if rounds > 2000 (pro players typically play 500-1500 rounds in a dataset)
        if (rounds > 2000) {
          abnormalCount++;
        }
      });
      
      console.log(`✅ Loaded exact total rounds for ${exactRounds.size} players (via file_id linking)`);
      
      if (abnormalCount > 0) {
        console.warn(`⚠️ SANITY CHECK: ${abnormalCount} players have >2000 rounds - verify data integrity`);
      }
      
      // Log comparison for verification
      let sampleCount = 0;
      this.playerData.forEach((player, steamId) => {
        if (sampleCount < 3) {
          const exactRoundsValue = this.exactTotalRounds.get(steamId) || 0;
          const estimatedRounds = Math.max(((player.t_rounds_won || 0) + (player.ct_rounds_won || 0)) * 2, player.deaths || 0);
          console.log(`   ${player.userName}: exact=${exactRoundsValue} vs estimated=${estimatedRounds}`);
          sampleCount++;
        }
      });
    } catch (error) {
      console.error('⚠️ Failed to load exact total rounds from Supabase:', error);
      // Fallback to roundData-based calculation already done in constructor
    }
  }

  /**
   * Get exact total rounds for a player, with fallback for edge cases
   * Returns { rounds: number, isEstimated: boolean } to track data quality
   * 
   * Primary source: Team rounds ÷ 5 (authentic CS2 roster size)
   * Fallback: Player's own rounds (roundsWon × 2) for substitution/partial roster cases
   * 
   * Substitution detection: If player's share (team÷5) is >> their actual rounds won,
   * they likely only played part of the team's matches (mid-season sub, benched, etc.)
   */
  public getPlayerTotalRoundsWithQuality(steamId: string, player: AuthenticPlayerData): { rounds: number; isEstimated: boolean } {
    // Calculate player's rounds from their own stats (for substitution detection)
    const roundsWon = (player.t_rounds_won || 0) + (player.ct_rounds_won || 0);
    const playerOwnRounds = Math.max(roundsWon * 2, player.deaths || 0, 20); // Minimum 20 rounds
    
    // Check team-based rounds (already divided by 5 in calculatePlayerTotalRoundsFromRoundData)
    const teamShareRounds = this.exactTotalRounds.get(steamId);
    
    if (teamShareRounds && teamShareRounds > 0) {
      // SUBSTITUTION CHECK: If team share is much higher than player's own stats,
      // player likely only played part of the team's matches (substitution case).
      // Use their own data instead of team share to avoid inflating their sample size.
      const ratio = teamShareRounds / Math.max(playerOwnRounds, 1);
      
      if (ratio > 2.5) {
        // Player was likely a substitute - didn't play all team matches
        // Their own rounds data is more accurate than team share
        console.warn(`⚠️ PARTIAL ROSTER: ${player.userName} teamShare=${teamShareRounds} >> ownRounds=${playerOwnRounds} (ratio=${ratio.toFixed(1)}x). Using player data.`);
        return { rounds: playerOwnRounds, isEstimated: true };
      }
      
      return { rounds: teamShareRounds, isEstimated: false };
    }
    
    // No team data available - use player's own stats
    return { rounds: playerOwnRounds, isEstimated: true };
  }

  /**
   * Get exact total rounds for a player, with fallback to estimation
   * Legacy method for backwards compatibility
   */
  public getPlayerTotalRounds(steamId: string, player: AuthenticPlayerData): number {
    return this.getPlayerTotalRoundsWithQuality(steamId, player).rounds;
  }

  /**
   * Get raw exact total rounds for a player from the exactTotalRounds map
   * Returns 0 if not found - no fallback calculation
   */
  public getPlayerExactRounds(steamId: string): number {
    return this.exactTotalRounds.get(steamId) || 0;
  }

  /**
   * Get exact rounds for a specific side (T or CT) using roundData tracking
   * Uses accurate side-specific round counts from teamSideRounds map, divided by 5 for per-player share
   * Falls back to 50/50 split only when team data is missing
   */
  public getPlayerSideRounds(steamId: string, player: AuthenticPlayerData, side: 't' | 'ct'): number {
    // First try exact side-specific rounds from roundData
    const teamSideData = this.teamSideRounds.get(player.teamName);
    if (teamSideData) {
      const teamSideRounds = side === 't' ? teamSideData.tRounds : teamSideData.ctRounds;
      if (teamSideRounds > 0) {
        // Per-player rounds = team side rounds / 5 (authentic CS2 roster size)
        return Math.round(teamSideRounds / 5);
      }
    }
    
    // Fallback: Use 50/50 split of total rounds if team data not available
    const totalRounds = this.getPlayerTotalRounds(steamId, player);
    return Math.max(totalRounds / 2, 10);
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
   * Applies logarithmic damping for players with < 150 authentic rounds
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
    
    // Apply ICF multiplier from formula weights - use authoritative source
    const { pivFormulaWeights } = await import('../shared/pivWeightings.js');
    const icfMultiplier = customWeights?.icfMultiplier ?? pivFormulaWeights.icfMultiplier;
    let finalICF = icfValue * icfMultiplier;
    
    // LOGARITHMIC DAMPING: Apply damping for players with insufficient sample size
    // This prevents low-round players from having inflated ICF values
    const MINIMUM_ROUNDS_THRESHOLD = 150;
    const { rounds: totalRounds, isEstimated } = this.getPlayerTotalRoundsWithQuality(player.steamId, player);
    
    if (totalRounds < MINIMUM_ROUNDS_THRESHOLD) {
      // Logarithmic damping: scale ICF down based on how far below threshold
      // At 150 rounds: damping = 1.0 (no effect)
      // At 75 rounds: damping ≈ 0.77
      // At 30 rounds: damping ≈ 0.54
      // At 10 rounds: damping ≈ 0.33
      const dampingFactor = Math.log(1 + totalRounds) / Math.log(1 + MINIMUM_ROUNDS_THRESHOLD);
      const undampedICF = finalICF;
      finalICF = 1.0 + (finalICF - 1.0) * dampingFactor; // Dampen only the bonus above 1.0
      
      console.log(`📉 ICF DAMPING: ${player.userName} has ${totalRounds} rounds (${isEstimated ? 'ESTIMATED' : 'exact'}), damping=${dampingFactor.toFixed(3)}, ICF ${undampedICF.toFixed(3)} → ${finalICF.toFixed(3)}`);
    }
    
    if (player.userName === 'donk') {
      console.log(`🔍 DONK ICF CALC: icfValue=${icfValue}, icfMultiplier=${icfMultiplier}, totalRounds=${totalRounds}, finalICF=${finalICF}`);
      console.log(`🔍 DONK customWeights:`, JSON.stringify(customWeights));
    }
    
    return finalICF;
  }

  /**
   * Calculate SC (Situational Context) using componentWeights system  
   * Returns a MULTIPLICATIVE scaler instead of additive boost
   * For thin samples (< 150 rounds), SC acts as a confidence penalty (< 1.0)
   * For sufficient samples (>= 150 rounds), SC provides modest boost (up to ~1.15)
   */
  private async calculateSC(player: AuthenticPlayerData, componentWeights?: Record<string, PIVComponent>, customWeights?: PIVFormulaWeights): Promise<number> {
    if (!componentWeights) {
      throw new Error('🔴 SYNTHETIC DATA BLOCKED: SC requires componentWeights, cannot use hardcoded values');
    }
    
    const scComponents = Object.values(componentWeights).filter(comp => comp.component === 'SC');
    
    if (scComponents.length === 0) {
      throw new Error('🔴 MISSING DATA: No SC components found in weightings configuration');
    }
    
    let scValue = 0.0; // Component scores start at 0
    
    for (const comp of scComponents) {
      scValue += await this.calculateComponentValue(player, comp);
    }
    
    // Apply SC additive multiplier from formula weights - use authoritative source
    const { pivFormulaWeights } = await import('../shared/pivWeightings.js');
    const scAdditive = customWeights?.scAdditive ?? pivFormulaWeights.scAdditive;
    const rawSC = scValue * scAdditive;
    
    // MULTIPLICATIVE SCALER: SC is a confidence-based multiplier
    // For low samples: SC < 1.0 (penalty)
    // For sufficient samples: SC >= 1.0 (neutral to small bonus)
    const MINIMUM_ROUNDS_THRESHOLD = 150;
    const CONFIDENT_ROUNDS_THRESHOLD = 300; // Full confidence at 300+ rounds
    const { rounds: totalRounds, isEstimated } = this.getPlayerTotalRoundsWithQuality(player.steamId, player);
    
    let finalSC: number;
    if (totalRounds >= CONFIDENT_ROUNDS_THRESHOLD) {
      // High confidence: small bonus based on rawSC
      // Max ~10% boost for high-sample players with good situational context
      finalSC = 1.0 + (rawSC * 0.15);
    } else if (totalRounds >= MINIMUM_ROUNDS_THRESHOLD) {
      // Medium confidence: neutral to small bonus
      // Linear interpolation from 0.95 to 1.0 base, plus partial rawSC bonus
      const confidenceFactor = (totalRounds - MINIMUM_ROUNDS_THRESHOLD) / (CONFIDENT_ROUNDS_THRESHOLD - MINIMUM_ROUNDS_THRESHOLD);
      const baseMultiplier = 0.95 + (0.05 * confidenceFactor);
      finalSC = baseMultiplier + (rawSC * 0.10 * confidenceFactor);
    } else {
      // Low confidence: SC becomes a PENALTY (< 1.0)
      // At 150 rounds: multiplier = 0.95
      // At 75 rounds: multiplier ≈ 0.80
      // At 30 rounds: multiplier ≈ 0.65
      // At 10 rounds: multiplier ≈ 0.50
      const samplePenalty = Math.log(1 + totalRounds) / Math.log(1 + MINIMUM_ROUNDS_THRESHOLD);
      finalSC = 0.50 + (0.45 * samplePenalty); // Range: 0.50 to 0.95
    }
    
    if (totalRounds < MINIMUM_ROUNDS_THRESHOLD) {
      console.log(`📉 SC PENALTY: ${player.userName} has ${totalRounds} rounds (${isEstimated ? 'ESTIMATED' : 'exact'}), SC multiplier=${finalSC.toFixed(3)} (rawSC=${rawSC.toFixed(3)})`);
    }
    
    if (player.userName === 'donk') {
      console.log(`🔍 DONK SC CALC: scValue=${scValue}, scAdditive=${scAdditive}, rawSC=${rawSC}, totalRounds=${totalRounds}, finalSC=${finalSC}`);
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
    
    const stage1Results = new Map<string, any>();
    
    const missingRoles = [];
    const outlierNames = ['kl1m', 'chr1zN', 'controlez', 'gr1ks', 'hypex', 'b1st'];
    
    // Debug: Log all player names to find outliers
    const allPlayerNames = Array.from(this.playerData.values()).map(p => p.userName);
    console.log(`🔎 STAGE1-DEBUG: playerData has ${this.playerData.size} players`);
    console.log(`🔎 STAGE1-DEBUG: Looking for outliers in: ${allPlayerNames.filter(n => outlierNames.some(o => n?.toLowerCase().includes(o.toLowerCase()))).join(', ') || 'NONE FOUND'}`);
    
    for (const mapKey of Array.from(this.playerData.keys())) {
      const player = this.playerData.get(mapKey)!;
      
      // Log outlier tracking
      if (outlierNames.some(n => player.userName?.toLowerCase().includes(n.toLowerCase()))) {
        console.log(`🔎 STAGE1-ENTRY: Found ${player.userName} in playerData (mapKey=${mapKey}, steamId=${player.steamId})`);
      }
      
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
    
    // STAGE 3: Calculate authentic OSM using Stage 2 TIR values with component weights
    console.log('🚀 STAGE 3: Calculating authentic OSM using team TIR and component weights');
    const authenticOSMValues = await this.calculateAuthenticOSM(stage1Results, teamTIRValues, componentWeights);
    console.log(`✅ STAGE 3 Complete: ${authenticOSMValues.size} OSM values calculated`);
    
    // OSM DEBUG: Logged earlier in Stage 3 and in final summary below
    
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
      
      // DEBUG: Log team and OSM for fnatic players at Stage 4 (where it can be captured)
      if (player.userName === 'blameF' || player.teamName?.toLowerCase() === 'fnatic') {
        console.log(`🔴 FNATIC STAGE4 DEBUG: ${player.userName} team="${player.teamName}" OSM=${authenticOSM.toFixed(4)}`);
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
        
        // Convert AuthenticPlayerData (snake_case) to PlayerRawStats (camelCase) for frontend
        const rawStats = {
          steamId: player.steamId,
          userName: player.userName,
          teamName: player.teamName,
          kills: player.kills,
          deaths: player.deaths,
          assists: player.assists,
          kd: player.kd,
          totalRoundsWon: player.total_rounds_won,
          tRoundsWon: player.t_rounds_won,
          ctRoundsWon: player.ct_rounds_won,
          tFirstKills: player.t_first_kills,
          ctFirstKills: player.ct_first_kills,
          tFirstDeaths: player.t_first_deaths,
          ctFirstDeaths: player.ct_first_deaths,
          assistedFlashes: player.assisted_flashes,
          victimBlindKills: player.victim_blind_kills || 0,
          blindKills: player.blind_kills || 0,
          flashesThrown: player.flashes_thrown,
          tFlashesThrown: player.t_flashes_thrown || 0,
          ctFlashesThrown: player.ct_flashes_thrown || 0,
          heThrown: 0,
          tHeThrown: 0,
          ctHeThrown: 0,
          infernosThrown: 0,
          tInfernosThrown: 0,
          ctInfernosThrown: 0,
          smokesThrown: 0,
          tSmokesThrown: 0,
          ctSmokesThrown: 0,
          totalUtilityThrown: 0,
          totalUtilDmg: player.total_util_dmg || 0,
          tradeKills: player.trade_kills || 0,
          tradeDeaths: player.trade_deaths || 0,
          awpKills: player.awp_kills || 0,
          adrTSide: player.adr_t_side,
          adrCtSide: player.adr_ct_side,
          kastTSide: player.kast_t_side,
          kastCtSide: player.kast_ct_side,
          "2k": player["2k"] || 0,
          "3k": player["3k"] || 0,
          "4k": player["4k"] || 0,
          "5k": player["5k"] || 0
        };
        
        // Log outliers with high PIV to trace calculation
        const outlierNames = ['kl1m', 'chr1zN', 'controlez', 'b1st', 'gr1ks', 'hypex'];
        if (outlierNames.some(n => player.userName?.toLowerCase().includes(n.toLowerCase())) || finalPIVData.overall > 4.0) {
          console.log(`🔥 STAGE4-FINAL ${player.userName}: PIV=${finalPIVData.overall.toFixed(3)}, OSM=${authenticOSM.toFixed(3)}, tRounds=${player.t_rounds_won}, ctRounds=${player.ct_rounds_won}`);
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
          rawStats: rawStats as any,
          primaryMetric,
          // Include metrics for API response visibility
          metrics: {
            osm: authenticOSM,
            icf: finalPIVData.icf || 0,
            sc: finalPIVData.sc || 0,
            rcs: finalPIVData.rcs || 0,
            basicScore: finalPIVData.basicScore || 0
          }
        });
        
      } catch (error) {
        throw new Error(`Stage 4 failed for ${player.userName}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    
    console.log(`🎯 4-STAGE CALCULATION COMPLETE: ${finalResults.length} players with authentic OSM`);
    
    // CRITICAL DEBUG: Log fnatic/NIP/Vitality OSM values to verify fallback behavior
    const debugTeamPlayers = finalResults.filter(p => {
      const team = p.team?.toLowerCase() || '';
      return team.includes('fnatic') || team.includes('nip') || team === 'ninjas in pyjamas';
    });
    console.log(`\n🚨 OSM DEBUG (fnatic/NIP): Found ${debugTeamPlayers.length} players`);
    for (const p of debugTeamPlayers.slice(0, 10)) {
      console.log(`   🔍 ${p.name} (${p.team}): OSM=${p.metrics?.osm?.toFixed(3) || 'N/A'}, PIV=${p.piv?.toFixed(3) || 'N/A'}`);
    }
    
    // Log all players with PIV > 3.0 for debugging - include round data
    const highPIVPlayers = finalResults.filter(p => p.piv > 3.0);
    if (highPIVPlayers.length > 0) {
      console.log(`🚨 HIGH PIV PLAYERS (>3.0): ${highPIVPlayers.map(p => `${p.name}=${p.piv.toFixed(2)}`).join(', ')}`);
      
      // For each high PIV player, log their round data
      for (const player of highPIVPlayers) {
        const rawStats = player.rawStats as any;
        const tRoundsWon = rawStats?.tRoundsWon || rawStats?.t_rounds_won || 0;
        const ctRoundsWon = rawStats?.ctRoundsWon || rawStats?.ct_rounds_won || 0;
        const totalRounds = tRoundsWon + ctRoundsWon;
        const exactRounds = this.exactTotalRounds.get(player.id);
        console.log(`   🔬 ${player.name}: rawStats.tRoundsWon=${tRoundsWon}, ctRoundsWon=${ctRoundsWon}, totalRounds=${totalRounds}, exactRounds=${exactRounds || 'NOT_FOUND'}`);
      }
    }
    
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
    teamTIRValues: Record<string, number>,
    componentWeights: Record<string, PIVComponent>
  ): Promise<Map<string, number>> {
    console.log(`🚨🚨🚨 STAGE 3 START: calculateAuthenticOSM called with ${stage1Results.size} players, ${Object.keys(teamTIRValues).length} teams`);
    const authenticOSMValues = new Map<string, number>();
    
    // Calculate tournament averages - filter out NaN values
    const allTIRValues = Object.values(teamTIRValues).filter(v => !isNaN(v) && isFinite(v));
    const avgTournamentTIR = allTIRValues.length > 0 
      ? allTIRValues.reduce((sum, tir) => sum + tir, 0) / allTIRValues.length 
      : 1.0;
    
    const allPIVValues = Array.from(stage1Results.values())
      .map(data => data.pivData.overall)
      .filter(v => !isNaN(v) && isFinite(v));
    const avgTournamentPIV = allPIVValues.length > 0 
      ? allPIVValues.reduce((sum, piv) => sum + piv, 0) / allPIVValues.length 
      : 1.0;
    
    // Debug: Count NaN values
    const nanTIRCount = Object.values(teamTIRValues).filter(v => isNaN(v) || !isFinite(v)).length;
    const nanPIVCount = Array.from(stage1Results.values()).filter(data => isNaN(data.pivData.overall) || !isFinite(data.pivData.overall)).length;
    if (nanTIRCount > 0 || nanPIVCount > 0) {
      console.warn(`⚠️ Stage 3: Found ${nanTIRCount} NaN TIR values, ${nanPIVCount} NaN PIV values - these were excluded from averages`);
      // Log sample NaN players for debugging
      const nanPlayers = Array.from(stage1Results.entries())
        .filter(([_, data]) => isNaN(data.pivData.overall) || !isFinite(data.pivData.overall))
        .slice(0, 3)
        .map(([steamId, data]) => data.player.userName);
      if (nanPlayers.length > 0) {
        console.warn(`⚠️ Stage 3: Sample players with NaN PIV: ${nanPlayers.join(', ')}`);
      }
    }
    
    // Build actual opponent map from roundData WITH ROUND COUNTS for weighted averaging
    const teamOpponentsMapWithCounts = this.buildTeamOpponentsMapWithRoundCounts();
    
    // Create normalized TIR lookup for consistent matching
    const normalizedTIRValues = new Map<string, number>();
    for (const [team, tir] of Object.entries(teamTIRValues)) {
      const normalizedName = normalizeTeamName(team);
      // Skip null/empty normalized names
      if (normalizedName) {
        normalizedTIRValues.set(normalizedName, tir);
      }
    }
    console.log(`📊 Stage 3: Created normalized TIR lookup for ${normalizedTIRValues.size} teams (avg TIR: ${avgTournamentTIR.toFixed(3)}, avg PIV: ${avgTournamentPIV.toFixed(3)})`);
    console.log(`📊 Stage 3: Sample normalized TIR values: ${Array.from(normalizedTIRValues.entries()).slice(0, 5).map(([k, v]) => `${k}=${v.toFixed(2)}`).join(', ')}`);
    console.log(`📊 Stage 3: Sample opponent map teams: ${Array.from(teamOpponentsMapWithCounts.keys()).slice(0, 5).join(', ')}`);
    
    // Verify we can match opponent teams to TIR values
    const matchedTeams = new Set<string>();
    for (const team of teamOpponentsMapWithCounts.keys()) {
      if (normalizedTIRValues.has(team)) {
        matchedTeams.add(team);
      }
    }
    console.log(`📊 Stage 3: ${matchedTeams.size}/${teamOpponentsMapWithCounts.size} opponent map teams have TIR values`);
    
    // Debug: Log opponent details for key teams
    const debugTeams = ['team spirit', 'hotu', 'nip', 'vitality', 'fnatic', 'astralis'];
    
    // Calculate OSM for each player based on actual opponents faced
    for (const [steamId, data] of Array.from(stage1Results)) {
      const playerTeamRaw = data.player.teamName;
      const playerTeam = normalizeTeamName(playerTeamRaw); // Normalize for lookup (can be null)
      const playerName = data.player.userName;
      
      // If player team is null/empty, use neutral OSM=1.0
      if (!playerTeam) {
        console.warn(`⚠️ Null team for ${playerName} (${steamId}) - using neutral OSM=1.0`);
        authenticOSMValues.set(steamId, 1.0);
        continue;
      }
      
      // Get actual opponent teams from match data WITH ROUND COUNTS (already normalized)
      const actualOpponentsWithCounts = teamOpponentsMapWithCounts.get(playerTeam) || new Map<string, number>();
      const allOpponents = Array.from(actualOpponentsWithCounts.keys());
      const opponentTeams = allOpponents.filter(team => normalizedTIRValues.has(team));
      
      // Debug logging for key teams (first player only)
      if (debugTeams.some(t => playerTeam.toLowerCase().includes(t)) && 
          Array.from(stage1Results.values()).filter(d => normalizeTeamName(d.player.teamName) === playerTeam)[0]?.player.steamId === steamId) {
        const unmatchedOpponents = allOpponents.filter(team => !normalizedTIRValues.has(team));
        const totalRounds = Array.from(actualOpponentsWithCounts.values()).reduce((a, b) => a + b, 0);
        console.log(`🔍 OSM DEBUG [${playerTeam}]: All opponents=${allOpponents.length}, Matched=${opponentTeams.length}, Unmatched=${unmatchedOpponents.length}, TotalRounds=${totalRounds}`);
        console.log(`   Matched: ${opponentTeams.slice(0, 5).join(', ')}${opponentTeams.length > 5 ? '...' : ''}`);
        console.log(`   Unmatched: ${unmatchedOpponents.slice(0, 5).join(', ')}${unmatchedOpponents.length > 5 ? '...' : ''}`);
      }
      
      if (opponentTeams.length === 0) {
        // Team has no opponents in roundData - use neutral OSM=1.0
        authenticOSMValues.set(steamId, 1.0);
        continue;
      }
      
      // ROUND-WEIGHTED avgOpponentTIR: Weight each opponent's TIR by rounds played against them
      // This ensures 127 rounds vs Tyloo has more impact than 2 rounds vs Vitality
      let weightedTIRSum = 0;
      let totalRoundsWithTIR = 0;
      for (const team of opponentTeams) {
        const tir = normalizedTIRValues.get(team) || 0;
        const rounds = actualOpponentsWithCounts.get(team) || 0;
        if (!isNaN(tir) && isFinite(tir) && tir > 0 && rounds > 0) {
          weightedTIRSum += tir * rounds;
          totalRoundsWithTIR += rounds;
        }
      }
      const avgOpponentTIR = totalRoundsWithTIR > 0
        ? weightedTIRSum / totalRoundsWithTIR
        : avgTournamentTIR; // Fallback to tournament average if no valid TIR values
      
      // OSM FORMULA (January 2026 v5): SIMPLE OPPONENT-QUALITY-BASED
      //
      // First principles approach: OSM should only measure opponent quality, not team relativity.
      // If two players face the same opponents, they should get the same OSM regardless of
      // their own team's strength. The player's team quality is already reflected in their stats.
      //
      // Formula: OSM = 0.80 + 0.40 × opponentStrength
      // Range: 0.80 (weakest opponents) to 1.20 (strongest opponents)
      
      // Find max TIR for normalization
      const allTIRValuesForMax = Array.from(normalizedTIRValues.values()).filter(v => !isNaN(v) && isFinite(v) && v > 0);
      const maxTIR = Math.max(...allTIRValuesForMax, 1); // Prevent division by zero
      
      // Normalize opponent strength to 0-1 range
      const opponentStrength = avgOpponentTIR / maxTIR;
      
      // Simple opponent-quality-based OSM
      const rawOSM = 0.80 + (0.40 * opponentStrength);
      
      // Clamp to reasonable range [0.80, 1.20]
      const clampedOSM = Math.max(0.80, Math.min(1.20, rawOSM));
      
      // Detailed logging for key teams
      if (debugTeams.some(t => playerTeam.toLowerCase().includes(t)) && 
          Array.from(stage1Results.values()).filter(d => normalizeTeamName(d.player.teamName) === playerTeam)[0]?.player.steamId === steamId) {
        console.log(`📊 OSM CALC [${playerTeam}]: avgOppTIR=${avgOpponentTIR.toFixed(2)}, maxTIR=${maxTIR.toFixed(2)}, oppStr=${opponentStrength.toFixed(3)}`);
        console.log(`📊 OSM CALC [${playerTeam}]: rawOSM=${rawOSM.toFixed(3)} → clamped=${clampedOSM.toFixed(3)}`);
      }
      
      // COMPREHENSIVE DEBUG for Astralis and Vitality - trace every calculation step
      const isAstralisOrVitality = playerTeam === 'astralis' || playerTeam === 'team vitality' || playerTeam === 'vitality';
      if (isAstralisOrVitality) {
        const firstPlayerForTeam = Array.from(stage1Results.values())
          .filter(d => normalizeTeamName(d.player.teamName) === playerTeam)[0]?.player.steamId === steamId;
        
        if (firstPlayerForTeam) {
          console.log(`\n${'='.repeat(80)}`);
          console.log(`🔬 DETAILED OSM TRACE: ${playerTeam.toUpperCase()} (ROUND-WEIGHTED)`);
          console.log(`${'='.repeat(80)}`);
          
          // Step 1: Show raw opponent list with round counts
          console.log(`📋 STEP 1 - Opponents from roundData (${allOpponents.length} unique):`);
          const sortedOpps = Array.from(actualOpponentsWithCounts.entries()).sort((a, b) => b[1] - a[1]);
          for (const [opp, rounds] of sortedOpps.slice(0, 10)) {
            const tir = normalizedTIRValues.get(opp);
            console.log(`   ${opp}: ${rounds} rounds, TIR=${tir?.toFixed(2) || 'NO MATCH'}`);
          }
          if (sortedOpps.length > 10) {
            console.log(`   ... and ${sortedOpps.length - 10} more opponents`);
          }
          
          // Step 2: Show round-weighted calculation
          console.log(`📋 STEP 2 - ROUND-WEIGHTED avgOpponentTIR calculation:`);
          console.log(`   weightedTIRSum = ${weightedTIRSum.toFixed(2)}`);
          console.log(`   totalRoundsWithTIR = ${totalRoundsWithTIR}`);
          console.log(`   avgOpponentTIR = ${weightedTIRSum.toFixed(2)} / ${totalRoundsWithTIR} = ${avgOpponentTIR.toFixed(4)}`);
          
          // Step 3: Show normalization
          console.log(`📋 STEP 3 - Normalization:`);
          console.log(`   maxTIR (highest team TIR in tournament): ${maxTIR.toFixed(4)}`);
          console.log(`   opponentStrength = avgOpponentTIR / maxTIR = ${avgOpponentTIR.toFixed(4)} / ${maxTIR.toFixed(4)} = ${opponentStrength.toFixed(4)}`);
          
          // Step 4: Show OSM calculation
          console.log(`📋 STEP 4 - OSM Formula:`);
          console.log(`   rawOSM = 0.80 + (0.40 × ${opponentStrength.toFixed(4)}) = ${rawOSM.toFixed(4)}`);
          console.log(`   clampedOSM = ${clampedOSM.toFixed(4)} (clamped to [0.80, 1.20])`);
          
          console.log(`${'='.repeat(80)}\n`);
        }
      }
      
      authenticOSMValues.set(steamId, clampedOSM);
    }
    
    // CRITICAL DEBUG: Log summary of fnatic/NIP/Vitality OSM values at end of Stage 3
    const fnaticPlayers = Array.from(stage1Results.entries())
      .filter(([_, data]) => {
        const team = normalizeTeamName(data.player.teamName);
        return team === 'fnatic' || team === 'nip' || team === 'ninjas in pyjamas' || team === 'vitality';
      });
    console.log(`\n🚨 STAGE 3 END DEBUG: Found ${fnaticPlayers.length} fnatic/NIP/Vitality players`);
    for (const [steamId, data] of fnaticPlayers.slice(0, 5)) {
      const team = normalizeTeamName(data.player.teamName) || 'unknown';
      const osm = authenticOSMValues.get(steamId);
      const hasOpponents = team !== 'unknown' && teamOpponentsMapWithCounts.has(team);
      const opponentCount = team !== 'unknown' ? (teamOpponentsMapWithCounts.get(team)?.size || 0) : 0;
      console.log(`   🔍 ${data.player.userName} (${team}): OSM=${osm?.toFixed(3) || 'N/A'}, hasOpponents=${hasOpponents}, opponentCount=${opponentCount}`);
    }
    
    return authenticOSMValues;
  }
  
  /**
   * Build map of actual opponents each team faced from roundData WITH ROUND COUNTS
   * Returns Map of team -> Map of opponent -> roundCount
   * Uses normalizeTeamName for consistent team name matching
   */
  private buildTeamOpponentsMapWithRoundCounts(): Map<string, Map<string, number>> {
    const teamOpponentsMap = new Map<string, Map<string, number>>();
    let skippedNullTeams = 0;
    
    for (const round of this.roundData) {
      const ctTeamRaw = round.ct_team_clan_name;
      const tTeamRaw = round.t_team_clan_name;
      
      if (!ctTeamRaw || !tTeamRaw) continue;
      
      // Normalize both team names for consistent matching
      const ctTeam = normalizeTeamName(ctTeamRaw);
      const tTeam = normalizeTeamName(tTeamRaw);
      
      // Skip if either team name normalized to null (empty/invalid)
      if (!ctTeam || !tTeam) {
        skippedNullTeams++;
        continue;
      }
      
      // CT team faced T team - increment round count
      if (!teamOpponentsMap.has(ctTeam)) {
        teamOpponentsMap.set(ctTeam, new Map());
      }
      const ctOpponents = teamOpponentsMap.get(ctTeam)!;
      ctOpponents.set(tTeam, (ctOpponents.get(tTeam) || 0) + 1);
      
      // T team faced CT team - increment round count
      if (!teamOpponentsMap.has(tTeam)) {
        teamOpponentsMap.set(tTeam, new Map());
      }
      const tOpponents = teamOpponentsMap.get(tTeam)!;
      tOpponents.set(ctTeam, (tOpponents.get(ctTeam) || 0) + 1);
    }
    
    if (skippedNullTeams > 0) {
      console.log(`⚠️ Skipped ${skippedNullTeams} rounds with null/empty team names`);
    }
    
    // Log opponent mapping for debugging (limit to first 5 teams for brevity)
    let logCount = 0;
    for (const [team, opponents] of teamOpponentsMap) {
      if (logCount < 5) {
        const totalRounds = Array.from(opponents.values()).reduce((a, b) => a + b, 0);
        console.log(`🎯 Team "${team}" faced ${opponents.size} opponents over ${totalRounds} rounds`);
        logCount++;
      }
    }
    console.log(`📊 Built opponent map (with round counts) for ${teamOpponentsMap.size} normalized teams`);
    
    // DEBUG: Compare Astralis vs Vitality opponent round distributions
    const astralisOpponents = teamOpponentsMap.get('astralis');
    const vitalityOpponents = teamOpponentsMap.get('team vitality');
    if (astralisOpponents) {
      const sorted = Array.from(astralisOpponents.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
      console.log(`🔍 ASTRALIS TOP OPPONENTS: ${sorted.map(([opp, rounds]) => `${opp}(${rounds})`).join(', ')}`);
    }
    if (vitalityOpponents) {
      const sorted = Array.from(vitalityOpponents.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
      console.log(`🔍 VITALITY TOP OPPONENTS: ${sorted.map(([opp, rounds]) => `${opp}(${rounds})`).join(', ')}`);
    }
    
    return teamOpponentsMap;
  }
  
  /**
   * Build map of actual opponents each team faced from roundData (legacy - unique only)
   * Uses normalizeTeamName for consistent team name matching
   */
  private buildTeamOpponentsMap(): Map<string, Set<string>> {
    const withCounts = this.buildTeamOpponentsMapWithRoundCounts();
    const result = new Map<string, Set<string>>();
    for (const [team, opponents] of withCounts) {
      result.set(team, new Set(opponents.keys()));
    }
    return result;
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
    // SC is now a multiplicative scaler (around 1.0) instead of additive
    const defaultRCSWeight = 0.5;
    const defaultBasicWeight = 0.5;
    const coreScore = (avgRCS * defaultRCSWeight + basicScore * defaultBasicWeight);
    const finalPIV = (coreScore * icf * sc) * osmValue;
    
    return {
      overall: finalPIV,
      tSide: (tSideRCS * defaultRCSWeight + basicScore * defaultBasicWeight) * icf * sc,
      ctSide: (ctSideRCS * defaultRCSWeight + basicScore * defaultBasicWeight) * icf * sc
    };
  }

  /**
   * Calculate live PIV for a player using authentic data and role assignments
   * Now supports dynamic weighting system from PIV Weighting interface
   */
  async calculatePlayerPIV(steamId: string, customWeights?: PIVFormulaWeights, componentWeights?: Record<string, PIVComponent>, calculationStage: 'stage1' | 'final' = 'stage1', authenticOSM?: number): Promise<{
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
      if (calculationStage === 'final' && authenticOSM !== undefined) {
        // Use provided authentic OSM for final stage
        osm = authenticOSM;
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
      // SC is now a multiplicative scaler (around 1.0) instead of additive
      // DISABLED: Holistic round-count damping - testing temporal decay without sample crushing
      const totalRounds = this.getPlayerTotalRounds(player.steamId, player);
      const roundSignificance = 1.0; // DISABLED: was this.calculateSignificance(totalRounds, 150)
      const rawPIV = (coreScore * icf * sc) * osm;
      const finalPIV = Math.max(0, rawPIV * roundSignificance);
      
      // Log damping effect for low-sample players AND debug high-value outliers
      const debugOutliers = ['kl1m', 'chr1zN', 'b1st', 'controlez', 'gr1ks'];
      const isDebugOutlier = debugOutliers.some(name => player.userName?.toLowerCase().includes(name.toLowerCase()));
      
      // ALWAYS log debug outliers regardless of round count
      if (isDebugOutlier) {
        console.log(`🚨 OUTLIER TRACE ${player.userName}: totalRounds=${totalRounds}, significance=${roundSignificance.toFixed(3)}, rawPIV=${rawPIV.toFixed(2)}, finalPIV=${finalPIV.toFixed(2)}`);
        console.log(`   coreScore=${coreScore.toFixed(3)} (tRCS=${tRCS.toFixed(3)}, ctRCS=${ctRCS.toFixed(3)}, basicScore=${basicScore.toFixed(3)})`);
        console.log(`   ICF=${icf.toFixed(3)}, SC=${sc.toFixed(3)}, OSM=${osm.toFixed(3)}`);
        console.log(`   exactRounds=${this.exactTotalRounds.get(player.steamId) || 'NOT_FOUND'}, t_rounds_won=${player.t_rounds_won}, ct_rounds_won=${player.ct_rounds_won}`);
      }
      
      if (totalRounds < 100) {
        console.log(`📉 SAMPLE DAMPING: ${player.userName} has ${totalRounds} rounds, significance=${roundSignificance.toFixed(3)}, rawPIV=${rawPIV.toFixed(2)}, finalPIV=${finalPIV.toFixed(2)}`);
        console.log(`   Breakdown: coreScore=${coreScore.toFixed(3)}, ICF=${icf.toFixed(3)}, SC=${sc.toFixed(3)}, OSM=${osm.toFixed(3)}`);
      }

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
          
          // ADDITIVE MODEL: 100% tactical + 20% IGL leadership bonus
          const combinedTSideRCS = (tacticalTSidePIV * 1.0) + (iglTSidePIV * 0.2);
          const combinedCTSideRCS = (tacticalCTSidePIV * 1.0) + (iglCTSidePIV * 0.2);
          
          // Apply ICF, SC, OSM multipliers to combined values (SC is now multiplicative)
          // Also apply holistic round-count damping for IGLs
          finalTSidePIV = (combinedTSideRCS * icf * sc) * osm * roundSignificance;
          finalCTSidePIV = (combinedCTSideRCS * icf * sc) * osm * roundSignificance;
          finalOverallPIV = (finalTSidePIV + finalCTSidePIV) / 2;
          
          console.log(`👑 IGL Additive PIV for ${player.userName}: Tactical(T=${tacticalTSidePIV.toFixed(3)}, CT=${tacticalCTSidePIV.toFixed(3)}) + 20% IGL Bonus(T=${iglTSidePIV.toFixed(3)}, CT=${iglCTSidePIV.toFixed(3)}) = Final(T=${finalTSidePIV.toFixed(3)}, CT=${finalCTSidePIV.toFixed(3)}, Overall=${finalOverallPIV.toFixed(3)})`);
        } catch (error) {
          console.warn(`⚠️ IGL weighted PIV calculation failed for ${player.userName}:`, error);
          // Fallback to regular calculation with side-specific weights (SC is now multiplicative + round damping)
          finalTSidePIV = ((tRCS * tSideWeights.rcsWeight + basicScore * tSideWeights.basicScoreWeight) * icf * sc) * osm * roundSignificance;
          finalCTSidePIV = ((ctRCS * ctSideWeights.rcsWeight + basicScore * ctSideWeights.basicScoreWeight) * icf * sc) * osm * roundSignificance;
          finalOverallPIV = (finalTSidePIV + finalCTSidePIV) / 2;
        }
      } else {
        // Regular players: Use tactical role PIV as final values with side-specific weights (SC is now multiplicative + round damping)
        finalTSidePIV = ((tRCS * tSideWeights.rcsWeight + basicScore * tSideWeights.basicScoreWeight) * icf * sc) * osm * roundSignificance;
        finalCTSidePIV = ((ctRCS * ctSideWeights.rcsWeight + basicScore * ctSideWeights.basicScoreWeight) * icf * sc) * osm * roundSignificance;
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
      const debugOutliers = ['kl1m', 'chr1zN', 'b1st', 'controlez', 'hypex', 'gr1ks'];
      const isOutlier = debugOutliers.some(name => player.userName?.toLowerCase().includes(name.toLowerCase()));
      
      for (const comp of roleComponents) {
        const compValue = await this.calculateComponentValue(player, comp, side);
        roleScore += compValue;
        
        // Debug logging for outlier players
        if (isOutlier) {
          console.log(`📊 OUTLIER DEBUG ${player.userName}: ${comp.id} = ${compValue.toFixed(4)} (baseline=${comp.baseline}, weight=${comp.weight})`);
        }
      }
      
      if (isOutlier) {
        console.log(`📊 OUTLIER DEBUG ${player.userName}: Total ${role} ${side}-side RCS = ${roleScore.toFixed(4)}`);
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
   * Calculate sample significance multiplier for ratio-based metrics
   * Uses sqrt(sample / (sample + k)) formula to dampen small-sample ratios
   * 
   * @param sample - Number of attempts/events in the sample
   * @param k - Shrinkage constant (higher = more conservative damping)
   * @returns Significance multiplier between 0 and 1
   */
  private calculateSignificance(sample: number, k: number): number {
    if (sample <= 0) return 0;
    return Math.sqrt(sample / (sample + k));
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
        
        // Piecewise K/D function: bonus for elite fraggers (>=1.2), penalty for struggling (<1.0)
        let kdMultiplier = player.kd / baseline;
        
        if (player.kd >= 1.2) {
          // Bonus for elite fraggers: 0.15 base + 0.5 per K/D above 1.2
          const bonus = 0.15 + (player.kd - 1.2) * 0.5;
          kdMultiplier += bonus;
        } else if (player.kd < 1.0) {
          // Exponential penalty for sub-1.0 K/D: (1.0 - K/D)^1.5 * 0.4
          const penalty = Math.pow(1.0 - player.kd, 1.5) * 0.4;
          kdMultiplier -= penalty;
        }
        
        return kdMultiplier * weight;
      } else if (csvDataSource.includes('deaths')) {
        if (!player.deaths || player.deaths <= 0) throw new Error(`Missing deaths data for ${player.userName || 'unknown player'}`);
        // Fix #1: Normalize to deaths per round (max 1 death per round, min 0)
        // Use exact total rounds from matches table when available, fall back to estimation
        const totalRounds = this.getPlayerTotalRounds(player.steamId, player);
        const deathsPerRound = player.deaths / Math.max(totalRounds, 1);
        // Lower deaths per round = better survival = higher score (inverted)
        // baseline is expected deaths per round (~0.65 for average player)
        return (baseline / deathsPerRound) * weight;
      } else if (csvDataSource.includes('2k, 3k, 4k, 5k')) {
        const multiKills = (player["2k"] || 0) + (player["3k"] || 0) + (player["4k"] || 0) + (player["5k"] || 0);
        const totalRounds = this.getPlayerTotalRounds(player.steamId, player);
        const ratio = (multiKills / Math.max(totalRounds, 1)) / baseline;
        // Apply sample significance damping (k=200 for round-based metrics)
        const significance = this.calculateSignificance(totalRounds, 200);
        return this.applySoftCap(ratio) * significance * weight;
      } else if (csvDataSource.includes('trade_kills')) {
        // Per-round normalization: trade_kills per round, not per kill
        // This prevents low-sample players with few kills from getting inflated scores
        const totalRounds = this.getPlayerTotalRounds(player.steamId, player);
        if (totalRounds <= 0) throw new Error(`Missing rounds data for ${player.userName || 'unknown player'}`);
        const tradeKillsPerRound = (player.trade_kills || 0) / totalRounds;
        const ratio = tradeKillsPerRound / baseline;
        // Apply sample significance damping (k=200 for round-based metrics)
        const significance = this.calculateSignificance(totalRounds, 200);
        return this.applySoftCap(ratio) * significance * weight;
      } else if (csvDataSource === 't_total_util_dmg') {
        // Per-round normalization: t_total_util_dmg / t_side_rounds to get util dmg per round
        const tRounds = this.getPlayerSideRounds(player.steamId, player, 't');
        const utilPerRound = (player.t_total_util_dmg || 0) / tRounds;
        // Baseline is per-round value (e.g., 10 util dmg/round for average support)
        const ratio = utilPerRound / baseline;
        // Apply sample significance damping (k=100 for side-specific round metrics)
        const significance = this.calculateSignificance(tRounds, 100);
        return this.applySoftCap(ratio) * significance * weight;
      } else if (csvDataSource === 'ct_total_util_dmg') {
        // Per-round normalization: ct_total_util_dmg / ct_side_rounds to get util dmg per round
        const ctRounds = this.getPlayerSideRounds(player.steamId, player, 'ct');
        const utilPerRound = (player.ct_total_util_dmg || 0) / ctRounds;
        // Baseline is per-round value (e.g., 8 util dmg/round for average CT player)
        const ratio = utilPerRound / baseline;
        // Apply sample significance damping (k=100 for side-specific round metrics)
        const significance = this.calculateSignificance(ctRounds, 100);
        return this.applySoftCap(ratio) * significance * weight;
      } else if (csvDataSource.includes('total_util_dmg')) {
        // Per-round normalization for generic total_util_dmg
        const totalRounds = this.getPlayerTotalRounds(player.steamId, player);
        const utilPerRound = (player.total_util_dmg || 0) / Math.max(totalRounds, 1);
        const ratio = utilPerRound / baseline;
        // Apply sample significance damping (k=200 for total round metrics)
        const significance = this.calculateSignificance(totalRounds, 200);
        return this.applySoftCap(ratio) * significance * weight;
      } else if (csvDataSource.includes('assisted_flashes, t_flashes_thrown')) {
        // Flash Assist Efficiency: t_assisted_flashes / t_flashes_thrown (using real data from kill_stats)
        if (!player.t_flashes_thrown || player.t_flashes_thrown <= 5) {
          return 0; // Insufficient data - need at least 5 flashes
        }
        const tAssistedFlashes = player.t_assisted_flashes || 0;
        const ratio = tAssistedFlashes / player.t_flashes_thrown / baseline;
        // Apply sample significance damping (k=30 for flash-based metrics)
        const significance = this.calculateSignificance(player.t_flashes_thrown, 30);
        return this.applySoftCap(ratio) * significance * weight;
      } else if (csvDataSource.includes('assisted_flashes, ct_flashes_thrown')) {
        // Flash Assist Efficiency: ct_assisted_flashes / ct_flashes_thrown (using real data from kill_stats)
        if (!player.ct_flashes_thrown || player.ct_flashes_thrown <= 5) {
          return 0; // Insufficient data - need at least 5 flashes
        }
        const ctAssistedFlashes = player.ct_assisted_flashes || 0;
        const ratio = ctAssistedFlashes / player.ct_flashes_thrown / baseline;
        // Apply sample significance damping (k=30 for flash-based metrics)
        const significance = this.calculateSignificance(player.ct_flashes_thrown, 30);
        return this.applySoftCap(ratio) * significance * weight;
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
        // Minimum 5 first duels to prevent small-sample outliers
        if (!totalFirstDuels || totalFirstDuels < 5) {
          return 0; // Insufficient data - return 0 contribution
        }
        const ratio = (player.t_first_kills || 0) / totalFirstDuels / baseline;
        // Apply sample significance damping (k=50 for duel-based metrics)
        const significance = this.calculateSignificance(totalFirstDuels, 50);
        return this.applySoftCap(ratio) * significance * weight;
      } else if (csvDataSource.includes('ct_first_kills, ct_first_deaths')) {
        // CT Entry Denial: ct_first_kills / (ct_first_kills + ct_first_deaths)
        const totalFirstDuels = (player.ct_first_kills || 0) + (player.ct_first_deaths || 0);
        // Minimum 5 first duels to prevent small-sample outliers
        if (!totalFirstDuels || totalFirstDuels < 5) {
          return 0; // Insufficient data - return 0 contribution
        }
        const ratio = (player.ct_first_kills || 0) / totalFirstDuels / baseline;
        // Apply sample significance damping (k=50 for duel-based metrics)
        const significance = this.calculateSignificance(totalFirstDuels, 50);
        return this.applySoftCap(ratio) * significance * weight;
      } else if (csvDataSource.includes('trade_deaths, deaths')) {
        // Trade Avoidance: 1 - (trade_deaths / deaths)
        if (!player.deaths || player.deaths <= 10) {
          return 0; // Insufficient death data for meaningful trade avoidance
        }
        const tradeAvoidance = 1 - ((player.trade_deaths || 0) / player.deaths);
        // Apply sample significance damping based on deaths (k=100)
        const significance = this.calculateSignificance(player.deaths, 100);
        return ((tradeAvoidance < 0 ? 0 : tradeAvoidance) / baseline) * significance * weight;
      } else if (csvDataSource.includes('2k, 3k, 4k, 5k')) {
        // Multi-kill Context with weighted formula: 2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6
        const weightedMultiKills = 
          (player["2k"] || 0) * 1.4 + 
          (player["3k"] || 0) * 1.8 + 
          (player["4k"] || 0) * 2.2 + 
          (player["5k"] || 0) * 2.6;
        const totalRounds = this.getPlayerTotalRounds(player.steamId, player);
        if (!totalRounds || totalRounds <= 0) throw new Error(`Missing rounds data for ${player.userName || 'unknown player'}`);
        // Apply sample significance damping (k=200 for round-based metrics)
        const significance = this.calculateSignificance(totalRounds, 200);
        return ((weightedMultiKills / totalRounds) / baseline) * significance * weight;
      }
      
      // ICF/SC/OSM authentic data sources - IMPLEMENT AUTHENTIC DATA INTEGRATION
      else if (csvDataSource.toLowerCase().includes('ct_buy_type, t_buy_type')) {
        // Round type impact from authentic rounds data - using player-based match filtering (historical team accumulation)
        const playerRounds = this.findPlayerRounds(player.steamId);
        
        // Fallback to team-based filtering if no player file_ids available
        const roundsToUse = playerRounds.length > 0 ? playerRounds : this.findTeamRounds(player.teamName);
        
        if (roundsToUse.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for player ${player.userName} (steamId: ${player.steamId}, team: ${player.teamName}) - ICF round type component requires round data`);
        }
        
        // Calculate round type difficulty modifier using teams from actual rounds
        let roundTypeScore = 0;
        roundsToUse.forEach(round => {
          // Determine which team the player was on in this round by checking if their team matches CT or T side
          const playerTeamNorm = normalizeTeamName(player.teamName);
          const ctTeamNorm = normalizeTeamName(round.ct_team_clan_name || '');
          const tTeamNorm = normalizeTeamName(round.t_team_clan_name || '');
          const wasOnCT = ctTeamNorm === playerTeamNorm;
          const wasOnT = tTeamNorm === playerTeamNorm;
          
          // Fallback: if team name doesn't match (free agent scenario), use CT side buy type as default
          const buyType = wasOnCT ? round.ct_buy_type : wasOnT ? round.t_buy_type : round.ct_buy_type;
          
          // Round type impact: Pistol=0.8, Full Eco=0.6, Semi-Buy=0.9, Full Buy=1.0
          switch (buyType) {
            case 'Pistol': roundTypeScore += 0.8; break;
            case 'Full Eco': roundTypeScore += 0.6; break;
            case 'Semi-Buy': case 'Semi-Eco': roundTypeScore += 0.9; break;
            case 'Full Buy': roundTypeScore += 1.0; break;
            default: roundTypeScore += 1.0;
          }
        });
        
        const avgRoundTypeModifier = roundTypeScore / roundsToUse.length;
        return (avgRoundTypeModifier / baseline) * weight;
      } else if (csvDataSource.includes('player_rcs_basic_vs_team_avg')) {
        // Score differential calculation using ROLE-BASED LEAGUE AVERAGE comparison
        // This prevents punishing elite team players (e.g., donk on Team Spirit)
        
        // Initialize role league averages if not already done
        if (this.roleLeagueAverages.size === 0) {
          this.calculateRoleLeagueAverages();
        }
        
        // Get player's T-side role for comparison
        const roleAssignment = this.roleAssignments.get(player.steamId);
        const tRole = roleAssignment?.tRole || 'Unknown';
        
        // Use simplified player score for comparison
        const avgADR = (player.adr_t_side + player.adr_ct_side) / 2;
        const avgKAST = (player.kast_t_side + player.kast_ct_side) / 2;
        const playerScore = (avgADR / 72) + (avgKAST / 0.72) + (player.kd / 0.92);
        
        // Get league average for this role, fallback to overall league average
        let roleAvg = this.roleLeagueAverages.get(tRole);
        
        if (!roleAvg) {
          // Fallback: calculate overall league average if role not found
          let totalScore = 0;
          let count = 0;
          for (const avg of Array.from(this.roleLeagueAverages.values())) {
            totalScore += avg;
            count++;
          }
          roleAvg = count > 0 ? totalScore / count : 2.5; // Default if no data
          console.log(`⚠️ No role average for ${tRole}, using overall average: ${roleAvg.toFixed(3)}`);
        }
        
        // Compare player to their role's league average (not team average)
        const scoreDifferential = playerScore / Math.max(roleAvg, 0.1);
        
        return (scoreDifferential / baseline) * weight;
      } else if (csvDataSource.includes('opponents_at_start')) {
        // Clutch situation from authentic clutch data (ICF Component)
        // Includes opponent perspective for 1v1 clutches
        const playerClutches = this.clutchData.get(player.steamId) || [];
        const opponent1v1s = this.opponent1v1Map.get(player.steamId) || [];
        
        if (playerClutches.length === 0 && opponent1v1s.length === 0) {
          return 0; // No clutch situations for this player
        }
        
        // Calculate average clutch difficulty (1v1=1.0, 1v2=1.2, 1v3=1.4, etc.)
        let totalDifficulty = 0;
        let totalClutches = 0;
        
        // Add difficulty from clutches player STARTED
        totalDifficulty += playerClutches.reduce((sum, clutch) => {
          return sum + (1.0 + (clutch.opponents_at_start - 1) * 0.2);
        }, 0);
        totalClutches += playerClutches.length;
        
        // Add difficulty from opponent 1v1s (difficulty = 1.0 for all 1v1s)
        totalDifficulty += opponent1v1s.length * 1.0;
        totalClutches += opponent1v1s.length;
        
        const avgClutchDifficulty = totalClutches > 0 ? totalDifficulty / totalClutches : 0;
        
        return (avgClutchDifficulty / baseline) * weight;
      } else if (csvDataSource === 'total_rounds_confidence') {
        // Fix #2: Sample Size Confidence - penalizes players with small sample sizes
        // Use exact total rounds from matches table when available, fall back to estimation
        const totalRounds = this.getPlayerTotalRounds(player.steamId, player);
        // Returns value between 0 and 1 (capped at 1.0 when sample >= baseline)
        // baseline = 500 means players with 500+ rounds get full confidence
        const confidenceRatio = Math.min(totalRounds / baseline, 1.0);
        return confidenceRatio * weight;
      } else if (csvDataSource.includes('clutch_outcome')) {
        // Clutch performance from authentic clutch data (SC Component)
        // Includes opponent perspective for 1v1 clutches
        const playerClutches = this.clutchData.get(player.steamId) || [];
        const opponent1v1s = this.opponent1v1Map.get(player.steamId) || [];
        
        if (playerClutches.length === 0 && opponent1v1s.length === 0) {
          return 0; // No clutch data for this player
        }
        
        // Calculate clutch success rate including opponent 1v1 wins
        let totalWins = 0;
        let totalClutches = 0;
        
        // Add wins from clutches player STARTED
        totalWins += playerClutches.filter(clutch => clutch.clutch_outcome === 1).length;
        totalClutches += playerClutches.length;
        
        // Add wins from opponent 1v1s
        totalWins += opponent1v1s.filter(opp => opp.outcome === 1).length;
        totalClutches += opponent1v1s.length;
        
        const clutchSuccessRate = totalClutches > 0 ? totalWins / totalClutches : 0;
        
        return (clutchSuccessRate / baseline) * weight;
      } else if (csvDataSource.includes('opponent_team_tir')) {
        // AUTHENTIC DATA INTEGRATION: Opponent team TIR from rounds data and team calculations
        // Using player-based match filtering for historical team accumulation
        const playerRounds = this.findPlayerRounds(player.steamId);
        const roundsToUse = playerRounds.length > 0 ? playerRounds : this.findTeamRounds(player.teamName);
        
        if (roundsToUse.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for player ${player.userName} (steamId: ${player.steamId}, team: ${player.teamName}) - OSM opponent TIR component requires round data`);
        }
        
        // Get opponent teams from rounds data - use team normalization to handle free agents
        const opponentTeams = new Set<string>();
        const playerTeamNorm = normalizeTeamName(player.teamName);
        roundsToUse.forEach(round => {
          const ctTeamNorm = normalizeTeamName(round.ct_team_clan_name || '');
          const tTeamNorm = normalizeTeamName(round.t_team_clan_name || '');
          
          // Determine which side the player was on and get the opponent
          if (ctTeamNorm === playerTeamNorm) {
            opponentTeams.add(round.t_team_clan_name);
          } else if (tTeamNorm === playerTeamNorm) {
            opponentTeams.add(round.ct_team_clan_name);
          } else {
            // For free agents, add both teams as potential opponents (fallback)
            opponentTeams.add(round.ct_team_clan_name);
            opponentTeams.add(round.t_team_clan_name);
          }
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
        // Using player-based match filtering for historical team accumulation
        const playerRounds = this.findPlayerRounds(player.steamId);
        const roundsToUse = playerRounds.length > 0 ? playerRounds : this.findTeamRounds(player.teamName);
        
        if (roundsToUse.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for player ${player.userName} (steamId: ${player.steamId}, team: ${player.teamName}) - OSM opponent PIV component requires round data`);
        }
        
        // Get opponent teams from rounds data - use team normalization to handle free agents
        const opponentTeams = new Set<string>();
        const playerTeamNorm = normalizeTeamName(player.teamName);
        roundsToUse.forEach(round => {
          const ctTeamNorm = normalizeTeamName(round.ct_team_clan_name || '');
          const tTeamNorm = normalizeTeamName(round.t_team_clan_name || '');
          
          // Determine which side the player was on and get the opponent
          if (ctTeamNorm === playerTeamNorm) {
            opponentTeams.add(round.t_team_clan_name);
          } else if (tTeamNorm === playerTeamNorm) {
            opponentTeams.add(round.ct_team_clan_name);
          } else {
            // For free agents, add both teams as potential opponents (fallback)
            opponentTeams.add(round.ct_team_clan_name);
            opponentTeams.add(round.t_team_clan_name);
          }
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
      } else if (csvDataSource.includes('demo_file_name')) {
        // AUTHENTIC DATA INTEGRATION: Map context from demo file names in rounds data
        // Using player-based match filtering for historical team accumulation
        const playerRounds = this.findPlayerRounds(player.steamId);
        const roundsToUse = playerRounds.length > 0 ? playerRounds : this.findTeamRounds(player.teamName);
        
        if (roundsToUse.length === 0) {
          throw new Error(`🔴 MISSING DATA: No rounds data found for player ${player.userName} (steamId: ${player.steamId}, team: ${player.teamName}) - map diversity component requires round data`);
        }
        
        // Extract maps from demo file names using authentic rounds data
        const mapCounts = new Map<string, number>();
        let validDemoFiles = 0;
        
        roundsToUse.forEach(round => {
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
        
        // Convert AuthenticPlayerData (snake_case) to PlayerRawStats (camelCase) for frontend
        const rawStats = {
          steamId: player.steamId,
          userName: player.userName,
          teamName: player.teamName,
          kills: player.kills,
          deaths: player.deaths,
          assists: player.assists,
          kd: player.kd,
          totalRoundsWon: player.total_rounds_won,
          tRoundsWon: player.t_rounds_won,
          ctRoundsWon: player.ct_rounds_won,
          tFirstKills: player.t_first_kills,
          ctFirstKills: player.ct_first_kills,
          tFirstDeaths: player.t_first_deaths,
          ctFirstDeaths: player.ct_first_deaths,
          assistedFlashes: player.assisted_flashes,
          victimBlindKills: player.victim_blind_kills || 0,
          blindKills: player.blind_kills || 0,
          flashesThrown: player.flashes_thrown,
          tFlashesThrown: player.t_flashes_thrown || 0,
          ctFlashesThrown: player.ct_flashes_thrown || 0,
          heThrown: 0,
          tHeThrown: 0,
          ctHeThrown: 0,
          infernosThrown: 0,
          tInfernosThrown: 0,
          ctInfernosThrown: 0,
          smokesThrown: 0,
          tSmokesThrown: 0,
          ctSmokesThrown: 0,
          totalUtilityThrown: 0,
          totalUtilDmg: player.total_util_dmg || 0,
          tradeKills: player.trade_kills || 0,
          tradeDeaths: player.trade_deaths || 0,
          awpKills: player.awp_kills || 0,
          adrTSide: player.adr_t_side,
          adrCtSide: player.adr_ct_side,
          kastTSide: player.kast_t_side,
          kastCtSide: player.kast_ct_side,
          "2k": player["2k"] || 0,
          "3k": player["3k"] || 0,
          "4k": player["4k"] || 0,
          "5k": player["5k"] || 0
        };
        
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
          rawStats: rawStats as any,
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
    this.opponent1v1Map.clear(); // NEW: Clear opponent perspective map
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

  /**
   * Get clutch statistics for a specific player
   * Returns clutchesWon, totalClutches, and clutchByScenario for deficiency analysis
   * Includes opponent perspective for 1v1 clutches (player was defender)
   */
  public getPlayerClutchStats(steamId: string): { 
    clutchesWon: number; 
    totalClutches: number;
    clutchByScenario: {
      '1v1': { attempts: number; wins: number; rate: number };
      '1v2': { attempts: number; wins: number; rate: number };
      '1v3': { attempts: number; wins: number; rate: number };
      '1v4+': { attempts: number; wins: number; rate: number };
    };
  } | null {
    const playerClutches = this.clutchData.get(steamId) || [];
    const opponent1v1s = this.opponent1v1Map.get(steamId) || [];
    
    // DEBUG: Log opponent 1v1 data for first few calls
    if (opponent1v1s.length > 0) {
      console.log(`🎯 OPPONENT 1v1 DATA FOUND for steamId ${steamId.slice(-8)}: ${opponent1v1s.length} 1v1s as defender`);
    }
    
    // Return null only if player has NO clutch data from either perspective
    if (playerClutches.length === 0 && opponent1v1s.length === 0) {
      return null;
    }

    const clutchesWon = playerClutches.filter(c => c.clutch_outcome === 1).length;
    
    // Calculate scenario-specific clutch stats
    const scenarios = {
      '1v1': { attempts: 0, wins: 0, rate: 0 },
      '1v2': { attempts: 0, wins: 0, rate: 0 },
      '1v3': { attempts: 0, wins: 0, rate: 0 },
      '1v4+': { attempts: 0, wins: 0, rate: 0 }
    };
    
    // Count clutches player STARTED (original clutcher perspective)
    for (const clutch of playerClutches) {
      const opponents = clutch.opponents_at_start;
      let scenario: '1v1' | '1v2' | '1v3' | '1v4+';
      
      // Check for 1v1 situation flag first (clutch became 1v1 regardless of starting opponents)
      if (clutch.one_v_one_situation === true) {
        scenario = '1v1';
      } else if (opponents === 1) {
        scenario = '1v1';
      } else if (opponents === 2) {
        scenario = '1v2';
      } else if (opponents === 3) {
        scenario = '1v3';
      } else {
        scenario = '1v4+';
      }
      
      scenarios[scenario].attempts++;
      if (clutch.clutch_outcome === 1) {
        scenarios[scenario].wins++;
      }
    }

    // Count 1v1s player WON/LOST as the OPPONENT (defender perspective)
    for (const opponent1v1 of opponent1v1s) {
      scenarios['1v1'].attempts++;
      if (opponent1v1.outcome === 1) {
        scenarios['1v1'].wins++;
      }
    }

    // Calculate rates
    for (const scenario of Object.keys(scenarios) as Array<keyof typeof scenarios>) {
      if (scenarios[scenario].attempts > 0) {
        scenarios[scenario].rate = scenarios[scenario].wins / scenarios[scenario].attempts;
      }
    }

    return {
      clutchesWon,
      totalClutches: playerClutches.length,
      clutchByScenario: scenarios
    };
  }
}

// Export singleton instance with empty arrays (will be hydrated during initialization)
export const livePIVCalculator = new LivePIVCalculator([], [], []);