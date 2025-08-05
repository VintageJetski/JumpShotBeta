import { storage } from "./storage";
import { calculateAuthenticPIV, calculateSidePIV } from "./authenticPIVCalculator";
import { PlayerWithPIV, PlayerRole } from "@shared/schema";
import type { PlayerRawStats, PlayerMetrics } from "@shared/types";
import { db } from "./db";
import { playerStats, teams } from "@shared/schema";
import fs from "fs";
import path from "path";
import { parse } from "csv-parse";

/**
 * Clean Data Loader - Architecture Fix
 * 
 * CLEAN ARCHITECTURE:
 * 1. Database: Only raw tournament data (NO calculated metrics)
 * 2. APIs: Calculate PIV/TIR on-demand from raw data
 * 3. Frontend: Display live calculations (never store them)
 */

export class CleanDataLoader {
  private isInitialized = false;

  /**
   * Initialize with clean database refresh
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      console.log("Clean data loader already initialized");
      return;
    }

    console.log("🧹 Starting clean database refresh...");

    try {
      // Step 1: Clear database completely
      await this.clearDatabase();
      
      // Step 2: Load raw data from new CSV
      const rawPlayerData = await this.loadRawPlayerData();
      const roleAssignments = await this.loadRoleAssignments();
      
      // Step 3: Insert ONLY raw data (NO calculations)
      await this.insertRawDataOnly(rawPlayerData, roleAssignments);
      
      this.isInitialized = true;
      console.log("✅ Clean database refresh complete");
      
    } catch (error) {
      console.error("❌ Clean data loader failed:", error);
      throw error;
    }
  }

  /**
   * Get players with live PIV calculations (NO database storage)
   */
  async getPlayersWithLiveCalculations(): Promise<PlayerWithPIV[]> {
    console.log("🔄 Calculating PIV values on-demand from raw data...");
    
    // Fetch raw data from database
    const rawPlayers = await db.select().from(playerStats);
    
    // Calculate metrics live for each player
    const playersWithPIV: PlayerWithPIV[] = [];
    
    for (const rawPlayer of rawPlayers) {
      // Calculate authentic PIV from raw data
      const authenticPIV = this.calculateLivePIV(rawPlayer);
      const ctSidePIV = this.calculateLivePIV(rawPlayer, 'ct');
      const tSidePIV = this.calculateLivePIV(rawPlayer, 't');
      
      const playerWithPIV: PlayerWithPIV = {
        id: rawPlayer.steamId,
        name: rawPlayer.userName,
        team: rawPlayer.teamName,
        role: (rawPlayer.role as PlayerRole) || PlayerRole.Support,
        secondaryRole: rawPlayer.secondaryRole as PlayerRole | undefined,
        isIGL: rawPlayer.isIGL || false,
        isMainAwper: rawPlayer.isMainAwper || false,
        
        // Live calculated values (NOT stored in database)
        piv: authenticPIV, // Use authentic PIV as primary
        authenticPIV: authenticPIV,
        ctSidePIV: ctSidePIV,
        tSidePIV: tSidePIV,
        
        kd: rawPlayer.kd,
        primaryMetric: {
          name: "Authentic PIV",
          value: authenticPIV
        },
        
        // Convert raw stats to expected format
        rawStats: this.convertToRawStats(rawPlayer),
        metrics: this.convertToPlayerMetrics(rawPlayer),
      };
      
      playersWithPIV.push(playerWithPIV);
    }
    
    console.log(`📊 Calculated live PIV for ${playersWithPIV.length} players`);
    return playersWithPIV;
  }

  /**
   * Calculate PIV live from raw data (NO database storage)
   */
  private calculateLivePIV(rawPlayer: any, side?: 'ct' | 't'): number {
    // Use authentic PIV calculator with raw tournament data
    const extendedData = {
      steamId: rawPlayer.steamId,
      kills: rawPlayer.kills,
      deaths: rawPlayer.deaths,
      assists: rawPlayer.assists,
      kd: rawPlayer.kd,
      headshots: rawPlayer.headshots,
      // Add more raw fields as needed for authentic calculations
    };
    
    const role = rawPlayer.role || PlayerRole.Support;
    const secondaryRole = rawPlayer.secondaryRole;
    
    if (side) {
      return calculateSidePIV(extendedData, role, side);
    }
    
    return calculateAuthenticPIV(extendedData, role);
  }

  /**
   * Clear database completely
   */
  private async clearDatabase(): Promise<void> {
    console.log("🗑️  Clearing existing database...");
    await db.delete(playerStats);
    await db.delete(teams);
    console.log("✅ Database cleared");
  }

  /**
   * Load raw player data from new CSV
   */
  private async loadRawPlayerData(): Promise<any[]> {
    const csvPath = path.join(process.cwd(), 'attached_assets', 'CS Data Points (IEM_Katowice_2025) - player_stats (IEM_Katowice_2025).csv');
    
    return new Promise((resolve, reject) => {
      const results: any[] = [];
      
      fs.createReadStream(csvPath)
        .pipe(parse({ 
          columns: true, 
          skip_empty_lines: true,
          trim: true 
        }))
        .on('data', (row) => {
          results.push(row);
        })
        .on('end', () => {
          console.log(`📁 Loaded ${results.length} raw player records`);
          resolve(results);
        })
        .on('error', reject);
    });
  }

  /**
   * Load role assignments from CSV
   */
  private async loadRoleAssignments(): Promise<Map<string, any>> {
    const csvPath = path.join(process.cwd(), 'attached_assets', 'CS2dkbasics - Teams and roles.csv');
    
    return new Promise((resolve, reject) => {
      const roleMap = new Map<string, any>();
      
      fs.createReadStream(csvPath)
        .pipe(parse({ 
          columns: true, 
          skip_empty_lines: true,
          trim: true 
        }))
        .on('data', (row) => {
          const playerName = row['Player'] || row['player'] || row['name'];
          if (playerName) {
            roleMap.set(playerName, {
              role: row['Role'] || row['role'],
              team: row['Team'] || row['team'],
              isIGL: row['IGL'] === 'TRUE' || row['igl'] === 'TRUE',
              isMainAwper: row['AWP'] === 'TRUE' || row['awp'] === 'TRUE'
            });
          }
        })
        .on('end', () => {
          console.log(`👥 Loaded ${roleMap.size} role assignments`);
          resolve(roleMap);
        })
        .on('error', reject);
    });
  }

  /**
   * Insert ONLY raw data (NO calculated metrics)
   */
  private async insertRawDataOnly(rawPlayerData: any[], roleAssignments: Map<string, any>): Promise<void> {
    console.log("💾 Inserting raw data only (NO calculations)...");
    
    const playersToInsert = rawPlayerData.map(player => {
      const playerName = player.user_name || player.userName;
      const roleData = roleAssignments.get(playerName) || {};
      
      return {
        steamId: player.user_steamid || player.steamId,
        userName: playerName,
        teamName: player.team_clan_name || player.teamName,
        kills: parseInt(player.kills) || 0,
        headshots: parseInt(player.headshots) || 0,
        wallbangKills: parseInt(player.wallbang_kills) || 0,
        assistedFlashes: parseInt(player.assisted_flashes) || 0,
        noScope: parseInt(player.no_scope) || 0,
        throughSmoke: parseInt(player.through_smoke) || 0,
        blindKills: parseInt(player.blind_kills) || 0,
        victimBlindKills: parseInt(player.victim_blind_kills) || 0,
        assists: parseInt(player.assists) || 0,
        deaths: parseInt(player.deaths) || 0,
        kd: parseFloat(player.kd) || 0,
        totalRoundsWon: parseInt(player.total_rounds_won) || 0,
        tRoundsWon: parseInt(player.t_rounds_won) || 0,
        ctRoundsWon: parseInt(player.ct_rounds_won) || 0,
        firstKills: parseInt(player.first_kills) || 0,
        ctFirstKills: parseInt(player.ct_first_kills) || 0,
        tFirstKills: parseInt(player.t_first_kills) || 0,
        firstDeaths: parseInt(player.first_deaths) || 0,
        ctFirstDeaths: parseInt(player.ct_first_deaths) || 0,
        tFirstDeaths: parseInt(player.t_first_deaths) || 0,
        flashesThrown: parseInt(player.flashes_thrown) || 0,
        ctFlashesThrown: parseInt(player.ct_flashes_thrown) || 0,
        tFlashesThrown: parseInt(player.t_flashes_thrown) || 0,
        flashesThrownInPistolRound: parseInt(player.flashes_thrown_in_pistol_round) || 0,
        heThrown: parseInt(player.he_thrown) || 0,
        ctHeThrown: parseInt(player.ct_he_thrown) || 0,
        tHeThrown: parseInt(player.t_he_thrown) || 0,
        heThrownInPistolRound: parseInt(player.he_thrown_in_pistol_round) || 0,
        infernosThrown: parseInt(player.infernos_thrown) || 0,
        ctInfernosThrown: parseInt(player.ct_infernos_thrown) || 0,
        tInfernosThrown: parseInt(player.t_infernos_thrown) || 0,
        infernosThrownInPistolRound: parseInt(player.infernos_thrown_in_pistol_round) || 0,
        smokesThrown: parseInt(player.smokes_thrown) || 0,
        ctSmokesThrown: parseInt(player.ct_smokes_thrown) || 0,
        tSmokesThrown: parseInt(player.t_smokes_thrown) || 0,
        smokesThrownInPistolRound: parseInt(player.smokes_thrown_in_pistol_round) || 0,
        totalUtilityThrown: parseInt(player.total_utility_thrown) || 0,
        
        // Role assignments only (NO calculated PIV/TIR)
        role: roleData.role || null,
        secondaryRole: null,
        isMainAwper: roleData.isMainAwper || false,
        isIGL: roleData.isIGL || false,
      };
    });

    // Insert in batches
    const batchSize = 50;
    for (let i = 0; i < playersToInsert.length; i += batchSize) {
      const batch = playersToInsert.slice(i, i + batchSize);
      await db.insert(playerStats).values(batch);
      console.log(`Inserted batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(playersToInsert.length/batchSize)}`);
    }
    
    console.log(`✅ Inserted ${playersToInsert.length} raw player records (NO calculated metrics)`);
  }

  /**
   * Convert raw player to expected format helpers
   */
  private convertToRawStats(rawPlayer: any): PlayerRawStats {
    return {
      kills: rawPlayer.kills,
      deaths: rawPlayer.deaths,
      assists: rawPlayer.assists,
      kd: rawPlayer.kd,
      headshots: rawPlayer.headshots,
      steamId: rawPlayer.steamId,
      userName: rawPlayer.userName,
      teamName: rawPlayer.teamName,
      // Add more conversions as needed
    } as PlayerRawStats;
  }

  private convertToPlayerMetrics(rawPlayer: any): PlayerMetrics {
    return {
      rcs: {
        total: 0, // Calculate if needed
        metrics: {}
      }
      // Add metric calculations if needed
    } as PlayerMetrics;
  }
}

export const cleanDataLoader = new CleanDataLoader();