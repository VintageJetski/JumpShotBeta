console.log(`🔍 clutchDataProcessor.ts module loading...`);

// Clutch data interfaces
export interface ClutchSituation {
  round_num: number;
  clutcher_steamid: string;
  clutcher_team_side: 'ct' | 't';
  opponents_at_start: number;
  clutch_kills: number;
  clutch_outcome: number; // 1 = won, 0 = lost (converted from string in supabaseDataLoader)
  round_won: boolean;
  clutcher_survived_round: number; // Converted to number (1 or 0) in supabaseDataLoader
  match_name: string;
  one_v_one_situation?: boolean; // NEW: Indicates if this is a 1v1 clutch scenario
  opponent_steamid?: string | null; // NEW: SteamID of opponent in 1v1 clutch
}

export interface PlayerClutchStats {
  steamId: string;
  totalClutches: number;
  clutchesWon: number;
  clutchConversionRate: number;
  clutchKills: number;
  clutchSurvivalRate: number;
  clutchByScenario: {
    '1v1': { attempts: number; wins: number; rate: number };
    '1v2': { attempts: number; wins: number; rate: number };
    '1v3': { attempts: number; wins: number; rate: number };
    '1v4+': { attempts: number; wins: number; rate: number };
  };
  clutchBySide: {
    ct: { attempts: number; wins: number; rate: number };
    t: { attempts: number; wins: number; rate: number };
  };
  momentumImpact: number; // Performance in streak-breaking situations
  highPressureRating: number; // Overall clutch performance under pressure
}

export class ClutchDataProcessor {
  private clutchData: ClutchSituation[] = [];
  private playerClutchStats: Map<string, PlayerClutchStats> = new Map();
  private initializationPromise: Promise<void>;
  private isInitialized = false;

  constructor() {
    console.log(`🚀 ClutchDataProcessor constructor called - starting initialization...`);
    this.initializationPromise = this.initializeAsync();
  }

  private async initializeAsync(): Promise<void> {
    console.log(`🔄 ClutchDataProcessor.initializeAsync() started`);
    await this.loadClutchData();
    this.processClutchStats();
    this.isInitialized = true;
    console.log(`✅ ClutchDataProcessor initialization complete - ${this.playerClutchStats.size} players with clutch stats`);
  }

  /**
   * Wait for clutch data to finish loading from Supabase
   * Routes should await this before accessing clutch stats
   */
  public async waitForInitialization(): Promise<void> {
    await this.initializationPromise;
  }

  private async loadClutchData(): Promise<void> {
    try {
      // Load roster steamIds from managed_players table
      const { db } = await import('./db');
      const { managedPlayers } = await import('../shared/schema');
      const { eq } = await import('drizzle-orm');
      
      const activePlayers = await db
        .select({
          steamId: managedPlayers.steamId,
        })
        .from(managedPlayers)
        .where(eq(managedPlayers.isActive, true));
      
      // Filter out empty/null/undefined steamIds to prevent Supabase bigint casting errors
      const rosterSteamIds = activePlayers
        .map(p => String(p.steamId))
        .filter(id => id && id.trim() !== '' && id !== 'null' && id !== 'undefined');
      
      console.log(`🔍 CLUTCH PROCESSOR: Loaded ${rosterSteamIds.length} valid roster steamIds from ${activePlayers.length} players`);
      console.log(`🔍 CLUTCH PROCESSOR: Sample roster steamIds:`, rosterSteamIds.slice(0, 5));
      
      // Check for MongolZ steamIds in roster
      const mongolzIds = ['76561198838822582', '76561198920720017', '76561198959824088', '76561198966340160', '76561199203563345'];
      const mongolzInRoster = mongolzIds.filter(id => rosterSteamIds.includes(id));
      console.log(`🔍 CLUTCH PROCESSOR: The MongolZ steamIds in roster: ${mongolzInRoster.length}/5`, mongolzInRoster);
      
      // Supabase-only loading - no CSV fallback per replit.md
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      await supabaseDataLoader.initialize();
      console.log(`🔄 Loading clutch data from Supabase database...`);
      
      // Pass roster steamIds to filter clutch data
      const supabaseClutchData = await supabaseDataLoader.loadClutchData('All Events', rosterSteamIds);
      
      console.log(`🔍 CLUTCH PROCESSOR: Received ${supabaseClutchData.length} clutch situations from Supabase`);
      
      if (supabaseClutchData.length > 0) {
        this.clutchData = supabaseClutchData;
        console.log(`✅ Loaded ${this.clutchData.length} clutch situations from Supabase`);
      } else {
        console.log(`⚠️ No clutch data found in Supabase for roster players - clutch stats will be 0`);
        this.clutchData = [];
      }
      
    } catch (error) {
      console.error(`❌ Error loading clutch data from Supabase:`, error);
      console.log(`⚠️ Clutch stats will be unavailable (all values will be 0)`);
      this.clutchData = [];
    }
  }

  private processClutchStats(): void {
    const playerStats: Map<string, any> = new Map();

    // Debug: Log unique steamIds
    const uniqueSteamIds = new Set(this.clutchData.map(c => c.clutcher_steamid));
    console.log(`🔍 CLUTCH DATA: ${this.clutchData.length} clutch situations for ${uniqueSteamIds.size} unique steamIds`);
    console.log(`🔍 Sample steamIds in clutch data:`, Array.from(uniqueSteamIds).slice(0, 5));
    
    // Check for The MongolZ steamIds (use strings to match Set type)
    const mongolzIds = ['76561198838822582', '76561198920720017', '76561198959824088', '76561198966340160', '76561199203563345'];
    const mongolzFound = mongolzIds.filter(id => uniqueSteamIds.has(id));
    console.log(`🔍 The MongolZ steamIds in clutch data: ${mongolzFound.length}/5 found`, mongolzFound);

    // Initialize player stats
    this.clutchData.forEach(clutch => {
      // Convert numeric steamId to string for Map key (preserves precision for large steamIds)
      const steamId = String(clutch.clutcher_steamid);
      if (!playerStats.has(steamId)) {
        playerStats.set(steamId, {
          steamId,
          totalClutches: 0,
          clutchesWon: 0,
          clutchKills: 0,
          clutchSurvivalCount: 0,
          scenarios: { '1v1': 0, '1v2': 0, '1v3': 0, '1v4+': 0 },
          scenarioWins: { '1v1': 0, '1v2': 0, '1v3': 0, '1v4+': 0 },
          sides: { ct: 0, t: 0 },
          sideWins: { ct: 0, t: 0 },
          streakBreakers: 0,
          highPressureSituations: 0
        });
      }

      const stats = playerStats.get(steamId);
      stats.totalClutches++;
      stats.clutchKills += clutch.clutch_kills;
      
      if (clutch.clutcher_survived_round) {
        stats.clutchSurvivalCount++;
      }

      // clutch_outcome is converted to number by supabaseDataLoader (1 = won, 0 = lost)
      if (clutch.clutch_outcome === 1) {
        stats.clutchesWon++;
      }

      // Categorize by scenario
      const scenario = clutch.opponents_at_start === 1 ? '1v1' :
                      clutch.opponents_at_start === 2 ? '1v2' :
                      clutch.opponents_at_start === 3 ? '1v3' : '1v4+';
      
      stats.scenarios[scenario]++;
      if (clutch.clutch_outcome === 1) {
        stats.scenarioWins[scenario]++;
      }

      // Categorize by side
      stats.sides[clutch.clutcher_team_side]++;
      if (clutch.clutch_outcome === 1) {
        stats.sideWins[clutch.clutcher_team_side]++;
      }

      // High pressure situations (1v3+ or critical rounds)
      if (clutch.opponents_at_start >= 3) {
        stats.highPressureSituations++;
      }
    });

    // SECOND PASS: Process 1v1 opponent stats
    // When 1v1_situation=TRUE, the opponent_steamid identifies the other player
    // Only the clutcher gets a record, so we infer the opponent's stats
    let oneVOneCount = 0;
    this.clutchData.forEach(clutch => {
      // Check if this is a 1v1 clutch with opponent data
      if (clutch.one_v_one_situation && clutch.opponent_steamid) {
        oneVOneCount++;
        const opponentId = String(clutch.opponent_steamid);
        
        // Initialize opponent stats if they don't exist
        if (!playerStats.has(opponentId)) {
          playerStats.set(opponentId, {
            steamId: opponentId,
            totalClutches: 0,
            clutchesWon: 0,
            clutchKills: 0,
            clutchSurvivalCount: 0,
            scenarios: { '1v1': 0, '1v2': 0, '1v3': 0, '1v4+': 0 },
            scenarioWins: { '1v1': 0, '1v2': 0, '1v3': 0, '1v4+': 0 },
            sides: { ct: 0, t: 0 },
            sideWins: { ct: 0, t: 0 },
            streakBreakers: 0,
            highPressureSituations: 0
          });
        }
        
        const opponentStats = playerStats.get(opponentId);
        
        // Opponent enters 1v1 clutch (from their perspective)
        opponentStats.scenarios['1v1']++;
        
        // Determine opponent's side (opposite of clutcher)
        const opponentSide = clutch.clutcher_team_side === 'ct' ? 't' : 'ct';
        opponentStats.sides[opponentSide]++;
        
        // If clutcher won, opponent lost (and vice versa)
        // round_won indicates if the clutcher won the round
        if (!clutch.round_won) {
          // Clutcher lost, so opponent won the 1v1
          opponentStats.scenarioWins['1v1']++;
          opponentStats.sideWins[opponentSide]++;
        }
        
        // Note: We only increment scenario-specific stats for opponents, not overall clutchesWon
        // This prevents artificial inflation of overall clutch conversion rates
        // Opponent gets credited with 1v1 scenario stats only
      }
    });
    
    console.log(`🔍 Processed ${oneVOneCount} 1v1 clutch situations with opponent tracking`);

    // Convert to final format
    playerStats.forEach((stats, steamId) => {
      const clutchConversionRate = stats.totalClutches > 0 ? stats.clutchesWon / stats.totalClutches : 0;
      const clutchSurvivalRate = stats.totalClutches > 0 ? stats.clutchSurvivalCount / stats.totalClutches : 0;
      
      // Calculate momentum impact (performance in high-stakes clutches)
      const momentumImpact = stats.highPressureSituations > 0 ? 
        (stats.scenarioWins['1v3'] + stats.scenarioWins['1v4+']) / stats.highPressureSituations : 0;

      // Calculate high pressure rating (weighted by difficulty)
      const highPressureRating = (
        (stats.scenarioWins['1v1'] * 1.0) +
        (stats.scenarioWins['1v2'] * 1.5) +
        (stats.scenarioWins['1v3'] * 2.0) +
        (stats.scenarioWins['1v4+'] * 2.5)
      ) / Math.max(stats.totalClutches, 1);

      this.playerClutchStats.set(steamId, {
        steamId,
        totalClutches: stats.totalClutches,
        clutchesWon: stats.clutchesWon,
        clutchConversionRate,
        clutchKills: stats.clutchKills,
        clutchSurvivalRate,
        clutchByScenario: {
          '1v1': { 
            attempts: stats.scenarios['1v1'], 
            wins: stats.scenarioWins['1v1'], 
            rate: stats.scenarios['1v1'] > 0 ? stats.scenarioWins['1v1'] / stats.scenarios['1v1'] : 0 
          },
          '1v2': { 
            attempts: stats.scenarios['1v2'], 
            wins: stats.scenarioWins['1v2'], 
            rate: stats.scenarios['1v2'] > 0 ? stats.scenarioWins['1v2'] / stats.scenarios['1v2'] : 0 
          },
          '1v3': { 
            attempts: stats.scenarios['1v3'], 
            wins: stats.scenarioWins['1v3'], 
            rate: stats.scenarios['1v3'] > 0 ? stats.scenarioWins['1v3'] / stats.scenarios['1v3'] : 0 
          },
          '1v4+': { 
            attempts: stats.scenarios['1v4+'], 
            wins: stats.scenarioWins['1v4+'], 
            rate: stats.scenarios['1v4+'] > 0 ? stats.scenarioWins['1v4+'] / stats.scenarios['1v4+'] : 0 
          }
        },
        clutchBySide: {
          ct: { 
            attempts: stats.sides.ct, 
            wins: stats.sideWins.ct, 
            rate: stats.sides.ct > 0 ? stats.sideWins.ct / stats.sides.ct : 0 
          },
          t: { 
            attempts: stats.sides.t, 
            wins: stats.sideWins.t, 
            rate: stats.sides.t > 0 ? stats.sideWins.t / stats.sides.t : 0 
          }
        },
        momentumImpact,
        highPressureRating
      });
    });

    console.log(`Processed clutch statistics for ${this.playerClutchStats.size} players from authentic tournament data`);
  }

  public getPlayerClutchStats(steamId: string): PlayerClutchStats | null {
    // Direct string lookup - Map uses string keys to preserve steamId precision
    const stats = this.playerClutchStats.get(steamId);
    if (!stats) {
      console.log(`🔍 CLUTCH LOOKUP MISS: steamId=${steamId} not in map (map size: ${this.playerClutchStats.size})`);
      // Log first 5 keys in map for debugging
      const sampleKeys = Array.from(this.playerClutchStats.keys()).slice(0, 5);
      console.log(`🔍 Sample keys in playerClutchStats:`, sampleKeys);
    }
    return stats || null;
  }

  public getAllClutchStats(): PlayerClutchStats[] {
    return Array.from(this.playerClutchStats.values());
  }

  public getClutchFactor(steamId: string, role: string): number {
    const stats = this.getPlayerClutchStats(steamId);
    if (!stats || stats.totalClutches === 0) {
      return 1.0; // Neutral factor for players with no clutch data
    }

    let baseFactor = 1.0;
    
    // Role-specific clutch weighting
    switch (role.toLowerCase()) {
      case 'lurker':
        // Lurkers get highest clutch weighting as it's their primary skill
        baseFactor = 0.8 + (stats.clutchConversionRate * 0.4) + (stats.momentumImpact * 0.2);
        break;
      case 'anchor':
        // Anchors valued for defensive clutches
        baseFactor = 0.85 + (stats.clutchBySide.ct.rate * 0.3) + (stats.highPressureRating * 0.15);
        break;
      case 'awp':
        // AWPers valued for high-stakes duels
        baseFactor = 0.9 + (stats.clutchByScenario['1v1'].rate * 0.2) + (stats.clutchByScenario['1v2'].rate * 0.1);
        break;
      case 'igl':
        // IGLs valued for post-clutch team performance (simplified here)
        baseFactor = 0.95 + (stats.clutchConversionRate * 0.1) + (stats.momentumImpact * 0.05);
        break;
      case 'support':
        // Support players valued for utility preservation in clutches
        baseFactor = 0.95 + (stats.clutchSurvivalRate * 0.1);
        break;
      case 'spacetaker':
        // Spacetakers valued for being left in advantageous positions
        baseFactor = 0.9 + (stats.clutchConversionRate * 0.2);
        break;
      default:
        baseFactor = 0.9 + (stats.clutchConversionRate * 0.2);
    }

    // Ensure factor stays within reasonable bounds
    return Math.max(0.7, Math.min(1.3, baseFactor));
  }

  public getContextMultiplier(steamId: string, tournamentTier: string = 'Major'): number {
    const stats = this.getPlayerClutchStats(steamId);
    if (!stats) return 1.0;

    let multiplier = 1.0;
    
    // Tournament context weighting (Major tier gets full weighting)
    if (tournamentTier === 'Major') {
      multiplier *= 1.1; // Bonus for Major tournament performance
    }

    // High-pressure performance bonus
    if (stats.highPressureRating > 0.5) {
      multiplier *= 1.05;
    }

    // Consistency bonus for players with multiple clutches
    if (stats.totalClutches >= 5 && stats.clutchConversionRate > 0.3) {
      multiplier *= 1.03;
    }

    return multiplier;
  }
}

// Export singleton instance
export const clutchProcessor = new ClutchDataProcessor();