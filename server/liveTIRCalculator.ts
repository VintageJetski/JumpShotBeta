/**
 * Live TIR Calculator - Real-time Team Impact Rating Processing
 * 
 * Handles live TIR calculations using current weightings and authentic tournament data.
 * Processes team-level calculations with PIV data ingestion and dynamic weight application.
 */

import { calculateTeamTIR, type TIRTeamData, type TIRPlayerData, type TIRCalculationResult } from '../shared/tirWeightingCalculations.js';
import { getCurrentTIRWeightings } from '../shared/tirWeightings.js';

// Team data cache for performance
const teamTIRCache = new Map<string, TIRCalculationResult>();
let cacheTimestamp = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

/**
 * Calculate TIR for a single team using current weightings
 */
export function calculateLiveTeamTIR(teamData: TIRTeamData, roundData?: any[]): TIRCalculationResult {
  const cacheKey = `${teamData.name}_${JSON.stringify(getCurrentTIRWeightings())}`;
  const now = Date.now();
  
  // Check cache validity (skip cache if roundData provided for authentic calculations)
  if (!roundData && teamTIRCache.has(cacheKey) && (now - cacheTimestamp) < CACHE_DURATION) {
    const cached = teamTIRCache.get(cacheKey)!;
    console.log(`📊 Using cached TIR for ${teamData.name}: ${cached.finalTIRScaled.toFixed(1)}`);
    return cached;
  }
  
  // Calculate fresh TIR with authentic round data
  const result = calculateTeamTIR(teamData, undefined, roundData);
  
  // Update cache
  teamTIRCache.set(cacheKey, result);
  cacheTimestamp = now;
  
  return result;
}

/**
 * Calculate TIR for multiple teams
 */
export function calculateMultipleTeamTIRs(teams: TIRTeamData[]): TIRCalculationResult[] {
  console.log(`🎯 Calculating TIR for ${teams.length} teams with current weightings`);
  
  const results = teams.map(team => {
    try {
      return calculateLiveTeamTIR(team);
    } catch (error) {
      console.error(`❌ TIR calculation failed for team ${team.name}:`, error);
      return null;
    }
  }).filter((result): result is TIRCalculationResult => result !== null);
  
  console.log(`✅ Successfully calculated TIR for ${results.length}/${teams.length} teams`);
  return results;
}

/**
 * Transform raw player/team data into TIR calculation format
 */
export function transformToTIRTeamData(
  teamName: string,
  rawPlayers: any[],
  roundData: any[]
): TIRTeamData {
  // Transform player data
  console.log(`🔍 transformToTIRTeamData for ${teamName}: ${rawPlayers.length} players`);
  const players: TIRPlayerData[] = rawPlayers.map(player => ({
    id: player.steamId || player.id,
    name: player.name,
    finalPIV: player.finalPIV || player.piv || 0,
    role: player.role || 'Support',
    trade_kills: player.trade_kills || 0,
    trade_deaths: player.trade_deaths || 0,
    deaths: player.deaths || 0,
    assisted_flashes: player.assisted_flashes || 0,
    total_flashes: player.total_flashes || 0,
    adr_t_side: player.adr_t_side || 0,
    adr_ct_side: player.adr_ct_side || 0,
  }));
  
  // Calculate economic performance from round data
  const economicData = calculateTeamEconomicPerformance(teamName, roundData);
  console.log(`🎯 ${teamName} players PIV: [${players.map(p => `${p.name}=${p.finalPIV}`).slice(0,3).join(', ')}...]`);
  
  return {
    name: teamName,
    players,
    ...economicData
  };
}

/**
 * Calculate team economic performance from round data
 */
function calculateTeamEconomicPerformance(teamName: string, roundData: any[]): {
  pistol_wins: number;
  pistol_total: number;
  full_buy_wins: number;
  full_buy_total: number;
  total_rounds: number;
} {
  let pistol_wins = 0;
  let pistol_total = 0;
  let full_buy_wins = 0;
  let full_buy_total = 0;
  
  // Process round data to extract economic performance
  roundData.forEach(round => {
    const isPistolRound = round.roundNum === 1 || round.roundNum === 13;
    const isFullBuyRound = round.CT_buy_type === 'Full' || round.T_buy_type === 'Full';
    const teamWon = round.winner === teamName;
    
    if (isPistolRound) {
      pistol_total++;
      if (teamWon) pistol_wins++;
    }
    
    if (isFullBuyRound) {
      full_buy_total++;
      if (teamWon) full_buy_wins++;
    }
  });
  
  return {
    pistol_wins,
    pistol_total,
    full_buy_wins,
    full_buy_total,
    total_rounds: roundData.length
  };
}

/**
 * Clear TIR cache (used when weightings change)
 */
export function clearTIRCache(): void {
  teamTIRCache.clear();
  cacheTimestamp = 0;
  console.log('🧹 TIR calculation cache cleared');
}

/**
 * Get cached TIR count for debugging
 */
export function getTIRCacheStats(): { cachedTeams: number; cacheAge: number } {
  return {
    cachedTeams: teamTIRCache.size,
    cacheAge: Date.now() - cacheTimestamp
  };
}

/**
 * Validate TIR team data before calculation
 */
export function validateTIRTeamData(teamData: TIRTeamData): boolean {
  if (!teamData.name || teamData.name.trim() === '') {
    console.warn('⚠️ Invalid team data: missing team name');
    return false;
  }
  
  if (!teamData.players || teamData.players.length === 0) {
    console.warn(`⚠️ Invalid team data: ${teamData.name} has no players`);
    return false;
  }
  
  if (teamData.players.length > 5) {
    console.warn(`⚠️ Invalid team data: ${teamData.name} has ${teamData.players.length} players (expected ≤5)`);
    return false;
  }
  
  // Check for required player fields
  const invalidPlayers = teamData.players.filter(player => 
    !player.id || !player.name || typeof player.finalPIV !== 'number'
  );
  
  if (invalidPlayers.length > 0) {
    console.warn(`⚠️ Invalid player data in team ${teamData.name}:`, invalidPlayers.map(p => p.name));
    return false;
  }
  
  return true;
}

/**
 * Get TIR calculation debug info
 */
export function getTIRDebugInfo(teamName: string): any {
  const weights = getCurrentTIRWeightings();
  const cacheStats = getTIRCacheStats();
  
  return {
    teamName,
    currentWeightings: weights,
    cacheStats,
    timestamp: new Date().toISOString()
  };
}