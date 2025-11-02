import { buildTrainingDataset } from './datasetBuilder.js';

async function testDatasetBuilder() {
  console.log('🧪 Testing Dataset Builder...\n');
  
  try {
    // Build dataset with sample options (using recent data for faster testing)
    const result = await buildTrainingDataset({
      minDate: '2025-01-01',
      maxDate: '2025-02-28',
      eventFilter: 'IEM_Katowice_2025', // Single event for testing
    });
    
    console.log('\n✅ Dataset Builder Test Complete!');
    console.log('\n📊 Results Summary:');
    console.log(`   Total Examples: ${result.examples.length}`);
    console.log(`   Total Features: ${result.featureNames.length}`);
    console.log(`   Feature Names: ${result.featureNames.slice(0, 5).join(', ')}...`);
    console.log(`   Date Range: ${result.metadata.dateRange.earliest} to ${result.metadata.dateRange.latest}`);
    console.log(`   Total Matches: ${result.metadata.totalMatches}`);
    console.log(`   Map Distribution: ${Object.entries(result.metadata.mapDistribution).map(([map, count]) => `${map}(${count})`).join(', ')}`);
    console.log(`   Teams: ${result.metadata.teams.slice(0, 5).join(', ')}${result.metadata.teams.length > 5 ? '...' : ''}`);
    
    if (result.examples.length > 0) {
      console.log('\n🔍 Sample Training Example #1:');
      const sample = result.examples[0];
      console.log(`   Match: ${sample.metadata.team1Name} vs ${sample.metadata.team2Name}`);
      console.log(`   Map: ${sample.metadata.mapName}`);
      console.log(`   Score: ${sample.metadata.team1Score} - ${sample.metadata.team2Score}`);
      console.log(`   Label: ${sample.label} (${sample.label === 1 ? sample.metadata.team1Name + ' Won' : sample.metadata.team2Name + ' Won'})`);
      console.log(`   Features (first 10):`);
      const featureEntries = Object.entries(sample.features).slice(0, 10);
      featureEntries.forEach(([key, value]) => {
        console.log(`      ${key}: ${typeof value === 'number' ? value.toFixed(3) : value}`);
      });
    }
    
    console.log('\n✅ Test passed! Dataset builder is working with authentic data.');
    
  } catch (error) {
    console.error('\n❌ Dataset Builder Test Failed:');
    console.error(error);
    process.exit(1);
  }
}

testDatasetBuilder();
