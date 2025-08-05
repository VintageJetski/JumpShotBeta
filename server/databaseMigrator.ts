import { db } from "./db";
import { playerStats, teams, PlayerStat, Team } from "@shared/schema";
import { eq } from "drizzle-orm";

/**
 * Database Migration System
 * Prepares for complete CSV replacement with PostgreSQL
 */

export interface MigrationData {
  players: any[]; // Raw player data from CSV
  rounds: any[];  // Round data
  roles: Map<string, any>; // Role assignments
}

/**
 * Migrate player data from CSV to database
 */
export async function migratePlayersToDatabase(rawPlayerData: any[]): Promise<void> {
  console.log(`Starting migration of ${rawPlayerData.length} players to database...`);
  
  try {
    // Batch insert players
    const playersToInsert = rawPlayerData.map(player => ({
      steamId: player.steamId || player.user_steamid,
      userName: player.userName || player.user_name,
      teamName: player.teamName || player.team_clan_name,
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
      totalUtilityThrown: parseInt(player.total_utility_thrown) || 0
    }));

    // Clear existing data
    await db.delete(playerStats);
    
    // Insert in batches of 50
    const batchSize = 50;
    for (let i = 0; i < playersToInsert.length; i += batchSize) {
      const batch = playersToInsert.slice(i, i + batchSize);
      await db.insert(playerStats).values(batch);
      console.log(`Inserted batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(playersToInsert.length/batchSize)}`);
    }

    console.log(`✅ Successfully migrated ${playersToInsert.length} players to database`);
  } catch (error) {
    console.error("❌ Failed to migrate players to database:", error);
    throw error;
  }
}

/**
 * Migrate team data to database
 */
export async function migrateTeamsToDatabase(teamsData: any[]): Promise<void> {
  console.log(`Starting migration of ${teamsData.length} teams to database...`);
  
  try {
    const teamsToInsert = teamsData.map(team => ({
      name: team.name,
      tir: team.tir || 0,
      sumPIV: team.sumPIV || 0,
      synergy: team.synergy || 0,
      avgPIV: team.avgPIV || 0,
      topPlayerName: team.topPlayer?.name || '',
      topPlayerPIV: team.topPlayer?.piv || 0
    }));

    // Clear existing teams
    await db.delete(teams);
    
    // Insert teams
    await db.insert(teams).values(teamsToInsert);
    
    console.log(`✅ Successfully migrated ${teamsToInsert.length} teams to database`);
  } catch (error) {
    console.error("❌ Failed to migrate teams to database:", error);
    throw error;
  }
}

/**
 * Get all players from database
 */
export async function getPlayersFromDatabase(): Promise<PlayerStat[]> {
  try {
    const players = await db.select().from(playerStats);
    return players;
  } catch (error) {
    console.error("Failed to get players from database:", error);
    throw error;
  }
}

/**
 * Get all teams from database
 */
export async function getTeamsFromDatabase(): Promise<Team[]> {
  try {
    const teamsData = await db.select().from(teams);
    return teamsData;
  } catch (error) {
    console.error("Failed to get teams from database:", error);
    throw error;
  }
}

/**
 * Update player PIV in database
 */
export async function updatePlayerPIV(steamId: string, piv: number, role?: string): Promise<void> {
  try {
    await db
      .update(playerStats)
      .set({ piv, role })
      .where(eq(playerStats.steamId, steamId));
  } catch (error) {
    console.error(`Failed to update PIV for player ${steamId}:`, error);
    throw error;
  }
}

/**
 * Update team TIR in database
 */
export async function updateTeamTIR(teamName: string, tirData: {
  tir: number;
  sumPIV: number;
  synergy: number;
  avgPIV: number;
  topPlayerName: string;
  topPlayerPIV: number;
}): Promise<void> {
  try {
    await db
      .update(teams)
      .set(tirData)
      .where(eq(teams.name, teamName));
  } catch (error) {
    console.error(`Failed to update TIR for team ${teamName}:`, error);
    throw error;
  }
}

/**
 * Initialize database with sample data (for testing)
 */
export async function initializeDatabaseWithSampleData(): Promise<void> {
  console.log("Initializing database with sample data for testing...");
  
  try {
    // Load existing CSV data and migrate to database
    const { loadNewPlayerStats } = await import("./newDataParser");
    const { loadPlayerRoles } = await import("./roleParser");
    
    const rawStats = await loadNewPlayerStats();
    const roleMap = await loadPlayerRoles();
    
    // Migrate to database
    await migratePlayersToDatabase(rawStats);
    
    console.log("✅ Database initialized with sample data");
  } catch (error) {
    console.error("❌ Failed to initialize database:", error);
    throw error;
  }
}

/**
 * Check database health and connectivity
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    // Simple query to test connection
    const result = await db.select().from(playerStats).limit(1);
    console.log("✅ Database connection healthy");
    return true;
  } catch (error) {
    console.error("❌ Database connection failed:", error);
    return false;
  }
}