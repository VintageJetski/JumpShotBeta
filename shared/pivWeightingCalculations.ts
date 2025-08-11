// PIV Weighting Calculations - Mathematical formulas and data source details

import { PIVComponent, CSV_DATA_SOURCES } from './pivWeightingTypes';

// Enhanced PIV components with calculation formulas and CSV data sources
export const ENHANCED_PIV_COMPONENTS: PIVComponent[] = [
  // ROLE CONTEXT SITUATIONAL (RCS) COMPONENTS
  // Support Role
  {
    id: 'support-rcs-utility',
    role: 'Support',
    component: 'RCS',
    metricName: 'Utility Effectiveness',
    weight: 0.35,
    baseline: 300,
    description: 'Utility damage per match effectiveness',
    csvDataSource: 'total_util_dmg',
    calculationFormula: '(total_util_dmg / baseline) × weight'
  },
  {
    id: 'support-rcs-trade',
    role: 'Support', 
    component: 'RCS',
    metricName: 'Trade Support',
    weight: 0.25,
    baseline: 0.3,
    description: 'Trade kills per total kills ratio',
    csvDataSource: 'trade_kills, kills',
    calculationFormula: '(trade_kills / kills / baseline) × weight'
  },
  {
    id: 'support-rcs-flash',
    role: 'Support',
    component: 'RCS', 
    metricName: 'Flash Assists',
    weight: 0.25,
    baseline: 2.5,
    description: 'Flash assists effectiveness per match',
    csvDataSource: 'assisted_flashes',
    calculationFormula: '(assisted_flashes / baseline) × weight'
  },
  {
    id: 'support-rcs-econ',
    role: 'Support',
    component: 'RCS',
    metricName: 'Economic Impact', 
    weight: 0.15,
    baseline: 1.5,
    description: 'Pistol kills per match impact',
    csvDataSource: 'pistol_kills',
    calculationFormula: '(pistol_kills / baseline) × weight'
  },

  // AWP Role
  {
    id: 'awp-rcs-opening',
    role: 'AWP',
    component: 'RCS',
    metricName: 'Opening Duel Success',
    weight: 0.4,
    baseline: 0.55,
    description: 'First kill vs first death success ratio',
    csvDataSource: 't_first_kills, ct_first_kills, t_first_deaths, ct_first_deaths',
    calculationFormula: '((t_first_kills + ct_first_kills) / max(1, t_first_deaths + ct_first_deaths) / baseline) × weight'
  },
  {
    id: 'awp-rcs-adr',
    role: 'AWP',
    component: 'RCS',
    metricName: 'AWP ADR Performance',
    weight: 0.3,
    baseline: 85,
    description: 'Average damage per round for AWP role',
    csvDataSource: 'adr_t_side, adr_ct_side',
    calculationFormula: '((adr_t_side + adr_ct_side) / 2 / baseline) × weight'
  },
  {
    id: 'awp-rcs-survival',
    role: 'AWP',
    component: 'RCS',
    metricName: 'Survival Rate',
    weight: 0.2,
    baseline: 0.65,
    description: 'Non-traded death percentage',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '((deaths - trade_deaths) / max(1, deaths) / baseline) × weight'
  },
  {
    id: 'awp-rcs-multi',
    role: 'AWP',
    component: 'RCS',
    metricName: 'Multi-frag Potential',
    weight: 0.1,
    baseline: 0.15,
    description: 'Multi-kill rounds effectiveness',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '((2k + 3k + 4k + 5k) / total_rounds / baseline) × weight'
  },

  // Spacetaker Role
  {
    id: 'spacetaker-rcs-entry',
    role: 'Spacetaker',
    component: 'RCS',
    metricName: 'Entry Success',
    weight: 0.4,
    baseline: 0.45,
    description: 'T-side opening kill effectiveness',
    csvDataSource: 't_first_kills, t_first_deaths',
    calculationFormula: '(t_first_kills / max(1, t_first_deaths) / baseline) × weight'
  },
  {
    id: 'spacetaker-rcs-adr',
    role: 'Spacetaker',
    component: 'RCS',
    metricName: 'Spacetaker ADR',
    weight: 0.25,
    baseline: 75,
    description: 'T-side damage output effectiveness',
    csvDataSource: 'adr_t_side',
    calculationFormula: '(adr_t_side / baseline) × weight'
  },
  {
    id: 'spacetaker-rcs-trade',
    role: 'Spacetaker',
    component: 'RCS',
    metricName: 'Trade Follow-up',
    weight: 0.2,
    baseline: 0.6,
    description: 'Trade kills generated per death',
    csvDataSource: 'trade_kills, deaths',
    calculationFormula: '(trade_kills / max(1, deaths) / baseline) × weight'
  },
  {
    id: 'spacetaker-rcs-multi',
    role: 'Spacetaker',
    component: 'RCS',
    metricName: 'Multi-kill Conversion',
    weight: 0.15,
    baseline: 0.2,
    description: 'Multi-kill conversion rate',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '((2k * 2 + 3k * 3 + 4k * 4 + 5k * 5) / kills / baseline) × weight'
  },

  // Lurker Role
  {
    id: 'lurker-rcs-nonentry',
    role: 'Lurker', 
    component: 'RCS',
    metricName: 'Non-Entry Kills',
    weight: 0.35,
    baseline: 1.2,
    description: 'Kills outside of opening duels per round',
    csvDataSource: 'kills, t_first_kills, ct_first_kills',
    calculationFormula: '((kills - t_first_kills - ct_first_kills) / total_rounds / baseline) × weight'
  },
  {
    id: 'lurker-rcs-kast',
    role: 'Lurker',
    component: 'RCS', 
    metricName: 'KAST Consistency',
    weight: 0.25,
    baseline: 0.7,
    description: 'Overall KAST performance',
    csvDataSource: 'kast_t_side, kast_ct_side',
    calculationFormula: '((kast_t_side + kast_ct_side) / 2 / baseline) × weight'
  },
  {
    id: 'lurker-rcs-multi',
    role: 'Lurker',
    component: 'RCS',
    metricName: 'Clutch Multi-kills',
    weight: 0.25,
    baseline: 0.2,
    description: 'Multi-kill situations effectiveness',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '((2k + 3k + 4k + 5k) / total_rounds / baseline) × weight'
  },
  {
    id: 'lurker-rcs-survival',
    role: 'Lurker',
    component: 'RCS',
    metricName: 'Trade Death Avoidance',
    weight: 0.15,
    baseline: 0.6,
    description: 'Non-traded death percentage',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '((deaths - trade_deaths) / max(1, deaths) / baseline) × weight'
  },

  // Anchor Role
  {
    id: 'anchor-rcs-utility',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Defensive Utility',
    weight: 0.3,
    baseline: 200,
    description: 'Utility damage for site defense',
    csvDataSource: 'total_util_dmg',
    calculationFormula: '(total_util_dmg / baseline) × weight'
  },
  {
    id: 'anchor-rcs-hold',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Site Defense Success',
    weight: 0.35,
    baseline: 0.5,
    description: 'CT-side opening duel success',
    csvDataSource: 'ct_first_kills, ct_first_deaths',
    calculationFormula: '(ct_first_kills / max(1, ct_first_deaths) / baseline) × weight'
  },
  {
    id: 'anchor-rcs-kast',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'KAST Foundation',
    weight: 0.2,
    baseline: 0.65,
    description: 'CT-side KAST consistency',
    csvDataSource: 'kast_ct_side',
    calculationFormula: '(kast_ct_side / baseline) × weight'
  },
  {
    id: 'anchor-rcs-multi',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Multi-kill Defense',
    weight: 0.15,
    baseline: 0.15,
    description: 'Defensive multi-kill rounds',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '((2k + 3k + 4k + 5k) / total_rounds / baseline) × weight'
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