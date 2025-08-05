import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import { db } from './db';
import { managedTeams, managedPlayers } from '@shared/schema';
import { eq } from 'drizzle-orm';

interface CSVPlayerRow {
  Team: string;
  Player: string;
  'In-Game Leader?': string;
  'T Role': string;
  'CT Role': string;
}

interface PlayerStatsRow {
  user_name: string;
  steam_id: string;
}

export class CSVMigrator {
  private steamIdMap = new Map<string, string>();

  async initialize() {
    await this.loadSteamIds();
  }

  private async loadSteamIds() {
    const playerStatsPath = path.join(process.cwd(), 'attached_assets/CS Data Points (IEM_Katowice_2025) - player_stats (IEM_Katowice_2025).csv');
    
    if (!fs.existsSync(playerStatsPath)) {
      console.log('❌ Player stats CSV not found, Steam IDs will be empty');
      return;
    }

    const content = fs.readFileSync(playerStatsPath, 'utf8');
    const rows = await new Promise<PlayerStatsRow[]>((resolve, reject) => {
      const results: PlayerStatsRow[] = [];
      const parser = parse(content, { 
        columns: true, 
        skip_empty_lines: true,
        trim: true
      });
      parser.on('readable', function() {
        let record;
        while (record = parser.read()) {
          results.push(record);
        }
      });
      parser.on('error', reject);
      parser.on('end', () => resolve(results));
    });

    for (const row of rows) {
      if (row.user_name && row.steam_id) {
        this.steamIdMap.set(row.user_name, row.steam_id);
        // Add common name variations for missing players
        const name = row.user_name.toLowerCase();
        if (name === 'siuhy_') this.steamIdMap.set('Siuhy', row.steam_id);
        if (name === 'jimpphat_') this.steamIdMap.set('jimpphat', row.steam_id);
        if (name === 'spinx_') this.steamIdMap.set('Spinx', row.steam_id);
        if (name === 'hades_') this.steamIdMap.set('hades', row.steam_id);
        if (name === 'molodoy_') this.steamIdMap.set('molodoy', row.steam_id);
        if (name === 'yekindar_') this.steamIdMap.set('YEKINDAR', row.steam_id);
        if (name === 'hooxi_') this.steamIdMap.set('Hooxi', row.steam_id);
        if (name === 'bodyy_') this.steamIdMap.set('bodyy', row.steam_id);
        if (name === 'chopper_') this.steamIdMap.set('Chopper', row.steam_id);
      }
    }

    console.log(`✅ Loaded ${this.steamIdMap.size} Steam ID mappings`);
  }

  async migrateFromCSV(): Promise<{ teams: number, players: number }> {
    const csvPath = path.join(process.cwd(), 'attached_assets/CS2dkbasics - Teams and roles_1754400004221.csv');
    
    if (!fs.existsSync(csvPath)) {
      throw new Error('Teams and roles CSV file not found');
    }

    console.log('🔄 Starting CSV migration to PostgreSQL...');

    // Read CSV data
    const content = fs.readFileSync(csvPath, 'utf8');
    const rows = await new Promise<CSVPlayerRow[]>((resolve, reject) => {
      const results: CSVPlayerRow[] = [];
      const parser = parse(content, { 
        columns: true, 
        skip_empty_lines: true,
        trim: true
      });
      parser.on('readable', function() {
        let record;
        while (record = parser.read()) {
          results.push(record);
        }
      });
      parser.on('error', reject);
      parser.on('end', () => resolve(results));
    });

    // Extract unique teams
    const teamNames = [...new Set(rows.map(row => row.Team).filter(Boolean))];
    
    // Insert teams
    const teamsInserted = [];
    for (const teamName of teamNames) {
      try {
        const [team] = await db.insert(managedTeams)
          .values({ name: teamName })
          .onConflictDoNothing()
          .returning();
        if (team) teamsInserted.push(team);
      } catch (error) {
        console.log(`Team ${teamName} already exists`);
      }
    }

    // Insert players
    const playersInserted = [];
    for (const row of rows) {
      if (row.Player && row.Team) {
        try {
          const [player] = await db.insert(managedPlayers)
            .values({
              name: row.Player,
              team: row.Team,
              steamId: this.steamIdMap.get(row.Player) || '',
              tRole: row['T Role'] || 'Support',
              ctRole: row['CT Role'] || 'Support',
              igl: row['In-Game Leader?'] === 'Yes',
              isActive: true,
            })
            .onConflictDoNothing()
            .returning();
          if (player) playersInserted.push(player);
        } catch (error) {
          console.log(`Player ${row.Player} already exists`);
        }
      }
    }

    console.log(`✅ Migration complete: ${teamsInserted.length} teams, ${playersInserted.length} players`);
    return { teams: teamsInserted.length, players: playersInserted.length };
  }

  async checkMigrationStatus(): Promise<{ hasData: boolean, teamCount: number, playerCount: number }> {
    const teams = await db.select().from(managedTeams);
    const players = await db.select().from(managedPlayers);
    
    return {
      hasData: teams.length > 0 && players.length > 0,
      teamCount: teams.length,
      playerCount: players.length
    };
  }
}

export const csvMigrator = new CSVMigrator();