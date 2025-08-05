import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';
import { PlayerRole } from '@shared/schema';
import { authenticPIVCalculator } from './authenticPIVCalculator';

export interface AuthenticPlayerStats {
  steamId: string;
  userName: string;
  teamName: string;
  kills: number;
  deaths: number;
  assists: number;
  kd: number;
  
  // Multi-kill data (AUTHENTIC from CSV)
  "2k": number;
  "3k": number; 
  "4k": number;
  "5k": number;
  
  // Side-specific data
  adr_t_side: number;
  adr_ct_side: number;
  kast_t_side: number;
  kast_ct_side: number;
  
  // Combat data
  trade_kills: number;
  trade_deaths: number;
  first_kills: number;
  first_deaths: number;
  t_first_kills: number;
  ct_first_kills: number;
  t_first_deaths: number;
  ct_first_deaths: number;
  
  // Utility
  total_util_dmg: number;
  pistol_kills: number;
  assisted_flashes: number;
  victim_blind_kills: number;
  
  // PIV calculations (live only)
  authenticPIV: number;
  ctSidePIV: number;
  tSidePIV: number;
}

export interface PlayerWithPIV {
  id: string;
  name: string;
  team: string;
  role: PlayerRole;
  tRole: PlayerRole | undefined;
  ctRole: PlayerRole | undefined;
  isIGL: boolean;
  isMainAwper: boolean;
  
  piv: number;
  authenticPIV: number;
  ctSidePIV: number;
  tSidePIV: number;
  kd: number;
  
  primaryMetric: { name: string; value: number };
  rawStats: AuthenticPlayerStats;
}

export class AuthenticDataLoader {
  private playerStatsData: AuthenticPlayerStats[] = [];
  private roleAssignments = new Map<string, { tRole: string; ctRole: string; igl: boolean }>();
  
  constructor() {
    this.loadAuthenticData();
  }

  private loadAuthenticData() {
    console.log('🔄 Loading AUTHENTIC data from new CSV files...');
    
    // Load player stats from the NEW authentic CSV
    const playerStatsPath = path.join(process.cwd(), 'attached_assets', 'CS Data Points - player_stats (IEM_Katowice_2025)_1754428200836.csv');
    const playerStatsContent = fs.readFileSync(playerStatsPath, 'utf-8');
    const playerRecords = parse(playerStatsContent, { 
      columns: true, 
      skip_empty_lines: true 
    });

    console.log(`📊 Loaded ${playerRecords.length} authentic player records`);

    // Parse authentic player stats with multi-kill data
    this.playerStatsData = playerRecords.map((record: any) => {
      const kills = parseInt(record.kills, 10) || 0;
      const deaths = parseInt(record.deaths, 10) || 0;
      
      return {
        steamId: record.steam_id,
        userName: record.user_name,
        teamName: record.team_clan_name,
        kills,
        deaths,
        assists: parseInt(record.assists, 10) || 0,
        kd: deaths > 0 ? kills / deaths : kills,
        
        // AUTHENTIC multi-kill data from CSV columns 52-55
        "2k": parseInt(record["2k"], 10) || 0,
        "3k": parseInt(record["3k"], 10) || 0,
        "4k": parseInt(record["4k"], 10) || 0,
        "5k": parseInt(record["5k"], 10) || 0,
        
        // Side-specific metrics
        adr_t_side: parseFloat(record.adr_t_side) || 0,
        adr_ct_side: parseFloat(record.adr_ct_side) || 0,
        kast_t_side: parseFloat(record.kast_t_side) || 0,
        kast_ct_side: parseFloat(record.kast_ct_side) || 0,
        
        // Combat metrics
        trade_kills: parseInt(record.trade_kills, 10) || 0,
        trade_deaths: parseInt(record.trade_deaths, 10) || 0,
        first_kills: parseInt(record.first_kills, 10) || 0,
        first_deaths: parseInt(record.first_deaths, 10) || 0,
        t_first_kills: parseInt(record.t_first_kills, 10) || 0,
        ct_first_kills: parseInt(record.ct_first_kills, 10) || 0,
        t_first_deaths: parseInt(record.t_first_deaths, 10) || 0,
        ct_first_deaths: parseInt(record.ct_first_deaths, 10) || 0,
        
        // Utility metrics
        total_util_dmg: parseInt(record.total_util_dmg, 10) || 0,
        pistol_kills: parseInt(record.pistol_kills, 10) || 0,
        assisted_flashes: parseInt(record.assisted_flashes, 10) || 0,
        victim_blind_kills: parseInt(record.victim_blind_kills, 10) || 0,
        
        // PIV placeholders (calculated live)
        authenticPIV: 0,
        ctSidePIV: 0,
        tSidePIV: 0,
      };
    });

    // Load role assignments from PostgreSQL teams data
    this.loadRoleAssignments();
    
    console.log('✅ Authentic data loading complete');
  }

  private async loadRoleAssignments() {
    try {
      const { db } = await import('./db');
      const { managedPlayers } = await import('@shared/schema');
      
      const roleData = await db.select().from(managedPlayers);
      
      for (const player of roleData) {
        this.roleAssignments.set(player.steamId, {
          tRole: player.tRole,
          ctRole: player.ctRole,
          igl: player.igl
        });
      }
      
      console.log(`🎯 Loaded ${this.roleAssignments.size} role assignments`);
    } catch (error) {
      console.warn('⚠️ Could not load role assignments from database:', error);
    }
  }

  /**
   * Get role-specific outlier stat using AUTHENTIC data
   */
  private getRoleSpecificOutlierStat(player: AuthenticPlayerStats, role: string): { name: string; value: number } {
    switch (role) {
      case 'IGL':
        return {
          name: "Trade Kill %",
          value: player.kills > 0 ? (player.trade_kills / player.kills * 100) : 0
        };
      case 'AWP':
        return {
          name: "First Kill %",
          value: player.kills > 0 ? (player.first_kills / player.kills * 100) : 0
        };
      case 'Spacetaker':
        return {
          name: "Entry Success",
          value: player.t_first_deaths > 0 ? (player.t_first_kills / player.t_first_deaths) : 0
        };
      case 'Lurker':
        return {
          name: "Multi-Kill Rate",
          value: player.kills > 0 ? ((player["2k"] + player["3k"] + player["4k"] + player["5k"]) / player.kills * 100) : 0
        };
      case 'Anchor':
        return {
          name: "Hold Success %", 
          value: player.ct_first_deaths > 0 ? (player.ct_first_kills / player.ct_first_deaths * 100) : 0
        };
      case 'Support':
        return {
          name: "Utility Dmg/Rnd",
          value: 30 > 0 ? (player.total_util_dmg / 30) : 0 // Assuming ~30 rounds average
        };
      default:
        return {
          name: "Authentic PIV",
          value: player.authenticPIV
        };
    }
  }

  /**
   * Calculate authentic PIV using real multi-kill data
   */
  private calculateAuthenticPIV(player: AuthenticPlayerStats, side?: 'ct' | 't'): number {
    const roleData = this.roleAssignments.get(player.steamId) || { tRole: 'Support', ctRole: 'Support', igl: false };
    
    // Use existing authentic PIV calculator with proper data structure
    const result = authenticPIVCalculator.calculatePIV(
      player,
      side === 'ct' ? roleData.ctRole : roleData.tRole,
      side
    );

    // Extract numeric PIV value if result is PIVComponents object
    return typeof result === 'number' ? result : result.finalPIV || 0;
  }

  /**
   * Get all players with live PIV calculations using AUTHENTIC data
   */
  async getPlayersWithAuthenticPIV(): Promise<PlayerWithPIV[]> {
    console.log('🔄 Calculating PIV for all players with AUTHENTIC multi-kill data...');
    
    const playersWithPIV: PlayerWithPIV[] = [];

    for (const player of this.playerStatsData) {
      // Calculate live PIV using authentic data
      const authenticPIV = this.calculateAuthenticPIV(player);
      const ctSidePIV = this.calculateAuthenticPIV(player, 'ct');
      const tSidePIV = this.calculateAuthenticPIV(player, 't');
      
      // Update player with calculated values
      player.authenticPIV = authenticPIV;
      player.ctSidePIV = ctSidePIV;
      player.tSidePIV = tSidePIV;

      // Get role info
      const roleInfo = this.roleAssignments.get(player.steamId);
      const primaryRole = (roleInfo?.tRole as PlayerRole) || PlayerRole.Support;

      const playerWithPIV: PlayerWithPIV = {
        id: player.steamId,
        name: player.userName,
        team: player.teamName,
        role: primaryRole,
        tRole: roleInfo?.tRole as PlayerRole,
        ctRole: roleInfo?.ctRole as PlayerRole,
        isIGL: roleInfo?.igl || false,
        isMainAwper: false, // TODO: Derive from AWP kills if needed
        
        piv: authenticPIV,
        authenticPIV,
        ctSidePIV,
        tSidePIV,
        kd: player.kd,
        
        primaryMetric: this.getRoleSpecificOutlierStat(player, roleInfo?.tRole || 'Support'),
        rawStats: player,
      };
      
      playersWithPIV.push(playerWithPIV);
    }

    console.log(`📊 Calculated authentic PIV for ${playersWithPIV.length} players`);
    return playersWithPIV;
  }

  /**
   * Get specific player by name
   */
  async getPlayer(name: string): Promise<PlayerWithPIV | undefined> {
    const allPlayers = await this.getPlayersWithAuthenticPIV();
    return allPlayers.find(p => p.name.toLowerCase() === name.toLowerCase());
  }

  /**
   * Get players by team
   */
  async getPlayersByTeam(teamName: string): Promise<PlayerWithPIV[]> {
    const allPlayers = await this.getPlayersWithAuthenticPIV();
    return allPlayers.filter(p => p.team.toLowerCase() === teamName.toLowerCase());
  }

  /**
   * Verify authentic multi-kill data integrity
   */
  verifyMultiKillData(): void {
    console.log('🔍 Verifying authentic multi-kill data integrity...');
    
    let playersWithMultiKills = 0;
    let totalMultiKills = 0;
    
    for (const player of this.playerStatsData) {
      const multiKills = player["2k"] + player["3k"] + player["4k"] + player["5k"];
      if (multiKills > 0) {
        playersWithMultiKills++;
        totalMultiKills += multiKills;
        console.log(`✅ ${player.userName}: 2k=${player["2k"]}, 3k=${player["3k"]}, 4k=${player["4k"]}, 5k=${player["5k"]}`);
      }
    }
    
    console.log(`📈 Multi-kill data verification: ${playersWithMultiKills}/${this.playerStatsData.length} players have multi-kills (total: ${totalMultiKills})`);
  }

  /**
   * Analyze CSV data structure for any unexplored data points
   */
  analyzeDataStructure(): void {
    console.log('🔍 Analyzing CSV data structure for unexplored data points...');
    
    if (this.playerStatsData.length > 0) {
      const samplePlayer = this.playerStatsData[0];
      console.log('📊 Available data fields:');
      Object.keys(samplePlayer).forEach(key => {
        console.log(`  - ${key}: ${typeof samplePlayer[key as keyof AuthenticPlayerStats]}`);
      });
    }
  }
}

// Export singleton instance
export const authenticDataLoader = new AuthenticDataLoader();