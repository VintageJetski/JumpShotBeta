import { 
  PlayerWithPIV, 
  TeamWithTIR, 
  PlayerRole,
  TeamRoundMetrics,
  managedTeams,
  managedPlayers,
  ManagedTeam,
  ManagedPlayer,
  InsertManagedTeam,
  InsertManagedPlayer
} from "@shared/schema";
import { XYZPlayerData, PositionalMetrics } from "./xyzDataParser";
import { db } from "./db";
import { eq, sql } from "drizzle-orm";

// Storage interface for the application
export interface IStorage {
  // Player and team management
  getAllPlayers(): Promise<PlayerWithPIV[]>;
  getPlayerById(id: string): Promise<PlayerWithPIV | undefined>;
  getPlayersByRole(role: string): Promise<PlayerWithPIV[]>;
  
  getAllTeams(): Promise<TeamWithTIR[]>;
  getTeamByName(name: string): Promise<TeamWithTIR | undefined>;
  
  // Round data methods
  getTeamRoundMetrics(teamName: string): Promise<TeamRoundMetrics | undefined>;
  setTeamRoundMetrics(metrics: TeamRoundMetrics): Promise<void>;
  
  // Storage update methods
  setPlayers(players: PlayerWithPIV[]): Promise<void>;
  setTeams(teams: TeamWithTIR[]): Promise<void>;
  
  // XYZ Positional Data methods
  getXYZData(): Promise<XYZPlayerData[]>;
  getPositionalMetrics(): Promise<PositionalMetrics[]>;
  getPlayerXYZData(steamId: string): Promise<XYZPlayerData[]>;
  getRoundXYZData(roundNum: number): Promise<XYZPlayerData[]>;
  setXYZData(data: XYZPlayerData[]): Promise<void>;
  setPositionalMetrics(metrics: PositionalMetrics[]): Promise<void>;
  
  // Teams & Players Management (Processing Layer)
  getManagedTeams(): Promise<ManagedTeam[]>;
  getManagedPlayers(): Promise<ManagedPlayer[]>;
  getManagedPlayerByName(name: string): Promise<ManagedPlayer | undefined>;
  createManagedTeam(team: InsertManagedTeam): Promise<ManagedTeam>;
  createManagedPlayer(player: InsertManagedPlayer): Promise<ManagedPlayer>;
  updateManagedPlayer(id: number, updates: Partial<ManagedPlayer>): Promise<ManagedPlayer>;
  updateManagedPlayerByName(name: string, updates: Partial<ManagedPlayer>): Promise<ManagedPlayer>;
  initializeManagedPlayersFromCSV(): Promise<void>;
  
  // Data initialization
  initializeData(): Promise<void>;
}

/**
 * In-memory storage implementation that loads data from CSV files
 */
export class MemoryStorage implements IStorage {
  private playersCache: Map<string, PlayerWithPIV>;
  private teamsCache: Map<string, TeamWithTIR>;
  private roundMetricsCache: Map<string, TeamRoundMetrics>;
  private xyzDataCache: XYZPlayerData[];
  private positionalMetricsCache: PositionalMetrics[];

  constructor() {
    this.playersCache = new Map();
    this.teamsCache = new Map();
    this.roundMetricsCache = new Map();
    this.xyzDataCache = [];
    this.positionalMetricsCache = [];
  }

  async getAllPlayers(): Promise<PlayerWithPIV[]> {
    return Array.from(this.playersCache.values());
  }

  async getPlayerById(id: string): Promise<PlayerWithPIV | undefined> {
    return this.playersCache.get(id);
  }

  async getPlayersByRole(role: string): Promise<PlayerWithPIV[]> {
    const allPlayers = Array.from(this.playersCache.values());
    return allPlayers.filter(player => player.role === role);
  }

  async getAllTeams(): Promise<TeamWithTIR[]> {
    return Array.from(this.teamsCache.values());
  }

  async getTeamByName(name: string): Promise<TeamWithTIR | undefined> {
    return this.teamsCache.get(name);
  }

  async setPlayers(players: PlayerWithPIV[]): Promise<void> {
    this.playersCache.clear();
    players.forEach(player => {
      this.playersCache.set(player.id, player);
    });
  }

  async setTeams(teamsData: TeamWithTIR[]): Promise<void> {
    this.teamsCache.clear();
    teamsData.forEach(team => {
      this.teamsCache.set(team.name, team);
    });
  }

  async getTeamRoundMetrics(teamName: string): Promise<TeamRoundMetrics | undefined> {
    return this.roundMetricsCache.get(teamName);
  }

  async setTeamRoundMetrics(metrics: TeamRoundMetrics): Promise<void> {
    this.roundMetricsCache.set(metrics.team, metrics);
  }

  // XYZ Positional Data methods implementation
  async getXYZData(): Promise<XYZPlayerData[]> {
    return this.xyzDataCache;
  }

  async getPositionalMetrics(): Promise<PositionalMetrics[]> {
    return this.positionalMetricsCache;
  }

  async getPlayerXYZData(steamId: string): Promise<XYZPlayerData[]> {
    return this.xyzDataCache.filter(data => data.userSteamid === steamId);
  }

  async getRoundXYZData(roundNum: number): Promise<XYZPlayerData[]> {
    return this.xyzDataCache.filter(data => data.roundNum === roundNum);
  }

  async setXYZData(data: XYZPlayerData[]): Promise<void> {
    this.xyzDataCache = data;
  }

  async setPositionalMetrics(metrics: PositionalMetrics[]): Promise<void> {
    this.positionalMetricsCache = metrics;
  }

  // Initialize data by loading from CSV files
  async initializeData(): Promise<void> {
    // CLEAN ARCHITECTURE: No synthetic processing allowed
    console.log("MemoryStorage.initializeData() - Deprecated synthetic system, using cleanDataLoader instead");
    return;
  }
}

// Database storage implementation
export class DatabaseStorage implements IStorage {
  async getAllPlayers(): Promise<PlayerWithPIV[]> {
    // Implementation would involve complex joins with raw data for PIV calculations
    // For now, delegate to MemoryStorage for PIV calculations
    return memoryStorage.getAllPlayers();
  }

  async getPlayerById(id: string): Promise<PlayerWithPIV | undefined> {
    return memoryStorage.getPlayerById(id);
  }

  async getPlayersByRole(role: string): Promise<PlayerWithPIV[]> {
    return memoryStorage.getPlayersByRole(role);
  }

  async getAllTeams(): Promise<TeamWithTIR[]> {
    return memoryStorage.getAllTeams();
  }

  async getTeamByName(name: string): Promise<TeamWithTIR | undefined> {
    return memoryStorage.getTeamByName(name);
  }

  async getTeamRoundMetrics(teamName: string): Promise<TeamRoundMetrics | undefined> {
    return memoryStorage.getTeamRoundMetrics(teamName);
  }

  async setTeamRoundMetrics(metrics: TeamRoundMetrics): Promise<void> {
    return memoryStorage.setTeamRoundMetrics(metrics);
  }

  async setPlayers(players: PlayerWithPIV[]): Promise<void> {
    return memoryStorage.setPlayers(players);
  }

  async setTeams(teams: TeamWithTIR[]): Promise<void> {
    return memoryStorage.setTeams(teams);
  }

  async getXYZData(): Promise<XYZPlayerData[]> {
    return memoryStorage.getXYZData();
  }

  async getPositionalMetrics(): Promise<PositionalMetrics[]> {
    return memoryStorage.getPositionalMetrics();
  }

  async getPlayerXYZData(steamId: string): Promise<XYZPlayerData[]> {
    return memoryStorage.getPlayerXYZData(steamId);
  }

  async getRoundXYZData(roundNum: number): Promise<XYZPlayerData[]> {
    return memoryStorage.getRoundXYZData(roundNum);
  }

  async setXYZData(data: XYZPlayerData[]): Promise<void> {
    return memoryStorage.setXYZData(data);
  }

  async setPositionalMetrics(metrics: PositionalMetrics[]): Promise<void> {
    return memoryStorage.setPositionalMetrics(metrics);
  }

  // Teams & Players Management (Processing Layer) - Database Implementation
  async getManagedTeams(): Promise<ManagedTeam[]> {
    return await db.select().from(managedTeams);
  }

  async getManagedPlayers(): Promise<ManagedPlayer[]> {
    return await db.select().from(managedPlayers);
  }

  async getManagedPlayerByName(name: string): Promise<ManagedPlayer | undefined> {
    const [player] = await db.select().from(managedPlayers).where(eq(managedPlayers.name, name));
    return player || undefined;
  }

  async createManagedTeam(team: InsertManagedTeam): Promise<ManagedTeam> {
    const [newTeam] = await db.insert(managedTeams).values(team).returning();
    return newTeam;
  }

  async createManagedPlayer(player: InsertManagedPlayer): Promise<ManagedPlayer> {
    const [newPlayer] = await db.insert(managedPlayers).values({
      ...player,
      updatedAt: sql`now()`
    }).returning();
    return newPlayer;
  }

  async updateManagedPlayer(id: number, updates: Partial<ManagedPlayer>): Promise<ManagedPlayer> {
    const [updatedPlayer] = await db
      .update(managedPlayers)
      .set({ ...updates, updatedAt: sql`now()` })
      .where(eq(managedPlayers.id, id))
      .returning();
    return updatedPlayer;
  }

  async updateManagedPlayerByName(name: string, updates: Partial<ManagedPlayer>): Promise<ManagedPlayer> {
    const [updatedPlayer] = await db
      .update(managedPlayers)
      .set({ ...updates, updatedAt: sql`now()` })
      .where(eq(managedPlayers.name, name))
      .returning();
    return updatedPlayer;
  }

  async initializeManagedPlayersFromCSV(): Promise<void> {
    // One-time migration from CSV to database
    const fs = require('fs');
    const { parse } = require('csv-parse');
    const path = require('path');

    const csvPath = path.join(process.cwd(), 'attached_assets', 'CS2dkbasics - Teams and roles_1754400004221.csv');
    const playerStatsPath = path.join(process.cwd(), 'attached_assets', 'CS Data Points (IEM_Katowice_2025) - player_stats (IEM_Katowice_2025).csv');
    
    if (!fs.existsSync(csvPath)) return;

    // Load Steam ID mapping
    const steamIdMap = new Map<string, string>();
    if (fs.existsSync(playerStatsPath)) {
      const playerStatsContent = fs.readFileSync(playerStatsPath, 'utf8');
      const playerStatsRows = await new Promise<any[]>((resolve, reject) => {
        const results: any[] = [];
        const parser = parse(playerStatsContent, { 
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

      for (const statsRow of playerStatsRows) {
        if (statsRow.user_name && statsRow.steam_id) {
          steamIdMap.set(statsRow.user_name, statsRow.steam_id);
        }
      }
    }

    // Check if data already exists
    const existingTeams = await this.getManagedTeams();
    if (existingTeams.length > 0) {
      console.log('Managed teams already exist, skipping CSV migration');
      return;
    }

    const teamsMap = new Map<string, number>();
    const content = fs.readFileSync(csvPath, 'utf8');
    const rows = await new Promise<any[]>((resolve, reject) => {
      const results: any[] = [];
      const parser = parse(content, { 
        columns: true, 
        skip_empty_lines: true,
        trim: true
      });
      parser.on('data', (row) => results.push(row));
      parser.on('error', reject);
      parser.on('end', () => resolve(results));
    });

    // Create teams first
    const uniqueTeams = [...new Set(rows.map(row => row.Team).filter(Boolean))];
    for (const teamName of uniqueTeams) {
      if (teamName && teamName !== 'No Team') {
        const team = await this.createManagedTeam({ name: teamName });
        teamsMap.set(teamName, team.id);
      }
    }

    // Create "No Team" option
    const noTeam = await this.createManagedTeam({ name: 'No Team' });
    teamsMap.set('No Team', noTeam.id);

    // Create players
    for (const row of rows) {
      if (row.Player && row.Team) {
        const teamId = teamsMap.get(row.Team);
        if (teamId) {
          await this.createManagedPlayer({
            name: row.Player,
            steamId: steamIdMap.get(row.Player) || null,
            teamId: teamId,
            tRole: row['T Role'] || 'Support',
            ctRole: row['CT Role'] || 'Anchor',
            isIgl: row['In-Game Leader?'] === 'Yes',
            isActive: true
          });
        }
      }
    }

    console.log(`Migrated ${rows.length} players and ${uniqueTeams.length} teams from CSV to database`);
  }

  async initializeData(): Promise<void> {
    return memoryStorage.initializeData();
  }
}

const memoryStorage = new MemoryStorage();
export const storage = new DatabaseStorage();