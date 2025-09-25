import { 
  PlayerWithPIV, 
  TeamWithTIR, 
  PlayerRole,
  TeamRoundMetrics,
  ManagedPlayer
} from "@shared/schema";
import { XYZPlayerData, PositionalMetrics } from "./xyzDataParser";

// Storage interface for the application
export interface IStorage {
  // Player and team management
  getAllPlayers(): Promise<PlayerWithPIV[]>;
  getPlayerById(id: string): Promise<PlayerWithPIV | undefined>;
  getPlayersByRole(role: string): Promise<PlayerWithPIV[]>;
  
  getAllTeams(): Promise<TeamWithTIR[]>;
  getTeamByName(name: string): Promise<TeamWithTIR | undefined>;
  
  // Managed players (roster management)
  getManagedPlayers(): Promise<ManagedPlayer[]>;
  
  // Round data methods
  getTeamRoundMetrics(teamName: string): Promise<TeamRoundMetrics | undefined>;
  setTeamRoundMetrics(metrics: TeamRoundMetrics): Promise<void>;
  getProcessedRoundMetrics(): Promise<Map<string, TeamRoundMetrics>>;
  setProcessedRoundMetrics(metricsMap: Map<string, TeamRoundMetrics>): Promise<void>;
  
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
  private processedRoundMetricsCache: Map<string, TeamRoundMetrics>;
  private xyzDataCache: XYZPlayerData[];
  private positionalMetricsCache: PositionalMetrics[];

  constructor() {
    this.playersCache = new Map();
    this.teamsCache = new Map();
    this.roundMetricsCache = new Map();
    this.processedRoundMetricsCache = new Map();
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
    this.roundMetricsCache.set(metrics.name, metrics);
  }

  async getProcessedRoundMetrics(): Promise<Map<string, TeamRoundMetrics>> {
    return this.processedRoundMetricsCache;
  }

  async setProcessedRoundMetrics(metricsMap: Map<string, TeamRoundMetrics>): Promise<void> {
    this.processedRoundMetricsCache = metricsMap;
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

  // Get managed players from database
  async getManagedPlayers(): Promise<ManagedPlayer[]> {
    const { db } = await import('./db');
    const { managedPlayers } = await import('@shared/schema');
    
    try {
      const players = await db.select().from(managedPlayers);
      return players;
    } catch (error) {
      console.error('Error querying managed_players:', error);
      return [];
    }
  }

  // Initialize data by loading from CSV files
  async initializeData(): Promise<void> {
    // CLEAN ARCHITECTURE: No synthetic processing allowed
    console.log("MemoryStorage.initializeData() - Deprecated synthetic system, using cleanDataLoader instead");
    return;
  }
}

export const storage = new MemoryStorage();

// Getter function for storage instance
export function getStorage(): IStorage {
  return storage;
}