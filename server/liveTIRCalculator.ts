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
  // Transform player data - STANDARD: Extract from rawStats with camelCase
  console.log(`🔍 transformToTIRTeamData for ${teamName}: ${rawPlayers.length} players`);
  const players: TIRPlayerData[] = rawPlayers.map(player => {
    const rawStats = player.rawStats || {};
    
    return {
      id: player.steamId || player.id,
      name: player.name,
      finalPIV: player.finalPIV || player.piv || 0,
      // Use tRole as primary, ctRole as fallback - NO HARDCODED DEFAULTS
      role: player.tRole || player.ctRole || (() => {
        console.warn(`⚠️ Player ${player.name} missing role data - using 'Unknown'`);
        return 'Unknown';
      })(),
      // Extract from rawStats with camelCase
      tradeKills: rawStats.tradeKills || 0,
      tradeDeaths: rawStats.tradeDeaths || 0,
      deaths: rawStats.deaths || 0,
      assistedFlashes: rawStats.assistedFlashes || 0,
      totalFlashes: rawStats.flashesThrown || 0,
      adrTSide: rawStats.adrTSide || 0,
      adrCtSide: rawStats.adrCtSide || 0,
    };
  });
  
  // Calculate economic performance from round data
  const economicData = calculateTeamEconomicPerformance(teamName, roundData);
  console.log(`🎯 ${teamName} players PIV: [${players.map(p => `${p.name}=${p.finalPIV}`).slice(0,3).join(', ')}...]`);
  
  // Aggregate team-level 1v1 clutch stats
  let totalClutch1v1Wins = 0;
  let totalClutch1v1Attempts = 0;
  
  rawPlayers.forEach(player => {
    const clutchByScenario = (player as any).clutchByScenario;
    if (clutchByScenario && clutchByScenario['1v1']) {
      totalClutch1v1Wins += clutchByScenario['1v1'].wins || 0;
      totalClutch1v1Attempts += clutchByScenario['1v1'].attempts || 0;
    }
  });
  
  console.log(`🎯 ${teamName} 1v1 clutch: ${totalClutch1v1Wins}/${totalClutch1v1Attempts} (${totalClutch1v1Attempts > 0 ? ((totalClutch1v1Wins / totalClutch1v1Attempts) * 100).toFixed(1) : 0}%)`);
  
  return {
    name: teamName,
    players,
    ...economicData,
    clutch1v1Wins: totalClutch1v1Wins,
    clutch1v1Attempts: totalClutch1v1Attempts
  };
}

/**
 * Calculate team economic performance from round data - STANDARD: camelCase fields
 */
function calculateTeamEconomicPerformance(teamName: string, roundData: any[]): {
  pistolWins: number;
  pistolTotal: number;
  fullBuyWins: number;
  fullBuyTotal: number;
  totalRounds: number;
} {
  let pistolWins = 0;
  let pistolTotal = 0;
  let fullBuyWins = 0;
  let fullBuyTotal = 0;
  
  // Process round data to extract economic performance
  roundData.forEach(round => {
    // Pistol rounds detected via buyType === 'Pistol' (not boolean, string label)
    const isPistolRound = round.ctBuyType === 'Pistol' || round.tBuyType === 'Pistol';
    const isFullBuyRound = round.ctBuyType === 'Full' || round.tBuyType === 'Full';
    const teamWon = round.winnerTeam === teamName;
    
    if (isPistolRound) {
      pistolTotal++;
      if (teamWon) pistolWins++;
    }
    
    if (isFullBuyRound) {
      fullBuyTotal++;
      if (teamWon) fullBuyWins++;
    }
  });
  
  return {
    pistolWins,
    pistolTotal,
    fullBuyWins,
    fullBuyTotal,
    totalRounds: roundData.length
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