import { createClient } from '@supabase/supabase-js';
import { PlayerRawStats } from '@shared/schema';

/**
 * Supabase Data Loader - Replaces CSV file loading
 * 
 * Connects to Supabase database and fetches normalized data from multiple tables,
 * then combines them into the flat structure expected by PIV calculations.
 */

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY!;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_KEY must be set');
}

const supabase = createClient(supabaseUrl, supabaseKey);

export class SupabaseDataLoader {
  private isInitialized = false;

  async initialize(): Promise<void> {
    if (this.isInitialized) {
      console.log("✅ Supabase data loader already initialized");
      return;
    }

    console.log("🔄 Connecting to Supabase database...");
    console.log(`🔗 Supabase URL: ${supabaseUrl?.substring(0, 50)}...`);
    console.log(`🔑 Supabase Key exists: ${!!supabaseKey}`);
    
    try {
      // Test connection with simpler query
      const { data, error } = await supabase.from('events').select('event_id').limit(1);
      if (error) {
        console.error("❌ Supabase query error:", error);
        throw error;
      }
      
      console.log("✅ Supabase connection successful, events table accessible");
      this.isInitialized = true;
    } catch (error) {
      console.error("❌ Supabase connection failed:", error);
      console.log("🔄 Falling back to existing system...");
      throw error;
    }
  }

  /**
   * Load player statistics by joining normalized Supabase tables
   * Maps to the flat PlayerRawStats structure expected by PIV calculations
   */
  async loadPlayerStats(): Promise<PlayerRawStats[]> {
    console.log("🔄 Loading player stats from Supabase...");

    try {
      // Get all tournament events (PGL Bucharest 2025 + IEM Katowice 2025)
      const { data: events, error: eventsError } = await supabase
        .from('events')
        .select('event_id, event_name')
        .in('event_name', ['PGL_Bucharest_2025', 'IEM_Katowice_2025'])
        .order('event_id', { ascending: false });

      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        throw new Error('No tournament events found in database');
      }

      const eventIds = events.map(e => e.event_id);
      console.log(`🎯 Loading data from ALL events: ${events.map(e => e.event_name).join(', ')} (${events.length} events total)`);

      // Fetch player match summary with correct relationships
      const { data: playerMatchData, error: playerMatchError } = await supabase
        .from('player_match_summary')
        .select('steam_id, team_id')
        .in('event_id', eventIds);

      if (playerMatchError) throw playerMatchError;

      // Fetch players table
      const steamIds = playerMatchData.map(p => p.steam_id);
      const { data: playersData, error: playersError } = await supabase
        .from('players')
        .select('steam_id, user_name')
        .in('steam_id', steamIds);

      if (playersError) throw playersError;

      // Fetch teams table  
      const teamIds = Array.from(new Set(playerMatchData.map(p => p.team_id).filter(Boolean)));
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('id, team_clan_name')
        .in('id', teamIds);

      if (teamsError) throw teamsError;

      // Fetch general stats
      const { data: generalStats, error: generalError } = await supabase
        .from('general_stats')
        .select('*')
        .in('event_id', eventIds);

      if (generalError) throw generalError;

      // Fetch kill stats
      const { data: killStats, error: killError } = await supabase
        .from('kill_stats')
        .select('*')
        .in('event_id', eventIds);

      if (killError) throw killError;

      // Fetch utility stats
      const { data: utilityStats, error: utilityError } = await supabase
        .from('utility_stats')
        .select('*')
        .in('event_id', eventIds);

      if (utilityError) throw utilityError;

      // Create maps for efficient lookup - convert all IDs to strings for consistent type matching
      const generalStatsMap = new Map(generalStats.map(s => [s.steam_id.toString(), s]));
      const killStatsMap = new Map(killStats.map(s => [s.steam_id.toString(), s]));
      const utilityStatsMap = new Map(utilityStats.map(s => [s.steam_id.toString(), s]));
      const playersMap = new Map(playersData.map(p => [p.steam_id.toString(), p]));
      const teamsMap = new Map(teamsData.map(t => [t.id.toString(), t]));

      // Deduplicate players by steam_id (player_match_summary has multiple rows per player)
      const uniquePlayerMatches = new Map<string, any>();
      playerMatchData.forEach(playerMatch => {
        const steamIdStr = playerMatch.steam_id.toString();
        if (!uniquePlayerMatches.has(steamIdStr)) {
          uniquePlayerMatches.set(steamIdStr, playerMatch);
        }
      });
      
      console.log(`🔄 Deduplicated from ${playerMatchData.length} entries to ${uniquePlayerMatches.size} unique players`);

      // Combine data into flat PlayerRawStats structure
      const players: PlayerRawStats[] = Array.from(uniquePlayerMatches.values()).map(playerMatch => {
        const steamId = playerMatch.steam_id.toString();
        const playerInfo = playersMap.get(steamId);
        const teamInfo = teamsMap.get(playerMatch.team_id?.toString() || '');
        const general = generalStatsMap.get(steamId);
        const kills = killStatsMap.get(steamId);
        const utility = utilityStatsMap.get(steamId);

        // Map normalized data back to flat structure expected by PIV calculator
        return {
          steamId,
          userName: playerInfo?.user_name || 'Unknown Player',
          teamName: teamInfo?.team_clan_name || 'Unknown Team',
          
          // Kill stats
          kills: kills?.kills || 0,
          headshots: kills?.headshots || 0,
          wallbangKills: kills?.wallbang_kills || 0,
          noScope: kills?.no_scope || 0,
          throughSmoke: kills?.through_smoke || 0,
          blindKills: kills?.blind_kills || 0,
          victimBlindKills: kills?.victim_blind_kills || 0,
          awpKills: kills?.awp_kills || 0,
          pistolKills: kills?.pistol_kills || 0,
          firstKills: kills?.first_kills || 0,
          ctFirstKills: kills?.ct_first_kills || 0,
          tFirstKills: kills?.t_first_kills || 0,
          firstDeaths: kills?.first_deaths || 0,
          ctFirstDeaths: kills?.ct_first_deaths || 0,
          tFirstDeaths: kills?.t_first_deaths || 0,

          // General stats
          assists: general?.assists || 0,
          deaths: general?.deaths || 0,
          kd: general?.kd || 0,
          trade_kills: general?.trade_kills || 0,
          trade_deaths: general?.trade_deaths || 0,
          
          // Side-specific ADR and KAST (critical for PIV)
          adr_t_side: general?.adr_t_side || 0,
          adr_ct_side: general?.adr_ct_side || 0,
          kast_t_side: general?.kast_t_side || 0,
          kast_ct_side: general?.kast_ct_side || 0,
          
          // Rounds won
          totalRoundsWon: general?.total_rounds_won || 0,
          tRoundsWon: general?.t_rounds_won || 0,
          ctRoundsWon: general?.ct_rounds_won || 0,

          // Utility stats
          assistedFlashes: utility?.assisted_flashes || 0,
          flashesThrown: utility?.flahes_thrown || 0,
          ctFlashesThrown: utility?.ct_flahes_thrown || 0,
          tFlashesThrown: utility?.t_flahes_thrown || 0,
          flashesThrownInPistolRound: utility?.flahes_thrown_in_pistol_round || 0,
          heThrown: utility?.he_thrown || 0,
          ctHeThrown: utility?.ct_he_thrown || 0,
          tHeThrown: utility?.t_he_thrown || 0,
          heThrownInPistolRound: utility?.he_thrown_in_pistol_round || 0,
          infernosThrown: utility?.infernos_thrown || 0,
          ctInfernosThrown: utility?.ct_infernos_thrown || 0,
          tInfernosThrown: utility?.t_infernos_thrown || 0,
          infernosThrownInPistolRound: utility?.infernos_thrown_in_pistol_round || 0,
          smokesThrown: utility?.smokes_thrown || 0,
          ctSmokesThrown: utility?.ct_smokes_thrown || 0,
          tSmokesThrown: utility?.t_smokes_thrown || 0,
          smokesThrownInPistolRound: utility?.smokes_thrown_in_pistol_round || 0,
          totalUtilityThrown: utility?.total_util_thrown || 0,

          // Critical: Utility damage (used in PIV calculations)
          total_util_dmg: utility?.total_util_dmg || 0,
          ct_total_util_dmg: utility?.ct_total_util_dmg || 0,
          t_total_util_dmg: utility?.t_total_util_dmg || 0,

          // Multi-kill stats (essential for PIV) - Note: Need clutch data integration
          "2k": 0, // TODO: Query clutch data table for multi-kill stats
          "3k": 0,
          "4k": 0,
          "5k": 0,

          // Additional fields that may be needed
          role: undefined,
          secondaryRole: undefined,
          isMainAwper: false,
          isIGL: false,
        };
      });

      console.log(`✅ Loaded ${players.length} players from Supabase`);
      return players;

    } catch (error) {
      console.error("❌ Failed to load player stats from Supabase:", error);
      throw error;
    }
  }

  /**
   * Load round data from Supabase
   */
  async loadRoundData(): Promise<any[]> {
    console.log("🔄 Loading round data from Supabase...");

    try {
      // Get the latest event
      const { data: events, error: eventsError } = await supabase
        .from('events')
        .select('event_id, event_name')
        .ilike('event_name', '%katowice%')
        .order('event_id', { ascending: false })
        .limit(1);

      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        throw new Error('No Katowice event found in database');
      }

      const eventId = events[0].event_id;

      // Fetch round data without foreign key joins (manually join after)
      const { data: roundsData, error: roundsError } = await supabase
        .from('rounds')
        .select('*')
        .eq('event_id', eventId)
        .order('round_num');

      if (roundsError) throw roundsError;

      // Fetch all teams for manual joining
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('id, team_clan_name');

      if (teamsError) throw teamsError;

      // Create teams lookup map
      const teamsMap = new Map(teamsData.map(t => [t.id, t.team_clan_name]));

      // Transform Supabase normalized data to flat RoundData structure
      const mappedRounds = roundsData.map(round => {
        // Extract map name from demo filename if available
        const demoName = round.demo_file_name || '';
        const mapName = demoName.split('-').pop()?.split('.')[0] || '';

        return {
          roundNum: round.round_num,
          winner: round.winner as 'ct' | 't',
          reason: round.reason as 'ct_killed' | 't_killed' | 'bomb_exploded' | 'bomb_defused',
          bombPlant: round.bomb_plant !== null && round.bomb_plant !== '',
          bombSite: round.bomb_site as 'bombsite_a' | 'bombsite_b' | 'not_planted',
          ctTeam: teamsMap.get(round.ct_team_id) || 'Unknown CT Team',
          tTeam: teamsMap.get(round.t_team_id) || 'Unknown T Team',
          winnerTeam: teamsMap.get(round.winner_team_id) || 'Unknown Winner',
          ctEquipValue: parseFloat(round.ct_team_current_equip_value?.toString().replace(/,/g, '') || '0'),
          tEquipValue: parseFloat(round.t_team_current_equip_value?.toString().replace(/,/g, '') || '0'),
          ctLosingStreak: round.ct_losing_streak || 0,
          tLosingStreak: round.t_losing_streak || 0,
          ctBuyType: round.ct_buy_type || '',
          tBuyType: round.t_buy_type || '',
          firstAdvantage: round['5v4_advantage'] as 'ct' | 't',
          demoFileName: round.demo_file_name || '',
          map: mapName,
          start: round.start || '',
          freeze_end: round.freeze_end || '',
          end: round.end || '',
          bomb_plant: round.bomb_plant !== null && round.bomb_plant !== '' ? round.bomb_plant : undefined
        };
      });

      console.log(`✅ Loaded ${mappedRounds.length} rounds from Supabase with proper mapping`);
      return mappedRounds;

    } catch (error) {
      console.error("❌ Failed to load round data from Supabase:", error);
      throw error;
    }
  }

  /**
   * Load clutch data from Supabase clutches_data table
   */
  async loadClutchData(): Promise<any[]> {
    console.log("🔄 Loading clutch data from Supabase...");
    
    try {
      // Get the latest event
      const { data: events, error: eventsError } = await supabase
        .from('events')
        .select('event_id, event_name')
        .ilike('event_name', '%katowice%')
        .order('event_id', { ascending: false })
        .limit(1);

      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        throw new Error('No Katowice event found in database');
      }

      const eventId = events[0].event_id;

      // Fetch clutch data with player and round information
      const { data: clutchData, error: clutchError } = await supabase
        .from('clutches_data')
        .select(`
          *,
          clutcher:players!clutches_data_clutcher_steamid_fkey(user_name),
          round:rounds!clutches_data_round_id_fkey(round_num, demo_file_name)
        `)
        .eq('event_id', eventId);

      if (clutchError) throw clutchError;

      // Transform normalized clutch data to flat structure expected by PIV calculations
      const mappedClutchData = clutchData.map(clutch => ({
        clutcher_steamid: clutch.clutcher_steamid,
        clutcher_name: (clutch.clutcher as any)?.user_name || 'Unknown Player',
        round_num: (clutch.round as any)?.round_num || 0,
        demo_file_name: (clutch.round as any)?.demo_file_name || '',
        opponents_at_start: clutch.opponents_at_start,
        clutch_kills: clutch.clutch_kills,
        clutch_outcome: clutch.clutch_outcome, // 'won' or 'lost'
        round_won: clutch.round_won,
        clutcher_survived_round: clutch.clutcher_survived_round,
        event_id: clutch.event_id,
        match_id: clutch.match_id,
        round_id: clutch.round_id
      }));

      console.log(`✅ Loaded ${mappedClutchData.length} clutch situations from Supabase`);
      return mappedClutchData;
      
    } catch (error) {
      console.error("❌ Failed to load clutch data from Supabase:", error);
      throw error;
    }
  }

  /**
   * Test database connectivity
   */
  async testConnection(): Promise<boolean> {
    try {
      const { data, error } = await supabase.from('events').select('count').single();
      if (error) throw error;
      console.log("✅ Supabase connection test successful");
      return true;
    } catch (error) {
      console.error("❌ Supabase connection test failed:", error);
      return false;
    }
  }
}

// Export singleton instance
export const supabaseDataLoader = new SupabaseDataLoader();