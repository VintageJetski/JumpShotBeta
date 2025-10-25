import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseKey);

/**
 * Normalizes team names for fuzzy matching
 */
function normalizeTeamName(teamName: string): string {
  const normalized = teamName.toLowerCase().trim();
  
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

export interface HeadToHeadMatch {
  matchName: string;
  mapName: string;
  winner: string;
  team1Score: number;
  team2Score: number;
  date?: string;
  gameNumber?: string;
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
  recentForm: HeadToHeadMatch[];
  mapBreakdown: MapHeadToHead[];
  lastMeeting?: HeadToHeadMatch;
}

/**
 * Analyzes head-to-head history using clean match data (team IDs, winner_score, defeated_score)
 */
export async function analyzeHeadToHead(
  team1: string,
  team2: string
): Promise<HeadToHeadAnalysis> {
  console.log(`\n🔍 HEAD-TO-HEAD: Analyzing ${team1} vs ${team2}`);

  const team1Normalized = normalizeTeamName(team1);
  const team2Normalized = normalizeTeamName(team2);

  console.log(`   Normalized: ${team1Normalized} vs ${team2Normalized}`);

  // Look up team IDs from teams table
  const [{ data: team1Data }, { data: team2Data }] = await Promise.all([
    supabase
      .from('teams')
      .select('id, team_clan_name')
      .ilike('team_clan_name', team1Normalized)
      .limit(1)
      .single(),
    supabase
      .from('teams')
      .select('id, team_clan_name')
      .ilike('team_clan_name', team2Normalized)
      .limit(1)
      .single()
  ]);

  if (!team1Data || !team2Data) {
    console.warn(`⚠️ Could not find team IDs, falling back to match_name filtering`);
    return analyzeFallbackHeadToHead(team1, team2, team1Normalized, team2Normalized);
  }

  const team1Id = team1Data.id;
  const team2Id = team2Data.id;
  console.log(`✅ Found team IDs: ${team1} (${team1Id}) vs ${team2} (${team2Id})`);

  // Find matches between these two teams using team IDs (clean approach)
  const { data: matches, error: matchesError } = await supabase
    .from('matches')
    .select('file_id, match_name, map_name, match_date, winner_team_id, defeated_team_id, winner_score, defeated_score, game_number')
    .or(`and(winner_team_id.eq.${team1Id},defeated_team_id.eq.${team2Id}),and(winner_team_id.eq.${team2Id},defeated_team_id.eq.${team1Id})`)
    .order('match_date', { ascending: false });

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

  // Analyze each match using clean team ID data
  const matchResults: HeadToHeadMatch[] = [];
  const mapStats = new Map<string, { team1Wins: number; team2Wins: number }>();

  for (const match of matches) {
    // Use team IDs to determine winner and scores
    const team1Won = match.winner_team_id === team1Id;
    const team1Score = team1Won ? (match.winner_score || 0) : (match.defeated_score || 0);
    const team2Score = team1Won ? (match.defeated_score || 0) : (match.winner_score || 0);
    const winner = team1Won ? team1 : team2;

    matchResults.push({
      matchName: match.match_name,
      mapName: match.map_name || 'unknown',
      winner,
      team1Score,
      team2Score,
      date: match.match_date || undefined,
      gameNumber: match.game_number || undefined,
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
  console.log(`   Recent matches: ${recentForm.map(m => `${m.winner} (${m.team1Score}-${m.team2Score})`).join(', ')}`);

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

/**
 * Fallback analysis when team IDs not found (uses match_name parsing)
 */
async function analyzeFallbackHeadToHead(
  team1: string,
  team2: string,
  team1Normalized: string,
  team2Normalized: string
): Promise<HeadToHeadAnalysis> {
  console.warn(`⚠️ Using fallback match_name parsing for H2H`);
  
  // Find matches using match_name pattern (team1-vs-team2 or team2-vs-team1)
  const pattern1 = `${team1Normalized.replace(/\s+/g, '-')}-vs-${team2Normalized.replace(/\s+/g, '-')}%`;
  const pattern2 = `${team2Normalized.replace(/\s+/g, '-')}-vs-${team1Normalized.replace(/\s+/g, '-')}%`;
  
  const { data: matches, error: matchesError } = await supabase
    .from('matches')
    .select('file_id, match_name, map_name, match_date, winner_score, defeated_score, game_number')
    .or(`match_name.ilike.${pattern1},match_name.ilike.${pattern2}`)
    .order('match_date', { ascending: false });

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

  const matchResults: HeadToHeadMatch[] = matches.map(match => ({
    matchName: match.match_name,
    mapName: match.map_name || 'unknown',
    winner: 'Unknown', // Cannot determine without team IDs
    team1Score: 0,
    team2Score: 0,
    date: match.match_date || undefined,
    gameNumber: match.game_number || undefined,
  }));

  return {
    team1Name: team1,
    team2Name: team2,
    totalMatches: matches.length,
    team1Wins: 0,
    team2Wins: 0,
    team1WinRate: 0,
    recentForm: matchResults.slice(0, 5),
    mapBreakdown: [],
  };
}
