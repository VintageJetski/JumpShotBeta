// Default PIV weightings for all roles
export const defaultPivWeightings = [
  // Support Role Weightings
  { id: 'support-fragging', role: 'Support', metricName: 'Base Fragging', weight: 0.4, baseline: 1.2, cap: 0.8, description: 'K/D ratio performance baseline' },
  { id: 'support-utility', role: 'Support', metricName: 'Utility Impact', weight: 0.2, baseline: 300, cap: 0.4, description: 'Utility damage per match' },
  { id: 'support-team', role: 'Support', metricName: 'Team Support', weight: 0.2, baseline: 20, cap: 0.3, description: 'Flash assists and trades' },
  { id: 'support-kast', role: 'Support', metricName: 'KAST Foundation', weight: 0.2, baseline: 0.7, cap: 0.4, description: 'Kill/Assist/Survive/Trade percentage' },

  // AWP Role Weightings
  { id: 'awp-adr', role: 'AWP', metricName: 'ADR Performance', weight: 0.5, baseline: 85, cap: 1.0, description: 'Average damage per round' },
  { id: 'awp-opening', role: 'AWP', metricName: 'Opening Picks', weight: 0.3, baseline: 0.5, cap: 0.8, description: 'First kill success rate' },
  { id: 'awp-multi', role: 'AWP', metricName: 'Multi-kill Context', weight: 0.1, baseline: 0.15, cap: 0.5, description: 'Multi-kill rounds per match' },
  { id: 'awp-trade', role: 'AWP', metricName: 'Trade Avoidance', weight: 0.1, baseline: 0.6, cap: 0.3, description: 'Survival after engagements' },

  // Spacetaker Role Weightings
  { id: 'spacetaker-adr', role: 'Spacetaker', metricName: 'ADR Combat', weight: 0.4, baseline: 90, cap: 1.0, description: 'T-side damage per round' },
  { id: 'spacetaker-entry', role: 'Spacetaker', metricName: 'Entry Success', weight: 0.3, baseline: 0.4, cap: 0.6, description: 'T-side first kill rate' },
  { id: 'spacetaker-trade', role: 'Spacetaker', metricName: 'Trade Generation', weight: 0.15, baseline: 0.25, cap: 0.4, description: 'Trade kills per kill' },
  { id: 'spacetaker-multi', role: 'Spacetaker', metricName: 'Multi-kill Impact', weight: 0.1, baseline: 0.2, cap: 0.5, description: 'Multi-kill conversion' },
  { id: 'spacetaker-kast', role: 'Spacetaker', metricName: 'KAST Foundation', weight: 0.05, baseline: 0.65, cap: 0.2, description: 'T-side consistency' },

  // Lurker Role Weightings
  { id: 'lurker-nonentry', role: 'Lurker', metricName: 'Non-Entry Impact', weight: 0.3, baseline: 1.5, cap: 0.6, description: 'Kills outside entry fragging' },
  { id: 'lurker-kast', role: 'Lurker', metricName: 'KAST Foundation', weight: 0.25, baseline: 0.65, cap: 0.4, description: 'T-side consistency' },
  { id: 'lurker-multi', role: 'Lurker', metricName: 'Multi-kill Context', weight: 0.2, baseline: 0.15, cap: 0.5, description: 'Clutch situations' },
  { id: 'lurker-trade', role: 'Lurker', metricName: 'Trade Avoidance', weight: 0.15, baseline: 0.6, cap: 0.3, description: 'Survival rate' },
  { id: 'lurker-flash', role: 'Lurker', metricName: 'Flash Elimination', weight: 0.1, baseline: 0.15, cap: 0.3, description: 'Kills while enemies flashed' },

  // Anchor Role Weightings
  { id: 'anchor-utility', role: 'Anchor', metricName: 'Utility Effectiveness', weight: 0.3, baseline: 200, cap: 0.6, description: 'Defensive utility damage per match' },
  { id: 'anchor-hold', role: 'Anchor', metricName: 'Site Hold Success', weight: 0.25, baseline: 0.45, cap: 0.6, description: 'CT-side first kill rate' },
  { id: 'anchor-kast', role: 'Anchor', metricName: 'KAST Foundation', weight: 0.25, baseline: 0.7, cap: 0.4, description: 'CT-side consistency' },
  { id: 'anchor-multi', role: 'Anchor', metricName: 'Multi-kill Defense', weight: 0.15, baseline: 0.15, cap: 0.5, description: 'Defensive multi-kills' },
  { id: 'anchor-survival', role: 'Anchor', metricName: 'Survival Rate', weight: 0.05, baseline: 0.6, cap: 0.2, description: 'Post-engagement survival' },

  // IGL Role Weightings
  { id: 'igl-adr', role: 'IGL', metricName: 'Strategic ADR', weight: 0.3, baseline: 75, cap: 0.8, description: 'Overall damage leadership' },
  { id: 'igl-trade', role: 'IGL', metricName: 'Trade Efficiency', weight: 0.25, baseline: 0.5, cap: 0.4, description: 'Trade kill success' },
  { id: 'igl-coordination', role: 'IGL', metricName: 'Team Coordination', weight: 0.2, baseline: 2.0, cap: 0.4, description: 'Assists and team plays per round' },
  { id: 'igl-kast', role: 'IGL', metricName: 'Leadership KAST', weight: 0.15, baseline: 0.65, cap: 0.4, description: 'Overall consistency' },
  { id: 'igl-economic', role: 'IGL', metricName: 'Economic Discipline', weight: 0.1, baseline: 0.1, cap: 0.3, description: 'Pistol round performance' }
];