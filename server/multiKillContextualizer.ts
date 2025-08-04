import { PlayerRole } from '../shared/schema';

// Multi-kill context interfaces
export interface MultiKillContext {
  killCount: number;
  roundType: 'eco' | 'force' | 'full' | 'anti-eco';
  roundTime: 'early' | 'mid' | 'late';
  playerRole: PlayerRole;
  side: 'ct' | 't';
  weaponType?: 'rifle' | 'awp' | 'pistol' | 'smg';
  isEntryKill: boolean;
  isCleanupKill: boolean;
  isRetakeKill: boolean;
  isDefenseKill: boolean;
}

export interface RoleMultiKillProfile {
  role: PlayerRole;
  entryMultiKillWeight: number;
  defenseMultiKillWeight: number;
  cleanupMultiKillWeight: number;
  retakeMultiKillWeight: number;
  awpMultiKillBonus: number;
  utilitySetupBonus: number;
  lateRoundBonus: number;
}

export class MultiKillContextualizer {
  private roleProfiles: Map<PlayerRole, RoleMultiKillProfile> = new Map();

  constructor() {
    this.initializeRoleProfiles();
  }

  private initializeRoleProfiles(): void {
    // Define role-specific multi-kill weighting profiles based on New Roles Framework
    this.roleProfiles.set(PlayerRole.AWP, {
      role: PlayerRole.AWP,
      entryMultiKillWeight: 1.4,      // AWP entries are highly valuable
      defenseMultiKillWeight: 1.3,    // AWP defensive multi-kills are crucial
      cleanupMultiKillWeight: 0.8,    // Cleanup kills less impressive for AWPers
      retakeMultiKillWeight: 1.2,     // AWP retakes are valuable but risky
      awpMultiKillBonus: 1.5,         // Premium bonus for AWP-specific multi-kills
      utilitySetupBonus: 1.0,         // Standard utility bonus
      lateRoundBonus: 1.1             // Late round AWP multi-kills show clutch skill
    });

    this.roleProfiles.set(PlayerRole.IGL, {
      role: PlayerRole.IGL,
      entryMultiKillWeight: 1.1,      // IGL entries show leadership by example
      defenseMultiKillWeight: 1.0,    // Standard defensive weighting
      cleanupMultiKillWeight: 0.9,    // Cleanup acceptable but not primary role
      retakeMultiKillWeight: 1.1,     // IGL retakes show tactical execution
      awpMultiKillBonus: 1.0,         // No AWP bonus for IGLs
      utilitySetupBonus: 1.2,         // IGLs should coordinate utility setups
      lateRoundBonus: 1.3             // Late round IGL multi-kills are tactical masterpieces
    });

    this.roleProfiles.set(PlayerRole.Spacetaker, {
      role: PlayerRole.Spacetaker,
      entryMultiKillWeight: 1.6,      // Entry multi-kills are the core role function
      defenseMultiKillWeight: 0.9,    // Defense not primary role
      cleanupMultiKillWeight: 1.0,    // Standard cleanup value
      retakeMultiKillWeight: 1.1,     // Retakes show adaptability
      awpMultiKillBonus: 1.0,         // No special AWP bonus
      utilitySetupBonus: 1.1,         // Some utility coordination expected
      lateRoundBonus: 0.9             // Early round entries more valuable
    });

    this.roleProfiles.set(PlayerRole.Lurker, {
      role: PlayerRole.Lurker,
      entryMultiKillWeight: 1.0,      // Standard entry value
      defenseMultiKillWeight: 0.8,    // Not primarily defensive
      cleanupMultiKillWeight: 1.1,    // Lurkers often clean up after team engagements
      retakeMultiKillWeight: 1.0,     // Standard retake value
      awpMultiKillBonus: 1.0,         // No special AWP bonus
      utilitySetupBonus: 0.9,         // Limited utility coordination
      lateRoundBonus: 1.4             // Late round multi-kills are lurker specialty
    });

    this.roleProfiles.set(PlayerRole.Anchor, {
      role: PlayerRole.Anchor,
      entryMultiKillWeight: 0.8,      // Not primary entry role
      defenseMultiKillWeight: 1.5,    // Site defense multi-kills are premium
      cleanupMultiKillWeight: 1.0,    // Standard cleanup value
      retakeMultiKillWeight: 1.3,     // Anchors excel in retake scenarios
      awpMultiKillBonus: 1.1,         // Some anchors use AWP
      utilitySetupBonus: 1.2,         // Defensive utility coordination
      lateRoundBonus: 1.2             // Late round defense shows positioning skill
    });

    this.roleProfiles.set(PlayerRole.Support, {
      role: PlayerRole.Support,
      entryMultiKillWeight: 0.9,      // Support entries less common but valuable
      defenseMultiKillWeight: 1.1,    // Support defense contributions
      cleanupMultiKillWeight: 1.2,    // Support often cleans up after utility setups
      retakeMultiKillWeight: 1.1,     // Support utility in retakes
      awpMultiKillBonus: 1.0,         // No special AWP bonus
      utilitySetupBonus: 1.4,         // Premium bonus for utility-assisted multi-kills
      lateRoundBonus: 1.0             // Standard late round value
    });

    this.roleProfiles.set(PlayerRole.Rotator, {
      role: PlayerRole.Rotator,
      entryMultiKillWeight: 0.9,      // Not primary entry role
      defenseMultiKillWeight: 1.2,    // Post-rotation defense is key
      cleanupMultiKillWeight: 1.1,    // Standard cleanup value
      retakeMultiKillWeight: 1.3,     // Rotators excel in retake coordination
      awpMultiKillBonus: 1.0,         // No special AWP bonus
      utilitySetupBonus: 1.1,         // Some utility coordination
      lateRoundBonus: 1.1             // Late round rotations show tactical awareness
    });

    console.log('Initialized role-specific multi-kill contextualization profiles');
  }

  public contextualizeMultiKill(
    multiKillCount: number,
    playerRole: PlayerRole,
    context: Partial<MultiKillContext>
  ): number {
    if (multiKillCount < 2) {
      return 1.0; // No multi-kill bonus for single kills
    }

    const profile = this.roleProfiles.get(playerRole);
    if (!profile) {
      console.warn(`No profile found for role: ${playerRole}`);
      return 1.0;
    }

    let contextMultiplier = 1.0;

    // Apply context-specific bonuses
    if (context.isEntryKill) {
      contextMultiplier *= profile.entryMultiKillWeight;
    }
    
    if (context.isDefenseKill) {
      contextMultiplier *= profile.defenseMultiKillWeight;
    }
    
    if (context.isCleanupKill) {
      contextMultiplier *= profile.cleanupMultiKillWeight;
    }
    
    if (context.isRetakeKill) {
      contextMultiplier *= profile.retakeMultiKillWeight;
    }

    // AWP-specific bonus
    if (context.weaponType === 'awp') {
      contextMultiplier *= profile.awpMultiKillBonus;
    }

    // Utility setup bonus (would need additional data to fully implement)
    // For now, assume 20% of multi-kills have utility assistance
    if (Math.random() < 0.2) {
      contextMultiplier *= profile.utilitySetupBonus;
    }

    // Round time bonus
    if (context.roundTime === 'late') {
      contextMultiplier *= profile.lateRoundBonus;
    }

    // Multi-kill scaling (2k = 1.2x, 3k = 1.5x, 4k = 2.0x, 5k = 2.5x)
    const multiKillScaling = Math.min(2.5, 1.0 + (multiKillCount - 1) * 0.3);
    contextMultiplier *= multiKillScaling;

    // Economic context (force rounds and anti-ecos get bonuses)
    if (context.roundType === 'force') {
      contextMultiplier *= 1.2; // Force buy multi-kills are impressive
    } else if (context.roundType === 'anti-eco') {
      contextMultiplier *= 0.8; // Anti-eco multi-kills are expected
    }

    // Ensure reasonable bounds
    return Math.max(0.5, Math.min(3.0, contextMultiplier));
  }

  public getMultiKillMetricName(playerRole: PlayerRole): string {
    switch (playerRole) {
      case PlayerRole.AWP:
        return 'AWP Multi-Kill Impact';
      case PlayerRole.IGL:
        return 'Tactical Multi-Kill Leadership';
      case PlayerRole.Spacetaker:
        return 'Entry Multi-Kill Success';
      case PlayerRole.Lurker:
        return 'Late-Round Multi-Kill Control';
      case PlayerRole.Anchor:
        return 'Defensive Multi-Kill Mastery';
      case PlayerRole.Support:
        return 'Utility-Enhanced Multi-Kills';
      case PlayerRole.Rotator:
        return 'Adaptive Multi-Kill Response';
      default:
        return 'Multi-Kill Performance';
    }
  }

  public calculateRoleMultiKillScore(
    playerStats: any,
    playerRole: PlayerRole
  ): number {
    // Extract multi-kill data from player stats
    const multiKills2 = playerStats['2K'] || 0;
    const multiKills3 = playerStats['3K'] || 0;
    const multiKills4 = playerStats['4K'] || 0;
    const multiKills5 = playerStats['5K'] || 0;
    const totalRounds = playerStats['Rounds Played'] || 1;

    if (totalRounds === 0) return 0;

    // Calculate base multi-kill rate
    const totalMultiKills = multiKills2 + multiKills3 + multiKills4 + multiKills5;
    const multiKillRate = totalMultiKills / totalRounds;

    // Apply role-specific contextualization (simplified without full context data)
    const profile = this.roleProfiles.get(playerRole);
    if (!profile) return multiKillRate;

    // Simulate different contexts based on role expectations
    let adjustedScore = 0;
    
    // Entry-focused roles get bonus for higher multi-kill rates
    if ([PlayerRole.Spacetaker, PlayerRole.AWP].includes(playerRole)) {
      adjustedScore = multiKillRate * profile.entryMultiKillWeight;
    }
    
    // Defense-focused roles get different weighting
    else if ([PlayerRole.Anchor, PlayerRole.Rotator].includes(playerRole)) {
      adjustedScore = multiKillRate * profile.defenseMultiKillWeight;
    }
    
    // Support roles get utility bonus simulation
    else if (playerRole === PlayerRole.Support) {
      adjustedScore = multiKillRate * profile.utilitySetupBonus;
    }
    
    // Lurker gets late-round bonus simulation
    else if (playerRole === PlayerRole.Lurker) {
      adjustedScore = multiKillRate * profile.lateRoundBonus;
    }
    
    // IGL gets balanced approach
    else {
      adjustedScore = multiKillRate * 1.1;
    }

    // Weight higher multi-kills more heavily
    const weightedMultiKills = (
      multiKills2 * 1.0 +
      multiKills3 * 1.5 +
      multiKills4 * 2.5 +
      multiKills5 * 4.0
    ) / totalRounds;

    return Math.max(0, Math.min(1, adjustedScore + (weightedMultiKills * 0.3)));
  }
}

// Export singleton instance
export const multiKillContextualizer = new MultiKillContextualizer();