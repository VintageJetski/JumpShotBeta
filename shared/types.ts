// Re-export authoritative types from schema.ts
// Enums need value exports (runtime usage)
export { PlayerRole } from './schema';

// Interfaces need type-only exports (compile-time only)  
export type { 
  PlayerWithPIV, 
  PlayerMetrics, 
  PlayerRawStats,
  TeamWithTIR,
  AuthenticPlayerData
} from './schema';

// Legacy UI utility interfaces (kept for compatibility)
export interface ICFMetric {
  value: number;
  sigma?: number;
}

export interface SCMetric {
  value: number;
  metric?: string;
}

// Round and Team metrics interfaces (kept separate as they're UI-specific)
export interface RoundData {
  roundNumber: number;
  teamWon: string;
  winMethod: string;
  ctTeam: string;
  tTeam: string;
  ctBuyType: string;
  tBuyType: string;
  ctPlayers: string[];
  tPlayers: string[];
  map: string;
  demoName: string;
}

export interface TeamRoundMetrics {
  teamName: string;
  economyMetrics: {
    pistolRoundWinRate: number;
    forceRoundWinRate: number;
    ecoRoundWinRate: number;
    fullBuyEfficiency: number;
    // Extended metrics for visualization
    semiEcoWinRate?: number;
    forceBuyWinRate?: number;
    fullBuyWinRate?: number;
  };
  strategicMetrics: {
    tacticalTimeoutConversion: number;
    adaptationRating: number;
    mapControlPerformance: Record<string, number>;
    // Extended metrics for visualization
    tSideWinRate?: number;
    ctSideWinRate?: number;
    aSiteWinRate?: number;
    bSiteWinRate?: number;
    postTimeoutWinRate?: number;
  };
  momentumMetrics: {
    comebackFactor: number;
    roundStreakValue: number;
    closeRoundWinRate: number;
  };
  mapPerformance: Record<string, {
    ctWinRate: number;
    tWinRate: number;
    overallWinRate: number;
    preferredBombsite: string;
  }>;
  roundsPlayed?: number; // Added missing property
}