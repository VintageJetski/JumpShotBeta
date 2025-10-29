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
  // Look for rows where column 1 is a player name and column 3 is a transfer value
  const playerName = row[1]?.trim();
  const transferValue = row[3]?.trim();
  
  if (playerName && transferValue && playerName !== 'Player') {
    // Clean up the transfer value - remove commas, dollar signs, quotes
    const cleanValue = transferValue.replace(/[$,"]/g, '');
    const numericValue = parseFloat(cleanValue);
    
    if (!isNaN(numericValue) && numericValue > 0) {
      playerTransferValues[playerName] = Math.round(numericValue);
    }
  }
}

// Output the mapping
console.log('Player Transfer Values:');
console.log(JSON.stringify(playerTransferValues, null, 2));
console.log(`\nTotal players found: ${Object.keys(playerTransferValues).length}`);
