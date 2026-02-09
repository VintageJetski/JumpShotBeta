import { PlayerRawStats, PlayerRole, PlayerWithPIV, RoundData, TeamRoundMetrics, TeamWithTIR } from '@shared/schema';

/**
 * Normalizes team names for fuzzy matching
 * Returns null for empty/invalid inputs to prevent empty-string bucket collisions
 */
export function normalizeTeamName(teamName: string | null | undefined): string | null {
  // Guard against null, undefined, or empty strings
  if (!teamName || typeof teamName !== 'string') {
    return null;
  }
  
  const normalized = teamName.toLowerCase().trim();
  
  // Empty string after trim should return null
  if (normalized === '' || normalized.length === 0) {
    return null;
  }
  
  const aliases: Record<string, string> = {
    'navi': 'natus vincere',
    'natus vincere': 'natus vincere',
    'na\'vi': 'natus vincere',
    'vp': 'virtus.pro',
    'virtus pro': 'virtus.pro',
    'virtus.pro': 'virtus.pro',
    'faze': 'faze',
    'faze clan': 'faze',
    'g2': 'g2',
    'g2 esports': 'g2',
    'mouz': 'mouz',
    'mousesports': 'mouz',
    'spirit': 'spirit',
    'team spirit': 'spirit',
    'liquid': 'liquid',
    'team liquid': 'liquid',
    'ence': 'ence',
    'heroic': 'heroic',
    'astralis': 'astralis',
    'vitality': 'vitality',
    'team vitality': 'vitality',
    'fnatic': 'fnatic',
    'big': 'big',
    'nip': 'ninjas in pyjamas',
    'ninjas in pyjamas': 'ninjas in pyjamas',
    'eternal fire': 'eternal fire',
    'eterfire': 'eternal fire',
    'falcons': 'falcons',
    '3dmax': '3dmax',
    'complexity': 'complexity',
    'col': 'complexity',
    'the mongolz': 'the mongolz',
    'mongolz': 'the mongolz',
    'gamerlegion': 'gamerlegion',
    'gl': 'gamerlegion',
    'apeks': 'apeks',
    'aurora': 'aurora',
    'furia': 'furia',
    'natus-vincere': 'natus vincere',
    'og': 'og',
    'og cs2': 'og',
    'og esports': 'og',
    'nrg': 'nrg',
    'nrg.gg': 'nrg',
    'betclic apogee': 'apogee',
    'apogee': 'apogee',
    'team vitality cs2': 'vitality',
    'faze clan cs2': 'faze',
    'g2 esports cs2': 'g2',
    'big cs2': 'big',
    'ence cs2': 'ence',
    'm80': 'm80',
    'm80 cs2': 'm80',
  };
  
  return aliases[normalized] || normalized;
}

/**
 * Get preferred display name for normalized team name
 */
export function getDisplayName(normalizedName: string): string {
  const displayNames: Record<string, string> = {
    'natus vincere': 'Natus Vincere',
    'virtus.pro': 'Virtus.pro',
    'faze': 'FaZe',
    'g2': 'G2',
    'mouz': 'MOUZ',
    'spirit': 'Team Spirit',
    'liquid': 'Team Liquid',
    'ence': 'ENCE',
    'heroic': 'Heroic',
    'astralis': 'Astralis',
    'vitality': 'Vitality',
    'fnatic': 'Fnatic',
    'big': 'BIG',
    'ninjas in pyjamas': 'Ninjas in Pyjamas',
    'eternal fire': 'Eternal Fire',
    'falcons': 'Falcons',
    '3dmax': '3DMAX',
    'complexity': 'Complexity',
    'the mongolz': 'The MongolZ',
    'gamerlegion': 'GamerLegion',
    'apeks': 'Apeks',
    'aurora': 'Aurora',
    'furia': 'FURIA',
  };
  
  return displayNames[normalizedName] || normalizedName;
}

/**
 * Load round data from Supabase database
 */
export async function loadRoundData(): Promise<RoundData[]> {
  try {
    console.log('Loading round data from Supabase database...');
    const { supabaseDataLoader } = await import('./supabaseDataLoader');
    await supabaseDataLoader.initialize();
    
    // Load round data from Supabase for all events
    const roundsData = await supabaseDataLoader.loadRoundData();
    console.log(`✅ Loaded ${roundsData.length} rounds from Supabase for round metrics`);
    
    return roundsData as RoundData[];
  } catch (error) {
    console.error('Error loading round data from Supabase:', error);
    throw error;
  }
}

/**
 * Group rounds by match (team vs team on a specific map)
 */
export function groupRoundsByMatch(rounds: RoundData[]): Map<string, RoundData[]> {
  const matchMap = new Map<string, RoundData[]>();
  
  rounds.forEach(round => {
    const matchKey = `${round.ctTeam}_vs_${round.tTeam}_${round.map}`;
    if (!matchMap.has(matchKey)) {
      matchMap.set(matchKey, []);
    }
    matchMap.get(matchKey)?.push(round);
  });
  
  return matchMap;
}

/**
 * Calculate overall side performance metrics for a team
 */
function calculateOverallSidePerformance(rounds: RoundData[], teamName: string): {
  overallCTWinRate: number;
  overallTWinRate: number;
  ctRoundsPlayed: number;
  tRoundsPlayed: number;
} {
  let ctRounds = 0;
  let tRounds = 0;
  let ctWins = 0;
  let tWins = 0;

  const normalizedTeamName = normalizeTeamName(teamName);

  rounds.forEach(round => {
    const isCT = normalizeTeamName(round.ctTeam) === normalizedTeamName;
    const isT = normalizeTeamName(round.tTeam) === normalizedTeamName;
    const isWinner = normalizeTeamName(round.winnerTeam) === normalizedTeamName;

    if (isCT) {
      ctRounds++;
      if (isWinner) ctWins++;
    }

    if (isT) {
      tRounds++;
      if (isWinner) tWins++;
    }
  });

  return {
    overallCTWinRate: ctRounds > 0 ? ctWins / ctRounds : 0,
    overallTWinRate: tRounds > 0 ? tWins / tRounds : 0,
    ctRoundsPlayed: ctRounds,
    tRoundsPlayed: tRounds
  };
}

/**
 * Calculate economy-related metrics for a team
 */
function calculateEconomyMetrics(rounds: RoundData[], teamName: string): {
  econEfficiencyRatio: number;
  forceRoundWinRate: number;
  ecoRoundWinRate: number;
  fullBuyWinRate: number;
  economicRecoveryIndex: number;
} {
  let ctRounds = 0, tRounds = 0;
  let ctWins = 0, tWins = 0;
  let ctSpent = 0, tSpent = 0;
  
  let forceRounds = 0, forceWins = 0;
  let ecoRounds = 0, ecoWins = 0;
  let fullBuyRounds = 0, fullBuyWins = 0;
  
  let lossRounds = 0, recoveryRounds = 0;
  
  const normalizedTeamName = normalizeTeamName(teamName);
  
  rounds.forEach(round => {
    const isCT = normalizeTeamName(round.ctTeam) === normalizedTeamName;
    const isT = normalizeTeamName(round.tTeam) === normalizedTeamName;
    const isWinner = normalizeTeamName(round.winnerTeam) === normalizedTeamName;
    
    if (isCT) {
      ctRounds++;
      ctSpent += round.ctEquipValue;
      if (isWinner) ctWins++;
      
      // Buy type analysis
      if (round.ctBuyType === 'Full Eco') {
        ecoRounds++;
        if (isWinner) ecoWins++;
      } else if (round.ctBuyType === 'Semi-Buy' || round.ctBuyType === 'Force Buy') {
        forceRounds++;
        if (isWinner) forceWins++;
      } else if (round.ctBuyType === 'Full Buy') {
        fullBuyRounds++;
        if (isWinner) fullBuyWins++;
      }
      
      // Recovery analysis
      if (round.ctLosingStreak > 0) {
        lossRounds++;
        if (isWinner) recoveryRounds++;
      }
    }
    
    if (isT) {
      tRounds++;
      tSpent += round.tEquipValue;
      if (isWinner) tWins++;
      
      // Buy type analysis
      if (round.tBuyType === 'Full Eco') {
        ecoRounds++;
        if (isWinner) ecoWins++;
      } else if (round.tBuyType === 'Semi-Buy' || round.tBuyType === 'Force Buy') {
        forceRounds++;
        if (isWinner) forceWins++;
      } else if (round.tBuyType === 'Full Buy') {
        fullBuyRounds++;
        if (isWinner) fullBuyWins++;
      }
      
      // Recovery analysis
      if (round.tLosingStreak > 0) {
        lossRounds++;
        if (isWinner) recoveryRounds++;
      }
    }
  });
  
  // Calculate total results
  const totalWins = ctWins + tWins;
  const totalRounds = ctRounds + tRounds;
  const totalSpent = ctSpent + tSpent;
  
  // Economic efficiency = wins / money spent (normalized)
  const econEfficiencyRatio = totalSpent > 0 ? (totalWins / totalSpent) * 100000 : 0;
  
  // Win rates by buy type
  const forceRoundWinRate = forceRounds > 0 ? forceWins / forceRounds : 0;
  const ecoRoundWinRate = ecoRounds > 0 ? ecoWins / ecoRounds : 0;
  const fullBuyWinRate = fullBuyRounds > 0 ? fullBuyWins / fullBuyRounds : 0;
  
  // Economic recovery
  const economicRecoveryIndex = lossRounds > 0 ? recoveryRounds / lossRounds : 0;
  
  return {
    econEfficiencyRatio,
    forceRoundWinRate,
    ecoRoundWinRate,
    fullBuyWinRate,
    economicRecoveryIndex
  };
}

/**
 * Calculate strategic metrics for a team
 */
function calculateStrategicMetrics(rounds: RoundData[], teamName: string): {
  aPreference: number;
  bPreference: number;
  bombPlantRate: number;
  postPlantWinRate: number;
  retakeSuccessRate: number;
} {
  let tRounds = 0;
  let aSiteAttacks = 0;
  let bSiteAttacks = 0;
  let bombPlants = 0;
  let postPlantWins = 0;
  let bombPlantedAgainst = 0;
  let retakeSuccess = 0;
  
  const normalizedTeamName = normalizeTeamName(teamName);
  
  rounds.forEach(round => {
    const isCT = normalizeTeamName(round.ctTeam) === normalizedTeamName;
    const isT = normalizeTeamName(round.tTeam) === normalizedTeamName;
    const isWinner = normalizeTeamName(round.winnerTeam) === normalizedTeamName;
    
    // T-side statistics
    if (isT) {
      tRounds++;
      
      if (round.bombPlant) {
        bombPlants++;
        if (round.bombSite === 'BombsiteA') aSiteAttacks++;
        if (round.bombSite === 'BombsiteB') bSiteAttacks++;
        if (isWinner) postPlantWins++;
      }
    }
    
    // CT-side retake statistics
    if (isCT && round.bombPlant) {
      bombPlantedAgainst++;
      if (isWinner) retakeSuccess++;
    }
  });
  
  const siteAttacks = aSiteAttacks + bSiteAttacks;
  const aPreference = siteAttacks > 0 ? aSiteAttacks / siteAttacks : 0.5;
  const bPreference = siteAttacks > 0 ? bSiteAttacks / siteAttacks : 0.5;
  
  const bombPlantRate = tRounds > 0 ? bombPlants / tRounds : 0;
  const postPlantWinRate = bombPlants > 0 ? postPlantWins / bombPlants : 0;
  const retakeSuccessRate = bombPlantedAgainst > 0 ? retakeSuccess / bombPlantedAgainst : 0;
  
  return {
    aPreference,
    bPreference,
    bombPlantRate,
    postPlantWinRate,
    retakeSuccessRate
  };
}

/**
 * Calculate momentum-related metrics for a team
 */
function calculateMomentumMetrics(rounds: RoundData[], teamName: string): {
  pistolRoundWinRate: number;
  followUpRoundWinRate: number;
  comebackFactor: number;
  closingFactor: number;
  advantage5v4Rate: number;
  disadvantage4v5Rate: number;
  advantage5v4Rounds: number;
  disadvantage4v5Rounds: number;
} {
  let pistolRounds = 0;
  let pistolWins = 0;
  let followUpRounds = 0;
  let followUpWins = 0;
  
  let losingStreakRounds = 0;
  let comebackRounds = 0;
  
  let advantageRounds = 0;
  let advantageWins = 0;
  let disadvantageRounds = 0;
  let disadvantageWins = 0;
  
  const normalizedTeamName = normalizeTeamName(teamName);
  
  // Sort rounds by number to ensure chronological order
  const sortedRounds = [...rounds].sort((a, b) => a.roundNum - b.roundNum);
  
  sortedRounds.forEach((round, index) => {
    const isCT = normalizeTeamName(round.ctTeam) === normalizedTeamName;
    const isT = normalizeTeamName(round.tTeam) === normalizedTeamName;
    const isWinner = normalizeTeamName(round.winnerTeam) === normalizedTeamName;
    
    // Pistol rounds (1, potentially 16 in old format or 13 in new format)
    if (round.roundNum === 1 || round.roundNum === 13) {
      pistolRounds++;
      if (isWinner) pistolWins++;
    }
    
    // Follow-up rounds after pistol
    if ((round.roundNum === 2 || round.roundNum === 3 || round.roundNum === 14 || round.roundNum === 15) && 
        index > 0 && normalizeTeamName(sortedRounds[index-1].winnerTeam) === normalizedTeamName) {
      followUpRounds++;
      if (isWinner) followUpWins++;
    }
    
    // Comeback analysis
    const losingStreak = isCT ? round.ctLosingStreak : (isT ? round.tLosingStreak : 0);
    if (losingStreak >= 2) {
      losingStreakRounds++;
      if (isWinner) comebackRounds++;
    }
    
    // Advantage analysis - did team convert 5v4 advantage?
    const hasAdvantage = (isCT && round.firstAdvantage === 'ct') || (isT && round.firstAdvantage === 't');
    if (hasAdvantage) {
      advantageRounds++;
      if (isWinner) advantageWins++;
    }
    
    // Disadvantage analysis - did team win despite being at 4v5?
    const hasDisadvantage = (isCT && round.firstAdvantage === 't') || (isT && round.firstAdvantage === 'ct');
    if (hasDisadvantage) {
      disadvantageRounds++;
      if (isWinner) disadvantageWins++;
    }
  });
  
  const pistolRoundWinRate = pistolRounds > 0 ? pistolWins / pistolRounds : 0;
  const followUpRoundWinRate = followUpRounds > 0 ? followUpWins / followUpRounds : 0;
  const comebackFactor = losingStreakRounds > 0 ? comebackRounds / losingStreakRounds : 0;
  const closingFactor = advantageRounds > 0 ? advantageWins / advantageRounds : 0;
  const advantage5v4Rate = advantageRounds > 0 ? advantageWins / advantageRounds : 0;
  const disadvantage4v5Rate = disadvantageRounds > 0 ? disadvantageWins / disadvantageRounds : 0;
  
  return {
    pistolRoundWinRate,
    followUpRoundWinRate,
    comebackFactor,
    closingFactor,
    advantage5v4Rate,
    disadvantage4v5Rate,
    advantage5v4Rounds: advantageRounds,
    disadvantage4v5Rounds: disadvantageRounds
  };
}

/**
 * Calculate anti-eco/force metrics - how well team closes out when opponent is on eco/force
 */
function calculateAntiEcoForceMetrics(rounds: RoundData[], teamName: string): {
  antiEcoWinRate: number;
  antiEcoRounds: number;
  antiForceWinRate: number;
  antiForceRounds: number;
  antiEcoForceOverall: number;
} {
  let antiEcoRounds = 0, antiEcoWins = 0;
  let antiForceRounds = 0, antiForceWins = 0;

  const normalizedTeamName = normalizeTeamName(teamName);

  rounds.forEach(round => {
    const isCT = normalizeTeamName(round.ctTeam) === normalizedTeamName;
    const isT = normalizeTeamName(round.tTeam) === normalizedTeamName;
    const isWinner = normalizeTeamName(round.winnerTeam) === normalizedTeamName;

    if (!isCT && !isT) return;

    const opponentBuyType = isCT ? round.tBuyType : round.ctBuyType;

    if (opponentBuyType === 'Full Eco') {
      antiEcoRounds++;
      if (isWinner) antiEcoWins++;
    } else if (opponentBuyType === 'Semi-Buy' || opponentBuyType === 'Force Buy') {
      antiForceRounds++;
      if (isWinner) antiForceWins++;
    }
  });

  const totalAntiEcoForceRounds = antiEcoRounds + antiForceRounds;
  const totalAntiEcoForceWins = antiEcoWins + antiForceWins;

  return {
    antiEcoWinRate: antiEcoRounds > 0 ? antiEcoWins / antiEcoRounds : 0,
    antiEcoRounds,
    antiForceWinRate: antiForceRounds > 0 ? antiForceWins / antiForceRounds : 0,
    antiForceRounds,
    antiEcoForceOverall: totalAntiEcoForceRounds > 0 ? totalAntiEcoForceWins / totalAntiEcoForceRounds : 0,
  };
}

/**
 * Calculate streak & momentum metrics - post-loss patterns, win-after-win momentum
 */
function calculateStreakMomentumMetrics(rounds: RoundData[], teamName: string): {
  winAfterLossRate: number;
  winAfterLossRounds: number;
  winAfter2LossStreakRate: number;
  winAfter3PlusLossStreakRate: number;
  winAfter2LossStreakRounds: number;
  winAfter3PlusLossStreakRounds: number;
  winAfterWinRate: number;
  winAfterWinRounds: number;
  ecoAfterLossRate: number;
  ecoAfterLossRounds: number;
} {
  let winAfterLossRounds = 0, winAfterLossWins = 0;
  let winAfter2LossRounds = 0, winAfter2LossWins = 0;
  let winAfter3PlusLossRounds = 0, winAfter3PlusLossWins = 0;
  let winAfterWinRounds = 0, winAfterWinWins = 0;
  let ecoAfterLossRounds = 0, ecoAfterLossCount = 0;

  const normalizedTeamName = normalizeTeamName(teamName);

  // Group rounds by match (using demoFileName) and sort by round number
  const matchRounds = new Map<string, RoundData[]>();
  rounds.forEach(round => {
    const key = round.demoFileName || `${round.ctTeam}_${round.tTeam}_${round.map}`;
    if (!matchRounds.has(key)) matchRounds.set(key, []);
    matchRounds.get(key)!.push(round);
  });

  matchRounds.forEach(matchRoundList => {
    const sorted = [...matchRoundList].sort((a, b) => a.roundNum - b.roundNum);

    for (let i = 0; i < sorted.length; i++) {
      const round = sorted[i];
      const isCT = normalizeTeamName(round.ctTeam) === normalizedTeamName;
      const isT = normalizeTeamName(round.tTeam) === normalizedTeamName;
      const isWinner = normalizeTeamName(round.winnerTeam) === normalizedTeamName;

      if (!isCT && !isT) continue;
      if (round.roundNum <= 1) continue;

      const teamBuyType = isCT ? round.ctBuyType : round.tBuyType;

      // The losing_streak field = how many consecutive losses INCLUDING this round if lost, 0 if won
      // So to know pre-round state, we look at the current round's streak:
      // - If team WON this round (losingStreak=0), check if previous round had losingStreak >= 1
      // - If team LOST this round (losingStreak>=1), the streak value tells how many in a row

      // Use current round's losing streak to determine context:
      // losingStreak=0 means team won this round. Was previous a loss?
      // losingStreak=1 means team lost this round (first loss or continuing). 
      // To find "after N losses", we need to track: the team's streak BEFORE this round.
      // Before this round: if current losingStreak=0, team won → previous streak was (prev round's streak if lost, or 0 if won)
      // Simplest: just track manually using the win/loss sequence

      if (i > 0) {
        const prevRound = sorted[i - 1];
        const prevWon = normalizeTeamName(prevRound.winnerTeam) === normalizedTeamName;

        if (!prevWon) {
          // Previous round was a loss → this is a "round after loss" scenario
          winAfterLossRounds++;
          if (isWinner) winAfterLossWins++;

          // Check eco discipline after loss
          ecoAfterLossRounds++;
          if (teamBuyType === 'Full Eco') ecoAfterLossCount++;

          // Count consecutive losses before this round
          let consecutiveLosses = 0;
          for (let j = i - 1; j >= 0; j--) {
            const pastRound = sorted[j];
            const pastWon = normalizeTeamName(pastRound.winnerTeam) === normalizedTeamName;
            const pastInvolved = normalizeTeamName(pastRound.ctTeam) === normalizedTeamName || 
                                 normalizeTeamName(pastRound.tTeam) === normalizedTeamName;
            if (!pastInvolved) break;
            if (pastWon) break;
            consecutiveLosses++;
          }

          if (consecutiveLosses === 2) {
            winAfter2LossRounds++;
            if (isWinner) winAfter2LossWins++;
          } else if (consecutiveLosses >= 3) {
            winAfter3PlusLossRounds++;
            if (isWinner) winAfter3PlusLossWins++;
          }
        } else {
          // Previous round was a win → this is a "round after win" (momentum) scenario
          winAfterWinRounds++;
          if (isWinner) winAfterWinWins++;
        }
      }
    }
  });

  return {
    winAfterLossRate: winAfterLossRounds > 0 ? winAfterLossWins / winAfterLossRounds : 0,
    winAfterLossRounds,
    winAfter2LossStreakRate: winAfter2LossRounds > 0 ? winAfter2LossWins / winAfter2LossRounds : 0,
    winAfter3PlusLossStreakRate: winAfter3PlusLossRounds > 0 ? winAfter3PlusLossWins / winAfter3PlusLossRounds : 0,
    winAfter2LossStreakRounds: winAfter2LossRounds,
    winAfter3PlusLossStreakRounds: winAfter3PlusLossRounds,
    winAfterWinRate: winAfterWinRounds > 0 ? winAfterWinWins / winAfterWinRounds : 0,
    winAfterWinRounds,
    ecoAfterLossRate: ecoAfterLossRounds > 0 ? ecoAfterLossCount / ecoAfterLossRounds : 0,
    ecoAfterLossRounds,
  };
}

/**
 * Calculate map-specific performance for a team
 */
function calculateMapPerformance(rounds: RoundData[], teamName: string): {
  [mapName: string]: {
    ctWinRate: number;
    tWinRate: number;
    bombsitesPreference: {
      a: number;
      b: number;
    }
  }
} {
  const mapStats: {
    [mapName: string]: {
      ctRounds: number;
      ctWins: number;
      tRounds: number;
      tWins: number;
      aSiteAttacks: number;
      bSiteAttacks: number;
    }
  } = {};
  
  const normalizedTeamName = normalizeTeamName(teamName);
  
  rounds.forEach(round => {
    const isCT = normalizeTeamName(round.ctTeam) === normalizedTeamName;
    const isT = normalizeTeamName(round.tTeam) === normalizedTeamName;
    const isWinner = normalizeTeamName(round.winnerTeam) === normalizedTeamName;
    const map = round.map;
    
    if (!mapStats[map]) {
      mapStats[map] = {
        ctRounds: 0,
        ctWins: 0,
        tRounds: 0,
        tWins: 0,
        aSiteAttacks: 0,
        bSiteAttacks: 0
      };
    }
    
    if (isCT) {
      mapStats[map].ctRounds++;
      if (isWinner) mapStats[map].ctWins++;
    }
    
    if (isT) {
      mapStats[map].tRounds++;
      if (isWinner) mapStats[map].tWins++;
      
      if (round.bombSite === 'BombsiteA') mapStats[map].aSiteAttacks++;
      if (round.bombSite === 'BombsiteB') mapStats[map].bSiteAttacks++;
    }
  });
  
  // Calculate map performance metrics
  const mapPerformance: {
    [mapName: string]: {
      ctWinRate: number;
      tWinRate: number;
      bombsitesPreference: {
        a: number;
        b: number;
      }
    }
  } = {};
  
  Object.entries(mapStats).forEach(([map, stats]) => {
    const ctWinRate = stats.ctRounds > 0 ? stats.ctWins / stats.ctRounds : 0;
    const tWinRate = stats.tRounds > 0 ? stats.tWins / stats.tRounds : 0;
    
    const totalSiteAttacks = stats.aSiteAttacks + stats.bSiteAttacks;
    const aPreference = totalSiteAttacks > 0 ? stats.aSiteAttacks / totalSiteAttacks : 0.5;
    const bPreference = totalSiteAttacks > 0 ? stats.bSiteAttacks / totalSiteAttacks : 0.5;
    
    mapPerformance[map] = {
      ctWinRate,
      tWinRate,
      bombsitesPreference: {
        a: aPreference,
        b: bPreference
      }
    };
  });
  
  return mapPerformance;
}

/**
 * Calculate all round-based metrics for a team
 */
export function calculateTeamRoundMetrics(rounds: RoundData[], teamName: string): TeamRoundMetrics {
  const sidePerformance = calculateOverallSidePerformance(rounds, teamName);
  const economyMetrics = calculateEconomyMetrics(rounds, teamName);
  const strategicMetrics = calculateStrategicMetrics(rounds, teamName);
  const momentumMetrics = calculateMomentumMetrics(rounds, teamName);
  const antiEcoForceMetrics = calculateAntiEcoForceMetrics(rounds, teamName);
  const streakMomentumMetrics = calculateStreakMomentumMetrics(rounds, teamName);
  const mapPerformance = calculateMapPerformance(rounds, teamName);
  
  return {
    id: (teamName || 'unknown-team').toLowerCase().replace(/\s+/g, '-'),
    name: teamName || 'Unknown Team',
    ...sidePerformance,
    ...economyMetrics,
    ...strategicMetrics,
    ...momentumMetrics,
    ...antiEcoForceMetrics,
    ...streakMomentumMetrics,
    mapPerformance
  };
}

/**
 * Process all round data and calculate team metrics
 */
export async function processRoundData(): Promise<Map<string, TeamRoundMetrics>> {
  try {
    const rounds = await loadRoundData();
    const teamRoundMetrics = new Map<string, TeamRoundMetrics>();
    
    // Track normalized names and their display names (first occurrence)
    const normalizedToDisplay = new Map<string, string>();
    rounds.forEach(round => {
      const ctNormalized = normalizeTeamName(round.ctTeam);
      const tNormalized = normalizeTeamName(round.tTeam);
      
      // Preserve original display name (first occurrence)
      if (!normalizedToDisplay.has(ctNormalized)) {
        normalizedToDisplay.set(ctNormalized, round.ctTeam);
      }
      if (!normalizedToDisplay.has(tNormalized)) {
        normalizedToDisplay.set(tNormalized, round.tTeam);
      }
    });
    
    // Calculate metrics for each normalized team
    normalizedToDisplay.forEach((firstSeenName, normalizedTeamName) => {
      const teamRounds = rounds.filter(round => 
        normalizeTeamName(round.ctTeam) === normalizedTeamName || 
        normalizeTeamName(round.tTeam) === normalizedTeamName
      );
      
      // Use preferred display name for consistent branding
      const displayName = getDisplayName(normalizedTeamName);
      const metrics = calculateTeamRoundMetrics(teamRounds, displayName);
      teamRoundMetrics.set(normalizedTeamName, metrics);
    });
    
    return teamRoundMetrics;
  } catch (error) {
    console.error('Error processing round data:', error);
    throw error;
  }
}

/**
 * Enhance match predictions with round-based metrics
 */
export function enhanceMatchPrediction(
  team1: TeamWithTIR,
  team2: TeamWithTIR,
  team1RoundMetrics: TeamRoundMetrics,
  team2RoundMetrics: TeamRoundMetrics,
  map: string
): {
  team1WinProbability: number;
  team2WinProbability: number;
  insights: string[];
} {
  // Base win probability from existing TIR calculation
  let team1WinProbability = 0.5 + (team1.tir - team2.tir) * 0.05;
  
  // Adjust with round-based metrics
  const adjustments: {factor: number, reason: string}[] = [];
  
  // 1. Economy management adjustments
  const econDiff = team1RoundMetrics.econEfficiencyRatio - team2RoundMetrics.econEfficiencyRatio;
  const econAdjustment = econDiff * 0.005;
  adjustments.push({
    factor: econAdjustment,
    reason: econAdjustment > 0 
      ? `${team1.name} has ${Math.round(econDiff * 100) / 100} better economy efficiency`
      : `${team2.name} has ${Math.round(-econDiff * 100) / 100} better economy efficiency`
  });
  
  // 2. Force buy success adjustment
  const forceBuyDiff = team1RoundMetrics.forceRoundWinRate - team2RoundMetrics.forceRoundWinRate;
  const forceBuyAdjustment = forceBuyDiff * 0.03;
  if (Math.abs(forceBuyDiff) > 0.1) {
    adjustments.push({
      factor: forceBuyAdjustment,
      reason: forceBuyDiff > 0 
        ? `${team1.name} has ${Math.round(forceBuyDiff * 100)}% higher force buy success rate`
        : `${team2.name} has ${Math.round(-forceBuyDiff * 100)}% higher force buy success rate`
    });
  }
  
  // 3. Map-specific adjustments
  const team1MapStats = team1RoundMetrics.mapPerformance[map];
  const team2MapStats = team2RoundMetrics.mapPerformance[map];
  
  if (team1MapStats && team2MapStats) {
    // CT win rate difference
    const ctWinRateDiff = team1MapStats.ctWinRate - team2MapStats.ctWinRate;
    const ctAdjustment = ctWinRateDiff * 0.04;
    
    // T win rate difference
    const tWinRateDiff = team1MapStats.tWinRate - team2MapStats.tWinRate;
    const tAdjustment = tWinRateDiff * 0.04;
    
    adjustments.push({
      factor: ctAdjustment,
      reason: ctWinRateDiff > 0 
        ? `${team1.name} has ${Math.round(ctWinRateDiff * 100)}% higher CT win rate on ${map}`
        : `${team2.name} has ${Math.round(-ctWinRateDiff * 100)}% higher CT win rate on ${map}`
    });
    
    adjustments.push({
      factor: tAdjustment,
      reason: tWinRateDiff > 0 
        ? `${team1.name} has ${Math.round(tWinRateDiff * 100)}% higher T win rate on ${map}`
        : `${team2.name} has ${Math.round(-tWinRateDiff * 100)}% higher T win rate on ${map}`
    });
  }
  
  // 4. Pistol round win adjustments
  const pistolDiff = team1RoundMetrics.pistolRoundWinRate - team2RoundMetrics.pistolRoundWinRate;
  const pistolAdjustment = pistolDiff * 0.03;
  if (Math.abs(pistolDiff) > 0.15) {
    adjustments.push({
      factor: pistolAdjustment,
      reason: pistolDiff > 0 
        ? `${team1.name} has ${Math.round(pistolDiff * 100)}% higher pistol round win rate`
        : `${team2.name} has ${Math.round(-pistolDiff * 100)}% higher pistol round win rate`
    });
  }
  
  // 5. Comeback factor adjustments
  const comebackDiff = team1RoundMetrics.comebackFactor - team2RoundMetrics.comebackFactor;
  const comebackAdjustment = comebackDiff * 0.02;
  if (Math.abs(comebackDiff) > 0.1) {
    adjustments.push({
      factor: comebackAdjustment,
      reason: comebackDiff > 0 
        ? `${team1.name} has ${Math.round(comebackDiff * 100)}% better comeback ability`
        : `${team2.name} has ${Math.round(-comebackDiff * 100)}% better comeback ability`
    });
  }
  
  // 6. Closing out advantages adjustments
  const closingDiff = team1RoundMetrics.closingFactor - team2RoundMetrics.closingFactor;
  const closingAdjustment = closingDiff * 0.04;
  if (Math.abs(closingDiff) > 0.1) {
    adjustments.push({
      factor: closingAdjustment,
      reason: closingDiff > 0 
        ? `${team1.name} converts ${Math.round(closingDiff * 100)}% more 5v4 advantages`
        : `${team2.name} converts ${Math.round(-closingDiff * 100)}% more 5v4 advantages`
    });
  }
  
  // Apply all adjustments
  let totalAdjustment = 0;
  adjustments.forEach(adj => {
    totalAdjustment += adj.factor;
  });
  
  // Limit total adjustment to +/- 0.25
  totalAdjustment = Math.max(-0.25, Math.min(0.25, totalAdjustment));
  
  // Apply final adjustment
  team1WinProbability += totalAdjustment;
  
  // Ensure probabilities are between 0.05 and 0.95
  team1WinProbability = Math.max(0.05, Math.min(0.95, team1WinProbability));
  const team2WinProbability = 1 - team1WinProbability;
  
  // Generate insights from significant adjustments
  const insights = adjustments
    .filter(adj => Math.abs(adj.factor) > 0.01)
    .sort((a, b) => Math.abs(b.factor) - Math.abs(a.factor))
    .slice(0, 5)
    .map(adj => adj.reason);
  
  return {
    team1WinProbability,
    team2WinProbability,
    insights
  };
}