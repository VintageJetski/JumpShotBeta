// PIV Weighting System Types - Complete type definitions for the weighting management system

export interface PIVComponent {
  id: string;
  role?: string;
  side?: 't' | 'ct'; // Side-specific component (t-side or ct-side)
  component: 'RCS' | 'BasicScore' | 'ICF' | 'SC' | 'OSM';
  metricName: string;
  weight: number;
  baseline: number;
  description: string;
  csvDataSource?: string; // Which CSV field this pulls from
  calculationFormula?: string; // Mathematical formula for this metric
}

export interface PIVFormulaWeights {
  rcsWeight: number;        // RCS contribution (0.5 default) - DEPRECATED: Use roleSpecificWeights
  basicScoreWeight: number; // BasicScore contribution (0.5 default) - DEPRECATED: Use roleSpecificWeights  
  icfMultiplier: number;    // Impact Context Factor multiplier (1.0 default)
  scAdditive: number;       // Situational Context additive (0.0 default)
  osmMultiplier: number;    // Opponent Strength Modifier (1.0 default)
  
  // NEW: Role-specific RCS vs BasicScore weighting
  roleSpecificWeights?: {
    AWP: { rcsWeight: number; basicScoreWeight: number };
    Spacetaker: { rcsWeight: number; basicScoreWeight: number };
    Lurker: { rcsWeight: number; basicScoreWeight: number };
    Support: { rcsWeight: number; basicScoreWeight: number };
    Anchor: { rcsWeight: number; basicScoreWeight: number };
    Rotator: { rcsWeight: number; basicScoreWeight: number };
    IGL: { rcsWeight: number; basicScoreWeight: number };
  };
}

export interface PIVPresetConfig {
  id: string;
  name: string;
  description: string;
  formulaWeights: PIVFormulaWeights;
  componentOverrides: Partial<Record<string, { weight: number; baseline: number }>>;
  author?: string;
  dateCreated: string;
}

export interface PIVCalculationBreakdown {
  playerId: string;
  playerName: string;
  finalPIV: number;
  components: {
    rcs: {
      value: number;
      breakdown: Record<string, { raw: number; normalized: number; weighted: number }>;
    };
    basicScore: {
      value: number;
      breakdown: Record<string, { raw: number; normalized: number; weighted: number }>;
    };
    icf: {
      value: number;
      breakdown: Record<string, { raw: number; normalized: number; weighted: number }>;
    };
    sc: {
      value: number;
      breakdown: Record<string, { raw: number; normalized: number; weighted: number }>;
    };
    osm: {
      value: number;
      breakdown: Record<string, { raw: number; normalized: number; weighted: number }>;
    };
  };
  formula: string; // Mathematical representation
}

export interface WeightingSystemState {
  formulaWeights: PIVFormulaWeights;
  componentWeights: Record<string, PIVComponent>;
  activePreset: string | null;
  presets: PIVPresetConfig[];
  lastModified: string;
}

// Default preset configurations
export const DEFAULT_PRESETS: PIVPresetConfig[] = [
  {
    id: 'balanced',
    name: 'Balanced',
    description: 'Equal weight to role performance and fundamentals',
    formulaWeights: {
      rcsWeight: 0.5,
      basicScoreWeight: 0.5,
      icfMultiplier: 1.0,
      scAdditive: 0.0,
      osmMultiplier: 1.0
    },
    componentOverrides: {},
    dateCreated: new Date().toISOString()
  },
  {
    id: 'aggressive',
    name: 'Aggressive',
    description: 'Emphasizes multi-kills, entries, and high-impact plays',
    formulaWeights: {
      rcsWeight: 0.6,
      basicScoreWeight: 0.4,
      icfMultiplier: 1.2,
      scAdditive: 0.1,
      osmMultiplier: 1.0
    },
    componentOverrides: {
      'basic-adr': { weight: 0.5, baseline: 72 },
      'sc-multi-kill': { weight: 1.2, baseline: 0.15 },
      'spacetaker-rcs-entry': { weight: 0.5, baseline: 0.45 },
      'awp-rcs-opening': { weight: 0.5, baseline: 0.55 }
    },
    dateCreated: new Date().toISOString()
  },
  {
    id: 'defensive',
    name: 'Defensive',
    description: 'Values consistency, utility usage, and team support',
    formulaWeights: {
      rcsWeight: 0.4,
      basicScoreWeight: 0.6,
      icfMultiplier: 0.9,
      scAdditive: -0.05,
      osmMultiplier: 1.1
    },
    componentOverrides: {
      'basic-kast': { weight: 0.4, baseline: 0.72 },
      'support-rcs-utility': { weight: 0.4, baseline: 300 },
      'anchor-rcs-utility': { weight: 0.35, baseline: 200 },
      'support-rcs-trade': { weight: 0.3, baseline: 0.3 }
    },
    dateCreated: new Date().toISOString()
  },
  {
    id: 'clutch-focused',
    name: 'Clutch-Focused',
    description: 'Rewards clutch performance and high-pressure situations',
    formulaWeights: {
      rcsWeight: 0.45,
      basicScoreWeight: 0.35,
      icfMultiplier: 1.3,
      scAdditive: 0.2,
      osmMultiplier: 1.0
    },
    componentOverrides: {
      'sc-clutch-bonus': { weight: 1.5, baseline: 0.2 },
      'icf-clutch-situation': { weight: 0.35, baseline: 1.4 },
      'lurker-rcs-multi': { weight: 0.3, baseline: 0.25 },
      'awp-rcs-survival': { weight: 0.25, baseline: 0.65 }
    },
    dateCreated: new Date().toISOString()
  }
];

// CSV Data Source Mapping - Maps metrics to their authentic data sources
export const CSV_DATA_SOURCES = {
  // Player Stats CSV Fields
  'adr_t_side': 'adr_t_side',
  'adr_ct_side': 'adr_ct_side', 
  'kast_t_side': 'kast_t_side',
  'kast_ct_side': 'kast_ct_side',
  'kd': 'kd',
  'kills': 'kills',
  'deaths': 'deaths',
  'assists': 'assists',
  'trade_kills': 'trade_kills',
  'trade_deaths': 'trade_deaths',
  't_first_kills': 't_first_kills',
  'ct_first_kills': 'ct_first_kills',
  't_first_deaths': 't_first_deaths', 
  'ct_first_deaths': 'ct_first_deaths',
  'total_util_dmg': 'total_util_dmg',
  'assisted_flashes': 'assisted_flashes',
  'victim_blind_kills': 'victim_blind_kills',
  'pistol_kills': 'pistol_kills',
  '2k': '2k',
  '3k': '3k', 
  '4k': '4k',
  '5k': '5k',
  
  // Clutch CSV Fields
  'clutch_opponents': 'opponents_at_start',
  'clutch_kills': 'clutch_kills', 
  'clutch_outcome': 'clutch_outcome',
  'clutch_survived': 'clutcher_survived_round',
  
  // Round CSV Fields (for context)
  'round_type': 'round_type',
  'score_team1': 'score_team1',
  'score_team2': 'score_team2',
  'site_control': 'bomb_site'
};