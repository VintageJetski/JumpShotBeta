import { createClient } from '@supabase/supabase-js';
import { PlayerRawStats } from '@shared/schema';
import { safeSteamId, safeSteamIdArray } from './steamIdUtils.js';
import { dataCache, ManagedPlayerData } from './dataCache.js';
import { timeRangeToDateRange } from './filterUtils.js';

interface RosterPlayer {
  name: string;
  steam_id: string;
  team: string; // ✅ ADDED: Team assignment from managed_players
  t_role: string;
  ct_role: string;
  igl: boolean;
}

export interface MatchHistory {
  file_id: string;
  match_name: string;
  map_name: string;
  match_date: string;
  winner_team_id: number;        // Numeric ID (foreign key to teams table)
  defeated_team_id: number;      // Numeric ID (foreign key to teams table)
  winner_score: number;          // Match score (rounds won by winner)
  defeated_score: number;        // Match score (rounds won by defeated team)
  game_number: string;           // m1, m2, m3 etc. (indicates map number in series)
  event_id: number;
  winner_team_name?: string;     // Resolved team name from teams table
  defeated_team_name?: string;   // Resolved team name from teams table
}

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

// Paginated fetch helper to overcome Supabase's 1000-row default limit
async function fetchAllRows<T>(
  table: string,
  selectQuery: string,
  filters: { eventIds: number[], steamIds: string[] },
  pageSize = 1000
): Promise<T[]> {
  const allRows: T[] = [];
  let offset = 0;
  let hasMore = true;
  
  while (hasMore) {
    const { data, error } = await supabase
      .from(table)
      .select(selectQuery)
      .in('event_id', filters.eventIds)
      .in('steam_id::text', filters.steamIds)
      .range(offset, offset + pageSize - 1);
    
    if (error) throw error;
    
    if (data && data.length > 0) {
      allRows.push(...(data as T[]));
      offset += pageSize;
      hasMore = data.length === pageSize;
    } else {
      hasMore = false;
    }
  }
  
  return allRows;
}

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
   * @param eventFilter - Filter by specific event or 'All Events'
   * @param rosterPlayers - Array of roster players to constrain results to (roster filtering)
   * @param timeRange - Filter by time period (e.g., 'Last Month', 'Last 3 Months', 'All Time')
   */
  async loadPlayerStats(eventFilter?: string, rosterPlayers?: RosterPlayer[], timeRange?: string): Promise<PlayerRawStats[]> {
    const eventFilterKey = eventFilter || 'All Events';
    const timeRangeKey = timeRange || 'All Time';
    
    // Compute roster version once to avoid repeated DB queries
    const rosterVersion = await dataCache.getRosterVersion();
    
    // Create roster lookup map for authoritative names and roles  
    const rosterMap = new Map<string, RosterPlayer>();
    const rosterSteamIds: string[] = [];
    
    if (rosterPlayers && rosterPlayers.length > 0) {
      rosterPlayers.forEach(player => {
        // CRITICAL: Use safeSteamId to prevent JavaScript BigInt scientific notation
        const steamIdString = safeSteamId(player.steam_id);
        rosterMap.set(steamIdString, player);
        rosterSteamIds.push(steamIdString);
      });
    }
    
    // Check cache first (pass roster version and constraint to avoid recomputation and incorrect caching)
    const cacheKey = `${eventFilterKey}_${timeRangeKey}`;
    const cached = await dataCache.getPlayerStats(cacheKey, rosterVersion, rosterSteamIds.length > 0 ? rosterSteamIds : undefined);
    if (cached) {
      console.log(`✅ Using cached player stats (Event: ${eventFilterKey}, Time: ${timeRangeKey})`);
      return cached;
    }
    
    console.log(`🔄 Loading player stats from Supabase... ${rosterPlayers ? `(constrained to ${rosterPlayers.length} roster players)` : '(no roster constraint)'}`);
    console.log(`📋 Filters - Event: ${eventFilterKey}, Time: ${timeRangeKey}`);

    try {
      
      // Apply event filtering based on user selection
      let eventsQuery = supabase.from('events').select('event_id, event_name');
      
      if (!eventFilter || eventFilter === 'All Events') {
        // FIXED: Load from ALL available events instead of hardcoded names
        // Don't filter by event name - get all events
        console.log(`🎯 Event filter: Loading from ALL available events in database`);
      } else {
        // Load from specific tournament only
        eventsQuery = eventsQuery.eq('event_name', eventFilter);
        console.log(`🎯 Event filter: Loading from specific event: ${eventFilter}`);
      }
      
      const { data: events, error: eventsError } = await eventsQuery.order('event_id', { ascending: false });

      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        throw new Error('No tournament events found in database');
      }

      // Extract event IDs from the events query result
      const eventIds = events.map(e => e.event_id);
      let filteredEventIds = eventIds;
      
      // Apply time range filtering at event level
      const dateRange = timeRangeToDateRange(timeRange);
      if (dateRange.startDate) {
        console.log(`🔍 Applying time filter via events/matches tables...`);
        
        // Find events that have matches within the time range
        const { data: matchesData, error: matchesError } = await supabase
          .from('matches')
          .select('event_id')
          .in('event_id', eventIds)
          .gte('match_date', dateRange.startDate)
          .lte('match_date', dateRange.endDate);
        
        if (matchesError) throw matchesError;
        
        if (matchesData && matchesData.length > 0) {
          // Get unique event IDs that have matches in the time range
          const eventsWithMatches = Array.from(new Set(matchesData.map(m => m.event_id)));
          filteredEventIds = eventIds.filter(id => eventsWithMatches.includes(id));
          console.log(`   📅 Time filter: After ${new Date(dateRange.startDate).toLocaleDateString()}`);
          console.log(`   ✅ Found ${filteredEventIds.length} events with matches in time range`);
        } else {
          console.log(`   ⚠️  No matches found in time range - returning empty results`);
          return [];
        }
      } else {
        console.log(`🎯 Loading data from ${filteredEventIds.length} events: ${events.map(e => e.event_name).join(', ')}`);
      }

      // STEP 1: Validate steamIds using players table as authoritative bridge
      console.log(`🔍 Validating ${rosterSteamIds.length} managed_players steamIds against Supabase players table...`);
      
      let validatedSteamIds: string[] = [];
      
      if (rosterSteamIds && rosterSteamIds.length > 0) {
        // Use safeSteamIdArray to filter and ensure valid string steamIds
        const validRosterSteamIds = safeSteamIdArray(rosterSteamIds);
        console.log(`🔍 Filtered steamIds: ${rosterSteamIds.length} → ${validRosterSteamIds.length} valid steamIds`);
        
        if (validRosterSteamIds.length === 0) {
          console.log('❌ No valid steamIds found in managed_players');
          return [];
        }
        
        // Keep steamIds as strings to avoid BigInt conversion precision issues
        const steamIdsAsStrings = validRosterSteamIds;
        
        // Split large OR queries into smaller batches to avoid Supabase query limits
        const BATCH_SIZE = 25;
        const batches = [];
        for (let i = 0; i < steamIdsAsStrings.length; i += BATCH_SIZE) {
          batches.push(steamIdsAsStrings.slice(i, i + BATCH_SIZE));
        }
        
        let allPlayersData: any[] = [];
        let processingErrors: any[] = [];
        
        // Process each batch separately
        for (let i = 0; i < batches.length; i++) {
          const batch = batches[i];
          
          try {
            const { data: batchData, error: batchError } = await supabase
              .from('players')
              .select('steam_id::text, user_name')
              .in('steam_id::text', batch);
              
            if (batchError) {
              console.log(`❌ BATCH ${i + 1} ERROR: ${batchError.message}`);
              processingErrors.push({ batch: i + 1, error: batchError });
              continue;
            }
            
            console.log(`✅ BATCH ${i + 1}: Found ${batchData.length}/${batch.length} players`);
            allPlayersData.push(...batchData);
          } catch (error) {
            console.log(`❌ BATCH ${i + 1} EXCEPTION: ${error}`);
            processingErrors.push({ batch: i + 1, error });
          }
        }
        
        // Use combined results
        const playersData = allPlayersData;
        const playersError = processingErrors.length > 0 ? processingErrors[0].error : null;
          
        if (playersError) throw playersError;
        
        validatedSteamIds = playersData.map(p => safeSteamId(p.steam_id));
        
        
        // Report validation results
        const missingPlayers = rosterSteamIds.filter(id => !validatedSteamIds.includes(String(id)));
        console.log(`✅ SteamID Validation: ${validatedSteamIds.length}/${rosterSteamIds.length} managed_players found in Supabase`);
        
        if (missingPlayers.length > 0) {
          console.log(`⚠️ Missing from Supabase players table: ${missingPlayers.slice(0, 5).join(', ')}${missingPlayers.length > 5 ? ` + ${missingPlayers.length - 5} more` : ''}`);
        }
        
        if (validatedSteamIds.length === 0) {
          console.log('❌ No managed_players found in Supabase players table - data integrity issue');
          return [];
        }
      } else {
        // No roster constraint - get all players from Supabase
        const { data: allPlayersData, error: allPlayersError } = await supabase
          .from('players')
          .select('steam_id::text');
          
        if (allPlayersError) throw allPlayersError;
        validatedSteamIds = allPlayersData.map(p => safeSteamId(p.steam_id));
        console.log(`🎯 No roster constraint - loaded ${validatedSteamIds.length} players from Supabase`);
      }
      
      const steamIds = validatedSteamIds;
      
      // STEP 2: Get team information from player_match_summary (for team names only)
      const { data: playerMatchData, error: playerMatchError } = await supabase
        .from('player_match_summary')
        .select('steam_id::text, team_id')
        .in('event_id', filteredEventIds)
        .in('steam_id::text', steamIds); // String casting to prevent precision loss

      if (playerMatchError) throw playerMatchError;

      // Fetch teams table for team names
      const teamIds = Array.from(new Set(playerMatchData.map(p => p.team_id).filter(Boolean)));
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('id, team_clan_name')
        .in('id', teamIds);

      if (teamsError) throw teamsError;

      // STEP 3: Fetch performance stats for validated steamIds only (with pagination)
      console.log(`🔄 Loading performance data for ${steamIds.length} validated players...`);
      
      const filters = { eventIds: filteredEventIds, steamIds };
      
      // Fetch all three stat tables in parallel with pagination
      const [generalStats, killStats, utilityStats] = await Promise.all([
        fetchAllRows<any>(
          'general_stats',
          'event_id, adr_t_side, adr_ct_side, kast_t_side, kast_ct_side, assists, deaths, trade_kills, trade_deaths, total_rounds_won, t_rounds_won, ct_rounds_won, steam_id::text',
          filters
        ),
        fetchAllRows<any>(
          'kill_stats',
          'event_id, kills, headshots, wallbang_kills, no_scope, through_smoke, blind_kills, victim_blind_kills, awp_kills, pistol_kills, first_kills, ct_first_kills, t_first_kills, first_deaths, ct_first_deaths, t_first_deaths, "2k", "3k", "4k", "5k", t_assisted_flashes, ct_assisted_flashes, steam_id::text',
          filters
        ),
        fetchAllRows<any>(
          'utility_stats',
          'event_id, assisted_flashes, flashes_thrown, t_flashes_thrown, ct_flashes_thrown, t_total_util_dmg, ct_total_util_dmg, he_thrown, infernos_thrown, smokes_thrown, total_util_thrown, steam_id::text',
          filters
        )
      ]);
      
      console.log(`📊 Fetched all stats: ${generalStats.length} general, ${killStats.length} kill, ${utilityStats.length} utility records`);

      // Aggregate stats across events for players who appear in multiple tournaments
      const aggregatedGeneralStats = new Map<string, any>();
      const aggregatedKillStats = new Map<string, any>();  
      const aggregatedUtilityStats = new Map<string, any>();

      // Aggregate general stats by steam_id across all events  
      generalStats.forEach(stat => {
        const steamId = safeSteamId(stat.steam_id); // FIXED: Use safeSteamId to prevent scientific notation
        if (aggregatedGeneralStats.has(steamId)) {
          const existing = aggregatedGeneralStats.get(steamId);
          // Sum additive stats
          aggregatedGeneralStats.set(steamId, {
            ...existing,
            assists: (existing.assists || 0) + (stat.assists || 0),
            deaths: (existing.deaths || 0) + (stat.deaths || 0),
            trade_kills: (existing.trade_kills || 0) + (stat.trade_kills || 0),
            trade_deaths: (existing.trade_deaths || 0) + (stat.trade_deaths || 0),
            total_rounds_won: (existing.total_rounds_won || 0) + (stat.total_rounds_won || 0),
            t_rounds_won: (existing.t_rounds_won || 0) + (stat.t_rounds_won || 0),
            ct_rounds_won: (existing.ct_rounds_won || 0) + (stat.ct_rounds_won || 0),
            // Preserve ADR and KAST from Supabase (already calculated correctly)
            adr_t_side: stat.adr_t_side || existing.adr_t_side,
            adr_ct_side: stat.adr_ct_side || existing.adr_ct_side,
            kast_t_side: stat.kast_t_side || existing.kast_t_side,
            kast_ct_side: stat.kast_ct_side || existing.kast_ct_side
          });
        } else {
          aggregatedGeneralStats.set(steamId, { ...stat });
        }
      });

      // Aggregate kill stats by steam_id across all events
      killStats.forEach(stat => {
        const steamId = safeSteamId(stat.steam_id); // FIXED: Use safeSteamId to prevent scientific notation
        if (aggregatedKillStats.has(steamId)) {
          const existing = aggregatedKillStats.get(steamId);
          // Sum all kill-related stats
          aggregatedKillStats.set(steamId, {
            ...existing,
            kills: (existing.kills || 0) + (stat.kills || 0),
            headshots: (existing.headshots || 0) + (stat.headshots || 0),
            wallbang_kills: (existing.wallbang_kills || 0) + (stat.wallbang_kills || 0),
            no_scope: (existing.no_scope || 0) + (stat.no_scope || 0),
            through_smoke: (existing.through_smoke || 0) + (stat.through_smoke || 0),
            blind_kills: (existing.blind_kills || 0) + (stat.blind_kills || 0),
            victim_blind_kills: (existing.victim_blind_kills || 0) + (stat.victim_blind_kills || 0),
            awp_kills: (existing.awp_kills || 0) + (stat.awp_kills || 0),
            pistol_kills: (existing.pistol_kills || 0) + (stat.pistol_kills || 0),
            first_kills: (existing.first_kills || 0) + (stat.first_kills || 0),
            ct_first_kills: (existing.ct_first_kills || 0) + (stat.ct_first_kills || 0),
            t_first_kills: (existing.t_first_kills || 0) + (stat.t_first_kills || 0),
            first_deaths: (existing.first_deaths || 0) + (stat.first_deaths || 0),
            ct_first_deaths: (existing.ct_first_deaths || 0) + (stat.ct_first_deaths || 0),
            t_first_deaths: (existing.t_first_deaths || 0) + (stat.t_first_deaths || 0),
            // Multi-kill stats aggregation - CRITICAL for PIV calculations
            "2k": (existing["2k"] || 0) + (stat["2k"] || 0),
            "3k": (existing["3k"] || 0) + (stat["3k"] || 0),
            "4k": (existing["4k"] || 0) + (stat["4k"] || 0),
            "5k": (existing["5k"] || 0) + (stat["5k"] || 0),
            // Side-specific flash assists from kill_stats table
            t_assisted_flashes: (existing.t_assisted_flashes || 0) + (stat.t_assisted_flashes || 0),
            ct_assisted_flashes: (existing.ct_assisted_flashes || 0) + (stat.ct_assisted_flashes || 0)
          });
        } else {
          aggregatedKillStats.set(steamId, { ...stat });
        }
      });

      // Aggregate utility stats by steam_id across all events
      utilityStats.forEach(stat => {
        const steamId = safeSteamId(stat.steam_id); // FIXED: Use safeSteamId to prevent scientific notation
        if (aggregatedUtilityStats.has(steamId)) {
          const existing = aggregatedUtilityStats.get(steamId);
          // Sum all utility-related stats
          aggregatedUtilityStats.set(steamId, {
            ...existing,
            assisted_flashes: (existing.assisted_flashes || 0) + (stat.assisted_flashes || 0),
            flashes_thrown: (existing.flashes_thrown || 0) + (stat.flashes_thrown || 0),
            t_flashes_thrown: (existing.t_flashes_thrown || 0) + (stat.t_flashes_thrown || 0),
            ct_flashes_thrown: (existing.ct_flashes_thrown || 0) + (stat.ct_flashes_thrown || 0),
            t_total_util_dmg: (existing.t_total_util_dmg || 0) + (stat.t_total_util_dmg || 0),
            ct_total_util_dmg: (existing.ct_total_util_dmg || 0) + (stat.ct_total_util_dmg || 0),
            he_thrown: (existing.he_thrown || 0) + (stat.he_thrown || 0),
            infernos_thrown: (existing.infernos_thrown || 0) + (stat.infernos_thrown || 0),
            smokes_thrown: (existing.smokes_thrown || 0) + (stat.smokes_thrown || 0),
            total_util_thrown: (existing.total_util_thrown || 0) + (stat.total_util_thrown || 0)
          });
        } else {
          aggregatedUtilityStats.set(steamId, { ...stat });
        }
      });

      // Recalculate ratios from aggregated data
      aggregatedGeneralStats.forEach((generalStat, steamId) => {
        const killStat = aggregatedKillStats.get(steamId);
        const utilityStat = aggregatedUtilityStats.get(steamId);

        // Recalculate K/D ratio from aggregated kills and deaths
        if (killStat && generalStat.deaths > 0) {
          generalStat.kd = killStat.kills / generalStat.deaths;
        }

        // Recalculate total utility damage
        if (utilityStat) {
          utilityStat.total_util_dmg = (utilityStat.t_total_util_dmg || 0) + (utilityStat.ct_total_util_dmg || 0);
        }
      });

      console.log(`📊 Cross-event aggregation complete: ${generalStats.length} general records → ${aggregatedGeneralStats.size} unique players`);

      // Create lookup maps from aggregated data (no longer need playersMap - using rosterMap instead)
      const teamsMap = new Map(teamsData.map(t => [t.id.toString(), t]));

      // FIXED: Build player list from performance data, not player_match_summary
      // Get all steamIds that have actual performance data
      const allSteamIds = new Set([
        ...Array.from(aggregatedGeneralStats.keys()),
        ...Array.from(aggregatedKillStats.keys()), 
        ...Array.from(aggregatedUtilityStats.keys())
      ]);

      // Build team assignment lookup from player_match_summary (for enrichment only)
      const teamAssignments = new Map<string, string>();
      playerMatchData.forEach(playerMatch => {
        const steamIdStr = safeSteamId(playerMatch.steam_id); // FIXED: Use safeSteamId to prevent scientific notation
        if (!teamAssignments.has(steamIdStr) && playerMatch.team_id) {
          teamAssignments.set(steamIdStr, playerMatch.team_id.toString());
        }
      });
      
      console.log(`✅ Performance data found for ${allSteamIds.size} players (was filtering by player_match_summary to ${playerMatchData.length} entries)`);

      // Combine data into flat PlayerRawStats structure
      const players: PlayerRawStats[] = Array.from(allSteamIds).map(steamId => {
        const rosterPlayer = rosterMap.get(steamId); // Use managed_players data for identity
        const teamId = teamAssignments.get(steamId);
        const teamInfo = teamId ? teamsMap.get(teamId) : null;
        const general = aggregatedGeneralStats.get(steamId);
        const kills = aggregatedKillStats.get(steamId);
        const utility = aggregatedUtilityStats.get(steamId);

        // Map normalized data back to flat PlayerRawStats structure (camelCase)
        // Adapter layer will convert camelCase → snake_case for PIV calculator
        return {
          steamId,
          userName: rosterPlayer?.name || 'Unknown Player', // ✅ Use authoritative name from managed_players
          teamName: teamInfo?.team_clan_name || rosterPlayer?.team || 'Unknown Team', // ✅ Use match data team first, fall back to managed_players
          
          // Kill stats (camelCase for PlayerRawStats interface)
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

          // General stats (camelCase for PlayerRawStats interface)
          assists: general?.assists || 0,
          deaths: general?.deaths || 0,
          kd: general?.kd || 0,
          tradeKills: general?.trade_kills || 0,
          tradeDeaths: general?.trade_deaths || 0,
          
          // Side-specific ADR and KAST (critical for PIV) - camelCase for PlayerRawStats
          adrTSide: general?.adr_t_side || 0,
          adrCtSide: general?.adr_ct_side || 0,
          kastTSide: general?.kast_t_side || 0,
          kastCtSide: general?.kast_ct_side || 0,
          
          // Rounds won - camelCase for PlayerRawStats interface
          totalRoundsWon: general?.total_rounds_won || 0,
          tRoundsWon: general?.t_rounds_won || 0,
          ctRoundsWon: general?.ct_rounds_won || 0,

          // Utility stats (camelCase for PlayerRawStats interface)
          assistedFlashes: utility?.assisted_flashes || 0,
          tAssistedFlashes: kills?.t_assisted_flashes || 0,  // From kill_stats table
          ctAssistedFlashes: kills?.ct_assisted_flashes || 0, // From kill_stats table
          flashesThrown: utility?.flashes_thrown || 0,
          ctFlashesThrown: utility?.ct_flashes_thrown || 0,
          tFlashesThrown: utility?.t_flashes_thrown || 0,
          flashesThrownInPistolRound: utility?.flashes_thrown_in_pistol_round || 0,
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

          // Critical: Utility damage (used in PIV calculations) - camelCase for PlayerRawStats
          totalUtilDmg: utility?.total_util_dmg || 0,
          ctTotalUtilDmg: utility?.ct_total_util_dmg || 0,
          tTotalUtilDmg: utility?.t_total_util_dmg || 0,

          // Multi-kill stats (essential for PIV) - from kill_stats table
          multiKills: (kills?.["2k"] || 0) + (kills?.["3k"] || 0) + (kills?.["4k"] || 0) + (kills?.["5k"] || 0),
          "2k": kills?.["2k"] || 0,
          "3k": kills?.["3k"] || 0,
          "4k": kills?.["4k"] || 0,
          "5k": kills?.["5k"] || 0,

          // Additional fields that may be needed
          role: undefined,
          secondaryRole: undefined,
          isMainAwper: false,
          isIGL: false,
        };
      });

      console.log(`✅ Loaded ${players.length} players from Supabase`);
      
      // Cache the results for future requests (pass roster version and constraint to avoid recomputation)
      await dataCache.setPlayerStats(eventFilterKey, players, rosterVersion, rosterSteamIds.length > 0 ? rosterSteamIds : undefined);
      
      return players;

    } catch (error) {
      console.error("❌ Failed to load player stats from Supabase:", error);
      throw error;
    }
  }

  /**
   * Load round data from Supabase with event filtering
   */
  async loadRoundData(eventFilter?: string, timeRange?: string): Promise<any[]> {
    const eventFilterKey = eventFilter || 'All Events';
    const timeRangeKey = timeRange || 'All Time';
    
    // Compute roster version once to avoid repeated DB queries
    const rosterVersion = await dataCache.getRosterVersion();
    
    // Check cache first (pass roster version to avoid recomputation)
    const cacheKey = `${eventFilterKey}_${timeRangeKey}`;
    const cached = await dataCache.getRoundData(cacheKey, rosterVersion);
    if (cached) {
      console.log(`✅ Using cached round data (Event: ${eventFilterKey}, Time: ${timeRangeKey})`);
      return cached;
    }
    
    console.log("🔄 Loading round data from Supabase...");
    console.log(`📋 Filters - Event: ${eventFilterKey}, Time: ${timeRangeKey}`);

    try{
      // Apply same event filtering logic as player stats loading
      let eventsQuery = supabase.from('events').select('event_id, event_name');
      
      if (!eventFilter || eventFilter === 'All Events') {
        // Load from ALL available events in database (no filter)
        console.log(`🎯 Round Event filter: Loading from ALL available events in database`);
      } else {
        // Load from specific tournament only
        eventsQuery = eventsQuery.eq('event_name', eventFilter);
        console.log(`🎯 Round Event filter: Loading from specific event: ${eventFilter}`);
      }
      
      const { data: events, error: eventsError } = await eventsQuery.order('event_id', { ascending: false });

      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        throw new Error('No tournament events found in database');
      }

      // Extract event IDs from the events query result
      const eventIds = events.map(e => e.event_id);
      let filteredEventIds = eventIds;
      
      // Apply time range filtering at event level
      const dateRange = timeRangeToDateRange(timeRange);
      if (dateRange.startDate) {
        console.log(`🔍 Applying time filter via events/matches tables for rounds...`);
        
        const { data: matchesData, error: matchesError } = await supabase
          .from('matches')
          .select('event_id')
          .in('event_id', eventIds)
          .gte('match_date', dateRange.startDate)
          .lte('match_date', dateRange.endDate);
        
        if (matchesError) throw matchesError;
        
        if (matchesData && matchesData.length > 0) {
          const eventsWithMatches = Array.from(new Set(matchesData.map(m => m.event_id)));
          filteredEventIds = eventIds.filter(id => eventsWithMatches.includes(id));
          console.log(`   📅 Time filter: After ${new Date(dateRange.startDate).toLocaleDateString()}`);
          console.log(`   ✅ Found ${filteredEventIds.length} events with matches in time range`);
        } else {
          console.log(`   ⚠️  No matches found in time range - returning empty results`);
          return [];
        }
      } else {
        console.log(`🎯 Loading rounds from ${filteredEventIds.length} events: ${events.map(e => e.event_name).join(', ')}`);
      }

      // Fetch round data with parallel batch loading (21,104 total rounds)
      const startTime = Date.now();
      const BATCH_SIZE = 1000;
      const CONCURRENT_BATCHES = 5; // Load 5 batches in parallel
      
      console.log(`📊 Fetching round data with parallel batch loading (${CONCURRENT_BATCHES} concurrent batches)...`);
      
      // First, get total count to know how many batches we need
      const { count, error: countError } = await supabase
        .from('rounds')
        .select('*', { count: 'exact', head: true })
        .in('event_id', filteredEventIds);
      
      if (countError) throw countError;
      
      const totalRecords = count || 0;
      const totalBatches = Math.ceil(totalRecords / BATCH_SIZE);
      console.log(`📊 Total records to load: ${totalRecords} (${totalBatches} batches)`);
      
      let allRounds: any[] = new Array(totalRecords); // Pre-allocate array
      let loadedCount = 0;
      
      // Load batches in parallel groups
      for (let batchGroup = 0; batchGroup < totalBatches; batchGroup += CONCURRENT_BATCHES) {
        const batchPromises = [];
        
        for (let i = 0; i < CONCURRENT_BATCHES && (batchGroup + i) < totalBatches; i++) {
          const batchIndex = batchGroup + i;
          const start = batchIndex * BATCH_SIZE;
          const end = start + BATCH_SIZE - 1;
          
          batchPromises.push(
            supabase
              .from('rounds')
              .select(`
                *,
                matches!inner (
                  map_name,
                  file_id
                )
              `)
              .in('event_id', filteredEventIds)
              .order('round_num')
              .range(start, end)
              .then(result => ({ batchIndex, start, ...result }))
          );
        }
        
        // Wait for all batches in this group to complete
        const results = await Promise.all(batchPromises);
        
        // Process results
        for (const { batchIndex, start, data, error } of results) {
          if (error) throw error;
          if (data && data.length > 0) {
            // Insert data at correct position in pre-allocated array
            for (let j = 0; j < data.length; j++) {
              allRounds[start + j] = data[j];
            }
            loadedCount += data.length;
          }
        }
        
        // Progress logging (only every 5 batches to reduce noise)
        if ((batchGroup / CONCURRENT_BATCHES) % 5 === 0 || batchGroup + CONCURRENT_BATCHES >= totalBatches) {
          const progress = Math.round((loadedCount / totalRecords) * 100);
          console.log(`  📦 Progress: ${loadedCount}/${totalRecords} records (${progress}%)`);
        }
      }
      
      // Remove any null entries (from pre-allocation)
      allRounds = allRounds.filter(r => r != null);
      
      const elapsedMs = Date.now() - startTime;
      console.log(`✅ Parallel loading complete: ${allRounds.length} rounds in ${elapsedMs}ms (~${Math.round(elapsedMs / totalBatches)}ms per batch avg)`);
      const roundsData = allRounds;
      
      // Debug: Log sample round structure to verify mapping
      if (roundsData.length > 0) {
        const sample = roundsData[0];
        const bombPlantCount = roundsData.filter(r => r.bomb_plant != null).length;
        console.log(`🔍 [DEBUG] Round data mapping: ${roundsData.length} rounds, ${bombPlantCount} with bomb plants`);
      }

      // Convert to camelCase for internal consistency (following platform naming standard)
      const mappedRounds = roundsData.map(round => ({
        roundNum: round.round_num,
        ctTeam: round.ct_team_clan_name || round.ct_team || 'Unknown CT Team',
        tTeam: round.t_team_clan_name || round.t_team || 'Unknown T Team',
        winnerTeam: round.winner_clan_name || round.winner_team || 'Unknown Winner',
        ctEquipValue: parseInt(round.ct_team_current_equip_value || '0'),
        tEquipValue: parseInt(round.t_team_current_equip_value || '0'),
        ctBuyType: round.ct_buy_type || '',
        tBuyType: round.t_buy_type || '',
        demoFileName: round.demo_file_name || '',
        fileId: round.matches?.file_id || round.file_id || '', // Match file_id for linking to player_match_summary
        map: round.matches?.map_name || '',
        winner: round.winner,
        reason: round.reason || 'ct_killed',
        bombPlant: round.bomb_plant != null,
        bombSite: round.bomb_site || 'not_planted',
        ctLosingStreak: parseInt(round.ct_losing_streak || '0'),
        tLosingStreak: parseInt(round.t_losing_streak || '0'),
        firstAdvantage: round.advantage_5v4 || 'ct',
        start: round.start || '',
        freeze_end: round.freeze_end || '',
        end: round.end || '',
        bomb_plant: round.bomb_plant || ''
      }));

      console.log(`✅ Loaded ${mappedRounds.length} rounds from Supabase with proper mapping`);
      
      // Cache the results for future requests (pass roster version to avoid recomputation)
      await dataCache.setRoundData(cacheKey, mappedRounds, rosterVersion);
      
      return mappedRounds;

    } catch (error) {
      console.error("❌ Failed to load round data from Supabase:", error);
      throw error;
    }
  }

  /**
   * Load clutch data from Supabase clutches_data table
   * @param eventFilter - Filter by specific event or 'All Events'
   * @param rosterSteamIds - Array of steamIds to constrain results to (roster filtering)
   */
  async loadClutchData(eventFilter?: string, rosterSteamIds?: string[], timeRange?: string): Promise<any[]> {
    const eventFilterKey = eventFilter || 'All Events';
    const timeRangeKey = timeRange || 'All Time';
    
    // Compute roster version once to avoid repeated DB queries
    const rosterVersion = await dataCache.getRosterVersion();
    
    // Check cache first (pass roster version and constraint to avoid recomputation and incorrect caching)
    const cacheKey = `${eventFilterKey}_${timeRangeKey}`;
    const cached = await dataCache.getClutchData(cacheKey, rosterVersion, rosterSteamIds);
    if (cached) {
      console.log(`✅ Using cached clutch data (Event: ${eventFilterKey}, Time: ${timeRangeKey})`);
      return cached;
    }
    
    console.log(`🔄 Loading clutch data from Supabase... ${rosterSteamIds ? `(constrained to ${rosterSteamIds.length} roster steamIds)` : '(no roster constraint)'}`);
    console.log(`📋 Filters - Event: ${eventFilterKey}, Time: ${timeRangeKey}`);
    
    try {
      // Apply same event filtering logic as player stats and round data
      let eventsQuery = supabase.from('events').select('event_id, event_name');
      
      if (!eventFilter || eventFilter === 'All Events') {
        // Load from ALL available events in database (no filter)
        console.log(`🎯 Clutch Event filter: Loading from ALL available events in database`);
      } else {
        // Load from specific tournament only
        eventsQuery = eventsQuery.eq('event_name', eventFilter);
        console.log(`🎯 Clutch Event filter: Loading from specific event: ${eventFilter}`);
      }
      
      const { data: events, error: eventsError } = await eventsQuery.order('event_id', { ascending: false });

      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        throw new Error('No tournament events found in database');
      }

      // Extract event IDs from the events query result
      const eventIds = events.map(e => e.event_id);
      let filteredEventIds = eventIds;
      
      // Apply time range filtering at event level
      const dateRange = timeRangeToDateRange(timeRange);
      if (dateRange.startDate) {
        console.log(`🔍 Applying time filter via events/matches tables for clutches...`);
        
        const { data: matchesData, error: matchesError } = await supabase
          .from('matches')
          .select('event_id')
          .in('event_id', eventIds)
          .gte('match_date', dateRange.startDate)
          .lte('match_date', dateRange.endDate);
        
        if (matchesError) throw matchesError;
        
        if (matchesData && matchesData.length > 0) {
          const eventsWithMatches = Array.from(new Set(matchesData.map(m => m.event_id)));
          filteredEventIds = eventIds.filter(id => eventsWithMatches.includes(id));
          console.log(`   📅 Time filter: After ${new Date(dateRange.startDate).toLocaleDateString()}`);
          console.log(`   ✅ Found ${filteredEventIds.length} events with matches in time range`);
        } else {
          console.log(`   ⚠️  No matches found in time range - returning empty results`);
          return [];
        }
      } else {
        console.log(`🎯 Loading clutches from ${filteredEventIds.length} events: ${events.map(e => e.event_name).join(', ')}`);
      }

      // Prepare roster filter
      const validSteamIds = rosterSteamIds && rosterSteamIds.length > 0 
        ? rosterSteamIds.filter(id => id && id.trim() !== '')
        : [];
      
      if (validSteamIds.length > 0) {
        console.log(`🎯 Roster filtering clutches to ${validSteamIds.length} steamIds (using ::text casting for precision)`);
      }

      // Pagination setup to handle Supabase's default 1000-row limit
      const BATCH_SIZE = 1000;
      let allClutchData: any[] = [];
      let start = 0;
      let hasMore = true;
      let batchCount = 0;

      console.log(`📊 Fetching clutch data in batches of ${BATCH_SIZE}...`);

      while (hasMore) {
        // Build query for current batch with deterministic ordering
        // Cast clutcher_steamid AND opponent_steamid to text server-side to prevent int8 corruption
        let batchQuery = supabase
          .from('clutches_data')
          .select('*, clutcher_steamid::text, opponent_steamid::text')
          .in('event_id', filteredEventIds)
          .order('id', { ascending: true })  // Ensure deterministic pagination
          .range(start, start + BATCH_SIZE - 1);
        
        // Apply roster filtering if provided
        if (validSteamIds.length > 0) {
          batchQuery = batchQuery.in('clutcher_steamid::text', validSteamIds);
        }
        
        const { data, error } = await batchQuery;

        if (error) throw error;

        batchCount++;
        const recordsInBatch = data ? data.length : 0;
        const endRow = recordsInBatch > 0 ? start + recordsInBatch - 1 : start;
        console.log(`  📦 Batch ${batchCount}: Loaded ${recordsInBatch} records (rows ${start}-${endRow})`);

        // Accumulate results
        if (data && data.length > 0) {
          allClutchData.push(...data);  // More efficient than concat
        }

        // Check if we got less than BATCH_SIZE (means we're done)
        if (!data || data.length < BATCH_SIZE) {
          hasMore = false;
        } else {
          start += BATCH_SIZE;
        }
      }

      console.log(`✅ Pagination complete: Loaded ${allClutchData.length} total clutch records across ${batchCount} batch(es)`);

      const clutchData = allClutchData;

      // Transform clutch data to format expected by PIV calculator
      const mappedClutchData = clutchData.map(clutch => ({
        clutcher_steamid: clutch.clutcher_steamid, // Already text-casted by ::text in SELECT query
        clutcher_name: 'Unknown Player', // Will be resolved by PIV calculator
        round_num: clutch.round_num || 0,
        demo_file_name: clutch.match_name || '',
        opponents_at_start: clutch.opponents_at_start,
        clutch_kills: clutch.clutch_kills,
        clutch_outcome: clutch.clutch_outcome === 'won' ? 1 : 0, // Convert string to number
        round_won: clutch.round_won,
        clutcher_survived_round: clutch.clutcher_survived_round ? 1 : 0, // Convert boolean to number for consistency
        event_id: clutch.event_id || 0,
        match_id: clutch.file_id || 0, // Use file_id from schema
        round_id: clutch.id || 0, // Use primary key id
        one_v_one_situation: clutch['1v1_situation'] || false,
        opponent_steamid: clutch.opponent_steamid || null, // NEW: Opponent in 1v1 clutch
        clutcher_team_side: clutch.clutcher_team_side || 'ct' // Ensure side is always present
      }));

      // Diagnostic: Count 1v1 situations in loaded data
      const total1v1Count = mappedClutchData.filter(c => c.one_v_one_situation === true).length;
      const total1v2Count = mappedClutchData.filter(c => c.opponents_at_start === 2).length;
      const total1v3Count = mappedClutchData.filter(c => c.opponents_at_start === 3).length;
      const opponentSteamIdCount = mappedClutchData.filter(c => c.opponent_steamid && c.opponent_steamid !== null).length;
      
      // Sample a few 1v1 situations to verify data
      const sample1v1 = mappedClutchData
        .filter(c => c.one_v_one_situation === true)
        .slice(0, 3)
        .map(c => ({ steamId: c.clutcher_steamid, opps: c.opponents_at_start, outcome: c.clutch_outcome, opponent: c.opponent_steamid }));
      
      // CRITICAL DEBUG: Check raw Supabase values for first record
      if (clutchData.length > 0) {
        const firstClutch = clutchData[0];
        console.log(`🔍 RAW SUPABASE DATA (first clutch):`, {
          has_1v1_situation_field: '1v1_situation' in firstClutch,
          one_v_one_value_from_bracket: firstClutch['1v1_situation'],
          one_v_one_value_from_dot: firstClutch.one_v_one_situation,
          all_keys: Object.keys(firstClutch).slice(0, 15)
        });
      }
      
      console.log(`✅ Loaded ${mappedClutchData.length} clutch situations from Supabase`);
      console.log(`🔍 CLUTCH BREAKDOWN: 1v1=${total1v1Count}, 1v2=${total1v2Count}, 1v3=${total1v3Count}`);
      console.log(`🎯 OPPONENT_STEAMID POPULATED: ${opponentSteamIdCount} out of ${mappedClutchData.length} clutches (${total1v1Count} are 1v1 situations)`);
      if (sample1v1.length > 0) {
        console.log(`📋 Sample 1v1 situations:`, JSON.stringify(sample1v1, null, 2));
      }
      
      // Cache the results for future requests (pass roster version and constraint to avoid recomputation)
      await dataCache.setClutchData(eventFilterKey, mappedClutchData, rosterVersion, rosterSteamIds);
      
      return mappedClutchData;
      
    } catch (error) {
      console.error("❌ Failed to load clutch data from Supabase:", error);
      throw error;
    }
  }

  /**
   * Normalizes team names for fuzzy matching (shared with headToHeadAnalyzer)
   */
  private normalizeTeamName(teamName: string): string {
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
      'team falcons': 'falcons',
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
   * Load match history for a team from matches table
   * Uses same reliable team ID lookup as headToHeadAnalyzer
   * @param teamName - Team name to search for
   * @param limit - Maximum number of matches to return (default: 50)
   */
  async loadMatchHistory(teamName: string, limit: number = 50): Promise<MatchHistory[]> {
    try {
      console.log(`🔄 Loading match history for ${teamName} (limit: ${limit})...`);
      
      // STEP 1: Normalize team name and look up team ID from teams table (same approach as H2H)
      const teamNormalized = this.normalizeTeamName(teamName);
      console.log(`   Normalized: ${teamName} → ${teamNormalized}`);
      
      const { data: teamData, error: teamError } = await supabase
        .from('teams')
        .select('id, team_clan_name')
        .ilike('team_clan_name', `%${teamNormalized}%`)
        .limit(1)
        .single();
      
      if (teamError || !teamData) {
        console.warn(`⚠️ Team not found in teams table: ${teamName} (normalized: ${teamNormalized})`);
        console.warn(`   Returning empty match history - team must exist in teams table for authentic data`);
        return [];
      }
      
      const teamId = teamData.id;
      console.log(`✅ Found team ID: ${teamName} → ${teamData.team_clan_name} (ID: ${teamId})`);
      
      // STEP 2: Query matches using team ID (winner OR defeated)
      const { data: matches, error } = await supabase
        .from('matches')
        .select('file_id, match_name, map_name, match_date, winner_team_id, defeated_team_id, winner_score, defeated_score, game_number, event_id')
        .or(`winner_team_id.eq.${teamId},defeated_team_id.eq.${teamId}`)
        .order('match_date', { ascending: false })
        .limit(limit);
      
      if (error) {
        console.error('❌ Error loading match history:', error);
        throw error;
      }
      
      if (!matches || matches.length === 0) {
        console.log(`⚠️ No match history found for ${teamName} (ID: ${teamId})`);
        return [];
      }
      
      // STEP 3: Resolve ALL team names from team IDs for display
      const teamIds = Array.from(new Set(matches.flatMap(m => [m.winner_team_id, m.defeated_team_id]).filter(Boolean)));
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('id, team_clan_name')
        .in('id', teamIds);
      
      if (teamsError) {
        console.error('❌ Error loading team names:', teamsError);
      }
      
      const teamMap = new Map((teamsData || []).map(t => [t.id, t.team_clan_name]));
      
      console.log(`✅ Loaded ${matches.length} matches for ${teamName} using team ID ${teamId}`);
      
      return matches.map(match => ({
        file_id: match.file_id,
        match_name: match.match_name,
        map_name: match.map_name,
        match_date: match.match_date || '',
        winner_team_id: match.winner_team_id || 0,
        defeated_team_id: match.defeated_team_id || 0,
        winner_score: match.winner_score || 0,
        defeated_score: match.defeated_score || 0,
        game_number: match.game_number || '',
        event_id: match.event_id,
        winner_team_name: teamMap.get(match.winner_team_id),
        defeated_team_name: teamMap.get(match.defeated_team_id)
      }));
      
    } catch (error) {
      console.error("❌ Failed to load match history from Supabase:", error);
      throw error;
    }
  }

  /**
   * Load all managed players from Supabase managed_players table
   * Uses caching to avoid repeated queries during PIV calculations
   * 
   * IMPORTANT: 
   * - Casts steam_id to text to prevent JavaScript BigInt precision loss
   * - Generates sequential IDs in-memory since Supabase table has no id column
   * - Maps snake_case columns to camelCase for internal use
   */
  async loadManagedPlayers(): Promise<ManagedPlayerData[]> {
    // Check cache first
    const cached = dataCache.getManagedPlayers();
    if (cached) {
      return cached;
    }

    console.log(`🔄 Loading all managed players from Supabase...`);

    try {
      const { data, error } = await supabase
        .from('managed_players')
        .select(`
          name,
          team,
          steam_id::text,
          t_role,
          ct_role,
          igl,
          is_active,
          player_image_url,
          country_code,
          age,
          price,
          contract_end,
          specialist_maps
        `)
        .order('team')
        .order('name');

      if (error) {
        console.error('❌ Error loading managed players from Supabase:', error);
        throw error;
      }

      if (!data || data.length === 0) {
        console.warn('⚠️ No managed players found in Supabase');
        return [];
      }

      // Map snake_case to camelCase and generate sequential IDs
      const mappedPlayers: ManagedPlayerData[] = data.map((player, index) => ({
        id: index + 1,
        name: player.name || '',
        team: player.team || '',
        steamId: player.steam_id ? safeSteamId(player.steam_id) : null,
        tRole: player.t_role || '',
        ctRole: player.ct_role || '',
        igl: player.igl ?? false,
        isActive: player.is_active ?? true,
        playerImageUrl: player.player_image_url || null,
        countryCode: player.country_code || null,
        age: player.age || null,
        price: player.price || null,
        contractEnd: player.contract_end || null,
        specialistMaps: player.specialist_maps || null
      }));

      console.log(`✅ Loaded ${mappedPlayers.length} managed players from Supabase`);
      
      // Cache the results
      dataCache.setManagedPlayers(mappedPlayers);

      return mappedPlayers;

    } catch (error) {
      console.error('❌ Failed to load managed players from Supabase:', error);
      throw error;
    }
  }

  /**
   * Load only active managed players from Supabase managed_players table
   * Uses caching to avoid repeated queries - critical for PIV calculations
   * 
   * This method is called many times during PIV calculation, so caching is essential
   */
  async loadActiveManagedPlayers(): Promise<ManagedPlayerData[]> {
    // Check cache first
    const cached = dataCache.getActiveManagedPlayers();
    if (cached) {
      return cached;
    }

    console.log(`🔄 Loading active managed players from Supabase...`);

    try {
      const { data, error } = await supabase
        .from('managed_players')
        .select(`
          name,
          team,
          steam_id::text,
          t_role,
          ct_role,
          igl,
          is_active,
          player_image_url,
          country_code,
          age,
          price,
          contract_end,
          specialist_maps
        `)
        .eq('is_active', true)
        .order('team')
        .order('name');

      if (error) {
        console.error('❌ Error loading active managed players from Supabase:', error);
        throw error;
      }

      if (!data || data.length === 0) {
        console.warn('⚠️ No active managed players found in Supabase');
        return [];
      }

      // Map snake_case to camelCase and generate sequential IDs
      const mappedPlayers: ManagedPlayerData[] = data.map((player, index) => ({
        id: index + 1,
        name: player.name || '',
        team: player.team || '',
        steamId: player.steam_id ? safeSteamId(player.steam_id) : null,
        tRole: player.t_role || '',
        ctRole: player.ct_role || '',
        igl: player.igl ?? false,
        isActive: true,
        playerImageUrl: player.player_image_url || null,
        countryCode: player.country_code || null,
        age: player.age || null,
        price: player.price || null,
        contractEnd: player.contract_end || null,
        specialistMaps: player.specialist_maps || null
      }));

      console.log(`✅ Loaded ${mappedPlayers.length} active managed players from Supabase`);
      
      // Cache the results
      dataCache.setActiveManagedPlayers(mappedPlayers);

      return mappedPlayers;

    } catch (error) {
      console.error('❌ Failed to load active managed players from Supabase:', error);
      throw error;
    }
  }

  /**
   * Load player → file_ids mapping from player_match_summary
   * This shows which matches each player actually participated in
   * Used for precise round-type weighting in PIV calculations
   * 
   * @param eventFilter - Filter by specific event or 'All Events'
   * @returns Map of steamId → Set of file_ids (matches participated in)
   */
  async loadPlayerFileIds(eventFilter?: string): Promise<Map<string, Set<string>>> {
    const eventFilterKey = eventFilter || 'All Events';
    console.log(`🔄 Loading player → file_ids mapping from player_match_summary (filter: ${eventFilterKey})...`);
    console.log(`   📊 When 'All Events': NO event filtering applied - loading ALL player_match_summary records`);
    
    try {
      
      // Get player → file_ids from player_match_summary with pagination
      const BATCH_SIZE = 1000;
      const allPlayerMatchData: Array<{ steam_id: string; file_id: string }> = [];
      let offset = 0;
      let hasMore = true;
      
      while (hasMore) {
        let query = supabase
          .from('player_match_summary')
          .select('steam_id::text, file_id');
        
        // Only apply event filtering when a specific event is requested
        if (eventFilterKey !== 'All Events') {
          // Get event IDs for the specific event
          const { data: events, error: eventsError } = await supabase
            .from('events')
            .select('event_id')
            .eq('event_name', eventFilterKey);
          
          if (eventsError) throw eventsError;
          if (events && events.length > 0) {
            const eventIds = events.map(e => e.event_id);
            query = query.in('event_id', eventIds);
          }
        }
        // When 'All Events', NO event filtering - load ALL records from player_match_summary
        
        const { data: batchData, error: batchError } = await query.range(offset, offset + BATCH_SIZE - 1);
        
        if (batchError) throw batchError;
        
        if (batchData && batchData.length > 0) {
          allPlayerMatchData.push(...batchData);
          offset += BATCH_SIZE;
          hasMore = batchData.length === BATCH_SIZE; // Continue if we got a full batch
        } else {
          hasMore = false;
        }
      }
      
      if (allPlayerMatchData.length === 0) {
        console.log('⚠️ No player match data found');
        return new Map();
      }
      
      // Build player → Set of file_ids (matches they actually played)
      const playerFileIds = new Map<string, Set<string>>();
      allPlayerMatchData.forEach(entry => {
        const steamId = safeSteamId(entry.steam_id);
        if (!playerFileIds.has(steamId)) {
          playerFileIds.set(steamId, new Set());
        }
        if (entry.file_id) {
          // Ensure file_id is string for consistent Set comparison (Supabase returns numbers)
          playerFileIds.get(steamId)!.add(String(entry.file_id));
        }
      });
      
      console.log(`✅ Loaded file_ids for ${playerFileIds.size} players (${allPlayerMatchData.length} player-match entries)`);
      
      return playerFileIds;
      
    } catch (error) {
      console.error('❌ Failed to load player file_ids:', error);
      return new Map();
    }
  }

  /**
   * Load exact total rounds per player from matches table
   * Uses player_match_summary.file_id to join directly to matches 
   * This ensures we only count rounds from matches the player actually participated in
   * 
   * @param eventFilter - Filter by specific event or 'All Events'
   * @returns Map of steamId → exact total rounds played
   */
  async loadPlayerTotalRounds(eventFilter?: string): Promise<Map<string, number>> {
    console.log(`🔄 Loading exact total rounds per player via file_id linking...`);
    
    try {
      // STEP 1: Get event IDs (same logic as loadPlayerStats)
      const eventFilterKey = eventFilter || 'All Events';
      
      let eventsQuery = supabase.from('events').select('event_id, event_name');
      if (eventFilterKey !== 'All Events') {
        eventsQuery = eventsQuery.eq('event_name', eventFilterKey);
      }
      
      const { data: events, error: eventsError } = await eventsQuery.order('event_id', { ascending: false });
      if (eventsError) throw eventsError;
      if (!events || events.length === 0) {
        console.log('⚠️ No events found for total rounds calculation');
        return new Map();
      }
      
      const eventIds = events.map(e => e.event_id);
      console.log(`📊 Loading rounds data from ${eventIds.length} events`);
      
      // STEP 2: Get player → file_ids from player_match_summary
      // Each row = one player's participation in one match (file_id)
      const { data: playerMatchData, error: playerMatchError } = await supabase
        .from('player_match_summary')
        .select('steam_id::text, file_id')
        .in('event_id', eventIds);
      
      if (playerMatchError) throw playerMatchError;
      
      if (!playerMatchData || playerMatchData.length === 0) {
        console.log('⚠️ No player match data found');
        return new Map();
      }
      
      console.log(`📊 Found ${playerMatchData.length} player-match entries`);
      
      // Build player → Set of file_ids (matches they actually played)
      const playerFileIds = new Map<string, Set<string>>();
      playerMatchData.forEach(entry => {
        const steamId = safeSteamId(entry.steam_id);
        if (!playerFileIds.has(steamId)) {
          playerFileIds.set(steamId, new Set());
        }
        if (entry.file_id) {
          // Ensure file_id is string for consistent Set comparison (Supabase returns numbers)
          playerFileIds.get(steamId)!.add(String(entry.file_id));
        }
      });
      
      console.log(`📊 Found ${playerFileIds.size} unique players with match participation`);
      
      // STEP 3: Get all matches for these events with scores
      const { data: matchesData, error: matchesError } = await supabase
        .from('matches')
        .select('file_id, winner_score, defeated_score')
        .in('event_id', eventIds);
      
      if (matchesError) throw matchesError;
      
      if (!matchesData || matchesData.length === 0) {
        console.log('⚠️ No matches found for total rounds calculation');
        return new Map();
      }
      
      console.log(`📊 Found ${matchesData.length} matches to analyze`);
      
      // STEP 4: Build file_id → totalRounds lookup
      const matchRounds = new Map<string, number>();
      matchesData.forEach(match => {
        const totalRounds = (match.winner_score || 0) + (match.defeated_score || 0);
        matchRounds.set(match.file_id, totalRounds);
      });
      
      // STEP 5: Calculate total rounds per player from their specific matches
      const playerTotalRounds = new Map<string, number>();
      
      playerFileIds.forEach((fileIds, steamId) => {
        let totalRounds = 0;
        
        // Sum rounds only from matches this player actually participated in
        fileIds.forEach(fileId => {
          const rounds = matchRounds.get(fileId) || 0;
          totalRounds += rounds;
        });
        
        playerTotalRounds.set(steamId, totalRounds);
      });
      
      console.log(`✅ Calculated exact total rounds for ${playerTotalRounds.size} players`);
      
      // Log sample for verification (show range of values)
      const sortedEntries = Array.from(playerTotalRounds.entries()).sort((a, b) => b[1] - a[1]);
      const topPlayers = sortedEntries.slice(0, 3);
      const bottomPlayers = sortedEntries.slice(-3);
      
      console.log(`   Top 3 by rounds:`);
      topPlayers.forEach(([steamId, rounds]) => {
        console.log(`      ${steamId.slice(-6)} = ${rounds} rounds`);
      });
      console.log(`   Bottom 3 by rounds:`);
      bottomPlayers.forEach(([steamId, rounds]) => {
        console.log(`      ${steamId.slice(-6)} = ${rounds} rounds`);
      });
      
      return playerTotalRounds;
      
    } catch (error) {
      console.error('❌ Failed to load player total rounds:', error);
      return new Map();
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