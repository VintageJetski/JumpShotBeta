import { storage } from "./storage";
import { enhancePlayerAnalytics, enhanceTeamAnalytics, EnhancedPlayerData, EnhancedTeamData } from "./enhancedAnalytics";
import { migratePlayersToDatabase, migrateTeamsToDatabase } from "./databaseMigrator";

/**
 * Enhanced Data Loader with Authentic Algorithms
 * Integrates new PIV/TIR calculations with existing data pipeline
 */

export class EnhancedDataLoader {
  private enhancedPlayers: EnhancedPlayerData[] = [];
  private enhancedTeams: EnhancedTeamData[] = [];
  private isInitialized = false;

  /**
   * Initialize enhanced analytics with authentic calculations
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      console.log("Enhanced analytics already initialized");
      return;
    }

    console.log("🚀 Initializing enhanced analytics with authentic algorithms...");

    try {
      // Step 1: Load existing data from memory storage
      await storage.initializeData();
      const existingPlayers = await storage.getAllPlayers();
      const existingTeams = await storage.getAllTeams();

      console.log(`📊 Loaded ${existingPlayers.length} players and ${existingTeams.length} teams`);

      // Step 2: Load extended authentic data (if available)
      const extendedStatsMap = await this.loadExtendedStatsMap();
      
      // Step 3: Enhance player analytics with authentic PIV calculations
      this.enhancedPlayers = enhancePlayerAnalytics(existingPlayers, extendedStatsMap);
      
      // Step 4: Enhance team analytics with authentic TIR calculations
      this.enhancedTeams = enhanceTeamAnalytics(existingTeams, this.enhancedPlayers);

      // Step 5: Migrate enhanced data to database
      await this.migrateEnhancedDataToDatabase();

      this.isInitialized = true;
      console.log("✅ Enhanced analytics initialization complete");
      
      // Log enhancement results
      const authenticCount = this.enhancedPlayers.filter(p => p.authenticMetricsAvailable).length;
      console.log(`🎯 Authentic metrics available for ${authenticCount}/${this.enhancedPlayers.length} players`);
      
      const avgTIR = this.enhancedTeams.reduce((sum, t) => sum + t.tirScale100, 0) / this.enhancedTeams.length;
      console.log(`📈 Average team TIR: ${avgTIR.toFixed(1)}/100`);

    } catch (error) {
      console.error("❌ Failed to initialize enhanced analytics:", error);
      throw error;
    }
  }

  /**
   * Get enhanced players data
   */
  getEnhancedPlayers(): EnhancedPlayerData[] {
    return this.enhancedPlayers;
  }

  /**
   * Get enhanced teams data
   */
  getEnhancedTeams(): EnhancedTeamData[] {
    return this.enhancedTeams;
  }

  /**
   * Get enhanced player by ID
   */
  getEnhancedPlayerById(id: string): EnhancedPlayerData | undefined {
    return this.enhancedPlayers.find(p => p.id === id);
  }

  /**
   * Get enhanced team by name
   */
  getEnhancedTeamByName(name: string): EnhancedTeamData | undefined {
    return this.enhancedTeams.find(t => t.name === name);
  }

  /**
   * Load extended stats for authentic calculations
   * This will be enhanced when CSV is replaced with database
   */
  private async loadExtendedStatsMap(): Promise<Map<string, any> | undefined> {
    try {
      // For now, return undefined - authentic metrics will be added when CSV data is enhanced
      // TODO: Load authentic metrics from enhanced CSV or database
      console.log("⚠️  Extended authentic metrics not yet available - using fallback calculations");
      return undefined;
    } catch (error) {
      console.warn("Could not load extended stats:", error);
      return undefined;
    }
  }

  /**
   * Migrate enhanced data to database
   */
  private async migrateEnhancedDataToDatabase(): Promise<void> {
    try {
      // Convert enhanced players to database format
      const playerData = this.enhancedPlayers.map(player => ({
        ...player.rawStats, // Include all raw stats first
        steamId: player.id, // Override with correct values
        userName: player.name,
        teamName: player.team,
        role: player.role,
        piv: player.authenticPIV
      }));

      // Convert enhanced teams to database format
      const teamData = this.enhancedTeams.map(team => ({
        name: team.name,
        tir: team.tirScale100,
        sumPIV: team.sumPIV,
        synergy: team.synergy,
        avgPIV: team.avgPIV,
        topPlayerName: team.topPlayer.name,
        topPlayerPIV: team.topPlayer.piv
      }));

      // Migrate to database
      await migratePlayersToDatabase(playerData);
      await migrateTeamsToDatabase(teamData);

      console.log("📦 Enhanced data successfully migrated to database");
    } catch (error) {
      console.warn("Database migration failed, continuing with memory storage:", error);
    }
  }

  /**
   * Refresh enhanced analytics (useful for live updates)
   */
  async refresh(): Promise<void> {
    console.log("🔄 Refreshing enhanced analytics...");
    this.isInitialized = false;
    await this.initialize();
  }

  /**
   * Get analytics summary
   */
  getAnalyticsSummary(): {
    totalPlayers: number;
    totalTeams: number;
    authenticMetricsCount: number;
    averagePIV: number;
    averageTIR: number;
    topTeam: { name: string; tir: number };
    topPlayer: { name: string; piv: number };
  } {
    const authenticCount = this.enhancedPlayers.filter(p => p.authenticMetricsAvailable).length;
    const avgPIV = this.enhancedPlayers.reduce((sum, p) => sum + p.authenticPIV, 0) / this.enhancedPlayers.length;
    const avgTIR = this.enhancedTeams.reduce((sum, t) => sum + t.tirScale100, 0) / this.enhancedTeams.length;
    
    const topTeam = this.enhancedTeams.reduce((top, team) => 
      team.tirScale100 > top.tirScale100 ? team : top
    );
    
    const topPlayer = this.enhancedPlayers.reduce((top, player) => 
      player.authenticPIV > top.authenticPIV ? player : top
    );

    return {
      totalPlayers: this.enhancedPlayers.length,
      totalTeams: this.enhancedTeams.length,
      authenticMetricsCount: authenticCount,
      averagePIV: Math.round(avgPIV * 100) / 100,
      averageTIR: Math.round(avgTIR * 100) / 100,
      topTeam: { name: topTeam.name, tir: Math.round(topTeam.tirScale100) },
      topPlayer: { name: topPlayer.name, piv: Math.round(topPlayer.authenticPIV * 100) / 100 }
    };
  }
}

// Export singleton instance
export const enhancedDataLoader = new EnhancedDataLoader();