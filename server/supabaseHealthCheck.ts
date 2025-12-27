import { createClient } from '@supabase/supabase-js';

function getSupabaseClient() {
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const supabaseKey = process.env.SUPABASE_SERVICE_KEY || '';

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY environment variables');
  }

  return createClient(supabaseUrl, supabaseKey);
}

export interface HealthCheckResult {
  status: 'healthy' | 'degraded' | 'unhealthy';
  checks: {
    connection: boolean;
    tables: {
      events: boolean;
      players: boolean;
      player_stats: boolean;
      rounds: boolean;
    };
    data: {
      eventCount: number;
      playerCount: number;
      statsCount: number;
      roundCount: number;
    };
    dataFreshness?: {
      activePlayers: number;
      playersWithData: number;
      playersWithoutData: string[];
    };
  };
  errors: string[];
  warnings: string[];
  timestamp: string;
}

/**
 * Comprehensive Supabase health check
 * Validates connection, table existence, and data availability
 */
export async function performSupabaseHealthCheck(): Promise<HealthCheckResult> {
  const result: HealthCheckResult = {
    status: 'healthy',
    checks: {
      connection: false,
      tables: {
        events: false,
        players: false,
        player_stats: false,
        rounds: false,
      },
      data: {
        eventCount: 0,
        playerCount: 0,
        statsCount: 0,
        roundCount: 0,
      },
    },
    errors: [],
    warnings: [],
    timestamp: new Date().toISOString(),
  };

  console.log('\n🔍 ═══════════════════════════════════════════════════════');
  console.log('🔍 SUPABASE HEALTH CHECK - Starting validation...');
  console.log('🔍 ═══════════════════════════════════════════════════════');

  let supabase;
  try {
    supabase = getSupabaseClient();
  } catch (error: any) {
    result.errors.push(`Failed to initialize Supabase client: ${error.message}`);
    result.status = 'unhealthy';
    console.error('❌ Supabase client initialization: FAILED -', error.message);
    return result;
  }

  // 1. Check Supabase connection
  try {
    console.log('📡 Testing Supabase connection...');
    const { error: connectionError } = await supabase.from('events').select('count', { count: 'exact', head: true });
    
    if (connectionError) {
      throw new Error(`Connection test failed: ${connectionError.message}`);
    }
    
    result.checks.connection = true;
    console.log('✅ Supabase connection: SUCCESSFUL');
  } catch (error: any) {
    result.errors.push(`Connection failed: ${error.message}`);
    result.status = 'unhealthy';
    console.error('❌ Supabase connection: FAILED -', error.message);
    return result; // Early return if connection fails
  }

  // 2. Validate critical tables exist and have data
  const tables = ['events', 'players', 'player_stats', 'rounds'];
  
  for (const table of tables) {
    try {
      console.log(`📋 Checking table: ${table}...`);
      const { data, error, count } = await supabase
        .from(table)
        .select('*', { count: 'exact', head: true });

      if (error) {
        throw new Error(error.message);
      }

      result.checks.tables[table as keyof typeof result.checks.tables] = true;
      
      // Store data counts
      if (table === 'events') result.checks.data.eventCount = count || 0;
      if (table === 'players') result.checks.data.playerCount = count || 0;
      if (table === 'player_stats') result.checks.data.statsCount = count || 0;
      if (table === 'rounds') result.checks.data.roundCount = count || 0;

      console.log(`✅ Table '${table}': EXISTS (${count || 0} rows)`);
    } catch (error: any) {
      result.checks.tables[table as keyof typeof result.checks.tables] = false;
      result.errors.push(`Table '${table}' check failed: ${error.message}`);
      result.status = 'degraded';
      console.error(`❌ Table '${table}': FAILED -`, error.message);
    }
  }

  // 3. Validate data integrity
  try {
    console.log('🔍 Validating data integrity...');
    
    // Check that events table has data
    if (result.checks.data.eventCount === 0) {
      result.errors.push('No events found in database');
      result.status = 'degraded';
      console.warn('⚠️  No events found in database');
    } else {
      console.log(`✅ Found ${result.checks.data.eventCount} events in database`);
    }

    // Check that players table has data
    if (result.checks.data.playerCount === 0) {
      result.errors.push('No players found in database');
      result.status = 'degraded';
      console.warn('⚠️  No players found in database');
    } else {
      console.log(`✅ Found ${result.checks.data.playerCount} players in database`);
    }

    // Check that player_stats table has data
    if (result.checks.data.statsCount === 0) {
      result.errors.push('No player stats found in database');
      result.status = 'degraded';
      console.warn('⚠️  No player stats found in database');
    } else {
      console.log(`✅ Found ${result.checks.data.statsCount} player stat records in database`);
    }
  } catch (error: any) {
    result.errors.push(`Data integrity check failed: ${error.message}`);
    result.status = 'degraded';
    console.error('❌ Data integrity check failed:', error.message);
  }

  // 4. Validate data freshness - check if active players have Supabase data
  try {
    console.log('🔍 Validating data freshness for active players...');
    
    // CRITICAL: Use Supabase managed_players (authoritative source), NOT local PostgreSQL
    // Note: Supabase columns use snake_case (steam_id, is_active), cast steam_id to text for precision
    const { data: activePlayers, error: mpError } = await supabase
      .from('managed_players')
      .select('name, steam_id::text')
      .eq('is_active', true);
    
    if (mpError) {
      console.error('❌ Failed to load active players from Supabase managed_players:', mpError.message);
      result.warnings.push(`Failed to load active players: ${mpError.message}`);
      return result;
    }
    
    console.log(`📊 Found ${activePlayers?.length || 0} active players in Supabase managed_players`);
    
    if (!activePlayers || activePlayers.length === 0) {
      result.warnings.push('No active players found in managed_players');
      console.warn('⚠️  No active players found in managed_players');
    } else {
      // Check if these players have data in Supabase rounds table
      // CRITICAL: Ensure steamIds are explicitly strings to prevent JavaScript scientific notation
      const steamIds = activePlayers.map(p => String(p.steam_id)).filter(id => id && id.trim() && id !== 'undefined' && id !== 'null');
      
      if (steamIds.length > 0) {
        // Query general_stats table to see which players have performance data
        const { data: playersInStats, error: statsError } = await supabase
          .from('general_stats')
          .select('steam_id::text')
          .in('steam_id::text', steamIds);
        
        if (statsError) {
          console.warn(`⚠️  Error checking general_stats data: ${statsError.message}`);
          result.warnings.push(`Error checking general_stats data: ${statsError.message}`);
        } else {
          const uniqueSteamIdsWithData = new Set(playersInStats?.map(r => String(r.steam_id)) || []);
          const playersWithoutData = activePlayers.filter(p => !uniqueSteamIdsWithData.has(String(p.steam_id)));
          
          result.checks.dataFreshness = {
            activePlayers: activePlayers.length,
            playersWithData: uniqueSteamIdsWithData.size,
            playersWithoutData: playersWithoutData.map(p => p.name),
          };
          
          console.log(`✅ Data freshness: ${uniqueSteamIdsWithData.size}/${activePlayers.length} active players have Supabase data`);
          
          if (playersWithoutData.length > 0) {
            const missingNames = playersWithoutData.slice(0, 5).map(p => p.name).join(', ');
            const message = `${playersWithoutData.length} active players missing Supabase data: ${missingNames}${playersWithoutData.length > 5 ? '...' : ''}`;
            result.warnings.push(message);
            console.warn(`⚠️  ${message}`);
          }
        }
      }
    }
  } catch (error: any) {
    result.warnings.push(`Data freshness check failed: ${error.message}`);
    console.error('⚠️  Data freshness check failed:', error.message);
  }

  // Final status determination
  if (result.errors.length === 0) {
    result.status = 'healthy';
    console.log('\n✅ ═══════════════════════════════════════════════════════');
    console.log('✅ SUPABASE HEALTH CHECK: ALL SYSTEMS OPERATIONAL');
    console.log('✅ ═══════════════════════════════════════════════════════\n');
  } else if (result.checks.connection && Object.values(result.checks.tables).some(v => v)) {
    result.status = 'degraded';
    console.log('\n⚠️  ═══════════════════════════════════════════════════════');
    console.log('⚠️  SUPABASE HEALTH CHECK: DEGRADED - Some checks failed');
    console.log(`⚠️  Errors: ${result.errors.join(', ')}`);
    console.log('⚠️  ═══════════════════════════════════════════════════════\n');
  } else {
    result.status = 'unhealthy';
    console.log('\n❌ ═══════════════════════════════════════════════════════');
    console.log('❌ SUPABASE HEALTH CHECK: CRITICAL FAILURE');
    console.log(`❌ Errors: ${result.errors.join(', ')}`);
    console.log('❌ ═══════════════════════════════════════════════════════\n');
  }

  return result;
}

/**
 * Quick connection test for startup validation
 * Throws error if connection fails
 */
export async function validateSupabaseConnection(): Promise<void> {
  console.log('🔌 Validating Supabase connection...');
  
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('events').select('count', { count: 'exact', head: true });
  
  if (error) {
    throw new Error(`Supabase connection failed: ${error.message}`);
  }
  
  console.log('✅ Supabase connection validated successfully');
}
