/**
 * ML Feature Extraction System
 * 
 * Extracts comprehensive feature vectors from team/player/match data for ML prediction.
 * All features use AUTHENTIC data from Supabase - no synthetic values.
 * 
 * Feature Categories:
 * 1. Team Baseline Metrics (TIR, PIV stats)
 * 2. Player Aggregations (roles, clutch, consistency)
 * 3. Map-Specific Performance (win rates, side splits)
 * 4. Economic Metrics (efficiency, force buy success)
 * 5. Momentum & Form (recent performance, weighted by recency)
 * 6. Head-to-Head History
 * 7. Contextual Features (fatigue, match density)
 * 8. Interaction Terms (TIR×Form, Econ×Clutch, etc.)
 */

import { TeamWithTIR, PlayerWithPIV } from '../shared/schema';
import { SupabaseDataLoader } from './supabaseDataLoader.js';

export interface FeatureVector {
  // Team Baseline (4 features each = 8 total)
  team1_tir: number;
  team1_avg_piv: number;
  team1_piv_std: number;  // Consistency indicator
  team1_piv_range: number;  // Depth indicator (max-min)
  
  team2_tir: number;
  team2_avg_piv: number;
  team2_piv_std: number;
  team2_piv_range: number;
  
  // Player Aggregations (5 features each = 10 total)
  team1_awp_count: number;
  team1_igl_count: number;
  team1_avg_clutch_rate: number;
  team1_avg_kast: number;
  team1_role_diversity: number;  // Shannon entropy of role distribution
  
  team2_awp_count: number;
  team2_igl_count: number;
  team2_avg_clutch_rate: number;
  team2_avg_kast: number;
  team2_role_diversity: number;
  
  // Map-Specific Performance (4 features each = 8 total, optional)
  team1_map_win_rate: number;
  team1_map_t_rounds_avg: number;
  team1_map_ct_rounds_avg: number;
  team1_map_pick_frequency: number;
  
  team2_map_win_rate: number;
  team2_map_t_rounds_avg: number;
  team2_map_ct_rounds_avg: number;
  team2_map_pick_frequency: number;
  
  // Economic Metrics (3 features each = 6 total)
  team1_econ_efficiency: number;
  team1_force_buy_wr: number;
  team1_full_buy_wr: number;
  
  team2_econ_efficiency: number;
  team2_force_buy_wr: number;
  team2_full_buy_wr: number;
  
  // Momentum & Form (4 features each = 8 total)
  team1_win_rate_last5: number;   // Recency-weighted
  team1_win_rate_last10: number;
  team1_pistol_round_wr: number;
  team1_comeback_factor: number;
  
  team2_win_rate_last5: number;
  team2_win_rate_last10: number;
  team2_pistol_round_wr: number;
  team2_comeback_factor: number;
  
  // Head-to-Head (3 features)
  h2h_win_rate_team1: number;
  h2h_map_win_rate_team1: number;
  h2h_recency_weighted_team1: number;
  
  // Contextual (2 features each = 4 total)
  team1_days_since_last_match: number;
  team1_matches_last_7_days: number;
  
  team2_days_since_last_match: number;
  team2_matches_last_7_days: number;
  
  // Interaction Terms (8 features)
  team1_tir_x_form: number;
  team1_econ_x_clutch: number;
  team1_map_wr_x_overall_wr: number;
  team1_piv_x_recent_form: number;
  
  team2_tir_x_form: number;
  team2_econ_x_clutch: number;
  team2_map_wr_x_overall_wr: number;
  team2_piv_x_recent_form: number;
  
  // Delta Features (relative differences, 8 features)
  delta_tir: number;
  delta_avg_piv: number;
  delta_win_rate_last10: number;
  delta_map_win_rate: number;
  delta_econ_efficiency: number;
  delta_clutch_rate: number;
  delta_kast: number;
  delta_pistol_wr: number;
  
  // Metadata (not used as features, but tracked)
  map_name?: string;
  team1_name: string;
  team2_name: string;
  feature_extraction_date: string;
  missing_features_count: number;  // Data quality indicator
}

export interface MatchHistoryItem {
  file_id: string;
  match_name: string;
  map_name: string;
  match_date: string;
  winner_team_id: number;
  defeated_team_id: number;
  winner_score: number;
  defeated_score: number;
  game_number: string;
  event_id: string | number;
}

/**
 * Extract feature vector for a specific matchup
 */
export async function extractFeatures(
  team1: TeamWithTIR,
  team2: TeamWithTIR,
  team1Players: PlayerWithPIV[],
  team2Players: PlayerWithPIV[],
  mapName?: string,
  supabaseLoader?: SupabaseDataLoader,
  cachedRounds?: any[] // Pre-loaded round data to avoid repeated Supabase queries
): Promise<FeatureVector> {
  console.log(`\n🧬 FEATURE EXTRACTION: ${team1.name} vs ${team2.name}${mapName ? ` on ${mapName}` : ''}`);
  
  const features: Partial<FeatureVector> = {
    team1_name: team1.name,
    team2_name: team2.name,
    map_name: mapName,
    feature_extraction_date: new Date().toISOString(),
    missing_features_count: 0
  };
  
  // === 1. TEAM BASELINE METRICS ===
  console.log('  📊 Extracting team baseline metrics...');
  features.team1_tir = team1.tir || 0;
  features.team2_tir = team2.tir || 0;
  
  // PIV statistics
  const team1PIVs = team1Players.map(p => p.piv || 0).filter(v => v > 0);
  const team2PIVs = team2Players.map(p => p.piv || 0).filter(v => v > 0);
  
  features.team1_avg_piv = team1PIVs.length > 0 
    ? team1PIVs.reduce((sum, piv) => sum + piv, 0) / team1PIVs.length 
    : 0;
  features.team2_avg_piv = team2PIVs.length > 0 
    ? team2PIVs.reduce((sum, piv) => sum + piv, 0) / team2PIVs.length 
    : 0;
    
  features.team1_piv_std = calculateStdDev(team1PIVs);
  features.team2_piv_std = calculateStdDev(team2PIVs);
  
  features.team1_piv_range = team1PIVs.length > 0 
    ? Math.max(...team1PIVs) - Math.min(...team1PIVs) 
    : 0;
  features.team2_piv_range = team2PIVs.length > 0 
    ? Math.max(...team2PIVs) - Math.min(...team2PIVs) 
    : 0;
  
  console.log(`    Team1: TIR=${features.team1_tir.toFixed(2)}, Avg PIV=${features.team1_avg_piv.toFixed(2)}, PIV Std=${features.team1_piv_std.toFixed(2)}`);
  console.log(`    Team2: TIR=${features.team2_tir.toFixed(2)}, Avg PIV=${features.team2_avg_piv.toFixed(2)}, PIV Std=${features.team2_piv_std.toFixed(2)}`);
  
  // === 2. PLAYER AGGREGATIONS ===
  console.log('  👥 Extracting player aggregation features...');
  const team1Roles = team1Players.map((p: any) => ({ tRole: p.tRole, ctRole: p.ctRole, isIGL: p.isIGL }));
  const team2Roles = team2Players.map((p: any) => ({ tRole: p.tRole, ctRole: p.ctRole, isIGL: p.isIGL }));
  
  features.team1_awp_count = team1Roles.filter(r => r.tRole === 'AWP' || r.ctRole === 'AWP').length;
  features.team2_awp_count = team2Roles.filter(r => r.tRole === 'AWP' || r.ctRole === 'AWP').length;
  
  features.team1_igl_count = team1Roles.filter(r => r.isIGL).length;
  features.team2_igl_count = team2Roles.filter(r => r.isIGL).length;
  
  // Clutch rates and KAST from player data
  const team1ClutchKAST = await extractPlayerMetrics(team1Players, supabaseLoader);
  const team2ClutchKAST = await extractPlayerMetrics(team2Players, supabaseLoader);
  
  features.team1_avg_clutch_rate = team1ClutchKAST.avgClutchRate;
  features.team2_avg_clutch_rate = team2ClutchKAST.avgClutchRate;
  features.team1_avg_kast = team1ClutchKAST.avgKAST;
  features.team2_avg_kast = team2ClutchKAST.avgKAST;
  
  // Role diversity (Shannon entropy)
  features.team1_role_diversity = calculateRoleDiversity(team1Roles);
  features.team2_role_diversity = calculateRoleDiversity(team2Roles);
  
  console.log(`    Team1: AWP=${features.team1_awp_count}, IGL=${features.team1_igl_count}, Clutch=${features.team1_avg_clutch_rate.toFixed(2)}, KAST=${features.team1_avg_kast.toFixed(2)}`);
  console.log(`    Team2: AWP=${features.team2_awp_count}, IGL=${features.team2_igl_count}, Clutch=${features.team2_avg_clutch_rate.toFixed(2)}, KAST=${features.team2_avg_kast.toFixed(2)}`);
  
  // === 3. MAP-SPECIFIC PERFORMANCE ===
  if (mapName && supabaseLoader) {
    console.log(`  🗺️  Extracting map-specific features for ${mapName}...`);
    const team1MapStats = await extractMapStats(team1.id, mapName, team1.name, supabaseLoader);
    const team2MapStats = await extractMapStats(team2.id, mapName, team2.name, supabaseLoader);
    
    features.team1_map_win_rate = team1MapStats.winRate;
    features.team1_map_t_rounds_avg = team1MapStats.tRoundsAvg;
    features.team1_map_ct_rounds_avg = team1MapStats.ctRoundsAvg;
    features.team1_map_pick_frequency = team1MapStats.pickFrequency;
    
    features.team2_map_win_rate = team2MapStats.winRate;
    features.team2_map_t_rounds_avg = team2MapStats.tRoundsAvg;
    features.team2_map_ct_rounds_avg = team2MapStats.ctRoundsAvg;
    features.team2_map_pick_frequency = team2MapStats.pickFrequency;
    
    console.log(`    Team1 on ${mapName}: WR=${(features.team1_map_win_rate * 100).toFixed(1)}%, T-Rounds=${features.team1_map_t_rounds_avg.toFixed(1)}, CT-Rounds=${features.team1_map_ct_rounds_avg.toFixed(1)}, PickFreq=${(features.team1_map_pick_frequency * 100).toFixed(1)}%`);
    console.log(`    Team2 on ${mapName}: WR=${(features.team2_map_win_rate * 100).toFixed(1)}%, T-Rounds=${features.team2_map_t_rounds_avg.toFixed(1)}, CT-Rounds=${features.team2_map_ct_rounds_avg.toFixed(1)}, PickFreq=${(features.team2_map_pick_frequency * 100).toFixed(1)}%`);
    
    // Check if all map features are zero (data quality warning)
    const allZero = features.team1_map_win_rate === 0 && features.team2_map_win_rate === 0 &&
                    features.team1_map_t_rounds_avg === 0 && features.team2_map_t_rounds_avg === 0 &&
                    features.team1_map_ct_rounds_avg === 0 && features.team2_map_ct_rounds_avg === 0;
    if (allZero) {
      console.warn(`    ⚠️  ALL MAP FEATURES ARE ZERO - No authentic data for ${mapName}! Model will ignore map selection.`);
    }
  } else {
    // No map selected - set to zero to indicate missing data
    features.team1_map_win_rate = 0;
    features.team1_map_t_rounds_avg = 0;
    features.team1_map_ct_rounds_avg = 0;
    features.team1_map_pick_frequency = 0;
    
    features.team2_map_win_rate = 0;
    features.team2_map_t_rounds_avg = 0;
    features.team2_map_ct_rounds_avg = 0;
    features.team2_map_pick_frequency = 0;
    
    console.log(`    ⚠️  No map specified - all map features set to 0`);
  }
  
  // === 4. ECONOMIC METRICS ===
  console.log('  💰 Extracting economic metrics...');
  if (supabaseLoader) {
    const team1EconMetrics = await extractEconomicMetrics(team1.name, supabaseLoader, cachedRounds);
    const team2EconMetrics = await extractEconomicMetrics(team2.name, supabaseLoader, cachedRounds);
    
    features.team1_econ_efficiency = team1EconMetrics.econEfficiency;
    features.team1_force_buy_wr = team1EconMetrics.forceRoundWR;
    features.team1_full_buy_wr = team1EconMetrics.fullBuyWR;
    
    features.team2_econ_efficiency = team2EconMetrics.econEfficiency;
    features.team2_force_buy_wr = team2EconMetrics.forceRoundWR;
    features.team2_full_buy_wr = team2EconMetrics.fullBuyWR;
    
    console.log(`    Team1 Econ: Efficiency=${features.team1_econ_efficiency.toFixed(2)}, Force WR=${(features.team1_force_buy_wr * 100).toFixed(1)}%`);
    console.log(`    Team2 Econ: Efficiency=${features.team2_econ_efficiency.toFixed(2)}, Force WR=${(features.team2_force_buy_wr * 100).toFixed(1)}%`);
  } else {
    // No loader - cannot get authentic economic data
    features.team1_econ_efficiency = 0;
    features.team1_force_buy_wr = 0;
    features.team1_full_buy_wr = 0;
    
    features.team2_econ_efficiency = 0;
    features.team2_force_buy_wr = 0;
    features.team2_full_buy_wr = 0;
  }
  
  // === 5. MOMENTUM & FORM ===
  console.log('  📈 Extracting momentum & form features...');
  if (supabaseLoader) {
    const team1Form = await extractFormMetrics(team1.id, team1.name, supabaseLoader, cachedRounds);
    const team2Form = await extractFormMetrics(team2.id, team2.name, supabaseLoader, cachedRounds);
    
    features.team1_win_rate_last5 = team1Form.winRateLast5;
    features.team1_win_rate_last10 = team1Form.winRateLast10;
    features.team1_pistol_round_wr = team1Form.pistolRoundWR;
    features.team1_comeback_factor = team1Form.comebackFactor;
    
    features.team2_win_rate_last5 = team2Form.winRateLast5;
    features.team2_win_rate_last10 = team2Form.winRateLast10;
    features.team2_pistol_round_wr = team2Form.pistolRoundWR;
    features.team2_comeback_factor = team2Form.comebackFactor;
    
    console.log(`    Team1 Form: Last5=${(features.team1_win_rate_last5 * 100).toFixed(1)}%, Last10=${(features.team1_win_rate_last10 * 100).toFixed(1)}%`);
    console.log(`    Team2 Form: Last5=${(features.team2_win_rate_last5 * 100).toFixed(1)}%, Last10=${(features.team2_win_rate_last10 * 100).toFixed(1)}%`);
  } else {
    // No loader - cannot get authentic form data
    features.team1_win_rate_last5 = 0;
    features.team1_win_rate_last10 = 0;
    features.team1_pistol_round_wr = 0;
    features.team1_comeback_factor = 0;
    
    features.team2_win_rate_last5 = 0;
    features.team2_win_rate_last10 = 0;
    features.team2_pistol_round_wr = 0;
    features.team2_comeback_factor = 0;
  }
  
  // === 6. HEAD-TO-HEAD ===
  console.log('  ⚔️  Extracting head-to-head features...');
  if (supabaseLoader) {
    const h2hStats = await extractH2HStats(team1.id, team2.id, team1.name, team2.name, mapName, supabaseLoader);
    features.h2h_win_rate_team1 = h2hStats.overallWinRate;
    features.h2h_map_win_rate_team1 = h2hStats.mapWinRate;
    features.h2h_recency_weighted_team1 = h2hStats.recencyWeightedWR;
    
    console.log(`    H2H: Overall=${(features.h2h_win_rate_team1 * 100).toFixed(1)}%, Map-specific=${(features.h2h_map_win_rate_team1 * 100).toFixed(1)}%`);
  } else {
    // No loader - cannot get authentic H2H data
    features.h2h_win_rate_team1 = 0;
    features.h2h_map_win_rate_team1 = 0;
    features.h2h_recency_weighted_team1 = 0;
  }
  
  // === 7. CONTEXTUAL FEATURES ===
  console.log('  🕐 Extracting contextual features...');
  if (supabaseLoader) {
    const team1Context = await extractContextualFeatures(team1.id, team1.name, supabaseLoader);
    const team2Context = await extractContextualFeatures(team2.id, team2.name, supabaseLoader);
    
    features.team1_days_since_last_match = team1Context.daysSinceLastMatch;
    features.team1_matches_last_7_days = team1Context.matchesLast7Days;
    
    features.team2_days_since_last_match = team2Context.daysSinceLastMatch;
    features.team2_matches_last_7_days = team2Context.matchesLast7Days;
    
    console.log(`    Team1: ${features.team1_days_since_last_match} days rest, ${features.team1_matches_last_7_days} matches last 7d`);
    console.log(`    Team2: ${features.team2_days_since_last_match} days rest, ${features.team2_matches_last_7_days} matches last 7d`);
  } else {
    // No loader - cannot get authentic contextual data
    features.team1_days_since_last_match = 0;
    features.team1_matches_last_7_days = 0;
    features.team2_days_since_last_match = 0;
    features.team2_matches_last_7_days = 0;
  }
  
  // === 8. INTERACTION TERMS ===
  console.log('  🔗 Computing interaction features...');
  features.team1_tir_x_form = features.team1_tir * features.team1_win_rate_last10;
  features.team1_econ_x_clutch = features.team1_econ_efficiency * features.team1_avg_clutch_rate;
  features.team1_map_wr_x_overall_wr = features.team1_map_win_rate * features.team1_win_rate_last10;
  features.team1_piv_x_recent_form = features.team1_avg_piv * features.team1_win_rate_last5;
  
  features.team2_tir_x_form = features.team2_tir * features.team2_win_rate_last10;
  features.team2_econ_x_clutch = features.team2_econ_efficiency * features.team2_avg_clutch_rate;
  features.team2_map_wr_x_overall_wr = features.team2_map_win_rate * features.team2_win_rate_last10;
  features.team2_piv_x_recent_form = features.team2_avg_piv * features.team2_win_rate_last5;
  
  // === 9. DELTA FEATURES (Relative Differences) ===
  console.log('  📐 Computing delta features...');
  features.delta_tir = features.team1_tir - features.team2_tir;
  features.delta_avg_piv = features.team1_avg_piv - features.team2_avg_piv;
  features.delta_win_rate_last10 = features.team1_win_rate_last10 - features.team2_win_rate_last10;
  features.delta_map_win_rate = features.team1_map_win_rate - features.team2_map_win_rate;
  features.delta_econ_efficiency = features.team1_econ_efficiency - features.team2_econ_efficiency;
  features.delta_clutch_rate = features.team1_avg_clutch_rate - features.team2_avg_clutch_rate;
  features.delta_kast = features.team1_avg_kast - features.team2_avg_kast;
  features.delta_pistol_wr = features.team1_pistol_round_wr - features.team2_pistol_round_wr;
  
  console.log(`    Deltas: TIR=${features.delta_tir.toFixed(2)}, PIV=${features.delta_avg_piv.toFixed(2)}, Form=${features.delta_win_rate_last10.toFixed(2)}`);
  
  // Count missing features
  features.missing_features_count = countMissingFeatures(features as FeatureVector);
  
  console.log(`✅ Feature extraction complete: ${Object.keys(features).length} features, ${features.missing_features_count} missing`);
  
  return features as FeatureVector;
}

// ============= HELPER FUNCTIONS =============

function calculateStdDev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
  return Math.sqrt(variance);
}

function calculateRoleDiversity(roles: Array<{ tRole: string, ctRole: string, isIGL: boolean }>): number {
  // Shannon entropy of role distribution
  const roleCounts: Record<string, number> = {};
  roles.forEach(r => {
    roleCounts[r.tRole] = (roleCounts[r.tRole] || 0) + 1;
    roleCounts[r.ctRole] = (roleCounts[r.ctRole] || 0) + 1;
  });
  
  const total = Object.values(roleCounts).reduce((sum, count) => sum + count, 0);
  if (total === 0) return 0;
  
  let entropy = 0;
  Object.values(roleCounts).forEach(count => {
    const p = count / total;
    if (p > 0) entropy -= p * Math.log2(p);
  });
  
  return entropy;
}

async function extractPlayerMetrics(
  players: PlayerWithPIV[],
  loader?: SupabaseDataLoader
): Promise<{ avgClutchRate: number, avgKAST: number }> {
  if (players.length === 0) {
    return { avgClutchRate: 0, avgKAST: 0 };
  }
  
  if (!loader) {
    // No loader = no authentic data possible, return zeros instead of approximations
    return { avgClutchRate: 0, avgKAST: 0 };
  }
  
  try {
    // Calculate clutch rate from available clutchWins/clutchAttempts in PlayerWithPIV
    const clutchRates: number[] = [];
    players.forEach(p => {
      if (p.clutchAttempts && p.clutchAttempts > 0) {
        const clutchRate = (p.clutchWins || 0) / p.clutchAttempts;
        clutchRates.push(clutchRate);
      }
    });
    
    const avgClutchRate = clutchRates.length > 0
      ? clutchRates.reduce((sum, c) => sum + c, 0) / clutchRates.length
      : 0;
    
    // Query KAST from Supabase general_stats table
    let avgKAST = 0;
    try {
      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
      
      if (!supabaseUrl || !supabaseKey) {
        console.warn('Supabase credentials not available - KAST will be 0');
        return { avgClutchRate, avgKAST: 0 };
      }
      
      const supabase = createClient(supabaseUrl, supabaseKey);
      const steamIds = players.map(p => p.id).filter(Boolean);
      
      if (steamIds.length > 0) {
        const { data: kastData, error } = await supabase
          .from('general_stats')
          .select('kast_t_side, kast_ct_side, steam_id::text')
          .in('steam_id::text', steamIds);
        
        if (!error && kastData && kastData.length > 0) {
          const kastValues = kastData
            .map(row => (row.kast_t_side + row.kast_ct_side) / 2)
            .filter(k => k > 0);
          
          avgKAST = kastValues.length > 0
            ? kastValues.reduce((sum, k) => sum + k, 0) / kastValues.length
            : 0;
        }
      }
    } catch (kastError) {
      console.warn('Could not query KAST data:', kastError);
      avgKAST = 0;
    }
    
    return { avgClutchRate, avgKAST };
  } catch (error) {
    console.error('Error extracting player metrics:', error);
    return { avgClutchRate: 0, avgKAST: 0 };
  }
}

async function extractEconomicMetrics(
  teamName: string,
  loader: SupabaseDataLoader,
  cachedRounds?: any[] // Optional pre-loaded rounds to avoid repeated queries
): Promise<{ econEfficiency: number, forceRoundWR: number, fullBuyWR: number }> {
  try {
    // Use cached rounds if provided, otherwise load from Supabase
    let allRounds: any[];
    
    if (cachedRounds && cachedRounds.length > 0) {
      allRounds = cachedRounds;
    } else {
      // Validate Supabase credentials exist
      const supabaseUrl = process.env.SUPABASE_URL;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
      
      if (!supabaseUrl || !supabaseKey) {
        throw new Error('Supabase credentials required for authentic economic metrics');
      }
      
      // Load round data from Supabase
      const { loadRoundData } = await import('./roundAnalytics.js');
      allRounds = await loadRoundData();
    }
    
    // Filter rounds for this team
    const teamRounds = allRounds.filter(r => 
      r.ctTeam === teamName || r.tTeam === teamName
    );
    
    if (teamRounds.length === 0) {
      // No rounds found - return zeros to indicate missing data
      return { econEfficiency: 0, forceRoundWR: 0, fullBuyWR: 0 };
    }
    
    // Calculate economy metrics using existing function
    let forceRounds = 0, forceWins = 0;
    let fullBuyRounds = 0, fullBuyWins = 0;
    let totalWins = 0, totalSpent = 0;
    
    teamRounds.forEach(round => {
      const isCT = round.ctTeam === teamName;
      const isT = round.tTeam === teamName;
      const isWinner = round.winnerTeam === teamName;
      
      if (isCT) {
        totalSpent += round.ctEquipValue || 0;
        if (isWinner) totalWins++;
        
        if (round.ctBuyType === 'Semi-Buy' || round.ctBuyType === 'Force Buy') {
          forceRounds++;
          if (isWinner) forceWins++;
        } else if (round.ctBuyType === 'Full Buy') {
          fullBuyRounds++;
          if (isWinner) fullBuyWins++;
        }
      }
      
      if (isT) {
        totalSpent += round.tEquipValue || 0;
        if (isWinner) totalWins++;
        
        if (round.tBuyType === 'Semi-Buy' || round.tBuyType === 'Force Buy') {
          forceRounds++;
          if (isWinner) forceWins++;
        } else if (round.tBuyType === 'Full Buy') {
          fullBuyRounds++;
          if (isWinner) fullBuyWins++;
        }
      }
    });
    
    const econEfficiency = totalSpent > 0 ? (totalWins / totalSpent) * 100000 : 0;
    const forceRoundWR = forceRounds > 0 ? forceWins / forceRounds : 0;
    const fullBuyWR = fullBuyRounds > 0 ? fullBuyWins / fullBuyRounds : 0;
    
    // Normalize econ efficiency to 0-1 range (typical values 0.1-1.5)
    const normalizedEconEfficiency = Math.min(1.0, Math.max(0.0, econEfficiency / 1.5));
    
    return {
      econEfficiency: normalizedEconEfficiency,
      forceRoundWR,
      fullBuyWR
    };
  } catch (error) {
    console.error('Error extracting economic metrics:', error);
    throw error; // Bubble up instead of defaulting
  }
}

async function extractMapStats(
  teamId: number | string,
  mapName: string,
  teamName: string,
  loader: SupabaseDataLoader
): Promise<{ winRate: number, tRoundsAvg: number, ctRoundsAvg: number, pickFrequency: number }> {
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
    
    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Supabase credentials required for authentic map stats');
    }
    
    const supabase = createClient(supabaseUrl, supabaseKey);
    const teamIdNum = typeof teamId === 'string' ? parseInt(teamId) : teamId;
    
    // CRITICAL: Validate teamIdNum before using in query - NaN causes bigint parse errors
    if (teamIdNum === undefined || teamIdNum === null || isNaN(teamIdNum)) {
      console.warn(`      ⚠️  Invalid teamId for ${teamName} (raw: ${teamId}, parsed: ${teamIdNum}) - returning zeros`);
      return { winRate: 0, tRoundsAvg: 0, ctRoundsAvg: 0, pickFrequency: 0 };
    }
    
    console.log(`      🔍 Querying matches for team ${teamName} (ID=${teamIdNum}) on map "${mapName}"...`);
    
    // Query matches on this specific map where this team played
    const { data: matches, error } = await supabase
      .from('matches')
      .select('file_id, map_name, winner_team_id, defeated_team_id, winner_score, defeated_score')
      .eq('map_name', mapName)
      .or(`winner_team_id.eq.${teamIdNum},defeated_team_id.eq.${teamIdNum}`)
      .limit(50); // Last 50 matches on this map
      
    if (error) {
      console.error(`      ❌ Map stats query error: ${error.message}`);
      throw new Error(`Map stats query error: ${error.message}`);
    }
    
    console.log(`      📊 Found ${matches?.length || 0} matches for ${teamName} on ${mapName}`);
    
    if (!matches || matches.length === 0) {
      // No matches found - return zeros to indicate missing data
      console.warn(`      ⚠️  NO MATCHES FOUND for ${teamName} on ${mapName} - returning zeros`);
      return { winRate: 0, tRoundsAvg: 0, ctRoundsAvg: 0, pickFrequency: 0 };
    }
    
    const wins = matches.filter(m => m.winner_team_id === teamIdNum).length;
    const winRate = wins / matches.length;
    
    // Query round data for T/CT side splits
    let tRoundsAvg = 0;
    let ctRoundsAvg = 0;
    
    try {
      const { loadRoundData } = await import('./roundAnalytics.js');
      const allRounds = await loadRoundData();
      
      // Filter rounds for this team on this map
      const mapRounds = allRounds.filter(r => 
        r.map === mapName && 
        (r.ctTeam === teamName || r.tTeam === teamName)
      );
      
      if (mapRounds.length > 0) {
        const tRounds = mapRounds.filter(r => r.tTeam === teamName && r.winnerTeam === teamName);
        const ctRounds = mapRounds.filter(r => r.ctTeam === teamName && r.winnerTeam === teamName);
        
        const totalTRounds = mapRounds.filter(r => r.tTeam === teamName).length;
        const totalCTRounds = mapRounds.filter(r => r.ctTeam === teamName).length;
        
        tRoundsAvg = totalTRounds > 0 ? tRounds.length / (mapRounds.length / 2) * 15 : 0; // Normalize to per-match
        ctRoundsAvg = totalCTRounds > 0 ? ctRounds.length / (mapRounds.length / 2) * 15 : 0;
      }
    } catch (roundError) {
      console.warn('Could not load round data for side splits:', roundError);
      // Leave as zeros rather than approximating
    }
    
    // Calculate pick frequency from authentic total matches
    let pickFrequency = 0;
    try {
      // Query total matches for this team to get authentic denominator
      const { count, error: totalError } = await supabase
        .from('matches')
        .select('*', { count: 'exact', head: true })
        .or(`winner_team_id.eq.${teamIdNum},defeated_team_id.eq.${teamIdNum}`);
      
      if (!totalError && count !== null && count > 0) {
        pickFrequency = matches.length / count;
      }
    } catch (freqError) {
      console.warn('Could not calculate pick frequency:', freqError);
      pickFrequency = 0;
    }
    
    return {
      winRate,
      tRoundsAvg,
      ctRoundsAvg,
      pickFrequency
    };
  } catch (error) {
    console.error('Error extracting map stats:', error);
    throw error; // Bubble up instead of defaulting
  }
}

async function extractFormMetrics(
  teamId: number | string,
  teamName: string,
  loader: SupabaseDataLoader,
  cachedRounds?: any[] // Optional pre-loaded rounds to avoid repeated queries
): Promise<{ winRateLast5: number, winRateLast10: number, pistolRoundWR: number, comebackFactor: number }> {
  try {
    // Use loadMatchHistory to get recent matches
    const history = await loader.loadMatchHistory(teamName, 15); // Get last 15 for recency weighting
    
    if (history.length === 0) {
      // No matches found - return zeros to indicate missing data
      return { winRateLast5: 0, winRateLast10: 0, pistolRoundWR: 0, comebackFactor: 0 };
    }
    
    const teamIdNum = typeof teamId === 'string' ? parseInt(teamId) : teamId;
    
    // Calculate win rates with recency weighting
    const last5 = history.slice(0, 5);
    const last10 = history.slice(0, 10);
    
    const wins5 = last5.filter(m => m.winner_team_id === teamIdNum).length;
    const wins10 = last10.filter(m => m.winner_team_id === teamIdNum).length;
    
    // Recency-weighted calculation (more recent = higher weight)
    const winRateLast5Recency = last5.reduce((sum, match, idx) => {
      const weight = 1.0 - (idx * 0.15); // Decay: 1.0, 0.85, 0.70, 0.55, 0.40
      const isWin = match.winner_team_id === teamIdNum ? 1 : 0;
      return sum + (isWin * weight);
    }, 0) / last5.reduce((sum, _, idx) => sum + (1.0 - idx * 0.15), 0);
    
    const winRateLast10Recency = last10.reduce((sum, match, idx) => {
      const weight = 1.0 - (idx * 0.08); // Gentler decay over 10 matches
      const isWin = match.winner_team_id === teamIdNum ? 1 : 0;
      return sum + (isWin * weight);
    }, 0) / last10.reduce((sum, _, idx) => sum + (1.0 - idx * 0.08), 0);
    
    // Pistol round win rate - use cached rounds if available
    let pistolRoundWR = 0; // Initialize to zero (missing data)
    try {
      let allRounds: any[];
      
      if (cachedRounds && cachedRounds.length > 0) {
        allRounds = cachedRounds;
      } else {
        const { loadRoundData } = await import('./roundAnalytics.js');
        allRounds = await loadRoundData();
      }
      
      // Filter pistol rounds (rounds 1 and 16 are pistol rounds in CS2)
      const pistolRounds = allRounds.filter(r => 
        (r.roundNum === 1 || r.roundNum === 16) &&
        (r.ctTeam === teamName || r.tTeam === teamName)
      );
      
      if (pistolRounds.length > 0) {
        const pistolWins = pistolRounds.filter(r => r.winnerTeam === teamName).length;
        pistolRoundWR = pistolWins / pistolRounds.length;
      }
    } catch (roundError) {
      console.warn('Could not load pistol round data:', roundError);
      // pistolRoundWR remains 0
    }
    
    return {
      winRateLast5: winRateLast5Recency,
      winRateLast10: winRateLast10Recency,
      pistolRoundWR,
      comebackFactor: 1.0 - Math.abs(winRateLast10Recency - 0.5) // Teams near 50% show comeback ability
    };
  } catch (error) {
    console.error('Error extracting form metrics:', error);
    throw error; // Bubble up instead of defaulting
  }
}

async function extractH2HStats(
  team1Id: number | string,
  team2Id: number | string,
  team1Name: string,
  team2Name: string,
  mapName: string | undefined,
  loader: SupabaseDataLoader
): Promise<{ overallWinRate: number, mapWinRate: number, recencyWeightedWR: number }> {
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const supabaseUrl = process.env.SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_KEY!;
    const supabase = createClient(supabaseUrl, supabaseKey);
    
    const team1IdNum = typeof team1Id === 'string' ? parseInt(team1Id) : team1Id;
    const team2IdNum = typeof team2Id === 'string' ? parseInt(team2Id) : team2Id;
    
    // CRITICAL: Validate team IDs before using in query - NaN causes bigint parse errors
    if (isNaN(team1IdNum) || isNaN(team2IdNum) || team1IdNum === undefined || team2IdNum === undefined) {
      console.warn(`      ⚠️  Invalid teamIds for H2H (team1: ${team1Id}→${team1IdNum}, team2: ${team2Id}→${team2IdNum}) - returning zeros`);
      return { overallWinRate: 0, mapWinRate: 0, recencyWeightedWR: 0 };
    }
    
    // Query all H2H matches between these two teams
    const { data: h2hMatches, error } = await supabase
      .from('matches')
      .select('file_id, map_name, winner_team_id, defeated_team_id, match_date')
      .or(`and(winner_team_id.eq.${team1IdNum},defeated_team_id.eq.${team2IdNum}),and(winner_team_id.eq.${team2IdNum},defeated_team_id.eq.${team1IdNum})`)
      .order('match_date', { ascending: false })
      .limit(20);
      
    if (error) {
      throw new Error(`H2H query error: ${error.message}`);
    }
    
    if (!h2hMatches || h2hMatches.length === 0) {
      // No H2H matches found - return zeros to indicate missing data
      return { overallWinRate: 0, mapWinRate: 0, recencyWeightedWR: 0 };
    }
    
    // Overall win rate
    const team1Wins = h2hMatches.filter(m => m.winner_team_id === team1IdNum).length;
    const overallWinRate = team1Wins / h2hMatches.length;
    
    // Map-specific win rate
    let mapWinRate = 0;
    if (mapName) {
      const mapMatches = h2hMatches.filter(m => m.map_name === mapName);
      if (mapMatches.length > 0) {
        const mapWins = mapMatches.filter(m => m.winner_team_id === team1IdNum).length;
        mapWinRate = mapWins / mapMatches.length;
      }
    }
    
    // Recency-weighted win rate (more recent matches weighted higher)
    const recencyWeightedWR = h2hMatches.reduce((sum, match, idx) => {
      const weight = 1.0 - (idx * 0.04); // Decay: most recent = 1.0, gradually decreases
      const isWin = match.winner_team_id === team1IdNum ? 1 : 0;
      return sum + (isWin * weight);
    }, 0) / h2hMatches.reduce((sum, _, idx) => sum + (1.0 - idx * 0.04), 0);
    
    return {
      overallWinRate,
      mapWinRate,
      recencyWeightedWR
    };
  } catch (error) {
    console.error('Error extracting H2H stats:', error);
    throw error; // Bubble up instead of defaulting
  }
}

async function extractContextualFeatures(
  teamId: number | string,
  teamName: string,
  loader: SupabaseDataLoader
): Promise<{ daysSinceLastMatch: number, matchesLast7Days: number }> {
  try {
    const history = await loader.loadMatchHistory(teamName, 20);
    
    if (history.length === 0) {
      // No match history - return zeros to indicate missing data
      return { daysSinceLastMatch: 0, matchesLast7Days: 0 };
    }
    
    // Calculate days since last match
    const mostRecentMatch = history[0];
    const lastMatchDate = new Date(mostRecentMatch.match_date);
    const now = new Date();
    const daysSinceLastMatch = Math.floor((now.getTime() - lastMatchDate.getTime()) / (1000 * 60 * 60 * 24));
    
    // Count matches in last 7 days
    const sevenDaysAgo = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000));
    const matchesLast7Days = history.filter(m => {
      const matchDate = new Date(m.match_date);
      return matchDate >= sevenDaysAgo;
    }).length;
    
    return {
      daysSinceLastMatch: Math.max(0, daysSinceLastMatch), // Can't be negative
      matchesLast7Days
    };
  } catch (error) {
    console.error('Error extracting contextual features:', error);
    throw error; // Bubble up instead of defaulting
  }
}

function countMissingFeatures(features: FeatureVector): number {
  let missing = 0;
  Object.entries(features).forEach(([key, value]) => {
    // Only count as missing if null or undefined, not if legitimately zero
    if (key.startsWith('team') || key.startsWith('h2h') || key.startsWith('delta')) {
      if (value === null || value === undefined) {
        missing++;
      }
    }
  });
  return missing;
}

/**
 * Get feature names in order (for model training)
 */
export function getFeatureNames(): string[] {
  const sampleFeatures: FeatureVector = {
    team1_tir: 0,
    team1_avg_piv: 0,
    team1_piv_std: 0,
    team1_piv_range: 0,
    team2_tir: 0,
    team2_avg_piv: 0,
    team2_piv_std: 0,
    team2_piv_range: 0,
    team1_awp_count: 0,
    team1_igl_count: 0,
    team1_avg_clutch_rate: 0,
    team1_avg_kast: 0,
    team1_role_diversity: 0,
    team2_awp_count: 0,
    team2_igl_count: 0,
    team2_avg_clutch_rate: 0,
    team2_avg_kast: 0,
    team2_role_diversity: 0,
    team1_map_win_rate: 0,
    team1_map_t_rounds_avg: 0,
    team1_map_ct_rounds_avg: 0,
    team1_map_pick_frequency: 0,
    team2_map_win_rate: 0,
    team2_map_t_rounds_avg: 0,
    team2_map_ct_rounds_avg: 0,
    team2_map_pick_frequency: 0,
    team1_econ_efficiency: 0,
    team1_force_buy_wr: 0,
    team1_full_buy_wr: 0,
    team2_econ_efficiency: 0,
    team2_force_buy_wr: 0,
    team2_full_buy_wr: 0,
    team1_win_rate_last5: 0,
    team1_win_rate_last10: 0,
    team1_pistol_round_wr: 0,
    team1_comeback_factor: 0,
    team2_win_rate_last5: 0,
    team2_win_rate_last10: 0,
    team2_pistol_round_wr: 0,
    team2_comeback_factor: 0,
    h2h_win_rate_team1: 0,
    h2h_map_win_rate_team1: 0,
    h2h_recency_weighted_team1: 0,
    team1_days_since_last_match: 0,
    team1_matches_last_7_days: 0,
    team2_days_since_last_match: 0,
    team2_matches_last_7_days: 0,
    team1_tir_x_form: 0,
    team1_econ_x_clutch: 0,
    team1_map_wr_x_overall_wr: 0,
    team1_piv_x_recent_form: 0,
    team2_tir_x_form: 0,
    team2_econ_x_clutch: 0,
    team2_map_wr_x_overall_wr: 0,
    team2_piv_x_recent_form: 0,
    delta_tir: 0,
    delta_avg_piv: 0,
    delta_win_rate_last10: 0,
    delta_map_win_rate: 0,
    delta_econ_efficiency: 0,
    delta_clutch_rate: 0,
    delta_kast: 0,
    delta_pistol_wr: 0,
    team1_name: '',
    team2_name: '',
    feature_extraction_date: '',
    missing_features_count: 0
  };
  
  return Object.keys(sampleFeatures).filter(key => 
    !['team1_name', 'team2_name', 'map_name', 'feature_extraction_date', 'missing_features_count'].includes(key)
  );
}

export function featuresToArray(features: FeatureVector): number[] {
  const featureNames = getFeatureNames();
  return featureNames.map(name => (features as any)[name] || 0);
}
