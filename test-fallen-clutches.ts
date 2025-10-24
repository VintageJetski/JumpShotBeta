import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function testFallenClutches() {
  const FALLEN_STEAMID = '76561197960690195';
  
  console.log('\n🔍 Testing FalleN clutch data...');
  console.log(`SteamID: ${FALLEN_STEAMID}\n`);
  
  // Query all clutches for FalleN
  const { data: allClutches, error: allError } = await supabase
    .from('clutches_data')
    .select('*')
    .eq('clutcher_steamid', FALLEN_STEAMID);
    
  if (allError) {
    console.error('❌ Error querying all clutches:', allError);
    return;
  }
  
  console.log(`✅ Total clutches for FalleN: ${allClutches?.length || 0}`);
  
  if (allClutches && allClutches.length > 0) {
    console.log('\n📋 First clutch keys:', Object.keys(allClutches[0]));
    console.log('\n📊 First clutch sample:',{
      clutcher_steamid: allClutches[0].clutcher_steamid,
      opponents_at_start: allClutches[0].opponents_at_start,
      '1v1_situation': allClutches[0]['1v1_situation'],
      one_v_one_situation: allClutches[0].one_v_one_situation
    });
    
    // Count by opponents_at_start
    const byOpponents = allClutches.reduce((acc, c) => {
      const key = `${c.opponents_at_start}v1`;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    console.log('\n📊 Clutches by scenario:', byOpponents);
    
    // Count with 1v1_situation = true
    const oneVOneCount = allClutches.filter(c => c['1v1_situation'] === true).length;
    console.log(`\n🎯 Clutches with 1v1_situation=true: ${oneVOneCount}`);
    
    if (oneVOneCount > 0) {
      const oneVOneSample = allClutches.find(c => c['1v1_situation'] === true);
      console.log('📋 Sample 1v1 clutch:', oneVOneSample);
    }
  }
  
  // Also query for 1v1_situation = true directly
  const { data: oneVOneClutches, error: oneVOneError } = await supabase
    .from('clutches_data')
    .select('*')
    .eq('clutcher_steamid', FALLEN_STEAMID)
    .eq('1v1_situation', true);
    
  if (oneVOneError) {
    console.error('\n❌ Error querying 1v1 clutches:', oneVOneError);
  } else {
    console.log(`\n✅ Direct query for 1v1_situation=true: ${oneVOneClutches?.length || 0} clutches`);
  }
}

testFallenClutches().then(() => {
  console.log('\n✅ Test complete\n');
  process.exit(0);
}).catch(err => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});
