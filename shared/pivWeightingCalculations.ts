// PIV Weighting Calculations - AUTHENTIC formulas from /flamez-calculation documentation

import { PIVComponent, CSV_DATA_SOURCES } from './pivWeightingTypes';

// AUTHENTIC RCS (Role Context Situational) components from /flamez-calculation documentation
export const ENHANCED_PIV_COMPONENTS: PIVComponent[] = [
  // IGL Role - T-SIDE RCS Components (from authentic documentation)
  {
    id: 'igl-rcs-t-strategic-adr',
    role: 'IGL',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Strategic ADR Leadership',
    weight: 0.30,
    baseline: 72,
    description: 'Strategic ADR leadership on T-side',
    csvDataSource: 'adr_t_side',
    calculationFormula: 'adr_t_side / 72'
  },
  {
    id: 'igl-rcs-t-trade-command',
    role: 'IGL',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Trade Command Efficiency',
    weight: 0.25,
    baseline: 0.5,
    description: 'T-side trade kill command efficiency',
    csvDataSource: 'trade_kills, trade_deaths',
    calculationFormula: 'trade_kills / (trade_kills + trade_deaths)'
  },
  {
    id: 'igl-rcs-t-team-coordination',
    role: 'IGL',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Team Coordination',
    weight: 0.20,
    baseline: 2.5,
    description: 'T-side team coordination through assists and flashes',
    csvDataSource: 'assists, assisted_flashes, t_rounds_won',
    calculationFormula: '(assists + assisted_flashes) / t_rounds_won'
  },
  {
    id: 'igl-rcs-t-kast-leadership',
    role: 'IGL',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side KAST Leadership',
    weight: 0.15,
    baseline: 0.72,
    description: 'T-side KAST leadership baseline',
    csvDataSource: 'kast_t_side',
    calculationFormula: 'kast_t_side'
  },
  {
    id: 'igl-rcs-t-economic-discipline',
    role: 'IGL',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Economic Discipline',
    weight: 0.10,
    baseline: 0.3,
    description: 'T-side economic discipline in pistol rounds',
    csvDataSource: 'pistol_kills, eco_rounds',
    calculationFormula: 'pistol_kills / eco_rounds'
  },

  // IGL Role - CT-SIDE RCS Components (from authentic documentation)
  {
    id: 'igl-rcs-ct-strategic-adr',
    role: 'IGL',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Strategic ADR Leadership',
    weight: 0.30,
    baseline: 72,
    description: 'Strategic ADR leadership on CT-side',
    csvDataSource: 'adr_ct_side',
    calculationFormula: 'adr_ct_side / 72'
  },
  {
    id: 'igl-rcs-ct-trade-command',
    role: 'IGL',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Trade Command Efficiency',
    weight: 0.25,
    baseline: 0.5,
    description: 'CT-side trade kill command efficiency',
    csvDataSource: 'trade_kills, trade_deaths',
    calculationFormula: 'trade_kills / (trade_kills + trade_deaths)'
  },
  {
    id: 'igl-rcs-ct-team-coordination',
    role: 'IGL',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Team Coordination',
    weight: 0.20,
    baseline: 2.5,
    description: 'CT-side team coordination through assists and flashes',
    csvDataSource: 'assists, assisted_flashes, ct_rounds_won',
    calculationFormula: '(assists + assisted_flashes) / ct_rounds_won'
  },
  {
    id: 'igl-rcs-ct-kast-leadership',
    role: 'IGL',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side KAST Leadership',
    weight: 0.15,
    baseline: 0.72,
    description: 'CT-side KAST leadership baseline',
    csvDataSource: 'kast_ct_side',
    calculationFormula: 'kast_ct_side'
  },
  {
    id: 'igl-rcs-ct-economic-discipline',
    role: 'IGL',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Economic Discipline',
    weight: 0.10,
    baseline: 0.3,
    description: 'CT-side economic discipline in pistol rounds',
    csvDataSource: 'pistol_kills, eco_rounds',
    calculationFormula: 'pistol_kills / eco_rounds'
  },

  // AWP Role - T-SIDE COMPONENTS (from authentic documentation)
  {
    id: 'awp-rcs-t-opening-success',
    role: 'AWP',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Opening Success',
    weight: 0.35,
    baseline: 0.55,
    description: 'T-side opening duel success rate',
    csvDataSource: 't_first_kills, t_first_deaths',
    calculationFormula: 't_first_kills / (t_first_kills + t_first_deaths)'
  },
  {
    id: 'awp-rcs-t-adr-performance',
    role: 'AWP',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side AWP ADR Performance',
    weight: 0.30,
    baseline: 85,
    description: 'T-side average damage per round for AWP role',
    csvDataSource: 'adr_t_side',
    calculationFormula: 'adr_t_side / 85'
  },
  {
    id: 'awp-rcs-t-multi-kill-impact',
    role: 'AWP',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Multi-kill Impact',
    weight: 0.20,
    baseline: 1.0,
    description: 'Weighted multi-kill impact for T-side AWP',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '2k × 2.0 + 3k × 2.5 + 4k × 3.0 + 5k × 3.5'
  },
  {
    id: 'awp-rcs-t-trade-avoidance',
    role: 'AWP',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Trade Avoidance',
    weight: 0.15,
    baseline: 0.7,
    description: 'T-side trade death avoidance percentage',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '1 - (trade_deaths / deaths)'
  },

  // AWP Role - CT-SIDE COMPONENTS (from authentic documentation)
  {
    id: 'awp-rcs-ct-opening-success',
    role: 'AWP',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Opening Success',
    weight: 0.35,
    baseline: 0.60,
    description: 'CT-side opening duel success rate',
    csvDataSource: 'ct_first_kills, ct_first_deaths',
    calculationFormula: 'ct_first_kills / (ct_first_kills + ct_first_deaths)'
  },
  {
    id: 'awp-rcs-ct-adr-performance',
    role: 'AWP',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side AWP ADR Performance',
    weight: 0.30,
    baseline: 85,
    description: 'CT-side average damage per round for AWP role',
    csvDataSource: 'adr_ct_side',
    calculationFormula: 'adr_ct_side / 85'
  },
  {
    id: 'awp-rcs-ct-multi-kill-defense',
    role: 'AWP',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Multi-kill Defense',
    weight: 0.20,
    baseline: 1.0,
    description: 'Weighted multi-kill defense impact for CT-side AWP',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '2k × 1.8 + 3k × 2.2 + 4k × 2.6 + 5k × 3.0'
  },
  {
    id: 'awp-rcs-ct-position-hold',
    role: 'AWP',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Position Hold',
    weight: 0.15,
    baseline: 0.75,
    description: 'CT-side position holding effectiveness',
    csvDataSource: 'kast_ct_side',
    calculationFormula: 'kast_ct_side / 0.75'
  },

  // Spacetaker Role - T-SIDE RCS Components (from authentic documentation)
  {
    id: 'spacetaker-rcs-t-adr-combat',
    role: 'Spacetaker',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side ADR Combat Performance',
    weight: 0.35,
    baseline: 80,
    description: 'T-side ADR combat performance',
    csvDataSource: 'adr_t_side',
    calculationFormula: 'adr_t_side / 80'
  },
  {
    id: 'spacetaker-rcs-t-entry-success',
    role: 'Spacetaker',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Entry Frag Success Rate',
    weight: 0.25,
    baseline: 0.5,
    description: 'T-side entry frag success rate',
    csvDataSource: 't_first_kills, t_first_deaths',
    calculationFormula: 't_first_kills / (t_first_kills + t_first_deaths)'
  },
  {
    id: 'spacetaker-rcs-t-trade-generation',
    role: 'Spacetaker',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Trade Kill Generation',
    weight: 0.20,
    baseline: 0.3,
    description: 'T-side trade kills per total kills ratio',
    csvDataSource: 'trade_kills, kills',
    calculationFormula: 'trade_kills / kills'
  },
  {
    id: 'spacetaker-rcs-t-multi-context',
    role: 'Spacetaker',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side Multi-kill Context',
    weight: 0.15,
    baseline: 1.0,
    description: 'Weighted multi-kill context for T-side entry role',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '2k × 1.6 + 3k × 2.0 + 4k × 2.4 + 5k × 2.8'
  },
  {
    id: 'spacetaker-rcs-t-kast-foundation',
    role: 'Spacetaker',
    component: 'RCS',
    side: 't',
    metricName: 'T-Side KAST Foundation',
    weight: 0.05,
    baseline: 0.72,
    description: 'T-side KAST baseline consistency',
    csvDataSource: 'kast_t_side',
    calculationFormula: 'kast_t_side'
  },

  // Spacetaker Role - CT-SIDE RCS Components (from authentic documentation)
  {
    id: 'spacetaker-rcs-ct-adr-combat',
    role: 'Spacetaker',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side ADR Combat Performance',
    weight: 0.35,
    baseline: 80,
    description: 'CT-side aggressive ADR combat performance',
    csvDataSource: 'adr_ct_side',
    calculationFormula: 'adr_ct_side / 80'
  },
  {
    id: 'spacetaker-rcs-ct-entry-denial',
    role: 'Spacetaker',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Entry Denial Success Rate',
    weight: 0.25,
    baseline: 0.55,
    description: 'CT-side entry denial success rate',
    csvDataSource: 'ct_first_kills, ct_first_deaths',
    calculationFormula: 'ct_first_kills / (ct_first_kills + ct_first_deaths)'
  },
  {
    id: 'spacetaker-rcs-ct-trade-generation',
    role: 'Spacetaker',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Trade Kill Generation',
    weight: 0.20,
    baseline: 0.3,
    description: 'CT-side trade kills per total kills ratio',
    csvDataSource: 'trade_kills, kills',
    calculationFormula: 'trade_kills / kills'
  },
  {
    id: 'spacetaker-rcs-ct-multi-context',
    role: 'Spacetaker',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side Multi-kill Context',
    weight: 0.15,
    baseline: 1.0,
    description: 'Weighted multi-kill context for CT-side aggressive role',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6'
  },
  {
    id: 'spacetaker-rcs-ct-kast-foundation',
    role: 'Spacetaker',
    component: 'RCS',
    side: 'ct',
    metricName: 'CT-Side KAST Foundation',
    weight: 0.05,
    baseline: 0.72,
    description: 'CT-side KAST baseline consistency',
    csvDataSource: 'kast_ct_side',
    calculationFormula: 'kast_ct_side'
  },

  // Lurker Role - T-SIDE ONLY (from authentic documentation)
  {
    id: 'lurker-rcs-nonentry-impact',
    role: 'Lurker', 
    component: 'RCS',
    metricName: 'Non-Entry Impact',
    weight: 0.30,
    baseline: 1.5,
    description: 'Non-entry kills per T-side rounds won',
    csvDataSource: 'kills, t_first_kills, t_rounds_won',
    calculationFormula: '(kills - t_first_kills) / t_rounds_won'
  },
  {
    id: 'lurker-rcs-kast-lurk-foundation',
    role: 'Lurker',
    component: 'RCS', 
    metricName: 'KAST Lurk Foundation',
    weight: 0.25,
    baseline: 0.72,
    description: 'T-side KAST baseline metric',
    csvDataSource: 'kast_t_side',
    calculationFormula: 'kast_t_side'
  },
  {
    id: 'lurker-rcs-multi-lurk-context',
    role: 'Lurker',
    component: 'RCS',
    metricName: 'Multi-kill Lurk Context',
    weight: 0.20,
    baseline: 1.0,
    description: 'Weighted multi-kill context for lurker role',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '2k × 1.8 + 3k × 2.2 + 4k × 2.6 + 5k × 3.0'
  },
  {
    id: 'lurker-rcs-trade-avoidance',
    role: 'Lurker',
    component: 'RCS',
    metricName: 'Trade Avoidance',
    weight: 0.15,
    baseline: 0.7,
    description: 'Trade death avoidance percentage',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '1 - (trade_deaths / deaths)'
  },
  {
    id: 'lurker-rcs-flash-victim-elimination',
    role: 'Lurker',
    component: 'RCS',
    metricName: 'Flash Victim Elimination',
    weight: 0.10,
    baseline: 0.1,
    description: 'Flash victim kills per total kills',
    csvDataSource: 'victim_blind_kills, kills',
    calculationFormula: 'victim_blind_kills / kills'
  },

  // Anchor Role - CT-SIDE ONLY (from authentic documentation)
  {
    id: 'anchor-rcs-utility-effectiveness',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Utility Damage Effectiveness',
    weight: 0.35,
    baseline: 1500,
    description: 'CT-side utility damage effectiveness',
    csvDataSource: 'ct_total_util_dmg',
    calculationFormula: 'ct_total_util_dmg / 1500'
  },
  {
    id: 'anchor-rcs-site-hold-success',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Site Hold Success',
    weight: 0.30,
    baseline: 0.6,
    description: 'CT-side site hold success rate',
    csvDataSource: 'ct_first_kills, ct_first_deaths',
    calculationFormula: 'ct_first_kills / (ct_first_kills + ct_first_deaths)'
  },
  {
    id: 'anchor-rcs-kast-anchor-foundation',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'KAST Anchor Foundation',
    weight: 0.20,
    baseline: 0.72,
    description: 'CT-side position holding KAST',
    csvDataSource: 'kast_ct_side',
    calculationFormula: 'kast_ct_side'
  },
  {
    id: 'anchor-rcs-multi-defense',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Multi-kill Defense',
    weight: 0.10,
    baseline: 1.0,
    description: 'Weighted multi-kill defense context',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '2k × 1.2 + 3k × 1.5 + 4k × 1.8 + 5k × 2.1'
  },
  {
    id: 'anchor-rcs-trade-avoidance-ct',
    role: 'Anchor',
    component: 'RCS',
    metricName: 'Trade Avoidance',
    weight: 0.05,
    baseline: 0.7,
    description: 'CT-side trade death avoidance',
    csvDataSource: 'trade_deaths, deaths',
    calculationFormula: '1 - (trade_deaths / deaths)'
  },

  // Support Role - T-SIDE ONLY (from authentic documentation)
  {
    id: 'support-rcs-utility-damage-impact',
    role: 'Support',
    component: 'RCS',
    metricName: 'Utility Damage Impact',
    weight: 0.35,
    baseline: 1800,
    description: 'T-side utility damage impact',
    csvDataSource: 't_total_util_dmg',
    calculationFormula: 't_total_util_dmg / 1800'
  },
  {
    id: 'support-rcs-flash-assist-efficiency',
    role: 'Support',
    component: 'RCS',
    metricName: 'Flash Assist Efficiency',
    weight: 0.25,
    baseline: 0.4,
    description: 'Flash assists per flashes thrown efficiency',
    csvDataSource: 'assisted_flashes, flashes_thrown',
    calculationFormula: 'assisted_flashes / flashes_thrown'
  },
  {
    id: 'support-rcs-trade-support-generation',
    role: 'Support',
    component: 'RCS',
    metricName: 'Trade Support Generation',
    weight: 0.20,
    baseline: 0.3,
    description: 'Trade kills per assists ratio',
    csvDataSource: 'trade_kills, assists',
    calculationFormula: 'trade_kills / assists'
  },
  {
    id: 'support-rcs-kast-support-foundation',
    role: 'Support',
    component: 'RCS',
    metricName: 'KAST Support Foundation',
    weight: 0.15,
    baseline: 0.72,
    description: 'T-side team utility KAST consistency',
    csvDataSource: 'kast_t_side',
    calculationFormula: 'kast_t_side'
  },
  {
    id: 'support-rcs-economic-support',
    role: 'Support',
    component: 'RCS',
    metricName: 'Economic Support',
    weight: 0.05,
    baseline: 0.25,
    description: 'Pistol kills per eco rounds support',
    csvDataSource: 'pistol_kills, eco_rounds',
    calculationFormula: 'pistol_kills / eco_rounds'
  },

  // Rotator Role - CT-SIDE ONLY (from authentic documentation)
  {
    id: 'rotator-rcs-adr-performance',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'ADR Rotator Performance',
    weight: 0.30,
    baseline: 75, // flexible positioning
    description: 'CT-side flexible positioning ADR',
    csvDataSource: 'adr_ct_side',
    calculationFormula: 'adr_ct_side / 75'
  },
  {
    id: 'rotator-rcs-entry-denial-success',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'Entry Denial Success',
    weight: 0.25,
    baseline: 0.55,
    description: 'CT-side entry denial success rate',
    csvDataSource: 'ct_first_kills, ct_first_deaths',
    calculationFormula: 'ct_first_kills / (ct_first_kills + ct_first_deaths)'
  },
  {
    id: 'rotator-rcs-kast-rotation-foundation',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'KAST Rotation Foundation',
    weight: 0.20,
    baseline: 0.72,
    description: 'CT-side rotation consistency',
    csvDataSource: 'kast_ct_side',
    calculationFormula: 'kast_ct_side'
  },
  {
    id: 'rotator-rcs-trade-efficiency',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'Trade Efficiency',
    weight: 0.15,
    baseline: 0.5,
    description: 'Trade kill efficiency ratio',
    csvDataSource: 'trade_kills, trade_deaths',
    calculationFormula: 'trade_kills / (trade_kills + trade_deaths)'
  },
  {
    id: 'rotator-rcs-utility-damage-impact-ct',
    role: 'Rotator',
    component: 'RCS',
    metricName: 'Utility Damage Impact',
    weight: 0.10,
    baseline: 1200,
    description: 'CT-side utility effectiveness',
    csvDataSource: 'ct_total_util_dmg',
    calculationFormula: 'ct_total_util_dmg / 1200'
  }
];

// ICF (Individual Combat Factor) Components - CORRECTED authentic formula
export const ICF_COMPONENTS: PIVComponent[] = [
  {
    id: 'icf-adr',
    role: 'All',
    component: 'ICF',
    metricName: 'ADR Factor',
    weight: 0.35,
    baseline: 100,
    description: 'Average Damage Rating normalized',
    csvDataSource: 'adr_t_side, adr_ct_side',
    calculationFormula: 'adr / 100'
  },
  {
    id: 'icf-kast',
    role: 'All',
    component: 'ICF',
    metricName: 'Authentic KAST',
    weight: 0.35,
    baseline: 0.72,
    description: 'Kill/Assist/Survive/Trade factor',
    csvDataSource: 'kast_t_side, kast_ct_side',
    calculationFormula: '(kast_t_side + kast_ct_side) / 2'
  },
  {
    id: 'icf-kd-factor',
    role: 'All',
    component: 'ICF',
    metricName: 'K/D Factor',
    weight: 0.20,
    baseline: 1.0,
    description: 'Kill/Death ratio normalized',
    csvDataSource: 'kills, deaths',
    calculationFormula: 'kills / deaths'
  },
  {
    id: 'icf-trade-efficiency',
    role: 'All',
    component: 'ICF',
    metricName: 'Trade Efficiency',
    weight: 0.10,
    baseline: 0.5,
    description: 'Trade kill efficiency factor',
    csvDataSource: 'trade_kills, trade_deaths',
    calculationFormula: 'trade_kills / (trade_kills + trade_deaths)'
  }
];

// Basic Score Components
export const BASIC_SCORE_COMPONENTS: PIVComponent[] = [
  {
    id: 'basic-adr',
    role: 'All',
    component: 'BasicScore',
    metricName: 'Base ADR',
    weight: 0.30,
    baseline: 72,
    description: 'Base Average Damage Rating',
    csvDataSource: 'adr_t_side, adr_ct_side',
    calculationFormula: '(adr_t_side + adr_ct_side) / 2'
  },
  {
    id: 'basic-kd',
    role: 'All',
    component: 'BasicScore',
    metricName: 'Base K/D',
    weight: 0.25,
    baseline: 1.05,
    description: 'Base Kill/Death ratio',
    csvDataSource: 'kills, deaths',
    calculationFormula: 'kills / deaths'
  },
  {
    id: 'basic-kast',
    role: 'All',
    component: 'BasicScore',
    metricName: 'Base KAST',
    weight: 0.25,
    baseline: 0.72,
    description: 'Base KAST percentage',
    csvDataSource: 'kast_t_side, kast_ct_side',
    calculationFormula: '(kast_t_side + kast_ct_side) / 2'
  },
  {
    id: 'basic-multikill',
    role: 'All',
    component: 'BasicScore',
    metricName: 'Base Multi-kill',
    weight: 0.20,
    baseline: 1.0,
    description: 'Base multi-kill performance',
    csvDataSource: '2k, 3k, 4k, 5k',
    calculationFormula: '(2k + 3k + 4k + 5k)'
  }
];

// PIV Formula Implementation with AUTHENTIC formulas from /flamez-calculation documentation
export const PIV_FORMULA_EXPLANATION = {
  formula: 'T-Side PIV = T-RCS + (ICF × SC × OSM × BasicScore), CT-Side PIV = CT-RCS + (ICF × SC × OSM × BasicScore), Overall PIV = (T-Side + CT-Side) / 2',
  correctedICFFormula: 'ICF = (ADR/100 × 0.35) + (AuthenticKAST × 0.35) + (K/D_Factor × 0.20) + (TradeEfficiency × 0.10)',
  components: {
    RCS: 'Role Context Situational - AUTHENTIC side-specific performance metrics from documentation',
    BasicScore: 'Fundamental performance metrics - ADR, KAST, K/D ratio, multi-kill counts',
    ICF: 'Individual Combat Factor - CORRECTED formula using authentic components',
    SC: 'Situational Context - Additive context modifier',
    OSM: 'Opponent Strength Modifier - Dynamic opponent scaling'
  },
  sideSpecificRoles: {
    tSideOnly: ['Spacetaker', 'Lurker', 'Support'],
    ctSideOnly: ['Anchor', 'Rotator'],
    bothSides: ['IGL', 'AWP']
  }
};