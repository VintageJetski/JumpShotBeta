import { storage } from "./storage";
import { calculateAuthenticPIV, calculateSidePIV } from "./authenticPIVCalculator";
import { PlayerWithPIV, PlayerRole } from "@shared/schema";
import type { PlayerRawStats, PlayerMetrics } from "@shared/types";
import { db } from "./db";
import { playerStats, teams, managedPlayers } from "@shared/schema";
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
  private csvData: any[] = [];
  private roleAssignments: Map<string, any> = new Map();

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
      this.csvData = await this.loadRawPlayerData();
      this.roleAssignments = await this.loadRoleAssignments();
      
      // Step 3: Insert ONLY raw data (NO calculations)
      await this.insertRawDataOnly(this.csvData, this.roleAssignments);
      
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
    const allRawPlayers = await db.select().from(playerStats);
    
    // DEDUPLICATE: Remove duplicate players by steamId (keeping the first occurrence)
    const seenSteamIds = new Set<string>();
    const rawPlayers = allRawPlayers.filter(player => {
      if (seenSteamIds.has(player.steamId)) {
        return false; // Skip duplicate
      }
      seenSteamIds.add(player.steamId);
      return true; // Keep first occurrence
    });
    
    console.log(`🔍 Deduplicated ${allRawPlayers.length} -> ${rawPlayers.length} players`);
    
    // Merge PostgreSQL role data into players
    const managedPlayersData = await db.select().from(managedPlayers);
    const roleDataMap = new Map<string, any>();
    managedPlayersData.forEach(mp => {
      roleDataMap.set(mp.steamId, mp);
    });
    
    // Calculate metrics live for each player
    const playersWithPIV: PlayerWithPIV[] = [];
    
    for (const rawPlayer of rawPlayers) {
      // Calculate authentic PIV from raw data
      const authenticPIV = this.calculateLivePIV(rawPlayer);
      const ctSidePIV = this.calculateLivePIV(rawPlayer, 'ct');
      const tSidePIV = this.calculateLivePIV(rawPlayer, 't');
      
      // Create extended data for this player
      const csvRow = this.csvData.find(row => row.user_name === rawPlayer.userName);
      const extendedData = {
        steamId: rawPlayer.steamId,
        userName: rawPlayer.userName,
        teamName: rawPlayer.teamName,
        kills: rawPlayer.kills,
        deaths: rawPlayer.deaths,
        assists: rawPlayer.assists,
        kd: rawPlayer.kd,
        
        // CRITICAL: Map CSV data correctly for PIV calculation
        trade_kills: parseInt(csvRow?.trade_kills) || 0,
        trade_deaths: parseInt(csvRow?.trade_deaths) || 0,
        kast_t_side: parseFloat(csvRow?.kast_t_side) || 0,
        kast_ct_side: parseFloat(csvRow?.kast_ct_side) || 0,
        adr_t_side: parseFloat(csvRow?.adr_t_side) || 0,
        adr_ct_side: parseFloat(csvRow?.adr_ct_side) || 0,
        assisted_flashes: rawPlayer.assistedFlashes,
        total_util_dmg: parseInt(csvRow?.total_util_dmg) || 0,
        pistol_kills: parseInt(csvRow?.pistol_kills) || 0,
        victim_blind_kills: rawPlayer.victimBlindKills,
        first_kills: rawPlayer.firstKills,
        first_deaths: rawPlayer.firstDeaths,
        t_first_kills: parseInt(csvRow?.t_first_kills) || 0,
        ct_first_kills: parseInt(csvRow?.ct_first_kills) || 0,
        t_first_deaths: parseInt(csvRow?.t_first_deaths) || 0,
        ct_first_deaths: parseInt(csvRow?.ct_first_deaths) || 0,
        "2k": parseInt(csvRow?.["2k"]) || 0,
        "3k": parseInt(csvRow?.["3k"]) || 0,
        "4k": parseInt(csvRow?.["4k"]) || 0,
        "5k": parseInt(csvRow?.["5k"]) || 0,
        clutch_1v1_won: 0, // Not in current CSV
        clutch_1v2_won: 0, // Not in current CSV
        clutch_1v3_won: 0, // Not in current CSV
      };

      // Get role data from PostgreSQL
      const roleInfo = roleDataMap.get(rawPlayer.steamId);
      
      const playerWithPIV: PlayerWithPIV = {
        id: rawPlayer.steamId,
        name: rawPlayer.userName,
        team: rawPlayer.teamName,
        role: roleInfo?.tRole || (rawPlayer.role as PlayerRole) || PlayerRole.Support,
        tRole: roleInfo?.tRole as PlayerRole,
        ctRole: roleInfo?.ctRole as PlayerRole,
        secondaryRole: rawPlayer.secondaryRole as PlayerRole | undefined,
        isIGL: roleInfo?.igl || rawPlayer.isIGL || false,
        isMainAwper: rawPlayer.isMainAwper || false,
        
        // Live calculated values (NOT stored in database)
        piv: authenticPIV, // Use authentic PIV as primary
        authenticPIV: authenticPIV,
        ctSidePIV: ctSidePIV,
        tSidePIV: tSidePIV,
        
        kd: rawPlayer.kd,
        primaryMetric: this.getRoleSpecificOutlierStat(rawPlayer, roleInfo?.tRole || rawPlayer.role, csvRow),
        
        // Use extended data with correct CSV mapping
        rawStats: extendedData,
        metrics: this.convertToPlayerMetrics(rawPlayer),
      };
      
      playersWithPIV.push(playerWithPIV);
    }
    
    console.log(`📊 Calculated live PIV for ${playersWithPIV.length} players`);
    return playersWithPIV;
  }

  /**
   * Get role-specific outlier stat for display next to K/D Ratio
   */
  private getRoleSpecificOutlierStat(rawPlayer: any, role: string, csvRow: any): { name: string; value: number } {
    switch (role) {
      case 'IGL':
        return {
          name: "Trade Kill %",
          value: rawPlayer.kills > 0 ? ((parseInt(csvRow?.trade_kills) || 0) / rawPlayer.kills * 100) : 0
        };
      case 'AWP':
        return {
          name: "First Kill %",
          value: rawPlayer.kills > 0 ? ((parseInt(csvRow?.first_kills) || 0) / rawPlayer.kills * 100) : 0
        };
      case 'Spacetaker':
        return {
          name: "Entry Success",
          value: (parseInt(csvRow?.t_first_kills) || 0) / Math.max((parseInt(csvRow?.t_first_deaths) || 0), 1)
        };
      case 'Lurker':
        return {
          name: "Multi-Kill Rate",
          value: ((parseInt(csvRow?.["2k"]) || 0) + (parseInt(csvRow?.["3k"]) || 0) + (parseInt(csvRow?.["4k"]) || 0) + (parseInt(csvRow?.["5k"]) || 0)) / Math.max(rawPlayer.kills, 1) * 100
        };
      case 'Anchor':
        return {
          name: "Hold Success %",
          value: (parseInt(csvRow?.ct_first_kills) || 0) / Math.max((parseInt(csvRow?.ct_first_deaths) || 0), 1) * 100
        };
      case 'Support':
        return {
          name: "Utility Dmg/Rnd",
          value: (parseInt(csvRow?.total_util_dmg) || 0) / Math.max((rawPlayer.roundsPlayed || 30), 1)
        };
      default:
        return {
          name: "Authentic PIV",
          value: rawPlayer.authenticPIV || rawPlayer.piv || 0
        };
    }
  }

  /**
   * Calculate PIV live from raw data (NO database storage)
   */
  private calculateLivePIV(rawPlayer: any, side?: 'ct' | 't'): number {
    // Get role assignment from authentic Teams & Roles CSV
    const roleData = this.roleAssignments.get(rawPlayer.userName) || {};
    
    // Use T-side role by default, CT-side role for CT calculations
    const primaryRole = side === 'ct' ? roleData.ctRole : roleData.tRole;
    const secondaryRole = side === 'ct' ? roleData.tRole : roleData.ctRole;
    
    // Find corresponding CSV row for authentic data mapping
    const csvRow = this.csvData.find(row => row.user_name === rawPlayer.userName);
    
    if (!csvRow) {
      console.warn(`No CSV data found for player: ${rawPlayer.userName}`);
      return 0;
    }
    
    // Map CSV data to authentic metrics expected by PIV calculator
    const extendedData = {
      steamId: rawPlayer.steamId,
      userName: rawPlayer.userName,
      teamName: rawPlayer.teamName,
      kills: rawPlayer.kills,
      deaths: rawPlayer.deaths,
      assists: rawPlayer.assists,
      kd: rawPlayer.kd,
      
      // CRITICAL: Direct CSV field mapping for PIV calculation
      trade_kills: parseInt(csvRow.trade_kills) || 0,
      trade_deaths: parseInt(csvRow.trade_deaths) || 0,
      kast_t_side: parseFloat(csvRow.kast_t_side) || 0,
      kast_ct_side: parseFloat(csvRow.kast_ct_side) || 0,
      adr_t_side: parseFloat(csvRow.adr_t_side) || 0,
      adr_ct_side: parseFloat(csvRow.adr_ct_side) || 0,
      assisted_flashes: parseInt(csvRow.assisted_flashes) || 0,
      total_util_dmg: parseInt(csvRow.total_util_dmg) || 0,
      pistol_kills: parseInt(csvRow.pistol_kills) || 0,
      victim_blind_kills: parseInt(csvRow.victim_blind_kills) || 0,
      t_first_kills: parseInt(csvRow.t_first_kills) || 0,
      ct_first_kills: parseInt(csvRow.ct_first_kills) || 0,
      t_first_deaths: parseInt(csvRow.t_first_deaths) || 0,
      ct_first_deaths: parseInt(csvRow.ct_first_deaths) || 0,
      first_kills: parseInt(csvRow.first_kills) || 0,
      first_deaths: parseInt(csvRow.first_deaths) || 0,
      
      // Multi-kill data from CSV
      "2k": parseInt(csvRow?.["2k"]) || 0,
      "3k": parseInt(csvRow?.["3k"]) || 0,
      "4k": parseInt(csvRow?.["4k"]) || 0,
      "5k": parseInt(csvRow?.["5k"]) || 0,
      
      // Clutch data (if available in CSV)
      clutch_1v1_won: parseInt(csvRow?.clutch_1v1_won) || 0,
      clutch_1v2_won: parseInt(csvRow?.clutch_1v2_won) || 0,
      clutch_1v3_won: parseInt(csvRow?.clutch_1v3_won) || 0,
      
      // Basic stats  
      headshots: rawPlayer.headshots,
      role: primaryRole || 'Support', // Use authentic role from Teams & Roles CSV
      isIGL: roleData.isIGL || false,
      isMainAwper: roleData.isMainAwper || false,
    };
    
    // Use the correct role based on side calculation
    const role = (primaryRole as PlayerRole) || PlayerRole.Support;
    
    if (side) {
      return calculateSidePIV(extendedData, role, side);
    }
    
    let calculatedPIV = 0;
    
    try {
      calculatedPIV = calculateAuthenticPIV(extendedData, role, secondaryRole as PlayerRole);
    } catch (error) {
      console.log(`⚠️ PIV calculation failed for ${rawPlayer.userName}: ${error.message}`);
      // NO FALLBACK - Return 0 if authentic calculation fails
      calculatedPIV = 0;
    }
    
    // Ensure PIV is properly scaled (authentic PIV should already be 0-100)
    const finalPIV = Math.max(0, Math.min(100, calculatedPIV));
    
    if (finalPIV === 0 || finalPIV === 100) {
      console.log(`🔍 PIV Debug for ${rawPlayer.userName}: PIV=${finalPIV}, Raw CSV data: trade_kills=${csvRow?.trade_kills}, kast_t_side=${csvRow?.kast_t_side}, csvRow exists=${!!csvRow}`);
    }
    
    return finalPIV;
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
          const playerName = row['Player'];
          if (playerName) {
            roleMap.set(playerName, {
              role: row['T Role'] || row['CT Role'] || 'Support', // Use actual CSV column names
              team: row['Team'],
              isIGL: row['In-Game Leader?'] === 'Yes',
              isMainAwper: row['T Role'] === 'AWP' || row['CT Role'] === 'AWP'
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
      
      // Debug steam_id field
      if (!player.steam_id) {
        console.log(`⚠️ Missing steam_id for player: ${playerName}`, Object.keys(player).slice(0, 5));
        console.log(`First few values:`, Object.values(player).slice(0, 5));
      }
      
      return {
        steamId: player.steam_id,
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
        flashesThrown: parseInt(player.flahes_thrown) || 0,
        ctFlashesThrown: parseInt(player.ct_flahes_thrown) || 0,
        tFlashesThrown: parseInt(player.t_flahes_thrown) || 0,
        flashesThrownInPistolRound: parseInt(player.flahes_thrown_in_pistol_round) || 0,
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
        totalUtilityThrown: parseInt(player.total_util_thrown) || 0,
        
        // Role assignments only (NO calculated PIV/TIR)
        role: roleData.role || null,
        secondaryRole: null,
        isMainAwper: roleData.isMainAwper || false,
        isIGL: roleData.isIGL || false,
      };
    }).filter(player => player.steamId); // Filter out rows with missing steam_id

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

  /**
   * Helper to get role data by player name
   */
  private getRoleDataByName(playerName: string) {
    return this.roleAssignments.get(playerName);
  }
}

export const cleanDataLoader = new CleanDataLoader();