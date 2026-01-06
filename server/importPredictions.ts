import { db } from './db';
import { predictionLogs } from '@shared/schema';
import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';

interface CSVRow {
  'Match ID': string;
  'Date': string;
  'Score': string;
  'Team A': string;
  'Team B': string;
  'Our Pred A %': string;
  'Our Pred B %': string;
  'Market Odds A': string;
  'Market Odds B': string;
  'Market A % (implied)': string;
  'Market B % (implied)': string;
  'Actual Winner (A/B)': string;
  'Correct Pick?': string;
  'Market Correct?': string;
  'Calibration Bucket': string;
  'Calibration Outcome': string;
  'Predicted Winner': string;
  'Predicted Win Probability (for Brier, calibration, etc.)': string;
  'Actual Outcome (binary, for Brier)': string;
  'Brier per match': string;
}

function parseScore(scoreStr: string): { team1Score: number | null; team2Score: number | null } {
  if (!scoreStr || scoreStr.trim() === '') {
    return { team1Score: null, team2Score: null };
  }
  const match = scoreStr.match(/(\d+)\/(\d+)/);
  if (match) {
    return { team1Score: parseInt(match[1]), team2Score: parseInt(match[2]) };
  }
  if (scoreStr.toLowerCase() === 'bo3') {
    return { team1Score: null, team2Score: null };
  }
  return { team1Score: null, team2Score: null };
}

function parseDate(dateStr: string): Date {
  const monthMap: Record<string, number> = {
    'december': 11,
    'quarterfinals': 11,
    'semifinals': 11,
    'finals': 11
  };
  
  const lower = dateStr.toLowerCase().trim();
  if (lower.startsWith('december')) {
    const dayMatch = lower.match(/december\s*(\d+)/);
    const day = dayMatch ? parseInt(dayMatch[1]) : 4;
    return new Date(2024, 11, day);
  }
  if (lower === 'quarterfinals') return new Date(2024, 11, 13);
  if (lower === 'semifinals') return new Date(2024, 11, 14);
  if (lower === 'finals') return new Date(2024, 11, 15);
  
  return new Date(2024, 11, 4);
}

export async function importHistoricalPredictions(): Promise<{ imported: number; skipped: number }> {
  const csvPath = path.join(process.cwd(), 'attached_assets', 'Jumpshot_Predictions_Test_-_Validation_(1)_1767609851347.csv');
  const csvContent = fs.readFileSync(csvPath, 'utf-8');
  
  const records: CSVRow[] = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true
  });
  
  let imported = 0;
  let skipped = 0;
  
  for (const row of records) {
    if (!row['Team A'] || !row['Team B'] || row['Team A'].trim() === '') {
      skipped++;
      continue;
    }
    
    const team1Name = row['Team A'].trim();
    const team2Name = row['Team B'].trim();
    const ourPredA = parseFloat(row['Our Pred A %']);
    const ourPredB = parseFloat(row['Our Pred B %']);
    
    if (isNaN(ourPredA) || isNaN(ourPredB)) {
      console.log(`Skipping row with invalid predictions: ${team1Name} vs ${team2Name}`);
      skipped++;
      continue;
    }
    
    const formulaTeam1Prob = ourPredA / 100;
    const formulaTeam2Prob = ourPredB / 100;
    
    const marketOddsA = parseFloat(row['Market Odds A']);
    const marketOddsB = parseFloat(row['Market Odds B']);
    
    const actualWinner = row['Actual Winner (A/B)'] === 'A' ? 'team1' : 
                         row['Actual Winner (A/B)'] === 'B' ? 'team2' : null;
    
    const { team1Score, team2Score } = parseScore(row['Score']);
    
    const matchDate = parseDate(row['Date']);
    
    let matchFormat = 'bo1';
    if (row['Score']?.toLowerCase() === 'bo3' || 
        row['Date']?.toLowerCase().includes('quarterfinals') ||
        row['Date']?.toLowerCase().includes('semifinals') ||
        row['Date']?.toLowerCase().includes('finals')) {
      matchFormat = 'bo3';
    }
    
    try {
      await db.insert(predictionLogs).values({
        team1Name,
        team2Name,
        formulaTeam1Prob,
        formulaTeam2Prob,
        shapedTeam1Prob: formulaTeam1Prob,
        shapedTeam2Prob: formulaTeam2Prob,
        marketTeam1Odds: isNaN(marketOddsA) ? null : marketOddsA,
        marketTeam2Odds: isNaN(marketOddsB) ? null : marketOddsB,
        actualWinner,
        team1Score,
        team2Score,
        verified: actualWinner !== null,
        verifiedAt: actualWinner !== null ? new Date() : null,
        matchDate,
        predictionDate: matchDate,
        eventName: 'IEM Cologne 2024',
        matchFormat,
        predictionSource: 'formula',
        notes: `Imported from historical validation sheet. Brier: ${row['Brier per match'] || 'N/A'}`
      });
      imported++;
      console.log(`Imported: ${team1Name} vs ${team2Name} (${actualWinner === 'team1' ? team1Name : team2Name} won)`);
    } catch (error) {
      console.error(`Failed to import ${team1Name} vs ${team2Name}:`, error);
      skipped++;
    }
  }
  
  return { imported, skipped };
}

importHistoricalPredictions()
  .then(result => {
    console.log(`\nImport complete: ${result.imported} predictions imported, ${result.skipped} skipped`);
    process.exit(0);
  })
  .catch(error => {
    console.error('Import failed:', error);
    process.exit(1);
  });
