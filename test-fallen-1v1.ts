import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function testFallen1v1() {
  const FALLEN_STEAMID = '76561197960690195';
  
  console.log('\n🔍 Checking FalleN\'s 1v1 clutch situations...\n');
  
  // Get all clutches with proper casting
  const { data: allClutches, error } = await supabase
    .from('clutches_data')
    .select('clutcher_steamid::text, opponents_at_start, clutch_outcome, 1v1_situation')
    .eq('clutcher_steamid::text', FALLEN_STEAMID);
    
  if (error) {
    console.error('❌ Error:', error);
    return;
  }
  
  console.log(`✅ FalleN has ${allClutches?.length || 0} total clutches\n`);
  
  if (allClutches && allClutches.length > 0) {
    // Group by opponents_at_start
    const byOpponents = allClutches.reduce((acc, c) => {
      const key = `${c.opponents_at_start}v1`;
      if (!acc[key]) acc[key] = { total: 0, with1v1Flag: 0 };
      acc[key].total++;
      if (c['1v1_situation'] === true) acc[key].with1v1Flag++;
      return acc;
    }, {} as Record<string, { total: number, with1v1Flag: number }>);
    
    console.log('📊 Clutches by scenario:');
    Object.entries(byOpponents).forEach(([scenario, counts]) => {
      console.log(`  ${scenario}: ${counts.total} clutches, ${counts.with1v1Flag} with 1v1_situation=true`);
    });
    
    // Count 1v1_situation = true
    const oneVOneCount = allClutches.filter(c => c['1v1_situation'] === true).length;
    console.log(`\n🎯 Total with 1v1_situation=true: ${oneVOneCount}`);
    
    if (oneVOneCount > 0) {
      console.log('\n📋 Sample 1v1 clutches:');
      allClutches
        .filter(c => c['1v1_situation'] === true)
        .slice(0, 3)
        .forEach(c => {
          console.log(`  ${c.opponents_at_start}v1, outcome: ${c.clutch_outcome}, 1v1_situation: ${c['1v1_situation']}`);
        });
    }
  }
}

testFallen1v1().then(() => {
  console.log('\n✅ Test complete\n');
  process.exit(0);
}).catch(err => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});
