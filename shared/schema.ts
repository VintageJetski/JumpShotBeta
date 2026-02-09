import { pgTable, text, serial, integer, boolean, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Teams & Players Management Tables
export const managedTeams = pgTable("managed_teams", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  teamLogoUrl: text("team_logo_url"),
  primaryColor: text("primary_color"),
  secondaryColor: text("secondary_color"),
  foundedYear: integer("founded_year"),
  region: text("region"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const managedPlayers = pgTable("managed_players", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  team: text("team").notNull(), // Team name, not foreign key for flexibility
  steamId: text("steam_id"),
  tRole: text("t_role").notNull(), // T-side role
  ctRole: text("ct_role").notNull(), // CT-side role
  igl: boolean("igl").default(false).notNull(), // In-Game Leader
  isActive: boolean("is_active").default(true).notNull(),
  playerImageUrl: text("player_image_url"),
  countryCode: text("country_code"),
  age: integer("age"),
  price: integer("price"),
  contractEnd: text("contract_end"),
  specialistMaps: text("specialist_maps").array(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Clean raw player statistics - NO CALCULATED METRICS
export const playerStats = pgTable("player_stats", {
  id: serial("id").primaryKey(),
  steamId: text("steam_id"),
  userName: text("user_name").notNull(),
  teamName: text("team_clan_name").notNull(),
  kills: integer("kills").notNull(),
  headshots: integer("headshots").notNull(),
  wallbangKills: integer("wallbang_kills").notNull(),
  assistedFlashes: integer("assisted_flashes").notNull(),
  noScope: integer("no_scope").notNull(),
  throughSmoke: integer("through_smoke").notNull(),
  blindKills: integer("blind_kills").notNull(),
  victimBlindKills: integer("victim_blind_kills").notNull(),
  assists: integer("assists").notNull(),
  deaths: integer("deaths").notNull(),
  kd: real("kd").notNull(),
  totalRoundsWon: integer("total_rounds_won").notNull(),
  tRoundsWon: integer("t_rounds_won").notNull(),
  ctRoundsWon: integer("ct_rounds_won").notNull(),
  firstKills: integer("first_kills").notNull(),
  ctFirstKills: integer("ct_first_kills").notNull(),
  tFirstKills: integer("t_first_kills").notNull(),
  firstDeaths: integer("first_deaths").notNull(),
  ctFirstDeaths: integer("ct_first_deaths").notNull(),
  tFirstDeaths: integer("t_first_deaths").notNull(),
  flashesThrown: integer("flashes_thrown").notNull(),
  ctFlashesThrown: integer("ct_flashes_thrown").notNull(),
  tFlashesThrown: integer("t_flashes_thrown").notNull(),
  flashesThrownInPistolRound: integer("flashes_thrown_in_pistol_round").notNull(),
  heThrown: integer("he_thrown").notNull(),
  ctHeThrown: integer("ct_he_thrown").notNull(),
  tHeThrown: integer("t_he_thrown").notNull(),
  heThrownInPistolRound: integer("he_thrown_in_pistol_round").notNull(),
  infernosThrown: integer("infernos_thrown").notNull(),
  ctInfernosThrown: integer("ct_infernos_thrown").notNull(),
  tInfernosThrown: integer("t_infernos_thrown").notNull(),
  infernosThrownInPistolRound: integer("infernos_thrown_in_pistol_round").notNull(),
  smokesThrown: integer("smokes_thrown").notNull(),
  ctSmokesThrown: integer("ct_smokes_thrown").notNull(),
  tSmokesThrown: integer("t_smokes_thrown").notNull(),
  smokesThrownInPistolRound: integer("smokes_thrown_in_pistol_round").notNull(),
  totalUtilityThrown: integer("total_utility_thrown").notNull(),
  
  // Role assignments only (from CSV) - NO CALCULATED METRICS
  role: text("role"),
  secondaryRole: text("secondary_role"),
  isMainAwper: boolean("is_main_awper"),
  isIGL: boolean("is_igl"),
});

// REMOVED: PIV weightings tables violate "no stored metrics" rule
// All PIV calculations must be live with hardcoded weightings in calculation logic

// Player with calculated PIV metrics
export interface PlayerWithPIV {
  id: string;
  name: string;
  team: string;
  teamName?: string;       // Team name (alias for team)
  tRole: PlayerRole;       // T side role (from managed_players)
  ctRole: PlayerRole;      // CT side role (from managed_players)
  isIGL?: boolean;         // Is in-game leader
  isMainAwper?: boolean;   // Is the team's main AWPer
  piv: number;             // Player Impact Value (legacy)
  authenticPIV?: number;   // Authentic PIV using tournament data (0-100 scale)
  finalPIV?: number;       // Final calculated PIV (used in deficiency analysis)
  ctPIV?: number;          // CT side PIV (legacy)
  tPIV?: number;           // T side PIV (legacy)
  ctSidePIV?: number;      // CT side authentic PIV
  tSidePIV?: number;       // T side authentic PIV
  tIGLPIV?: number;        // T side IGL leadership PIV (only for IGLs)
  ctIGLPIV?: number;       // CT side IGL leadership PIV (only for IGLs)
  kd: number;
  clutchWins?: number;     // Total clutch rounds won (for deficiency analysis)
  clutchAttempts?: number; // Total clutch rounds attempted (for deficiency analysis)
  clutchByScenario?: {     // Clutch performance broken down by scenario
    '1v1': { wins: number; attempts: number; rate: number };
    '1v2': { wins: number; attempts: number; rate: number };
    '1v3': { wins: number; attempts: number; rate: number };
    '1v4+': { wins: number; attempts: number; rate: number };
  };
  primaryMetric: {
    name: string;
    value: number;
  };
  rawStats: PlayerRawStats;
  metrics: PlayerMetrics;
  ctMetrics?: PlayerMetrics; // CT side metrics
  tMetrics?: PlayerMetrics;  // T side metrics
  price?: number;    // Market value from managed_players
  age?: number;      // Player age
  countryCode?: string; // Country code (e.g., 'RU', 'FR', 'BA')
  contractEnd?: string; // Contract end date (e.g., '2026', '2027')
}

// Team with calculated TIR metrics
export interface TeamWithTIR {
  id: string;
  name: string;
  tir: number;
  sumPIV: number;
  synergy: number;
  avgPIV: number;
  topPlayer: {
    name: string;
    piv: number;
  };
  players: PlayerWithPIV[];
}

// Player role enum
export enum PlayerRole {
  IGL = "IGL",
  AWP = "AWP",
  Spacetaker = "Spacetaker",
  Lurker = "Lurker",
  Anchor = "Anchor",
  Support = "Support",
  Rotator = "Rotator"
}

export interface RoundData {
  roundNum: number;
  winner: 'ct' | 't';
  reason: string;
  bombPlant: boolean;
  bombSite: string;
  ctTeam: string;
  tTeam: string;
  winnerTeam: string;
  ctEquipValue: number;
  tEquipValue: number;
  ctLosingStreak: number;
  tLosingStreak: number;
  ctBuyType: string; // 'Full Buy', 'Eco', 'Semi-Buy', etc.
  tBuyType: string;
  firstAdvantage: 'ct' | 't'; // Which team got first 5v4 advantage
  demoFileName: string;
  fileId?: string;
  eventId?: string;
  map: string;
  start: string;
  freeze_end: string;
  end: string;
  bomb_plant?: string;
}

export interface TeamRoundMetrics {
  id: string;
  name: string;
  
  // Overall side performance
  overallCTWinRate: number; // Overall CT-side win rate across all maps
  overallTWinRate: number; // Overall T-side win rate across all maps
  ctRoundsPlayed: number; // Total CT rounds played
  tRoundsPlayed: number; // Total T rounds played
  
  // Economy metrics
  econEfficiencyRatio: number; // Results achieved relative to money spent
  forceRoundWinRate: number;
  ecoRoundWinRate: number;
  fullBuyWinRate: number;
  economicRecoveryIndex: number; // How quickly team recovers after eco rounds
  
  // Strategic metrics
  aPreference: number; // 0-1 value showing preference for A site
  bPreference: number;
  bombPlantRate: number; // % of T rounds with bomb plants
  postPlantWinRate: number;
  retakeSuccessRate: number; // % of CT rounds where bomb was planted but CT won
  
  // Momentum metrics
  pistolRoundWinRate: number;
  followUpRoundWinRate: number; // Win rate after winning pistol
  comebackFactor: number; // Ability to win after losing multiple rounds
  closingFactor: number; // Success rate in closing out advantages (e.g., 5v4)
  
  // Advantage conversion metrics
  advantage5v4Rate: number; // Win rate when team has 5v4 advantage
  disadvantage4v5Rate: number; // Win rate when team is at 4v5 disadvantage
  advantage5v4Rounds: number; // Total rounds with 5v4 advantage
  disadvantage4v5Rounds: number; // Total rounds at 4v5 disadvantage
  
  // Anti-eco/force metrics
  antiEcoWinRate: number;
  antiEcoRounds: number;
  antiForceWinRate: number;
  antiForceRounds: number;
  antiEcoForceOverall: number;
  
  // Streak & momentum metrics
  winAfterLossRate: number;
  winAfterLossRounds: number;
  winAfter2LossStreakRate: number;
  winAfter3PlusLossStreakRate: number;
  winAfter2LossStreakRounds: number;
  winAfter3PlusLossStreakRounds: number;
  winAfterWinRate: number;
  winAfterWinRounds: number;
  ecoAfterLossRate: number;
  ecoAfterLossRounds: number;
  
  // Map-specific metrics
  mapPerformance: {
    [mapName: string]: {
      ctWinRate: number;
      tWinRate: number;
      bombsitesPreference: {
        a: number;
        b: number;
      }
    }
  }
}

// Detailed metrics for each role
export interface RoleMetrics {
  // IGL metrics
  "Tactical Timeout Success": number;
  "Team Economy Preservation": number;
  "Kill Participation Index": number;
  "Opening Play Success Rate": number;
  "Utility Setup Optimization": number;
  "Site Hold Efficiency": number;
  "Rotation Efficiency Index": number;
  "Adaptive Defense Score": number;
  
  // AWPer metrics
  "Opening Pick Success Rate": number;
  "Multi Kill Conversion": number;
  "AWPer Flash Assistance": number;
  "Site Lockdown Rate": number;
  "Entry Denial Efficiency": number;
  "Angle Hold Success": number;
  "Retake Contribution Index": number;
  "Utility Punish Rate": number;
  
  // Spacetaker metrics
  "Opening Duel Success Rate": number;
  "Aggression Efficiency Index": number;
  "First Blood Impact": number;
  "Trade Conversion Rate": number;
  "Utility Entry Effectiveness": number;
  "Space Creation Index": number;
  
  // Lurker metrics
  "Zone Influence Stability": number;
  "Rotation Disruption Impact": number;
  "Flank Success Rate": number;
  "Information Gathering Efficiency": number;
  "Clutch Conversion Rate": number;
  "Delayed Timing Effectiveness": number;
  
  // Anchor metrics
  "Site Hold Success Rate": number;
  "Survival Rate Post-Engagement": number;
  "Multi-Kill Defense Ratio": number;
  "Opponent Entry Denial Rate": number;
  "Defensive Efficiency Rating": number;
  
  // Support metrics
  "Utility Setup Efficiency": number;
  "Support Flash Assist": number;
  "Bomb Plant Utility Coverage": number;
  "Post-Plant Aid Ratio": number;
  "Anti-Exec Utility Success": number;
  "Teammate Save Ratio": number;
  "Retake Utility Coordination": number;
}

// Raw stats extracted from CSV
export interface PlayerRawStats {
  steamId: string;
  userName: string;
  teamName: string;
  kills: number;
  headshots: number;
  wallbangKills: number;
  assistedFlashes: number;
  tAssistedFlashes?: number;  // T-side flash assists from kill_stats table
  ctAssistedFlashes?: number; // CT-side flash assists from kill_stats table
  noScope: number;
  throughSmoke: number;
  blindKills: number;
  victimBlindKills: number;
  assists: number;
  deaths: number;
  kd: number;
  totalRoundsWon: number;
  tRoundsWon: number;
  ctRoundsWon: number;
  firstKills: number;
  ctFirstKills: number;
  tFirstKills: number;
  firstDeaths: number;
  ctFirstDeaths: number;
  tFirstDeaths: number;
  flashesThrown: number;
  ctFlashesThrown: number;
  tFlashesThrown: number;
  flashesThrownInPistolRound: number;
  heThrown: number;
  ctHeThrown: number;
  tHeThrown: number;
  heThrownInPistolRound: number;
  infernosThrown: number;
  ctInfernosThrown: number;
  tInfernosThrown: number;
  infernosThrownInPistolRound: number;
  smokesThrown: number;
  ctSmokesThrown: number;
  tSmokesThrown: number;
  smokesThrownInPistolRound: number;
  totalUtilityThrown: number;
  
  // Additional properties for compatibility with calculation code
  adrTotal?: number;
  adrTSide?: number;
  adrCtSide?: number;
  kastTotal?: number;
  kastTSide?: number;
  kastCtSide?: number;
  multiKills?: number;
  tradeKills?: number;
  tradeDeaths?: number;
  awpKills?: number;
  pistolKills?: number;
  totalUtilDmg?: number;
  tTotalUtilDmg?: number;
  ctTotalUtilDmg?: number;
  utilityDamage?: number; // Alias for totalUtilDmg for compatibility
  "2k"?: number;
  "3k"?: number;
  "4k"?: number;
  "5k"?: number;
  clutchWins?: number;     // Clutch rounds won (for deficiency analysis)
  clutchAttempts?: number; // Clutch rounds attempted (for deficiency analysis)
}

// Player metrics for PIV calculation
export interface PlayerMetrics {
  role: PlayerRole;
  roleScores: {
    [role in PlayerRole]?: number;
  };
  topMetrics: {
    [role in PlayerRole]?: {
      metricName: string;
      value: number;
    }[];
  };
  roleMetrics: Partial<RoleMetrics>;
  rcs: {
    value: number;
    metrics: {
      [key: string]: number;
    };
  };
  icf: {
    value: number;
    sigma: number;
  };
  sc: {
    value: number;
    metric: string;
  };
  osm: number;
  piv: number;
  side?: 'CT' | 'T' | 'Overall'; // Indicates which side these metrics are for
}

// Type alias for compatibility with existing calculation code
export type AuthenticPlayerData = PlayerWithPIV;

// Teams table
export const teams = pgTable("teams", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  tir: real("tir"),
  sumPIV: real("sum_piv"),
  synergy: real("synergy"),
  avgPIV: real("avg_piv"),
  topPlayerName: text("top_player_name"),
  topPlayerPIV: real("top_player_piv"),
});

// ML Training Jobs table - for persistence across server restarts
export const mlTrainingJobs = pgTable("ml_training_jobs", {
  id: serial("id").primaryKey(),
  jobId: text("job_id").notNull().unique(),
  status: text("status").notNull(), // 'running', 'completed', 'failed', 'cancelled'
  progress: integer("progress").notNull().default(0),
  currentStep: text("current_step"),
  processedMatches: integer("processed_matches").notNull().default(0),
  totalMatches: integer("total_matches").notNull(),
  currentMatchIndex: integer("current_match_index").notNull().default(0),
  trainingExamples: text("training_examples"), // JSON serialized partial dataset
  eventFilter: text("event_filter").notNull(),
  forceRetrain: boolean("force_retrain").notNull().default(false),
  result: text("result"), // JSON serialized final result
  error: text("error"),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Insert schemas
export const insertPlayerStatsSchema = createInsertSchema(playerStats);
export type InsertPlayerStats = z.infer<typeof insertPlayerStatsSchema>;
export type PlayerStat = typeof playerStats.$inferSelect;

export const insertTeamSchema = createInsertSchema(teams);
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type Team = typeof teams.$inferSelect;

// Teams & Players Management Schema Types
export const insertManagedTeamSchema = createInsertSchema(managedTeams);
export const insertManagedPlayerSchema = createInsertSchema(managedPlayers);

export type InsertManagedTeam = z.infer<typeof insertManagedTeamSchema>;
export type InsertManagedPlayer = z.infer<typeof insertManagedPlayerSchema>;
export type ManagedTeam = typeof managedTeams.$inferSelect;
export type ManagedPlayer = typeof managedPlayers.$inferSelect;

export const insertMLTrainingJobSchema = createInsertSchema(mlTrainingJobs);
export type InsertMLTrainingJob = z.infer<typeof insertMLTrainingJobSchema>;
export type MLTrainingJob = typeof mlTrainingJobs.$inferSelect;

// Prediction Logs table - stores predictions for future validation and calibration analysis
export const predictionLogs = pgTable("prediction_logs", {
  id: serial("id").primaryKey(),
  matchId: text("match_id"), // HLTV/external match ID if available
  team1Name: text("team1_name").notNull(),
  team2Name: text("team2_name").notNull(),
  mapName: text("map_name"),
  matchDate: timestamp("match_date"), // Scheduled match date
  predictionDate: timestamp("prediction_date").defaultNow().notNull(), // When we made the prediction
  
  // Formula predictor results
  formulaTeam1Prob: real("formula_team1_prob"), // 0.0-1.0
  formulaTeam2Prob: real("formula_team2_prob"),
  formulaConfidence: real("formula_confidence"), // Confidence rating 0-100
  
  // ML predictor results
  mlTeam1Prob: real("ml_team1_prob"),
  mlTeam2Prob: real("ml_team2_prob"),
  
  // Confidence-shaped probabilities (capped for calibration)
  shapedTeam1Prob: real("shaped_team1_prob"),
  shapedTeam2Prob: real("shaped_team2_prob"),
  
  // Market odds for comparison (if available)
  marketTeam1Odds: real("market_team1_odds"),
  marketTeam2Odds: real("market_team2_odds"),
  
  // Actual outcome (filled in post-match)
  actualWinner: text("actual_winner"), // 'team1', 'team2', or null if not played yet
  team1Score: integer("team1_score"),
  team2Score: integer("team2_score"),
  verified: boolean("verified").default(false).notNull(), // True when outcome is recorded
  verifiedAt: timestamp("verified_at"),
  
  // Metadata
  eventName: text("event_name"),
  matchFormat: text("match_format"), // 'bo1', 'bo3', 'bo5'
  predictionSource: text("prediction_source").default('formula'), // 'formula', 'ml', or 'both'
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertPredictionLogSchema = createInsertSchema(predictionLogs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertPredictionLog = z.infer<typeof insertPredictionLogSchema>;
export type PredictionLog = typeof predictionLogs.$inferSelect;

