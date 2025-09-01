import { PlayerWithPIV, PlayerRole } from "@shared/schema";

/**
 * Authentic Team Impact Rating (TIR) Calculator
 * Based on complete TIR documentation with compositional coherence analysis
 */

// Team archetype coefficients based on tournament analysis
const TEAM_ARCHETYPES = {
  'Aggression-Heavy': {
    roles: [PlayerRole.Spacetaker, PlayerRole.AWP, PlayerRole.Support],
    coefficient: 1.15,
    example_teams: ['FaZe', 'MOUZ']
  },
  'Structured-Control': {
    roles: [PlayerRole.IGL, PlayerRole.Anchor, PlayerRole.Support],
    coefficient: 1.10,
    example_teams: ['Vitality', 'Navi']
  },
  'Adaptive-Hybrid': {
    roles: [PlayerRole.IGL, PlayerRole.AWP, PlayerRole.Lurker],
    coefficient: 1.12,
    example_teams: ['Team Spirit', 'MongolZ']
  }
};

// Synergy coefficients between role pairs (authentic tournament data)
const SYNERGY_MATRIX: Record<PlayerRole, Partial<Record<PlayerRole, number>>> = {
  [PlayerRole.IGL]: {
    [PlayerRole.AWP]: 0.85,
    [PlayerRole.Spacetaker]: 0.82,
    [PlayerRole.Support]: 0.90,
    [PlayerRole.Anchor]: 0.88,
    [PlayerRole.Lurker]: 0.75,
    [PlayerRole.Rotator]: 0.78
  },
  [PlayerRole.AWP]: {
    [PlayerRole.Spacetaker]: 0.88,
    [PlayerRole.Support]: 0.85,
    [PlayerRole.Anchor]: 0.80,
    [PlayerRole.Lurker]: 0.78,
    [PlayerRole.Rotator]: 0.82
  },
  [PlayerRole.Spacetaker]: {
    [PlayerRole.Support]: 0.92,
    [PlayerRole.Anchor]: 0.75,
    [PlayerRole.Lurker]: 0.80,
    [PlayerRole.Rotator]: 0.85
  },
  [PlayerRole.Support]: {
    [PlayerRole.Anchor]: 0.88,
    [PlayerRole.Lurker]: 0.82,
    [PlayerRole.Rotator]: 0.88
  },
  [PlayerRole.Anchor]: {
    [PlayerRole.Lurker]: 0.70,
    [PlayerRole.Rotator]: 0.75
  },
  [PlayerRole.Lurker]: {
    [PlayerRole.Rotator]: 0.72
  },
  [PlayerRole.Rotator]: {}
};

// Anti-synergy penalties for missing critical roles
const ANTI_SYNERGY_PENALTIES = {
  NO_IGL: 0.75,        // -25% severe coordination loss
  NO_SPACETAKER: 0.82, // -18% critical aggression/opening loss
  NO_AWP: 0.92,        // -8% opening pick disadvantage
  NO_ANCHOR: 0.88,     // -12% CT-side weakness
  MULTIPLE_SAME_ROLE: 0.95 // -5% role redundancy
};

/**
 * Calculate Team Impact Rating (TIR) using compositional coherence analysis
 */
export function calculateTeamTIR(players: PlayerWithPIV[]): {
  tir: number;
  tirScale100: number;
  breakdown: {
    baseTIR: number;
    synergyCoefficient: number;
    economicModifier: number;
    antiSynergyPenalties: number;
    archetypeBonus: number;
  };
  analysis: {
    archetype: string;
    roleDistribution: Record<string, number>;
    missingRoles: PlayerRole[];
    synergyPairs: Array<{roles: string[], coefficient: number}>;
  };
} {
  if (players.length === 0) {
    return {
      tir: 0,
      tirScale100: 0,
      breakdown: {
        baseTIR: 0,
        synergyCoefficient: 0,
        economicModifier: 0,
        antiSynergyPenalties: 0,
        archetypeBonus: 0
      },
      analysis: {
        archetype: 'Unknown',
        roleDistribution: {},
        missingRoles: [],
        synergyPairs: []
      }
    };
  }

  // Step 1: Calculate Base TIR from individual PIVs
  const totalPIV = players.reduce((sum, player) => sum + player.piv, 0);
  const baseTIR = totalPIV / players.length; // Average PIV as base

  // Step 2: Analyze role distribution
  const roleDistribution = analyzeRoleDistribution(players);
  const teamArchetype = determineTeamArchetype(roleDistribution);
  
  // Step 3: Calculate synergy coefficients
  const synergyCoefficient = calculateSynergyCoefficient(players);
  
  // Step 4: Apply economic modifier (placeholder - requires round data)
  const economicModifier = 1.0; // Will be enhanced with CT_buy_type/T_buy_type data
  
  // Step 5: Apply anti-synergy penalties
  const antiSynergyPenalties = calculateAntiSynergyPenalties(roleDistribution);
  
  // Step 6: Apply archetype bonus
  const archetypeBonus = getArchetypeBonus(teamArchetype, roleDistribution);

  // Final TIR calculation
  const economicTIR = baseTIR * (0.9 + 0.1 * economicModifier);
  const finalTIR = economicTIR * synergyCoefficient * antiSynergyPenalties * archetypeBonus;
  
  // Convert to 0-100 scale
  const tirScale100 = Math.min(100, Math.max(0, (finalTIR / 8.5) * 100));

  return {
    tir: Math.round(finalTIR * 100) / 100,
    tirScale100: Math.round(tirScale100 * 100) / 100,
    breakdown: {
      baseTIR: Math.round(baseTIR * 100) / 100,
      synergyCoefficient: Math.round(synergyCoefficient * 1000) / 1000,
      economicModifier: economicModifier,
      antiSynergyPenalties: Math.round(antiSynergyPenalties * 1000) / 1000,
      archetypeBonus: Math.round(archetypeBonus * 1000) / 1000
    },
    analysis: {
      archetype: teamArchetype,
      roleDistribution,
      missingRoles: findMissingCriticalRoles(roleDistribution),
      synergyPairs: calculateSynergyPairs(players)
    }
  };
}

/**
 * Analyze role distribution in the team
 */
function analyzeRoleDistribution(players: PlayerWithPIV[]): Record<string, number> {
  const distribution: Record<string, number> = {};
  
  Object.values(PlayerRole).forEach(role => {
    distribution[role] = players.filter(p => p.role === role).length;
  });
  
  return distribution;
}

/**
 * Determine team archetype based on role composition
 */
function determineTeamArchetype(roleDistribution: Record<string, number>): string {
  let bestMatch = 'Unknown';
  let highestScore = 0;

  Object.entries(TEAM_ARCHETYPES).forEach(([archetype, config]) => {
    const score = config.roles.reduce((sum, role) => {
      return sum + (roleDistribution[role] || 0);
    }, 0);
    
    if (score > highestScore) {
      highestScore = score;
      bestMatch = archetype;
    }
  });

  return bestMatch;
}

/**
 * Calculate synergy coefficient based on role pairs
 */
function calculateSynergyCoefficient(players: PlayerWithPIV[]): number {
  if (players.length < 2) return 1.0;

  let totalSynergy = 0;
  let pairCount = 0;

  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const role1 = players[i].role;
      const role2 = players[j].role;
      
      const synergy = getSynergyBetweenRoles(role1, role2);
      totalSynergy += synergy;
      pairCount++;
    }
  }

  return pairCount > 0 ? totalSynergy / pairCount : 1.0;
}

/**
 * Get synergy coefficient between two roles
 */
function getSynergyBetweenRoles(role1: PlayerRole, role2: PlayerRole): number {
  if (role1 === role2) return 0.95; // Same role penalty
  
  const matrix1 = SYNERGY_MATRIX[role1];
  const matrix2 = SYNERGY_MATRIX[role2];
  
  if (matrix1 && matrix1[role2]) {
    return matrix1[role2];
  }
  
  if (matrix2 && matrix2[role1]) {
    return matrix2[role1];
  }
  
  throw new Error(`🔴 MISSING DATA: No synergy data found for role pair ${role1}-${role2} - requires authentic synergy matrix data`);
}

/**
 * Calculate anti-synergy penalties for role composition issues
 */
function calculateAntiSynergyPenalties(roleDistribution: Record<string, number>): number {
  let penalty = 1.0;

  // No IGL penalty (severe)
  if ((roleDistribution[PlayerRole.IGL] || 0) === 0) {
    penalty *= ANTI_SYNERGY_PENALTIES.NO_IGL;
  }

  // No Spacetaker penalty (critical for aggression)
  if ((roleDistribution[PlayerRole.Spacetaker] || 0) === 0) {
    penalty *= ANTI_SYNERGY_PENALTIES.NO_SPACETAKER;
  }

  // No AWP penalty (opening disadvantage)
  if ((roleDistribution[PlayerRole.AWP] || 0) === 0) {
    penalty *= ANTI_SYNERGY_PENALTIES.NO_AWP;
  }

  // No Anchor penalty (CT-side weakness)
  if ((roleDistribution[PlayerRole.Anchor] || 0) === 0) {
    penalty *= ANTI_SYNERGY_PENALTIES.NO_ANCHOR;
  }

  // Multiple same role penalty
  Object.values(roleDistribution).forEach(count => {
    if (count > 2) { // More than 2 players in same role
      penalty *= Math.pow(ANTI_SYNERGY_PENALTIES.MULTIPLE_SAME_ROLE, count - 2);
    }
  });

  return penalty;
}

/**
 * Get archetype bonus based on team composition
 */
function getArchetypeBonus(archetype: string, roleDistribution: Record<string, number>): number {
  const archetypeConfig = TEAM_ARCHETYPES[archetype as keyof typeof TEAM_ARCHETYPES];
  
  if (!archetypeConfig) return 1.0;
  
  // Check how well the team matches the archetype
  const matchScore = archetypeConfig.roles.reduce((score, role) => {
    return score + Math.min(1, roleDistribution[role] || 0);
  }, 0);
  
  const maxScore = archetypeConfig.roles.length;
  const matchPercentage = matchScore / maxScore;
  
  // Apply bonus based on how well team matches archetype
  return 1.0 + (archetypeConfig.coefficient - 1.0) * matchPercentage;
}

/**
 * Find missing critical roles
 */
function findMissingCriticalRoles(roleDistribution: Record<string, number>): PlayerRole[] {
  const criticalRoles = [PlayerRole.IGL, PlayerRole.AWP, PlayerRole.Spacetaker, PlayerRole.Anchor];
  
  return criticalRoles.filter(role => (roleDistribution[role] || 0) === 0);
}

/**
 * Calculate synergy pairs for analysis
 */
function calculateSynergyPairs(players: PlayerWithPIV[]): Array<{roles: string[], coefficient: number}> {
  const pairs: Array<{roles: string[], coefficient: number}> = [];
  
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const role1 = players[i].role;
      const role2 = players[j].role;
      const coefficient = getSynergyBetweenRoles(role1, role2);
      
      pairs.push({
        roles: [role1, role2],
        coefficient: Math.round(coefficient * 1000) / 1000
      });
    }
  }
  
  return pairs.sort((a, b) => b.coefficient - a.coefficient);
}