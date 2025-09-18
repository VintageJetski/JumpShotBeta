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
      // Get ALL events to aggregate data from all tournaments
      const { data: events, error: eventsError } = await supabase
        .from('events')
        .select('event_id, event_name')
        .order('event_id', { ascending: false });

      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        throw new Error('No events found in database');
      }

      const eventIds = events.map(e => e.event_id);
      console.log(`🎯 Loading data from ALL events: ${events.map(e => e.event_name).join(', ')} (${eventIds.length} events total)`);

      // Fetch player match summary with correct relationships - from ALL events
      const { data: playerMatchData, error: playerMatchError } = await supabase
        .from('player_match_summary')
        .select('steam_id, team_id, event_id')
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

      // Fetch general stats from ALL events
      const { data: generalStats, error: generalError } = await supabase
        .from('general_stats')
        .select('*')
        .in('event_id', eventIds);

      if (generalError) throw generalError;

      // Fetch kill stats from ALL events
      const { data: killStats, error: killError } = await supabase
        .from('kill_stats')
        .select('*')
        .in('event_id', eventIds);

      if (killError) throw killError;

      // Fetch utility stats from ALL events
      const { data: utilityStats, error: utilityError } = await supabase
        .from('utility_stats')
        .select('*')
        .in('event_id', eventIds);

      if (utilityError) throw utilityError;

      // Group and aggregate stats by steam_id across all events
      const aggregatedStats = new Map<string, any>();
      const playersMap = new Map(playersData.map(p => [p.steam_id, p]));
      const teamsMap = new Map(teamsData.map(t => [t.id, t]));

      // Group stats by steam_id and aggregate
      generalStats.forEach(stat => {
        const steamId = stat.steam_id.toString();
        if (!aggregatedStats.has(steamId)) {
          aggregatedStats.set(steamId, { 
            general: [], 
            kills: [], 
            utility: [],
            playerInfo: playersMap.get(stat.steam_id),
            teamInfo: null // Will be set from playerMatchData
          });
        }
        aggregatedStats.get(steamId).general.push(stat);
      });

      killStats.forEach(stat => {
        const steamId = stat.steam_id.toString();
        if (!aggregatedStats.has(steamId)) {
          aggregatedStats.set(steamId, { 
            general: [], 
            kills: [], 
            utility: [],
            playerInfo: playersMap.get(stat.steam_id),
            teamInfo: null
          });
        }
        aggregatedStats.get(steamId).kills.push(stat);
      });

      utilityStats.forEach(stat => {
        const steamId = stat.steam_id.toString();
        if (!aggregatedStats.has(steamId)) {
          aggregatedStats.set(steamId, { 
            general: [], 
            kills: [], 
            utility: [],
            playerInfo: playersMap.get(stat.steam_id),
            teamInfo: null
          });
        }
        aggregatedStats.get(steamId).utility.push(stat);
      });

      // Set team info from player match data
      playerMatchData.forEach(playerMatch => {
        const steamId = playerMatch.steam_id.toString();
        if (aggregatedStats.has(steamId)) {
          aggregatedStats.get(steamId).teamInfo = teamsMap.get(playerMatch.team_id);
        }
      });

      // Combine data into flat PlayerRawStats structure with aggregation
      const players: PlayerRawStats[] = Array.from(aggregatedStats.entries()).map(([steamId, data]) => {
        const { general, kills, utility, playerInfo, teamInfo } = data;
        
        // Sum all numeric stats across events
        const sumGeneral = general.reduce((acc: any, curr: any) => {
          Object.keys(curr).forEach(key => {
            if (typeof curr[key] === 'number' && key !== 'steam_id' && key !== 'event_id') {
              acc[key] = (acc[key] || 0) + curr[key];
            }
          });
          return acc;
        }, {});

        const sumKills = kills.reduce((acc: any, curr: any) => {
          Object.keys(curr).forEach(key => {
            if (typeof curr[key] === 'number' && key !== 'steam_id' && key !== 'event_id') {
              acc[key] = (acc[key] || 0) + curr[key];
            }
          });
          return acc;
        }, {});

        const sumUtility = utility.reduce((acc: any, curr: any) => {
          Object.keys(curr).forEach(key => {
            if (typeof curr[key] === 'number' && key !== 'steam_id' && key !== 'event_id') {
              acc[key] = (acc[key] || 0) + curr[key];
            }
          });
          return acc;
        }, {});

        // Map aggregated data back to flat structure expected by PIV calculator
        return {
          steamId,
          userName: playerInfo?.user_name || 'Unknown Player',
          teamName: teamInfo?.team_clan_name || 'Unknown Team',
          
          // Kill stats (aggregated across all events)
          kills: sumKills.kills || 0,
          headshots: sumKills.headshots || 0,
          wallbangKills: sumKills.wallbang_kills || 0,
          noScope: sumKills.no_scope || 0,
          throughSmoke: sumKills.through_smoke || 0,
          blindKills: sumKills.blind_kills || 0,
          victimBlindKills: sumKills.victim_blind_kills || 0,
          awpKills: sumKills.awp_kills || 0,
          pistolKills: sumKills.pistol_kills || 0,
          firstKills: sumKills.first_kills || 0,
          ctFirstKills: sumKills.ct_first_kills || 0,
          tFirstKills: sumKills.t_first_kills || 0,
          firstDeaths: sumKills.first_deaths || 0,
          ctFirstDeaths: sumKills.ct_first_deaths || 0,
          tFirstDeaths: sumKills.t_first_deaths || 0,

          // General stats (aggregated across all events)
          assists: sumGeneral.assists || 0,
          deaths: sumGeneral.deaths || 0,
          kd: sumGeneral.kd || 0,
          trade_kills: sumGeneral.trade_kills || 0,
          trade_deaths: sumGeneral.trade_deaths || 0,
          
          // Side-specific ADR and KAST (critical for PIV) - aggregated
          adr_t_side: sumGeneral.adr_t_side || 0,
          adr_ct_side: sumGeneral.adr_ct_side || 0,
          kast_t_side: sumGeneral.kast_t_side || 0,
          kast_ct_side: sumGeneral.kast_ct_side || 0,
          
          // Rounds won (aggregated)
          totalRoundsWon: sumGeneral.total_rounds_won || 0,
          tRoundsWon: sumGeneral.t_rounds_won || 0,
          ctRoundsWon: sumGeneral.ct_rounds_won || 0,

          // Utility stats (aggregated across all events)
          assistedFlashes: sumUtility.assisted_flashes || 0,
          flashesThrown: sumUtility.flahes_thrown || 0,
          ctFlashesThrown: sumUtility.ct_flahes_thrown || 0,
          tFlashesThrown: sumUtility.t_flahes_thrown || 0,
          flashesThrownInPistolRound: sumUtility.flahes_thrown_in_pistol_round || 0,
          heThrown: sumUtility.he_thrown || 0,
          ctHeThrown: sumUtility.ct_he_thrown || 0,
          tHeThrown: sumUtility.t_he_thrown || 0,
          heThrownInPistolRound: sumUtility.he_thrown_in_pistol_round || 0,
          infernosThrown: sumUtility.infernos_thrown || 0,
          ctInfernosThrown: sumUtility.ct_infernos_thrown || 0,
          tInfernosThrown: sumUtility.t_infernos_thrown || 0,
          infernosThrownInPistolRound: sumUtility.infernos_thrown_in_pistol_round || 0,
          smokesThrown: sumUtility.smokes_thrown || 0,
          ctSmokesThrown: sumUtility.ct_smokes_thrown || 0,
          tSmokesThrown: sumUtility.t_smokes_thrown || 0,
          smokesThrownInPistolRound: sumUtility.smokes_thrown_in_pistol_round || 0,
          totalUtilityThrown: sumUtility.total_util_thrown || 0,

          // Critical: Utility damage (used in PIV calculations) - aggregated
          total_util_dmg: sumUtility.total_util_dmg || 0,
          ct_total_util_dmg: sumUtility.ct_total_util_dmg || 0,
          t_total_util_dmg: sumUtility.t_total_util_dmg || 0,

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
      // Get ALL events for round data aggregation
      const { data: events, error: eventsError } = await supabase
        .from('events')
        .select('event_id, event_name')
        .order('event_id', { ascending: false });

      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        throw new Error('No events found in database');
      }

      const eventIds = events.map(e => e.event_id);
      console.log(`🎯 Loading round data from ALL events: ${events.map(e => e.event_name).join(', ')} (${eventIds.length} events total)`);

      // Fetch round data from ALL events
      const { data: roundsData, error: roundsError } = await supabase
        .from('rounds')
        .select('*')
        .in('event_id', eventIds)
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
      // Get ALL events for clutch data aggregation
      const { data: events, error: eventsError } = await supabase
        .from('events')
        .select('event_id, event_name')
        .order('event_id', { ascending: false });

      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        throw new Error('No events found in database');
      }

      const eventIds = events.map(e => e.event_id);
      console.log(`🎯 Loading clutch data from ALL events: ${events.map(e => e.event_name).join(', ')} (${eventIds.length} events total)`);

      // Fetch clutch data from ALL events with player and round information
      const { data: clutchData, error: clutchError } = await supabase
        .from('clutches_data')
        .select(`
          *,
          clutcher:players!clutches_data_clutcher_steamid_fkey(user_name),
          round:rounds!clutches_data_round_id_fkey(round_num, demo_file_name)
        `)
        .in('event_id', eventIds);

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