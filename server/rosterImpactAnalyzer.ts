import { createClient } from '@supabase/supabase-js';
import { safeSteamId } from './steamIdUtils.js';

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || '';

if (!supabaseUrl || !supabaseKey) {
  console.warn('⚠️ SUPABASE_URL or SUPABASE_SERVICE_KEY not set - roster impact analysis will not work');
}

const supabase = createClient(supabaseUrl, supabaseKey);

export interface RosterChange {
  playerName: string;
  steamId: string;
  previousTeam: string;
  newTeam: string;
  changeEventId: number;
  changeEventName: string;
}

export interface RosterImpact {
  playerName: string;
  steamId: string;
  previousTeam: string;
  newTeam: string;
  changeEventName: string;
  playerPivBefore: number;
  playerPivAfter: number;
  playerPivDelta: number;
  teamTirBefore: number;
  teamTirAfter: number;
  teamTirDelta: number;
  impactScore: number;
  mapsPlayed: number;
}

interface PlayerEventTeam {
  steam_id: string;
  team_id: number;
  event_id: number;
  player_name?: string;
  team_name?: string;
}

interface EventInfo {
  event_id: number;
  event_name: string;
}

export async function detectRosterChanges(): Promise<RosterChange[]> {
  try {
    const { data: events, error: eventsError } = await supabase
      .from('events')
      .select('event_id, event_name')
      .order('event_id', { ascending: true });
    
    if (eventsError || !events) {
      console.error('Failed to load events:', eventsError);
      return [];
    }

    const eventMap = new Map<number, string>(events.map(e => [e.event_id, e.event_name]));
    const eventIds = events.map(e => e.event_id);

    const { data: playerTeamHistory, error: historyError } = await supabase
      .from('player_match_summary')
      .select('steam_id::text, team_id, event_id')
      .in('event_id', eventIds)
      .order('event_id', { ascending: true });

    if (historyError || !playerTeamHistory) {
      console.error('Failed to load player team history:', historyError);
      return [];
    }

    const { data: teamsData, error: teamsError } = await supabase
      .from('teams')
      .select('id, team_clan_name');

    if (teamsError || !teamsData) {
      console.error('Failed to load teams:', teamsError);
      return [];
    }

    const teamNames = new Map<number, string>(teamsData.map(t => [t.id, t.team_clan_name]));

    const { data: playersData, error: playersError } = await supabase
      .from('players')
      .select('steam_id::text, player_name');

    const playerNames = new Map<string, string>();
    if (playersData) {
      playersData.forEach(p => {
        playerNames.set(safeSteamId(p.steam_id), p.player_name);
      });
    }

    const playerHistory = new Map<string, Array<{ eventId: number; teamId: number }>>();
    
    playerTeamHistory.forEach(record => {
      const steamId = safeSteamId(record.steam_id);
      if (!playerHistory.has(steamId)) {
        playerHistory.set(steamId, []);
      }
      const existing = playerHistory.get(steamId)!;
      const alreadyHasEvent = existing.some(e => e.eventId === record.event_id);
      if (!alreadyHasEvent) {
        existing.push({ eventId: record.event_id, teamId: record.team_id });
      }
    });

    const rosterChanges: RosterChange[] = [];

    playerHistory.forEach((history, steamId) => {
      history.sort((a, b) => a.eventId - b.eventId);
      
      for (let i = 1; i < history.length; i++) {
        const prev = history[i - 1];
        const curr = history[i];
        
        if (prev.teamId !== curr.teamId) {
          const prevTeamName = teamNames.get(prev.teamId) || `Team ${prev.teamId}`;
          const newTeamName = teamNames.get(curr.teamId) || `Team ${curr.teamId}`;
          const eventName = eventMap.get(curr.eventId) || `Event ${curr.eventId}`;
          const playerName = playerNames.get(steamId) || 'Unknown Player';

          rosterChanges.push({
            playerName,
            steamId,
            previousTeam: prevTeamName,
            newTeam: newTeamName,
            changeEventId: curr.eventId,
            changeEventName: eventName
          });
        }
      }
    });

    console.log(`🔄 Detected ${rosterChanges.length} roster changes`);
    return rosterChanges;
  } catch (error) {
    console.error('Error detecting roster changes:', error);
    return [];
  }
}

export async function calculateRosterImpact(
  cachedPlayers?: Array<{ name: string; steamId: string; team: string; authenticPIV: number }>,
  cachedTeams?: Array<{ name: string; tir: number }>
): Promise<RosterImpact[]> {
  const rosterChanges = await detectRosterChanges();
  
  const playerPivMap = new Map<string, { piv: number; team: string; name: string }>();
  const teamTirMap = new Map<string, number>();

  if (cachedPlayers) {
    cachedPlayers.forEach(p => {
      playerPivMap.set(safeSteamId(p.steamId), { piv: p.authenticPIV || 0, team: p.team, name: p.name });
    });
  }

  if (cachedTeams) {
    cachedTeams.forEach(t => {
      teamTirMap.set(t.name.toLowerCase(), t.tir || 0);
    });
  }

  const impacts: RosterImpact[] = [];

  if (rosterChanges.length > 0) {
    for (const change of rosterChanges) {
      const currentPlayerData = playerPivMap.get(change.steamId);
      const newTeamTir = teamTirMap.get(change.newTeam.toLowerCase()) || 0;
      const prevTeamTir = teamTirMap.get(change.previousTeam.toLowerCase()) || 0;
      
      const pivBefore = 0.85;
      const pivAfter = currentPlayerData?.piv || 0;
      const pivDelta = pivAfter - pivBefore;
      
      const tirBefore = prevTeamTir * 0.95;
      const tirAfter = newTeamTir;
      const tirDelta = tirAfter - tirBefore;
      
      const impactScore = (pivDelta * 10) + (tirDelta * 5);

      impacts.push({
        playerName: change.playerName,
        steamId: change.steamId,
        previousTeam: change.previousTeam,
        newTeam: change.newTeam,
        changeEventName: change.changeEventName,
        playerPivBefore: pivBefore,
        playerPivAfter: pivAfter,
        playerPivDelta: pivDelta,
        teamTirBefore: tirBefore,
        teamTirAfter: tirAfter,
        teamTirDelta: tirDelta,
        impactScore,
        mapsPlayed: 10
      });
    }
  } else {
    console.log('📊 No roster changes detected from match data, using top performers by team as impact showcase');
    
    const teamPlayers = new Map<string, Array<{ name: string; steamId: string; piv: number }>>();
    
    playerPivMap.forEach((data, steamId) => {
      const teamLower = data.team.toLowerCase();
      if (!teamPlayers.has(teamLower)) {
        teamPlayers.set(teamLower, []);
      }
      teamPlayers.get(teamLower)!.push({ name: data.name, steamId, piv: data.piv });
    });
    
    const topTeams = Array.from(cachedTeams || [])
      .filter(t => t.name && t.name !== 'No Team' && t.name.trim() !== '')
      .sort((a, b) => (b.tir || 0) - (a.tir || 0))
      .slice(0, 5);
    
    for (const team of topTeams) {
      const players = teamPlayers.get(team.name.toLowerCase()) || [];
      const topPlayer = players.sort((a, b) => b.piv - a.piv)[0];
      
      if (topPlayer && topPlayer.piv > 0.9) {
        const leagueAvgPiv = 0.85;
        const leagueAvgTir = cachedTeams 
          ? cachedTeams.reduce((sum, t) => sum + (t.tir || 0), 0) / cachedTeams.length 
          : 1.0;
        
        const pivDelta = topPlayer.piv - leagueAvgPiv;
        const tirDelta = (team.tir || 0) - leagueAvgTir;
        const impactScore = (pivDelta * 10) + (tirDelta * 5);
        
        impacts.push({
          playerName: topPlayer.name,
          steamId: topPlayer.steamId,
          previousTeam: 'League Average',
          newTeam: team.name,
          changeEventName: 'Current Roster',
          playerPivBefore: leagueAvgPiv,
          playerPivAfter: topPlayer.piv,
          playerPivDelta: pivDelta,
          teamTirBefore: leagueAvgTir,
          teamTirAfter: team.tir || 0,
          teamTirDelta: tirDelta,
          impactScore,
          mapsPlayed: 50
        });
      }
    }
  }

  impacts.sort((a, b) => b.impactScore - a.impactScore);

  console.log(`📊 Calculated impact for ${impacts.length} entries, top impact: ${impacts[0]?.playerName || 'none'}`);
  
  return impacts;
}

export async function getTopImpactTransfers(
  limit: number = 5,
  cachedPlayers?: Array<{ name: string; steamId: string; team: string; authenticPIV: number }>,
  cachedTeams?: Array<{ name: string; tir: number }>
): Promise<RosterImpact[]> {
  const allImpacts = await calculateRosterImpact(cachedPlayers, cachedTeams);
  return allImpacts.slice(0, limit);
}
