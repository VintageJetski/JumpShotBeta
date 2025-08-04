import { pgTable, text, serial, integer, boolean, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Player statistics model from CSV
export const playerStats = pgTable("player_stats", {
  id: serial("id").primaryKey(),
  steamId: text("steam_id").notNull(),
  userName: text("user_name").notNull(),
  teamName: text("team_clan_name").notNull(),
  kills: integer("kills").notNull(),
  headshots: integer("headshots").notNull(),
  assistedFlashes: integer("assisted_flashes").notNull(),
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
  
  // Advanced combat metrics - previously unused
  wallbangKills: integer("wallbang_kills").notNull(),
  noScopeKills: integer("no_scope_kills").notNull(),
  throughSmokeKills: integer("through_smoke_kills").notNull(),
  airborneKills: integer("airborne_kills").notNull(),
  blindKills: integer("blind_kills").notNull(),
  victimBlindKills: integer("victim_blind_kills").notNull(),
  
  // Multi-kill data - previously unused
  twoK: integer("two_k").notNull(),
  threeK: integer("three_k").notNull(),
  fourK: integer("four_k").notNull(),
  fiveK: integer("five_k").notNull(),
  
  // Side-specific performance - previously unused
  adrCtSide: real("adr_ct_side").notNull(),
  adrTSide: real("adr_t_side").notNull(),
  kastCtSide: real("kast_ct_side").notNull(),
  kastTSide: real("kast_t_side").notNull(),
  
  // Utility impact - previously unused
  totalUtilityDamage: integer("total_utility_damage").notNull(),
  ctTotalUtilityDamage: integer("ct_total_utility_damage").notNull(),
  tTotalUtilityDamage: integer("t_total_utility_damage").notNull(),
  
  // Weapon-specific kills - previously unused
  awpKills: integer("awp_kills").notNull(),
  pistolKills: integer("pistol_kills").notNull(),
  
  // Economic metrics
  kdDiff: integer("kd_diff").notNull(),
  utilInPistolRound: integer("util_in_pistol_round").notNull(),
  
  // Calculated metrics
  role: text("role"),
  secondaryRole: text("secondary_role"),
  isMainAwper: boolean("is_main_awper"),
  isIGL: boolean("is_igl"),
  piv: real("piv"),
});

// Player with calculated PIV metrics
export interface PlayerWithPIV {
  id: string;
  name: string;
  team: string;
  role: PlayerRole;        // Primary role (determined from CT and T roles)
  secondaryRole?: PlayerRole; // Secondary role
  tRole?: PlayerRole;      // T side role
  ctRole?: PlayerRole;     // CT side role
  isIGL?: boolean;         // Is in-game leader
  isMainAwper?: boolean;   // Is the team's main AWPer
  piv: number;             // Player Impact Value
  ctPIV?: number;          // CT side PIV
  tPIV?: number;           // T side PIV
  kd: number;
  primaryMetric: {
    name: string;
    value: number;
  };
  rawStats: PlayerRawStats;
  metrics: PlayerMetrics;
  ctMetrics?: PlayerMetrics; // CT side metrics
  tMetrics?: PlayerMetrics;  // T side metrics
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
  reason: 'ct_killed' | 't_killed' | 'bomb_exploded' | 'bomb_defused';
  bombPlant: boolean;
  bombSite: 'bombsite_a' | 'bombsite_b' | 'not_planted';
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
  map: string; // Extracted from demo filename
  start: string;
  freeze_end: string;
  end: string;
  bomb_plant?: string;
}

export interface TeamRoundMetrics {
  id: string;
  name: string;
  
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
  
  // Advanced combat metrics - newly added
  noScopeKills: number;
  throughSmokeKills: number;
  airborneKills: number;
  
  // Multi-kill data - newly added
  twoK: number;
  threeK: number;
  fourK: number;
  fiveK: number;
  
  // Side-specific performance - newly added
  adrCtSide: number;
  adrTSide: number;
  kastCtSide: number;
  kastTSide: number;
  
  // Utility impact - newly added
  totalUtilityDamage: number;
  ctTotalUtilityDamage: number;
  tTotalUtilityDamage: number;
  
  // Weapon-specific kills - newly added
  awpKills: number;
  pistolKills: number;
  
  // Economic metrics - newly added
  kdDiff: number;
  utilInPistolRound: number;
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

// Insert schemas
export const insertPlayerStatsSchema = createInsertSchema(playerStats);
export type InsertPlayerStats = z.infer<typeof insertPlayerStatsSchema>;
export type PlayerStat = typeof playerStats.$inferSelect;

export const insertTeamSchema = createInsertSchema(teams);
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type Team = typeof teams.$inferSelect;


