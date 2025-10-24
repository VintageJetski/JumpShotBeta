import { createClient } from '@supabase/supabase-js';
import { PlayerRawStats } from '@shared/schema';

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
  winner: string;
  loser: string;
  score: string;
  event_id: number;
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
   * @param rosterSteamIds - Array of steamIds to constrain results to (roster filtering)
   */
  async loadPlayerStats(eventFilter?: string, rosterPlayers?: RosterPlayer[]): Promise<PlayerRawStats[]> {
    // Create roster lookup map for authoritative names and roles  
    const rosterMap = new Map<string, RosterPlayer>();
    const rosterSteamIds: string[] = [];
    
    if (rosterPlayers && rosterPlayers.length > 0) {
      rosterPlayers.forEach(player => {
        // CRITICAL: Convert steamId to string to prevent JavaScript BigInt scientific notation
        const steamIdString = String(player.steam_id);
        rosterMap.set(steamIdString, player);
        rosterSteamIds.push(steamIdString);
      });
    }
    
    console.log(`🔄 Loading player stats from Supabase... ${rosterPlayers ? `(constrained to ${rosterPlayers.length} roster players)` : '(no roster constraint)'}`);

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

      const eventIds = events.map(e => e.event_id);
      console.log(`🎯 Loading data from ALL events: ${events.map(e => e.event_name).join(', ')} (${events.length} events total)`);

      // STEP 1: Validate steamIds using players table as authoritative bridge
      console.log(`🔍 Validating ${rosterSteamIds.length} managed_players steamIds against Supabase players table...`);
      
      let validatedSteamIds: string[] = [];
      
      if (rosterSteamIds && rosterSteamIds.length > 0) {
        // Filter out empty/null steamIds before querying Supabase
        const validRosterSteamIds = rosterSteamIds.filter(id => id && id.trim() !== '' && id !== 'undefined' && id !== 'null');
        console.log(`🔍 Filtered steamIds: ${rosterSteamIds.length} → ${validRosterSteamIds.length} valid steamIds`);
        
        // SPECIFIC DEBUG: Check if FalleN's steamID is in the validRosterSteamIds array
        const fallenInValidRoster = validRosterSteamIds.includes('76561197960690195');
        console.log(`🔍 FALLEN VALIDATION DEBUG: Is FalleN's steamID in validRosterSteamIds array? ${fallenInValidRoster}`);
        console.log(`🔍 VALIDATION QUERY INPUT: First 5 steamIds = [${validRosterSteamIds.slice(0, 5).join(', ')}]`);
        
        if (validRosterSteamIds.length === 0) {
          console.log('❌ No valid steamIds found in managed_players');
          return [];
        }
        
        // SPECIFIC DEBUG: Data type analysis before query
        console.log(`🔍 FALLEN QUERY DEBUG: FalleN steamId type="${typeof validRosterSteamIds.find(id => id === '76561197960690195')}", value="${validRosterSteamIds.find(id => id === '76561197960690195')}"`);
        console.log(`🔍 QUERY INPUT SAMPLE: [${validRosterSteamIds.slice(0, 3).map(id => `"${id}" (${typeof id})`).join(', ')}]`);
        
        // Keep steamIds as strings to avoid BigInt conversion precision issues
        const steamIdsAsStrings = validRosterSteamIds; // No conversion needed
        console.log(`🔍 USING STRING STEAMIDS: [${steamIdsAsStrings.slice(0, 3).join(', ')}]`);
        console.log(`🔍 FALLEN STRING: ${steamIdsAsStrings.find(id => id === '76561197960690195')}`);
        
        // BATCH PROCESSING FIX: Split large OR queries into smaller batches
        console.log(`🔧 BATCH PROCESSING: Splitting ${steamIdsAsStrings.length} steamIds into smaller batches to avoid Supabase OR query limits`);
        
        const BATCH_SIZE = 25; // Safe batch size for OR queries
        const batches = [];
        for (let i = 0; i < steamIdsAsStrings.length; i += BATCH_SIZE) {
          batches.push(steamIdsAsStrings.slice(i, i + BATCH_SIZE));
        }
        
        console.log(`🔧 CREATED ${batches.length} BATCHES: Sizes = [${batches.map(batch => batch.length).join(', ')}]`);
        
        // Check which batch contains FalleN
        const fallenBatch = batches.findIndex(batch => 
          batch.includes('76561197960690195')
        );
        console.log(`🔧 FALLEN IN BATCH #${fallenBatch + 1}: ${fallenBatch >= 0 ? 'YES' : 'NO'}`);
        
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
            
            // Special logging for FalleN's batch
            if (i === fallenBatch) {
              const fallenInBatch = batchData.find(p => String(p.steam_id) === '76561197960690195');
              console.log(`🔍 FALLEN IN BATCH ${i + 1} RESULTS? ${!!fallenInBatch}`);
              if (fallenInBatch) {
                console.log(`🎯 FALLEN FOUND: steamId=${fallenInBatch.steam_id}, name="${fallenInBatch.user_name}"`);
              }
            }
          } catch (error) {
            console.log(`❌ BATCH ${i + 1} EXCEPTION: ${error}`);
            processingErrors.push({ batch: i + 1, error });
          }
        }
        
        // Use combined results
        const playersData = allPlayersData;
        const playersError = processingErrors.length > 0 ? processingErrors[0].error : null;
          
        if (playersError) throw playersError;
        
        // CRITICAL DEBUG: Show exactly what steamIds Supabase returned
        console.log(`🔍 SUPABASE RETURNED: ${playersData.length} total players`);
        console.log(`🔍 FIRST 5 RETURNED STEAMIDS: [${playersData.slice(0, 5).map(p => String(p.steam_id)).join(', ')}]`);
        
        // Check if FalleN is in the returned data by steamId
        const fallenInSupabasePlayers = playersData.find(p => String(p.steam_id) === '76561197960690195');
        console.log(`🔍 FALLEN SUPABASE DEBUG: Found in players table? ${!!fallenInSupabasePlayers}`);
        if (fallenInSupabasePlayers) {
          console.log(`🔍 FALLEN SUPABASE DETAILS: Supabase steamId="${fallenInSupabasePlayers.steam_id}", name="${fallenInSupabasePlayers.user_name}"`);
        } else {
          // Show if FalleN's steamId appears anywhere in the results (data type comparison)
          const allReturnedSteamIds = playersData.map(p => String(p.steam_id));
          const steamIdMatch = allReturnedSteamIds.includes('76561197960690195');
          console.log(`🔍 FALLEN STEAMID IN RETURNED DATA? ${steamIdMatch}`);
          console.log(`🔍 INPUT STRING LIST INCLUDED FALLEN? ${steamIdsAsStrings.includes('76561197960690195')}`);
        }
        
        validatedSteamIds = playersData.map(p => String(p.steam_id));
        
        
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
        validatedSteamIds = allPlayersData.map(p => String(p.steam_id));
        console.log(`🎯 No roster constraint - loaded ${validatedSteamIds.length} players from Supabase`);
      }
      
      const steamIds = validatedSteamIds;
      
      // STEP 2: Get team information from player_match_summary (for team names only)
      const { data: playerMatchData, error: playerMatchError } = await supabase
        .from('player_match_summary')
        .select('steam_id::text, team_id')
        .in('event_id', eventIds)
        .in('steam_id::text', steamIds); // String casting to prevent precision loss

      if (playerMatchError) throw playerMatchError;

      // Fetch teams table for team names
      const teamIds = Array.from(new Set(playerMatchData.map(p => p.team_id).filter(Boolean)));
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('id, team_clan_name')
        .in('id', teamIds);

      if (teamsError) throw teamsError;

      // STEP 3: Fetch performance stats for validated steamIds only
      console.log(`🔄 Loading performance data for ${steamIds.length} validated players...`);
      // DEBUG: Check what events and steamIds actually exist in the database
      const { data: allEvents, error: allEventsError } = await supabase
        .from('events')
        .select('event_id, event_name');
      
      if (!allEventsError && allEvents) {
        console.log(`🔍 ALL EVENTS IN DATABASE: ${allEvents.map(e => `${e.event_name}(${e.event_id})`).join(', ')}`);
      }

      const { data: sampleGeneralStats, error: sampleError } = await supabase
        .from('general_stats')
        .select('event_id, steam_id::text')
        .limit(10);
      
      if (!sampleError && sampleGeneralStats) {
        console.log(`🔍 SAMPLE general_stats: eventIds [${sampleGeneralStats.map(s => s.event_id).join(', ')}], steamIds [${sampleGeneralStats.map(s => s.steam_id).slice(0, 5).join(', ')}]`);
      }

      // ANALYSIS MODE: Investigate exact query being sent
      console.log(`🔍 ANALYSIS: Using general_stats as primary filter - investigating coverage gaps`);
      console.log(`🔍 QUERY DETAILS:`);
      console.log(`   📅 Events: [${eventIds.join(', ')}] (${eventIds.length} events)`);
      console.log(`   👥 SteamIds: [${steamIds.slice(0, 5).join(', ')}...] (${steamIds.length} total)`);
      console.log(`   🔢 SteamId types: [${steamIds.slice(0, 3).map(id => typeof id).join(', ')}]`);
      
      // Test a simple count query first - WITH ERROR HANDLING
      try {
        const { count: totalCount, error: countError } = await supabase
          .from('general_stats')
          .select('*', { count: 'exact', head: true });
        
        if (countError) {
          console.log(`❌ Count query error: ${countError.message}`);
        } else {
          console.log(`📊 TOTAL general_stats records in database: ${totalCount}`);
        }
        
        // Test with just event filter
        const { count: eventCount, error: eventCountError } = await supabase
          .from('general_stats')
          .select('*', { count: 'exact', head: true })
          .in('event_id', eventIds);
          
        if (eventCountError) {
          console.log(`❌ Event count query error: ${eventCountError.message}`);
        } else {
          console.log(`📊 general_stats records for events [${eventIds.join(', ')}]: ${eventCount}`);
        }
      } catch (err) {
        console.log(`❌ Debug query exception: ${(err as Error).message}`);
      }
      
      // CRITICAL FIX: Keep steamIds as strings to avoid precision loss
      // JavaScript Number cannot accurately represent 64-bit integers
      // Use string literals in Supabase queries instead of converting to BigInt/Number
      const steamIdsAsStrings = steamIds; // Keep as strings - no conversion
      
      console.log(`🔧 FIXED: Using ${steamIds.length} string steamIds without conversion`);
      console.log(`🔧 Sample steamId: "${steamIds[0]}" (type: ${typeof steamIds[0]})`);
      
      // SPECIFIC DEBUG: Check if FalleN's steamID is in our list
      const fallenSteamId = '76561197960690195';
      const fallenIncluded = steamIds.includes(fallenSteamId);
      const fallenInStringList = steamIdsAsStrings.includes(fallenSteamId);
      
      console.log(`🔍 FALLEN DEBUG: Original="${fallenSteamId}" (no conversion needed)`);
      console.log(`🔍 FALLEN DEBUG: In steamIds list? ${fallenIncluded}`);
      console.log(`🔍 FALLEN DEBUG: In steamIdsAsStrings list? ${fallenInStringList}`);

      // DIRECT TEST: Get first 20 rows from general_stats without any filters
      console.log(`🔧 DIRECT TEST: Fetching first 20 rows from general_stats table without filters...`);
      const { data: directTestData, error: directTestError } = await supabase
        .from('general_stats')
        .select('steam_id::text, event_id')
        .limit(20);
        
      if (directTestError) {
        console.log(`❌ Direct test error: ${directTestError.message}`);
      } else {
        console.log(`🔍 FIRST 20 ROWS IN general_stats: [${directTestData.map(row => `${row.steam_id}(e${row.event_id})`).join(', ')}]`);
        const fallenInDirect = directTestData.find(row => String(row.steam_id) === '76561197960690195');
        console.log(`🔍 FALLEN IN DIRECT QUERY? ${!!fallenInDirect} ${fallenInDirect ? `(event ${fallenInDirect.event_id})` : ''}`);
      }
      
      // Now run the filtered query  
      const { data: generalStats, error: generalError } = await supabase
        .from('general_stats')
        .select('event_id, adr_t_side, adr_ct_side, kast_t_side, kast_ct_side, assists, deaths, trade_kills, trade_deaths, total_rounds_won, t_rounds_won, ct_rounds_won, steam_id::text') // Cast steam_id to text in SELECT to prevent precision loss
        .in('event_id', eventIds)
        .in('steam_id::text', steamIdsAsStrings); // String casting to prevent precision loss

      if (generalError) throw generalError;
      
      // DEBUG: Check if rounds data exists in raw query results
      const sampleWithRounds = generalStats.find(s => s.total_rounds_won || s.t_rounds_won || s.ct_rounds_won);
      console.log(`🔍 ROUNDS DATA CHECK: Total records=${generalStats.length}, Records with rounds data=${generalStats.filter(s => s.total_rounds_won).length}`);
      if (sampleWithRounds) {
        console.log(`📊 SAMPLE WITH ROUNDS: total=${sampleWithRounds.total_rounds_won}, t=${sampleWithRounds.t_rounds_won}, ct=${sampleWithRounds.ct_rounds_won}`);
      } else {
        console.log(`⚠️ NO ROUNDS DATA found in any Supabase general_stats records!`);
      }
      
      // SPECIFIC DEBUG: Check if FalleN appears in query results  
      const fallenInResults = generalStats.find(stat => stat.steam_id.toString() === fallenSteamId);
      console.log(`🔍 FALLEN QUERY RESULT: Found in generalStats? ${!!fallenInResults}`);
      if (fallenInResults) {
        console.log(`🔍 FALLEN DETAILS: Event=${fallenInResults.event_id}, steamId=${fallenInResults.steam_id}`);
      }
      
      console.log(`📊 QUERY RESULTS: ${generalStats.length} total records returned`);
      
      // DEBUG: Check if xelex is in query results
      const xelexInGeneral = generalStats.find(stat => String(stat.steam_id) === '76561198998266210');
      console.log(`🔍 XELEX IN GENERAL_STATS? ${!!xelexInGeneral}`);
      if (xelexInGeneral) {
        console.log(`🔍 XELEX GENERAL DATA:`, xelexInGeneral);
      }

      const { data: killStats, error: killError} = await supabase
        .from('kill_stats')
        .select('event_id, kills, headshots, wallbang_kills, no_scope, through_smoke, blind_kills, victim_blind_kills, awp_kills, pistol_kills, first_kills, ct_first_kills, t_first_kills, first_deaths, ct_first_deaths, t_first_deaths, "2k", "3k", "4k", "5k", steam_id::text') // Cast steam_id to text in SELECT to prevent precision loss
        .in('event_id', eventIds)
        .in('steam_id::text', steamIdsAsStrings); // String casting to prevent precision loss

      if (killError) throw killError;

      const { data: utilityStats, error: utilityError } = await supabase
        .from('utility_stats')
        .select('event_id, assisted_flashes, flashes_thrown, t_flashes_thrown, ct_flashes_thrown, t_total_util_dmg, ct_total_util_dmg, he_thrown, infernos_thrown, smokes_thrown, total_util_thrown, steam_id::text') // Cast steam_id to text in SELECT to prevent precision loss
        .in('event_id', eventIds)
        .in('steam_id::text', steamIdsAsStrings); // String casting to prevent precision loss

      if (utilityError) throw utilityError;

      // Aggregate stats across events for players who appear in multiple tournaments
      const aggregatedGeneralStats = new Map<string, any>();
      const aggregatedKillStats = new Map<string, any>();  
      const aggregatedUtilityStats = new Map<string, any>();

      // Aggregate general stats by steam_id across all events  
      generalStats.forEach(stat => {
        const steamId = String(stat.steam_id); // Ensure string without numeric conversion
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
        const steamId = String(stat.steam_id); // Ensure string without numeric conversion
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
            "5k": (existing["5k"] || 0) + (stat["5k"] || 0)
          });
        } else {
          aggregatedKillStats.set(steamId, { ...stat });
        }
      });

      // Aggregate utility stats by steam_id across all events
      utilityStats.forEach(stat => {
        const steamId = String(stat.steam_id); // Ensure string without numeric conversion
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
        const steamIdStr = String(playerMatch.steam_id); // Ensure string without numeric conversion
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
        
        // DEBUG: Check FalleN's roster lookup
        if (steamId === '76561197960690195') {
          console.log('🔍 FALLEN ROSTER LOOKUP DEBUG:');
          console.log(`   steamId from Supabase: "${steamId}" (type: ${typeof steamId})`);
          console.log(`   rosterPlayer found: ${!!rosterPlayer}`);
          if (rosterPlayer) {
            console.log(`   rosterPlayer.team: "${rosterPlayer.team}"`);
          } else {
            console.log(`   🔍 Roster keys sample:`, Array.from(rosterMap.keys()).slice(0, 3));
          }
        }

        // Map normalized data back to flat PlayerRawStats structure (camelCase)
        // Adapter layer will convert camelCase → snake_case for PIV calculator
        return {
          steamId,
          userName: rosterPlayer?.name || 'Unknown Player', // ✅ Use authoritative name from managed_players
          teamName: rosterPlayer?.team || teamInfo?.team_clan_name || 'Unknown Team', // ✅ Use team from managed_players
          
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
      return players;

    } catch (error) {
      console.error("❌ Failed to load player stats from Supabase:", error);
      throw error;
    }
  }

  /**
   * Load round data from Supabase with event filtering
   */
  async loadRoundData(eventFilter?: string): Promise<any[]> {
    console.log("🔄 Loading round data from Supabase...");

    try {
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

      const eventIds = events.map(e => e.event_id);
      console.log(`🎯 Loading rounds from events: ${events.map(e => e.event_name).join(', ')} (${events.length} events total)`);

      // Fetch round data for all selected events 
      const { data: roundsData, error: roundsError } = await supabase
        .from('rounds')
        .select('*')
        .in('event_id', eventIds)
        .order('round_num');

      if (roundsError) throw roundsError;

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
        map: '',  // Extract from demo filename if needed
        winner: round.winner,
        reason: 'ct_killed',  // Default values for required fields
        bombPlant: false,
        bombSite: 'not_planted' as const,
        ctLosingStreak: 0,
        tLosingStreak: 0,
        firstAdvantage: 'ct' as const,
        start: '',
        freeze_end: '',
        end: ''
      }));

      console.log(`✅ Loaded ${mappedRounds.length} rounds from Supabase with proper mapping`);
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
  async loadClutchData(eventFilter?: string, rosterSteamIds?: string[]): Promise<any[]> {
    console.log(`🔄 Loading clutch data from Supabase... ${rosterSteamIds ? `(constrained to ${rosterSteamIds.length} roster steamIds)` : '(no roster constraint)'}`);
    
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

      const eventIds = events.map(e => e.event_id);
      console.log(`🎯 Loading clutches from events: ${events.map(e => e.event_name).join(', ')} (${events.length} events total)`);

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
        let batchQuery = supabase
          .from('clutches_data')
          .select('*, clutcher_steamid::text')
          .in('event_id', eventIds)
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

      // DEBUG: Check what's in the raw Supabase data
      if (allClutchData.length > 0) {
        const firstClutch = allClutchData[0];
        console.log(`🔍 DEBUG: First clutch raw data keys:`, Object.keys(firstClutch));
        console.log(`🔍 DEBUG: First clutch sample:`, {
          clutcher_steamid: firstClutch.clutcher_steamid,
          opponents_at_start: firstClutch.opponents_at_start,
          one_v_one_situation: firstClutch.one_v_one_situation,
          '1v1_situation': firstClutch['1v1_situation'],
          all_keys: Object.keys(firstClutch)
        });
        
        // Count how many have one_v_one_situation = true
        const oneVOneSituations = allClutchData.filter(c => c.one_v_one_situation === true).length;
        const oneVOneSituationsAlt = allClutchData.filter(c => c['1v1_situation'] === true).length;
        console.log(`🔍 DEBUG: Clutches with one_v_one_situation=true: ${oneVOneSituations}`);
        console.log(`🔍 DEBUG: Clutches with 1v1_situation=true: ${oneVOneSituationsAlt}`);
      }

      const clutchData = allClutchData;

      // Transform clutch data to format expected by PIV calculator
      const mappedClutchData = clutchData.map(clutch => ({
        clutcher_steamid: clutch.clutcher_steamid, // Already string from ::text casting in SELECT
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
        one_v_one_situation: clutch.one_v_one_situation || false, // NEW: 1v1 clutch indicator
        opponent_steamid: clutch.opponent_steamid || null, // NEW: Opponent in 1v1 clutch
        clutcher_team_side: clutch.clutcher_team_side || 'ct' // Ensure side is always present
      }));

      console.log(`✅ Loaded ${mappedClutchData.length} clutch situations from Supabase`);
      console.log(`🔍 Clutch data sample: ${mappedClutchData.slice(0, 2).map(c => `steamId=${c.clutcher_steamid} opponents=${c.opponents_at_start} outcome=${c.clutch_outcome}`).join(', ')}`);
      
      // DEBUG: Check for 1v1 situations
      const oneVOneRecords = mappedClutchData.filter(c => c.one_v_one_situation === true);
      console.log(`🔍 1v1 SITUATION CHECK: Found ${oneVOneRecords.length} records with 1v1_situation=TRUE out of ${mappedClutchData.length} total clutches`);
      if (oneVOneRecords.length > 0) {
        console.log(`🔍 Sample 1v1 record:`, oneVOneRecords[0]);
      }
      
      return mappedClutchData;
      
    } catch (error) {
      console.error("❌ Failed to load clutch data from Supabase:", error);
      throw error;
    }
  }

  /**
   * Load match history for a team from matches table
   * @param teamName - Team name to search for
   * @param limit - Maximum number of matches to return (default: 50)
   */
  async loadMatchHistory(teamName: string, limit: number = 50): Promise<MatchHistory[]> {
    try {
      console.log(`🔄 Loading match history for ${teamName} (limit: ${limit})...`);
      
      const { data: matches, error } = await supabase
        .from('matches')
        .select('file_id, match_name, map_name, match_date, winner, loser, score, event_id')
        .or(`winner.ilike.%${teamName}%,loser.ilike.%${teamName}%`)
        .order('match_date', { ascending: false })
        .limit(limit);
      
      if (error) {
        console.error('❌ Error loading match history:', error);
        throw error;
      }
      
      if (!matches || matches.length === 0) {
        console.log(`⚠️ No match history found for ${teamName}`);
        return [];
      }
      
      console.log(`✅ Loaded ${matches.length} matches for ${teamName}`);
      
      return matches.map(match => ({
        file_id: match.file_id,
        match_name: match.match_name,
        map_name: match.map_name,
        match_date: match.match_date || '',
        winner: match.winner || '',
        loser: match.loser || '',
        score: match.score || '',
        event_id: match.event_id
      }));
      
    } catch (error) {
      console.error("❌ Failed to load match history from Supabase:", error);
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