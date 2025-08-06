// PIV Formula: ((RCS × 0.5 + BasicScore × 0.5) × ICF + SC) × OSM
// Complete PIV weighting system with all formula components

// Core PIV Formula Weightings
export const pivFormulaWeights = {
  rcsWeight: 0.5,        // RCS contribution to core calculation
  basicScoreWeight: 0.5, // BasicScore contribution to core calculation
  icfMultiplier: 1.0,    // Impact Context Factor multiplier
  scAdditive: 0.0,       // Situational Context additive
  osmMultiplier: 1.0     // Opponent Strength Modifier multiplier
};

// Role Context Situational (RCS) Components - Role-specific performance metrics
export const rcsComponents = [
  // Support RCS Components
  { id: 'support-rcs-utility', role: 'Support', component: 'RCS', metricName: 'Utility Effectiveness', weight: 0.35, baseline: 300, description: 'Utility damage per match normalized' },
  { id: 'support-rcs-trade', role: 'Support', component: 'RCS', metricName: 'Trade Support', weight: 0.25, baseline: 0.3, description: 'Trade kills per total kills' },
  { id: 'support-rcs-flash', role: 'Support', component: 'RCS', metricName: 'Flash Assists', weight: 0.25, baseline: 2.5, description: 'Flash assists per match' },
  { id: 'support-rcs-econ', role: 'Support', component: 'RCS', metricName: 'Economic Impact', weight: 0.15, baseline: 1.5, description: 'Pistol kills per match' },

  // AWP RCS Components  
  { id: 'awp-rcs-opening', role: 'AWP', component: 'RCS', metricName: 'Opening Duel Success', weight: 0.4, baseline: 0.55, description: 'First kill vs first death ratio' },
  { id: 'awp-rcs-pick', role: 'AWP', component: 'RCS', metricName: 'Pick Potential', weight: 0.3, baseline: 0.4, description: 'AWP kills per round' },
  { id: 'awp-rcs-survival', role: 'AWP', component: 'RCS', metricName: 'Survival Rate', weight: 0.2, baseline: 0.65, description: 'Non-traded death percentage' },
  { id: 'awp-rcs-multi', role: 'AWP', component: 'RCS', metricName: 'Multi-frag Potential', weight: 0.1, baseline: 0.15, description: 'Multi-kill rounds per match' },

  // Spacetaker RCS Components
  { id: 'spacetaker-rcs-entry', role: 'Spacetaker', component: 'RCS', metricName: 'Entry Success', weight: 0.4, baseline: 0.45, description: 'T-side opening kill rate' },
  { id: 'spacetaker-rcs-trade', role: 'Spacetaker', component: 'RCS', metricName: 'Trade Follow-up', weight: 0.25, baseline: 0.6, description: 'Trade kills generated per death' },
  { id: 'spacetaker-rcs-multi', role: 'Spacetaker', component: 'RCS', metricName: 'Multi-kill Conversion', weight: 0.2, baseline: 0.2, description: 'Multi-kill percentage' },
  { id: 'spacetaker-rcs-timing', role: 'Spacetaker', component: 'RCS', metricName: 'Execute Timing', weight: 0.15, baseline: 0.7, description: 'T-side KAST performance' },

  // Lurker RCS Components
  { id: 'lurker-rcs-isolation', role: 'Lurker', component: 'RCS', metricName: 'Isolation Kills', weight: 0.35, baseline: 1.2, description: 'Non-entry kills per round' },
  { id: 'lurker-rcs-timing', role: 'Lurker', component: 'RCS', metricName: 'Timing Success', weight: 0.25, baseline: 0.15, description: 'Flashed victim eliminations' },
  { id: 'lurker-rcs-multi', role: 'Lurker', component: 'RCS', metricName: 'Clutch Potential', weight: 0.25, baseline: 0.2, description: 'Multi-kill situations' },
  { id: 'lurker-rcs-survival', role: 'Lurker', component: 'RCS', metricName: 'Survival Impact', weight: 0.15, baseline: 0.6, description: 'Trade death avoidance' },

  // Anchor RCS Components
  { id: 'anchor-rcs-hold', role: 'Anchor', component: 'RCS', metricName: 'Site Defense', weight: 0.35, baseline: 0.5, description: 'CT-side opening success rate' },
  { id: 'anchor-rcs-utility', role: 'Anchor', component: 'RCS', metricName: 'Defensive Utility', weight: 0.3, baseline: 200, description: 'Utility damage per match' },
  { id: 'anchor-rcs-retake', role: 'Anchor', component: 'RCS', metricName: 'Retake Success', weight: 0.2, baseline: 0.15, description: 'Multi-kill defense rounds' },
  { id: 'anchor-rcs-discipline', role: 'Anchor', component: 'RCS', metricName: 'Positional Discipline', weight: 0.15, baseline: 0.65, description: 'CT-side KAST foundation' },

  // IGL RCS Components
  { id: 'igl-rcs-coordination', role: 'IGL', component: 'RCS', metricName: 'Team Coordination', weight: 0.35, baseline: 2.5, description: 'Assists per round leadership' },
  { id: 'igl-rcs-trade', role: 'IGL', component: 'RCS', metricName: 'Trade Efficiency', weight: 0.25, baseline: 0.55, description: 'Trade success rate' },
  { id: 'igl-rcs-economic', role: 'IGL', component: 'RCS', metricName: 'Economic Leadership', weight: 0.25, baseline: 1.2, description: 'Pistol round performance' },
  { id: 'igl-rcs-consistency', role: 'IGL', component: 'RCS', metricName: 'Leadership Consistency', weight: 0.15, baseline: 0.65, description: 'Overall KAST performance' }
];

// Basic Score Components - Fundamental performance metrics (ADR, KAST, K/D, Deaths)
export const basicScoreComponents = [
  { id: 'basic-adr', component: 'BasicScore', metricName: 'Average Damage per Round', weight: 0.4, baseline: 72, description: 'Tournament average ADR baseline' },
  { id: 'basic-kast', component: 'BasicScore', metricName: 'KAST Percentage', weight: 0.3, baseline: 0.72, description: 'Tournament average KAST baseline' },
  { id: 'basic-kd', component: 'BasicScore', metricName: 'Kill/Death Ratio', weight: 0.2, baseline: 0.92, description: 'Tournament average K/D baseline' },
  { id: 'basic-deaths', component: 'BasicScore', metricName: 'Death Impact', weight: 0.1, baseline: 125, description: 'Tournament average deaths per match (inverted)' }
];

// Impact Context Factor (ICF) Components - Match context and situational modifiers
export const icfComponents = [
  { id: 'icf-round-type', component: 'ICF', metricName: 'Round Type Weight', weight: 0.3, baseline: 1.0, description: 'Pistol/Eco/Buy round impact modifier' },
  { id: 'icf-score-context', component: 'ICF', metricName: 'Score Context', weight: 0.25, baseline: 1.0, description: 'Round score situation modifier' },
  { id: 'icf-clutch-situation', component: 'ICF', metricName: 'Clutch Context', weight: 0.25, baseline: 1.2, description: 'Outnumbered situation multiplier' },
  { id: 'icf-site-control', component: 'ICF', metricName: 'Site Control Impact', weight: 0.2, baseline: 1.0, description: 'Bomb site control influence' }
];

// Situational Context (SC) Components - Additive context factors
export const scComponents = [
  { id: 'sc-multi-kill', component: 'SC', metricName: 'Multi-kill Bonus', weight: 1.0, baseline: 0.1, description: 'Additional points for multi-frags' },
  { id: 'sc-clutch-bonus', component: 'SC', metricName: 'Clutch Performance Bonus', weight: 1.0, baseline: 0.15, description: 'Clutch round completion bonus' },
  { id: 'sc-economic-impact', component: 'SC', metricName: 'Economic Impact Bonus', weight: 1.0, baseline: 0.05, description: 'Force-buy/save round impact' }
];

// Opponent Strength Modifier (OSM) Components - Dynamic opponent difficulty scaling
export const osmComponents = [
  { id: 'osm-team-rating', component: 'OSM', metricName: 'Opponent Team Rating', weight: 0.6, baseline: 1.0, description: 'Enemy team strength multiplier' },
  { id: 'osm-individual-skill', component: 'OSM', metricName: 'Individual Matchup', weight: 0.3, baseline: 1.0, description: 'Direct opponent skill adjustment' },
  { id: 'osm-map-context', component: 'OSM', metricName: 'Map Context', weight: 0.1, baseline: 1.0, description: 'Map-specific strength modifier' }
];

// Complete PIV weightings combining all components
export const completePivWeightings = [
  ...rcsComponents,
  ...basicScoreComponents,
  ...icfComponents,
  ...scComponents,
  ...osmComponents
];