// Quick analysis script to check 1v1 clutch distribution
async function analyze1v1Distribution() {
  try {
    console.log('🔍 Fetching player data...');
    const response = await fetch('http://localhost:5000/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    
    const players = await response.json();
    
    // Filter players with 1v1 attempts
    const playersWith1v1 = players
      .filter(p => p.clutchByScenario?.['1v1']?.attempts > 0)
      .map(p => ({
        name: p.name,
        team: p.team,
        attempts: p.clutchByScenario['1v1'].attempts,
        wins: p.clutchByScenario['1v1'].wins,
        rate: p.clutchByScenario['1v1'].rate
      }))
      .sort((a, b) => b.attempts - a.attempts);
    
    // Calculate totals
    const total1v1Attempts = playersWith1v1.reduce((sum, p) => sum + p.attempts, 0);
    const total1v1Wins = playersWith1v1.reduce((sum, p) => sum + p.wins, 0);
    
    console.log('\n📊 1v1 CLUTCH DISTRIBUTION ANALYSIS');
    console.log('=====================================');
    console.log(`Total players with 1v1 data: ${playersWith1v1.length} / ${players.length}`);
    console.log(`Total 1v1 attempts: ${total1v1Attempts}`);
    console.log(`Total 1v1 wins: ${total1v1Wins}`);
    console.log(`Overall 1v1 win rate: ${(total1v1Wins / total1v1Attempts * 100).toFixed(1)}%`);
    
    console.log('\n🏆 TOP 20 PLAYERS BY 1v1 ATTEMPTS:');
    console.log('=====================================');
    playersWith1v1.slice(0, 20).forEach((p, i) => {
      console.log(`${i+1}. ${p.name.padEnd(20)} | Team: ${p.team.padEnd(18)} | Attempts: ${p.attempts.toString().padStart(3)} | Wins: ${p.wins.toString().padStart(2)} | Rate: ${(p.rate * 100).toFixed(1)}%`);
    });
    
    // Distribution analysis
    const ranges = [
      { label: '10+ attempts', count: playersWith1v1.filter(p => p.attempts >= 10).length },
      { label: '5-9 attempts', count: playersWith1v1.filter(p => p.attempts >= 5 && p.attempts < 10).length },
      { label: '3-4 attempts', count: playersWith1v1.filter(p => p.attempts >= 3 && p.attempts < 5).length },
      { label: '1-2 attempts', count: playersWith1v1.filter(p => p.attempts >= 1 && p.attempts < 3).length }
    ];
    
    console.log('\n📈 DISTRIBUTION BY ATTEMPT RANGE:');
    console.log('=====================================');
    ranges.forEach(r => {
      console.log(`${r.label}: ${r.count} players`);
    });
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

analyze1v1Distribution();
