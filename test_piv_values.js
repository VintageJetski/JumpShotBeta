// Quick test to fetch and compare PIV values from both endpoints
const fetch = require('node-fetch');

async function comparePIVValues() {
  try {
    // Fetch from /api/enhanced/teams
    console.log('Fetching from /api/enhanced/teams...');
    const teamsRes = await fetch('http://localhost:5000/api/enhanced/teams');
    const teams = await teamsRes.json();
    
    if (teams && teams.length > 0 && teams[0].players && teams[0].players.length > 0) {
      const firstPlayer = teams[0].players[0];
      console.log('\n/api/enhanced/teams - First Player:');
      console.log(`  Name: ${firstPlayer.name}`);
      console.log(`  PIV: ${firstPlayer.piv}`);
      console.log(`  authenticPIV: ${firstPlayer.authenticPIV || 'undefined'}`);
    }
    
    // Fetch PIV weightings
    console.log('\n\nFetching PIV weightings...');
    const weightsRes = await fetch('http://localhost:5000/api/piv-weightings');
    const weights = await weightsRes.json();
    
    // Fetch from /api/players POST
    console.log('Fetching from /api/players POST...');
    const playersRes = await fetch('http://localhost:5000/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        components: weights.componentWeights,
        weights: weights.formulaWeights,
        eventFilter: 'All Events'
      })
    });
    
    const players = await playersRes.json();
    if (players && players.length > 0) {
      const firstPlayer = players[0];
      console.log('\n/api/players POST - First Player:');
      console.log(`  Name: ${firstPlayer.name}`);
      console.log(`  PIV: ${firstPlayer.piv}`);
      console.log(`  authenticPIV: ${firstPlayer.authenticPIV}`);
    }
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

comparePIVValues();
