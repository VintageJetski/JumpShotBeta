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
  
  // STEP 3: Get managed teams from database (for roster filtering)
  console.log('\n👥 Step 3: Loading managed teams...');
  const managedTeamsData = await db.select().from(managedTeams);
  const managedTeamNames = new Set(managedTeamsData.map((t: any) => t.name));
  
  console.log(`✅ Found ${managedTeamNames.size} managed teams in local database`);
  console.log(`   Managed teams: ${Array.from(managedTeamNames).slice(0, 5).join(', ')}${managedTeamNames.size > 5 ? '...' : ''}`);
  
  // STEP 4: Filter matches to only include managed teams
  console.log('\n🔍 Step 4: Filtering matches by managed teams...');
  const filteredMatches = matches.filter(match => {
    const winnerName = teamIdToName.get(match.winner_team_id);
    const defeatedName = teamIdToName.get(match.defeated_team_id);
    
    return winnerName && defeatedName && 
           managedTeamNames.has(winnerName) && 
           managedTeamNames.has(defeatedName);
  });
  
  // Log filtering statistics
  const filterRate = (filteredMatches.length / matches.length * 100).toFixed(1);
  console.log(`✅ Filtered to ${filteredMatches.length} matches between managed teams (${filterRate}% of total)`);
  console.log(`   Excluded ${matches.length - filteredMatches.length} matches involving non-managed teams`);
  
  if (filteredMatches.length === 0) {
    throw new Error('No matches found between managed teams. Consider adding more teams to the managed teams list.');
  }
  
  if (filteredMatches.length < 100) {
    console.warn(`⚠️  WARNING: Only ${filteredMatches.length} matches found.`);
    console.warn(`   This will result in ~${filteredMatches.length * 2} training examples (each match creates 2).`);
    console.warn(`   Recommend at least 500 matches for reliable ML predictions.`);
    console.warn(`   Consider: expanding the managed teams list or adjusting date filters.`);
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
      
      // Get players with authentic PIV from calculated data
      const team1Players = playersByTeam.get(winnerName) || [];
      const team2Players = playersByTeam.get(defeatedName) || [];
      
      if (team1Players.length === 0 || team2Players.length === 0) {
        featureExtractionErrors.push({
          matchId: match.file_id,
          error: `Missing players: ${winnerName} has ${team1Players.length}, ${defeatedName} has ${team2Players.length}`
        });
        continue;
      }
      
      // Filter round data to only include rounds where each team played
      const team1Rounds = roundDataForTIR.filter((r: any) => 
        r.ctTeam === winnerName || r.tTeam === winnerName
      );
      const team2Rounds = roundDataForTIR.filter((r: any) => 
        r.ctTeam === defeatedName || r.tTeam === defeatedName
      );
      
      // Transform to TIRTeamData format and calculate authentic TIR (using team-specific round data)
      const team1TIRData = transformToTIRTeamData(winnerName, team1Players, team1Rounds);
      const team2TIRData = transformToTIRTeamData(defeatedName, team2Players, team2Rounds);
      
      const team1TIRResult = calculateLiveTeamTIR(team1TIRData, team1Rounds);
      const team2TIRResult = calculateLiveTeamTIR(team2TIRData, team2Rounds);
      
      // Build TeamWithTIR with authentic metrics
      const team1: TeamWithTIR = {
        id: String(match.winner_team_id),
        name: winnerName,
        tir: team1TIRResult.finalTIRScaled,
        sumPIV: team1Players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0),
        synergy: team1TIRResult.tradeNetworkEfficiency,
        avgPIV: team1Players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0) / team1Players.length,
        topPlayer: team1Players.reduce((best: any, p: any) => (p.piv || 0) > (best.piv || 0) ? p : best, team1Players[0]) as PlayerWithPIV,
        players: team1Players as PlayerWithPIV[]
      };
      
      const team2: TeamWithTIR = {
        id: String(match.defeated_team_id),
        name: defeatedName,
        tir: team2TIRResult.finalTIRScaled,
        sumPIV: team2Players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0),
        synergy: team2TIRResult.tradeNetworkEfficiency,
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
