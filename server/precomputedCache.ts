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
   * Initialize the cache - tries persisted cache first (instant), falls back to full recompute
   * Called during server startup with automatic retry on failure
   */
  async initialize(): Promise<void> {
    if (this.isInitializing) {
      console.log('⏳ [PrecomputedCache] Already initializing, skipping...');
      return;
    }
    
    this.isInitializing = true;
    this.initializationAttempts = 0;
    
    // Try loading from persisted cache first (instant startup)
    try {
      const { loadPersistedCache } = await import('./cachePersistence.js');
      const persisted = await loadPersistedCache();
      
      if (persisted && persisted.players.length > 0 && persisted.teams.length > 0) {
        this.playersCache = {
          data: persisted.players,
          timestamp: persisted.timestamp,
          version: persisted.version,
          eventFilter: this.DEFAULT_EVENT_FILTER
        };
        this.teamsCache = {
          data: persisted.teams,
          timestamp: persisted.timestamp,
          version: persisted.version,
          eventFilter: this.DEFAULT_EVENT_FILTER
        };
        
        // Restore round metrics to storage
        if (persisted.roundMetrics && Object.keys(persisted.roundMetrics).length > 0) {
          const { storage } = await import('./storage.js');
          const metricsMap = new Map(Object.entries(persisted.roundMetrics));
          await storage.setProcessedRoundMetrics(metricsMap);
          console.log(`✅ [PrecomputedCache] Restored ${metricsMap.size} team round metrics from persisted cache`);
        }
        
        this.isReady = true;
        this.lastError = null;
        this.isInitializing = false;
        this.refreshCount++;
        
        const ageHours = ((Date.now() - persisted.timestamp) / (1000 * 60 * 60)).toFixed(1);
        console.log(`⚡ [PrecomputedCache] Loaded from persisted cache in <1s (${ageHours}h old)`);
        console.log(`   📊 Players: ${persisted.players.length}`);
        console.log(`   📊 Teams: ${persisted.teams.length}`);
        this.startBackgroundRefresh();
        return;
      }
    } catch (error) {
      console.log('⚠️ [PrecomputedCache] Could not load persisted cache, falling back to full recompute');
    }
    
    console.log('🚀 [PrecomputedCache] No persisted cache found, starting full recomputation...');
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
   * Refresh all cached data and persist to Supabase storage
   * Note: Teams must be computed AFTER players since TIR uses blended PIV values from players cache
   */
  async refreshCache(): Promise<void> {
    const startTime = Date.now();
    
    // Generate version hash for this refresh
    const version = this.generateVersionHash();
    
    // Compute players first (contains blended PIV with temporal decay)
    const players = await this.computeAllPlayers(version);
    this.playersCache = players;
    
    // Then compute teams using the blended PIV values from players cache
    const teams = await this.computeAllTeams(version);
    this.teamsCache = teams;
    
    // Also compute and persist round metrics as part of refresh
    let roundMetricsMap = new Map<string, any>();
    try {
      const { processRoundData } = await import('./roundAnalytics.js');
      const { storage } = await import('./storage.js');
      roundMetricsMap = await processRoundData();
      await storage.setProcessedRoundMetrics(roundMetricsMap);
      console.log(`✅ [PrecomputedCache] Round metrics computed for ${roundMetricsMap.size} teams`);
    } catch (error) {
      console.error('⚠️ [PrecomputedCache] Round metrics computation failed:', error instanceof Error ? error.message : error);
    }
    
    const duration = Date.now() - startTime;
    this.refreshCount++;
    this.totalRefreshTime += duration;
    
    console.log(`📊 [PrecomputedCache] Refresh #${this.refreshCount} completed in ${(duration / 1000).toFixed(1)}s`);
    
    // Persist cache to Supabase storage for instant startup next time
    try {
      const { savePersistedCache } = await import('./cachePersistence.js');
      await savePersistedCache(players.data, teams.data, roundMetricsMap, version);
    } catch (error) {
      console.error('⚠️ [PrecomputedCache] Failed to persist cache (non-critical):', error instanceof Error ? error.message : error);
    }
  }
  
  /**
   * Get the most recent event date to use as reference for time-based decay
   */
  private async getMostRecentEventDate(): Promise<Date> {
    try {
      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
      
      if (!supabaseUrl || !supabaseKey) {
        console.log('⚠️ [PrecomputedCache] No Supabase config, using current date as reference');
        return new Date();
      }
      
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { data, error } = await supabase
        .from('matches')
        .select('match_date')
        .order('match_date', { ascending: false })
        .limit(1);
      
      if (error || !data || data.length === 0) {
        console.log('⚠️ [PrecomputedCache] Could not fetch latest match date, using current date');
        return new Date();
      }
      
      const latestDate = new Date(data[0].match_date);
      console.log(`📅 [PrecomputedCache] Most recent event date: ${latestDate.toISOString().split('T')[0]}`);
      return latestDate;
    } catch (e) {
      console.log('⚠️ [PrecomputedCache] Error fetching latest date, using current date');
      return new Date();
    }
  }

  /**
   * Compute PIV for all players with temporal decay (60% recent / 40% all-time)
   */
  private async computeAllPlayers(version: string): Promise<PrecomputedPlayers> {
    console.log('🧮 [PrecomputedCache] Computing PIV for all players with temporal decay...');
    
    const { supabaseDataLoader } = await import('./supabaseDataLoader.js');
    const { SupabaseDataAdapter } = await import('./supabaseDataAdapter.js');
    const { LivePIVCalculator } = await import('./livePIVCalculator.js');
    const { weightingsCache } = await import('./weightingsCache.js');
    
    // Get the reference date (most recent event date) for decay calculation
    const referenceDate = await this.getMostRecentEventDate();
    const threeMonthsAgo = new Date(referenceDate);
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
    const recentTimeRange = 'Last 3 Months';
    
    console.log(`📅 [PrecomputedCache] Temporal decay: reference=${referenceDate.toISOString().split('T')[0]}, cutoff=${threeMonthsAgo.toISOString().split('T')[0]}`);
    
    // Load managed players from Supabase
    const rawRosterData = await supabaseDataLoader.loadActiveManagedPlayers();
    
    // Create price lookup map using safeSteamId for consistent key format
    const priceMap = new Map<string, number>();
    rawRosterData.forEach(player => {
      const steamId = safeSteamId(player.steamId);
      if (steamId) {
        priceMap.set(steamId, player.price || 0);
      }
    });
    console.log(`💰 [precomputedCache] Price map created: ${priceMap.size} entries, sample prices:`, 
      Array.from(priceMap.entries()).slice(0, 3).map(([k, v]) => `${k}=$${v}`).join(', '));
    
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
    
    // Load ALL-TIME data from Supabase
    const [supabasePlayerDataAllTime, supabaseClutchDataAllTime, supabaseRoundDataAllTime, playerFileIdsAllTime] = await Promise.all([
      supabaseDataLoader.loadPlayerStats(this.DEFAULT_EVENT_FILTER, rosterData),
      supabaseDataLoader.loadClutchData(this.DEFAULT_EVENT_FILTER, rosterSteamIds),
      supabaseDataLoader.loadRoundData(this.DEFAULT_EVENT_FILTER),
      supabaseDataLoader.loadPlayerFileIds(this.DEFAULT_EVENT_FILTER)
    ]);
    
    // Load RECENT (Last 3 Months) data from Supabase
    const [supabasePlayerDataRecent, supabaseClutchDataRecent, supabaseRoundDataRecent, playerFileIdsRecent] = await Promise.all([
      supabaseDataLoader.loadPlayerStats(this.DEFAULT_EVENT_FILTER, rosterData, recentTimeRange),
      supabaseDataLoader.loadClutchData(this.DEFAULT_EVENT_FILTER, rosterSteamIds, recentTimeRange),
      supabaseDataLoader.loadRoundData(this.DEFAULT_EVENT_FILTER, recentTimeRange),
      supabaseDataLoader.loadPlayerFileIds(this.DEFAULT_EVENT_FILTER)
    ]);
    
    console.log(`📊 [PrecomputedCache] AllTime: ${supabasePlayerDataAllTime.length} players, ${supabaseRoundDataAllTime.length} rounds`);
    console.log(`📊 [PrecomputedCache] Recent (3mo): ${supabasePlayerDataRecent.length} players, ${supabaseRoundDataRecent.length} rounds`);
    
    // Use all-time data for file IDs and full round context
    const playerFileIds = playerFileIdsAllTime;
    const supabasePlayerData = supabasePlayerDataAllTime;
    const supabaseClutchData = supabaseClutchDataAllTime;
    const supabaseRoundData = supabaseRoundDataAllTime;
    
    // DEBUG: Log playerFileIds state for computeAllPlayers
    console.log(`📊 [computeAllPlayers] Player file_ids loaded: ${playerFileIds.size} players`);
    if (playerFileIds.size > 0) {
      const sampleEntries = Array.from(playerFileIds.entries()).slice(0, 3);
      sampleEntries.forEach(([steamId, fileIds]) => {
        console.log(`📊 [computeAllPlayers] Sample: steamId=${steamId}, files=${fileIds.size}`);
      });
    } else {
      console.log(`❌ [computeAllPlayers] WARNING: playerFileIds is EMPTY!`);
    }
    
    // Convert data formats
    const adaptedPlayerData = SupabaseDataAdapter.convertPlayerDataBatch(supabasePlayerData);
    const adaptedClutchData = SupabaseDataAdapter.convertClutchData(supabaseClutchData as any[]);
    const adaptedRoundData = SupabaseDataAdapter.convertRoundData(supabaseRoundData as any[]);
    
    // DEBUG: Log round data file_id status for computeAllPlayers
    const roundsWithFileIdPlayers = adaptedRoundData.filter(r => r.file_id && r.file_id.length > 0).length;
    console.log(`📊 [computeAllPlayers] Round data: ${adaptedRoundData.length} total, ${roundsWithFileIdPlayers} with file_id`);
    if (adaptedRoundData.length > 0) {
      const sampleRoundsPlayers = adaptedRoundData.slice(0, 3);
      sampleRoundsPlayers.forEach((r, i) => {
        console.log(`📊 [computeAllPlayers] Round sample ${i+1}: file_id="${r.file_id || 'EMPTY'}", ct=${r.ct_team_clan_name}`);
      });
    }
    
    // Calculate PIV using current weights for ALL-TIME data
    const pivWeightings = weightingsCache.getPIVWeightings();
    const pivCalculatorAllTime = new LivePIVCalculator(adaptedPlayerData, adaptedClutchData, adaptedRoundData);
    pivCalculatorAllTime.setPlayerFileIds(playerFileIds); // Enable player-level round filtering
    await pivCalculatorAllTime.loadRoleAssignments();
    await pivCalculatorAllTime.loadExactTotalRounds(); // Load exact rounds via steam_id → team history
    
    const fourStageResultsAllTime = await pivCalculatorAllTime.calculateFourStagePIV(undefined, pivWeightings.componentWeights);
    
    // Calculate PIV for RECENT data (Last 3 Months)
    const adaptedPlayerDataRecent = SupabaseDataAdapter.convertPlayerDataBatch(supabasePlayerDataRecent);
    const adaptedClutchDataRecent = SupabaseDataAdapter.convertClutchData(supabaseClutchDataRecent as any[]);
    const adaptedRoundDataRecent = SupabaseDataAdapter.convertRoundData(supabaseRoundDataRecent as any[]);
    
    let recentPIVMap = new Map<string, { piv: number; recentRounds: number; tSidePIV: number; ctSidePIV: number }>();
    
    if (adaptedPlayerDataRecent.length > 0) {
      const pivCalculatorRecent = new LivePIVCalculator(adaptedPlayerDataRecent, adaptedClutchDataRecent, adaptedRoundDataRecent);
      pivCalculatorRecent.setPlayerFileIds(playerFileIdsRecent);
      await pivCalculatorRecent.loadRoleAssignments();
      await pivCalculatorRecent.loadExactTotalRounds();
      
      const fourStageResultsRecent = await pivCalculatorRecent.calculateFourStagePIV(undefined, pivWeightings.componentWeights);
      
      fourStageResultsRecent.forEach(result => {
        const recentRounds = pivCalculatorRecent.getPlayerExactRounds(String(result.id)) || 0;
        recentPIVMap.set(String(result.id), {
          piv: result.piv,
          recentRounds,
          tSidePIV: result.tSidePIV,
          ctSidePIV: result.ctSidePIV
        });
      });
      
      console.log(`📊 [PrecomputedCache] Recent PIV calculated for ${recentPIVMap.size} players`);
    } else {
      console.log(`⚠️ [PrecomputedCache] No recent data available, using 100% all-time for all players`);
    }
    
    // Apply temporal decay: 60% recent + 40% all-time
    // Threshold: players with <30 recent rounds use 100% all-time
    const RECENT_WEIGHT = 0.60;
    const ALLTIME_WEIGHT = 0.40;
    const MIN_RECENT_ROUNDS = 30;
    
    // Map to PlayerWithPIV format with decay-blended PIV
    const playersWithPIV: PlayerWithPIV[] = fourStageResultsAllTime.map(result => {
      const clutchStats = pivCalculatorAllTime.getPlayerClutchStats(String(result.id));
      const osmValue = (result as any).metrics?.osm || 1;
      const icfValue = (result as any).metrics?.icf || 1;
      const scValue = (result as any).metrics?.sc || 1;
      
      // Get recent PIV data for this player
      const recentData = recentPIVMap.get(String(result.id));
      
      // Calculate blended PIV based on recent round threshold
      let blendedPIV: number;
      let blendedTSidePIV: number;
      let blendedCTSidePIV: number;
      let decayApplied = false;
      
      if (recentData && recentData.recentRounds >= MIN_RECENT_ROUNDS) {
        // Apply 60/40 decay blend
        blendedPIV = (recentData.piv * RECENT_WEIGHT) + (result.piv * ALLTIME_WEIGHT);
        blendedTSidePIV = (recentData.tSidePIV * RECENT_WEIGHT) + (result.tSidePIV * ALLTIME_WEIGHT);
        blendedCTSidePIV = (recentData.ctSidePIV * RECENT_WEIGHT) + (result.ctSidePIV * ALLTIME_WEIGHT);
        decayApplied = true;
      } else {
        // Below threshold: use 100% all-time
        blendedPIV = result.piv;
        blendedTSidePIV = result.tSidePIV;
        blendedCTSidePIV = result.ctSidePIV;
      }
      
      // Log sample decay applications
      if (decayApplied && Math.random() < 0.02) { // Log ~2% of decayed players
        console.log(`⏱️ [Decay] ${result.name}: allTime=${result.piv.toFixed(3)}, recent=${recentData?.piv.toFixed(3)}, blended=${blendedPIV.toFixed(3)} (${recentData?.recentRounds} recent rounds)`);
      }
      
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
        piv: blendedPIV,
        authenticPIV: blendedPIV,
        tSidePIV: blendedTSidePIV,
        ctSidePIV: blendedCTSidePIV,
        primaryMetric: result.primaryMetric,
        adr: (result.rawStats as any).adrTotal || (result.rawStats as any).adr || 0,
        kast: (result.rawStats as any).kastTotal || (result.rawStats as any).kast || 0,
        kd: result.kd || 0,
        rating: 0,
        price: priceMap.get(safeSteamId(result.id)) || 0,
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
          piv: blendedPIV
        }
      };
    });
    
    // Log summary of decay application
    const decayedCount = playersWithPIV.filter(p => {
      const recent = recentPIVMap.get(String(p.id));
      return recent && recent.recentRounds >= MIN_RECENT_ROUNDS;
    }).length;
    console.log(`⏱️ [PrecomputedCache] Temporal decay: ${decayedCount}/${playersWithPIV.length} players have 60/40 blend, rest use 100% all-time`);
    console.log(`✅ [PrecomputedCache] Computed PIV for ${playersWithPIV.length} players`);
    
    return {
      data: playersWithPIV,
      timestamp: Date.now(),
      version,
      eventFilter: this.DEFAULT_EVENT_FILTER
    };
  }
  
  /**
   * Compute TIR for all teams using blended PIV from players cache
   */
  private async computeAllTeams(version: string): Promise<PrecomputedTeams> {
    console.log('🧮 [PrecomputedCache] Computing TIR for all teams using blended PIV...');
    
    // Players cache must be available (contains blended PIV values)
    if (!this.playersCache) {
      throw new Error('Players cache must be computed before teams cache');
    }
    
    const { supabaseDataLoader } = await import('./supabaseDataLoader.js');
    const { SupabaseDataAdapter } = await import('./supabaseDataAdapter.js');
    const { transformToTIRTeamData, calculateLiveTeamTIR } = await import('./liveTIRCalculator.js');
    
    // Create player lookup map from players cache (with blended PIV)
    const playersByTeam = new Map<string, PlayerWithPIV[]>();
    const playerBySteamId = new Map<string, PlayerWithPIV>();
    
    this.playersCache.data.forEach(player => {
      playerBySteamId.set(String(player.steamId), player);
      
      const teamName = player.team;
      if (!playersByTeam.has(teamName)) {
        playersByTeam.set(teamName, []);
      }
      playersByTeam.get(teamName)!.push(player);
    });
    
    console.log(`📊 [computeAllTeams] Using blended PIV for ${this.playersCache.data.length} players across ${playersByTeam.size} teams`);
    
    // Load round data for TIR calculations (win rate, economic analysis, etc.)
    const supabaseRoundData = await supabaseDataLoader.loadRoundData(this.DEFAULT_EVENT_FILTER);
    const adaptedRoundData = SupabaseDataAdapter.convertRoundData(supabaseRoundData as any[]);
    
    // Calculate TIR for each team using players with blended PIV from cache
    const teamsWithTIR: TeamWithTIR[] = [];
    
    for (const [teamName, players] of Array.from(playersByTeam.entries())) {
      if (players.length < 3) continue; // Skip teams with too few players
      
      try {
        // Transform player data for TIR calculation (using blended PIV from cache)
        const playersForTIR = players.map((p: PlayerWithPIV) => ({
          steamId: p.steamId,
          name: p.name,
          tRole: p.tRole,
          ctRole: p.ctRole,
          isIGL: p.isIGL,
          piv: p.piv, // Already blended PIV from players cache
          finalPIV: p.piv,
          rawStats: p.rawStats,
          clutchByScenario: p.clutchByScenario
        }));
        
        // Get team round data
        const teamRoundData = adaptedRoundData.filter(r => 
          r.ct_team_clan_name === teamName || r.t_team_clan_name === teamName
        );
        
        const tirTeamData = transformToTIRTeamData(teamName, playersForTIR, teamRoundData);
        const tirResult = calculateLiveTeamTIR(tirTeamData, teamRoundData);
        
        // Use players directly from cache (already have blended PIV and all properties)
        const teamPlayersWithPIV = players;
        
        // Find top player by PIV
        const topPlayer = teamPlayersWithPIV.reduce((top: PlayerWithPIV, p: PlayerWithPIV) => 
          (p.piv || 0) > (top?.piv || 0) ? p : top, teamPlayersWithPIV[0]);
        
        const sumPIV = players.reduce((sum: number, p: PlayerWithPIV) => sum + (p.piv || 0), 0);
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
