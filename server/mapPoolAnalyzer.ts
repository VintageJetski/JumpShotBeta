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

const CS2_MAPS = ['ancient', 'anubis', 'inferno', 'mirage', 'nuke', 'overpass', 'vertigo', 'dust2'];

/**
 * Analyze a team's map pool using Supabase matches and rounds data
 */
export async function analyzeMapPool(teamName: string): Promise<MapPoolAnalysis> {
  console.log(`🗺️ Analyzing map pool for ${teamName}...`);

  // Step 1: Get all matches for this team from matches table
  const { data: matches, error: matchesError } = await supabase
    .from('matches')
    .select('file_id, map_name, match_name, event_id')
    .ilike('match_name', `%${teamName}%`);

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

  // Step 2: Group matches by map
  const mapMatchCount: { [key: string]: number } = {};
  const mapFileIds: { [key: string]: string[] } = {};

  matches.forEach(match => {
    const map = match.map_name.toLowerCase();
    mapMatchCount[map] = (mapMatchCount[map] || 0) + 1;
    if (!mapFileIds[map]) mapFileIds[map] = [];
    mapFileIds[map].push(match.file_id);
  });

  // Step 3: For each map, get round results
  const mapPool: { [mapName: string]: MapStats } = {};

  for (const [mapName, fileIds] of Object.entries(mapFileIds)) {
    // Get all rounds for this team on this map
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

    // Calculate stats
    let wins = 0;
    let losses = 0;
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

    // Determine match wins/losses (simplified: if team won >50% of rounds)
    const totalRoundsPlayed = ctRoundsPlayed + tRoundsPlayed;
    const roundWinRate = totalRoundsPlayed > 0 ? totalRoundsWon / totalRoundsPlayed : 0;
    
    // Count match results based on file_ids (each file_id is one match)
    const uniqueFileIds = Array.from(new Set(rounds.map(r => r.file_id)));
    
    for (const fileId of uniqueFileIds) {
      const matchRounds = rounds.filter(r => r.file_id === fileId);
      const matchRoundsWon = matchRounds.filter(r => 
        r.winner_clan_name?.toLowerCase().includes(teamName.toLowerCase())
      ).length;
      const matchRoundsTotal = matchRounds.length;
      
      if (matchRoundsWon > matchRoundsTotal / 2) {
        wins++;
      } else {
        losses++;
      }
    }

    const gamesPlayed = wins + losses;
    const winRate = gamesPlayed > 0 ? wins / gamesPlayed : 0;
    const ctWinRate = ctRoundsPlayed > 0 ? ctRoundsWon / ctRoundsPlayed : 0;
    const tWinRate = tRoundsPlayed > 0 ? tRoundsWon / tRoundsPlayed : 0;
    const avgRoundsWon = gamesPlayed > 0 ? totalRoundsWon / gamesPlayed : 0;

    mapPool[mapName] = {
      gamesPlayed,
      wins,
      losses,
      winRate,
      avgRoundsWon,
      ctWinRate,
      tWinRate,
      pickRate: gamesPlayed / matches.length
    };

    console.log(`  ${mapName}: ${gamesPlayed} games, ${(winRate * 100).toFixed(1)}% WR`);
  }

  // Step 4: Identify insta-bans (maps never played)
  const playedMaps = Object.keys(mapPool).map(m => m.toLowerCase());
  const instaBans = CS2_MAPS.filter(map => !playedMaps.includes(map));

  // Step 5: Identify favorite maps (top 3 by win rate + pick rate)
  const mapScores = Object.entries(mapPool).map(([map, stats]) => ({
    map,
    score: stats.winRate * 0.6 + stats.pickRate * 0.4 // Weight win rate more
  }));
  mapScores.sort((a, b) => b.score - a.score);
  const favoriteMaps = mapScores.slice(0, 3).map(m => m.map);

  // Step 6: Identify weak maps (bottom 3 by win rate)
  const weakMapsSorted = Object.entries(mapPool)
    .filter(([_, stats]) => stats.gamesPlayed >= 2) // Only consider maps with at least 2 games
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
