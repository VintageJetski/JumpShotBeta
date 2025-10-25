import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

export interface MapStats {
  gamesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  avgRoundsWon: number;
  avgScore: number;
  ctWinRate: number;
  tWinRate: number;
  lastPlayed?: string;
  pickRate: number;
}

export interface MapPoolAnalysis {
  teamName: string;
  mapPool: {
    [mapName: string]: MapStats;
  };
  instaBans: string[];
  favoriteMaps: string[];
  weakMaps: string[];
  totalMatches: number;
}

export const CS2_MAPS = ['ancient', 'anubis', 'inferno', 'mirage', 'nuke', 'overpass', 'vertigo', 'dust2'];

/**
 * Normalize team name for matching
 */
function normalizeTeamName(teamName: string): string {
  return teamName.toLowerCase().trim();
}

/**
 * Analyze a team's map pool using clean match data (winner_team_id, defeated_team_id, winner_score, defeated_score)
 */
export async function analyzeMapPool(teamName: string): Promise<MapPoolAnalysis> {
  console.log(`🗺️ Analyzing map pool for ${teamName}...`);

  const normalizedTeam = normalizeTeamName(teamName);

  // Look up team ID from teams table
  const { data: teamData, error: teamError } = await supabase
    .from('teams')
    .select('id, team_clan_name')
    .ilike('team_clan_name', normalizedTeam)
    .limit(1)
    .single();

  if (teamError || !teamData) {
    console.warn(`⚠️ Could not find team ID for ${teamName}, falling back to match_name filtering`);
    
    // Fallback: filter by match_name
    const { data: matches, error: matchesError } = await supabase
      .from('matches')
      .select('file_id, match_name, map_name, match_date, winner_score, defeated_score, game_number, event_id')
      .ilike('match_name', `%${normalizedTeam.replace(/\s+/g, '-')}%`);

    if (matchesError) {
      console.error('Error fetching matches:', matchesError);
      throw matchesError;
    }

    if (!matches || matches.length === 0) {
      console.log(`⚠️ No matches found for ${teamName}`);
      return {
        teamName,
        mapPool: {},
        instaBans: CS2_MAPS,
        favoriteMaps: [],
        weakMaps: [],
        totalMatches: 0
      };
    }

    return analyzeFallbackMapPool(teamName, normalizedTeam, matches);
  }

  const teamId = teamData.id;
  console.log(`✅ Found team ID ${teamId} for ${teamName}`);

  // Get all matches for this team using team ID (clean approach)
  const { data: matches, error: matchesError } = await supabase
    .from('matches')
    .select('file_id, match_name, map_name, match_date, winner_team_id, defeated_team_id, winner_score, defeated_score, game_number, event_id')
    .or(`winner_team_id.eq.${teamId},defeated_team_id.eq.${teamId}`);

  if (matchesError) {
    console.error('Error fetching matches:', matchesError);
    throw matchesError;
  }

  if (!matches || matches.length === 0) {
    console.log(`⚠️ No matches found for ${teamName}`);
    return {
      teamName,
      mapPool: {},
      instaBans: CS2_MAPS,
      favoriteMaps: [],
      weakMaps: [],
      totalMatches: 0
    };
  }

  console.log(`📊 Found ${matches.length} matches for ${teamName}`);

  // Group matches by map and calculate stats using clean score data
  const mapPool: { [mapName: string]: MapStats } = {};
  const mapFileIds: { [key: string]: string[] } = {};

  for (const match of matches) {
    const map = match.map_name.toLowerCase();
    
    // Initialize map if not exists
    if (!mapPool[map]) {
      mapPool[map] = {
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
        avgRoundsWon: 0,
        avgScore: 0,
        ctWinRate: 0,
        tWinRate: 0,
        pickRate: 0
      };
      mapFileIds[map] = [];
    }
    
    mapFileIds[map].push(match.file_id);
    
    // Use team ID to determine if this team won
    const teamWon = match.winner_team_id === teamId;
    const teamScore = teamWon ? match.winner_score : match.defeated_score;
    
    mapPool[map].gamesPlayed++;
    mapPool[map].avgScore += teamScore || 0;
    
    if (teamWon) {
      mapPool[map].wins++;
    } else {
      mapPool[map].losses++;
    }
    
    // Track last played date
    if (match.match_date && (!mapPool[map].lastPlayed || match.match_date > mapPool[map].lastPlayed)) {
      mapPool[map].lastPlayed = match.match_date;
    }
  }

  // For each map, get round results for CT/T side performance
  for (const [mapName, fileIds] of Object.entries(mapFileIds)) {
    const { data: rounds, error: roundsError } = await supabase
      .from('rounds')
      .select('winner_clan_name, ct_team_clan_name, t_team_clan_name, file_id')
      .in('file_id', fileIds);

    if (roundsError) {
      console.error(`Error fetching rounds for ${mapName}:`, roundsError);
      continue;
    }

    if (!rounds || rounds.length === 0) {
      console.log(`⚠️ No rounds found for ${teamName} on ${mapName}`);
      continue;
    }

    // Calculate CT/T side performance
    let ctRoundsPlayed = 0;
    let ctRoundsWon = 0;
    let tRoundsPlayed = 0;
    let tRoundsWon = 0;
    let totalRoundsWon = 0;

    rounds.forEach(round => {
      const isCT = round.ct_team_clan_name?.toLowerCase().includes(teamName.toLowerCase());
      const isT = round.t_team_clan_name?.toLowerCase().includes(teamName.toLowerCase());
      const won = round.winner_clan_name?.toLowerCase().includes(teamName.toLowerCase());

      if (isCT) {
        ctRoundsPlayed++;
        if (won) {
          ctRoundsWon++;
          totalRoundsWon++;
        }
      }

      if (isT) {
        tRoundsPlayed++;
        if (won) {
          tRoundsWon++;
          totalRoundsWon++;
        }
      }
    });

    const ctWinRate = ctRoundsPlayed > 0 ? ctRoundsWon / ctRoundsPlayed : 0;
    const tWinRate = tRoundsPlayed > 0 ? tRoundsWon / tRoundsPlayed : 0;
    const avgRoundsWon = mapPool[mapName].gamesPlayed > 0 ? totalRoundsWon / mapPool[mapName].gamesPlayed : 0;

    mapPool[mapName].ctWinRate = ctWinRate;
    mapPool[mapName].tWinRate = tWinRate;
    mapPool[mapName].avgRoundsWon = avgRoundsWon;
  }

  // Calculate final stats
  for (const [mapName, stats] of Object.entries(mapPool)) {
    stats.winRate = stats.gamesPlayed > 0 ? stats.wins / stats.gamesPlayed : 0;
    stats.pickRate = matches.length > 0 ? stats.gamesPlayed / matches.length : 0;
    stats.avgScore = stats.gamesPlayed > 0 ? stats.avgScore / stats.gamesPlayed : 0;
    
    console.log(`  ${mapName}: ${stats.gamesPlayed} games, ${(stats.winRate * 100).toFixed(1)}% WR, avg score: ${stats.avgScore.toFixed(1)}`);
  }

  // Identify insta-bans (maps never played)
  const playedMaps = Object.keys(mapPool).map(m => m.toLowerCase());
  const instaBans = CS2_MAPS.filter(map => !playedMaps.includes(map));

  // Identify favorite maps (top 3 by win rate + pick rate)
  const mapScores = Object.entries(mapPool).map(([map, stats]) => ({
    map,
    score: stats.winRate * 0.6 + stats.pickRate * 0.4
  }));
  mapScores.sort((a, b) => b.score - a.score);
  const favoriteMaps = mapScores.slice(0, 3).map(m => m.map);

  // Identify weak maps (bottom 3 by win rate)
  const weakMapsSorted = Object.entries(mapPool)
    .filter(([_, stats]) => stats.gamesPlayed >= 2)
    .sort((a, b) => a[1].winRate - b[1].winRate);
  const weakMaps = weakMapsSorted.slice(0, 3).map(m => m[0]);

  console.log(`✅ Map pool analysis complete for ${teamName}`);
  console.log(`   Insta-bans: ${instaBans.join(', ') || 'None'}`);
  console.log(`   Favorites: ${favoriteMaps.join(', ')}`);
  console.log(`   Weak maps: ${weakMaps.join(', ')}`);

  return {
    teamName,
    mapPool,
    instaBans,
    favoriteMaps,
    weakMaps,
    totalMatches: matches.length
  };
}

/**
 * Fallback analysis when team ID not found (uses match_name parsing)
 */
function analyzeFallbackMapPool(
  teamName: string,
  normalizedTeam: string,
  matches: any[]
): MapPoolAnalysis {
  console.warn(`⚠️ Using fallback match_name parsing for ${teamName}`);
  
  const mapPool: { [mapName: string]: MapStats } = {};
  
  for (const match of matches) {
    const map = match.map_name.toLowerCase();
    
    if (!mapPool[map]) {
      mapPool[map] = {
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
        avgRoundsWon: 0,
        avgScore: 0,
        ctWinRate: 0,
        tWinRate: 0,
        pickRate: 0
      };
    }
    
    mapPool[map].gamesPlayed++;
    
    // Estimate from scores (not reliable without team IDs)
    const higherScore = Math.max(match.winner_score || 0, match.defeated_score || 0);
    const lowerScore = Math.min(match.winner_score || 0, match.defeated_score || 0);
    
    mapPool[map].avgScore += (higherScore + lowerScore) / 2;
  }
  
  // Calculate final stats
  for (const stats of Object.values(mapPool)) {
    stats.avgScore = stats.gamesPlayed > 0 ? stats.avgScore / stats.gamesPlayed : 0;
    stats.pickRate = matches.length > 0 ? stats.gamesPlayed / matches.length : 0;
  }
  
  const playedMaps = Object.keys(mapPool).map(m => m.toLowerCase());
  const instaBans = CS2_MAPS.filter(map => !playedMaps.includes(map));
  
  return {
    teamName,
    mapPool,
    instaBans,
    favoriteMaps: [],
    weakMaps: [],
    totalMatches: matches.length
  };
}
