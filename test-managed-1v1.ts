import { createClient } from '@supabase/supabase-js';
import { Pool } from '@neondatabase/serverless';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;
const DATABASE_URL = process.env.DATABASE_URL;

if (!SUPABASE_URL || !SUPABASE_KEY || !DATABASE_URL) {
  console.error('❌ Missing required environment variables');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const pool = new Pool({ connectionString: DATABASE_URL });

async function testManaged1v1Clutches() {
  console.log('\n🔍 Checking 1v1 clutches for managed players...\n');
  
  // Get all managed player steamIDs
  const managedQuery = 'SELECT steam_id FROM managed_players WHERE is_active = true';
  const managedResult = await pool.query(managedQuery);
  const managedSteamIds = managedResult.rows.map(r => r.steam_id);
  
  console.log(`✅ Found ${managedSteamIds.length} active managed players\n`);
  
  // Query Supabase for 1v1 clutches
  const { data: all1v1Clutches, error, count } = await supabase
    .from('clutches_data')
    .select('clutcher_steamid::text', { count: 'exact' })
    .eq('1v1_situation', true);
    
  if (error) {
    console.error('❌ Error:', error);
    return;
  }
  
  console.log(`✅ Total 1v1 clutches in Supabase: ${count}\n`);
  
  // Count how many belong to managed players
  const managed1v1Count = all1v1Clutches?.filter(c => 
    managedSteamIds.includes(c.clutcher_steamid)
  ).length || 0;
  
  console.log(`🎯 1v1 clutches belonging to managed players: ${managed1v1Count}\n`);
  
  // Get unique managed players with 1v1 clutches
  const uniqueManagedWith1v1 = new Set(
    all1v1Clutches
      ?.filter(c => managedSteamIds.includes(c.clutcher_steamid))
      .map(c => c.clutcher_steamid)
  );
  
  console.log(`👥 Number of managed players with 1v1 clutches: ${uniqueManagedWith1v1.size}\n`);
  
  // Show some examples
  if (uniqueManagedWith1v1.size > 0) {
    console.log('📋 Sample managed players with 1v1 clutches:');
    const sampleIds = Array.from(uniqueManagedWith1v1).slice(0, 5);
    for (const steamId of sampleIds) {
      const playerQuery = 'SELECT name FROM managed_players WHERE steam_id = $1';
      const playerResult = await pool.query(playerQuery, [steamId]);
      const playerName = playerResult.rows[0]?.name || 'Unknown';
      const clutchCount = all1v1Clutches?.filter(c => c.clutcher_steamid === steamId).length || 0;
      console.log(`  ${playerName} (${steamId}): ${clutchCount} 1v1 clutches`);
    }
  }
  
  await pool.end();
}

testManaged1v1Clutches().then(() => {
  console.log('\n✅ Test complete\n');
  process.exit(0);
}).catch(err => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});
