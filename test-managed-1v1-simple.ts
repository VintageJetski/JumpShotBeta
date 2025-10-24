import { createClient } from '@supabase/supabase-js';
import { db } from './server/db';
import { managedPlayers } from './shared/schema';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Missing required environment variables');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function testManaged1v1Clutches() {
  console.log('\n🔍 Checking 1v1 clutches for managed players...\n');
  
  // Get all managed player steamIDs using Drizzle
  const managedPlayersList = await db.select({
    steamId: managedPlayers.steamId,
    name: managedPlayers.name
  }).from(managedPlayers).where(managedPlayers.isActive);
  
  const managedSteamIds = managedPlayersList
    .map(p => p.steamId)
    .filter(id => id && id.trim() !== '');
  
  console.log(`✅ Found ${managedPlayersList.length} active managed players (${managedSteamIds.length} with valid steamIDs)\n`);
  
  // Query Supabase for 1v1 clutches belonging to managed players
  const { data: managed1v1Clutches, error, count } = await supabase
    .from('clutches_data')
    .select('clutcher_steamid::text', { count: 'exact' })
    .eq('1v1_situation', true)
    .in('clutcher_steamid::text', managedSteamIds);
    
  if (error) {
    console.error('❌ Error:', error);
    return;
  }
  
  console.log(`🎯 1v1 clutches belonging to managed players: ${count}\n`);
  
  // Get unique managed players with 1v1 clutches
  const uniqueManagedWith1v1 = new Set(managed1v1Clutches?.map(c => c.clutcher_steamid));
  
  console.log(`👥 Number of managed players with 1v1 clutches: ${uniqueManagedWith1v1.size}\n`);
  
  // Show some examples
  if (uniqueManagedWith1v1.size > 0) {
    console.log('📋 Sample managed players with 1v1 clutches:');
    const sampleIds = Array.from(uniqueManagedWith1v1).slice(0, 10);
    for (const steamId of sampleIds) {
      const player = managedPlayersList.find(p => p.steamId === steamId);
      const clutchCount = managed1v1Clutches?.filter(c => c.clutcher_steamid === steamId).length || 0;
      console.log(`  ${player?.name || 'Unknown'} (${steamId}): ${clutchCount} 1v1 clutches`);
    }
  }
  
  process.exit(0);
}

testManaged1v1Clutches().catch(err => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});
