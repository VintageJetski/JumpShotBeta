/**
 * Cache Performance Test
 * 
 * Tests the effectiveness of the three-tier caching infrastructure:
 * 1. dataCache - Raw Supabase data (1hr TTL)
 * 2. calculationCache - Computed PIV/TIR results  
 * 3. weightingsCache - PIV/TIR weights with version tracking
 * 
 * Run: node test-cache-performance.js
 */

const BASE_URL = 'http://localhost:5000';

async function makeRequest(endpoint, method = 'GET', body = null) {
  const startTime = Date.now();
  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  };
  
  if (body) {
    options.body = JSON.stringify(body);
  }
  
  const response = await fetch(`${BASE_URL}${endpoint}`, options);
  const data = await response.json();
  const duration = Date.now() - startTime;
  
  return { data, duration, status: response.status };
}

async function testCachePerformance() {
  console.log('🧪 Starting Cache Performance Test...\n');
  
  // Test 1: Check initial cache stats
  console.log('📊 Test 1: Initial Cache Stats');
  console.log('================================');
  const initialStats = await makeRequest('/api/cache/stats');
  console.log(`Initial hit rate: ${initialStats.data.summary.overallHitRate.toFixed(2)}%`);
  console.log(`Initial requests: ${initialStats.data.summary.totalRequests}`);
  console.log(`Duration: ${initialStats.duration}ms\n`);
  
  // Test 2: First request (cache miss expected)
  console.log('📊 Test 2: First Request (Cache Miss Expected)');
  console.log('================================================');
  const firstRequest = await makeRequest('/api/players', 'POST', {
    components: {},
    weights: {},
    eventFilter: 'All Events'
  });
  console.log(`Status: ${firstRequest.status}`);
  console.log(`Players loaded: ${firstRequest.data?.length || 0}`);
  console.log(`Duration: ${firstRequest.duration}ms (cache miss - loading from Supabase)\n`);
  
  // Test 3: Second request (cache hit expected)
  console.log('📊 Test 3: Second Request (Cache Hit Expected)');
  console.log('===============================================');
  const secondRequest = await makeRequest('/api/players', 'POST', {
    components: {},
    weights: {},
    eventFilter: 'All Events'
  });
  console.log(`Status: ${secondRequest.status}`);
  console.log(`Players loaded: ${secondRequest.data?.length || 0}`);
  console.log(`Duration: ${secondRequest.duration}ms (cache hit - should be faster)\n`);
  
  // Test 4: Third request (verify consistent cache performance)
  console.log('📊 Test 4: Third Request (Verify Cache Performance)');
  console.log('===================================================');
  const thirdRequest = await makeRequest('/api/players', 'POST', {
    components: {},
    weights: {},
    eventFilter: 'All Events'
  });
  console.log(`Status: ${thirdRequest.status}`);
  console.log(`Players loaded: ${thirdRequest.data?.length || 0}`);
  console.log(`Duration: ${thirdRequest.duration}ms (cache hit)\n`);
  
  // Test 5: Final cache stats
  console.log('📊 Test 5: Final Cache Stats');
  console.log('=============================');
  const finalStats = await makeRequest('/api/cache/stats');
  console.log(`Final hit rate: ${finalStats.data.summary.overallHitRate.toFixed(2)}%`);
  console.log(`Total requests: ${finalStats.data.summary.totalRequests}`);
  console.log(`Total hits: ${finalStats.data.summary.totalHits}`);
  console.log(`Total misses: ${finalStats.data.summary.totalMisses}`);
  console.log(`Estimated memory: ${finalStats.data.summary.estimatedMemoryMB.toFixed(2)}MB`);
  console.log(`Duration: ${finalStats.duration}ms\n`);
  
  // Test 6: Roster version memoization
  console.log('📊 Test 6: Roster Version Memoization');
  console.log('======================================');
  console.log(`Roster version queries: ${finalStats.data.dataCache.rosterVersionMemoization.queries}`);
  console.log(`Roster version memo hits: ${finalStats.data.dataCache.rosterVersionMemoization.memoHits}`);
  console.log(`Roster version memo hit rate: ${finalStats.data.dataCache.rosterVersionMemoization.memoHitRate.toFixed(2)}%\n`);
  
  // Performance Summary
  console.log('🏆 Performance Summary');
  console.log('======================');
  const speedup = ((firstRequest.duration - secondRequest.duration) / firstRequest.duration * 100).toFixed(1);
  console.log(`First request (cache miss): ${firstRequest.duration}ms`);
  console.log(`Second request (cache hit): ${secondRequest.duration}ms`);
  console.log(`Third request (cache hit): ${thirdRequest.duration}ms`);
  console.log(`Cache speedup: ${speedup}% faster with cache`);
  console.log(`Average cached response: ${((secondRequest.duration + thirdRequest.duration) / 2).toFixed(0)}ms`);
  
  // Data Cache Details
  console.log('\n📈 Data Cache Details');
  console.log('=====================');
  console.log(`Player stats: ${finalStats.data.dataCache.playerStats.hits} hits, ${finalStats.data.dataCache.playerStats.misses} misses (${finalStats.data.dataCache.playerStats.hitRate.toFixed(2)}%)`);
  console.log(`Clutch data: ${finalStats.data.dataCache.clutchData.hits} hits, ${finalStats.data.dataCache.clutchData.misses} misses (${finalStats.data.dataCache.clutchData.hitRate.toFixed(2)}%)`);
  console.log(`Round data: ${finalStats.data.dataCache.roundData.hits} hits, ${finalStats.data.dataCache.roundData.misses} misses (${finalStats.data.dataCache.roundData.hitRate.toFixed(2)}%)`);
  
  // Calculation Cache Details
  console.log('\n🧮 Calculation Cache Details');
  console.log('=============================');
  console.log(`PIV results: ${finalStats.data.calculationCache.piv.hits} hits, ${finalStats.data.calculationCache.piv.misses} misses (${finalStats.data.calculationCache.piv.hitRate.toFixed(2)}%)`);
  console.log(`TIR results: ${finalStats.data.calculationCache.tir.hits} hits, ${finalStats.data.calculationCache.tir.misses} misses (${finalStats.data.calculationCache.tir.hitRate.toFixed(2)}%)`);
  
  // Weightings Cache Details
  console.log('\n⚖️  Weightings Cache Details');
  console.log('============================');
  console.log(`Initialized: ${finalStats.data.weightingsCache.initialized}`);
  console.log(`PIV version: ${finalStats.data.weightingsCache.pivVersion}`);
  console.log(`TIR version: ${finalStats.data.weightingsCache.tirVersion}`);
  console.log(`PIV components: ${finalStats.data.weightingsCache.pivComponentCount}`);
  
  console.log('\n✅ Cache performance test complete!');
}

// Run the test
testCachePerformance().catch(err => {
  console.error('❌ Test failed:', err.message);
  process.exit(1);
});
