/**
 * Precomputed Cache Module
 * 
 * Precomputes and caches PIV/TIR calculations at server startup
 * to enable instant data serving without on-demand calculation.
 * 
 * Key features:
 * - Calculates PIV for all 300+ players at startup
 * - Calculates TIR for all 35+ teams at startup  
 * - Manual refresh only (via "Refresh Data" button) - no automatic background refresh
 * - Cache invalidation when weights change
 * - Version tracking for cache coherency
 */

import { PlayerWithPIV, TeamWithTIR, PlayerRole } from '@shared/schema';
import { safeSteamId, safeSteamIdArray } from './steamIdUtils.js';

interface PrecomputedPlayers {
  data: PlayerWithPIV[];
  timestamp: number;
  version: string;
  eventFilter: string;
}

interface PrecomputedTeams {
  data: TeamWithTIR[];
  timestamp: number;
  version: string;
  eventFilter: string;
}

interface CacheStats {
  playersCount: number;
  teamsCount: number;
  lastRefresh: number;
  version: string;
  isReady: boolean;
  refreshCount: number;
  averageRefreshTime: number;
}

class PrecomputedCache {
  private playersCache: PrecomputedPlayers | null = null;
  private teamsCache: PrecomputedTeams | null = null;
  private isInitializing = false;
  private isReady = false;
  private refreshInterval: NodeJS.Timeout | null = null;
  private refreshCount = 0;
  private totalRefreshTime = 0;
  private lastError: string | null = null;
  private initializationAttempts = 0;
  
  // DISABLED: Automatic refresh removed - cache persists until manual refresh
  // private readonly REFRESH_INTERVAL = 5 * 60 * 1000; // 5 minutes
  private readonly DEFAULT_EVENT_FILTER = 'All Events';
  private readonly MAX_INIT_RETRIES = 8;
  private readonly INIT_RETRY_DELAYS = [10000, 20000, 30000, 45000, 60000, 90000, 120000, 180000]; // Extended backoff for cold starts (total ~9 minutes)
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private readonly HEALTH_CHECK_INTERVAL = 60000; // Check cache health every 60 seconds
  
  /**
   * Initialize the cache by precomputing all PIV/TIR values
   * Called during server startup with automatic retry on failure
   */
  async initialize(): Promise<void> {
    if (this.isInitializing) {
      console.log('⏳ [PrecomputedCache] Already initializing, skipping...');
      return;
    }
    
    this.isInitializing = true;
    this.initializationAttempts = 0;
    console.log('🚀 [PrecomputedCache] Starting precomputation of PIV/TIR values...');
    
    await this.initializeWithRetry();
  }
  
  /**
   * Initialize with exponential backoff retry logic
   */
  private async initializeWithRetry(): Promise<void> {
    const startTime = Date.now();
    
    while (this.initializationAttempts < this.MAX_INIT_RETRIES) {
      this.initializationAttempts++;
      
      try {
        console.log(`🔄 [PrecomputedCache] Initialization attempt ${this.initializationAttempts}/${this.MAX_INIT_RETRIES}...`);
        
        await this.refreshCache();
        
        const duration = Date.now() - startTime;
        console.log(`✅ [PrecomputedCache] Initial precomputation complete in ${(duration / 1000).toFixed(1)}s`);
        console.log(`   📊 Players: ${this.playersCache?.data.length || 0}`);
        console.log(`   📊 Teams: ${this.teamsCache?.data.length || 0}`);
        
        this.isReady = true;
        this.lastError = null;
        this.isInitializing = false;
        this.startBackgroundRefresh();
        return;
        
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.lastError = errorMessage;
        console.error(`❌ [PrecomputedCache] Initialization attempt ${this.initializationAttempts} failed:`, errorMessage);
        
        if (this.initializationAttempts < this.MAX_INIT_RETRIES) {
          const delay = this.INIT_RETRY_DELAYS[this.initializationAttempts - 1] || 60000;
          console.log(`⏳ [PrecomputedCache] Retrying in ${delay / 1000}s...`);
          await this.sleep(delay);
        }
      }
    }
    
    // All retries exhausted - log but don't crash, allow manual recovery
    console.error(`❌ [PrecomputedCache] All ${this.MAX_INIT_RETRIES} initialization attempts failed`);
    console.error(`   Last error: ${this.lastError}`);
    console.warn('⚠️ [PrecomputedCache] Cache will remain uninitialized. Use /api/precomputed-cache/force-init to retry.');
    this.isInitializing = false;
  }
  
  /**
   * Force re-initialization (for manual recovery)
   */
  async forceReinitialize(): Promise<{ success: boolean; error?: string }> {
    console.log('🔧 [PrecomputedCache] Force re-initialization requested...');
    
    // Reset state
    this.isReady = false;
    this.isInitializing = false;
    this.lastError = null;
    this.initializationAttempts = 0;
    
    // Stop existing background refresh
    this.stop();
    
    try {
      await this.initialize();
      return { success: this.isReady };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return { success: false, error: errorMessage };
    }
  }
  
  /**
   * Get last initialization error
   */
  getLastError(): string | null {
    return this.lastError;
  }
  
  /**
   * Get initialization attempts count
   */
  getInitializationAttempts(): number {
    return this.initializationAttempts;
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  /**
   * Start background refresh worker
   * DISABLED: Automatic refresh removed to reduce Supabase/Replit costs
   * Cache now persists indefinitely until manual refresh via "Refresh Data" button
   */
  private startBackgroundRefresh(): void {
    // Background refresh disabled - manual refresh only
    console.log('ℹ️ [PrecomputedCache] Automatic background refresh disabled - use "Refresh Data" button for manual refresh');
    
    // Start health check to auto-recover if cache becomes empty/stale
    this.startHealthCheck();
  }
  
  /**
   * Start background health check that auto-retries if cache is empty/failed
   * This ensures production deployments recover from cold start failures
   */
  private startHealthCheck(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    
    console.log('🏥 [PrecomputedCache] Starting health check (every 60s)...');
    
    this.healthCheckInterval = setInterval(async () => {
      // If cache is not ready or empty, try to reinitialize
      if (!this.isReady || !this.playersCache?.data.length) {
        if (!this.isInitializing) {
          console.log('🔄 [PrecomputedCache] Health check: Cache empty or not ready, attempting recovery...');
          try {
            this.isInitializing = true;
            this.initializationAttempts = 0;
            await this.initializeWithRetry();
          } catch (error) {
            console.error('❌ [PrecomputedCache] Health check recovery failed:', error);
          }
        }
      }
    }, this.HEALTH_CHECK_INTERVAL);
  }
  
  /**
   * Stop health check
   */
  private stopHealthCheck(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
  }
  
  /**
   * Refresh all cached data
   */
  async refreshCache(): Promise<void> {
    const startTime = Date.now();
    
    // Generate version hash for this refresh
    const version = this.generateVersionHash();
    
    // Compute players and teams in parallel
    const [players, teams] = await Promise.all([
      this.computeAllPlayers(version),
      this.computeAllTeams(version)
    ]);
    
    this.playersCache = players;
    this.teamsCache = teams;
    
    const duration = Date.now() - startTime;
    this.refreshCount++;
    this.totalRefreshTime += duration;
    
    console.log(`📊 [PrecomputedCache] Refresh #${this.refreshCount} completed in ${(duration / 1000).toFixed(1)}s`);
  }
  
  /**
   * Recency blending configuration
   * blendedPIV = (RECENT_WEIGHT × recentPIV) + (ALL_TIME_WEIGHT × allTimePIV)
   */
  private readonly RECENCY_BLEND = {
    recentWeight: 0.6,      // 60% weight for recent performance
    allTimeWeight: 0.4,     // 40% weight for all-time performance
    recentTimeRange: 'Last 3 Months',
    minRecentRounds: 30     // Minimum rounds required for blending (otherwise use allTime only)
  };

  /**
   * Compute PIV for all players with recency blending
   * Uses 60/40 blend of recent (last 3 months) and all-time performance
   */
  private async computeAllPlayers(version: string): Promise<PrecomputedPlayers> {
    console.log('🧮 [PrecomputedCache] Computing PIV for all players with recency blending...');
    console.log(`   📊 Blend: ${this.RECENCY_BLEND.recentWeight * 100}% recent + ${this.RECENCY_BLEND.allTimeWeight * 100}% all-time`);
    
    const { supabaseDataLoader } = await import('./supabaseDataLoader.js');
    const { SupabaseDataAdapter } = await import('./supabaseDataAdapter.js');
    const { LivePIVCalculator } = await import('./livePIVCalculator.js');
    const { weightingsCache } = await import('./weightingsCache.js');
    
    const rawRosterData = await supabaseDataLoader.loadActiveManagedPlayers();
    
    const priceMap = new Map<string, number>();
    rawRosterData.forEach(player => {
      priceMap.set(player.steamId || '', player.price || 0);
    });
    
    const rosterData = rawRosterData.map(player => ({
      name: player.name,
      steam_id: player.steamId || '',
      team: player.team,
      t_role: player.tRole,
      ct_role: player.ctRole,
      igl: player.igl,
      price: player.price || 0
    }));
    
    const rosterSteamIds = safeSteamIdArray(rosterData.map(p => p.steam_id));
    
    // Load ALL TIME data
    console.log('📊 [Recency] Loading All Time data...');
    const [allTimePlayerData, allTimeClutchData, allTimeRoundData, playerFileIds] = await Promise.all([
      supabaseDataLoader.loadPlayerStats(this.DEFAULT_EVENT_FILTER, rosterData, 'All Time'),
      supabaseDataLoader.loadClutchData(this.DEFAULT_EVENT_FILTER, rosterSteamIds, 'All Time'),
      supabaseDataLoader.loadRoundData(this.DEFAULT_EVENT_FILTER, 'All Time'),
      supabaseDataLoader.loadPlayerFileIds(this.DEFAULT_EVENT_FILTER)
    ]);
    
    // Load RECENT data (Last 3 Months)
    console.log(`📊 [Recency] Loading ${this.RECENCY_BLEND.recentTimeRange} data...`);
    const [recentPlayerData, recentClutchData, recentRoundData] = await Promise.all([
      supabaseDataLoader.loadPlayerStats(this.DEFAULT_EVENT_FILTER, rosterData, this.RECENCY_BLEND.recentTimeRange),
      supabaseDataLoader.loadClutchData(this.DEFAULT_EVENT_FILTER, rosterSteamIds, this.RECENCY_BLEND.recentTimeRange),
      supabaseDataLoader.loadRoundData(this.DEFAULT_EVENT_FILTER, this.RECENCY_BLEND.recentTimeRange)
    ]);
    
    console.log(`📊 [Recency] All Time: ${allTimePlayerData.length} players, ${allTimeRoundData.length} rounds`);
    console.log(`📊 [Recency] Recent: ${recentPlayerData.length} players, ${recentRoundData.length} rounds`);
    
    // Convert data formats for both time ranges
    const adaptedAllTimePlayerData = SupabaseDataAdapter.convertPlayerDataBatch(allTimePlayerData);
    const adaptedAllTimeClutchData = SupabaseDataAdapter.convertClutchData(allTimeClutchData as any[]);
    const adaptedAllTimeRoundData = SupabaseDataAdapter.convertRoundData(allTimeRoundData as any[]);
    
    const adaptedRecentPlayerData = SupabaseDataAdapter.convertPlayerDataBatch(recentPlayerData);
    const adaptedRecentClutchData = SupabaseDataAdapter.convertClutchData(recentClutchData as any[]);
    const adaptedRecentRoundData = SupabaseDataAdapter.convertRoundData(recentRoundData as any[]);
    
    const pivWeightings = weightingsCache.getPIVWeightings();
    
    // Calculate ALL TIME PIV
    console.log('🧮 [Recency] Calculating All Time PIV...');
    const allTimeCalculator = new LivePIVCalculator(adaptedAllTimePlayerData, adaptedAllTimeClutchData, adaptedAllTimeRoundData);
    allTimeCalculator.setPlayerFileIds(playerFileIds);
    await allTimeCalculator.loadRoleAssignments();
    await allTimeCalculator.loadExactTotalRounds();
    const allTimeResults = await allTimeCalculator.calculateFourStagePIV(undefined, pivWeightings.componentWeights);
    
    // Calculate RECENT PIV (only if we have recent data)
    let recentResults: any[] = [];
    if (adaptedRecentPlayerData.length > 0) {
      console.log('🧮 [Recency] Calculating Recent PIV...');
      const recentCalculator = new LivePIVCalculator(adaptedRecentPlayerData, adaptedRecentClutchData, adaptedRecentRoundData);
      recentCalculator.setPlayerFileIds(playerFileIds);
      await recentCalculator.loadRoleAssignments();
      await recentCalculator.loadExactTotalRounds();
      recentResults = await recentCalculator.calculateFourStagePIV(undefined, pivWeightings.componentWeights);
    }
    
    // Create lookup map for recent PIV values
    // Use total_rounds_won as an approximation for rounds played (it's close enough for sample sizing)
    // Alternatively, we could compute from file_ids but this is simpler
    const recentPIVMap = new Map<string, { piv: number; rounds: number; tSidePIV?: number; ctSidePIV?: number }>();
    recentResults.forEach(result => {
      // rawStats.total_rounds_won represents rounds won by the player's team
      // As a proxy for "rounds played", we use rounds won × 2 (assuming ~50% win rate)
      // This is conservative enough for sample sizing purposes
      const roundsWon = (result.rawStats as any)?.total_rounds_won || 
                        ((result.rawStats as any)?.t_rounds_won || 0) + ((result.rawStats as any)?.ct_rounds_won || 0);
      const estimatedTotalRounds = Math.round(roundsWon * 2); // Approximate total rounds from wins
      
      recentPIVMap.set(String(result.id), {
        piv: result.piv,
        rounds: estimatedTotalRounds,
        tSidePIV: result.tSidePIV,
        ctSidePIV: result.ctSidePIV
      });
    });
    
    // Debug: log a sample of recent player rounds
    const sampleRecent = Array.from(recentPIVMap.entries()).slice(0, 3);
    console.log(`📊 [Recency] Sample recent player rounds:`, sampleRecent.map(([id, d]) => `${id.slice(-4)}:${d.rounds}`).join(', '));
    
    // Blend PIV values
    console.log('🔀 [Recency] Blending PIV values...');
    let blendedCount = 0;
    let allTimeOnlyCount = 0;
    
    const fourStageResults = allTimeResults.map(result => {
      const steamId = String(result.id);
      const recentData = recentPIVMap.get(steamId);
      
      // Check if player has sufficient recent data for blending
      if (recentData && recentData.rounds >= this.RECENCY_BLEND.minRecentRounds) {
        blendedCount++;
        const blendedPIV = (this.RECENCY_BLEND.recentWeight * recentData.piv) + 
                          (this.RECENCY_BLEND.allTimeWeight * result.piv);
        const blendedTSidePIV = recentData.tSidePIV !== undefined && result.tSidePIV !== undefined
          ? (this.RECENCY_BLEND.recentWeight * recentData.tSidePIV) + (this.RECENCY_BLEND.allTimeWeight * result.tSidePIV)
          : result.tSidePIV;
        const blendedCtSidePIV = recentData.ctSidePIV !== undefined && result.ctSidePIV !== undefined
          ? (this.RECENCY_BLEND.recentWeight * recentData.ctSidePIV) + (this.RECENCY_BLEND.allTimeWeight * result.ctSidePIV)
          : result.ctSidePIV;
        
        return {
          ...result,
          piv: blendedPIV,
          tSidePIV: blendedTSidePIV,
          ctSidePIV: blendedCtSidePIV,
          _recencyBlended: true,
          _allTimePIV: result.piv,
          _recentPIV: recentData.piv,
          _recentRounds: recentData.rounds
        };
      } else {
        allTimeOnlyCount++;
        return {
          ...result,
          _recencyBlended: false,
          _allTimePIV: result.piv,
          _recentRounds: recentData?.rounds || 0
        };
      }
    });
    
    console.log(`✅ [Recency] Blended: ${blendedCount} players | All-time only: ${allTimeOnlyCount} players (insufficient recent data)`);
    console.log(`   📊 Min rounds threshold: ${this.RECENCY_BLEND.minRecentRounds}`);
    
    // Map to PlayerWithPIV format
    const playersWithPIV: PlayerWithPIV[] = fourStageResults.map(result => {
      const clutchStats = allTimeCalculator.getPlayerClutchStats(String(result.id));
      const osmValue = (result as any).metrics?.osm || 1;
      const icfValue = (result as any).metrics?.icf || 1;
      const scValue = (result as any).metrics?.sc || 1;
      
      return {
        id: result.id,
        steamId: result.id,
        userName: result.name,
        name: result.name,
        team: result.team,
        teamName: result.team, // Alias for frontend compatibility
        tRole: result.tRole as PlayerRole,
        ctRole: result.ctRole as PlayerRole,
        isIGL: result.isIGL,
        isMainAwper: result.tRole === 'AWP' || result.ctRole === 'AWP',
        piv: result.piv,
        authenticPIV: result.piv,
        tSidePIV: result.tSidePIV,
        ctSidePIV: result.ctSidePIV,
        primaryMetric: result.primaryMetric,
        adr: (result.rawStats as any).adrTotal || (result.rawStats as any).adr || 0,
        kast: (result.rawStats as any).kastTotal || (result.rawStats as any).kast || 0,
        kd: result.kd || 0,
        rating: 0,
        price: priceMap.get(String(result.id)) || 0,
        clutchWins: clutchStats?.clutchesWon || 0,
        clutchAttempts: clutchStats?.totalClutches || 0,
        clutchByScenario: clutchStats?.clutchByScenario || {
          '1v1': { wins: 0, attempts: 0, rate: 0 },
          '1v2': { wins: 0, attempts: 0, rate: 0 },
          '1v3': { wins: 0, attempts: 0, rate: 0 },
          '1v4+': { wins: 0, attempts: 0, rate: 0 }
        },
        rawStats: result.rawStats as any,
        modifiers: {
          osm: osmValue,
          icf: icfValue,
          sc: scValue
        },
        metrics: {
          role: result.role as PlayerRole,
          roleScores: {},
          topMetrics: {},
          roleMetrics: {},
          rcs: { value: (result as any).metrics?.rcs || 0, metrics: {} },
          icf: { value: icfValue, sigma: 0 },
          sc: { value: scValue, metric: '' },
          osm: osmValue,
          piv: result.piv
        }
      };
    });
    
    console.log(`✅ [PrecomputedCache] Computed PIV for ${playersWithPIV.length} players`);
    
    return {
      data: playersWithPIV,
      timestamp: Date.now(),
      version,
      eventFilter: this.DEFAULT_EVENT_FILTER
    };
  }
  
  /**
   * Compute TIR for all teams
   */
  private async computeAllTeams(version: string): Promise<PrecomputedTeams> {
    console.log('🧮 [PrecomputedCache] Computing TIR for all teams...');
    
    // Wait for players cache if not yet available (teams need player PIV values)
    if (!this.playersCache) {
      console.log('⏳ [PrecomputedCache] Waiting for players cache...');
      // Players should be computed first, so we'll use the in-flight computation
    }
    
    const { supabaseDataLoader } = await import('./supabaseDataLoader.js');
    const { SupabaseDataAdapter } = await import('./supabaseDataAdapter.js');
    const { LivePIVCalculator } = await import('./livePIVCalculator.js');
    const { weightingsCache } = await import('./weightingsCache.js');
    const { transformToTIRTeamData, calculateLiveTeamTIR } = await import('./liveTIRCalculator.js');
    
    // Load managed players and teams
    const rawRosterData = await supabaseDataLoader.loadActiveManagedPlayers();
    
    const rosterData = rawRosterData.map(player => ({
      name: player.name,
      steam_id: player.steamId || '',
      team: player.team,
      t_role: player.tRole,
      ct_role: player.ctRole,
      igl: player.igl,
      price: player.price || 0
    }));
    
    const rosterSteamIds = safeSteamIdArray(rosterData.map(p => p.steam_id));
    
    // Load all data from Supabase
    const [supabasePlayerData, supabaseClutchData, supabaseRoundData, playerFileIds] = await Promise.all([
      supabaseDataLoader.loadPlayerStats(this.DEFAULT_EVENT_FILTER, rosterData),
      supabaseDataLoader.loadClutchData(this.DEFAULT_EVENT_FILTER, rosterSteamIds),
      supabaseDataLoader.loadRoundData(this.DEFAULT_EVENT_FILTER),
      supabaseDataLoader.loadPlayerFileIds(this.DEFAULT_EVENT_FILTER)
    ]);
    
    // Convert data formats
    const adaptedPlayerData = SupabaseDataAdapter.convertPlayerDataBatch(supabasePlayerData);
    const adaptedClutchData = SupabaseDataAdapter.convertClutchData(supabaseClutchData as any[]);
    const adaptedRoundData = SupabaseDataAdapter.convertRoundData(supabaseRoundData as any[]);
    
    // Calculate PIV using current weights
    const pivWeightings = weightingsCache.getPIVWeightings();
    const pivCalculator = new LivePIVCalculator(adaptedPlayerData, adaptedClutchData, adaptedRoundData);
    pivCalculator.setPlayerFileIds(playerFileIds); // Enable player-level round filtering for TIR
    await pivCalculator.loadRoleAssignments();
    await pivCalculator.loadExactTotalRounds(); // Load exact rounds via steam_id → team history
    
    const fourStageResults = await pivCalculator.calculateFourStagePIV(undefined, pivWeightings.componentWeights);
    
    // Group players by team
    const teamMap = new Map<string, any[]>();
    fourStageResults.forEach(result => {
      const teamName = result.team;
      if (!teamMap.has(teamName)) {
        teamMap.set(teamName, []);
      }
      teamMap.get(teamName)!.push(result);
    });
    
    // Calculate TIR for each team
    const teamsWithTIR: TeamWithTIR[] = [];
    
    for (const [teamName, players] of Array.from(teamMap.entries())) {
      if (players.length < 3) continue; // Skip teams with too few players
      
      try {
        // Transform player data for TIR calculation
        const playersForTIR = players.map((p: any) => ({
          steamId: p.id,
          name: p.name,
          tRole: p.tRole,
          ctRole: p.ctRole,
          isIGL: p.isIGL,
          piv: p.piv,
          finalPIV: p.piv,
          rawStats: p.rawStats,
          clutchByScenario: pivCalculator.getPlayerClutchStats(String(p.id))?.clutchByScenario
        }));
        
        // Get team round data
        const teamRoundData = adaptedRoundData.filter(r => 
          r.ct_team_clan_name === teamName || r.t_team_clan_name === teamName
        );
        
        const tirTeamData = transformToTIRTeamData(teamName, playersForTIR, teamRoundData);
        const tirResult = calculateLiveTeamTIR(tirTeamData, teamRoundData);
        
        // Map players to PlayerWithPIV format for the team
        const teamPlayersWithPIV = players.map((p: any) => {
          const clutchStats = pivCalculator.getPlayerClutchStats(String(p.id));
          return {
            id: p.id,
            steamId: p.id,
            userName: p.name,
            name: p.name,
            team: p.team,
            tRole: p.tRole as PlayerRole,
            ctRole: p.ctRole as PlayerRole,
            isIGL: p.isIGL,
            isMainAwper: p.tRole === 'AWP' || p.ctRole === 'AWP',
            piv: p.piv,
            authenticPIV: p.piv,
            tSidePIV: p.tSidePIV,
            ctSidePIV: p.ctSidePIV,
            primaryMetric: p.primaryMetric,
            adr: (p.rawStats as any).adrTotal || (p.rawStats as any).adr || 0,
            kast: (p.rawStats as any).kastTotal || (p.rawStats as any).kast || 0,
            kd: p.kd || 0,
            rating: 0,
            price: 0,
            clutchWins: clutchStats?.clutchesWon || 0,
            clutchAttempts: clutchStats?.totalClutches || 0,
            clutchByScenario: clutchStats?.clutchByScenario || {
              '1v1': { wins: 0, attempts: 0, rate: 0 },
              '1v2': { wins: 0, attempts: 0, rate: 0 },
              '1v3': { wins: 0, attempts: 0, rate: 0 },
              '1v4+': { wins: 0, attempts: 0, rate: 0 }
            },
            rawStats: p.rawStats as any,
            metrics: {
              role: p.role as PlayerRole,
              roleScores: {},
              topMetrics: {},
              roleMetrics: {},
              rcs: { value: 0, metrics: {} },
              icf: { value: 0, sigma: 0 },
              sc: { value: 0, metric: '' },
              osm: 0,
              piv: p.piv
            }
          };
        });
        
        // Find top player by PIV
        const topPlayer = teamPlayersWithPIV.reduce((top: any, p: any) => 
          p.piv > (top?.piv || 0) ? p : top, teamPlayersWithPIV[0]);
        
        const sumPIV = players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0);
        const avgPIV = sumPIV / players.length;
        
        teamsWithTIR.push({
          id: teamName,
          name: teamName,
          players: teamPlayersWithPIV,
          tir: tirResult.finalTIRScaled,
          sumPIV,
          synergy: (tirResult as any).synergyMultiplier || 1.0,
          avgPIV,
          topPlayer: {
            name: topPlayer?.name || 'Unknown',
            piv: topPlayer?.piv || 0
          }
        });
        
      } catch (error) {
        console.warn(`⚠️ [PrecomputedCache] TIR calculation failed for ${teamName}:`, error);
      }
    }
    
    // Sort by TIR descending
    teamsWithTIR.sort((a, b) => (b.tir || 0) - (a.tir || 0));
    
    console.log(`✅ [PrecomputedCache] Computed TIR for ${teamsWithTIR.length} teams`);
    
    return {
      data: teamsWithTIR,
      timestamp: Date.now(),
      version,
      eventFilter: this.DEFAULT_EVENT_FILTER
    };
  }
  
  /**
   * Generate a version hash for cache coherency
   */
  private generateVersionHash(): string {
    return `v${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
  }
  
  /**
   * Get cached players (instant response)
   */
  getPlayers(): PlayerWithPIV[] | null {
    if (!this.isReady || !this.playersCache) {
      return null;
    }
    return this.playersCache.data;
  }
  
  /**
   * Get cached teams (instant response)
   */
  getTeams(): TeamWithTIR[] | null {
    if (!this.isReady || !this.teamsCache) {
      return null;
    }
    return this.teamsCache.data;
  }
  
  /**
   * Check if cache is ready
   */
  isInitialized(): boolean {
    return this.isReady;
  }
  
  /**
   * Invalidate cache (call when weights change)
   */
  async invalidate(): Promise<void> {
    console.log('🗑️ [PrecomputedCache] Cache invalidated, triggering refresh...');
    this.isReady = false;
    
    try {
      await this.refreshCache();
      this.isReady = true;
      console.log('✅ [PrecomputedCache] Cache refreshed after invalidation');
    } catch (error) {
      console.error('❌ [PrecomputedCache] Failed to refresh after invalidation:', error);
      throw error;
    }
  }
  
  /**
   * Get cache statistics
   */
  getStats(): CacheStats & { lastError?: string; initializationAttempts?: number; isInitializing?: boolean } {
    return {
      playersCount: this.playersCache?.data.length || 0,
      teamsCount: this.teamsCache?.data.length || 0,
      lastRefresh: this.playersCache?.timestamp || 0,
      version: this.playersCache?.version || 'none',
      isReady: this.isReady,
      refreshCount: this.refreshCount,
      averageRefreshTime: this.refreshCount > 0 ? this.totalRefreshTime / this.refreshCount : 0,
      lastError: this.lastError || undefined,
      initializationAttempts: this.initializationAttempts,
      isInitializing: this.isInitializing
    };
  }
  
  /**
   * Stop background refresh and health check (for cleanup)
   */
  stop(): void {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
      console.log('⏹️ [PrecomputedCache] Background refresh stopped');
    }
    this.stopHealthCheck();
  }
}

// Export singleton instance
export const precomputedCache = new PrecomputedCache();
