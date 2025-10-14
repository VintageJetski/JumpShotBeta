import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseKey);

/**
 * Normalizes team names for fuzzy matching
 * Handles common aliases and variations
 */
function normalizeTeamName(teamName: string): string {
  const normalized = teamName.toLowerCase().trim();
  
  // Common aliases mapping (database uses simple lowercase names)
  const aliases: Record<string, string> = {
    'navi': 'natus vincere',
    'natus vincere': 'natus vincere',
    'na\'vi': 'natus vincere',
    'vp': 'virtus.pro',
    'virtus pro': 'virtus.pro',
    'virtus.pro': 'virtus.pro',
    'faze': 'faze',
    'faze clan': 'faze',
    'g2': 'g2',
    'g2 esports': 'g2',
    'mouz': 'mouz',
    'mousesports': 'mouz',
    'spirit': 'spirit',
    'team spirit': 'spirit',
    'liquid': 'liquid',
    'team liquid': 'liquid',
    'ence': 'ence',
    'heroic': 'heroic',
    'astralis': 'astralis',
    'vitality': 'vitality',
    'team vitality': 'vitality',
    'fnatic': 'fnatic',
    'big': 'big',
    'nip': 'ninjas in pyjamas',
    'ninjas in pyjamas': 'ninjas in pyjamas',
    'eternal fire': 'eternal fire',
    'eterfire': 'eternal fire',
    'falcons': 'falcons',
    '3dmax': '3dmax',
    'complexity': 'complexity',
    'col': 'complexity',
    'the mongolz': 'the mongolz',
    'mongolz': 'the mongolz',
    'gamerlegion': 'gamerlegion',
    'gl': 'gamerlegion',
    'apeks': 'apeks',
    'aurora': 'aurora',
    'furia': 'furia',
    'natus-vincere': 'natus vincere',
  };
  
  return aliases[normalized] || normalized;
}

/**
 * Checks if a clan name matches the target team (fuzzy matching)
 */
function teamMatchesClan(targetTeam: string, clanName: string | null): boolean {
  if (!clanName) return false;
  
  const normalizedTarget = normalizeTeamName(targetTeam);
  const normalizedClan = clanName.toLowerCase().trim();
  
  // Exact match after normalization
  if (normalizedClan === normalizedTarget) return true;
  
  // Partial match (clan contains team name)
  if (normalizedClan.includes(normalizedTarget)) return true;
  
  // Reverse match (team name contains clan - for abbreviations)
  if (normalizedTarget.includes(normalizedClan)) return true;
  
  return false;
}

export interface HeadToHeadMatch {
  matchName: string;
  mapName: string;
  winner: string;
  team1Rounds: number;
  team2Rounds: number;
  date?: string;
}

export interface MapHeadToHead {
  mapName: string;
  team1Wins: number;
  team2Wins: number;
  totalGames: number;
  team1WinRate: number;
}

export interface HeadToHeadAnalysis {
  team1Name: string;
  team2Name: string;
  totalMatches: number;
  team1Wins: number;
  team2Wins: number;
  team1WinRate: number;
  recentForm: HeadToHeadMatch[]; // Last 5 matches
  mapBreakdown: MapHeadToHead[];
  lastMeeting?: HeadToHeadMatch;
}

/**
 * Analyzes head-to-head history between two teams using Supabase matches/rounds data
 */
export async function analyzeHeadToHead(
  team1: string,
  team2: string
): Promise<HeadToHeadAnalysis> {
  console.log(`\n🔍 HEAD-TO-HEAD: Analyzing ${team1} vs ${team2}`);

  // Normalize team names for database matching
  // Database uses dash-separated lowercase: "natus-vincere-vs-faze-m1-ancient.dem"
  const team1Normalized = normalizeTeamName(team1).replace(/\s+/g, '-');
  const team2Normalized = normalizeTeamName(team2).replace(/\s+/g, '-');

  console.log(`   Normalized: ${team1Normalized} vs ${team2Normalized}`);

  // Find all matches between these two teams
  // Match format: "team1-vs-team2-m1-mapname.dem" or "team2-vs-team1-m1-mapname.dem"
  // Try pattern 1: team1-vs-team2
  const pattern1 = `${team1Normalized}-vs-${team2Normalized}%`;
  const pattern2 = `${team2Normalized}-vs-${team1Normalized}%`;
  
  const { data: matches, error: matchesError } = await supabase
    .from('matches')
    .select('file_id, match_name, map_name, game_number')
    .or(`match_name.ilike.${pattern1},match_name.ilike.${pattern2}`)
    .order('file_id', { ascending: false }); // Most recent first

  if (matchesError) {
    console.error('❌ Error fetching H2H matches:', matchesError);
    throw new Error(`Failed to fetch head-to-head matches: ${matchesError.message}`);
  }

  if (!matches || matches.length === 0) {
    console.log(`ℹ️ No head-to-head matches found between ${team1} and ${team2}`);
    return {
      team1Name: team1,
      team2Name: team2,
      totalMatches: 0,
      team1Wins: 0,
      team2Wins: 0,
      team1WinRate: 0,
      recentForm: [],
      mapBreakdown: [],
    };
  }

  console.log(`✅ Found ${matches.length} H2H games between teams`);

  // Fetch round data for all these matches
  const fileIds = matches.map(m => m.file_id);
  const { data: rounds, error: roundsError } = await supabase
    .from('rounds')
    .select('file_id, winner_clan_name')
    .in('file_id', fileIds);

  if (roundsError || !rounds) {
    console.error('❌ Error fetching rounds:', roundsError);
    throw new Error(`Failed to fetch round data: ${roundsError?.message}`);
  }

  // Analyze each match
  const matchResults: HeadToHeadMatch[] = [];
  const mapStats = new Map<string, { team1Wins: number; team2Wins: number }>();

  for (const match of matches) {
    const matchRounds = rounds.filter(r => r.file_id === match.file_id);
    
    // Count rounds won by each team using normalized matching
    const team1RoundsWon = matchRounds.filter(r => 
      teamMatchesClan(team1, r.winner_clan_name)
    ).length;
    
    const team2RoundsWon = matchRounds.filter(r => 
      teamMatchesClan(team2, r.winner_clan_name)
    ).length;

    // Determine match winner (team with more rounds)
    const winner = team1RoundsWon > team2RoundsWon ? team1 : team2;

    matchResults.push({
      matchName: match.match_name,
      mapName: match.map_name || 'unknown',
      winner,
      team1Rounds: team1RoundsWon,
      team2Rounds: team2RoundsWon,
    });

    // Track map-specific stats
    const mapName = match.map_name || 'unknown';
    if (!mapStats.has(mapName)) {
      mapStats.set(mapName, { team1Wins: 0, team2Wins: 0 });
    }
    const stats = mapStats.get(mapName)!;
    if (winner === team1) {
      stats.team1Wins++;
    } else {
      stats.team2Wins++;
    }
  }

  // Calculate overall stats
  const team1Wins = matchResults.filter(m => m.winner === team1).length;
  const team2Wins = matchResults.filter(m => m.winner === team2).length;
  const totalMatches = matchResults.length;
  const team1WinRate = totalMatches > 0 ? team1Wins / totalMatches : 0;

  // Build map breakdown
  const mapBreakdown: MapHeadToHead[] = Array.from(mapStats.entries()).map(([mapName, stats]) => ({
    mapName,
    team1Wins: stats.team1Wins,
    team2Wins: stats.team2Wins,
    totalGames: stats.team1Wins + stats.team2Wins,
    team1WinRate: (stats.team1Wins + stats.team2Wins) > 0 
      ? stats.team1Wins / (stats.team1Wins + stats.team2Wins) 
      : 0,
  }));

  // Get recent form (last 5 matches)
  const recentForm = matchResults.slice(0, 5);

  console.log(`📊 H2H Results: ${team1} ${team1Wins}-${team2Wins} ${team2} (${(team1WinRate * 100).toFixed(1)}%)`);

  return {
    team1Name: team1,
    team2Name: team2,
    totalMatches,
    team1Wins,
    team2Wins,
    team1WinRate,
    recentForm,
    mapBreakdown,
    lastMeeting: matchResults[0],
  };
}
