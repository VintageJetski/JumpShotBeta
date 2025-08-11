// PIV Weighting Calculations - Mathematical formulas and data source details

import { PIVComponent, CSV_DATA_SOURCES } from './pivWeightingTypes';

// Enhanced PIV components with calculation formulas and CSV data sources
export const ENHANCED_PIV_COMPONENTS: PIVComponent[] = [
  // ROLE CONTEXT SITUATIONAL (RCS) COMPONENTS
  // Support Role (T-Side Only)
  {
    id: 'support-rcs-utility',
    role: 'Support',
    component: 'RCS',
    metricName: 'Utility Damage Impact',
    weight: 0.35,
    baseline: 1800,
    description: 'T-side utility damage effectiveness',
    csvDataSource: 't_total_util_dmg',
    calculationFormula: '(t_total_util_dmg / 1800) × 0.35'
  },
  {
    id: 'support-rcs-flash',
    role: 'Support',
    component: 'RCS', 
    metricName: 'Flash Assist Efficiency',
    weight: 0.25,
    baseline: 1.0,
    description: 'Flash assists per flashes thrown ratio',
    csvDataSource: 'assisted_flashes, flashes_thrown',
    calculationFormula: '(assisted_flashes / flashes_thrown) × 0.25'
  },
  {
    id: 'support-rcs-trade',
    role: 'Support', 
    component: 'RCS',
    metricName: 'Trade Support Generation',
    weight: 0.20,
    baseline: 1.0,
    description: 'Trade kills per assists ratio',
    csvDataSource: 'trade_kills, assists',
    calculationFormula: '(trade_kills / assists) × 0.20'
  },
  {
    id: 'support-rcs-kast',
    role: 'Support',
    component: 'RCS',
    metricName: 'KAST Support Foundation',
    weight: 0.15,
    baseline: 1.0,
    description: 'T-side KAST baseline consistency',
    csvDataSource: 'kast_t_side',
    calculationFormula: 'kast_t_side × 0.15'
  },
  {
    id: 'support-rcs-econ',
    role: 'Support',
    component: 'RCS',
    metricName: 'Economic Support', 
    weight: 0.05,
    baseline: 1.0,
    description: 'Pistol kills per eco rounds',
    csvDataSource: 'pistol_kills, eco_rounds',
    calculationFormula: '(pistol_kills / eco_rounds) × 0.05'
  },

  // AWP Role T-Side
  {
    id: 'awp-t-rcs-adr',
    role: 'AWP',
    component: 'RCS',
    metricName: 'T-Side AWP ADR Performance',
    weight: 0.30,
    baseline: 85,
    description: 'T-side damage output for AWP role',
    csvDataSource: 'adr_t_side',
    calculationFormula: '(adr_t_side / 85) × 0.30'
  },
  {
    id: 'awp-t-rcs-opening',
    role: 'AWP',
    component: 'RCS',
    metricName: 'T-Side Opening Pick Success',
    weight: 0.25,
    baseline: 1.0,
    description: 'T-side first kill vs first death ratio',
    csvDataSource: 't_first_kills, t_first_deaths',
    calculationFormula: '(t_first_kills / (t_first_kills + t_first_deaths)) × 0.25'
  },
  {
    id: 'awp-t-rcs-multi',
    role: 'AWP',
    component: 'RCS',
    metricName: 'T-Side Multi-kill Impact',
    weight: 0.20,
    baseline: 1.0,
    description: 'T-side multi-kill context with specific multipliers',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '(2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6) × 0.20'
  },
  {
    id: 'awp-t-rcs-trade',
    role: 'AWP',
    component: 'RCS',
    metricName: 'T-Side Trade Avoidance',
    weight: 0.15,
    baseline: 1.0,
    description: 'T-side non-traded death percentage',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '(1 - (trade_deaths / deaths)) × 0.15'
  },
  {
    id: 'awp-t-rcs-kast',
    role: 'AWP',
    component: 'RCS',
    metricName: 'T-Side Economic Efficiency',
    weight: 0.10,
    baseline: 1.0,
    description: 'T-side KAST for position preservation',
    csvDataSource: 'kast_t_side',
    calculationFormula: 'kast_t_side × 0.10'
  },

  // AWP Role CT-Side
  {
    id: 'awp-ct-rcs-adr',
    role: 'AWP',
    component: 'RCS',
    metricName: 'CT-Side AWP ADR Performance',
    weight: 0.35,
    baseline: 75,
    description: 'CT-side defensive positioning ADR',
    csvDataSource: 'adr_ct_side',
    calculationFormula: '(adr_ct_side / 75) × 0.35'
  },
  {
    id: 'awp-ct-rcs-entry-denial',
    role: 'AWP',
    component: 'RCS',
    metricName: 'CT-Side Entry Denial Rate',
    weight: 0.25,
    baseline: 1.0,
    description: 'CT-side first kill vs first death ratio',
    csvDataSource: 'ct_first_kills, ct_first_deaths',
    calculationFormula: '(ct_first_kills / (ct_first_kills + ct_first_deaths)) × 0.25'
  },
  {
    id: 'awp-ct-rcs-multi-defense',
    role: 'AWP',
    component: 'RCS',
    metricName: 'CT-Side Multi-kill Defense',
    weight: 0.20,
    baseline: 1.0,
    description: 'CT-side defensive multi-kill context',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '(2k × 1.2 + 3k × 1.6 + 4k × 2.0 + 5k × 2.4) × 0.20'
  },
  {
    id: 'awp-ct-rcs-anti-trade',
    role: 'AWP',
    component: 'RCS',
    metricName: 'CT-Side Anti-Trade Positioning',
    weight: 0.15,
    baseline: 1.0,
    description: 'CT-side non-traded death percentage',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '(1 - (trade_deaths / deaths)) × 0.15'
  },
  {
    id: 'awp-ct-rcs-kast',
    role: 'AWP',
    component: 'RCS',
    metricName: 'CT-Side KAST Consistency',
    weight: 0.05,
    baseline: 1.0,
    description: 'CT-side KAST foundation metric',
    csvDataSource: 'kast_ct_side',
    calculationFormula: 'kast_ct_side × 0.05'
  },

  // Spacetaker Role (T-Side Only)
  {
    id: 'spacetaker-rcs-adr',
    role: 'Spacetaker',
    component: 'RCS',
    metricName: 'ADR Combat Performance',
    weight: 0.35,
    baseline: 80,
    description: 'T-side damage output for entry role',
    csvDataSource: 'adr_t_side',
    calculationFormula: '(adr_t_side / 80) × 0.35'
  },
  {
    id: 'spacetaker-rcs-entry',
    role: 'Spacetaker',
    component: 'RCS',
    metricName: 'Entry Frag Success Rate',
    weight: 0.25,
    baseline: 1.0,
    description: 'T-side opening kill success ratio',
    csvDataSource: 't_first_kills, t_first_deaths',
    calculationFormula: '(t_first_kills / (t_first_kills + t_first_deaths)) × 0.25'
  },
  {
    id: 'spacetaker-rcs-trade',
    role: 'Spacetaker',
    component: 'RCS',
    metricName: 'Trade Kill Generation',
    weight: 0.20,
    baseline: 1.0,
    description: 'Trade kills per total kills ratio',
    csvDataSource: 'trade_kills, kills',
    calculationFormula: '(trade_kills / kills) × 0.20'
  },
  {
    id: 'spacetaker-rcs-multi',
    role: 'Spacetaker',
    component: 'RCS',
    metricName: 'Multi-kill Context',
    weight: 0.15,
    baseline: 1.0,
    description: 'Multi-kill with specific multipliers',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '(2k × 1.6 + 3k × 2.0 + 4k × 2.4 + 5k × 2.8) × 0.15'
  },
  {
    id: 'spacetaker-rcs-kast',
    role: 'Spacetaker',
    component: 'RCS',
    metricName: 'KAST Foundation',
    weight: 0.05,
    baseline: 1.0,
    description: 'T-side KAST baseline consistency',
    csvDataSource: 'kast_t_side',
    calculationFormula: 'kast_t_side × 0.05'
  },

  // Lurker Role (T-Side Only)
  {
    id: 'lurker-rcs-nonentry',
    role: 'Lurker', 
    component: 'RCS',
    metricName: 'Non-Entry Impact',
    weight: 0.30,
    baseline: 1.0,
    description: 'Non-entry kills per T rounds',
    csvDataSource: 'kills, t_first_kills, t_rounds_won',
    calculationFormula: '((kills - t_first_kills) / t_rounds_won) × 0.30'
  },
  {
    id: 'lurker-rcs-kast',
    role: 'Lurker',
    component: 'RCS', 
    metricName: 'KAST Lurk Foundation',
    weight: 0.25,
    baseline: 1.0,
    description: 'T-side KAST baseline metric',
    csvDataSource: 'kast_t_side',
    calculationFormula: 'kast_t_side × 0.25'
  },
  {
    id: 'lurker-rcs-multi',
    role: 'Lurker',
    component: 'RCS',
    metricName: 'Multi-kill Lurk Context',
    weight: 0.20,
    baseline: 1.0,
    description: 'Multi-kill with highest weighting multipliers',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '(2k × 1.8 + 3k × 2.2 + 4k × 2.6 + 5k × 3.0) × 0.20'
  },
  {
    id: 'lurker-rcs-trade-avoid',
    role: 'Lurker',
    component: 'RCS',
    metricName: 'Trade Avoidance',
    weight: 0.15,
    baseline: 1.0,
    description: 'Non-traded death percentage',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '(1 - (trade_deaths / deaths)) × 0.15'
  },
  {
    id: 'lurker-rcs-flash-victim',
    role: 'Lurker',
    component: 'RCS',
    metricName: 'Flash Victim Elimination',
    weight: 0.10,
    baseline: 1.0,
    description: 'Victim blind kills per total kills',
    csvDataSource: 'victim_blind_kills, kills',
    calculationFormula: '(victim_blind_kills / kills) × 0.10'
  },

  // Anchor Role (CT-Side Only)
  {
    id: 'anchor-rcs-utility',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Utility Damage Effectiveness',
    weight: 0.35,
    baseline: 1500,
    description: 'CT-side utility damage for site defense',
    csvDataSource: 'ct_total_util_dmg',
    calculationFormula: '(ct_total_util_dmg / 1500) × 0.35'
  },
  {
    id: 'anchor-rcs-hold',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Site Hold Success',
    weight: 0.30,
    baseline: 1.0,
    description: 'CT-side opening kill success ratio',
    csvDataSource: 'ct_first_kills, ct_first_deaths',
    calculationFormula: '(ct_first_kills / (ct_first_kills + ct_first_deaths)) × 0.30'
  },
  {
    id: 'anchor-rcs-kast',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'KAST Anchor Foundation',
    weight: 0.20,
    baseline: 1.0,
    description: 'CT-side KAST for position holding',
    csvDataSource: 'kast_ct_side',
    calculationFormula: 'kast_ct_side × 0.20'
  },
  {
    id: 'anchor-rcs-multi',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Multi-kill Defense',
    weight: 0.10,
    baseline: 1.0,
    description: 'Defensive multi-kill with specific multipliers',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '(2k × 1.2 + 3k × 1.5 + 4k × 1.8 + 5k × 2.1) × 0.10'
  },
  {
    id: 'anchor-rcs-trade-avoid',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Trade Avoidance',
    weight: 0.05,
    baseline: 1.0,
    description: 'Non-traded death percentage',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '(1 - (trade_deaths / deaths)) × 0.05'
  },

  // Rotator Role (CT-Side Only) 
  {
    id: 'rotator-rcs-adr',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'ADR Rotator Performance',
    weight: 0.30,
    baseline: 75,
    description: 'CT-side damage output for flexible positioning',
    csvDataSource: 'adr_ct_side',
    calculationFormula: '(adr_ct_side / 75) × 0.30'
  },
  {
    id: 'rotator-rcs-entry-denial',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'Entry Denial Success',
    weight: 0.25,
    baseline: 1.0,
    description: 'CT-side opening kill success ratio',
    csvDataSource: 'ct_first_kills, ct_first_deaths',
    calculationFormula: '(ct_first_kills / (ct_first_kills + ct_first_deaths)) × 0.25'
  },
  {
    id: 'rotator-rcs-kast',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'KAST Rotation Foundation',
    weight: 0.20,
    baseline: 1.0,
    description: 'CT-side KAST for rotation consistency',
    csvDataSource: 'kast_ct_side',
    calculationFormula: 'kast_ct_side × 0.20'
  },
  {
    id: 'rotator-rcs-trade',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'Trade Efficiency',
    weight: 0.15,
    baseline: 1.0,
    description: 'Trade kill success ratio',
    csvDataSource: 'trade_kills, trade_deaths',
    calculationFormula: '(trade_kills / (trade_kills + trade_deaths)) × 0.15'
  },
  {
    id: 'rotator-rcs-utility',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'Utility Damage Impact',
    weight: 0.10,
    baseline: 1200,
    description: 'CT-side utility damage effectiveness',
    csvDataSource: 'ct_total_util_dmg',
    calculationFormula: '(ct_total_util_dmg / 1200) × 0.10'
  },

  // IGL Role T-Side
  {
    id: 'igl-t-rcs-adr',
    role: 'IGL',
    component: 'RCS',
    metricName: 'Strategic ADR Leadership',
    weight: 0.30,
    baseline: 70,
    description: 'T-side damage output leadership',
    csvDataSource: 'adr_t_side',
    calculationFormula: '(adr_t_side / 70) × 0.30'
  },
  {
    id: 'igl-t-rcs-trade',
    role: 'IGL',
    component: 'RCS',
    metricName: 'Trade Command Efficiency',
    weight: 0.25,
    baseline: 1.0,
    description: 'Trade kill success ratio',
    csvDataSource: 'trade_kills, trade_deaths',
    calculationFormula: '(trade_kills / (trade_kills + trade_deaths)) × 0.25'
  },
  {
    id: 'igl-t-rcs-coordination',
    role: 'IGL',
    component: 'RCS',
    metricName: 'Team Coordination',
    weight: 0.20,
    baseline: 1.0,
    description: 'Assists and flash assists per T rounds won',
    csvDataSource: 'assists, assisted_flashes, t_rounds_won',
    calculationFormula: '((assists + assisted_flashes) / t_rounds_won) × 0.20'
  },
  {
    id: 'igl-t-rcs-kast',
    role: 'IGL',
    component: 'RCS',
    metricName: 'KAST Leadership',
    weight: 0.15,
    baseline: 1.0,
    description: 'T-side KAST as baseline',
    csvDataSource: 'kast_t_side',
    calculationFormula: 'kast_t_side × 0.15'
  },
  {
    id: 'igl-t-rcs-econ',
    role: 'IGL',
    component: 'RCS',
    metricName: 'Economic Discipline',
    weight: 0.10,
    baseline: 1.0,
    description: 'Pistol kills per eco rounds',
    csvDataSource: 'pistol_kills, eco_rounds',
    calculationFormula: '(pistol_kills / eco_rounds) × 0.10'
  },

  // IGL Role CT-Side
  {
    id: 'igl-ct-rcs-adr',
    role: 'IGL',
    component: 'RCS',
    metricName: 'Defensive ADR',
    weight: 0.35,
    baseline: 70,
    description: 'CT-side damage output leadership',
    csvDataSource: 'adr_ct_side',
    calculationFormula: '(adr_ct_side / 70) × 0.35'
  },
  {
    id: 'igl-ct-rcs-anti-trade',
    role: 'IGL',
    component: 'RCS',
    metricName: 'Anti-Trade Positioning',
    weight: 0.25,
    baseline: 1.0,
    description: 'Non-traded death percentage',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '(1 - (trade_deaths / deaths)) × 0.25'
  },
  {
    id: 'igl-ct-rcs-info',
    role: 'IGL',
    component: 'RCS',
    metricName: 'Information Gathering',
    weight: 0.20,
    baseline: 1.0,
    description: 'Assists per CT rounds won',
    csvDataSource: 'assists, ct_rounds_won',
    calculationFormula: '(assists / ct_rounds_won) × 0.20'
  },
  {
    id: 'igl-ct-rcs-kast',
    role: 'IGL',
    component: 'RCS',
    metricName: 'KAST Consistency',
    weight: 0.15,
    baseline: 1.0,
    description: 'CT-side KAST foundation',
    csvDataSource: 'kast_ct_side',
    calculationFormula: 'kast_ct_side × 0.15'
  },
  {
    id: 'igl-ct-rcs-multi',
    role: 'IGL',
    component: 'RCS',
    metricName: 'Multi-kill Defense',
    weight: 0.05,
    baseline: 1.0,
    description: 'Multi-kill defense rounds per CT rounds won',
    csvDataSource: '2k, 3k, 4k, 5k, ct_rounds_won',
    calculationFormula: '((2k + 3k + 4k + 5k) / ct_rounds_won) × 0.05'
  },

  // BASIC SCORE COMPONENTS
  {
    id: 'basic-adr',
    component: 'BasicScore',
    metricName: 'Average Damage per Round',
    weight: 0.4,
    baseline: 72,
    description: 'Combined T and CT side ADR normalized to tournament average',
    csvDataSource: 'adr_t_side, adr_ct_side',
    calculationFormula: '((adr_t_side + adr_ct_side) / 2 / baseline) × weight'
  },
  {
    id: 'basic-kast', 
    component: 'BasicScore',
    metricName: 'KAST Percentage',
    weight: 0.3,
    baseline: 0.72,
    description: 'Combined T and CT side KAST normalized to tournament average',
    csvDataSource: 'kast_t_side, kast_ct_side',
    calculationFormula: '((kast_t_side + kast_ct_side) / 2 / baseline) × weight'
  },
  {
    id: 'basic-kd',
    component: 'BasicScore', 
    metricName: 'Kill/Death Ratio',
    weight: 0.2,
    baseline: 0.92,
    description: 'Kill to death ratio normalized to tournament average',
    csvDataSource: 'kd',
    calculationFormula: '(kd / baseline) × weight'
  },
  {
    id: 'basic-deaths',
    component: 'BasicScore',
    metricName: 'Death Impact',
    weight: 0.1,
    baseline: 125,
    description: 'Death count impact (inverted - fewer deaths = higher score)',
    csvDataSource: 'deaths',
    calculationFormula: '(baseline / max(1, deaths)) × weight'
  },

  // IMPACT CONTEXT FACTOR (ICF) COMPONENTS
  {
    id: 'icf-round-importance',
    component: 'ICF',
    metricName: 'Round Importance Weight',
    weight: 0.3,
    baseline: 1.0,
    description: 'Pistol/eco/force-buy round impact multiplier',
    csvDataSource: 'round_type (from rounds CSV)',
    calculationFormula: 'Context-based multiplier from round analysis'
  },
  {
    id: 'icf-score-context',
    component: 'ICF',
    metricName: 'Score Situation Context',
    weight: 0.25,
    baseline: 1.0,
    description: 'Close game vs blowout impact modifier',
    csvDataSource: 'score_team1, score_team2 (from rounds CSV)',
    calculationFormula: 'Score differential impact modifier'
  },
  {
    id: 'icf-clutch-context',
    component: 'ICF',
    metricName: 'Clutch Situation Multiplier',
    weight: 0.25,
    baseline: 1.2,
    description: 'Outnumbered situation performance multiplier',
    csvDataSource: 'opponents_at_start (from clutch CSV)',
    calculationFormula: 'Clutch difficulty multiplier based on opponent count'
  },
  {
    id: 'icf-site-control',
    component: 'ICF',
    metricName: 'Site Control Impact',
    weight: 0.2,
    baseline: 1.0,
    description: 'Bomb site control influence on performance',
    csvDataSource: 'bomb_site (from rounds CSV)',
    calculationFormula: 'Site-specific performance modifier'
  },

  // SITUATIONAL CONTEXT (SC) COMPONENTS - Additive bonuses
  {
    id: 'sc-multi-kill',
    component: 'SC',
    metricName: 'Multi-kill Bonus',
    weight: 1.0,
    baseline: 0.1,
    description: 'Additional points for 2k, 3k, 4k, 5k rounds',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '(2k * 0.05 + 3k * 0.1 + 4k * 0.2 + 5k * 0.3) × weight'
  },
  {
    id: 'sc-clutch-bonus',
    component: 'SC',
    metricName: 'Clutch Performance Bonus',
    weight: 1.0,
    baseline: 0.15,
    description: 'Bonus points for successful clutch rounds',
    csvDataSource: 'clutch_outcome, opponents_at_start (from clutch CSV)',
    calculationFormula: 'Sum of (clutch_wins * opponent_multiplier) × weight'
  },
  {
    id: 'sc-flash-combat',
    component: 'SC',
    metricName: 'Flash Combat Quality',
    weight: 1.0,
    baseline: 0.05,
    description: 'Bonus for kills while opponents are flashed',
    csvDataSource: 'victim_blind_kills',
    calculationFormula: '(victim_blind_kills * 0.02) × weight'
  },

  // OPPONENT STRENGTH MODIFIER (OSM) COMPONENTS
  {
    id: 'osm-team-rating',
    component: 'OSM',
    metricName: 'Opponent Team Strength',
    weight: 0.6,
    baseline: 1.0,
    description: 'Multiplier based on enemy team overall rating',
    csvDataSource: 'Calculated from opponent team PIV averages',
    calculationFormula: 'Dynamic calculation: (opponent_avg_piv / tournament_avg_piv)'
  },
  {
    id: 'osm-individual-matchup',
    component: 'OSM',
    metricName: 'Direct Opponent Skill',
    weight: 0.3,
    baseline: 1.0,
    description: 'Adjustment for individual opponent difficulty',
    csvDataSource: 'Head-to-head matchup analysis',
    calculationFormula: 'Positional matchup difficulty modifier'
  },
  {
    id: 'osm-map-context',
    component: 'OSM',
    metricName: 'Map-Specific Strength',
    weight: 0.1,
    baseline: 1.0,
    description: 'Map-specific team strength modifier',
    csvDataSource: 'Map win rates and team performance',
    calculationFormula: 'Team map performance vs tournament average'
  }
];

// PIV Formula Implementation
export const PIV_FORMULA_EXPLANATION = {
  formula: 'PIV = ((RCS × rcsWeight + BasicScore × basicScoreWeight) × ICF + SC) × OSM',
  components: {
    RCS: 'Role Context Situational - Performance metrics specific to player role (Support, AWP, Spacetaker, Lurker, Anchor)',
    BasicScore: 'Fundamental performance metrics - ADR, KAST, K/D ratio, death impact',
    ICF: 'Impact Context Factor - Situational multipliers for round importance, clutch scenarios, site control',
    SC: 'Situational Context - Additive bonuses for multi-kills, clutches, flash combat quality',
    OSM: 'Opponent Strength Modifier - Dynamic scaling based on opponent team and individual skill levels'
  },
  dataFlow: [
    '1. Load authentic CSV data (player_stats, clutches, rounds)',
    '2. Extract role assignments from PostgreSQL (/teams-players)',
    '3. Apply role-specific RCS calculations using player role',
    '4. Calculate BasicScore from fundamental metrics',
    '5. Apply ICF multipliers based on match context',
    '6. Add SC bonuses for exceptional performance',
    '7. Scale by OSM based on opponent strength',
    '8. Return final PIV score with full breakdown'
  ]
};