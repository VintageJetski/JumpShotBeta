import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function testAll1v1Clutches() {
  console.log('\n🔍 Testing ALL 1v1 clutch data in Supabase...\n');
  
  // Query for all 1v1_situation = true
  const { data: oneVOneClutches, error: oneVOneError, count } = await supabase
    .from('clutches_data')
    .select('*', { count: 'exact' })
    .eq('1v1_situation', true)
    .limit(10);
    
  if (oneVOneError) {
    console.error('❌ Error querying 1v1 clutches:', oneVOneError);
    return;
  }
  
  console.log(`✅ Total 1v1 clutches in database: ${count}`);
  
  if (oneVOneClutches && oneVOneClutches.length > 0) {
    console.log('\n📋 First 1v1 clutch sample:');
    console.log(JSON.stringify(oneVOneClutches[0], null, 2));
    
    // Show all steamIDs with 1v1 clutches
    const uniqueSteamIds = [...new Set(oneVOneClutches.map(c => String(c.clutcher_steamid)))];
    console.log(`\n🎯 Unique steamIDs with 1v1 clutches (first 10): ${uniqueSteamIds.join(', ')}`);
  } else {
    console.log('\n⚠️ NO 1v1 clutches found in database!');
  }
  
  // Also check column type
  const { data: tableInfo, error: tableError } = await supabase
    .from('clutches_data')
    .select('clutcher_steamid, 1v1_situation')
    .limit(1);
    
  if (!tableError && tableInfo && tableInfo.length > 0) {
    console.log('\n📊 Sample data types:');
    console.log(`clutcher_steamid type: ${typeof tableInfo[0].clutcher_steamid}`);
    console.log(`1v1_situation type: ${typeof tableInfo[0]['1v1_situation']}`);
    console.log(`clutcher_steamid value: ${tableInfo[0].clutcher_steamid}`);
    console.log(`1v1_situation value: ${tableInfo[0]['1v1_situation']}`);
  }
}

testAll1v1Clutches().then(() => {
  console.log('\n✅ Test complete\n');
  process.exit(0);
}).catch(err => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});
