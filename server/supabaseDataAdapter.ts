import { PlayerRawStats } from '@shared/schema';
import { AuthenticPlayerData, ClutchData, RoundData } from './livePIVCalculator';

/**
 * Data Adapter Layer - Converts Supabase data formats to PIV Calculator expected formats
 * Handles camelCase (Supabase) to snake_case (PIV Calculator) field name mapping
 * No data transformation, only field name conversion
 */
export class SupabaseDataAdapter {
  
  /**
   * Convert PlayerRawStats (camelCase) to AuthenticPlayerData (snake_case)
   */
  static convertPlayerData(supabasePlayer: PlayerRawStats): AuthenticPlayerData {
    return {
      steamId: String(supabasePlayer.steamId), // Ensure string casting to prevent precision loss
      userName: supabasePlayer.userName, 
      teamName: supabasePlayer.teamName,
      kills: supabasePlayer.kills,
      deaths: supabasePlayer.deaths,
      assists: supabasePlayer.assists,
      kd: supabasePlayer.kd,
      
      // Side-specific authentic metrics - SupabaseDataLoader provides camelCase
      adr_t_side: supabasePlayer.adrTSide || 0,
      adr_ct_side: supabasePlayer.adrCtSide || 0,
      kast_t_side: supabasePlayer.kastTSide || 0,
      kast_ct_side: supabasePlayer.kastCtSide || 0,
      
      // Combat metrics - SupabaseDataLoader provides camelCase
      trade_kills: supabasePlayer.tradeKills || 0,
      trade_deaths: supabasePlayer.tradeDeaths || 0,
      t_first_kills: supabasePlayer.tFirstKills || 0,
      ct_first_kills: supabasePlayer.ctFirstKills || 0,
      t_first_deaths: supabasePlayer.tFirstDeaths || 0,
      ct_first_deaths: supabasePlayer.ctFirstDeaths || 0,
      
      // Multi-kill authentic data - FIXED: Use individual 2k/3k/4k/5k fields from Supabase
      "2k": supabasePlayer["2k"] || 0,
      "3k": supabasePlayer["3k"] || 0,
      "4k": supabasePlayer["4k"] || 0,
      "5k": supabasePlayer["5k"] || 0,
      
      // Utility metrics - SupabaseDataLoader provides camelCase
      total_util_dmg: supabasePlayer.totalUtilDmg || 0,
      t_total_util_dmg: supabasePlayer.tTotalUtilDmg || 0,
      ct_total_util_dmg: supabasePlayer.ctTotalUtilDmg || 0,
      assisted_flashes: supabasePlayer.assistedFlashes || 0,
      victim_blind_kills: supabasePlayer.victimBlindKills || 0,
      awp_kills: supabasePlayer.awpKills || 0,
      pistol_kills: supabasePlayer.pistolKills || 0,
      flashes_thrown: supabasePlayer.flashesThrown || 0,
      t_flashes_thrown: supabasePlayer.tFlashesThrown || 0,
      ct_flashes_thrown: supabasePlayer.ctFlashesThrown || 0,
      
      // Round context - SupabaseDataLoader provides camelCase
      t_rounds_won: supabasePlayer.tRoundsWon || 0,
      ct_rounds_won: supabasePlayer.ctRoundsWon || 0,
      total_rounds_won: supabasePlayer.totalRoundsWon || 0,
      
      // Eco round data - initialize to 0, will be calculated
      eco_rounds: 0
    };
  }
  
  /**
   * Convert multiple player records from Supabase to PIV Calculator format
   */
  static convertPlayerDataBatch(supabasePlayers: PlayerRawStats[]): AuthenticPlayerData[] {
    return supabasePlayers.map(player => this.convertPlayerData(player));
  }

  /**
   * Load data needed for PIV calculations from Supabase, constrained to roster steamIds
   * Returns data in the format expected by LivePIVCalculator.hydrate()
   */
  static async loadAllData(eventFilter?: string, rosterPlayers?: any[]): Promise<{
    players: AuthenticPlayerData[];
    clutches: ClutchData[];
    rounds: RoundData[];
  }> {
    const { supabaseDataLoader } = await import('./supabaseDataLoader');
    
    console.log(`🔄 SupabaseDataAdapter: Loading data for event filter: ${eventFilter || 'All Events'}, roster constraint: ${rosterPlayers ? rosterPlayers.length + ' players' : 'none'}`);
    
    // Ensure Supabase connection
    await supabaseDataLoader.initialize();
    
    // Extract steamIds for clutch data filtering (it still needs steamIds only)
    // CRITICAL: Ensure steamIds remain as strings to prevent JavaScript scientific notation conversion
    const rosterSteamIds = rosterPlayers
      ?.map(p => String(p.steam_id || p.steamId))
      .filter(steamId => steamId && steamId !== 'undefined' && steamId !== 'null') || [];
    
    // Load all three datasets in parallel for efficiency, constrained to roster if provided
    const [playerStats, clutchData, roundData] = await Promise.all([
      supabaseDataLoader.loadPlayerStats(eventFilter, rosterPlayers), // Pass full roster data
      supabaseDataLoader.loadClutchData(eventFilter, rosterSteamIds), // Clutch data still uses steamIds
      supabaseDataLoader.loadRoundData(eventFilter) // Round data doesn't need steamId filtering
    ]);
    
    // Convert to LivePIVCalculator expected formats
    const players = this.convertPlayerDataBatch(playerStats);
    
    // Convert clutch data (may need format conversion)
    const clutches = clutchData.map(clutch => ({
      clutcher_steamid: clutch.clutcher_steamid,
      opponents_at_start: clutch.opponents_at_start,
      clutch_kills: clutch.clutch_kills,
      clutch_outcome: clutch.clutch_outcome === 'won' ? 1 : 0,
      clutcher_survived_round: clutch.clutcher_survived_round ? 1 : 0,
      one_v_one_situation: clutch.one_v_one_situation || false
    }));
    
    // Round data should already be in correct format from supabaseDataLoader
    const rounds = roundData as RoundData[];
    
    console.log(`✅ SupabaseDataAdapter: Loaded ${players.length} players, ${clutches.length} clutches, ${rounds.length} rounds`);
    
    return { players, clutches, rounds };
  }
  
  /**
   * Convert Supabase clutch data to PIV Calculator format
   * Note: Field names may already match, but keeping for consistency
   */
  static convertClutchData(supabaseClutchData: any[]): ClutchData[] {
    console.log(`🔥🔥🔥 convertClutchData() CALLED with ${supabaseClutchData.length} clutches`);
    console.log(`🔥 First clutch input structure:`, supabaseClutchData[0]);
    
    const converted = supabaseClutchData.map(clutch => ({
      clutcher_steamid: clutch.clutcher_steamid || clutch.clutcherSteamid,
      opponents_at_start: clutch.opponents_at_start || clutch.opponentsAtStart,
      clutch_kills: clutch.clutch_kills || clutch.clutchKills,
      clutch_outcome: clutch.clutch_outcome || clutch.clutchOutcome,
      clutcher_survived_round: clutch.clutcher_survived_round || clutch.clutcherSurvivedRound,
      one_v_one_situation: clutch.one_v_one_situation || false
    }));
    
    // Debug: Count 1v1 situations in converted data
    const oneVOneCount = converted.filter(c => c.one_v_one_situation === true).length;
    console.log(`🔍 ADAPTER DEBUG: Converted ${converted.length} clutches, ${oneVOneCount} have one_v_one_situation=true`);
    if (oneVOneCount > 0) {
      console.log(`🔍 ADAPTER DEBUG: Sample 1v1 clutch from converter:`, converted.find(c => c.one_v_one_situation === true));
    }
    
    return converted;
  }
  
  /**
   * Pass through round data - loader already provides snake_case format
   */
  static convertRoundData(supabaseRoundData: any[]): RoundData[] {
    return supabaseRoundData as RoundData[];
  }
  
  /**
   * Log conversion details for debugging
   */
  static logConversionDetails(supabaseCount: number, convertedCount: number, dataType: string) {
    console.log(`🔄 SupabaseDataAdapter: Converted ${supabaseCount} ${dataType} records → ${convertedCount} PIV calculator format`);
  }
}