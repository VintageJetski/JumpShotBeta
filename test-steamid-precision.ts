import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function testSteamIDPrecision() {
  const FALLEN_CORRECT = '76561197960690195';  // Correct steamID
  const FALLEN_ROUNDED = '76561197960690190';  // What Supabase stores
  
  console.log('\n🔍 Testing steamID precision in clutches_data...\n');
  
  // Test 1: Query with correct steamID using ::text casting
  console.log(`Test 1: Query with CORRECT steamID (${FALLEN_CORRECT}) using ::text`);
  const { data: test1, error: error1 } = await supabase
    .from('clutches_data')
    .select('clutcher_steamid::text')
    .eq('clutcher_steamid::text', FALLEN_CORRECT)
    .limit(5);
    
  console.log(`Result: ${test1?.length || 0} clutches`);
  if (error1) console.error('Error:', error1.message);
  
  // Test 2: Query with rounded steamID using ::text casting
  console.log(`\nTest 2: Query with ROUNDED steamID (${FALLEN_ROUNDED}) using ::text`);
  const { data: test2, error: error2 } = await supabase
    .from('clutches_data')
    .select('clutcher_steamid::text')
    .eq('clutcher_steamid::text', FALLEN_ROUNDED)
    .limit(5);
    
  console.log(`Result: ${test2?.length || 0} clutches`);
  if (error2) console.error('Error:', error2.message);
  if (test2 && test2.length > 0) {
    console.log('Sample steamID from result:', test2[0].clutcher_steamid);
  }
  
  // Test 3: Query with correct steamID without ::text (numeric comparison)
  console.log(`\nTest 3: Query with CORRECT steamID (${FALLEN_CORRECT}) NO ::text`);
  const { data: test3, error: error3 } = await supabase
    .from('clutches_data')
    .select('*')
    .eq('clutcher_steamid', FALLEN_CORRECT)
    .limit(5);
    
  console.log(`Result: ${test3?.length || 0} clutches`);
  if (error3) console.error('Error:', error3.message);
  
  // Test 4: Get what steamID Supabase actually has for FalleN's clutches
  console.log(`\nTest 4: Get ALL clutches and check for FalleN's steamID variations`);
  const { data: allClutches, error: error4 } = await supabase
    .from('clutches_data')
    .select('clutcher_steamid::text')
    .limit(1000);
    
  if (error4) {
    console.error('Error:', error4.message);
  } else {
    const uniqueSteamIds = [...new Set(allClutches?.map(c => String(c.clutcher_steamid)))];
    const fallenVariations = uniqueSteamIds.filter(id => 
      id.startsWith('765611979606901') // First 15 digits match
    );
    console.log(`Unique steamIDs starting with 765611979606901:`, fallenVariations);
  }
}

testSteamIDPrecision().then(() => {
  console.log('\n✅ Test complete\n');
  process.exit(0);
}).catch(err => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});
