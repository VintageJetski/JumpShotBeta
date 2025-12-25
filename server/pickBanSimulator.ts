import { MapPoolAnalysis, MapStats, CS2_MAPS } from './mapPoolAnalyzer';

export interface MapSelection {
  mapName: string;
  favoredTeam: string;
  team1WinRate: number;
  team2WinRate: number;
  team1GamesPlayed: number;
  team2GamesPlayed: number;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

export interface PickBanResult {
  selectedMaps: MapSelection[];
  team1FavoredMap: MapSelection;
  team2FavoredMap: MapSelection;
  neutralMap: MapSelection;
  bannedMaps: string[];
}

/**
 * Calculate a favorability score for a team on a specific map
 * Combines win rate with play frequency (confidence)
 * Score = winRate * sqrt(gamesPlayed) to favor both high WR and experience
 */
function calculateFavorabilityScore(mapStats: MapStats | undefined): number {
  if (!mapStats || mapStats.gamesPlayed < 3) {
    return 0; // Require minimum 3 games for confidence
  }
  
  // Use square root of games played to balance experience with win rate
  // This prevents low-sample outliers from dominating
  const confidenceMultiplier = Math.sqrt(mapStats.gamesPlayed);
  return mapStats.winRate * confidenceMultiplier;
}

/**
 * Calculate neutrality score for a map (how balanced it is between both teams)
 * Lower score = more neutral (similar win rates)
 * Requires both teams to have played the map with sufficient frequency
 */
function calculateNeutralityScore(
  team1Stats: MapStats | undefined,
  team2Stats: MapStats | undefined
): number {
  // Require both teams to have played the map at least 3 times
  if (!team1Stats || !team2Stats || team1Stats.gamesPlayed < 3 || team2Stats.gamesPlayed < 3) {
    return Infinity; // Invalid for neutral selection
  }
  
  // Calculate win rate difference (smaller = more neutral)
  const wrDifference = Math.abs(team1Stats.winRate - team2Stats.winRate);
  
  // Favor maps with high combined play frequency (more data = more confidence)
  const combinedGames = team1Stats.gamesPlayed + team2Stats.gamesPlayed;
  const experienceBonus = 1 / Math.sqrt(combinedGames);
  
  // Neutral score: WR difference + inverse experience (lower is better)
  return wrDifference + experienceBonus;
}

/**
 * Determine confidence level based on sample size
 */
function getConfidence(gamesPlayed: number): 'high' | 'medium' | 'low' {
  if (gamesPlayed >= 10) return 'high';
  if (gamesPlayed >= 5) return 'medium';
  return 'low';
}

/**
 * Simulate pick/ban phase to select maps for a BO3/BO5 series
 * Algorithm:
 * 1. Select Team A's strongest map (high WR + play frequency)
 * 2. Select Team B's strongest map (high WR + play frequency)
 * 3. Select neutral map (closest to 50/50 with high combined play frequency)
 */
export function simulatePickBan(
  team1Name: string,
  team2Name: string,
  team1MapPool: MapPoolAnalysis,
  team2MapPool: MapPoolAnalysis,
  numMaps: number = 3
): PickBanResult {
  console.log(`🎮 Simulating pick/ban for ${team1Name} vs ${team2Name} (${numMaps} maps)`);
  
  // Calculate favorability scores for all maps
  const mapScores: Array<{
    map: string;
    team1Score: number;
    team2Score: number;
    team1Stats: MapStats | undefined;
    team2Stats: MapStats | undefined;
  }> = CS2_MAPS.map(map => ({
    map,
    team1Score: calculateFavorabilityScore(team1MapPool.mapPool[map]),
    team2Score: calculateFavorabilityScore(team2MapPool.mapPool[map]),
    team1Stats: team1MapPool.mapPool[map],
    team2Stats: team2MapPool.mapPool[map]
  }));
  
  // 1. Select Team 1's best map (highest favorability for Team 1, excluding Team 2's insta-bans)
  const team1BestMap = mapScores
    .filter(m => !team2MapPool.instaBans.includes(m.map) && m.team1Score > 0)
    .sort((a, b) => b.team1Score - a.team1Score)[0];
  
  // 2. Select Team 2's best map (highest favorability for Team 2, excluding Team 1's insta-bans and Team 1's pick)
  const team2BestMap = mapScores
    .filter(m => 
      !team1MapPool.instaBans.includes(m.map) && 
      m.map !== team1BestMap?.map && 
      m.team2Score > 0
    )
    .sort((a, b) => b.team2Score - a.team2Score)[0];
  
  // 3. Select neutral map (lowest neutrality score, excluding already picked maps and insta-bans)
  const excludedMaps = [
    team1BestMap?.map, 
    team2BestMap?.map,
    ...team1MapPool.instaBans,
    ...team2MapPool.instaBans
  ].filter(Boolean) as string[];
  
  const neutralMapCandidates = mapScores
    .filter(m => !excludedMaps.includes(m.map))
    .map(m => ({
      ...m,
      neutralityScore: calculateNeutralityScore(m.team1Stats, m.team2Stats)
    }))
    .filter(m => m.neutralityScore !== Infinity)
    .sort((a, b) => a.neutralityScore - b.neutralityScore);
  
  // Build selected maps array based on series format
  const selectedMaps: MapSelection[] = [];
  const bannedMaps: string[] = [];
  
  // Helper to create MapSelection object
  const createMapSelection = (
    mapData: typeof mapScores[0],
    favoredTeam: string,
    reason: string
  ): MapSelection | null => {
    if (!mapData) return null;
    
    const team1Stats = mapData.team1Stats || { winRate: 0, gamesPlayed: 0 } as MapStats;
    const team2Stats = mapData.team2Stats || { winRate: 0, gamesPlayed: 0 } as MapStats;
    
    return {
      mapName: mapData.map,
      favoredTeam,
      team1WinRate: team1Stats.winRate * 100,
      team2WinRate: team2Stats.winRate * 100,
      team1GamesPlayed: team1Stats.gamesPlayed,
      team2GamesPlayed: team2Stats.gamesPlayed,
      confidence: getConfidence(team1Stats.gamesPlayed + team2Stats.gamesPlayed),
      reason
    };
  };
  
  // Select maps based on series format
  if (numMaps === 1) {
    // BO1: Select most neutral map
    const neutralMap = neutralMapCandidates[0];
    if (neutralMap) {
      const selection = createMapSelection(
        neutralMap,
        'neutral',
        `Neutral map: ${(Math.abs((neutralMap.team1Stats?.winRate || 0) - (neutralMap.team2Stats?.winRate || 0)) * 100).toFixed(1)}% WR difference`
      );
      if (selection) selectedMaps.push(selection);
    }
  } else if (numMaps === 3) {
    // BO3: Team1 favored, Team2 favored, Neutral
    if (team1BestMap && team1BestMap.team1Stats) {
      const selection = createMapSelection(
        team1BestMap,
        team1Name,
        `${team1Name}'s strongest map: ${(team1BestMap.team1Stats.winRate * 100).toFixed(1)}% WR in ${team1BestMap.team1Stats.gamesPlayed} games`
      );
      if (selection) selectedMaps.push(selection);
    }
    
    if (team2BestMap && team2BestMap.team2Stats) {
      const selection = createMapSelection(
        team2BestMap,
        team2Name,
        `${team2Name}'s strongest map: ${(team2BestMap.team2Stats.winRate * 100).toFixed(1)}% WR in ${team2BestMap.team2Stats.gamesPlayed} games`
      );
      if (selection) selectedMaps.push(selection);
    }
    
    const neutralMap = neutralMapCandidates[0];
    if (neutralMap && neutralMap.team1Stats && neutralMap.team2Stats) {
      const selection = createMapSelection(
        neutralMap,
        'neutral',
        `Neutral decider: ${(Math.abs(neutralMap.team1Stats.winRate - neutralMap.team2Stats.winRate) * 100).toFixed(1)}% WR difference`
      );
      if (selection) selectedMaps.push(selection);
    }
  } else if (numMaps === 5) {
    // BO5: Team1 favored × 2, Team2 favored × 2, Neutral
    // Get top 2 maps for each team
    const team1Maps = mapScores
      .filter(m => !team2MapPool.instaBans.includes(m.map) && m.team1Score > 0)
      .sort((a, b) => b.team1Score - a.team1Score)
      .slice(0, 2);
    
    const team2Maps = mapScores
      .filter(m => 
        !team1MapPool.instaBans.includes(m.map) && 
        !team1Maps.some(t1 => t1.map === m.map) &&
        m.team2Score > 0
      )
      .sort((a, b) => b.team2Score - a.team2Score)
      .slice(0, 2);
    
    // Add Team1's top 2 maps
    team1Maps.forEach((mapData, index) => {
      if (mapData.team1Stats) {
        const selection = createMapSelection(
          mapData,
          team1Name,
          `${team1Name}'s map #${index + 1}: ${(mapData.team1Stats.winRate * 100).toFixed(1)}% WR`
        );
        if (selection) selectedMaps.push(selection);
      }
    });
    
    // Add Team2's top 2 maps
    team2Maps.forEach((mapData, index) => {
      if (mapData.team2Stats) {
        const selection = createMapSelection(
          mapData,
          team2Name,
          `${team2Name}'s map #${index + 1}: ${(mapData.team2Stats.winRate * 100).toFixed(1)}% WR`
        );
        if (selection) selectedMaps.push(selection);
      }
    });
    
    // Add neutral map (excluding already selected maps)
    const usedMaps = selectedMaps.map(m => m.mapName);
    const neutralMap = neutralMapCandidates.find(m => !usedMaps.includes(m.map));
    if (neutralMap && neutralMap.team1Stats && neutralMap.team2Stats) {
      const selection = createMapSelection(
        neutralMap,
        'neutral',
        `Neutral decider: ${(Math.abs(neutralMap.team1Stats.winRate - neutralMap.team2Stats.winRate) * 100).toFixed(1)}% WR difference`
      );
      if (selection) selectedMaps.push(selection);
    }
  }
  
  // Fill with best available maps if we don't have enough
  while (selectedMaps.length < numMaps) {
    const usedMaps = selectedMaps.map(m => m.mapName);
    const fallbackMap = mapScores
      .filter(m => !usedMaps.includes(m.map) && (m.team1Stats || m.team2Stats))
      .sort((a, b) => (b.team1Score + b.team2Score) - (a.team1Score + a.team2Score))[0];
    
    if (!fallbackMap) break; // No more valid maps available
    
    const selection = createMapSelection(
      fallbackMap,
      'neutral',
      `Fallback map: Insufficient data for balanced selection`
    );
    if (selection) selectedMaps.push(selection);
    else break;
  }
  
  // CRITICAL: Guarantee selectedMaps.length === numMaps (even in zero-data scenarios)
  while (selectedMaps.length < numMaps) {
    const usedMaps = selectedMaps.map(m => m.mapName);
    const placeholderMap = mapScores.find(m => !usedMaps.includes(m.map));
    
    if (!placeholderMap) {
      console.error(`❌ CRITICAL: Ran out of maps (have ${selectedMaps.length}, need ${numMaps})`);
      break;
    }
    
    console.warn(`⚠️ Adding placeholder map ${placeholderMap.map} (no data available)`);
    selectedMaps.push({
      mapName: placeholderMap.map,
      favoredTeam: 'neutral',
      team1WinRate: (placeholderMap.team1Stats?.winRate || 0) * 100,
      team2WinRate: (placeholderMap.team2Stats?.winRate || 0) * 100,
      team1GamesPlayed: placeholderMap.team1Stats?.gamesPlayed || 0,
      team2GamesPlayed: placeholderMap.team2Stats?.gamesPlayed || 0,
      confidence: 'low',
      reason: 'Placeholder: Insufficient map pool data to meet series format requirements'
    });
  }
  
  // Identify banned maps (insta-bans + remaining maps)
  bannedMaps.push(...Array.from(new Set([...team1MapPool.instaBans, ...team2MapPool.instaBans])));
  const remainingMaps = CS2_MAPS.filter(m => 
    !selectedMaps.some(s => s.mapName === m) && !bannedMaps.includes(m)
  );
  bannedMaps.push(...remainingMaps);
  
  console.log(`✅ Selected ${selectedMaps.length} maps:`, selectedMaps.map(m => `${m.mapName} (${m.favoredTeam})`).join(', '));
  
  // Ensure all result fields are non-null with UNIQUE fallbacks
  // Priority: 1) Find explicitly favored map, 2) Fall back to unused map from selectedMaps
  const usedForResult = new Set<string>();
  
  // Team 1's pick - first priority
  const team1Favored = selectedMaps.find(m => m.favoredTeam === team1Name) || selectedMaps[0];
  if (team1Favored) usedForResult.add(team1Favored.mapName);
  
  // Team 2's pick - must be different from team 1's
  let team2Favored = selectedMaps.find(m => m.favoredTeam === team2Name && !usedForResult.has(m.mapName));
  if (!team2Favored) {
    // Fallback: pick any unused map from selectedMaps
    team2Favored = selectedMaps.find(m => !usedForResult.has(m.mapName)) || selectedMaps[1];
  }
  if (team2Favored) usedForResult.add(team2Favored.mapName);
  
  // Neutral/decider - must be different from both picks
  let neutral = selectedMaps.find(m => m.favoredTeam === 'neutral' && !usedForResult.has(m.mapName));
  if (!neutral) {
    // Fallback: pick any remaining unused map
    neutral = selectedMaps.find(m => !usedForResult.has(m.mapName)) || selectedMaps[2] || selectedMaps[0];
  }

  console.log(`📋 Final picks: ${team1Name}=${team1Favored?.mapName}, ${team2Name}=${team2Favored?.mapName}, Decider=${neutral?.mapName}`);

  return {
    selectedMaps,
    team1FavoredMap: team1Favored,
    team2FavoredMap: team2Favored,
    neutralMap: neutral,
    bannedMaps: Array.from(new Set(bannedMaps))
  };
}
