// PIV Formula: ((RCS × 0.5 + BasicScore × 0.5) × ICF + SC) × OSM
// Complete PIV weighting system with all formula components

import { PIVComponent } from './pivWeightingTypes';

// Core PIV Formula Weightings
export const pivFormulaWeights = {
  rcsWeight: 0.5,        // RCS contribution to core calculation
  basicScoreWeight: 0.5, // BasicScore contribution to core calculation
  icfMultiplier: 1,    // Impact Context Factor multiplier
  scAdditive: 0,       // Situational Context additive
  osmMultiplier: 1     // Opponent Strength Modifier multiplier
};

// Role-specific weights - dynamically loaded from saved user data
export let roleSpecificWeights: any = {
  "AWP": {
    "rcsWeight": 0.25,
    "basicScoreWeight": 0.75
  },
  "Spacetaker": {
    "rcsWeight": 0.3,
    "basicScoreWeight": 0.7
  },
  "Lurker": {
    "rcsWeight": 0.25,
    "basicScoreWeight": 0.75
  },
  "Support": {
    "rcsWeight": 0.25,
    "basicScoreWeight": 0.75
  },
  "Anchor": {
    "rcsWeight": 0.15,
    "basicScoreWeight": 0.85
  },
  "Rotator": {
    "rcsWeight": 0.3,
    "basicScoreWeight": 0.7
  },
  "IGL": {
    "rcsWeight": 0.75,
    "basicScoreWeight": 0.25
  }
}; // Will be set by file save/load system

// Role Context Situational (RCS) Components - Role-specific performance metrics
export const rcsComponents: PIVComponent[] = [
  // Support RCS Components - T-Side Only
  { id: 'support-rcs-utility', role: 'Support', component: 'RCS', metricName: 'Utility Damage Impact', weight: 0.17711864406779662, baseline: 400, description: 't_total_util_dmg / baseline', csvDataSource: 't_total_util_dmg', side: 't' },
  { id: 'support-rcs-flash-assist', role: 'Support', component: 'RCS', metricName: 'Flash Assist Efficiency', weight: 0.4347457627118644, baseline: 0.15, description: 'assisted_flashes / t_flashes_thrown', csvDataSource: 'assisted_flashes, t_flashes_thrown', side: 't' },
  { id: 'support-rcs-trade-support', role: 'Support', component: 'RCS', metricName: 'Trade Support Generation', weight: 0.33813559322033904, baseline: 0.3, description: 'trade_kills / kills', csvDataSource: 'trade_kills, kills', side: 't' },
  { id: 'support-rcs-kast', role: 'Support', component: 'RCS', metricName: 'KAST Support Foundation', weight: 0.05, baseline: 0.7, description: 'kast_t_side baseline', csvDataSource: 'kast_t_side', side: 't' },

  // AWP RCS Components - T-Side (CORRECTED to match PIV Framework)
  { id: 'awp-t-adr-sniper', role: 'AWP', component: 'RCS', metricName: 'ADR Sniper Performance', weight: 0.1263888888888889, baseline: 60, description: 'adr_t_side / 85 (high baseline for AWP)', csvDataSource: 'adr_t_side', side: 't' },
  { id: 'awp-t-opening-pick', role: 'AWP', component: 'RCS', metricName: 'Opening Pick Success', weight: 0.3, baseline: 0.5, description: 't_first_kills / (t_first_kills + t_first_deaths)', csvDataSource: 't_first_kills, t_first_deaths', side: 't' },
  { id: 'awp-t-multi-context', role: 'AWP', component: 'RCS', metricName: 'Multi-kill Context', weight: 0.1263888888888889, baseline: 0.1, description: '2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6', csvDataSource: '2k, 3k, 4k, 5k', side: 't' },
  { id: 'awp-t-trade-avoidance', role: 'AWP', component: 'RCS', metricName: 'Trade Avoidance', weight: 0.1263888888888889, baseline: 0.7, description: '1 - (trade_deaths / deaths)', csvDataSource: 'trade_deaths, deaths', side: 't' },
  { id: 'awp-t-economic-efficiency', role: 'AWP', component: 'RCS', metricName: 'Economic Efficiency', weight: 0.32083333333333325, baseline: 0.7, description: 'kast_t_side (position preservation)', csvDataSource: 'kast_t_side', side: 't' },
  
  // AWP RCS Components - CT-Side (CORRECTED to match PIV Framework)
  { id: 'awp-ct-adr-impact', role: 'AWP', component: 'RCS', metricName: 'ADR Impact Baseline', weight: 0.15, baseline: 75, description: 'adr_ct_side / 75 (defensive positioning)', csvDataSource: 'adr_ct_side', side: 'ct' },
  { id: 'awp-ct-entry-denial', role: 'AWP', component: 'RCS', metricName: 'Entry Denial Rate', weight: 0.46896551724137936, baseline: 0.2, description: 'ct_first_kills / (ct_first_kills + ct_first_deaths)', csvDataSource: 'ct_first_kills, ct_first_deaths', side: 'ct' },
  { id: 'awp-ct-multi-defense', role: 'AWP', component: 'RCS', metricName: 'Multi-kill Defense', weight: 0.18918495297805643, baseline: 0.1, description: '2k × 1.2 + 3k × 1.6 + 4k × 2.0 + 5k × 2.4', csvDataSource: '2k, 3k, 4k, 5k', side: 'ct' },
  { id: 'awp-ct-anti-trade', role: 'AWP', component: 'RCS', metricName: 'Anti-Trade Positioning', weight: 0.0959247648902821, baseline: 0.7, description: '1 - (trade_deaths / deaths)', csvDataSource: 'trade_deaths, deaths', side: 'ct' },
  { id: 'awp-ct-kast-consistency', role: 'AWP', component: 'RCS', metricName: 'KAST Consistency', weight: 0.0959247648902821, baseline: 0.7, description: 'kast_ct_side (foundation metric)', csvDataSource: 'kast_ct_side', side: 'ct' },

  // Spacetaker RCS Components - T-Side Only
  { id: 'spacetaker-rcs-adr', role: 'Spacetaker', component: 'RCS', metricName: 'T-Side ADR', weight: 0.11297468354430378, baseline: 80, description: 'adr_t_side / baseline', csvDataSource: 'adr_t_side', side: 't' },
  { id: 'spacetaker-rcs-entry', role: 'Spacetaker', component: 'RCS', metricName: 'Entry Success', weight: 0.65, baseline: 0.5, description: 't_first_kills / (t_first_kills + t_first_deaths)', csvDataSource: 't_first_kills, t_first_deaths', side: 't' },
  { id: 'spacetaker-rcs-multi', role: 'Spacetaker', component: 'RCS', metricName: 'Multi-kill Context', weight: 0.15063291139240503, baseline: 0.15, description: 'Multi-kill with Spacetaker multipliers', csvDataSource: '2k, 3k, 4k, 5k', side: 't' },
  { id: 'spacetaker-rcs-kast', role: 'Spacetaker', component: 'RCS', metricName: 'KAST T-Side', weight: 0.08639240506329114, baseline: 0.7, description: 'kast_t_side baseline', csvDataSource: 'kast_t_side', side: 't' },

  // Lurker RCS Components - T-Side Only
  { id: 'lurker-rcs-adr', role: 'Lurker', component: 'RCS', metricName: 'T-Side ADR', weight: 0.2925549915397631, baseline: 75, description: 'adr_t_side / baseline', csvDataSource: 'adr_t_side', side: 't' },
  { id: 'lurker-rcs-multi-rate', role: 'Lurker', component: 'RCS', metricName: 'Multi-kill Rate', weight: 0.35177664974619294, baseline: 0.2, description: 'Multi-kill with Lurker multipliers', csvDataSource: '2k, 3k, 4k, 5k', side: 't' },
  { id: 'lurker-rcs-trade-efficiency', role: 'Lurker', component: 'RCS', metricName: 'Trade Efficiency', weight: 0.3, baseline: 0.3, description: 'trade_kills / kills', csvDataSource: 'trade_kills, kills', side: 't' },
  { id: 'lurker-rcs-economic', role: 'Lurker', component: 'RCS', metricName: 'Economic Impact', weight: 0.05566835871404398, baseline: 0.1, description: 'pistol_kills / kills', csvDataSource: 'pistol_kills, kills', side: 't' },

  // Anchor RCS Components - CT-Side Only
  { id: 'anchor-rcs-adr', role: 'Anchor', component: 'RCS', metricName: 'CT-Side ADR', weight: 0.08618506073920905, baseline: 75, description: 'adr_ct_side / baseline', csvDataSource: 'adr_ct_side', side: 'ct' },
  { id: 'anchor-rcs-site-hold', role: 'Anchor', component: 'RCS', metricName: 'Site Hold Success', weight: 0.4288382010855518, baseline: 0.7, description: '1 - (ct_first_deaths / deaths)', csvDataSource: 'ct_first_deaths, deaths', side: 'ct' },
  { id: 'anchor-rcs-utility', role: 'Anchor', component: 'RCS', metricName: 'Utility Damage', weight: 0.1913382010855518, baseline: 1500, description: 'ct_total_util_dmg / baseline', csvDataSource: 'ct_total_util_dmg', side: 'ct' },
  { id: 'anchor-rcs-multi-defense', role: 'Anchor', component: 'RCS', metricName: 'Multi-kill Defense', weight: 0.24363853708968722, baseline: 0.1, description: 'Multi-kill with Anchor multipliers', csvDataSource: '2k, 3k, 4k, 5k', side: 'ct' },
  { id: 'anchor-rcs-kast', role: 'Anchor', component: 'RCS', metricName: 'KAST CT-Side', weight: 0.05, baseline: 0.7, description: 'kast_ct_side baseline', csvDataSource: 'kast_ct_side', side: 'ct' },

  // Rotator RCS Components - CT-Side Only
  { id: 'rotator-rcs-adr', role: 'Rotator', component: 'RCS', metricName: 'CT-Side ADR', weight: 0.378544061302682, baseline: 75, description: 'adr_ct_side / baseline', csvDataSource: 'adr_ct_side', side: 'ct' },
  { id: 'rotator-rcs-entry-denial', role: 'Rotator', component: 'RCS', metricName: 'Entry Denial', weight: 0.06309067688378033, baseline: 0.5, description: 'ct_first_kills / (ct_first_kills + ct_first_deaths)', csvDataSource: 'ct_first_kills, ct_first_deaths', side: 'ct' },
  { id: 'rotator-rcs-kast', role: 'Rotator', component: 'RCS', metricName: 'KAST CT-Side', weight: 0.3057471264367816, baseline: 0.7, description: 'kast_ct_side baseline', csvDataSource: 'kast_ct_side', side: 'ct' },
  { id: 'rotator-rcs-trade-efficiency', role: 'Rotator', component: 'RCS', metricName: 'Trade Efficiency', weight: 0.20261813537675608, baseline: 0.3, description: 'trade_kills / kills', csvDataSource: 'trade_kills, kills', side: 'ct' },
  { id: 'rotator-rcs-utility', role: 'Rotator', component: 'RCS', metricName: 'Utility Damage', weight: 0.05, baseline: 1200, description: 'ct_total_util_dmg / baseline', csvDataSource: 'ct_total_util_dmg', side: 'ct' },

  // IGL RCS Components - T-Side
  { id: 'igl-t-strategic-adr', role: 'IGL', component: 'RCS', metricName: 'Strategic ADR Leadership', weight: 0.43060196947651774, baseline: 70, description: 'adr_t_side / tournament_avg', csvDataSource: 'adr_t_side', side: 't' },
  { id: 'igl-t-trade-command', role: 'IGL', component: 'RCS', metricName: 'Trade Command Efficiency', weight: 0.23250595449069245, baseline: 1, description: 'trade_kills / (trade_kills + trade_deaths)', csvDataSource: 'trade_kills, trade_deaths', side: 't' },
  { id: 'igl-t-team-coordination', role: 'IGL', component: 'RCS', metricName: 'Team Coordination', weight: 0.2, baseline: 1, description: '(assists + assisted_flashes) / t_rounds_won', csvDataSource: 'assists, assisted_flashes, t_rounds_won', side: 't' },
  { id: 'igl-t-kast-leadership', role: 'IGL', component: 'RCS', metricName: 'KAST Leadership', weight: 0.10520972531390654, baseline: 0.7, description: 'kast_t_side as baseline', csvDataSource: 'kast_t_side', side: 't' },
  { id: 'igl-t-economic-discipline', role: 'IGL', component: 'RCS', metricName: 'Economic Discipline', weight: 0.031682350718883305, baseline: 0.5, description: 'pistol_kills / eco_rounds', csvDataSource: 'pistol_kills, eco_rounds', side: 't' },
  
  // IGL RCS Components - CT-Side
  { id: 'igl-ct-defensive-adr', role: 'IGL', component: 'RCS', metricName: 'Defensive ADR', weight: 0.01, baseline: 70, description: 'adr_ct_side / tournament_avg', csvDataSource: 'adr_ct_side', side: 'ct' },
  { id: 'igl-ct-anti-trade', role: 'IGL', component: 'RCS', metricName: 'Anti-Trade Positioning', weight: 0.01, baseline: 0.7, description: '1 - (trade_deaths / deaths)', csvDataSource: 'trade_deaths, deaths', side: 'ct' },
  { id: 'igl-ct-information', role: 'IGL', component: 'RCS', metricName: 'Information Gathering', weight: 0.01, baseline: 1, description: 'assists / ct_rounds_won', csvDataSource: 'assists, ct_rounds_won', side: 'ct' },
  { id: 'igl-ct-kast-consistency', role: 'IGL', component: 'RCS', metricName: 'KAST Consistency', weight: 0.01, baseline: 0.7, description: 'kast_ct_side as foundation', csvDataSource: 'kast_ct_side', side: 'ct' },
  { id: 'igl-ct-multi-defense', role: 'IGL', component: 'RCS', metricName: 'Multi-kill Defense', weight: 0.01, baseline: 0.1, description: '(2k + 3k + 4k + 5k) / ct_rounds_won', csvDataSource: '2k, 3k, 4k, 5k, ct_rounds_won', side: 'ct' }
];

// Basic Score Components - Fundamental performance metrics (ADR, KAST, K/D, Deaths)
export const basicScoreComponents: PIVComponent[] = [
  { id: 'basic-adr', component: 'BasicScore', metricName: 'Average Damage per Round', weight: 0.4, baseline: 72, description: 'Tournament average ADR baseline', csvDataSource: 'adr_t_side, adr_ct_side' },
  { id: 'basic-kast', component: 'BasicScore', metricName: 'KAST Percentage', weight: 0.3, baseline: 0.72, description: 'Tournament average KAST baseline', csvDataSource: 'kast_t_side, kast_ct_side' },
  { id: 'basic-kd', component: 'BasicScore', metricName: 'Kill/Death Ratio', weight: 0.2, baseline: 0.92, description: 'Tournament average K/D baseline', csvDataSource: 'kd' },
  { id: 'basic-deaths', component: 'BasicScore', metricName: 'Death Impact', weight: 0.1, baseline: 125, description: 'Tournament average deaths per match (inverted)', csvDataSource: 'deaths' }
];

// Impact Context Factor (ICF) Components - Match context and situational modifiers
export const icfComponents: PIVComponent[] = [
  { id: 'icf-round-type', component: 'ICF', metricName: 'Round Type Weight', weight: 0.43294906728149235, baseline: 1, description: 'Pistol/Eco/Buy round impact modifier', csvDataSource: 'CT_buy_type, T_buy_type' },
  { id: 'icf-score-context', component: 'ICF', metricName: 'Score Context', weight: 0.5670509327185077, baseline: 1, description: 'Player vs team average performance differential', csvDataSource: 'player_rcs_basic_vs_team_avg' },
  { id: 'icf-clutch-situation', component: 'ICF', metricName: 'Clutch Context', weight: 0, baseline: 1, description: 'Outnumbered situation multiplier from clutch data', csvDataSource: 'opponents_at_start' }
];

// Situational Context (SC) Components - Additive context factors
export const scComponents: PIVComponent[] = [
  { id: 'sc-multi-kill', component: 'SC', metricName: 'Multi-kill Bonus', weight: 0.6, baseline: undefined, description: 'Additional points for multi-frags', csvDataSource: '2k, 3k, 4k, 5k' },
  { id: 'sc-clutch-bonus', component: 'SC', metricName: 'Clutch Performance Bonus', weight: 0.4, baseline: 0.15, description: 'Clutch round completion bonus from authentic clutch data', csvDataSource: 'clutch_outcome' }
];

// Opponent Strength Modifier (OSM) Components - Opposition quality impact
export const osmComponents: PIVComponent[] = [
  { id: 'osm-opponent-team', component: 'OSM', metricName: 'Opponent Team Strength', weight: 0.15000000000000002, baseline: undefined, description: 'Team TIR rating of faced opponents', csvDataSource: 'opponent_team_tir' },
  { id: 'osm-opponent-individual', component: 'OSM', metricName: 'Opponent Individual Strength', weight: 0.85, baseline: 1, description: 'Average PIV of individual opponents faced', csvDataSource: 'opponent_average_piv' }
];

// Complete PIV weightings combining all components
export const completePivWeightings: PIVComponent[] = [
  ...rcsComponents,
  ...basicScoreComponents,
  ...icfComponents,
  ...scComponents,
  ...osmComponents
];