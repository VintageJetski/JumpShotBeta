import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';
import { PlayerRawStats, PlayerRole } from '@shared/schema';

/**
 * Parse the new CS2 match data CSV file format
 */
export async function parsePlayerStatsCSV(filePath: string): Promise<PlayerRawStats[]> {
  try {
    const fileContent = await fs.promises.readFile(filePath, { encoding: 'utf-8' });
    const records = parse(fileContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    const players: PlayerRawStats[] = records.map((record: any) => {
      // Convert string values to appropriate types
      const kills = parseInt(record.kills, 10);
      const deaths = parseInt(record.deaths, 10);
      
      return {
        steamId: record.steam_id,
        userName: record.user_name,
        teamName: record.team_clan_name,
        kills: kills,
        headshots: parseInt(record.headshots, 10),
        wallbangKills: parseInt(record.wallbang_kills, 10),
        assistedFlashes: parseInt(record.assisted_flashes, 10),
        noScope: parseInt(record.no_scope, 10),
        throughSmoke: parseInt(record.through_smoke, 10),
        blindKills: parseInt(record.blind_kills, 10),
        victimBlindKills: parseInt(record.victim_blind_kills, 10),
        assists: parseInt(record.assists, 10),
        deaths: deaths,
        kd: deaths > 0 ? kills / deaths : kills,
        
        // CRITICAL: Add all side-specific fields for PIV calculation
        adr_t_side: parseFloat(record.adr_t_side) || 0,
        adr_ct_side: parseFloat(record.adr_ct_side) || 0,
        kast_t_side: parseFloat(record.kast_t_side) || 0,
        kast_ct_side: parseFloat(record.kast_ct_side) || 0,
        trade_kills: parseInt(record.trade_kills, 10) || 0,
        trade_deaths: parseInt(record.trade_deaths, 10) || 0,
        pistol_kills: parseInt(record.pistol_kills, 10) || 0,
        awp_kills: parseInt(record.awp_kills, 10) || 0,
        
        // Multi-kill metrics for clutch performance  
        "2k": parseInt(record["2k"] || '0', 10),
        "3k": parseInt(record["3k"] || '0', 10),
        "4k": parseInt(record["4k"] || '0', 10),
        "5k": parseInt(record["5k"] || '0', 10),
        
        totalRoundsWon: parseInt(record.total_rounds_won, 10),
        tRoundsWon: parseInt(record.t_rounds_won, 10),
        ctRoundsWon: parseInt(record.ct_rounds_won, 10),
        firstKills: parseInt(record.first_kills, 10),
        ctFirstKills: parseInt(record.ct_first_kills, 10),
        tFirstKills: parseInt(record.t_first_kills, 10),
        firstDeaths: parseInt(record.first_deaths, 10),
        ctFirstDeaths: parseInt(record.ct_first_deaths, 10),
        tFirstDeaths: parseInt(record.t_first_deaths, 10),
        
        // Utility metrics
        flashesThrown: parseInt(record.flahes_thrown || '0', 10),
        ctFlashesThrown: parseInt(record.ct_flahes_thrown || '0', 10),
        tFlashesThrown: parseInt(record.t_flahes_thrown || '0', 10),
        flashesThrownInPistolRound: parseInt(record.flahes_thrown_in_pistol_round || '0', 10),
        heThrown: parseInt(record.he_thrown || '0', 10),
        ctHeThrown: parseInt(record.ct_he_thrown || '0', 10),
        tHeThrown: parseInt(record.t_he_thrown || '0', 10),
        heThrownInPistolRound: parseInt(record.he_thrown_in_pistol_round || '0', 10),
        infernosThrown: parseInt(record.infernos_thrown || '0', 10),
        ctInfernosThrown: parseInt(record.ct_infernos_thrown || '0', 10),
        tInfernosThrown: parseInt(record.t_infernos_thrown || '0', 10),
        infernosThrownInPistolRound: parseInt(record.infernos_thrown_in_pistol_round || '0', 10),
        smokesThrown: parseInt(record.smokes_thrown || '0', 10),
        ctSmokesThrown: parseInt(record.ct_smokes_thrown || '0', 10),
        tSmokesThrown: parseInt(record.t_smokes_thrown || '0', 10),
        smokesThrownInPistolRound: parseInt(record.smokes_thrown_in_pistol_round || '0', 10),
        
        // Calculated utility damage from CSV
        total_util_dmg: parseInt(record.total_util_dmg || '0', 10),
        ct_total_util_dmg: parseInt(record.ct_total_util_dmg || '0', 10),
        t_total_util_dmg: parseInt(record.t_total_util_dmg || '0', 10),
        
        totalUtilityThrown: parseInt(record.flahes_thrown || '0', 10) + parseInt(record.he_thrown || '0', 10) + 
                           parseInt(record.infernos_thrown || '0', 10) + parseInt(record.smokes_thrown || '0', 10)
      };
    });

    return players;
  } catch (error) {
    console.error(`Error parsing CSV file ${filePath}:`, error);
    throw error;
  }
}

/**
 * Load player stats from the new IEM Katowice 2025 dataset
 */
export async function loadNewPlayerStats(eventFilter?: string): Promise<PlayerRawStats[]> {
  console.log('🔄 loadNewPlayerStats called - trying Supabase first...');
  
  try {
    // Try Supabase first, fall back to CSV if connection fails
    const { supabaseDataLoader } = await import('./supabaseDataLoader');
    console.log('🔄 Attempting Supabase connection...');
    await supabaseDataLoader.initialize();
    console.log(`✅ Loading new player stats from Supabase database...`);
    const result = await supabaseDataLoader.loadPlayerStats(eventFilter);
    console.log(`✅ Successfully loaded ${result.length} players from Supabase`);
    return result;
  } catch (error) {
    console.error('❌ Error loading player stats from Supabase:', error?.message || error);
    console.error('🔧 Full error stack:', error?.stack);
    
    try {
      // Fallback to CSV loading with multiple path attempts
      const possiblePaths = [
        path.join(process.cwd(), 'attached_assets', 'CS Data Points (IEM_Katowice_2025) - player_stats (IEM_Katowice_2025).csv'),
        path.join(process.cwd(), 'server', 'attached_assets', 'CS Data Points (IEM_Katowice_2025) - player_stats (IEM_Katowice_2025).csv'),
        path.join(__dirname, '..', 'attached_assets', 'CS Data Points (IEM_Katowice_2025) - player_stats (IEM_Katowice_2025).csv')
      ];
      
      for (const filePath of possiblePaths) {
        try {
          console.log(`🔄 Trying CSV fallback at: ${filePath}`);
          const csvResult = await parsePlayerStatsCSV(filePath);
          console.log(`✅ Successfully loaded ${csvResult.length} players from CSV fallback`);
          return csvResult;
        } catch (csvError) {
          console.log(`❌ CSV path failed: ${filePath} - ${csvError?.message}`);
        }
      }
      
      // If all CSV paths fail, throw a comprehensive error
      throw new Error(`Failed to load player data from both Supabase and CSV fallback. Supabase error: ${error?.message}. CSV paths tried: ${possiblePaths.join(', ')}`);
      
    } catch (fallbackError) {
      console.error('❌ All fallback attempts failed:', fallbackError?.message);
      throw fallbackError;
    }
  }
}

/**
 * Optional: Parse round data if needed for future metrics
 * Not currently used in PIV calculations
 */
export async function parseRoundsCSV(filePath: string): Promise<any[]> {
  try {
    // Try Supabase first, fall back to CSV if connection fails
    const { supabaseDataLoader } = await import('./supabaseDataLoader');
    await supabaseDataLoader.initialize();
    console.log(`Loading round data from Supabase database...`);
    return await supabaseDataLoader.loadRoundData(); // Note: eventFilter not available in this context
  } catch (error) {
    console.error('Error loading rounds from Supabase, falling back to CSV:', error);
    
    // Fallback to CSV loading
    const fileContent = await fs.promises.readFile(filePath, { encoding: 'utf-8' });
    const records = parse(fileContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
    
    console.log(`🔄 Fallback: Loaded ${records.length} rounds from CSV`);
    return records;
  }
}