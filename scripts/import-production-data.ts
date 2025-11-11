/**
 * Import Data to Production Database
 * 
 * This script imports teams and players from dev-data-export.json into the
 * production database. It safely handles existing records by checking for
 * duplicates before inserting.
 * 
 * IMPORTANT: Run this on your PRODUCTION environment after uploading the JSON file
 * 
 * Usage:
 *   npx tsx scripts/import-production-data.ts
 * 
 * Input:
 *   Reads from dev-data-export.json (must be in the project root)
 */

import { db } from '../server/db.js';
import { managedPlayers, managedTeams } from '../shared/schema.js';
import { eq } from 'drizzle-orm';
import { readFileSync } from 'fs';

async function importProductionData() {
  console.log('📥 Starting production data import...\n');

  try {
    // Read export file
    console.log('📄 Reading dev-data-export.json...');
    const fileContent = readFileSync('dev-data-export.json', 'utf-8');
    const importData = JSON.parse(fileContent);
    
    console.log(`   ✅ Found export from ${importData.exportDate}`);
    console.log(`   📊 Data counts: ${importData.teams.length} teams, ${importData.players.length} players\n`);

    // Import teams
    console.log('🏆 Importing teams...');
    let teamsInserted = 0;
    let teamsSkipped = 0;

    for (const team of importData.teams) {
      try {
        // Check if team already exists
        const existing = await db
          .select()
          .from(managedTeams)
          .where(eq(managedTeams.name, team.name))
          .limit(1);

        if (existing.length > 0) {
          console.log(`   ⏭️  Skipped: ${team.name} (already exists)`);
          teamsSkipped++;
        } else {
          await db.insert(managedTeams).values(team);
          console.log(`   ✅ Inserted: ${team.name}`);
          teamsInserted++;
        }
      } catch (error) {
        console.error(`   ❌ Error inserting team ${team.name}:`, error);
      }
    }

    console.log(`\n   Summary: ${teamsInserted} inserted, ${teamsSkipped} skipped\n`);

    // Import players
    console.log('👥 Importing players...');
    let playersInserted = 0;
    let playersSkipped = 0;

    for (const player of importData.players) {
      try {
        // Check if player already exists (by steamId)
        const existing = await db
          .select()
          .from(managedPlayers)
          .where(eq(managedPlayers.steamId, player.steamId))
          .limit(1);

        if (existing.length > 0) {
          console.log(`   ⏭️  Skipped: ${player.name} (already exists)`);
          playersSkipped++;
        } else {
          await db.insert(managedPlayers).values(player);
          console.log(`   ✅ Inserted: ${player.name} (${player.team})`);
          playersInserted++;
        }
      } catch (error) {
        console.error(`   ❌ Error inserting player ${player.name}:`, error);
      }
    }

    console.log(`\n   Summary: ${playersInserted} inserted, ${playersSkipped} skipped\n`);

    // Final summary
    console.log('✅ Import complete!');
    console.log(`\n📊 Final Summary:`);
    console.log(`   Teams: ${teamsInserted} new, ${teamsSkipped} already existed`);
    console.log(`   Players: ${playersInserted} new, ${playersSkipped} already existed`);
    console.log(`\n💡 Your production database now has the same teams and players as development!`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Import failed:', error);
    if (error instanceof Error && error.message.includes('ENOENT')) {
      console.error('\n💡 Make sure dev-data-export.json exists in the project root directory');
    }
    process.exit(1);
  }
}

importProductionData();
