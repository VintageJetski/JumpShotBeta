import { readFileSync } from 'fs';
import { parse } from 'csv-parse/sync';

// Parse the CSV file
const csvContent = readFileSync('attached_assets/CS2dkbasics - Sheet7_1761741107478.csv', 'utf-8');
const records = parse(csvContent, {
  skip_empty_lines: true,
  relax_column_count: true
});

// Extract player names and transfer values
const playerTransferValues: Record<string, number> = {};

for (const row of records) {
  const playerName = row[1]?.trim();
  const transferValue = row[3]?.trim();
  
  if (playerName && transferValue && playerName !== 'Player') {
    const cleanValue = transferValue.replace(/[$,"]/g, '');
    const numericValue = parseFloat(cleanValue);
    
    if (!isNaN(numericValue) && numericValue > 0) {
      playerTransferValues[playerName] = Math.round(numericValue);
    }
  }
}

console.log(`Found ${Object.keys(playerTransferValues).length} players with transfer values`);
console.log('Updating transfer values...\n');

// Update each player
let updated = 0;
let skipped = 0;
let failed = 0;

for (const [playerName, transferValue] of Object.entries(playerTransferValues)) {
  try {
    const response = await fetch('http://localhost:5000/api/teams-players/update-field', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        playerName,
        field: 'price',
        value: transferValue
      })
    });

    if (response.ok) {
      updated++;
      console.log(`✓ ${playerName}: $${transferValue.toLocaleString()}`);
    } else {
      const error = await response.text();
      if (error.includes('not found')) {
        skipped++;
        console.log(`⊘ ${playerName}: Not in system (skipped)`);
      } else {
        failed++;
        console.log(`✗ ${playerName}: Failed - ${error}`);
      }
    }
  } catch (error) {
    failed++;
    console.log(`✗ ${playerName}: Error - ${error}`);
  }
}

console.log(`\n=== Summary ===`);
console.log(`Updated: ${updated} players`);
console.log(`Skipped: ${skipped} players (not in system)`);
console.log(`Failed: ${failed} players`);
