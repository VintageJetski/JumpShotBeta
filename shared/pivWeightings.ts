// PIV Formula: ((RCS × 0.5 + BasicScore × 0.5) × ICF + SC) × OSM
// Complete PIV weighting system with all formula components

import { PIVComponent } from './pivWeightingTypes';

// Core PIV Formula Weightings
export const pivFormulaWeights = {
  rcsWeight: 0.5,        // RCS contribution to core calculation
  basicScoreWeight: 0.5, // BasicScore contribution to core calculation
  icfMultiplier: 0.8000000000,    // Impact Context Factor multiplier
  scAdditive: 0.5000000000,       // Situational Context additive
  osmMultiplier: 1.0000000000     // Opponent Strength Modifier multiplier
};

// Role-specific weights - dynamically loaded from saved user data
export let roleSpecificWeights: any = {
  "AWP": {
    "rcsWeight": 0.35,
    "basicScoreWeight": 0.65
  },
  "Spacetaker": {
    "rcsWeight": 0.30000000000000004,
    "basicScoreWeight": 0.7
  },
  "Lurker": {
    "rcsWeight": 0.35,
    "basicScoreWeight": 0.65
  },
  "Support": {
    "rcsWeight": 0.65,
    "basicScoreWeight": 0.35
  },
  "Anchor": {
    "rcsWeight": 0.45,
    "basicScoreWeight": 0.55
  },
  "Rotator": {
    "rcsWeight": 0.4,
    "basicScoreWeight": 0.6
  },
  "IGL": {
    "rcsWeight": 0.5,
    "basicScoreWeight": 0.5
  }
}; // Will be set by file save/load system

// Role Context Situational (RCS) Components - Role-specific performance metrics
export const rcsComponents: PIVComponent[] = [
  // Support RCS Components - T-Side Only
  { id: 'support-rcs-utility', role: 'Support', component: 'RCS', metricName: 'Utility Damage Impact', weight: 0.0536246534, baseline: 10.0000000000, description: 'util_dmg_per_round / baseline (per-round normalized)', csvDataSource: 't_total_util_dmg', side: 't' },
  { id: 'support-rcs-flash-assist', role: 'Support', component: 'RCS', metricName: 'Flash Assist Efficiency', weight: 0.3147484192, baseline: 0.3500000000, description: 'assisted_flashes / t_flashes_thrown', csvDataSource: 'assisted_flashes, t_flashes_thrown', side: 't' },
  { id: 'support-rcs-trade-support', role: 'Support', component: 'RCS', metricName: 'Trade Support Generation', weight: 0.3316269273, baseline: 0.6500000000, description: 'trade_kills / kills', csvDataSource: 'trade_kills, kills', side: 't' },
  { id: 'support-rcs-kast', role: 'Support', component: 'RCS', metricName: 'KAST Support Foundation', weight: 0.3000000000, baseline: 0.7000000000, description: 'kast_t_side baseline', csvDataSource: 'kast_t_side', side: 't' },

  // AWP RCS Components - T-Side (CORRECTED to match PIV Framework)
  { id: 'awp-t-adr-sniper', role: 'AWP', component: 'RCS', metricName: 'ADR Sniper Performance', weight: 0.1229729730, baseline: 60.0000000000, description: 'adr_t_side / 85 (high baseline for AWP)', csvDataSource: 'adr_t_side', side: 't' },
  { id: 'awp-t-opening-pick', role: 'AWP', component: 'RCS', metricName: 'Opening Pick Success', weight: 0.2918918919, baseline: 0.5500000000, description: 't_first_kills / (t_first_kills + t_first_deaths)', csvDataSource: 't_first_kills, t_first_deaths', side: 't' },
  { id: 'awp-t-multi-context', role: 'AWP', component: 'RCS', metricName: 'Multi-kill Context', weight: 0.1500000000, baseline: 0.1000000000, description: '2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6', csvDataSource: '2k, 3k, 4k, 5k', side: 't' },
  { id: 'awp-t-trade-avoidance', role: 'AWP', component: 'RCS', metricName: 'Trade Avoidance', weight: 0.1229729730, baseline: 0.7000000000, description: '1 - (trade_deaths / deaths)', csvDataSource: 'trade_deaths, deaths', side: 't' },
  { id: 'awp-t-economic-efficiency', role: 'AWP', component: 'RCS', metricName: 'Economic Efficiency', weight: 0.3121621621, baseline: 0.7000000000, description: 'kast_t_side (position preservation)', csvDataSource: 'kast_t_side', side: 't' },
  
  // AWP RCS Components - CT-Side (CORRECTED to match PIV Framework)
  { id: 'awp-ct-adr-impact', role: 'AWP', component: 'RCS', metricName: 'ADR Impact Baseline', weight: 0.1500000000, baseline: 75.0000000000, description: 'adr_ct_side / 75 (defensive positioning)', csvDataSource: 'adr_ct_side', side: 'ct' },
  { id: 'awp-ct-entry-denial', role: 'AWP', component: 'RCS', metricName: 'Entry Denial Rate', weight: 0.4689655172, baseline: 0.3500000000, description: 'ct_first_kills / (ct_first_kills + ct_first_deaths)', csvDataSource: 'ct_first_kills, ct_first_deaths', side: 'ct' },
  { id: 'awp-ct-multi-defense', role: 'AWP', component: 'RCS', metricName: 'Multi-kill Defense', weight: 0.1891849530, baseline: 0.1000000000, description: '2k × 1.2 + 3k × 1.6 + 4k × 2.0 + 5k × 2.4', csvDataSource: '2k, 3k, 4k, 5k', side: 'ct' },
  { id: 'awp-ct-anti-trade', role: 'AWP', component: 'RCS', metricName: 'Anti-Trade Positioning', weight: 0.0959247649, baseline: 0.7000000000, description: '1 - (trade_deaths / deaths)', csvDataSource: 'trade_deaths, deaths', side: 'ct' },
  { id: 'awp-ct-kast-consistency', role: 'AWP', component: 'RCS', metricName: 'KAST Consistency', weight: 0.0959247649, baseline: 0.7000000000, description: 'kast_ct_side (foundation metric)', csvDataSource: 'kast_ct_side', side: 'ct' },

  // Spacetaker RCS Components - T-Side Only
  { id: 'spacetaker-rcs-adr', role: 'Spacetaker', component: 'RCS', metricName: 'T-Side ADR', weight: 0.0642086331, baseline: 80.0000000000, description: 'adr_t_side / baseline', csvDataSource: 'adr_t_side', side: 't' },
  { id: 'spacetaker-rcs-entry', role: 'Spacetaker', component: 'RCS', metricName: 'Entry Success', weight: 0.6500000000, baseline: 0.5000000000, description: 't_first_kills / (t_first_kills + t_first_deaths)', csvDataSource: 't_first_kills, t_first_deaths', side: 't' },
  { id: 'spacetaker-rcs-multi', role: 'Spacetaker', component: 'RCS', metricName: 'Multi-kill Context', weight: 0.2366906475, baseline: 0.1500000000, description: 'Multi-kill with Spacetaker multipliers', csvDataSource: '2k, 3k, 4k, 5k', side: 't' },
  { id: 'spacetaker-rcs-kast', role: 'Spacetaker', component: 'RCS', metricName: 'KAST T-Side', weight: 0.0491007194, baseline: 0.7000000000, description: 'kast_t_side baseline', csvDataSource: 'kast_t_side', side: 't' },

  // Lurker RCS Components - T-Side Only
  { id: 'lurker-rcs-adr', role: 'Lurker', component: 'RCS', metricName: 'T-Side ADR', weight: 0.2925549915, baseline: 75.0000000000, description: 'adr_t_side / baseline', csvDataSource: 'adr_t_side', side: 't' },
  { id: 'lurker-rcs-multi-rate', role: 'Lurker', component: 'RCS', metricName: 'Multi-kill Rate', weight: 0.3517766497, baseline: 0.2000000000, description: 'Multi-kill with Lurker multipliers', csvDataSource: '2k, 3k, 4k, 5k', side: 't' },
  { id: 'lurker-rcs-trade-efficiency', role: 'Lurker', component: 'RCS', metricName: 'Trade Efficiency', weight: 0.3000000000, baseline: 0.3000000000, description: 'trade_kills / kills', csvDataSource: 'trade_kills, kills', side: 't' },
  { id: 'lurker-rcs-economic', role: 'Lurker', component: 'RCS', metricName: 'Economic Impact', weight: 0.0556683587, baseline: 0.1000000000, description: 'pistol_kills / kills', csvDataSource: 'pistol_kills, kills', side: 't' },

  // Anchor RCS Components - CT-Side Only
  { id: 'anchor-rcs-adr', role: 'Anchor', component: 'RCS', metricName: 'CT-Side ADR', weight: 0.0861850607, baseline: 75.0000000000, description: 'adr_ct_side / baseline', csvDataSource: 'adr_ct_side', side: 'ct' },
  { id: 'anchor-rcs-site-hold', role: 'Anchor', component: 'RCS', metricName: 'Site Hold Success', weight: 0.4288382011, baseline: 0.7000000000, description: '1 - (ct_first_deaths / deaths)', csvDataSource: 'ct_first_deaths, deaths', side: 'ct' },
  { id: 'anchor-rcs-utility', role: 'Anchor', component: 'RCS', metricName: 'Utility Damage', weight: 0.1913382011, baseline: 8.0000000000, description: 'util_dmg_per_round / baseline (per-round normalized)', csvDataSource: 'ct_total_util_dmg', side: 'ct' },
  { id: 'anchor-rcs-multi-defense', role: 'Anchor', component: 'RCS', metricName: 'Multi-kill Defense', weight: 0.2436385371, baseline: 0.1000000000, description: 'Multi-kill with Anchor multipliers', csvDataSource: '2k, 3k, 4k, 5k', side: 'ct' },
  { id: 'anchor-rcs-kast', role: 'Anchor', component: 'RCS', metricName: 'KAST CT-Side', weight: 0.0500000000, baseline: 0.7000000000, description: 'kast_ct_side baseline', csvDataSource: 'kast_ct_side', side: 'ct' },

  // Rotator RCS Components - CT-Side Only
  { id: 'rotator-rcs-adr', role: 'Rotator', component: 'RCS', metricName: 'CT-Side ADR', weight: 0.3785440613, baseline: 75.0000000000, description: 'adr_ct_side / baseline', csvDataSource: 'adr_ct_side', side: 'ct' },
  { id: 'rotator-rcs-entry-denial', role: 'Rotator', component: 'RCS', metricName: 'Entry Denial', weight: 0.0630906769, baseline: 0.5000000000, description: 'ct_first_kills / (ct_first_kills + ct_first_deaths)', csvDataSource: 'ct_first_kills, ct_first_deaths', side: 'ct' },
  { id: 'rotator-rcs-kast', role: 'Rotator', component: 'RCS', metricName: 'KAST CT-Side', weight: 0.3057471264, baseline: 0.7000000000, description: 'kast_ct_side baseline', csvDataSource: 'kast_ct_side', side: 'ct' },
  { id: 'rotator-rcs-trade-efficiency', role: 'Rotator', component: 'RCS', metricName: 'Trade Efficiency', weight: 0.2026181354, baseline: 0.3000000000, description: 'trade_kills / kills', csvDataSource: 'trade_kills, kills', side: 'ct' },
  { id: 'rotator-rcs-utility', role: 'Rotator', component: 'RCS', metricName: 'Utility Damage', weight: 0.0500000000, baseline: 8.0000000000, description: 'util_dmg_per_round / baseline (per-round normalized)', csvDataSource: 'ct_total_util_dmg', side: 'ct' },

  // IGL RCS Components - T-Side
  { id: 'igl-t-strategic-adr', role: 'IGL', component: 'RCS', metricName: 'Strategic ADR Leadership', weight: 0.4306019695, baseline: 70.0000000000, description: 'adr_t_side / tournament_avg', csvDataSource: 'adr_t_side', side: 't' },
  { id: 'igl-t-trade-command', role: 'IGL', component: 'RCS', metricName: 'Trade Command Efficiency', weight: 0.2325059545, baseline: 1.0000000000, description: 'trade_kills / (trade_kills + trade_deaths)', csvDataSource: 'trade_kills, trade_deaths', side: 't' },
  { id: 'igl-t-team-coordination', role: 'IGL', component: 'RCS', metricName: 'Team Coordination', weight: 0.2000000000, baseline: 1.0000000000, description: '(assists + assisted_flashes) / t_rounds_won', csvDataSource: 'assists, assisted_flashes, t_rounds_won', side: 't' },
  { id: 'igl-t-kast-leadership', role: 'IGL', component: 'RCS', metricName: 'KAST Leadership', weight: 0.1052097253, baseline: 0.7000000000, description: 'kast_t_side as baseline', csvDataSource: 'kast_t_side', side: 't' },
  { id: 'igl-t-economic-discipline', role: 'IGL', component: 'RCS', metricName: 'Economic Discipline', weight: 0.0316823507, baseline: 0.5000000000, description: 'pistol_kills / eco_rounds', csvDataSource: 'pistol_kills, eco_rounds', side: 't' },
  
  // IGL RCS Components - CT-Side
  { id: 'igl-ct-defensive-adr', role: 'IGL', component: 'RCS', metricName: 'Defensive ADR', weight: 0.0100000000, baseline: 70.0000000000, description: 'adr_ct_side / tournament_avg', csvDataSource: 'adr_ct_side', side: 'ct' },
  { id: 'igl-ct-anti-trade', role: 'IGL', component: 'RCS', metricName: 'Anti-Trade Positioning', weight: 0.0100000000, baseline: 0.7000000000, description: '1 - (trade_deaths / deaths)', csvDataSource: 'trade_deaths, deaths', side: 'ct' },
  { id: 'igl-ct-information', role: 'IGL', component: 'RCS', metricName: 'Information Gathering', weight: 0.0100000000, baseline: 1.0000000000, description: 'assists / ct_rounds_won', csvDataSource: 'assists, ct_rounds_won', side: 'ct' },
  { id: 'igl-ct-kast-consistency', role: 'IGL', component: 'RCS', metricName: 'KAST Consistency', weight: 0.0100000000, baseline: 0.7000000000, description: 'kast_ct_side as foundation', csvDataSource: 'kast_ct_side', side: 'ct' },
  { id: 'igl-ct-multi-defense', role: 'IGL', component: 'RCS', metricName: 'Multi-kill Defense', weight: 0.0100000000, baseline: 0.1000000000, description: '(2k + 3k + 4k + 5k) / ct_rounds_won', csvDataSource: '2k, 3k, 4k, 5k, ct_rounds_won', side: 'ct' }
];

// Basic Score Components - Fundamental performance metrics (ADR, KAST, K/D, Deaths)
export const basicScoreComponents: PIVComponent[] = [
  { id: 'basic-adr', component: 'BasicScore', metricName: 'Average Damage per Round', weight: 0.1514046823, baseline: 72.0000000000, description: 'Tournament average ADR baseline', csvDataSource: 'adr_t_side, adr_ct_side' },
  { id: 'basic-kast', component: 'BasicScore', metricName: 'KAST Percentage', weight: 0.2490301003, baseline: 0.7200000000, description: 'Tournament average KAST baseline', csvDataSource: 'kast_t_side, kast_ct_side' },
  { id: 'basic-kd', component: 'BasicScore', metricName: 'Kill/Death Ratio', weight: 0.4000000000, baseline: 1.0000000000, description: 'Tournament average K/D baseline', csvDataSource: 'kd' },
  { id: 'basic-deaths', component: 'BasicScore', metricName: 'Death Impact', weight: 0.1995652174, baseline: 0.6500000000, description: 'Expected deaths per round (inverted) - lower is better', csvDataSource: 'deaths' }
];

// Impact Context Factor (ICF) Components - Match context and situational modifiers
export const icfComponents: PIVComponent[] = [
  { id: 'icf-round-type', component: 'ICF', metricName: 'Round Type Weight', weight: 0.1000000000, baseline: 1.0000000000, description: 'Pistol/Eco/Buy round impact modifier', csvDataSource: 'CT_buy_type, T_buy_type' },
  { id: 'icf-score-context', component: 'ICF', metricName: 'Score Context', weight: 0.4746217416, baseline: 1.0000000000, description: 'Player vs team average performance differential', csvDataSource: 'player_rcs_basic_vs_team_avg' },
  { id: 'icf-clutch-situation', component: 'ICF', metricName: 'Clutch Context', weight: 0.2048344909, baseline: 1.0000000000, description: 'Outnumbered situation multiplier from clutch data', csvDataSource: 'opponents_at_start' },
  { id: 'icf-sample-confidence', component: 'ICF', metricName: 'Sample Size Confidence', weight: 0.2205437675, baseline: 500.0000000000, description: 'min(total_rounds / baseline, 1.0) - penalizes small samples', csvDataSource: 'total_rounds_confidence' }
];

// Situational Context (SC) Components - Additive context factors
export const scComponents: PIVComponent[] = [
  { id: 'sc-multi-kill', component: 'SC', metricName: 'Multi-kill Bonus', weight: 0.6000000000, baseline: 1.0000000000, description: 'Additional points for multi-frags', csvDataSource: '2k, 3k, 4k, 5k' },
  { id: 'sc-clutch-bonus', component: 'SC', metricName: 'Clutch Performance Bonus', weight: 0.4000000000, baseline: 0.1500000000, description: 'Clutch round completion bonus from authentic clutch data', csvDataSource: 'clutch_outcome' }
];

// Opponent Strength Modifier (OSM) Components - Opposition quality impact
export const osmComponents: PIVComponent[] = [
  { id: 'osm-opponent-team', component: 'OSM', metricName: 'Opponent Team Strength', weight: 0.1500000000, baseline: 1.0000000000, description: 'Team TIR rating of faced opponents', csvDataSource: 'opponent_team_tir' },
  { id: 'osm-opponent-individual', component: 'OSM', metricName: 'Opponent Individual Strength', weight: 0.8500000000, baseline: 1.0000000000, description: 'Average PIV of individual opponents faced', csvDataSource: 'opponent_average_piv' }
];

// Complete PIV weightings combining all components
export const completePivWeightings: PIVComponent[] = [
  ...rcsComponents,
  ...basicScoreComponents,
  ...icfComponents,
  ...scComponents,
  ...osmComponents
];