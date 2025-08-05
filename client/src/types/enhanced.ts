// Enhanced data types for frontend
export interface EnhancedPlayerData {
  id: string;
  name: string;
  team: string;
  role: string;
  secondaryRole?: string;
  authenticPIV: number;
  tSidePIV?: number;
  ctSidePIV?: number;
  tirContribution: number;
  authenticMetricsAvailable: boolean;
  rawStats: any;
  primaryMetric?: {
    name: string;
    value: number | string;
  };
}

export interface EnhancedTeamData {
  name: string;
  authenticTIR: number;
  tirScale100: number;
  avgPIV: number;
  sumPIV: number;
  topPlayer: {
    name: string;
    piv: number;
  };
  archetypeAnalysis: {
    archetype: string;
    synergyScore: number;
    roleDistribution: Record<string, number>;
    missingCriticalRoles: string[];
  };
  economicMetrics: {
    economicEfficiency: number;
    pistolRoundPerformance: number;
    fullBuyEffectiveness: number;
  };
}