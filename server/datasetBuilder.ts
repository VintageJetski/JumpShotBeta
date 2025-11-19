/**
 * Training Dataset Builder
 * 
 * Queries Supabase for historical match results and builds ML training dataset:
 * 1. Query all matches with team lineups from Supabase
 * 2. For each match, extract features for both teams using mlFeatures.ts
 * 3. Label each example with outcome (team1_won: 0/1)
 * 4. Output feature matrix + labels for model training
 * 5. Implement temporal splitting (train before cutoff, test after)
 * 
 * AUTHENTIC DATA ONLY - no synthetic matches or results
 */

import { createClient } from '@supabase/supabase-js';
import { SupabaseDataLoader, MatchHistory } from './supabaseDataLoader.js';
import { extractFeatures, FeatureVector } from './mlFeatures.js';
import { TeamWithTIR, PlayerWithPIV } from '../shared/schema.js';
import { db } from './db.js';
import { managedTeams, managedPlayers } from '../shared/schema.js';
import { eq } from 'drizzle-orm';
import { LivePIVCalculator } from './livePIVCalculator.js';
import { transformToTIRTeamData, calculateLiveTeamTIR } from './liveTIRCalculator.js';
import { SupabaseDataAdapter } from './supabaseDataAdapter.js';

/**
 * PHASE 1: FALLBACK PIV/TIR CALCULATIONS
 * 
 * When players/teams are NOT in managed_players roster, use basic Supabase stats
 * to create fallback PIV/TIR values. This unlocks all 609 matches for ML training.
 * 
 * Fallback formula (simplified):
 * - PIV ≈ (ADR/100) * 1.2 + (KAST) * 0.8
 * - TIR ≈ Average team PIV
 * 
 * This is intentionally simple - sophisticated PIV/TIR comes from roster data when available.
 */

// Cache for fallback players to avoid duplicate Supabase queries
const fallbackPlayerCache = new Map<string, Partial<PlayerWithPIV>[]>();

/**
 * Calculate fallback PIV from basic Supabase stats (ADR, KAST)
 * Used when player is NOT in managed_players roster
 */
function calculateFallbackPIV(adrT: number, adrCT: number, kastT: number, kastCT: number): number {
  // Average across T and CT sides
  const avgADR = (adrT + adrCT) / 2;
  const avgKAST = (kastT + kastCT) / 2;
  
  // Simple linear combination (similar to HLTV rating logic)
  // ADR contributes ~60%, KAST contributes ~40%
  const fallbackPIV = (avgADR / 100) * 1.2 + (avgKAST / 100) * 0.8;
  
  return Math.max(0, fallbackPIV); // Ensure non-negative
}

/**
 * Calculate fallback TIR for teams without managed roster
 * Uses simplified formula: TIR ≈ average team PIV × scaling factor
 * Bypasses transformToTIRTeamData/calculateLiveTeamTIR which require nested fields
 */
function calculateFallbackTIR(players: Partial<PlayerWithPIV>[]): number {
  if (players.length === 0) return 0;
  
  // Calculate average team PIV
  const avgPIV = players.reduce((sum, p) => sum + (p.piv || 0), 0) / players.length;
  
  // Scale to TIR range (~0-10)
  // Typical PIV range is 0.5-2.5, TIR range is 0-10
  // Scaling factor: ~3.5 brings avgPIV of 1.5 to TIR of ~5.25
  const fallbackTIR = avgPIV * 3.5;
  
  return Math.max(0, Math.min(10, fallbackTIR)); // Clamp to 0-10 range
}

/**
 * Load fallback player data for teams without managed players
 * Queries Supabase general_stats directly (no roster filtering)
 * Returns PlayerWithPIV-compatible objects with sensible defaults
 * CACHED: Memoizes results by team+event to prevent duplicate queries
 */
async function loadFallbackPlayersForMatch(
  supabase: any,
  teamId: number,
  teamName: string,
  eventId: number
): Promise<Partial<PlayerWithPIV>[]> {
  // Check cache first
  const cacheKey = `${teamId}_${eventId}`;
  if (fallbackPlayerCache.has(cacheKey)) {
    return fallbackPlayerCache.get(cacheKey)!;
  }
  
  // STEP 1: Get roster for this specific team/event from player_match_summary
  // CRITICAL: Use player_match_summary (match-level roster), NOT players table (team_id is NULL)
  const { data: rosterData, error: rosterError } = await supabase
    .from('player_match_summary')
    .select('steam_id::text, team_id')
    .eq('team_id', teamId)
    .eq('event_id', eventId); // Filter by both team AND event for match-specific roster
  
  if (rosterError || !rosterData || rosterData.length === 0) {
    console.warn(`   ⚠️  Failed to load roster for ${teamName} in event ${eventId}: ${rosterError?.message || 'No roster found'}`);
    return [];
  }
  
  // STEP 1.5: Get player names from players table (for display)
  const steamIds = rosterData.map((r: any) => r.steam_id);
  const { data: playersData, error: playersError } = await supabase
    .from('players')
    .select('steam_id::text, user_name')
    .in('steam_id', steamIds);
  
  if (playersError) {
    console.warn(`   ⚠️  Failed to load player names for ${teamName}: ${playersError.message}`);
    // Continue anyway - we have steam_ids, names are optional
  }
  
  // STEP 2: Get stats for this team's players only (reuse steamIds from above)
  const { data: playerStats, error: statsError } = await supabase
    .from('general_stats')
    .select('steam_id::text, adr_t_side, adr_ct_side, kast_t_side, kast_ct_side, assists, deaths')
    .eq('event_id', eventId)
    .in('steam_id', steamIds); // Filter by this team's steam_ids only
  
  if (statsError || !playerStats || playerStats.length === 0) {
    console.warn(`   ⚠️  No stats found for ${teamName} in event ${eventId}`);
    return [];
  }
  
  // Build fallback player objects compatible with PlayerWithPIV interface
  // Use rosterData as source (guaranteed to exist), lookup names from playersData
  const playerNameLookup = new Map<string, string>();
  playersData?.forEach((p: any) => playerNameLookup.set(p.steam_id, p.user_name));
  
  const fallbackPlayers: Partial<PlayerWithPIV>[] = rosterData.map((rosterEntry: any) => {
    const steamId = rosterEntry.steam_id;
    const playerName = playerNameLookup.get(steamId) || `Player ${steamId.slice(-4)}`; // Fallback to ID suffix
    const stats = playerStats.find((s: any) => s.steam_id === steamId);
    
    const adrT = stats?.adr_t_side || 0;
    const adrCT = stats?.adr_ct_side || 0;
    const kastT = stats?.kast_t_side || 0;
    const kastCT = stats?.kast_ct_side || 0;
    const deaths = stats?.deaths || 1; // Avoid division by zero
    const assists = stats?.assists || 0;
    
    const fallbackPIV = calculateFallbackPIV(adrT, adrCT, kastT, kastCT);
    
    // Return PlayerWithPIV-compatible object with minimum required fields
    return {
      id: steamId,
      name: playerName,
      team: teamName,
      teamName: teamName,
      tRole: 'Unknown' as any, // No role data for unmanaged players
      ctRole: 'Unknown' as any,
      isIGL: false,
      isMainAwper: false,
      piv: fallbackPIV,
      authenticPIV: fallbackPIV,
      finalPIV: fallbackPIV,
      tSidePIV: calculateFallbackPIV(adrT, adrT, kastT, kastT), // T-side only
      ctSidePIV: calculateFallbackPIV(adrCT, adrCT, kastCT, kastCT), // CT-side only
      kd: 1.0, // Default K/D ratio (would need kill_stats table for accurate value)
      clutchWins: 0,
      clutchAttempts: 0,
      primaryMetric: {
        name: 'ADR',
        value: (adrT + adrCT) / 2
      }
    } as PlayerWithPIV;
  });
  
  // Cache for future use
  fallbackPlayerCache.set(cacheKey, fallbackPlayers);
  
  return fallbackPlayers;
}

export interface TrainingExample {
  features: FeatureVector;
  label: number;  // 1 if team1 won, 0 if team2 won
  metadata: {
    matchId: string;
    matchDate: string;
    team1Name: string;
    team2Name: string;
    mapName: string;
    team1Score: number;
    team2Score: number;
  };
}

export interface TrainingDataset {
  examples: TrainingExample[];
  featureNames: string[];
  metadata: {
    totalMatches: number;
    dateRange: {
      earliest: string;
      latest: string;
    };
    mapDistribution: Record<string, number>;
    teams: string[];
  };
}

export interface DatasetSplit {
  train: TrainingExample[];
  validation: TrainingExample[];
  test: TrainingExample[];
}

/**
 * Build training dataset from historical Supabase matches
 * 
 * @param options.minDate - Only include matches after this date (YYYY-MM-DD)
 * @param options.maxDate - Only include matches before this date (YYYY-MM-DD)
 * @param options.minMatchesPerTeam - Only include teams with at least N matches
 * @param options.eventFilter - Filter by specific event (or 'All Events')
 * @returns Training dataset with features + labels
 */
export async function buildTrainingDataset(options: {
  minDate?: string;
  maxDate?: string;
  minMatchesPerTeam?: number;
  eventFilter?: string;
} = {}): Promise<TrainingDataset> {
  console.log('\n🔨 BUILDING TRAINING DATASET');
  console.log('=' .repeat(60));
  
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
  
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Supabase credentials required for dataset building');
  }
  
  const supabase = createClient(supabaseUrl, supabaseKey);
  const loader = new SupabaseDataLoader();
  
  // Load authentic Supabase data for PIV calculation
  console.log('\n📦 Loading authentic Supabase data for PIV calculation...');
  const [supabasePlayerData, supabaseClutchData, supabaseRoundData] = await Promise.all([
    loader.loadPlayerStats(options.eventFilter),
    loader.loadClutchData(options.eventFilter),
    loader.loadRoundData(options.eventFilter)
  ]);
  
  // Adapt data to PIV calculator format
  const adaptedPlayerData = SupabaseDataAdapter.convertPlayerDataBatch(supabasePlayerData);
  const adaptedClutchData = SupabaseDataAdapter.convertClutchData(supabaseClutchData as any[]);
  const adaptedRoundData = SupabaseDataAdapter.convertRoundData(supabaseRoundData as any[]);
  
  console.log(`✅ Loaded ${adaptedPlayerData.length} players, ${adaptedClutchData.length} clutch records, ${adaptedRoundData.length} rounds`);
  
  // Create PIV calculator with authentic data
  const pivCalculator = new LivePIVCalculator(adaptedPlayerData, adaptedClutchData, adaptedRoundData);
  await pivCalculator.loadRoleAssignments();
  
  // STEP 1: Query all matches from Supabase
  console.log('\n📊 Step 1: Querying historical matches...');
  let matchesQuery = supabase
    .from('matches')
    .select('file_id, match_name, map_name, match_date, winner_team_id, defeated_team_id, winner_score, defeated_score, game_number, event_id')
    .order('match_date', { ascending: true });
  
  // Apply date filters if specified
  if (options.minDate) {
    matchesQuery = matchesQuery.gte('match_date', options.minDate);
    console.log(`  🗓️  Min date: ${options.minDate}`);
  }
  if (options.maxDate) {
    matchesQuery = matchesQuery.lte('match_date', options.maxDate);
    console.log(`  🗓️  Max date: ${options.maxDate}`);
  }
  
  const { data: matches, error: matchesError } = await matchesQuery;
  
  if (matchesError) {
    throw new Error(`Failed to query matches: ${matchesError.message}`);
  }
  
  if (!matches || matches.length === 0) {
    throw new Error('No matches found in Supabase');
  }
  
  console.log(`✅ Found ${matches.length} total matches in Supabase`);
  
  // STEP 2: Resolve team IDs to team names from teams table
  console.log('\n🏷️  Step 2: Resolving team names...');
  const winnerIds = matches.map(m => m.winner_team_id).filter(id => id !== null);
  const defeatedIds = matches.map(m => m.defeated_team_id).filter(id => id !== null);
  const uniqueTeamIds = Array.from(new Set([...winnerIds, ...defeatedIds]));
  
  const { data: teamsData, error: teamsError } = await supabase
    .from('teams')
    .select('id, team_clan_name')
    .in('id', uniqueTeamIds);
  
  if (teamsError) {
    throw new Error(`Failed to query teams: ${teamsError.message}`);
  }
  
  const teamIdToName = new Map<number, string>();
  teamsData?.forEach(team => {
    teamIdToName.set(team.id, team.team_clan_name);
  });
  
  console.log(`✅ Resolved ${teamIdToName.size} team names from ${uniqueTeamIds.length} unique team IDs`);
  
  // STEP 3: Roster-agnostic dataset - use ALL matches (Phase 1 ML Strategy)
  console.log('\n🌐 Step 3: Using roster-agnostic dataset (Phase 1: Raw Data ML Baseline)...');
  console.log(`   Phase 1 Goal: Unlock all ${matches.length} matches for ML training`);
  console.log(`   PIV/TIR Strategy: Use when available, fallback to basic stats otherwise`);
  
  // VALIDATION TESTING: Limit to 100 matches to validate end-to-end pipeline
  const MATCH_LIMIT = 100;
  const filteredMatches = matches.slice(0, MATCH_LIMIT);
  console.log(`🧪 VALIDATION MODE: Processing first ${filteredMatches.length} matches (limit: ${MATCH_LIMIT})`);
  
  console.log(`✅ Dataset ready: ${filteredMatches.length} total matches available for training`);
  console.log(`   Expected training examples: ~${filteredMatches.length * 2} (each match creates 2 symmetric examples)`);
  
  if (filteredMatches.length < 100) {
    console.warn(`⚠️  WARNING: Only ${filteredMatches.length} matches found.`);
    console.warn(`   Recommend at least 500+ matches for reliable ML predictions.`);
    console.warn(`   Consider: adjusting date filters to include more historical data.`);
  }
  
  // STEP 5: Calculate authentic PIV for all managed players (using existing pipeline)
  console.log('\n🧬 Step 4: Calculating authentic PIV/TIR for all managed players...');
  const allPlayersWithPIV = await pivCalculator.calculateFourStagePIV(undefined, undefined);
  console.log(`✅ Calculated PIV for ${allPlayersWithPIV.length} players`);
  
  // Create lookup map by team name
  const playersByTeam = new Map<string, any[]>();
  allPlayersWithPIV.forEach((player: any) => {
    const teamName = player.team ?? player.teamName; // Robust team lookup
    if (!teamName) return;
    
    if (!playersByTeam.has(teamName)) {
      playersByTeam.set(teamName, []);
    }
    playersByTeam.get(teamName)!.push(player);
  });
  
  console.log(`✅ Players grouped into ${playersByTeam.size} teams`);
  
  // STEP 6: Load round data once (expensive operation - don't reload for every match)
  console.log('\n📊 Step 5: Loading round data for TIR calculations...');
  const roundDataForTIR = await loader.loadRoundData(options.eventFilter);
  console.log(`✅ Loaded ${roundDataForTIR.length} rounds`);
  
  // STEP 7: Build training examples by extracting features for each match
  console.log('\n🔬 Step 6: Extracting features for each match...');
  console.log(`  Processing ${filteredMatches.length} matches...`);
  
  const examples: TrainingExample[] = [];
  const featureExtractionErrors: Array<{matchId: string, error: string}> = [];
  
  for (let i = 0; i < filteredMatches.length; i++) {
    const match = filteredMatches[i];
    
    if (i % 10 === 0) {
      console.log(`  Progress: ${i}/${filteredMatches.length} (${((i/filteredMatches.length)*100).toFixed(1)}%)`);
    }
    
    try {
      const winnerName = teamIdToName.get(match.winner_team_id)!;
      const defeatedName = teamIdToName.get(match.defeated_team_id)!;
      
      // Get players with authentic PIV from calculated data (if in managed_players)
      let team1Players = playersByTeam.get(winnerName) || [];
      let team2Players = playersByTeam.get(defeatedName) || [];
      
      // Track whether teams are using fallback data (for TIR calculation path)
      let team1UsesFallback = false;
      let team2UsesFallback = false;
      
      // PHASE 1: If no managed players, use fallback calculations from Supabase
      if (team1Players.length === 0) {
        console.log(`   🔄 Loading fallback players for ${winnerName} (not in managed roster)`);
        const fallbackPlayers = await loadFallbackPlayersForMatch(supabase, match.winner_team_id, winnerName, match.event_id);
        team1Players = fallbackPlayers as any[];
        team1UsesFallback = true;
        if (team1Players.length === 0) {
          featureExtractionErrors.push({
            matchId: match.file_id,
            error: `No Supabase data for ${winnerName} in event ${match.event_id}`
          });
          continue;
        }
      }
      
      if (team2Players.length === 0) {
        console.log(`   🔄 Loading fallback players for ${defeatedName} (not in managed roster)`);
        const fallbackPlayers = await loadFallbackPlayersForMatch(supabase, match.defeated_team_id, defeatedName, match.event_id);
        team2Players = fallbackPlayers as any[];
        team2UsesFallback = true;
        if (team2Players.length === 0) {
          featureExtractionErrors.push({
            matchId: match.file_id,
            error: `No Supabase data for ${defeatedName} in event ${match.event_id}`
          });
          continue;
        }
      }
      
      // Calculate TIR: Use sophisticated calculation for managed teams, simple fallback for unmanaged
      let team1TIR: number;
      let team2TIR: number;
      let team1Synergy: number;
      let team2Synergy: number;
      
      if (team1UsesFallback) {
        // Fallback TIR: Simple average of team PIV
        team1TIR = calculateFallbackTIR(team1Players as Partial<PlayerWithPIV>[]);
        team1Synergy = 0.5; // Default synergy for fallback teams
      } else {
        // Sophisticated TIR: Full calculation with round data
        const team1Rounds = roundDataForTIR.filter((r: any) => 
          r.ctTeam === winnerName || r.tTeam === winnerName
        );
        const team1TIRData = transformToTIRTeamData(winnerName, team1Players, team1Rounds);
        const team1TIRResult = calculateLiveTeamTIR(team1TIRData, team1Rounds);
        team1TIR = team1TIRResult.finalTIRScaled;
        team1Synergy = team1TIRResult.tradeNetworkEfficiency;
      }
      
      if (team2UsesFallback) {
        // Fallback TIR: Simple average of team PIV
        team2TIR = calculateFallbackTIR(team2Players as Partial<PlayerWithPIV>[]);
        team2Synergy = 0.5; // Default synergy for fallback teams
      } else {
        // Sophisticated TIR: Full calculation with round data
        const team2Rounds = roundDataForTIR.filter((r: any) => 
          r.ctTeam === defeatedName || r.tTeam === defeatedName
        );
        const team2TIRData = transformToTIRTeamData(defeatedName, team2Players, team2Rounds);
        const team2TIRResult = calculateLiveTeamTIR(team2TIRData, team2Rounds);
        team2TIR = team2TIRResult.finalTIRScaled;
        team2Synergy = team2TIRResult.tradeNetworkEfficiency;
      }
      
      // Build TeamWithTIR with calculated metrics (authentic or fallback)
      const team1: TeamWithTIR = {
        id: String(match.winner_team_id),
        name: winnerName,
        tir: team1TIR,
        sumPIV: team1Players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0),
        synergy: team1Synergy,
        avgPIV: team1Players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0) / team1Players.length,
        topPlayer: team1Players.reduce((best: any, p: any) => (p.piv || 0) > (best.piv || 0) ? p : best, team1Players[0]) as PlayerWithPIV,
        players: team1Players as PlayerWithPIV[]
      };
      
      const team2: TeamWithTIR = {
        id: String(match.defeated_team_id),
        name: defeatedName,
        tir: team2TIR,
        sumPIV: team2Players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0),
        synergy: team2Synergy,
        avgPIV: team2Players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0) / team2Players.length,
        topPlayer: team2Players.reduce((best: any, p: any) => (p.piv || 0) > (best.piv || 0) ? p : best, team2Players[0]) as PlayerWithPIV,
        players: team2Players as PlayerWithPIV[]
      };
      
      // Extract features using the ML feature extraction system with AUTHENTIC DATA
      // Pass cached round data to avoid repeated Supabase queries
      const features = await extractFeatures(
        team1,
        team2,
        team1Players,
        team2Players,
        match.map_name,
        loader,
        roundDataForTIR // Pass cached rounds for performance
      );
      
      // Create training example
      // Note: We always use winner as team1, so label is always 1
      // We'll create a second example with reversed teams (label 0) for balance
      const example: TrainingExample = {
        features,
        label: 1, // Winner (team1) won
        metadata: {
          matchId: match.file_id,
          matchDate: match.match_date,
          team1Name: winnerName,
          team2Name: defeatedName,
          mapName: match.map_name,
          team1Score: match.winner_score,
          team2Score: match.defeated_score
        }
      };
      
      examples.push(example);
      
      // Create reversed example by re-extracting features with swapped teams
      // This ensures deltas and interactions are correctly calculated for the reversed scenario
      const reversedFeatures = await extractFeatures(
        team2, // Defeated team as team1
        team1, // Winner as team2
        team2Players,
        team1Players,
        match.map_name,
        loader,
        roundDataForTIR // Pass cached rounds for performance
      );
      
      const reversedExample: TrainingExample = {
        features: reversedFeatures,
        label: 0, // Team1 (defeated) lost
        metadata: {
          matchId: match.file_id + '_reversed',
          matchDate: match.match_date,
          team1Name: defeatedName,
          team2Name: winnerName,
          mapName: match.map_name,
          team1Score: match.defeated_score,
          team2Score: match.winner_score
        }
      };
      
      examples.push(reversedExample);
      
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      featureExtractionErrors.push({
        matchId: match.file_id,
        error: errorMsg
      });
    }
  }
  
  console.log(`\n✅ Successfully extracted features for ${examples.length} examples (${examples.length / 2} matches)`);
  
  if (featureExtractionErrors.length > 0) {
    console.log(`⚠️  Failed to extract features for ${featureExtractionErrors.length} matches`);
    console.log(`   First error: ${featureExtractionErrors[0].error}`);
  }
  
  // STEP 6: Filter out examples with invalid/missing features
  console.log('\n🔍 Step 6: Data Quality Filtering...');
  const beforeFilterCount = examples.length;
  
  const validExamples = examples.filter(example => {
    // Check all numeric feature values for NaN/undefined/Infinite
    const numericValues = Object.entries(example.features)
      .filter(([key]) => !['team1_name', 'team2_name', 'map_name', 'feature_extraction_date', 'missing_features_count'].includes(key))
      .map(([_, value]) => value);
    
    // Check if any feature is invalid
    const hasInvalidFeature = numericValues.some(val => 
      val === undefined || val === null || isNaN(val as number) || !isFinite(val as number)
    );
    
    if (hasInvalidFeature) {
      // Count how many features are missing/invalid
      const invalidCount = numericValues.filter(val => 
        val === undefined || val === null || isNaN(val as number) || !isFinite(val as number)
      ).length;
      
      console.log(`   ❌ Dropping match ${example.metadata.matchId}: ${invalidCount} invalid features`);
      return false;
    }
    
    return true;
  });
  
  const droppedCount = beforeFilterCount - validExamples.length;
  const droppedRate = (droppedCount / beforeFilterCount * 100).toFixed(1);
  
  console.log(`   ✅ Data quality check complete:`);
  console.log(`      Valid examples: ${validExamples.length}`);
  console.log(`      Dropped examples: ${droppedCount} (${droppedRate}%)`);
  
  if (validExamples.length === 0) {
    throw new Error('All examples were filtered out due to invalid features. Check feature extraction logic.');
  }
  
  if (droppedCount > beforeFilterCount * 0.5) {
    console.warn(`   ⚠️  WARNING: Over 50% of examples were dropped due to data quality issues.`);
    console.warn(`      This indicates systematic problems with feature extraction or missing data.`);
  }
  
  // Use validExamples for the rest of the pipeline
  const examples_clean = validExamples;
  
  // STEP 7: Generate dataset metadata
  console.log('\n📈 Step 7: Generating dataset metadata...');
  
  const dates = examples_clean.map(ex => ex.metadata.matchDate).sort();
  const mapCounts: Record<string, number> = {};
  const teamSet = new Set<string>();
  
  examples_clean.forEach(ex => {
    const map = ex.metadata.mapName;
    mapCounts[map] = (mapCounts[map] || 0) + 1;
    teamSet.add(ex.metadata.team1Name);
    teamSet.add(ex.metadata.team2Name);
  });
  
  // Use only CORE_FEATURES for metadata (aligned with training pipeline)
  // The full feature object is still stored in examples, but we document which features are actually used
  const CORE_FEATURES = [
    'team1_tir', 'team2_tir', 'team1_avg_piv', 'team2_avg_piv',
    'team1_map_win_rate', 'team2_map_win_rate',
    'team1_win_rate_last10', 'team2_win_rate_last10',
    'delta_tir', 'delta_avg_piv', 'delta_map_win_rate', 'delta_win_rate_last10'
  ];
  
  const dataset: TrainingDataset = {
    examples: examples_clean,
    featureNames: CORE_FEATURES,  // Only core features used in training
    metadata: {
      totalMatches: examples_clean.length / 2, // Divide by 2 since we create pairs
      dateRange: {
        earliest: dates[0],
        latest: dates[dates.length - 1]
      },
      mapDistribution: mapCounts,
      teams: Array.from(teamSet).sort()
    }
  };
  
  console.log('\n📊 Dataset Summary:');
  console.log(`  Total examples: ${dataset.examples.length}`);
  console.log(`  Total matches: ${dataset.metadata.totalMatches}`);
  console.log(`  Features: ${dataset.featureNames.length}`);
  console.log(`  Teams: ${dataset.metadata.teams.length}`);
  console.log(`  Date range: ${dataset.metadata.dateRange.earliest} to ${dataset.metadata.dateRange.latest}`);
  console.log(`  Map distribution:`, mapCounts);
  
  return dataset;
}

/**
 * Split dataset temporally (respecting time ordering)
 * 
 * @param dataset - Full training dataset
 * @param trainRatio - Proportion of examples for training (default 0.7)
 * @param valRatio - Proportion of examples for validation (default 0.15)
 * @param testRatio - Proportion of examples for test (default 0.15)
 * @returns Dataset split into train/val/test
 */
export function splitDatasetTemporal(
  dataset: TrainingDataset,
  trainRatio: number = 0.7,
  valRatio: number = 0.15,
  testRatio: number = 0.15
): DatasetSplit {
  // Sort examples by date (temporal ordering)
  const sorted = [...dataset.examples].sort((a, b) => 
    a.metadata.matchDate.localeCompare(b.metadata.matchDate)
  );
  
  const n = sorted.length;
  const trainSize = Math.floor(n * trainRatio);
  const valSize = Math.floor(n * valRatio);
  
  const train = sorted.slice(0, trainSize);
  const validation = sorted.slice(trainSize, trainSize + valSize);
  const test = sorted.slice(trainSize + valSize);
  
  console.log('\n✂️  Dataset Split (Temporal):');
  console.log(`  Train: ${train.length} examples (${(train.length/n*100).toFixed(1)}%)`);
  console.log(`    Date range: ${train[0].metadata.matchDate} to ${train[train.length-1].metadata.matchDate}`);
  console.log(`  Validation: ${validation.length} examples (${(validation.length/n*100).toFixed(1)}%)`);
  console.log(`    Date range: ${validation[0].metadata.matchDate} to ${validation[validation.length-1].metadata.matchDate}`);
  console.log(`  Test: ${test.length} examples (${(test.length/n*100).toFixed(1)}%)`);
  console.log(`    Date range: ${test[0].metadata.matchDate} to ${test[test.length-1].metadata.matchDate}`);
  
  return { train, validation, test };
}

/**
 * Export dataset to JSON file
 */
export function exportDatasetToJSON(dataset: TrainingDataset, filepath: string): void {
  const fs = require('fs');
  fs.writeFileSync(filepath, JSON.stringify(dataset, null, 2));
  console.log(`\n💾 Dataset exported to: ${filepath}`);
  console.log(`   Size: ${(fs.statSync(filepath).size / 1024 / 1024).toFixed(2)} MB`);
}

/**
 * Export dataset split to separate JSON files
 */
export function exportDatasetSplit(split: DatasetSplit, baseFilepath: string): void {
  const fs = require('fs');
  
  fs.writeFileSync(`${baseFilepath}_train.json`, JSON.stringify(split.train, null, 2));
  fs.writeFileSync(`${baseFilepath}_val.json`, JSON.stringify(split.validation, null, 2));
  fs.writeFileSync(`${baseFilepath}_test.json`, JSON.stringify(split.test, null, 2));
  
  console.log(`\n💾 Dataset split exported:`);
  console.log(`   Train: ${baseFilepath}_train.json`);
  console.log(`   Val: ${baseFilepath}_val.json`);
  console.log(`   Test: ${baseFilepath}_test.json`);
}
