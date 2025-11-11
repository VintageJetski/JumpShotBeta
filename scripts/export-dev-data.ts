/**
 * Export Development Database Data
 * 
 * This script exports all managed_teams and managed_players data from the development
 * database into a JSON file that can be imported into production.
 * 
 * Usage:
 *   npx tsx scripts/export-dev-data.ts
 * 
 * Output:
 *   Creates dev-data-export.json with all teams and players
 */

import { db } from '../server/db.js';
import { managedPlayers, managedTeams } from '../shared/schema.js';
import { writeFileSync } from 'fs';

async function exportDevData() {
  console.log('📦 Starting development data export...\n');

  try {
    // Export teams
    console.log('🏆 Exporting teams...');
    const teams = await db.select().from(managedTeams);
    console.log(`   ✅ Exported ${teams.length} teams`);

    // Export players
    console.log('👥 Exporting players...');
    const players = await db.select().from(managedPlayers);
    console.log(`   ✅ Exported ${players.length} players`);

    // Prepare export data
    const exportData = {
      exportDate: new Date().toISOString(),
      teams: teams.map(team => ({
        name: team.name,
        region: team.region,
        teamLogoUrl: team.teamLogoUrl,
        primaryColor: team.primaryColor,
        secondaryColor: team.secondaryColor,
        foundedYear: team.foundedYear
      })),
      players: players.map(player => ({
        name: player.name,
        team: player.team,
        steamId: player.steamId,
        tRole: player.tRole,
        ctRole: player.ctRole,
        igl: player.igl,
        isActive: player.isActive,
        playerImageUrl: player.playerImageUrl,
        countryCode: player.countryCode,
        age: player.age,
        price: player.price,
        contractEnd: player.contractEnd,
        specialistMaps: player.specialistMaps
      }))
    };

    // Write to file
    const filename = 'dev-data-export.json';
    writeFileSync(filename, JSON.stringify(exportData, null, 2));

    console.log('\n✅ Export complete!');
    console.log(`📄 Data saved to: ${filename}`);
    console.log(`\n📊 Summary:`);
    console.log(`   Teams: ${exportData.teams.length}`);
    console.log(`   Players: ${exportData.players.length}`);
    console.log(`\n💡 Next steps:`);
    console.log(`   1. Download ${filename} from your development environment`);
    console.log(`   2. Upload it to your production environment`);
    console.log(`   3. Run: npx tsx scripts/import-production-data.ts`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Export failed:', error);
    process.exit(1);
  }
}

exportDevData();
