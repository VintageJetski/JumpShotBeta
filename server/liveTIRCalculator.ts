// Live TIR Calculator - Team Impact Rating with PIV integration
// Implements team synergy calculations using live PIV values and role compositions

import { LivePIVCalculator } from './livePIVCalculator';

export interface TeamComposition {
  teamName: string;
  players: {
    name: string;
    steamId: string;
    tRole: string;
    ctRole: string;
    igl: boolean;
    piv: number;
  }[];
}

export interface TIRBreakdown {
  teamName: string;
  finalTIR: number;
  components: {
    averagePIV: number;
    roleBalance: number;
    synergyBonus: number;
    leadershipFactor: number;
  };
  composition: {
    tSide: Record<string, number>;
    ctSide: Record<string, number>;
    hasIGL: boolean;
    totalPlayers: number;
  };
}

export class LiveTIRCalculator {
  private pivCalculator: LivePIVCalculator;

  constructor() {
    this.pivCalculator = new LivePIVCalculator();
  }

  // Calculate TIR using live PIV values and current weightings
  async calculateTIR(teamComposition: TeamComposition): Promise<TIRBreakdown> {
    const { teamName, players } = teamComposition;

    // 1. Get live PIV values for all players
    const playersWithPIV = players.map(player => ({
      ...player,
      piv: player.piv || 0.5 // Fallback if PIV not available
    }));

    // 2. Calculate average team PIV
    const averagePIV = playersWithPIV.reduce((sum, p) => sum + p.piv, 0) / playersWithPIV.length;

    // 3. Analyze role composition balance
    const tSideRoles = this.analyzeRoleDistribution(playersWithPIV, 'tRole');
    const ctSideRoles = this.analyzeRoleDistribution(playersWithPIV, 'ctRole');
    
    // 4. Calculate role balance score (0-1)
    const roleBalance = this.calculateRoleBalance(tSideRoles, ctSideRoles);

    // 5. Calculate team synergy bonus based on role complementarity
    const synergyBonus = this.calculateSynergyBonus(playersWithPIV, tSideRoles, ctSideRoles);

    // 6. Leadership factor (IGL presence and quality)
    const leadershipFactor = this.calculateLeadershipFactor(playersWithPIV);

    // 7. Final TIR calculation
    // TIR = (AvgPIV × 0.5 + RoleBalance × 0.3 + SynergyBonus × 0.15 + Leadership × 0.05) × 2
    const finalTIR = (
      averagePIV * 0.5 + 
      roleBalance * 0.3 + 
      synergyBonus * 0.15 + 
      leadershipFactor * 0.05
    ) * 2; // Scale to ~0-2 range

    return {
      teamName,
      finalTIR,
      components: {
        averagePIV,
        roleBalance,
        synergyBonus,
        leadershipFactor
      },
      composition: {
        tSide: tSideRoles,
        ctSide: ctSideRoles,
        hasIGL: playersWithPIV.some(p => p.igl),
        totalPlayers: playersWithPIV.length
      }
    };
  }

  private analyzeRoleDistribution(players: any[], roleType: 'tRole' | 'ctRole'): Record<string, number> {
    const roles: Record<string, number> = {};
    
    players.forEach(player => {
      const role = player[roleType] || 'Support';
      roles[role] = (roles[role] || 0) + 1;
    });

    return roles;
  }

  private calculateRoleBalance(tSideRoles: Record<string, number>, ctSideRoles: Record<string, number>): number {
    // Ideal role distribution weights
    const idealDistribution = {
      'AWP': 1,
      'Spacetaker': 2,
      'Lurker': 1,
      'Anchor': 2,
      'Support': 1
    };

    let tSideBalance = this.compareToIdeal(tSideRoles, idealDistribution);
    let ctSideBalance = this.compareToIdeal(ctSideRoles, idealDistribution);

    // Average the balance scores
    return (tSideBalance + ctSideBalance) / 2;
  }

  private compareToIdeal(actual: Record<string, number>, ideal: Record<string, number>): number {
    let totalDeviation = 0;
    let totalIdeal = 0;

    // Calculate deviation from ideal distribution
    Object.keys(ideal).forEach(role => {
      const actualCount = actual[role] || 0;
      const idealCount = ideal[role];
      totalDeviation += Math.abs(actualCount - idealCount);
      totalIdeal += idealCount;
    });

    // Return balance score (1 = perfect, 0 = maximum deviation)
    return Math.max(0, 1 - (totalDeviation / totalIdeal));
  }

  private calculateSynergyBonus(players: any[], tRoles: Record<string, number>, ctRoles: Record<string, number>): number {
    let synergyScore = 0;

    // Synergy bonuses for complementary roles
    const synergyMatrix = {
      'AWP-Spacetaker': 0.15,      // AWP + Entry fraggers
      'Anchor-Support': 0.12,      // Site holders + Utility support  
      'Lurker-IGL': 0.10,          // Information gathering + Calling
      'Support-AWP': 0.08,         // Utility setup for AWP
      'Spacetaker-Support': 0.06   // Entry + Trade support
    };

    // Check for beneficial role combinations
    if ((tRoles['AWP'] || 0) > 0 && (tRoles['Spacetaker'] || 0) > 0) {
      synergyScore += synergyMatrix['AWP-Spacetaker'];
    }
    
    if ((ctRoles['Anchor'] || 0) > 0 && (ctRoles['Support'] || 0) > 0) {
      synergyScore += synergyMatrix['Anchor-Support'];
    }

    const hasIGL = players.some(p => p.igl);
    if (hasIGL && (tRoles['Lurker'] || ctRoles['Lurker'] || 0) > 0) {
      synergyScore += synergyMatrix['Lurker-IGL'];
    }

    // Penalty for role conflicts (too many of same role)
    const maxRoleCount = Math.max(...Object.values(tRoles), ...Object.values(ctRoles));
    if (maxRoleCount > 2) {
      synergyScore -= 0.1 * (maxRoleCount - 2); // Penalty for role stacking
    }

    return Math.max(0, Math.min(1, synergyScore));
  }

  private calculateLeadershipFactor(players: any[]): number {
    const igls = players.filter(p => p.igl);
    
    if (igls.length === 0) {
      return 0.3; // No IGL penalty
    } else if (igls.length === 1) {
      // Single IGL bonus based on their PIV
      const iglPIV = igls[0].piv || 0.5;
      return 0.7 + (iglPIV * 0.3); // Base leadership + PIV bonus
    } else {
      return 0.4; // Multiple IGL penalty (role conflict)
    }
  }

  // Calculate TIR for multiple teams
  async calculateMultipleTeams(teams: TeamComposition[]): Promise<TIRBreakdown[]> {
    const results = [];
    
    for (const team of teams) {
      const tirBreakdown = await this.calculateTIR(team);
      results.push(tirBreakdown);
    }

    // Sort by TIR descending
    return results.sort((a, b) => b.finalTIR - a.finalTIR);
  }
}