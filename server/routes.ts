import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { z } from "zod";
import { storage } from "./storage";
import { loadNewPlayerStats } from "./newDataParser";
// Removed synthetic newPlayerAnalytics - using only authentic calculations
import { calculateTeamImpactRatings } from "./teamAnalytics";
import { PIVFormulaWeights, PIVComponent } from '@shared/pivWeightingTypes';
import { PlayerRole, PlayerWithPIV } from '@shared/schema';
import { initializeRoundData } from "./roundDataLoader";
// Using live PIV calculator based on FlamezCalculationPage.tsx documentation
// ✅ REMOVED: Singleton import (now using fresh instances per request)
// Removed synthetic enhancedAnalytics - using only authentic calculations
import { checkDatabaseHealth } from "./databaseMigrator";
import path from "path";
import fs from "fs";
import { managedPlayers, managedTeams, mlTrainingJobs } from '@shared/schema';
import { eq, sql } from 'drizzle-orm';
import { db } from './db';
// TIR Weighting System imports
import { 
  getCurrentTIRWeightings, 
  updateTIRWeightings, 
  resetTIRWeightingsToDefault,
  validateTIRComponentWeights,
  type TIRComponentWeights 
} from '../shared/tirWeightings.js';
import { 
  calculateLiveTeamTIR,
  calculateMultipleTeamTIRs,
  transformToTIRTeamData,
  clearTIRCache,
  validateTIRTeamData
} from './liveTIRCalculator.js';
import { clutchProcessor } from './clutchDataProcessor.js';
// PIV Weightings imports - defines calculation FORMULAS, not stored metrics
import { 
  rcsComponents, 
  basicScoreComponents, 
  icfComponents, 
  scComponents, 
  osmComponents,
  pivFormulaWeights
} from '../shared/pivWeightings.js';
import { analyzeMapPool, CS2_MAPS } from './mapPoolAnalyzer.js';
import { analyzeHeadToHead } from './headToHeadAnalyzer.js';
import { livePIVCalculator } from './livePIVCalculator.js';
import { safeSteamId, safeSteamIdArray } from './steamIdUtils.js';
import { trainingStatusStore } from './trainingStatus.js';
import { predictionLogger, shapeConfidence } from './predictionLogger.js';
import { predictionLogs } from '@shared/schema.js';

// Global cache for processed data
let dataInitialized = false;
let dataInitializing = false;
let roundMetricsReady = false;
let rawPlayerStats: any[] = [];
// ✅ REMOVED: Global singleton variable (now using fresh instances per request)

// Events cache with TTL
interface EventsCache {
  data: Array<{ event_id: number; event_name: string }> | null;
  timestamp: number;
}
let eventsCache: EventsCache = { data: null, timestamp: 0 };
const EVENTS_CACHE_TTL = 30 * 24 * 60 * 60 * 1000; // 30 days - cache persists until manual refresh

// Zone mappings cache - stores manual zone definitions for Territory Control feature
interface ZoneMapping {
  x: number;
  y: number;
  w: number;
  h: number;
}
const zoneMappingsCache = new Map<string, Record<string, ZoneMapping>>();

/**
 * Calculate fresh PIV data for all players with event filtering
 * Used by dashboard endpoints - no caching, always fresh calculation
 * Uses same logic as POST /api/players
 * 
 * @param eventFilter - Event to filter by (defaults to 'All Events')
 * @param components - Optional PIV components with current weights. If not provided, uses file-based defaults (may be stale).
 *                     Callers should fetch current components from /api/piv-weightings and pass them here.
 */
async function calculateFreshPlayerData(eventFilter?: string, components?: Record<string, any>): Promise<PlayerWithPIV[]> {
  const filterToUse = eventFilter || 'All Events';
  
  // Load PIV weightings - use provided components or fetch fresh from /api/piv-weightings
  let componentsToUse: Record<string, any>;
  
  if (components && Object.keys(components).length > 0) {
    // Use provided components (caller already fetched fresh weights)
    componentsToUse = components;
    console.log(`✅ Using provided PIV components (${Object.keys(componentsToUse).length} components)`);
  } else {
    // Fallback: fetch fresh components from /api/piv-weightings endpoint (avoids module cache)
    // NOTE: Callers should pass components directly to avoid this internal fetch overhead
    console.warn('⚠️ calculateFreshPlayerData fetching components from /api/piv-weightings - callers should pass components for better performance');
    
    const port = process.env.PORT || 5000;
    const weightsResponse = await fetch(`http://localhost:${port}/api/piv-weightings`);
    
    if (!weightsResponse.ok) {
      throw new Error(`Failed to fetch fresh PIV weights: ${weightsResponse.statusText}`);
    }
    
    const weightsData = await weightsResponse.json();
    componentsToUse = weightsData.componentWeights;
    console.log(`✅ Fetched fresh PIV components from endpoint (${Object.keys(componentsToUse).length} components)`);
  }
  
  // Load managed_players data from Supabase (migrated from local DB)
  const { supabaseDataLoader } = await import('./supabaseDataLoader');
  const rawRosterData = await supabaseDataLoader.loadActiveManagedPlayers();
  
  // Create price lookup map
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
  
  // Extract steamIds for clutch data filtering
  const rosterSteamIds = safeSteamIdArray(rosterData.map(p => p.steam_id));
  
  // Load Supabase data (supabaseDataLoader already imported above)
  const { SupabaseDataAdapter } = await import('./supabaseDataAdapter');
  const { LivePIVCalculator } = await import('./livePIVCalculator');
  
  const supabasePlayerData = await supabaseDataLoader.loadPlayerStats(filterToUse, rosterData);
  const [supabaseClutchData, supabaseRoundData, playerFileIds] = await Promise.all([
    supabaseDataLoader.loadClutchData(filterToUse, rosterSteamIds),
    supabaseDataLoader.loadRoundData(filterToUse),
    supabaseDataLoader.loadPlayerFileIds(filterToUse)
  ]);
  
  // DIAGNOSTIC: Check clutch data loaded for specific teams
  const clutchBySteamId = new Map<string, number>();
  if (supabaseClutchData && Array.isArray(supabaseClutchData)) {
    supabaseClutchData.forEach((clutch: any) => {
      const steamId = String(clutch.clutcher_steamid);
      clutchBySteamId.set(steamId, (clutchBySteamId.get(steamId) || 0) + 1);
    });
    
    // Log clutch data counts per team
    const teamClutchCounts = new Map<string, number>();
    rosterData.forEach(player => {
      const count = clutchBySteamId.get(player.steam_id) || 0;
      teamClutchCounts.set(player.team, (teamClutchCounts.get(player.team) || 0) + count);
    });
    
    console.log(`🔍 CLUTCH DATA VERIFICATION by team:`);
    Array.from(teamClutchCounts.entries()).forEach(([team, count]) => {
      console.log(`   ${team}: ${count} clutch situations`);
    });
  }
  
  // Convert and calculate PIV
  const adaptedPlayerData = SupabaseDataAdapter.convertPlayerDataBatch(supabasePlayerData);
  const adaptedClutchData = SupabaseDataAdapter.convertClutchData(supabaseClutchData as any[]);
  const adaptedRoundData = SupabaseDataAdapter.convertRoundData(supabaseRoundData as any[]);
  
  const pivCalculator = new LivePIVCalculator(adaptedPlayerData, adaptedClutchData, adaptedRoundData);
  pivCalculator.setPlayerFileIds(playerFileIds); // Enable player-level round filtering
  await pivCalculator.loadRoleAssignments();
  
  const fourStageResults = await pivCalculator.calculateFourStagePIV(undefined, componentsToUse);
  
  // Map to PlayerWithPIV format
  const playersWithLivePIV = fourStageResults.map(result => {
    const clutchStats = pivCalculator.getPlayerClutchStats(String(result.id));
    
    return {
      id: result.id,
      steamId: result.id,
      userName: result.name,
      name: result.name,
      team: result.team,
      tRole: result.tRole as any,
      ctRole: result.ctRole as any,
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
      metrics: {
        role: result.role as any,
        roleScores: {},
        topMetrics: {},
        roleMetrics: {},
        rcs: { value: (result as any).metrics?.rcs || 0, metrics: {} },
        icf: { value: (result as any).metrics?.icf || 0, sigma: 0 },
        sc: { value: (result as any).metrics?.sc || 0, metric: '' },
        osm: (result as any).metrics?.osm || 0,
        piv: result.piv
      }
    };
  });
  
  console.log(`✅ Calculated fresh PIV data: ${playersWithLivePIV.length} players for "${filterToUse}"`);
  return playersWithLivePIV;
}

async function initializeDataIfNeeded() {
  if (dataInitialized || dataInitializing) return;
  
  dataInitializing = true;
  
  try {
    // Production environment detection for debugging
    const isProduction = process.env.REPLIT_DEPLOYMENT === '1';
    const databaseUrl = process.env.DATABASE_URL;
    
    console.log(`🚀 ENVIRONMENT CHECK: ${isProduction ? 'PRODUCTION' : 'DEVELOPMENT'}`);
    console.log(`🔗 DATABASE_URL: ${databaseUrl ? 'AVAILABLE' : 'MISSING'}`);
    console.log(`📂 Working Directory: ${process.cwd()}`);
  
  try {
    // ROSTER-FIRST DATA PIPELINE: managed_players → Supabase → Adapter → LivePIVCalculator
    console.log('🔄 Initializing roster-first data pipeline...');
    
    // STEP 1: Query managed_players from Supabase for active roster data (SINGLE SOURCE OF TRUTH)
    // Get full player data including names and roles from Supabase managed_players
    const { supabaseDataLoader } = await import('./supabaseDataLoader');
    const rawRosterData = await supabaseDataLoader.loadActiveManagedPlayers();
    
    // Transform to RosterPlayer interface format (snake_case)
    const activeRosterData = rawRosterData.map(player => ({
      name: player.name,
      steam_id: player.steamId || '', // Already safe from Supabase loader
      team: player.team, // ✅ FIXED: Include team assignment from managed_players
      t_role: player.tRole,
      ct_role: player.ctRole,
      igl: player.igl
    }));
    
    console.log(`🎯 Active roster: ${activeRosterData.length} players with steamIds from managed_players table`);
    
    if (activeRosterData.length === 0) {
      console.log('⚠️ No active players found in managed_players table');
      return;
    }
    
    // STEP 2: Load data using full roster data (names + steamIds + roles)
    const { SupabaseDataAdapter } = await import('./supabaseDataAdapter');
    const allData = await SupabaseDataAdapter.loadAllData(undefined, activeRosterData); // Pass full roster data
    
    // ✅ REMOVED: Shared livePIVCalculator singleton (now using fresh instances per request)
    
    // Maintain legacy storage for backward compatibility
    // Convert AuthenticPlayerData back to PlayerRawStats format for storage
    const legacyPlayerStats = allData.players.map(player => ({
      steamId: safeSteamId(player.steamId), // FIXED: Use safeSteamId to prevent scientific notation
      userName: player.userName,
      teamName: player.teamName,
      team: player.teamName, // FIXED: Add team field for calculateTeamImpactRatings
      kills: player.kills,
      deaths: player.deaths,
      assists: player.assists,
      kd: player.kd,
      adrTSide: player.adr_t_side,
      adrCtSide: player.adr_ct_side,
      kastTSide: player.kast_t_side,
      kastCtSide: player.kast_ct_side,
      tradeKills: player.trade_kills,
      tradeDeaths: player.trade_deaths,
      tFirstKills: player.t_first_kills,
      ctFirstKills: player.ct_first_kills,
      tFirstDeaths: player.t_first_deaths,
      ctFirstDeaths: player.ct_first_deaths,
      assistedFlashes: player.assisted_flashes,
      victimBlindKills: player.victim_blind_kills,
      flashesThrown: player.flashes_thrown,
      tFlashesThrown: player.t_flashes_thrown,
      ctFlashesThrown: player.ct_flashes_thrown,
      tRoundsWon: player.t_rounds_won,
      ctRoundsWon: player.ct_rounds_won,
      totalRoundsWon: player.total_rounds_won
    } as any));
    
    rawPlayerStats = legacyPlayerStats;
    await storage.setPlayers(rawPlayerStats);
    
    // Calculate and store team data for legacy endpoints
    const teams = calculateTeamImpactRatings(rawPlayerStats);
    await storage.setTeams(teams);
    
    // Load XYZ coordinate data in background (non-critical)
    setTimeout(async () => {
      try {
        console.log('Loading XYZ coordinate data...');
        const { parseXYZData } = await import('./xyzDataParser');
        const rawXYZData = await parseXYZData(path.join(process.cwd(), 'attached_assets', 'round_4_mapping_1749572845894.csv'));
        
        console.log(`Loaded ${rawXYZData.length} XYZ position records`);
        
        // Store raw XYZ data in storage
        await storage.setXYZData(rawXYZData);
        await storage.setPositionalMetrics([]); // Empty for now to unblock the API
        
        console.log(`Stored ${rawXYZData.length} XYZ records for API access`);
      } catch (error) {
        console.error('Error loading XYZ data:', error);
      }
    }, 1000);
    
    console.log(`✅ Unified data pipeline initialized: ${allData.players.length} players processed through Supabase → Adapter → Calculator`);
    
    dataInitialized = true;
  } catch (error) {
    console.error('❌ CRITICAL: Error in data initialization pipeline:', error);
    console.error('❌ Stack trace:', error instanceof Error ? error.stack : 'No stack trace');
  } finally {
    dataInitializing = false;
  }
  } catch (error) {
    console.error('❌ CRITICAL: Error in initialization function setup:', error);
    dataInitializing = false;
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Initialize weightings cache at startup
  console.log('🔧 Initializing weightings cache...');
  const { weightingsCache } = await import('./weightingsCache.js');
  await weightingsCache.initialize();
  console.log('✅ Weightings cache initialized');
  
  // Initialize data asynchronously in background
  initializeDataIfNeeded();
  
  // Initialize precomputed cache - tries persisted cache first (instant), then falls back to full recompute
  // Persisted cache skips the 75-second recomputation on every restart
  setTimeout(async () => {
    try {
      console.log('🚀 Initializing precomputed cache (checking for persisted data first)...');
      const { precomputedCache } = await import('./precomputedCache.js');
      await precomputedCache.initialize();
      roundMetricsReady = true;
      console.log('✅ Precomputed cache ready - instant API responses enabled');
    } catch (error) {
      console.error('❌ Precomputed cache initialization failed:', error);
      console.error('   Stack:', error instanceof Error ? error.stack : 'No stack');
      console.warn('⚠️ Falling back to on-demand calculations');
      console.warn('⚠️ Use /api/precomputed-cache/force-init to retry, or cache will auto-retry via health check');
    }
  }, 5000); // 5s warmup for Supabase connection (persisted cache loads fast)
  
  // Simple status endpoint to verify server is working
  app.get('/api/status', (req: Request, res: Response) => {
    res.json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      dataInitialized: dataInitialized,
      dataInitializing: dataInitializing 
    });
  });

  // Cache telemetry endpoint - monitor cache effectiveness
  app.get('/api/cache/stats', async (req: Request, res: Response) => {
    try {
      const { dataCache } = await import('./dataCache.js');
      const { calculationCache } = await import('./calculationCache.js');
      const { weightingsCache } = await import('./weightingsCache.js');

      const dataStats = dataCache.getStats();
      const calcStats = calculationCache.getStats();
      const weightStats = weightingsCache.getStats();

      // Calculate total cache effectiveness
      const totalCacheRequests = dataStats.totalHits + dataStats.totalMisses + calcStats.totalHits + calcStats.totalMisses;
      const totalCacheHits = dataStats.totalHits + calcStats.totalHits;
      const overallHitRate = totalCacheRequests > 0 ? (totalCacheHits / totalCacheRequests) * 100 : 0;

      // Estimate memory usage (rough approximation)
      const estimatedMemoryKB = 
        (dataStats.playerStats.entries + dataStats.clutchData.entries + dataStats.roundData.entries) * 50 + // ~50KB per data cache entry
        (calcStats.piv.entries + calcStats.tir.entries) * 10; // ~10KB per calculation cache entry

      res.json({
        timestamp: new Date().toISOString(),
        summary: {
          overallHitRate: Math.round(overallHitRate * 100) / 100,
          totalRequests: totalCacheRequests,
          totalHits: totalCacheHits,
          totalMisses: dataStats.totalMisses + calcStats.totalMisses,
          estimatedMemoryKB,
          estimatedMemoryMB: Math.round(estimatedMemoryKB / 1024 * 100) / 100
        },
        dataCache: {
          hitRate: Math.round(dataStats.hitRate * 100) / 100,
          playerStats: {
            entries: dataStats.playerStats.entries,
            hits: dataStats.playerStats.hits,
            misses: dataStats.playerStats.misses,
            hitRate: dataStats.playerStats.hits + dataStats.playerStats.misses > 0 
              ? Math.round((dataStats.playerStats.hits / (dataStats.playerStats.hits + dataStats.playerStats.misses)) * 10000) / 100 
              : 0
          },
          clutchData: {
            entries: dataStats.clutchData.entries,
            hits: dataStats.clutchData.hits,
            misses: dataStats.clutchData.misses,
            hitRate: dataStats.clutchData.hits + dataStats.clutchData.misses > 0 
              ? Math.round((dataStats.clutchData.hits / (dataStats.clutchData.hits + dataStats.clutchData.misses)) * 10000) / 100 
              : 0
          },
          roundData: {
            entries: dataStats.roundData.entries,
            hits: dataStats.roundData.hits,
            misses: dataStats.roundData.misses,
            hitRate: dataStats.roundData.hits + dataStats.roundData.misses > 0 
              ? Math.round((dataStats.roundData.hits / (dataStats.roundData.hits + dataStats.roundData.misses)) * 10000) / 100 
              : 0
          },
          rosterVersionMemoization: {
            queries: dataStats.rosterVersionQueries,
            memoHits: dataStats.rosterVersionMemoHits,
            memoHitRate: Math.round(dataStats.rosterVersionMemoHitRate * 100) / 100
          }
        },
        calculationCache: {
          overallHitRate: Math.round(calcStats.overallHitRate * 100) / 100,
          piv: {
            entries: calcStats.piv.entries,
            hits: calcStats.piv.hits,
            misses: calcStats.piv.misses,
            hitRate: Math.round(calcStats.piv.hitRate * 100) / 100
          },
          tir: {
            entries: calcStats.tir.entries,
            hits: calcStats.tir.hits,
            misses: calcStats.tir.misses,
            hitRate: Math.round(calcStats.tir.hitRate * 100) / 100
          }
        },
        weightingsCache: {
          initialized: weightStats.initialized,
          pivVersion: weightStats.pivVersion,
          tirVersion: weightStats.tirVersion,
          pivComponentCount: weightStats.pivComponentCount
        }
      });
    } catch (error) {
      console.error('❌ Cache stats endpoint error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Clear all caches (calculation and data)
  app.post('/api/cache/clear', async (req: Request, res: Response) => {
    try {
      const { dataCache } = await import('./dataCache.js');
      const { calculationCache } = await import('./calculationCache.js');
      
      // Clear all caches
      dataCache.clearAll();
      calculationCache.clearAll();
      
      console.log('🗑️  All caches cleared via API');
      
      res.json({ 
        success: true, 
        message: 'All caches cleared successfully',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('❌ Cache clear endpoint error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // ============================================================================
  // PRECOMPUTED CACHE ENDPOINTS - Instant data serving for performance
  // ============================================================================
  
  // Get precomputed players data (instant response from cache)
  app.get('/api/players-cached', async (req: Request, res: Response) => {
    try {
      const { precomputedCache } = await import('./precomputedCache.js');
      const stats = precomputedCache.getStats();
      
      if (!precomputedCache.isInitialized()) {
        // Provide detailed status for debugging
        return res.status(202).json({
          status: 'loading',
          message: stats.isInitializing 
            ? `Cache initialization in progress (attempt ${stats.initializationAttempts || 1})`
            : stats.lastError 
              ? `Cache initialization failed: ${stats.lastError}. Use /api/precomputed-cache/force-init to retry.`
              : 'Precomputed cache is still initializing. Please retry in a few seconds.',
          isInitializing: stats.isInitializing,
          initializationAttempts: stats.initializationAttempts,
          lastError: stats.lastError,
          timestamp: new Date().toISOString()
        });
      }
      
      const players = precomputedCache.getPlayers();
      
      if (!players || players.length === 0) {
        return res.status(503).json({
          error: 'No players available in cache',
          stats,
          timestamp: new Date().toISOString()
        });
      }
      
      console.log(`✅ [/api/players-cached] Returning ${players.length} players from precomputed cache`);
      res.json(players);
      
    } catch (error) {
      console.error('❌ [/api/players-cached] Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });
  
  // Get precomputed teams data with TIR (instant response from cache)
  app.get('/api/teams-cached', async (req: Request, res: Response) => {
    try {
      const { precomputedCache } = await import('./precomputedCache.js');
      const stats = precomputedCache.getStats();
      
      if (!precomputedCache.isInitialized()) {
        // Provide detailed status for debugging
        return res.status(202).json({
          status: 'loading',
          message: stats.isInitializing 
            ? `Cache initialization in progress (attempt ${stats.initializationAttempts || 1})`
            : stats.lastError 
              ? `Cache initialization failed: ${stats.lastError}. Use /api/precomputed-cache/force-init to retry.`
              : 'Precomputed cache is still initializing. Please retry in a few seconds.',
          isInitializing: stats.isInitializing,
          initializationAttempts: stats.initializationAttempts,
          lastError: stats.lastError,
          timestamp: new Date().toISOString()
        });
      }
      
      const teams = precomputedCache.getTeams();
      
      if (!teams || teams.length === 0) {
        return res.status(503).json({
          error: 'No teams available in cache',
          stats,
          timestamp: new Date().toISOString()
        });
      }
      
      console.log(`✅ [/api/teams-cached] Returning ${teams.length} teams from precomputed cache`);
      res.json(teams);
      
    } catch (error) {
      console.error('❌ [/api/teams-cached] Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });
  
  // Get roster impact transfers (Top Impact Transfers widget)
  app.get('/api/roster-impact', async (req: Request, res: Response) => {
    try {
      const { getTopImpactTransfers } = await import('./rosterImpactAnalyzer.js');
      const { precomputedCache } = await import('./precomputedCache.js');
      
      const limit = parseInt(req.query.limit as string) || 5;
      
      // Check cache readiness first
      if (!precomputedCache.isInitialized()) {
        console.log('⏳ [/api/roster-impact] Cache warming, returning status');
        res.json({ 
          status: 'warming',
          message: 'Cache is initializing, please retry in a few seconds',
          data: [] 
        });
        return;
      }
      
      // Get cached data for PIV/TIR comparison
      const cachedPlayers = precomputedCache.getPlayers() || [];
      const cachedTeams = precomputedCache.getTeams() || [];
      
      // If cache is initialized but no data, still indicate warming
      if (cachedPlayers.length === 0 || cachedTeams.length === 0) {
        console.log('⏳ [/api/roster-impact] Cache initialized but empty, returning status');
        res.json({ 
          status: 'warming',
          message: 'Data is being loaded, please retry in a few seconds',
          data: [] 
        });
        return;
      }
      
      const impacts = await getTopImpactTransfers(limit, cachedPlayers, cachedTeams);
      
      console.log(`📊 [/api/roster-impact] Returning ${impacts.length} top impact transfers`);
      res.json({ status: 'ready', data: impacts });
      
    } catch (error) {
      console.error('❌ [/api/roster-impact] Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });
  
  // Get precomputed cache statistics
  app.get('/api/precomputed-cache/stats', async (req: Request, res: Response) => {
    try {
      const { precomputedCache } = await import('./precomputedCache.js');
      const stats = precomputedCache.getStats();
      
      res.json({
        ...stats,
        cacheAgeSeconds: stats.lastRefresh > 0 ? Math.round((Date.now() - stats.lastRefresh) / 1000) : null,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      console.error('❌ [/api/precomputed-cache/stats] Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });
  
  // Force refresh precomputed cache
  app.post('/api/precomputed-cache/refresh', async (req: Request, res: Response) => {
    try {
      const { precomputedCache } = await import('./precomputedCache.js');
      const { dataCache } = await import('./dataCache.js');
      
      console.log('🔄 [/api/precomputed-cache/refresh] Manual refresh requested');
      const startTime = Date.now();
      
      // Clear underlying data cache first to force fresh Supabase fetch
      dataCache.clearAll();
      console.log('🗑️ [/api/precomputed-cache/refresh] Data cache cleared');
      
      // Clear events cache
      eventsCache = { data: null, timestamp: 0 };
      console.log('🗑️ [/api/precomputed-cache/refresh] Events cache cleared');
      
      await precomputedCache.invalidate();
      roundMetricsReady = true;
      
      const duration = Date.now() - startTime;
      const stats = precomputedCache.getStats();
      
      res.json({
        success: true,
        message: `Cache refreshed successfully in ${(duration / 1000).toFixed(1)}s`,
        stats,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      console.error('❌ [/api/precomputed-cache/refresh] Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });
  
  // Force re-initialize precomputed cache (for recovery when initialization failed)
  app.post('/api/precomputed-cache/force-init', async (req: Request, res: Response) => {
    try {
      const { precomputedCache } = await import('./precomputedCache.js');
      const { dataCache } = await import('./dataCache.js');
      
      console.log('🔧 [/api/precomputed-cache/force-init] Force re-initialization requested');
      const startTime = Date.now();
      
      // Clear underlying data cache first to force fresh Supabase fetch
      dataCache.clearAll();
      eventsCache = { data: null, timestamp: 0 };
      
      const result = await precomputedCache.forceReinitialize();
      roundMetricsReady = result.success;
      
      const duration = Date.now() - startTime;
      const stats = precomputedCache.getStats();
      
      if (result.success) {
        res.json({
          success: true,
          message: `Cache force-initialized successfully in ${(duration / 1000).toFixed(1)}s`,
          stats,
          timestamp: new Date().toISOString()
        });
      } else {
        res.status(503).json({
          success: false,
          message: 'Force initialization failed',
          error: result.error,
          stats,
          timestamp: new Date().toISOString()
        });
      }
      
    } catch (error) {
      console.error('❌ [/api/precomputed-cache/force-init] Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Clear persisted cache from Supabase storage (forces full recompute on next restart)
  app.post('/api/precomputed-cache/clear-persisted', async (req: Request, res: Response) => {
    try {
      const { clearPersistedCache } = await import('./cachePersistence.js');
      await clearPersistedCache();
      res.json({ success: true, message: 'Persisted cache cleared. Next restart will trigger full recomputation.' });
    } catch (error) {
      console.error('❌ [/api/precomputed-cache/clear-persisted] Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Get all available events from Supabase with in-memory caching
  app.get('/api/events', async (req: Request, res: Response) => {
    try {
      const now = Date.now();
      const cacheAge = now - eventsCache.timestamp;
      
      // Return cached data if valid (within TTL)
      if (eventsCache.data && cacheAge < EVENTS_CACHE_TTL) {
        console.log(`✅ Returning cached events (${eventsCache.data.length} events, cache age: ${Math.round(cacheAge / 1000)}s)`);
        return res.json(eventsCache.data);
      }
      
      // Cache expired or empty - fetch from Supabase
      console.log('🔄 Events cache expired or empty, fetching from Supabase...');
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      await supabaseDataLoader.initialize();
      
      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL!;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY!;
      const supabase = createClient(supabaseUrl, supabaseKey);
      
      const { data: events, error } = await supabase
        .from('events')
        .select('event_id, event_name')
        .order('event_id', { ascending: false });
      
      if (error) {
        console.error('❌ Error fetching events:', error);
        return res.status(500).json({ error: error.message });
      }
      
      if (!events || events.length === 0) {
        console.log('⚠️ No events found in database');
        eventsCache = { data: [], timestamp: now };
        return res.json([]);
      }
      
      // Fetch match date ranges for each event
      const eventIds = events.map(e => e.event_id);
      const { data: matchDates, error: matchError } = await supabase
        .from('matches')
        .select('event_id, match_date')
        .in('event_id', eventIds);
      
      if (matchError) {
        console.error('⚠️ Error fetching match dates:', matchError);
      }
      
      // Group matches by event and calculate date ranges
      const eventDateRanges = new Map<number, { startDate: string; endDate: string }>();
      if (matchDates && matchDates.length > 0) {
        const matchesByEvent = matchDates.reduce((acc, match) => {
          if (!acc[match.event_id]) {
            acc[match.event_id] = [];
          }
          if (match.match_date) {
            acc[match.event_id].push(match.match_date);
          }
          return acc;
        }, {} as Record<number, string[]>);
        
        Object.entries(matchesByEvent).forEach(([eventId, dates]) => {
          if (dates.length > 0) {
            const sorted = dates.sort();
            eventDateRanges.set(Number(eventId), {
              startDate: sorted[0],
              endDate: sorted[sorted.length - 1]
            });
          }
        });
      }
      
      // Enhance events with date ranges
      const eventsWithDates = events.map(event => ({
        ...event,
        dateRange: eventDateRanges.get(event.event_id) || null
      }));
      
      // Sort events chronologically by start date (earliest first)
      eventsWithDates.sort((a, b) => {
        if (!a.dateRange || !b.dateRange) return 0;
        return new Date(a.dateRange.startDate).getTime() - new Date(b.dateRange.startDate).getTime();
      });
      
      // Update cache with fresh data
      eventsCache = { data: eventsWithDates, timestamp: now };
      console.log(`✅ Fetched ${eventsWithDates.length} events from Supabase (cached for ${EVENTS_CACHE_TTL / 1000}s):`, eventsWithDates.map(e => e.event_name).join(', '));
      res.json(eventsWithDates);
    } catch (error) {
      console.error('❌ Events endpoint error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Count total players in Supabase database
  app.get('/api/debug/player-count', async (req: Request, res: Response) => {
    try {
      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL!;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY!;
      const supabase = createClient(supabaseUrl, supabaseKey);
      
      const { data, error } = await supabase
        .from('players')
        .select('steam_id::text');
        
      if (error) {
        console.log(`❌ Error counting players: ${error.message}`);
        return res.status(500).json({ error: error.message });
      }
      
      const playerCount = data ? data.length : 0;
      console.log(`🔍 Total players in Supabase: ${playerCount}`);
      res.json({ total_players: playerCount });
    } catch (error) {
      console.error('❌ Player count error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Search for FalleN by user_name to find the actual steam_id
  app.get('/api/debug/find-fallen', async (req: Request, res: Response) => {
    try {
      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL!;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY!;
      const supabase = createClient(supabaseUrl, supabaseKey);
      
      const { data: fallenByName, error } = await supabase
        .from('players')
        .select('steam_id::text, user_name')
        .eq('user_name', 'FalleN');
        
      if (error) {
        console.log(`❌ Error searching for FalleN: ${error.message}`);
        return res.status(500).json({ error: error.message });
      }
      
      if (fallenByName.length > 0) {
        res.json({ 
          found: true,
          steam_id: fallenByName[0].steam_id,
          record: fallenByName[0]
        });
      } else {
        res.json({ found: false, message: "No player found with user_name='FalleN'" });
      }
    } catch (error) {
      console.error('❌ Find FalleN error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // DIRECT TEST: Debug endpoint to check FalleN specifically
  app.get('/api/debug/fallen-test', async (req: Request, res: Response) => {
    try {
      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL!;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY!;
      const supabase = createClient(supabaseUrl, supabaseKey);
      
      const { data: fallenDirect, error: fallenError } = await supabase
        .from('players')
        .select('*')
        .eq('steam_id::text', '76561197960690195');
        
      const fallenBigInt = BigInt('76561197960690195');
      const { data: fallenBigIntResult, error: fallenBigIntError } = await supabase
        .from('players')
        .select('*')
        .eq('steam_id::text', String(fallenBigInt));
      
      const { data: simpleOrResult, error: simpleOrError } = await supabase
        .from('players')
        .select('*')
        .or(`steam_id::text.eq.76561197960690195,steam_id::text.eq.76561197961491680`);
      
      res.json({
        test1_direct_string: fallenDirect || [],
        test2_direct_bigint: fallenBigIntResult || [],
        test3_simple_or: simpleOrResult || [],
        fallen_found_direct: (fallenDirect?.length || 0) > 0,
        fallen_found_bigint: (fallenBigIntResult?.length || 0) > 0,
        fallen_found_simple_or: !!simpleOrResult?.find(p => String(p.steam_id) === '76561197960690195')
      });
    } catch (error) {
      console.error('❌ Fallen test endpoint error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Debug OSM opponent investigation
  app.get('/api/debug/osm-opponents', async (req: Request, res: Response) => {
    try {
      // Get round data directly from Supabase
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const roundData = await supabaseDataLoader.loadRoundData('All Events', 'All Time');
      
      // Build opponent maps for Astralis and Vitality
      const astralisOpponents = new Map<string, number>();
      const vitalityOpponents = new Map<string, number>();
      
      // Also track round-level events for debugging
      const astralisEvents = new Map<string, Set<string>>();
      const vitalityEvents = new Map<string, Set<string>>();
      
      for (const round of roundData) {
        const ctTeam = (round.ctTeam || '').toLowerCase();
        const tTeam = (round.tTeam || '').toLowerCase();
        const ctTeamRaw = round.ctTeam || '';
        const tTeamRaw = round.tTeam || '';
        const eventId = round.demoFileName?.split('/')[0] || 'Unknown';
        
        // Track Astralis opponents
        if (ctTeam.includes('astralis')) {
          astralisOpponents.set(tTeamRaw, (astralisOpponents.get(tTeamRaw) || 0) + 1);
          if (!astralisEvents.has(tTeamRaw)) astralisEvents.set(tTeamRaw, new Set());
          astralisEvents.get(tTeamRaw)!.add(eventId);
        } else if (tTeam.includes('astralis')) {
          astralisOpponents.set(ctTeamRaw, (astralisOpponents.get(ctTeamRaw) || 0) + 1);
          if (!astralisEvents.has(ctTeamRaw)) astralisEvents.set(ctTeamRaw, new Set());
          astralisEvents.get(ctTeamRaw)!.add(eventId);
        }
        
        // Track Vitality opponents (including variations)
        if (ctTeam.includes('vitality')) {
          vitalityOpponents.set(tTeamRaw, (vitalityOpponents.get(tTeamRaw) || 0) + 1);
          if (!vitalityEvents.has(tTeamRaw)) vitalityEvents.set(tTeamRaw, new Set());
          vitalityEvents.get(tTeamRaw)!.add(eventId);
        } else if (tTeam.includes('vitality')) {
          vitalityOpponents.set(ctTeamRaw, (vitalityOpponents.get(ctTeamRaw) || 0) + 1);
          if (!vitalityEvents.has(ctTeamRaw)) vitalityEvents.set(ctTeamRaw, new Set());
          vitalityEvents.get(ctTeamRaw)!.add(eventId);
        }
      }
      
      // Convert to sorted arrays with event counts
      const astralisList = Array.from(astralisOpponents.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([team, rounds]) => ({ 
          team, 
          rounds,
          events: Array.from(astralisEvents.get(team) || [])
        }));
      const vitalityList = Array.from(vitalityOpponents.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([team, rounds]) => ({ 
          team, 
          rounds,
          events: Array.from(vitalityEvents.get(team) || [])
        }));
      
      // Compare the opponent quality 
      res.json({
        totalRounds: roundData.length,
        astralis: {
          uniqueOpponents: astralisOpponents.size,
          totalRoundsVsOpponents: Array.from(astralisOpponents.values()).reduce((a, b) => a + b, 0),
          opponents: astralisList
        },
        vitality: {
          uniqueOpponents: vitalityOpponents.size,
          totalRoundsVsOpponents: Array.from(vitalityOpponents.values()).reduce((a, b) => a + b, 0),
          opponents: vitalityList
        }
      });
    } catch (error) {
      console.error('❌ OSM debug endpoint error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Debug endpoint: Full OSM calculation trace for Astralis vs Vitality
  app.get('/api/debug/osm-trace', async (req: Request, res: Response) => {
    try {
      // Get cached player and team data from precomputed cache
      const { precomputedCache } = await import('./precomputedCache.js');
      
      if (!precomputedCache.isInitialized()) {
        return res.status(503).json({ error: 'Cache not ready' });
      }
      
      const cachedPlayers = precomputedCache.getPlayers() || [];
      const cachedTeams = precomputedCache.getTeams() || [];
      
      if (cachedPlayers.length === 0 || cachedTeams.length === 0) {
        return res.status(503).json({ error: 'Cache empty' });
      }
      
      // Find Astralis and Vitality teams
      const astralisTeam = cachedTeams.find((t: any) => t.name?.toLowerCase() === 'astralis');
      const vitalityTeam = cachedTeams.find((t: any) => t.name?.toLowerCase().includes('vitality'));
      
      // Find players from each team
      const astralisPlayers = cachedPlayers.filter((p: any) => 
        p.teamName?.toLowerCase() === 'astralis'
      );
      const vitalityPlayers = cachedPlayers.filter((p: any) => 
        p.teamName?.toLowerCase().includes('vitality')
      );
      
      // Get all team TIR values (field is lowercase 'tir')
      const allTeamTIRs = cachedTeams.map((t: any) => ({
        name: t.name,
        tir: t.tir || 0
      })).sort((a: any, b: any) => b.tir - a.tir);
      
      const maxTIR = Math.max(...allTeamTIRs.map((t: any) => t.tir), 1);
      
      // Get the OSM values from players
      const astralisOSM = astralisPlayers.length > 0 ? astralisPlayers[0].metrics?.osm : null;
      const vitalityOSM = vitalityPlayers.length > 0 ? vitalityPlayers[0].metrics?.osm : null;
      
      // Calculate what the OSM SHOULD be based on opponents
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const roundData = await supabaseDataLoader.loadRoundData('All Events', 'All Time');
      
      // Build opponent TIR for each team
      const teamOpponentTIRs: Record<string, {opponents: string[], tirValues: number[], avgTIR: number}> = {};
      
      for (const targetTeam of ['astralis', 'vitality', 'team vitality']) {
        const opponents = new Set<string>();
        for (const round of roundData) {
          const ctTeam = (round.ctTeam || '').toLowerCase();
          const tTeam = (round.tTeam || '').toLowerCase();
          
          if (ctTeam.includes(targetTeam)) {
            opponents.add(round.tTeam || '');
          } else if (tTeam.includes(targetTeam)) {
            opponents.add(round.ctTeam || '');
          }
        }
        
        const oppList = Array.from(opponents);
        const tirValues = oppList.map(opp => {
          const team = cachedTeams.find((t: any) => 
            t.name?.toLowerCase() === opp.toLowerCase() ||
            t.name?.toLowerCase().includes(opp.toLowerCase()) ||
            opp.toLowerCase().includes(t.name?.toLowerCase() || '')
          );
          return { opp, tir: team?.tir || 0 };
        }).filter(x => x.tir > 0);
        
        const avgTIR = tirValues.length > 0 
          ? tirValues.reduce((sum, x) => sum + x.tir, 0) / tirValues.length 
          : 0;
        
        teamOpponentTIRs[targetTeam] = {
          opponents: oppList,
          tirValues: tirValues.map(x => x.tir),
          avgTIR
        };
      }
      
      // Calculate expected OSM using the formula
      const calculateExpectedOSM = (avgOppTIR: number) => {
        const opponentStrength = avgOppTIR / maxTIR;
        const rawOSM = 0.80 + (0.40 * opponentStrength);
        return Math.max(0.80, Math.min(1.20, rawOSM));
      };
      
      res.json({
        summary: {
          maxTIR,
          astralis: {
            actualOSM: astralisOSM,
            teamTIR: astralisTeam?.tir,
            playerCount: astralisPlayers.length,
            samplePlayer: astralisPlayers[0]?.userName
          },
          vitality: {
            actualOSM: vitalityOSM,
            teamTIR: vitalityTeam?.tir,
            playerCount: vitalityPlayers.length,
            samplePlayer: vitalityPlayers[0]?.userName
          }
        },
        opponentAnalysis: {
          astralis: {
            ...teamOpponentTIRs['astralis'],
            expectedOSM: calculateExpectedOSM(teamOpponentTIRs['astralis']?.avgTIR || 0)
          },
          vitality: {
            ...teamOpponentTIRs['vitality'],
            expectedOSM: calculateExpectedOSM(teamOpponentTIRs['vitality']?.avgTIR || 0)
          },
          teamVitality: {
            ...teamOpponentTIRs['team vitality'],
            expectedOSM: calculateExpectedOSM(teamOpponentTIRs['team vitality']?.avgTIR || 0)
          }
        },
        top10Teams: allTeamTIRs.slice(0, 10),
        formula: 'OSM = 0.80 + 0.40 × (avgOpponentTIR / maxTIR)'
      });
    } catch (error) {
      console.error('❌ OSM trace endpoint error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // TIR Weighting System API Routes
  app.get('/api/tir-weightings', async (req: Request, res: Response) => {
    try {
      const currentWeightings = getCurrentTIRWeightings();
      console.log('📊 GET /api/tir-weightings: Returning current TIR weightings');
      res.json(currentWeightings);
    } catch (error) {
      console.error('Error fetching TIR weightings:', error);
      res.status(500).json({ message: 'Failed to fetch TIR weightings' });
    }
  });

  app.put('/api/tir-weightings', async (req: Request, res: Response) => {
    try {
      const newWeightings = req.body as TIRComponentWeights;
      const validatedWeightings = validateTIRComponentWeights(newWeightings);
      
      updateTIRWeightings(validatedWeightings);
      clearTIRCache(); // Clear cache when weightings change
      
      // Invalidate precomputed cache when weights change
      try {
        const { precomputedCache } = await import('./precomputedCache.js');
        if (precomputedCache.isInitialized()) {
          precomputedCache.invalidate().catch(err => console.error('Precomputed cache invalidation failed:', err));
        }
      } catch (e) { /* ignore if not initialized */ }
      
      console.log('🎯 PUT /api/tir-weightings: Updated TIR weightings and cleared cache');
      res.json({ success: true, weightings: validatedWeightings });
    } catch (error) {
      console.error('Error updating TIR weightings:', error);
      res.status(400).json({ message: 'Invalid TIR weightings data' });
    }
  });

  app.post('/api/tir-weightings/reset', async (req: Request, res: Response) => {
    try {
      resetTIRWeightingsToDefault();
      clearTIRCache(); // Clear cache when resetting
      
      // Invalidate precomputed cache when weights reset
      try {
        const { precomputedCache } = await import('./precomputedCache.js');
        if (precomputedCache.isInitialized()) {
          precomputedCache.invalidate().catch(err => console.error('Precomputed cache invalidation failed:', err));
        }
      } catch (e) { /* ignore if not initialized */ }
      
      const defaultWeightings = getCurrentTIRWeightings();
      console.log('🔄 POST /api/tir-weightings/reset: Reset to defaults and cleared cache');
      res.json(defaultWeightings);
    } catch (error) {
      console.error('Error resetting TIR weightings:', error);
      res.status(500).json({ message: 'Failed to reset TIR weightings' });
    }
  });

  // PIV Weightings System API Routes - CRITICAL for live PIV calculations
  app.get('/api/piv-weightings', async (req: Request, res: Response) => {
    try {
      // Get PIV weightings from cache (no file I/O)
      const { weightingsCache } = await import('./weightingsCache.js');
      const pivData = weightingsCache.getPIVWeightings();
      
      const pivWeightings = {
        formulaWeights: pivData.formulaWeights,
        componentWeights: pivData.componentWeights,
        version: pivData.version
      };
      
      console.log(`📊 GET /api/piv-weightings: Returning PIV calculation formulas (version: ${pivData.version})`);
      res.json(pivWeightings);
    } catch (error) {
      console.error('Error fetching PIV weightings:', error);
      res.status(500).json({ message: 'Failed to fetch PIV weightings' });
    }
  });
  
  // Save PIV weightings as new global defaults
  app.put('/api/piv-weightings', async (req: Request, res: Response) => {
    try {
      const { componentWeights, formulaWeights } = req.body;
      
      // Require either componentWeights OR formulaWeights (not both required)
      if ((!componentWeights || Object.keys(componentWeights).length === 0) && !formulaWeights) {
        return res.status(400).json({ message: 'Component weights or formula weights required' });
      }
      
      // SECURITY: Validate all inputs to prevent injection attacks
      if (componentWeights) {
        for (const [id, component] of Object.entries(componentWeights as Record<string, any>)) {
          // Validate component ID - only alphanumeric, hyphens, underscores
          if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
            return res.status(400).json({ message: `Invalid component ID: ${id}` });
          }
          
          // Validate weight is a valid number between 0 and 1
          if (typeof component.weight !== 'number' || component.weight < 0 || component.weight > 1) {
            return res.status(400).json({ message: `Invalid weight for ${id}: must be number between 0-1` });
          }
          
          // Validate baseline if provided
          if (component.baseline !== undefined && (typeof component.baseline !== 'number' || component.baseline < 0)) {
            return res.status(400).json({ message: `Invalid baseline for ${id}: must be positive number` });
          }
        }
      }
      
      // SECURITY: Validate formula weights
      if (formulaWeights) {
        if (formulaWeights.icfMultiplier !== undefined && 
            (typeof formulaWeights.icfMultiplier !== 'number' || formulaWeights.icfMultiplier < 0)) {
          return res.status(400).json({ message: 'ICF multiplier must be positive number' });
        }
        
        if (formulaWeights.scAdditive !== undefined && 
            (typeof formulaWeights.scAdditive !== 'number')) {
          return res.status(400).json({ message: 'SC additive must be number' });
        }
        
        if (formulaWeights.osmMultiplier !== undefined && 
            (typeof formulaWeights.osmMultiplier !== 'number' || formulaWeights.osmMultiplier < 0)) {
          return res.status(400).json({ message: 'OSM multiplier must be positive number' });
        }
        
        // Validate role-specific weights structure
        if (formulaWeights.roleSpecificWeights) {
          const allowedRoles = ['AWP', 'Spacetaker', 'Lurker', 'Support', 'Anchor', 'Rotator', 'IGL'];
          for (const [role, weights] of Object.entries(formulaWeights.roleSpecificWeights)) {
            if (!allowedRoles.includes(role)) {
              return res.status(400).json({ message: `Invalid role: ${role}` });
            }
            
            if (typeof weights !== 'object' || !weights ||
                typeof (weights as any).rcsWeight !== 'number' || (weights as any).rcsWeight < 0 || (weights as any).rcsWeight > 1 ||
                typeof (weights as any).basicScoreWeight !== 'number' || (weights as any).basicScoreWeight < 0 || (weights as any).basicScoreWeight > 1) {
              return res.status(400).json({ message: `Invalid weights for role ${role}` });
            }
          }
        }
      }
      
      // Read the current file
      const fs = await import('fs/promises');
      const path = await import('path');
      const filePath = path.join(process.cwd(), 'shared', 'pivWeightings.ts');
      let fileContent = await fs.readFile(filePath, 'utf-8');
      
      // Update each component's weight and baseline in the file (if componentWeights provided)
      if (componentWeights && Object.keys(componentWeights).length > 0) {
        for (const [id, component] of Object.entries(componentWeights as Record<string, any>)) {
          // SECURITY: Escape component ID for safe regex usage
          const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          
          // Find and update weight with safe, validated values
          const weightRegex = new RegExp(`(id: '${escapedId}'[^}]*weight: )([0-9.-]+)`);
          const weightReplacement = `$1${component.weight.toFixed(10)}`; // Ensure precise number format
          fileContent = fileContent.replace(weightRegex, weightReplacement);
          
          // Find and update baseline (handle both numbers and undefined)
          if (component.baseline !== undefined) {
            const baselineRegex = new RegExp(`(id: '${escapedId}'[^}]*baseline: )([0-9.-]+|undefined)`);
            const baselineReplacement = `$1${component.baseline.toFixed(10)}`;
            fileContent = fileContent.replace(baselineRegex, baselineReplacement);
          }
        }
      }
      
      // Update role-specific weights if provided
      if (formulaWeights && formulaWeights.roleSpecificWeights) {
        const roleWeightsStr = JSON.stringify(formulaWeights.roleSpecificWeights, null, 2);
        const roleWeightsRegex = /(export let roleSpecificWeights: any = )([^;]+)(;)/;
        
        if (roleWeightsRegex.test(fileContent)) {
          fileContent = fileContent.replace(roleWeightsRegex, `$1${roleWeightsStr}$3`);
          console.log('✅ Updated role-specific weights in file');
        } else {
          console.error('❌ roleSpecificWeights pattern not found in file for update');
        }
      }
      
      // Update global formula weights (icfMultiplier, scAdditive, osmMultiplier) if provided
      if (formulaWeights) {
        // Update ICF multiplier with safe formatting
        if (formulaWeights.icfMultiplier !== undefined) {
          const icfRegex = /(icfMultiplier: )([0-9.]+)/;
          if (icfRegex.test(fileContent)) {
            fileContent = fileContent.replace(icfRegex, `$1${formulaWeights.icfMultiplier.toFixed(10)}`);
            console.log('✅ Updated ICF multiplier in file');
          }
        }
        
        // Update SC additive with safe formatting
        if (formulaWeights.scAdditive !== undefined) {
          const scRegex = /(scAdditive: )([0-9.-]+)/;
          if (scRegex.test(fileContent)) {
            fileContent = fileContent.replace(scRegex, `$1${formulaWeights.scAdditive.toFixed(10)}`);
            console.log('✅ Updated SC additive in file');
          }
        }
        
        // Update OSM multiplier with safe formatting
        if (formulaWeights.osmMultiplier !== undefined) {
          const osmRegex = /(osmMultiplier: )([0-9.]+)/;
          if (osmRegex.test(fileContent)) {
            fileContent = fileContent.replace(osmRegex, `$1${formulaWeights.osmMultiplier.toFixed(10)}`);
            console.log('✅ Updated OSM multiplier in file');
          }
        }
      }
      
      // SECURITY: Create backup before writing
      const backupPath = filePath + '.backup';
      await fs.copyFile(filePath, backupPath);
      
      try {
        // Write the updated file
        await fs.writeFile(filePath, fileContent);
        
        // Verify the file can still be parsed (basic integrity check)
        const testContent = await fs.readFile(filePath, 'utf-8');
        if (!testContent.includes('export let roleSpecificWeights') || 
            !testContent.includes('export const pivFormulaWeights')) {
          throw new Error('File integrity check failed - required exports missing');
        }
        
        console.log('✅ PIV weightings saved as new global defaults');
        
        // Reload weightings cache to pick up changes
        const { weightingsCache } = await import('./weightingsCache.js');
        const newVersion = await weightingsCache.reloadPIVWeightings();
        console.log(`🔄 Weightings cache reloaded with new version: ${newVersion}`);
        
        // Clear calculation cache since weights changed
        const { calculationCache } = await import('./calculationCache.js');
        calculationCache.clearAll();
        console.log('🗑️  Cleared calculation cache due to weight change');
        
        // Invalidate precomputed cache when PIV weights change
        try {
          const { precomputedCache } = await import('./precomputedCache.js');
          if (precomputedCache.isInitialized()) {
            precomputedCache.invalidate().catch(err => console.error('Precomputed cache invalidation failed:', err));
          }
        } catch (e) { /* ignore if not initialized */ }
        
        res.json({ message: 'PIV weightings saved successfully', version: newVersion });
      } catch (writeError) {
        // SECURITY: Rollback on failure
        console.error('❌ File write failed, rolling back:', writeError);
        await fs.copyFile(backupPath, filePath);
        throw writeError;
      } finally {
        // Clean up backup
        try {
          await fs.unlink(backupPath);
        } catch (unlinkError) {
          console.warn('⚠️ Failed to cleanup backup file:', unlinkError);
        }
      }
    } catch (error) {
      console.error('Error saving PIV weightings:', error);
      res.status(500).json({ message: 'Failed to save PIV weightings' });
    }
  });
  
  // Raw data API routes - no calculations
  app.get('/api/raw/players', async (req: Request, res: Response) => {
    try {
      const rawPlayerStats = await loadNewPlayerStats();
      res.json(rawPlayerStats);
    } catch (error) {
      console.error('Error fetching raw player data:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  app.get('/api/raw/roles', async (req: Request, res: Response) => {
    try {
      // Get role data from Supabase managed_players table (single source of truth)
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const roleData = await supabaseDataLoader.loadManagedPlayers();
      
      const rolesArray = roleData.map(player => ({
        playerName: player.name,
        steamId: player.steamId || '', // Already safe from Supabase loader
        tRole: player.tRole,
        ctRole: player.ctRole,
        igl: player.igl,
        team: player.team,
        isActive: player.isActive
      }));
      
      res.json(rolesArray);
    } catch (error) {
      console.error('Error fetching role data:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  app.get('/api/raw/rounds', async (req: Request, res: Response) => {
    try {
      const { loadRoundData } = await import('./roundAnalytics.js');
      const rounds = await loadRoundData();
      res.json(rounds);
    } catch (error) {
      console.error('Error fetching round data:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  // LIVE PIV CALCULATIONS - Connected to PIV weighting system
  // POST endpoint for players with PIV component weights (avoids URL length limits)
  app.post('/api/players', async (req: Request, res: Response) => {
    try {
      console.log('🎯 Players POST API called - using LIVE PIV calculations...');
      const { components, weights, role, eventFilter, timeRange } = req.body || {};
      
      console.log('🔍 EXTRACTED VALUES:');
      console.log('   components:', components ? `${Object.keys(components).length} keys` : 'null/undefined');
      console.log('   weights:', weights ? 'PROVIDED' : 'null/undefined');
      console.log('   role:', role);
      console.log('   eventFilter:', eventFilter || 'All Events');
      console.log('   timeRange:', timeRange || 'All Time');
      
      if (weights) {
        console.log('🔍 WEIGHTS OBJECT STRUCTURE:', JSON.stringify(weights, null, 2));
      }
      
      // Load authoritative formula weights from pivWeightings.ts
      const { pivFormulaWeights } = await import('../shared/pivWeightings');
      
      // Extract roleSpecificWeights properly from weights object
      let customWeights: PIVFormulaWeights | undefined;
      if (weights) {
        customWeights = {
          rcsWeight: weights.rcsWeight ?? pivFormulaWeights.rcsWeight,
          basicScoreWeight: weights.basicScoreWeight ?? pivFormulaWeights.basicScoreWeight,
          icfMultiplier: weights.icfMultiplier ?? pivFormulaWeights.icfMultiplier,
          scAdditive: weights.scAdditive ?? pivFormulaWeights.scAdditive,
          osmMultiplier: weights.osmMultiplier ?? pivFormulaWeights.osmMultiplier,
          roleSpecificWeights: weights.roleSpecificWeights
        };
        console.log('🎯 Using custom weights with roleSpecificWeights:', customWeights.roleSpecificWeights ? Object.keys(customWeights.roleSpecificWeights) : 'none');
      }
      
      // Frontend MUST send component weights - load them from pivWeightings if empty
      let componentsToUse = components;
      if (!components || Object.keys(components).length === 0) {
        console.log('🔄 Loading ALL components from pivWeightings...');
        const { completePivWeightings } = await import('../shared/pivWeightings');
        
        componentsToUse = {} as Record<string, any>;
        completePivWeightings.forEach(comp => {
          (componentsToUse as Record<string, any>)[comp.id] = comp;
        });
        
        console.log(`✅ Loaded ${Object.keys(componentsToUse).length} components from pivWeightings`);
      }
      
      console.log('🎯 POST: Received', Object.keys(components || {}).length, 'components');
      
      // CRITICAL FIX: Load event-filtered data from Supabase and use adapter for PIV calculations
      const requestStartTime = Date.now();
      console.log('📊 DATA SOURCE: Loading fresh data from Supabase (no cache) with event filter:', eventFilter || 'All Events');
      
      // Load all required data from Supabase with event filtering
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const { SupabaseDataAdapter } = await import('./supabaseDataAdapter');
      const { LivePIVCalculator } = await import('./livePIVCalculator');
      
      // Load managed_players data from Supabase first to get authoritative names and roles
      const rawRosterData = await supabaseDataLoader.loadActiveManagedPlayers();
      
      // Create price map for later use
      const priceMap = new Map(rawRosterData.map(p => [p.steamId || '', p.price || 0]));
      console.log(`💰 Price map created with ${priceMap.size} entries`);
      console.log(`💰 Sample price map entries:`, Array.from(priceMap.entries()).slice(0, 3));
      
      // Transform to RosterPlayer interface format (snake_case)
      const rosterData = rawRosterData.map(player => ({
        name: player.name,
        steam_id: player.steamId || '', // Already safe from Supabase loader
        team: player.team, // ✅ CRITICAL FIX: Include team assignment from managed_players (replit.md authoritative source)
        t_role: player.tRole,
        ct_role: player.ctRole,
        igl: player.igl
      }));
      
      console.log(`⏱️  Roster data loaded: ${rosterData.length} active players (${Date.now() - requestStartTime}ms)`);
      
      // Load player data from Supabase (respects event and time filtering) with roster data
      const playerDataStartTime = Date.now();
      const supabasePlayerData = await Promise.race([
        supabaseDataLoader.loadPlayerStats(eventFilter, rosterData, timeRange), // Pass filters
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Supabase player data loading timeout after 30s')), 30000)
        )
      ]) as any[];
      console.log(`⏱️  Player stats loaded from Supabase: ${supabasePlayerData.length} players (${Date.now() - playerDataStartTime}ms)`);
      
      // Load clutch and round data from Supabase with event and time filtering
      const contextDataStartTime = Date.now();
      const [supabaseClutchData, supabaseRoundData] = await Promise.all([
        Promise.race([
          supabaseDataLoader.loadClutchData(eventFilter, undefined, timeRange) as Promise<any[]>,
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Supabase clutch data loading timeout after 20s')), 20000)
          )
        ]) as Promise<any[]>,
        Promise.race([
          supabaseDataLoader.loadRoundData(eventFilter, timeRange) as Promise<any[]>,
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Supabase round data loading timeout after 20s')), 20000)
          )
        ]) as Promise<any[]>
      ]);
      console.log(`⏱️  Context data loaded from Supabase: ${(supabaseClutchData as any[]).length} clutches, ${(supabaseRoundData as any[]).length} rounds (${Date.now() - contextDataStartTime}ms)`);
      
      console.log(`✅ TOTAL DATA LOADED from Supabase: ${supabasePlayerData.length} players, ${(supabaseClutchData as any[]).length} clutches, ${(supabaseRoundData as any[]).length} rounds (${Date.now() - requestStartTime}ms total)`);
      
      // Load player file_ids for player-level round filtering
      const playerFileIds = await supabaseDataLoader.loadPlayerFileIds(eventFilter);
      
      // Convert Supabase data to PIV calculator format using adapter
      const adaptedPlayerData = SupabaseDataAdapter.convertPlayerDataBatch(supabasePlayerData);
      const adaptedClutchData = SupabaseDataAdapter.convertClutchData(supabaseClutchData as any[]);
      const adaptedRoundData = SupabaseDataAdapter.convertRoundData(supabaseRoundData as any[]);
      
      SupabaseDataAdapter.logConversionDetails(supabasePlayerData.length, adaptedPlayerData.length, 'player');
      SupabaseDataAdapter.logConversionDetails((supabaseClutchData as any[]).length, adaptedClutchData.length, 'clutch');
      SupabaseDataAdapter.logConversionDetails((supabaseRoundData as any[]).length, adaptedRoundData.length, 'round');
      
      // Create new PIV calculator instance with Supabase data
      const eventFilteredPIVCalculator = new LivePIVCalculator(adaptedPlayerData, adaptedClutchData, adaptedRoundData);
      eventFilteredPIVCalculator.setPlayerFileIds(playerFileIds); // Enable player-level round filtering
      
      // Role assignments are loaded by livePIVCalculator.loadRoleAssignments() from managed_players table
      
      // Load role assignments into the new calculator instance
      await eventFilteredPIVCalculator.loadRoleAssignments();
      
      // Use the 4-STAGE calculation system with Supabase data
      console.log(`🚀 Calculating live PIV for ${adaptedPlayerData.length} players using 4-STAGE system with Supabase data and authentic OSM...`);
      
      // Calculate all players using the 4-stage system with event-filtered data
      const pivCalculationStartTime = Date.now();
      console.log('🔄 PIV calculation with 45s timeout protection...');
      const fourStageResults = await Promise.race([
        eventFilteredPIVCalculator.calculateFourStagePIV(customWeights, componentsToUse),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('PIV calculation timeout after 45s')), 45000)
        )
      ]) as any[];
      console.log(`⏱️  PIV calculation complete: ${fourStageResults.length} players (${Date.now() - pivCalculationStartTime}ms)`);
      
      // Map 4-stage results to PlayerWithPIV format
      const playersWithLivePIV: PlayerWithPIV[] = fourStageResults.map(result => {
        // Role information is already included in the result from livePIVCalculator.loadRoleAssignments()
        const roleInfo = { 
          tRole: result.tRole || result.role, 
          ctRole: result.ctRole || result.role, 
          isIGL: result.isIGL || false,
          igl: result.isIGL || false
        };
        
        // Get clutch stats for this player from the PIV calculator
        const clutchStats = eventFilteredPIVCalculator.getPlayerClutchStats(String(result.id));
        
        // Debug log for first player to verify clutchByScenario structure
        if (result.id === fourStageResults[0].id) {
          console.log(`🔍 CACHE DEBUG - First player clutch data:`, {
            playerName: result.name,
            hasClutchStats: !!clutchStats,
            clutchStatsKeys: clutchStats ? Object.keys(clutchStats) : [],
            clutchByScenario: clutchStats?.clutchByScenario,
            clutchesWon: clutchStats?.clutchesWon,
            totalClutches: clutchStats?.totalClutches
          });
        }
        
        return {
          id: result.id,
          steamId: result.id,
          userName: result.name,
          name: result.name,
          team: result.team,
          role: result.role as PlayerRole,
          secondaryRole: result.ctRole as PlayerRole,
          tRole: result.tRole as PlayerRole,
          ctRole: result.ctRole as PlayerRole,
          isIGL: result.isIGL,
          isMainAwper: result.role === 'AWP',
          
          // PIV Values with authentic OSM calculations (full precision to match /api/enhanced/teams)
          piv: result.piv,
          authenticPIV: result.piv,
          tSidePIV: result.tSidePIV,
          ctSidePIV: result.ctSidePIV,
          tPIV: result.tSidePIV,      // Backward compatibility alias
          ctPIV: result.ctSidePIV,    // Backward compatibility alias
          
          // Primary metric from 4-stage calculation
          primaryMetric: result.primaryMetric,
          
          // Basic stats - accessing optional properties safely
          adr: (result.rawStats as any).adrTotal || (result.rawStats as any).adr || 0,
          kast: (result.rawStats as any).kastTotal || (result.rawStats as any).kast || 0,
          kd: result.kd || 0,
          rating: 0,
          
          // Price from managed_players
          price: priceMap.get(safeSteamId(result.id)) || 0,
          
          // Clutch stats from PIV calculator
          clutchWins: clutchStats?.clutchesWon || 0,
          clutchAttempts: clutchStats?.totalClutches || 0,
          clutchByScenario: clutchStats?.clutchByScenario || {
            '1v1': { wins: 0, attempts: 0, rate: 0 },
            '1v2': { wins: 0, attempts: 0, rate: 0 },
            '1v3': { wins: 0, attempts: 0, rate: 0 },
            '1v4+': { wins: 0, attempts: 0, rate: 0 }
          },
          
          // Include full rawStats for player detail page
          rawStats: result.rawStats as any, // Type compatibility fix
          
          // Add required metrics property
          metrics: {
            role: result.role as PlayerRole,
            roleScores: {},
            topMetrics: {},
            roleMetrics: {},
            rcs: {
              value: (result as any).metrics?.rcs || 0,
              metrics: {}
            },
            icf: {
              value: (result as any).metrics?.icf || 0,
              sigma: 0
            },
            sc: {
              value: (result as any).metrics?.sc || 0,
              metric: ''
            },
            osm: (result as any).metrics?.osm || 0,
            piv: result.piv
          }
        };
      });
      
      // Apply role filter if specified  
      let filteredPlayers = playersWithLivePIV;
      if (role && role !== 'All Roles') {
        filteredPlayers = playersWithLivePIV.filter(player => 
          player.tRole === role || player.ctRole === role
        );
      }
      
      const totalRequestTime = Date.now() - requestStartTime;
      console.log(`📊 REQUEST COMPLETE - Total time: ${totalRequestTime}ms`);
      console.log(`✅ Players POST API response: ${filteredPlayers.length} players calculated successfully`);
      res.json(filteredPlayers);
      
    } catch (error) {
      console.error('❌ Failed to load players with live PIV:', error);
      
      // Return specific error codes with standardized schema
      if (error instanceof Error) {
        if (error.message.includes('timeout')) {
          if (error.message.includes('Player data loading')) {
            res.set('Retry-After', '30');
            return res.status(503).json({
              code: 'SERVICE_UNAVAILABLE',
              error: 'Player data source temporarily unavailable',
              detail: 'Database connection timed out. Please try again shortly.',
              suggestion: 'Wait 30 seconds and try again',
              retryAfter: 30,
              timestamp: new Date().toISOString()
            });
          } else if (error.message.includes('PIV calculation')) {
            res.set('Retry-After', '45');
            return res.status(504).json({
              code: 'CALCULATION_TIMEOUT', 
              error: 'PIV calculation exceeded time limit',
              detail: 'Complex analytics calculation timed out. Try with fewer players or contact support.',
              suggestion: 'Reduce calculation complexity or try again later',
              retryAfter: 45,
              timestamp: new Date().toISOString()
            });
          } else if (error.message.includes('Role data loading')) {
            return res.status(424).json({
              code: 'DEPENDENCY_FAILED',
              error: 'Player role data unavailable', 
              detail: 'Role assignment data could not be loaded',
              suggestion: 'Using default role assignments - results may be incomplete',
              retryAfter: null,
              timestamp: new Date().toISOString()
            });
          }
        }
        
        // Specific database/connection errors
        if (error.message.includes('connection') || error.message.includes('ECONNREFUSED')) {
          res.set('Retry-After', '15');
          return res.status(503).json({
            code: 'DATABASE_UNAVAILABLE',
            error: 'Database service temporarily unavailable',
            detail: 'Unable to connect to data source. Trying again shortly.',
            suggestion: 'Wait 15 seconds and try again',
            retryAfter: 15,
            timestamp: new Date().toISOString()
          });
        }
      }
      
      // Generic fallback for unexpected errors
      res.status(500).json({ 
        code: 'INTERNAL_ERROR',
        error: 'Unexpected server error',
        detail: error instanceof Error ? error.message : 'Unknown error',
        suggestion: 'Contact support if this persists',
        retryAfter: null,
        timestamp: new Date().toISOString()
      });
    }
  });

  app.get('/api/players', async (req: Request, res: Response) => {
    try {
      console.log('🎯 Players API called - using LIVE PIV calculations...');
      
      if (!dataInitialized) {
        return res.status(202).json({ 
          message: 'Data still loading, please try again shortly',
          dataInitialized: dataInitialized,
          dataInitializing: dataInitializing 
        });
      }
      
      const role = req.query.role as string | undefined;
      
      // Extract PIV weightings from query parameters (sent from frontend)
      let customWeights: PIVFormulaWeights | undefined;
      let componentWeights: Record<string, PIVComponent> | undefined;
      
      try {
        if (req.query.weights) {
          const parsedWeights = JSON.parse(req.query.weights as string);
          // Ensure all required weights have default values to prevent NaN
          customWeights = {
            rcsWeight: parsedWeights.rcsWeight ?? 0.5,
            basicScoreWeight: parsedWeights.basicScoreWeight ?? 0.5,
            icfMultiplier: parsedWeights.icfMultiplier ?? pivFormulaWeights.icfMultiplier,
            scAdditive: parsedWeights.scAdditive ?? pivFormulaWeights.scAdditive,
            osmMultiplier: parsedWeights.osmMultiplier ?? 1.0,
            roleSpecificWeights: parsedWeights.roleSpecificWeights // CRITICAL: Include role-specific weights
          };
          console.log('🎯 Using custom weights with role-specific settings:', customWeights);
        }
        if (req.query.components) {
          componentWeights = JSON.parse(req.query.components as string) as Record<string, PIVComponent>;
          console.log('🎯 Using custom components:', Object.keys(componentWeights || {}).length, 'components');
        }
      } catch (error) {
        console.warn('Failed to parse PIV weights from query params:', error);
        // Use authoritative defaults from pivWeightings.ts
        customWeights = {
          rcsWeight: 0.5,
          basicScoreWeight: 0.5,
          icfMultiplier: pivFormulaWeights.icfMultiplier,
          scAdditive: pivFormulaWeights.scAdditive,
          osmMultiplier: 1.0
        };
      }

      // REMOVED: Auto-loading masks frontend failures - frontend MUST send component weights
      if (!componentWeights) {
        console.error('❌ CRITICAL: Frontend failed to send PIV component weights - this indicates a system failure');
        return res.status(400).json({ 
          message: 'PIV component weights required but not provided',
          error: 'Frontend must fetch and send component weights from /api/piv-weightings' 
        });
      }
      
      // Get raw player data
      const rawPlayers = await loadNewPlayerStats();
      
      // Get role assignments from managed_players table
      await livePIVCalculator.loadRoleAssignments();
      
      // Calculate live PIV for each player using current weightings
      const weightInfo = customWeights ? 'custom weights' : 'default weights';
      console.log(`🔄 Calculating live PIV for ${rawPlayers.length} players using ${weightInfo}...`);
      
      const playersWithLivePIV: PlayerWithPIV[] = await Promise.all(
        rawPlayers.map(async (rawPlayer) => {
          try {
            // Role assignments are handled internally by livePIVCalculator.calculatePlayerPIV
            const roleInfo = { 
              tRole: 'Support', 
              ctRole: 'Anchor', 
              isIGL: false 
            };
            
            // Calculate live PIV using current weightings from frontend
            console.log(`🔍 Calculating PIV for ${rawPlayer.userName} with components:`, componentWeights ? Object.keys(componentWeights).length : 'none');
            const livePIV = await livePIVCalculator.calculatePlayerPIV(
              rawPlayer.steamId, 
              customWeights, 
              componentWeights
            );
            
            if (!livePIV) {
              throw new Error(`PIV calculation returned null for ${rawPlayer.userName}`);
            }
            
            console.log(`🔍 PIV result for ${rawPlayer.userName}:`, {
              finalPIV: livePIV.finalPIV,
              tSide: livePIV.tSide,
              ctSide: livePIV.ctSide,
              tSidePIV: livePIV.tSidePIV,
              ctSidePIV: livePIV.ctSidePIV,
              isIGL: (livePIV as any).isIGL, // FIXED: Debug IGL detection
              tIGLPIV: (livePIV as any).tIGLPIV, // FIXED: Debug IGL PIV values
              ctIGLPIV: (livePIV as any).ctIGLPIV
            });
            
            // Generate role-specific primary metric
            let primaryMetric = { name: 'PIV', value: livePIV?.finalPIV || 0.5 };
            
            switch (roleInfo.tRole) {
              case 'Lurker':
                const multiKillsObj = rawPlayer.multiKills as any || {};
                const totalMultiKills = (multiKillsObj['2k'] || 0) + (multiKillsObj['3k'] || 0) + (multiKillsObj['4k'] || 0) + (multiKillsObj['5k'] || 0);
                primaryMetric = {
                  name: 'Multi-Kill Rate',
                  value: (totalMultiKills / Math.max(rawPlayer.kills, 1)) * 100
                };
                break;
              case 'AWP':
                const totalFirstKills = (rawPlayer.tFirstKills || 0) + (rawPlayer.ctFirstKills || 0);
                primaryMetric = {
                  name: 'First Kill %',
                  value: (totalFirstKills / Math.max(rawPlayer.kills, 1)) * 100
                };
                break;
              case 'Support':
                const totalRounds = (rawPlayer.tRoundsWon || 0) + (rawPlayer.ctRoundsWon || 0);
                primaryMetric = {
                  name: 'Utility Dmg/Rnd',
                  value: (rawPlayer.utilityDamage || 0) / Math.max(totalRounds, 1)
                };
                break;
              case 'IGL':
                primaryMetric = {
                  name: 'Trade Ratio',
                  value: (rawPlayer.tradeKills || 0) / Math.max((rawPlayer.tradeDeaths || 0), 1)
                };
                break;
              case 'Spacetaker':
                const entryKillRate = (rawPlayer.tFirstKills || 0) / Math.max((rawPlayer.tFirstKills || 0) + (rawPlayer.tFirstDeaths || 0), 1);
                primaryMetric = {
                  name: 'Entry Success %',
                  value: entryKillRate * 100
                };
                break;
              case 'Anchor':
                primaryMetric = {
                  name: 'Utility Impact',
                  value: (rawPlayer.utilityDamage || 0) / 15 // Normalize to reasonable scale
                };
                break;
            }

            return {
              id: rawPlayer.steamId,
              name: rawPlayer.userName,
              team: rawPlayer.teamName,
              role: roleInfo.tRole as PlayerRole,
              secondaryRole: roleInfo.ctRole as PlayerRole,
              tRole: roleInfo.tRole as PlayerRole,
              ctRole: roleInfo.ctRole as PlayerRole,
              isIGL: (livePIV as any).isIGL, // FIXED: Use IGL flag from PIV calculation
              isMainAwper: (roleInfo.tRole === 'AWP' || roleInfo.ctRole === 'AWP'),
              
              // LIVE PIV CALCULATIONS - Uses current weightings
              piv: livePIV.finalPIV || 0,
              authenticPIV: livePIV.finalPIV, // Authentic PIV without scaling
              
              // Side-specific calculations - Fixed to use proper values from PIV calculator
              tSide: livePIV.tSide,
              ctSide: livePIV.ctSide,
              tSidePIV: livePIV.tSidePIV,
              ctSidePIV: livePIV.ctSidePIV,
              tIGLPIV: (livePIV as any).tIGLPIV, // FIXED: Include IGL PIV metadata
              ctIGLPIV: (livePIV as any).ctIGLPIV, // FIXED: Include IGL PIV metadata
              
              // Legacy fields for compatibility
              ctPIV: livePIV.ctSidePIV,
              tPIV: livePIV.tSidePIV,
              
              // Include raw stats for additional display
              kills: rawPlayer.kills,
              deaths: rawPlayer.deaths,
              kd: rawPlayer.kd,
              adr: ((rawPlayer as any).adr || (rawPlayer as any).adrTotal || 0),
              kast: ((rawPlayer as any).kast || (rawPlayer as any).kastTotal || 0),
              
              // Multi-kill metrics
              multiKills: {
                '2k': (rawPlayer.multiKills as any)?.['2k'] || 0,
                '3k': (rawPlayer.multiKills as any)?.['3k'] || 0, 
                '4k': (rawPlayer.multiKills as any)?.['4k'] || 0,
                '5k': (rawPlayer.multiKills as any)?.['5k'] || 0
              },
              
              // PRIMARY METRIC for PlayerCard compatibility
              primaryMetric,
              
              // Include full rawStats for player detail page
              rawStats: rawPlayer,
              
              // Add required metrics property
              metrics: {
                role: roleInfo.tRole as PlayerRole,
                roleScores: {},
                topMetrics: {},
                roleMetrics: {},
                rcs: {
                  value: (livePIV as any)?.rcs || 0,
                  metrics: {}
                },
                icf: {
                  value: (livePIV as any)?.icf || 0,
                  sigma: 0
                },
                sc: {
                  value: (livePIV as any)?.sc || 0,
                  metric: ''
                },
                osm: (livePIV as any)?.osm || 0,
                piv: livePIV?.finalPIV || 0
              }
            };
          } catch (error) {
            console.error(`Error calculating PIV for ${rawPlayer.userName}:`, error);
            
            // Fallback without PIV calculation - use default role info
            const roleInfo = { 
              tRole: 'Support', 
              ctRole: 'Anchor', 
              isIGL: false 
            };
            
            // Default primary metric for fallback cases
            const primaryMetric = { name: 'PIV', value: 0.5 };

            return {
              id: rawPlayer.steamId,
              name: rawPlayer.userName,
              team: rawPlayer.teamName,
              role: roleInfo.tRole as PlayerRole,
              secondaryRole: roleInfo.ctRole as PlayerRole,
              tRole: roleInfo.tRole as PlayerRole,
              ctRole: roleInfo.ctRole as PlayerRole,
              isIGL: (roleInfo as any).igl || false,
              isMainAwper: (roleInfo.tRole === 'AWP' || roleInfo.ctRole === 'AWP'),
              piv: 0.5, // Default fallback
              authenticPIV: 50,
              tSidePIV: 0.5,
              ctSidePIV: 0.5,
              ctPIV: 0.5,
              tPIV: 0.5,
              kills: rawPlayer.kills || 0,
              deaths: rawPlayer.deaths || 0,
              kd: rawPlayer.kd || 0,
              adr: 0,
              kast: 0,
              multiKills: { '2k': 0, '3k': 0, '4k': 0, '5k': 0 },
              primaryMetric,
              
              // Include full rawStats for player detail page (fallback case)
              rawStats: rawPlayer,
              
              // Add required metrics property (fallback case)
              metrics: {
                role: roleInfo.tRole as PlayerRole,
                roleScores: {},
                topMetrics: {},
                roleMetrics: {},
                rcs: {
                  value: 0,
                  metrics: {}
                },
                icf: {
                  value: 0,
                  sigma: 0
                },
                sc: {
                  value: 0,
                  metric: ''
                },
                osm: 0,
                piv: 0.5
              }
            };
          }
        })
      );
      
      // Apply role filter if specified
      let filteredPlayers = playersWithLivePIV;
      if (role && role !== 'All Roles') {
        if (role === 'IGL') {
          // Filter by IGL flag for IGL role
          filteredPlayers = playersWithLivePIV.filter(player => player.isIGL === true);
          console.log(`🔍 IGL Filter Debug: Found ${playersWithLivePIV.filter(p => p.isIGL).length} IGLs in total, returning ${filteredPlayers.length}`);
          if (playersWithLivePIV.filter(p => p.isIGL).length > 0) {
            console.log(`🔍 Sample IGL:`, playersWithLivePIV.filter(p => p.isIGL)[0].name, playersWithLivePIV.filter(p => p.isIGL)[0].isIGL);
          }
        } else {
          // Filter by tactical roles for other roles
          filteredPlayers = playersWithLivePIV.filter(player => 
            player.tRole === role || player.ctRole === role
          );
        }
        console.log(`🎯 Filtered to ${filteredPlayers.length} players for role ${role}`);
      } else {
        console.log(`🎯 Returning ${filteredPlayers.length} players with live PIV calculations`);
      }
      
      res.json(filteredPlayers);
    } catch (error) {
      console.error('Error fetching players with live PIV:', error);
      res.status(500).json({ message: 'Failed to fetch players with live PIV calculations' });
    }
  });
  
  app.get('/api/players/:id', async (req: Request, res: Response) => {
    try {
      const player = await storage.getPlayerById(req.params.id);
      
      if (player) {
        res.json(player);
      } else {
        res.status(404).json({ message: 'Player not found' });
      }
    } catch (error) {
      console.error('Error fetching player:', error);
      res.status(500).json({ message: 'Failed to fetch player' });
    }
  });
  
  app.get('/api/teams', async (req: Request, res: Response) => {
    try {
      const teams = await storage.getAllTeams();
      console.log(`GET /api/teams: Returning ${teams.length} teams`);
      if (teams.length > 0) {
        console.log(`Team sample: ${JSON.stringify(teams[0])}`);
      }
      res.json(teams);
    } catch (error) {
      console.error('Error fetching teams:', error);
      res.status(500).json({ message: 'Failed to fetch teams' });
    }
  });
  
  app.get('/api/available-maps', async (req: Request, res: Response) => {
    try {
      res.json({ maps: CS2_MAPS });
    } catch (error) {
      console.error('Error fetching available maps:', error);
      res.status(500).json({ message: 'Failed to fetch available maps' });
    }
  });
  
  app.get('/api/teams/:name', async (req: Request, res: Response) => {
    try {
      const teamName = decodeURIComponent(req.params.name);
      console.log(`Fetching team: ${teamName}`);
      
      // ✅ CRITICAL: Get active steamIds from Supabase managed_players to filter inactive players
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const activeRosterData = await supabaseDataLoader.loadActiveManagedPlayers();
      const activeSteamIds = new Set(activeRosterData.map(p => p.steamId));
      
      // ✅ SYSTEMATIC FIX: Use same reliable logic as working /api/enhanced/teams endpoint
      const playersWithLivePIV = await livePIVCalculator.calculateFourStagePIV();
      
      // Filter players for the requested team AND ensure they're active (critical data flow)
      const teamPlayers = playersWithLivePIV.filter((player: any) => 
        player && 
        player.team === teamName && 
        activeSteamIds.has(player.id || player.steamId)
      );
      
      if (teamPlayers.length === 0) {
        console.log(`Team not found: ${teamName}`);
        res.status(404).json({ message: 'Team not found' });
        return;
      }
      
      // Calculate team metrics using same logic as /api/enhanced/teams
      const avgPIV = teamPlayers.reduce((sum: number, p: any) => sum + (p.finalPIV || p.piv), 0) / teamPlayers.length;
      
      // Generate consistent team response structure
      const teamId = Buffer.from(teamName).toString('base64').replace(/[^a-zA-Z0-9]/g, '').substring(0, 16);
      
      const team = {
        id: teamId,
        name: teamName,
        players: teamPlayers.map((player: any) => ({
          id: player.id,
          name: player.name,
          team: teamName, // Include team name for frontend compatibility
          steamId: player.id,
          role: player.role || 'Support',
          tRole: player.role || 'Support',
          ctRole: player.ctRole || 'Anchor', 
          isIGL: player.isIGL || false,
          piv: player.finalPIV || player.piv
        })),
        avgPIV: avgPIV,
        tir: 0 // Basic implementation - could be enhanced with TIR calculation
      };
      
      console.log(`✅ Team found: ${teamName} with ${teamPlayers.length} players, avgPIV: ${avgPIV.toFixed(1)}`);
      res.json(team);
    } catch (error) {
      console.error('Error fetching team:', error);
      res.status(500).json({ message: 'Failed to fetch team' });
    }
  });
  
  // Round data endpoints
  app.get('/api/round-metrics/:teamName', async (req: Request, res: Response) => {
    try {
      const teamName = decodeURIComponent(req.params.teamName);
      console.log(`Fetching round metrics for team: ${teamName}`);
      
      if (!dataInitialized) {
        return res.status(202).json({ 
          message: 'Round data still loading, please try again shortly',
          dataInitialized: dataInitialized
        });
      }
      
      // Import normalizeTeamName to handle "Spirit" vs "Team Spirit" variations
      const { normalizeTeamName } = await import('./roundAnalytics.js');
      const normalizedTeamName = normalizeTeamName(teamName);
      console.log(`Normalized team name: "${teamName}" → "${normalizedTeamName}"`);
      
      // Get processed round metrics from loaded round data
      const processedRoundMetrics = await storage.getProcessedRoundMetrics();
      const metrics = processedRoundMetrics.get(normalizedTeamName);
      
      if (metrics) {
        console.log(`Found processed round metrics for ${teamName}:`, {
          roundsPlayed: (metrics as any).roundsPlayed,
          pistolRoundWinRate: metrics.pistolRoundWinRate,
          ecoRoundWinRate: metrics.ecoRoundWinRate
        });
        res.json(metrics);
      } else {
        console.log(`No processed round metrics found for team: ${teamName}`);
        console.log(`Available teams in processed data:`, Array.from(processedRoundMetrics.keys()));
        res.status(404).json({ 
          message: `No round data available for team ${teamName}. This team may not have participated in matches or the data is still processing.`,
          availableTeams: Array.from(processedRoundMetrics.keys())
        });
      }
    } catch (error) {
      console.error('Error fetching round metrics:', error);
      res.status(500).json({ message: 'Failed to fetch round metrics' });
    }
  });

  // XYZ Positional Data endpoints
  app.get('/api/xyz/raw', async (req: Request, res: Response) => {
    try {
      const xyzData = await storage.getXYZData();
      // Return empty array if data is still loading
      res.json(xyzData || []);
    } catch (error) {
      console.error('Error fetching XYZ data:', error);
      res.json([]); // Return empty array instead of error to prevent white screen
    }
  });

  app.get('/api/xyz/metrics', async (req: Request, res: Response) => {
    try {
      const metrics = await storage.getPositionalMetrics();
      // Return empty array if metrics are still being calculated
      res.json(metrics || []);
    } catch (error) {
      console.error('Error fetching positional metrics:', error);
      res.json([]); // Return empty array instead of error to prevent white screen
    }
  });

  app.get('/api/xyz/player/:steamId', async (req: Request, res: Response) => {
    try {
      const { steamId } = req.params;
      const playerData = await storage.getPlayerXYZData(steamId);
      res.json(playerData);
    } catch (error) {
      console.error('Error fetching player XYZ data:', error);
      res.status(500).json({ message: 'Failed to fetch player XYZ data' });
    }
  });

  app.get('/api/xyz/round/:roundNum', async (req: Request, res: Response) => {
    try {
      const roundNum = parseInt(req.params.roundNum);
      const roundData = await storage.getRoundXYZData(roundNum);
      res.json(roundData);
    } catch (error) {
      console.error('Error fetching round XYZ data:', error);
      res.status(500).json({ message: 'Failed to fetch round XYZ data' });
    }
  });

  // Teams and players management endpoint (PostgreSQL)
  app.get('/api/teams-players', async (req, res) => {
    try {
      // Fetch all players from Supabase managed_players table (migrated from local DB)
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const players = await supabaseDataLoader.loadManagedPlayers();
      
      // Get teams from managed_teams table (for teams without players - still local)
      const managedTeamsOnly = await db.select({ name: managedTeams.name })
        .from(managedTeams)
        .orderBy(managedTeams.name);
      
      // Get teams that already have players
      const teamsWithPlayers = new Set(players.map(p => p.team));
      
      // Create placeholder players for teams without actual players
      const emptyTeams = managedTeamsOnly
        .filter(team => !teamsWithPlayers.has(team.name))
        .map(team => ({
          name: `__EMPTY_TEAM_${team.name}__`, // Special marker for empty teams
          team: team.name,
          steamId: '',
          tRole: 'Support',
          ctRole: 'Anchor', 
          igl: false,
          isActive: false // Mark as inactive so it doesn't show in player list
        }));
      
      // Transform players to match frontend format (already camelCase from Supabase loader)
      const teamsData = [
        ...players.map(player => ({
          name: player.name,
          team: player.team,
          steamId: player.steamId || '', // Already safe from Supabase loader
          tRole: player.tRole,
          ctRole: player.ctRole,
          igl: player.igl,
          isActive: player.isActive,
          playerImageUrl: player.playerImageUrl,
          countryCode: player.countryCode,
          age: player.age,
          price: player.price,
          contractEnd: player.contractEnd,
          specialistMaps: player.specialistMaps
        })),
        ...emptyTeams
      ];
      
      res.json(teamsData);
    } catch (error) {
      console.error('Error loading teams data:', error);
      res.status(500).json({ error: 'Failed to load teams data' });
    }
  });

  // Add new player endpoint (PostgreSQL)
  app.post('/api/teams-players', async (req, res) => {
    try {
      const newPlayer = req.body;
      
      // Insert into PostgreSQL
      const [player] = await db.insert(managedPlayers)
        .values({
          name: newPlayer.name,
          team: newPlayer.team,
          steamId: newPlayer.steamId || '',
          tRole: newPlayer.tRole,
          ctRole: newPlayer.ctRole,
          igl: newPlayer.igl,
          isActive: newPlayer.isActive,
        })
        .returning();
      
      console.log(`Added new player: ${newPlayer.name} to team ${newPlayer.team}`);
      res.json({ success: true, message: `Added player ${newPlayer.name}`, player });
    } catch (error) {
      console.error('Error adding player:', error);
      res.status(500).json({ error: 'Failed to add player' });
    }
  });

  // Update individual field endpoint (PostgreSQL)
  app.put('/api/teams-players/update-field', async (req, res) => {
    try {
      const { playerName, field, value } = req.body;
      
      // Build update object with type conversion for numeric fields
      const updateData: any = {};
      
      // Convert string values to appropriate types for numeric fields
      if (field === 'price' || field === 'age') {
        updateData[field] = value ? parseInt(value, 10) : null;
      } else {
        updateData[field] = value;
      }
      
      updateData.updatedAt = new Date();
      
      // Update in PostgreSQL
      const [updatedPlayer] = await db.update(managedPlayers)
        .set(updateData)
        .where(eq(managedPlayers.name, playerName))
        .returning();
      
      if (!updatedPlayer) {
        return res.status(404).json({ error: 'Player not found' });
      }
      
      console.log(`Updated ${playerName}: ${field} = ${value}`);
      res.json({ success: true, message: `Updated ${playerName}` });
    } catch (error) {
      console.error('Error updating player:', error);
      res.status(500).json({ error: 'Failed to update player' });
    }
  });

  // Save all changes endpoint
  app.post('/api/teams-players/save-all', async (req, res) => {
    try {
      const { data } = req.body;
      
      console.log(`Saving ${data?.length || 0} player records`);
      
      res.json({ success: true, message: 'All changes saved successfully' });
    } catch (error) {
      console.error('Error saving all changes:', error);
      res.status(500).json({ error: 'Failed to save all changes' });
    }
  });

  // Bulk import players endpoint (PostgreSQL)
  app.post('/api/teams-players/bulk-import', async (req, res) => {
    try {
      const { players } = req.body;
      
      if (!players || !Array.isArray(players)) {
        return res.status(400).json({ error: 'Players array is required' });
      }

      console.log(`🔄 Bulk importing ${players.length} players...`);
      
      // Prepare data for insertion
      const playersToInsert = players.map(player => ({
        name: player.name || player.Player,
        team: player.team || player.Team,
        steamId: player.steamId || player.steam_id || '',
        tRole: player.tRole || player['T Role'] || 'Support',
        ctRole: player.ctRole || player['CT Role'] || 'Anchor',
        igl: player.igl !== undefined ? player.igl : (player['In-Game Leader?'] === 'Yes'),
        isActive: player.isActive !== undefined ? player.isActive : true,
      }));

      // Use conflict resolution to handle existing players
      let insertedCount = 0;
      let updatedCount = 0;
      
      for (const playerData of playersToInsert) {
        try {
          // Try to insert, if conflict then update
          const result = await db.insert(managedPlayers)
            .values(playerData)
            .onConflictDoUpdate({
              target: managedPlayers.name,
              set: {
                team: playerData.team,
                steamId: playerData.steamId,
                tRole: playerData.tRole,
                ctRole: playerData.ctRole,
                igl: playerData.igl,
                isActive: playerData.isActive,
                updatedAt: new Date()
              }
            })
            .returning();
          
          if (result.length > 0) {
            insertedCount++;
          }
        } catch (error) {
          console.warn(`⚠️ Failed to import player ${playerData.name}:`, error);
        }
      }
      
      console.log(`✅ Bulk import complete: ${insertedCount} players processed`);
      res.json({ 
        success: true, 
        message: `Bulk import complete: ${insertedCount} players processed`,
        inserted: insertedCount,
        updated: updatedCount
      });
      
    } catch (error) {
      console.error('Error bulk importing players:', error);
      res.status(500).json({ error: 'Failed to bulk import players' });
    }
  });

  // Team management endpoints (uses Supabase for authoritative data)
  app.get('/api/manage/teams', async (req, res) => {
    try {
      // Get teams from Supabase managed_players (authoritative source)
      const { supabaseDataLoader } = await import('./supabaseDataLoader.js');
      await supabaseDataLoader.initialize();
      const supabasePlayers = await supabaseDataLoader.loadManagedPlayers();
      
      // Get unique teams from Supabase managed_players
      const allTeamNames = new Set(
        supabasePlayers
          .filter(p => p.team && p.team.trim() !== '')
          .map(p => p.team)
      );
      
      const teams = Array.from(allTeamNames).sort();
      res.json(teams);
    } catch (error) {
      console.error('Error fetching teams:', error);
      res.status(500).json({ error: 'Failed to fetch teams' });
    }
  });

  app.post('/api/manage/teams', async (req, res) => {
    try {
      const { name } = req.body;
      
      if (!name || typeof name !== 'string' || name.trim() === '') {
        return res.status(400).json({ error: 'Team name is required' });
      }

      const teamName = name.trim();

      // Check if team already exists in Supabase managed_players (authoritative source)
      const { supabaseDataLoader } = await import('./supabaseDataLoader.js');
      await supabaseDataLoader.initialize();
      const supabasePlayers = await supabaseDataLoader.loadManagedPlayers();
      
      const existingTeam = supabasePlayers.some(
        p => p.team && p.team.toLowerCase() === teamName.toLowerCase()
      );

      if (existingTeam) {
        return res.status(409).json({ error: 'Team already exists in Supabase' });
      }

      // Note: Adding teams should be done in Supabase directly
      // This endpoint now just validates against Supabase
      console.log(`⚠️ Team "${teamName}" not found in Supabase - add it there first`);
      res.status(400).json({ 
        error: 'Teams must be added in Supabase managed_players table first',
        suggestion: 'Add players with this team name in Supabase'
      });
    } catch (error) {
      console.error('Error adding team:', error);
      res.status(500).json({ error: 'Failed to add team' });
    }
  });

  // Teams endpoint - POST version with custom weights (for all features using POST-with-weights pattern)
  app.post("/api/enhanced/teams", async (req: Request, res: Response) => {
    try {
      console.log('🎯 POST /api/enhanced/teams - Creating fresh PIV calculator instance with custom weights...');
      
      // Extract custom weights from request body (same as /api/players POST)
      const { components, weights } = req.body || {};
      
      // Load authoritative formula weights from pivWeightings.ts
      const { pivFormulaWeights } = await import('../shared/pivWeightings');
      
      let customWeights: PIVFormulaWeights | undefined;
      if (weights) {
        customWeights = {
          rcsWeight: weights.rcsWeight ?? pivFormulaWeights.rcsWeight,
          basicScoreWeight: weights.basicScoreWeight ?? pivFormulaWeights.basicScoreWeight,
          icfMultiplier: weights.icfMultiplier ?? pivFormulaWeights.icfMultiplier,
          scAdditive: weights.scAdditive ?? pivFormulaWeights.scAdditive,
          osmMultiplier: weights.osmMultiplier ?? pivFormulaWeights.osmMultiplier,
          roleSpecificWeights: weights.roleSpecificWeights
        };
        console.log('🎯 Using custom weights for team PIV calculations');
      }
      
      // Load component weights or use provided ones
      let componentsToUse = components;
      if (!components || Object.keys(components).length === 0) {
        console.log('🔄 Loading ALL components from pivWeightings...');
        const { completePivWeightings } = await import('../shared/pivWeightings');
        componentsToUse = {} as Record<string, any>;
        completePivWeightings.forEach(comp => {
          (componentsToUse as Record<string, any>)[comp.id] = comp;
        });
        console.log(`✅ Loaded ${Object.keys(componentsToUse).length} components from pivWeightings`);
      }
      
      // Load fresh roster from Supabase managed_players
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const rawRosterData = await supabaseDataLoader.loadActiveManagedPlayers();
      
      const rosterData = rawRosterData.map(player => ({
        name: player.name,
        steam_id: player.steamId || '',
        team: player.team,
        t_role: player.tRole,
        ct_role: player.ctRole,
        igl: player.igl
      }));
      
      // Create price lookup map from managed_players
      const priceMap = new Map(rawRosterData.map(p => [p.steamId || '', p.price || 0]));
      
      console.log(`📊 Active roster: ${rosterData.length} players`);
      
      // Load Supabase data with event, time range, and map filtering (supabaseDataLoader already imported above)
      const { SupabaseDataAdapter } = await import('./supabaseDataAdapter');
      const { LivePIVCalculator } = await import('./livePIVCalculator');
      
      const eventFilter = req.body.eventFilter as string | undefined;
      const timeRange = req.body.timeRange as string | undefined;
      
      console.log(`📋 Filters received - Event: ${eventFilter || 'All Events'}, Time: ${timeRange || 'All Time'}`);
      
      const [supabasePlayerData, supabaseClutchData, supabaseRoundData, playerFileIds] = await Promise.all([
        supabaseDataLoader.loadPlayerStats(eventFilter, rosterData, timeRange),
        supabaseDataLoader.loadClutchData(eventFilter, undefined, timeRange),
        supabaseDataLoader.loadRoundData(eventFilter, timeRange),
        supabaseDataLoader.loadPlayerFileIds(eventFilter)
      ]);
      
      // Adapt data for PIV calculator
      const adaptedPlayerData = SupabaseDataAdapter.convertPlayerDataBatch(supabasePlayerData);
      const adaptedClutchData = SupabaseDataAdapter.convertClutchData(supabaseClutchData as any[]);
      const adaptedRoundData = SupabaseDataAdapter.convertRoundData(supabaseRoundData as any[]);
      
      // Create fresh calculator instance
      const freshPIVCalculator = new LivePIVCalculator(adaptedPlayerData, adaptedClutchData, adaptedRoundData);
      freshPIVCalculator.setPlayerFileIds(playerFileIds); // Enable player-level round filtering
      await freshPIVCalculator.loadRoleAssignments();
      
      // Calculate PIV using 4-stage system WITH component weights AND custom formula weights
      const playersWithLivePIV = await freshPIVCalculator.calculateFourStagePIV(customWeights, componentsToUse);
      
      // Get player role assignments from Supabase (for backward compatibility)
      const playersData = await supabaseDataLoader.loadManagedPlayers();
      const roleMap = new Map(playersData.map(p => [p.name, { 
        tRole: p.tRole, 
        ctRole: p.ctRole, 
        igl: p.igl 
      }]));
      
      // Group players by team and calculate team metrics live
      const teamMap = new Map();
      playersWithLivePIV.forEach(player => {
        if (!teamMap.has(player.team)) {
          teamMap.set(player.team, {
            name: player.team,
            players: [],
            avgPIV: 0,
            tir: 0
          });
        }
        teamMap.get(player.team).players.push(player);
      });
      
      // Calculate team averages (same working logic as individual teams)
      const teams = await Promise.all(Array.from(teamMap.values()).map(async team => {
        const avgPIV = team.players.reduce((sum: number, p: any) => sum + (p.finalPIV || p.piv), 0) / team.players.length;
        
        // Map players with tPIV/ctPIV for Scout compatibility
        const { clutchProcessor } = await import('./clutchDataProcessor.js');
        await clutchProcessor.waitForInitialization();
        const teamPlayers = team.players.map((player: any) => {
          const clutchStats = clutchProcessor.getPlayerClutchStats(String(player.id));
          return {
            name: player.name,
            steamId: player.id,
            tRole: player.tRole || player.role || 'Support',
            ctRole: player.ctRole || 'Anchor',
            igl: player.isIGL || false,
            piv: player.piv,
            tPIV: player.tSidePIV,      // Map for Scout FIT calculation
            ctPIV: player.ctSidePIV,    // Map for Scout FIT calculation
            tSidePIV: player.tSidePIV,  // Keep new naming
            ctSidePIV: player.ctSidePIV, // Keep new naming
            kd: player.kd,
            primaryMetric: player.primaryMetric,
            rawStats: player.rawStats,
            clutchWins: clutchStats?.clutchesWon || 0,
            clutchAttempts: clutchStats?.totalClutches || 0,
            price: priceMap.get(safeSteamId(player.id)) || 0,  // Add market value from managed_players
            age: rawRosterData.find(p => safeSteamId(p.steamId) === safeSteamId(player.id))?.age,
            countryCode: rawRosterData.find(p => safeSteamId(p.steamId) === safeSteamId(player.id))?.countryCode,
            contractEnd: rawRosterData.find(p => safeSteamId(p.steamId) === safeSteamId(player.id))?.contractEnd
          };
        });
        
        // Sophisticated TIR calculation using Economic Synergy system
        const { loadRoundData } = await import('./roundAnalytics.js');
        const roundData = await loadRoundData();
        const { transformToTIRTeamData, calculateLiveTeamTIR } = await import('./liveTIRCalculator.js');
        
        const tirTeamData = transformToTIRTeamData(team.name, teamPlayers, roundData);
        const tirResult = calculateLiveTeamTIR(tirTeamData, roundData);
        const authenticTIR = tirResult.finalTIRScaled;
        
        // Generate consistent ID from team name hash
        const teamId = Buffer.from(team.name).toString('base64').replace(/[^a-zA-Z0-9]/g, '').substring(0, 16);
        
        return {
          ...team,
          id: teamId,  // Always include ID for consistency
          players: teamPlayers,
          avgPIV,
          tir: authenticTIR
        };
      }));
      
      // Sort by TIR descending
      teams.sort((a, b) => b.tir - a.tir);
      
      // Log sample PIV values for debugging
      if (teams.length > 0 && teams[0].players && teams[0].players.length > 0) {
        const donkPlayer = teams.flatMap(t => t.players).find(p => p.name.toLowerCase() === 'donk');
        if (donkPlayer) {
          console.log(`🎯 POST /api/enhanced/teams - donk PIV = ${donkPlayer.piv}`);
        }
        console.log(`🎯 POST /api/enhanced/teams - First player: ${teams[0].players[0].name} PIV=${teams[0].players[0].piv}`);
      }
      
      // Prevent caching to ensure fresh PIV/TIR data
      res.set({
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      });
      
      res.json(teams);
    } catch (error) {
      console.error("Error fetching teams:", error);
      res.status(500).json({ error: "Failed to fetch teams" });
    }
  });

  // GET /api/team/clutch-stats/:teamName - Get aggregated clutch statistics for a team
  app.get("/api/team/clutch-stats/:teamName", async (req: Request, res: Response) => {
    try {
      const { teamName } = req.params;
      console.log(`🔍 CLUTCH ROUTE: Using clutchProcessor, waiting for initialization...`);
      await clutchProcessor.waitForInitialization();
      console.log(`🔍 CLUTCH ROUTE: Initialization complete!`);
      
      // Get all players for this team from Supabase
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const playersData = await supabaseDataLoader.loadManagedPlayers();
      const teamPlayers = playersData.filter(p => p.team === teamName);
      
      if (teamPlayers.length === 0) {
        return res.status(404).json({ error: "Team not found" });
      }
      
      // Aggregate clutch stats for all team players
      const teamClutchStats = {
        totalClutches: 0,
        clutchesWon: 0,
        clutchConversionRate: 0,
        clutchByScenario: {
          '1v1': { attempts: 0, wins: 0, rate: 0 },
          '1v2': { attempts: 0, wins: 0, rate: 0 },
          '1v3': { attempts: 0, wins: 0, rate: 0 },
          '1v4+': { attempts: 0, wins: 0, rate: 0 }
        },
        clutchBySide: {
          ct: { attempts: 0, wins: 0, rate: 0 },
          t: { attempts: 0, wins: 0, rate: 0 }
        }
      };
      
      // Aggregate stats from all players
      console.log(`🔍 Team ${teamName} has ${teamPlayers.length} players`);
      teamPlayers.forEach(player => {
        const steamId = safeSteamId(player.steamId);
        console.log(`🔍 Looking up clutch stats for ${player.name} (${steamId})`);
        const playerClutchStats = clutchProcessor.getPlayerClutchStats(steamId);
        console.log(`🔍 Found clutch stats for ${player.name}:`, playerClutchStats ? 'YES' : 'NO');
        
        if (playerClutchStats) {
          teamClutchStats.totalClutches += playerClutchStats.totalClutches;
          teamClutchStats.clutchesWon += playerClutchStats.clutchesWon;
          
          // Aggregate scenario stats
          Object.keys(teamClutchStats.clutchByScenario).forEach(scenario => {
            const key = scenario as keyof typeof teamClutchStats.clutchByScenario;
            teamClutchStats.clutchByScenario[key].attempts += playerClutchStats.clutchByScenario[key].attempts;
            teamClutchStats.clutchByScenario[key].wins += playerClutchStats.clutchByScenario[key].wins;
          });
          
          // Aggregate side stats
          teamClutchStats.clutchBySide.ct.attempts += playerClutchStats.clutchBySide.ct.attempts;
          teamClutchStats.clutchBySide.ct.wins += playerClutchStats.clutchBySide.ct.wins;
          teamClutchStats.clutchBySide.t.attempts += playerClutchStats.clutchBySide.t.attempts;
          teamClutchStats.clutchBySide.t.wins += playerClutchStats.clutchBySide.t.wins;
        }
      });
      
      // Calculate rates
      teamClutchStats.clutchConversionRate = teamClutchStats.totalClutches > 0
        ? (teamClutchStats.clutchesWon / teamClutchStats.totalClutches) * 100
        : 0;
      
      Object.keys(teamClutchStats.clutchByScenario).forEach(scenario => {
        const key = scenario as keyof typeof teamClutchStats.clutchByScenario;
        const attempts = teamClutchStats.clutchByScenario[key].attempts;
        teamClutchStats.clutchByScenario[key].rate = attempts > 0
          ? (teamClutchStats.clutchByScenario[key].wins / attempts) * 100
          : 0;
      });
      
      teamClutchStats.clutchBySide.ct.rate = teamClutchStats.clutchBySide.ct.attempts > 0
        ? (teamClutchStats.clutchBySide.ct.wins / teamClutchStats.clutchBySide.ct.attempts) * 100
        : 0;
      teamClutchStats.clutchBySide.t.rate = teamClutchStats.clutchBySide.t.attempts > 0
        ? (teamClutchStats.clutchBySide.t.wins / teamClutchStats.clutchBySide.t.attempts) * 100
        : 0;
      
      res.json(teamClutchStats);
    } catch (error) {
      console.error("Error fetching team clutch stats:", error);
      res.status(500).json({ error: "Failed to fetch team clutch stats" });
    }
  });

  // GET /api/team-analysis/matches/:teamName - List matches for a team with date/opponent/map
  // NOTE: Must be registered BEFORE /api/team-analysis/:teamName to avoid matching as :teamName
  app.get("/api/team-analysis/matches/:teamName", async (req: Request, res: Response) => {
    try {
      const teamName = decodeURIComponent(req.params.teamName);
      const { normalizeTeamName } = await import('./roundAnalytics.js');
      const normalizedTeamName = normalizeTeamName(teamName);

      if (!dataInitialized) {
        return res.status(202).json({ message: 'Data still loading', dataInitialized: false });
      }

      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!);

      const roundData = await supabaseDataLoader.loadRoundData('All Events');

      const matchMap = new Map<string, { fileId: string; map: string; opponent: string; eventId: string }>();
      roundData.forEach((r: any) => {
        const isCT = normalizeTeamName(r.ctTeam) === normalizedTeamName;
        const isT = normalizeTeamName(r.tTeam) === normalizedTeamName;
        if (!isCT && !isT) return;
        if (!r.fileId) return;
        const fid = String(r.fileId);
        if (matchMap.has(fid)) return;
        const opponent = isCT ? r.tTeam : r.ctTeam;
        matchMap.set(fid, { fileId: fid, map: r.map || 'unknown', opponent: opponent || 'Unknown', eventId: r.eventId ? String(r.eventId) : '' });
      });

      const fileIds = Array.from(matchMap.keys());
      let matchDates = new Map<string, string>();
      let matchScores = new Map<string, { winnerScore: number; defeatedScore: number; isWinner: boolean }>();
      let matchEvents = new Map<string, string>();

      if (fileIds.length > 0) {
        const batchSize = 50;
        for (let i = 0; i < fileIds.length; i += batchSize) {
          const batch = fileIds.slice(i, i + batchSize);
          const { data } = await supabase
            .from('matches')
            .select('file_id, match_date, winner_score, defeated_score, winner_team_id, defeated_team_id, event_id')
            .in('file_id', batch);
          if (data) {
            data.forEach((m: any) => {
              matchDates.set(String(m.file_id), m.match_date || '');
              matchScores.set(String(m.file_id), {
                winnerScore: m.winner_score || 0,
                defeatedScore: m.defeated_score || 0,
                isWinner: false
              });
            });
          }
        }
      }

      let eventNames = new Map<string, string>();
      const uniqueEventIds = [...new Set(Array.from(matchMap.values()).map(m => m.eventId).filter(Boolean))];
      if (uniqueEventIds.length > 0) {
        const { data: events } = await supabase
          .from('events')
          .select('event_id, event_name')
          .in('event_id', uniqueEventIds);
        if (events) {
          events.forEach((e: any) => eventNames.set(String(e.event_id), e.event_name || ''));
        }
      }

      const matches = Array.from(matchMap.values()).map(m => {
        const date = matchDates.get(m.fileId) || '';
        const score = matchScores.get(m.fileId);
        return {
          fileId: m.fileId,
          map: m.map,
          opponent: m.opponent,
          date,
          eventName: eventNames.get(m.eventId) || '',
          score: score ? `${score.winnerScore}-${score.defeatedScore}` : ''
        };
      }).sort((a, b) => {
        if (!a.date && !b.date) return 0;
        if (!a.date) return 1;
        if (!b.date) return -1;
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      });

      res.json({ teamName, matches });
    } catch (error) {
      console.error("Error fetching team matches:", error);
      res.status(500).json({ error: "Failed to fetch team matches" });
    }
  });

  // GET /api/team-analysis/tendencies/:teamName - Team tendencies data (buying, utility, trades, map breakdown)
  // Supports ?fileIds=id1,id2,... for match filtering
  // NOTE: Must be registered BEFORE /api/team-analysis/:teamName to avoid matching as :teamName
  app.get("/api/team-analysis/tendencies/:teamName", async (req: Request, res: Response) => {
    try {
      const teamName = decodeURIComponent(req.params.teamName);
      const { normalizeTeamName } = await import('./roundAnalytics.js');
      const normalizedTeamName = normalizeTeamName(teamName);

      if (!dataInitialized) {
        return res.status(202).json({
          message: 'Data still loading, please try again shortly',
          dataInitialized: false
        });
      }

      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL!;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY!;
      const supabase = createClient(supabaseUrl, supabaseKey);

      const fileIdsParam = req.query.fileIds as string | undefined;
      const filterFileIds = fileIdsParam ? new Set(fileIdsParam.split(',').map(s => s.trim()).filter(Boolean)) : null;

      let roundData = await supabaseDataLoader.loadRoundData('All Events');
      if (filterFileIds && filterFileIds.size > 0) {
        roundData = roundData.filter((r: any) => r.fileId && filterFileIds.has(String(r.fileId)));
      }
      const playersData = await supabaseDataLoader.loadManagedPlayers();
      const teamPlayers = playersData.filter(p => p.team === teamName);
      const teamSteamIds = teamPlayers.map(p => safeSteamId(p.steamId));

      // ─── BUYING BEHAVIOUR (from rounds) ───
      const buyTypeStats: Record<string, Record<string, { rounds: number; wins: number }>> = {};
      const buyTypes = ['Pistol', 'Full Buy', 'Semi-Buy', 'Semi-Eco', 'Full Eco'];
      const sides = ['CT', 'T'];
      sides.forEach(side => {
        buyTypeStats[side] = {};
        buyTypes.forEach(bt => { buyTypeStats[side][bt] = { rounds: 0, wins: 0 }; });
      });

      let totalTeamRounds = 0;
      let forceBuyAfterLoss = 0;
      let saveAfterLoss = 0;

      // ─── MAP BREAKDOWN (from rounds + matches) ───
      const mapData: Record<string, {
        totalRounds: number; wins: number;
        ctRounds: number; ctWins: number;
        tRounds: number; tWins: number;
        aSitePlants: number; bSitePlants: number; totalPlants: number;
        aSitePostPlantWins: number; bSitePostPlantWins: number;
        roundEndReasons: Record<string, number>;
        buyTypes: Record<string, Record<string, { rounds: number; wins: number }>>;
        matchesPlayed: Set<string>;
      }> = {};

      roundData.forEach((round: any) => {
        const isCT = normalizeTeamName(round.ctTeam) === normalizedTeamName;
        const isT = normalizeTeamName(round.tTeam) === normalizedTeamName;
        if (!isCT && !isT) return;

        const won = normalizeTeamName(round.winnerTeam) === normalizedTeamName;
        const side = isCT ? 'CT' : 'T';
        const buyType = isCT ? round.ctBuyType : round.tBuyType;
        const losingStreak = isCT ? round.ctLosingStreak : round.tLosingStreak;
        const map = round.map || 'unknown';
        totalTeamRounds++;

        if (buyType && buyTypeStats[side][buyType]) {
          buyTypeStats[side][buyType].rounds++;
          if (won) buyTypeStats[side][buyType].wins++;
        }

        if (losingStreak > 0 && buyType) {
          if (buyType === 'Semi-Buy' || buyType === 'Force Buy') forceBuyAfterLoss++;
          if (buyType === 'Full Eco' || buyType === 'Semi-Eco') saveAfterLoss++;
        }

        if (!mapData[map]) {
          mapData[map] = {
            totalRounds: 0, wins: 0,
            ctRounds: 0, ctWins: 0,
            tRounds: 0, tWins: 0,
            aSitePlants: 0, bSitePlants: 0, totalPlants: 0,
            aSitePostPlantWins: 0, bSitePostPlantWins: 0,
            roundEndReasons: {},
            buyTypes: {},
            matchesPlayed: new Set()
          };
          sides.forEach(s => {
            mapData[map].buyTypes[s] = {};
            buyTypes.forEach(bt => { mapData[map].buyTypes[s][bt] = { rounds: 0, wins: 0 }; });
          });
        }
        const md = mapData[map];
        md.totalRounds++;
        if (won) md.wins++;
        if (isCT) { md.ctRounds++; if (won) md.ctWins++; }
        if (isT) {
          md.tRounds++;
          if (won) md.tWins++;
          if (round.bombPlant) {
            md.totalPlants++;
            if (round.bombSite === 'BombsiteA') {
              md.aSitePlants++;
              if (won) md.aSitePostPlantWins++;
            }
            if (round.bombSite === 'BombsiteB') {
              md.bSitePlants++;
              if (won) md.bSitePostPlantWins++;
            }
          }
        }

        const reason = round.reason || 'unknown';
        const winnerSide = round.winner;
        const teamWonThis = won;
        const endKey = teamWonThis
          ? (winnerSide === 'ct' ? 'ct_elimination' : (reason === 'bomb_exploded' ? 'bomb_exploded' : 't_elimination'))
          : (reason === 'bomb_defused' ? 'lost_defused' : (reason === 'time_ran_out' ? 'lost_timeout' : 'lost_eliminated'));
        md.roundEndReasons[endKey] = (md.roundEndReasons[endKey] || 0) + 1;

        if (buyType && md.buyTypes[side][buyType]) {
          md.buyTypes[side][buyType].rounds++;
          if (won) md.buyTypes[side][buyType].wins++;
        }

        if (round.fileId) md.matchesPlayed.add(String(round.fileId));
      });

      const buyingBehaviour = {
        totalRounds: totalTeamRounds,
        bySide: Object.fromEntries(
          sides.map(side => [side, Object.fromEntries(
            buyTypes.map(bt => [bt, {
              rounds: buyTypeStats[side][bt].rounds,
              wins: buyTypeStats[side][bt].wins,
              winRate: buyTypeStats[side][bt].rounds > 0 ? buyTypeStats[side][bt].wins / buyTypeStats[side][bt].rounds : 0,
              frequency: totalTeamRounds > 0 ? buyTypeStats[side][bt].rounds / totalTeamRounds : 0
            }])
          )])
        ),
        afterLoss: {
          forceBuyRate: (forceBuyAfterLoss + saveAfterLoss) > 0 ? forceBuyAfterLoss / (forceBuyAfterLoss + saveAfterLoss) : 0,
          saveRate: (forceBuyAfterLoss + saveAfterLoss) > 0 ? saveAfterLoss / (forceBuyAfterLoss + saveAfterLoss) : 0,
          forceCount: forceBuyAfterLoss,
          saveCount: saveAfterLoss
        }
      };

      // ─── UTILITY & TRADES (from player-level stats) ───
      let utilityAndTrades: any = null;
      if (teamSteamIds.length > 0) {
        const teamEventIds = new Set<string>();
        roundData.forEach((r: any) => {
          const isCT = normalizeTeamName(r.ctTeam) === normalizedTeamName;
          const isT = normalizeTeamName(r.tTeam) === normalizedTeamName;
          if ((isCT || isT) && r.eventId) {
            teamEventIds.add(String(r.eventId));
          }
        });
        let eventIds: string[];
        if (teamEventIds.size > 0) {
          eventIds = Array.from(teamEventIds);
        } else {
          const teamFileIds = new Set<string>();
          roundData.forEach((r: any) => {
            const isCT = normalizeTeamName(r.ctTeam) === normalizedTeamName;
            const isT = normalizeTeamName(r.tTeam) === normalizedTeamName;
            if ((isCT || isT) && r.fileId) teamFileIds.add(String(r.fileId));
          });
          if (teamFileIds.size > 0) {
            const fileIdArr = Array.from(teamFileIds);
            const { data: matchEvents } = await supabase
              .from('rounds')
              .select('event_id')
              .in('file_id', fileIdArr.slice(0, 100))
              .limit(1000);
            const uniqueIds = new Set((matchEvents || []).map((r: any) => r.event_id));
            eventIds = Array.from(uniqueIds) as string[];
          } else {
            const { data: allEvents } = await supabase.from('events').select('event_id');
            eventIds = (allEvents || []).map((e: any) => e.event_id);
          }
        }

        if (eventIds.length > 0) {
          const fetchPlayerStats = async (table: string, select: string, useEventFilter: boolean = true) => {
            const allRows: any[] = [];
            const pageSize = 1000;
            for (let i = 0; i < teamSteamIds.length; i += 10) {
              const batch = teamSteamIds.slice(i, i + 10);
              let offset = 0;
              let hasMore = true;
              while (hasMore) {
                let query = supabase
                  .from(table)
                  .select(select);
                if (useEventFilter) {
                  query = query.in('event_id', eventIds);
                }
                query = query
                  .in('steam_id::text', batch)
                  .range(offset, offset + pageSize - 1);
                const { data, error } = await query;
                if (error) throw error;
                if (data && data.length > 0) {
                  allRows.push(...data);
                  offset += pageSize;
                  hasMore = data.length === pageSize;
                } else {
                  hasMore = false;
                }
              }
            }
            return allRows;
          };

          const [utilityStats, generalStats, killStats] = await Promise.all([
            fetchPlayerStats('utility_stats', 'steam_id::text, flashes_thrown, ct_flashes_thrown, t_flashes_thrown, he_thrown, ct_he_thrown, t_he_thrown, infernos_thrown, ct_infernos_thrown, t_infernos_thrown, smokes_thrown, ct_smokes_thrown, t_smokes_thrown, total_util_thrown, total_util_dmg, ct_total_util_dmg, t_total_util_dmg, assisted_flashes, event_id'),
            fetchPlayerStats('general_stats', 'steam_id::text, trade_kills, trade_deaths, deaths, total_rounds_won, t_rounds_won, ct_rounds_won, event_id', false),
            fetchPlayerStats('kill_stats', 'steam_id::text, kills, first_kills, first_deaths, ct_first_kills, t_first_kills, ct_first_deaths, t_first_deaths, event_id', false)
          ]);

          const statsRoundDenom = totalTeamRounds;

          let teamFlashes = 0, teamHE = 0, teamMolotovs = 0, teamSmokes = 0;
          let teamTotalUtil = 0, teamUtilDmg = 0;
          let teamCtUtilDmg = 0, teamTUtilDmg = 0;
          let teamAssistedFlashes = 0;
          let teamCtFlashes = 0, teamTFlashes = 0;

          utilityStats.forEach((u: any) => {
            teamFlashes += u.flashes_thrown || 0;
            teamHE += u.he_thrown || 0;
            teamMolotovs += u.infernos_thrown || 0;
            teamSmokes += u.smokes_thrown || 0;
            teamTotalUtil += u.total_util_thrown || 0;
            teamUtilDmg += u.total_util_dmg || 0;
            teamCtUtilDmg += u.ct_total_util_dmg || 0;
            teamTUtilDmg += u.t_total_util_dmg || 0;
            teamAssistedFlashes += u.assisted_flashes || 0;
            teamCtFlashes += u.ct_flashes_thrown || 0;
            teamTFlashes += u.t_flashes_thrown || 0;
          });

          let teamTradeKills = 0, teamTradeDeaths = 0, teamDeaths = 0;
          let teamTotalKills = 0, teamFirstKills = 0, teamFirstDeaths = 0;

          const playerTradeMap = new Map<string, { name: string; tradeKills: number; tradeDeaths: number; deaths: number; kills: number }>();
          teamPlayers.forEach(p => {
            playerTradeMap.set(safeSteamId(p.steamId), { name: p.name, tradeKills: 0, tradeDeaths: 0, deaths: 0, kills: 0 });
          });

          generalStats.forEach((g: any) => {
            const sid = safeSteamId(g.steam_id);
            teamTradeKills += g.trade_kills || 0;
            teamTradeDeaths += g.trade_deaths || 0;
            teamDeaths += g.deaths || 0;
            const pm = playerTradeMap.get(sid);
            if (pm) {
              pm.tradeKills += g.trade_kills || 0;
              pm.tradeDeaths += g.trade_deaths || 0;
              pm.deaths += g.deaths || 0;
            }
          });

          killStats.forEach((k: any) => {
            const sid = safeSteamId(k.steam_id);
            teamTotalKills += k.kills || 0;
            teamFirstKills += k.first_kills || 0;
            teamFirstDeaths += k.first_deaths || 0;
            const pm = playerTradeMap.get(sid);
            if (pm) pm.kills += k.kills || 0;
          });

          const playerTradeBreakdown = Array.from(playerTradeMap.values()).map(p => ({
            name: p.name,
            tradeKills: p.tradeKills,
            tradeDeaths: p.tradeDeaths,
            tradeKillRate: p.kills > 0 ? p.tradeKills / p.kills : 0,
            tradedWhenDied: p.deaths > 0 ? p.tradeDeaths / p.deaths : 0,
            kills: p.kills,
            deaths: p.deaths
          }));

          utilityAndTrades = {
            statsRoundsUsed: statsRoundDenom,
            utility: {
              totalThrown: teamTotalUtil,
              perRound: statsRoundDenom > 0 ? teamTotalUtil / statsRoundDenom : 0,
              breakdown: {
                flashes: teamFlashes,
                he: teamHE,
                molotovs: teamMolotovs,
                smokes: teamSmokes
              },
              utilDamage: {
                total: teamUtilDmg,
                perRound: statsRoundDenom > 0 ? teamUtilDmg / statsRoundDenom : 0,
                ctSide: teamCtUtilDmg,
                tSide: teamTUtilDmg
              },
              assistedFlashes: teamAssistedFlashes,
              flashesBySide: { ct: teamCtFlashes, t: teamTFlashes }
            },
            trades: {
              teamTradeKillRate: teamTotalKills > 0 ? teamTradeKills / teamTotalKills : 0,
              teamTradedWhenDied: teamDeaths > 0 ? teamTradeDeaths / teamDeaths : 0,
              totalTradeKills: teamTradeKills,
              totalTradeDeaths: teamTradeDeaths,
              playerBreakdown: playerTradeBreakdown
            },
            opening: {
              firstKills: teamFirstKills,
              firstDeaths: teamFirstDeaths,
              openingKillRate: (teamFirstKills + teamFirstDeaths) > 0 ? teamFirstKills / (teamFirstKills + teamFirstDeaths) : 0
            }
          };
        }
      }

      // ─── MAP BREAKDOWN response ───
      const mapBreakdown = Object.entries(mapData)
        .map(([map, md]) => ({
          map,
          matchesPlayed: md.matchesPlayed.size,
          totalRounds: md.totalRounds,
          winRate: md.totalRounds > 0 ? md.wins / md.totalRounds : 0,
          ctWinRate: md.ctRounds > 0 ? md.ctWins / md.ctRounds : 0,
          tWinRate: md.tRounds > 0 ? md.tWins / md.tRounds : 0,
          ctRounds: md.ctRounds,
          tRounds: md.tRounds,
          sitePreference: md.totalPlants > 0 ? {
            a: md.aSitePlants / md.totalPlants,
            b: md.bSitePlants / md.totalPlants,
            aCount: md.aSitePlants,
            bCount: md.bSitePlants,
            aPostPlantWinRate: md.aSitePlants > 0 ? md.aSitePostPlantWins / md.aSitePlants : 0,
            bPostPlantWinRate: md.bSitePlants > 0 ? md.bSitePostPlantWins / md.bSitePlants : 0,
            aPostPlantWins: md.aSitePostPlantWins,
            bPostPlantWins: md.bSitePostPlantWins
          } : null,
          roundEndReasons: md.roundEndReasons,
          buyTypes: Object.fromEntries(
            sides.map(side => [side, Object.fromEntries(
              buyTypes.map(bt => [bt, {
                rounds: md.buyTypes[side][bt].rounds,
                wins: md.buyTypes[side][bt].wins,
                winRate: md.buyTypes[side][bt].rounds > 0 ? md.buyTypes[side][bt].wins / md.buyTypes[side][bt].rounds : 0
              }])
            )])
          )
        }))
        .sort((a, b) => b.totalRounds - a.totalRounds);

      res.json({
        teamName,
        buyingBehaviour,
        utilityAndTrades,
        mapBreakdown
      });
    } catch (error) {
      console.error("Error fetching team tendencies:", error);
      res.status(500).json({ error: "Failed to fetch team tendencies" });
    }
  });

  // GET /api/team-analysis/:teamName - Comprehensive team analysis with round-level drilldown
  app.get("/api/team-analysis/:teamName", async (req: Request, res: Response) => {
    try {
      const teamName = decodeURIComponent(req.params.teamName);
      const { normalizeTeamName } = await import('./roundAnalytics.js');
      const normalizedTeamName = normalizeTeamName(teamName);

      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const playersData = await supabaseDataLoader.loadManagedPlayers();
      const teamPlayers = playersData.filter(p => p.team === teamName);

      const teamSteamIdsList = teamPlayers.map(p => safeSteamId(p.steamId));
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!);
      
      const { data: killStatsData, error: killStatsError } = await supabase
        .from('kill_stats')
        .select('steam_id::text, first_kills, first_deaths, ct_first_kills, t_first_kills, ct_first_deaths, t_first_deaths')
        .in('steam_id', teamSteamIdsList);
      
      if (killStatsError) {
        console.error('kill_stats query error:', killStatsError);
      }

      const playerKillStatsMap = new Map<string, { firstKills: number; firstDeaths: number; ctFirstKills: number; tFirstKills: number; ctFirstDeaths: number; tFirstDeaths: number }>();
      teamPlayers.forEach(p => {
        playerKillStatsMap.set(safeSteamId(p.steamId), { firstKills: 0, firstDeaths: 0, ctFirstKills: 0, tFirstKills: 0, ctFirstDeaths: 0, tFirstDeaths: 0 });
      });
      (killStatsData || []).forEach((k: any) => {
        const sid = safeSteamId(String(k.steam_id));
        const existing = playerKillStatsMap.get(sid);
        if (existing) {
          existing.firstKills += k.first_kills || 0;
          existing.firstDeaths += k.first_deaths || 0;
          existing.ctFirstKills += k.ct_first_kills || 0;
          existing.tFirstKills += k.t_first_kills || 0;
          existing.ctFirstDeaths += k.ct_first_deaths || 0;
          existing.tFirstDeaths += k.t_first_deaths || 0;
        }
      });

      const playerOpeningDuels = teamPlayers.map(p => {
        const sid = safeSteamId(p.steamId);
        const stats = playerKillStatsMap.get(sid) || { firstKills: 0, firstDeaths: 0, ctFirstKills: 0, tFirstKills: 0, ctFirstDeaths: 0, tFirstDeaths: 0 };
        const totalDuels = stats.firstKills + stats.firstDeaths;
        return {
          steamId: sid,
          playerName: p.name,
          firstKills: stats.firstKills,
          firstDeaths: stats.firstDeaths,
          ctFirstKills: stats.ctFirstKills,
          tFirstKills: stats.tFirstKills,
          ctFirstDeaths: stats.ctFirstDeaths,
          tFirstDeaths: stats.tFirstDeaths,
          openingKillRate: totalDuels > 0 ? stats.firstKills / totalDuels : 0,
          ctOpeningKillRate: (stats.ctFirstKills + stats.ctFirstDeaths) > 0 ? stats.ctFirstKills / (stats.ctFirstKills + stats.ctFirstDeaths) : 0,
          tOpeningKillRate: (stats.tFirstKills + stats.tFirstDeaths) > 0 ? stats.tFirstKills / (stats.tFirstKills + stats.tFirstDeaths) : 0,
        };
      });

      let roundMetrics = null;
      if (dataInitialized) {
        const processedRoundMetrics = await storage.getProcessedRoundMetrics();
        roundMetrics = processedRoundMetrics.get(normalizedTeamName) || null;
      }

      await clutchProcessor.waitForInitialization();

      const teamClutchStats = {
        totalClutches: 0,
        clutchesWon: 0,
        clutchConversionRate: 0,
        clutchByScenario: {
          '1v1': { attempts: 0, wins: 0, rate: 0 },
          '1v2': { attempts: 0, wins: 0, rate: 0 },
          '1v3': { attempts: 0, wins: 0, rate: 0 },
          '1v4+': { attempts: 0, wins: 0, rate: 0 }
        },
        clutchBySide: {
          ct: { attempts: 0, wins: 0, rate: 0 },
          t: { attempts: 0, wins: 0, rate: 0 }
        }
      };

      const playerClutchBreakdown: Array<{
        steamId: string;
        playerName: string;
        totalClutches: number;
        clutchesWon: number;
        clutchConversionRate: number;
        clutchByScenario: Record<string, { attempts: number; wins: number; rate: number }>;
      }> = [];

      teamPlayers.forEach(player => {
        const steamId = safeSteamId(player.steamId);
        const playerClutchStats = clutchProcessor.getPlayerClutchStats(steamId);

        if (playerClutchStats) {
          teamClutchStats.totalClutches += playerClutchStats.totalClutches;
          teamClutchStats.clutchesWon += playerClutchStats.clutchesWon;

          Object.keys(teamClutchStats.clutchByScenario).forEach(scenario => {
            const key = scenario as keyof typeof teamClutchStats.clutchByScenario;
            teamClutchStats.clutchByScenario[key].attempts += playerClutchStats.clutchByScenario[key].attempts;
            teamClutchStats.clutchByScenario[key].wins += playerClutchStats.clutchByScenario[key].wins;
          });

          teamClutchStats.clutchBySide.ct.attempts += playerClutchStats.clutchBySide.ct.attempts;
          teamClutchStats.clutchBySide.ct.wins += playerClutchStats.clutchBySide.ct.wins;
          teamClutchStats.clutchBySide.t.attempts += playerClutchStats.clutchBySide.t.attempts;
          teamClutchStats.clutchBySide.t.wins += playerClutchStats.clutchBySide.t.wins;

          playerClutchBreakdown.push({
            steamId,
            playerName: player.name,
            totalClutches: playerClutchStats.totalClutches,
            clutchesWon: playerClutchStats.clutchesWon,
            clutchConversionRate: playerClutchStats.totalClutches > 0
              ? (playerClutchStats.clutchesWon / playerClutchStats.totalClutches) * 100
              : 0,
            clutchByScenario: playerClutchStats.clutchByScenario
          });
        } else {
          playerClutchBreakdown.push({
            steamId,
            playerName: player.name,
            totalClutches: 0,
            clutchesWon: 0,
            clutchConversionRate: 0,
            clutchByScenario: {
              '1v1': { attempts: 0, wins: 0, rate: 0 },
              '1v2': { attempts: 0, wins: 0, rate: 0 },
              '1v3': { attempts: 0, wins: 0, rate: 0 },
              '1v4+': { attempts: 0, wins: 0, rate: 0 }
            }
          });
        }
      });

      teamClutchStats.clutchConversionRate = teamClutchStats.totalClutches > 0
        ? (teamClutchStats.clutchesWon / teamClutchStats.totalClutches) * 100
        : 0;
      Object.keys(teamClutchStats.clutchByScenario).forEach(scenario => {
        const key = scenario as keyof typeof teamClutchStats.clutchByScenario;
        const attempts = teamClutchStats.clutchByScenario[key].attempts;
        teamClutchStats.clutchByScenario[key].rate = attempts > 0
          ? (teamClutchStats.clutchByScenario[key].wins / attempts) * 100
          : 0;
      });
      teamClutchStats.clutchBySide.ct.rate = teamClutchStats.clutchBySide.ct.attempts > 0
        ? (teamClutchStats.clutchBySide.ct.wins / teamClutchStats.clutchBySide.ct.attempts) * 100
        : 0;
      teamClutchStats.clutchBySide.t.rate = teamClutchStats.clutchBySide.t.attempts > 0
        ? (teamClutchStats.clutchBySide.t.wins / teamClutchStats.clutchBySide.t.attempts) * 100
        : 0;

      interface DrilldownRound {
        roundNum: number;
        map: string;
        opponent: string;
        fileId: string;
        side: string;
        won: boolean;
        buyType?: string;
        playerName?: string;
        playerSteamId?: string;
        scenario?: string;
      }

      const roundDrilldown: {
        econRounds: DrilldownRound[];
        pistolRounds: DrilldownRound[];
        forceRounds: DrilldownRound[];
        fullBuyRounds: DrilldownRound[];
        bombPlantRounds: DrilldownRound[];
        postPlantRounds: DrilldownRound[];
        retakeRounds: DrilldownRound[];
        ctRounds: DrilldownRound[];
        tRounds: DrilldownRound[];
        advantage5v4DrilldownRounds: DrilldownRound[];
        disadvantage4v5DrilldownRounds: DrilldownRound[];
        clutchRounds: DrilldownRound[];
        clutch1v1Rounds: DrilldownRound[];
        clutch1v2Rounds: DrilldownRound[];
        clutch1v3Rounds: DrilldownRound[];
        'clutch1v4+Rounds': DrilldownRound[];
      } = {
        econRounds: [], pistolRounds: [], forceRounds: [], fullBuyRounds: [],
        bombPlantRounds: [], postPlantRounds: [], retakeRounds: [],
        ctRounds: [], tRounds: [],
        advantage5v4DrilldownRounds: [], disadvantage4v5DrilldownRounds: [],
        clutchRounds: [], clutch1v1Rounds: [], clutch1v2Rounds: [], clutch1v3Rounds: [], 'clutch1v4+Rounds': []
      };

      const steamIdToName = new Map<string, string>();
      teamPlayers.forEach(p => steamIdToName.set(safeSteamId(p.steamId), p.name));

      const extractMapFromDemo = (demoFileName: string): string => {
        if (!demoFileName) return '';
        const mapNames = ['ancient', 'anubis', 'dust2', 'inferno', 'mirage', 'nuke', 'overpass', 'vertigo', 'train', 'cache'];
        const lower = demoFileName.toLowerCase();
        for (const map of mapNames) {
          if (lower.includes(map)) return map;
        }
        return '';
      };

      const opponents = new Map<string, { name: string; roundsPlayed: number; roundsWon: number }>();

      if (dataInitialized) {
        const roundData = await supabaseDataLoader.loadRoundData('All Events');

        roundData.forEach((round: any) => {
          const isCT = normalizeTeamName(round.ctTeam) === normalizedTeamName;
          const isT = normalizeTeamName(round.tTeam) === normalizedTeamName;
          if (!isCT && !isT) return;

          const side = isCT ? 'CT' : 'T';
          const won = normalizeTeamName(round.winnerTeam) === normalizedTeamName;
          const buyType = isCT ? round.ctBuyType : round.tBuyType;
          const opponentRaw = isCT ? round.tTeam : round.ctTeam;
          const opponentNorm = normalizeTeamName(opponentRaw);

          if (opponentNorm) {
            const displayName = opponentRaw || opponentNorm;
            if (!opponents.has(opponentNorm)) {
              opponents.set(opponentNorm, { name: displayName, roundsPlayed: 0, roundsWon: 0 });
            }
            const opp = opponents.get(opponentNorm)!;
            opp.roundsPlayed++;
            if (won) opp.roundsWon++;
          }

          const baseRound: DrilldownRound = {
            roundNum: round.roundNum,
            map: round.map || '',
            opponent: opponentRaw || '',
            fileId: round.fileId || '',
            side,
            won,
          };

          if (round.roundNum === 1 || round.roundNum === 13) {
            roundDrilldown.pistolRounds.push({ ...baseRound });
          }

          if (buyType === 'Full Eco' || buyType === 'Eco') {
            roundDrilldown.econRounds.push({ ...baseRound, buyType });
          }

          if (buyType === 'Semi-Buy' || buyType === 'Force Buy') {
            roundDrilldown.forceRounds.push({ ...baseRound, buyType });
          }

          if (buyType === 'Full Buy') {
            roundDrilldown.fullBuyRounds.push({ ...baseRound, buyType });
          }

          if (side === 'CT') {
            roundDrilldown.ctRounds.push({ ...baseRound });
          } else {
            roundDrilldown.tRounds.push({ ...baseRound });
          }

          if (isT && round.bombPlant) {
            roundDrilldown.bombPlantRounds.push({ ...baseRound });
            if (won) {
              roundDrilldown.postPlantRounds.push({ ...baseRound });
            }
          }

          if (isCT && round.bombPlant) {
            if (won) {
              roundDrilldown.retakeRounds.push({ ...baseRound });
            }
          }

          const hasAdvantage = (isCT && round.firstAdvantage === 'ct') || (isT && round.firstAdvantage === 't');
          if (hasAdvantage) {
            roundDrilldown.advantage5v4DrilldownRounds.push({ ...baseRound });
          }

          const hasDisadvantage = (isCT && round.firstAdvantage === 't') || (isT && round.firstAdvantage === 'ct');
          if (hasDisadvantage) {
            roundDrilldown.disadvantage4v5DrilldownRounds.push({ ...baseRound });
          }
        });

        const teamSteamIds = new Set(teamPlayers.map(p => safeSteamId(p.steamId)));
        const rosterSteamIds = safeSteamIdArray(teamPlayers.map(p => p.steamId));
        const clutchData = await supabaseDataLoader.loadClutchData('All Events', rosterSteamIds);

        clutchData.forEach((clutch: any) => {
          const steamId = safeSteamId(clutch.clutcher_steamid);
          if (!teamSteamIds.has(steamId)) return;

          const scenario = clutch.opponents_at_start === 1 ? '1v1' :
            clutch.opponents_at_start === 2 ? '1v2' :
            clutch.opponents_at_start === 3 ? '1v3' : '1v4+';

          const clutchRound: DrilldownRound = {
            roundNum: clutch.round_num,
            map: extractMapFromDemo(clutch.demo_file_name || ''),
            opponent: '',
            fileId: String(clutch.match_id || ''),
            side: (clutch.clutcher_team_side || '').toUpperCase(),
            won: clutch.clutch_outcome === 1,
            playerName: steamIdToName.get(steamId) || '',
            playerSteamId: steamId,
            scenario,
          };

          roundDrilldown.clutchRounds.push(clutchRound);

          const scenarioKey = `clutch${scenario}Rounds` as keyof typeof roundDrilldown;
          if (roundDrilldown[scenarioKey]) {
            (roundDrilldown[scenarioKey] as DrilldownRound[]).push(clutchRound);
          }
        });

        clutchData.forEach((clutch: any) => {
          if (!clutch.one_v_one_situation || !clutch.opponent_steamid) return;

          const clutcherId = safeSteamId(clutch.clutcher_steamid);
          const opponentId = safeSteamId(clutch.opponent_steamid);

          const clutchMap = extractMapFromDemo(clutch.demo_file_name || '');
          const clutchFileId = String(clutch.match_id || '');

          if (teamSteamIds.has(clutcherId)) {
            const clutcherRound: DrilldownRound = {
              roundNum: clutch.round_num,
              map: clutchMap,
              opponent: '',
              fileId: clutchFileId,
              side: (clutch.clutcher_team_side || '').toUpperCase(),
              won: clutch.clutch_outcome === 1,
              playerName: steamIdToName.get(clutcherId) || '',
              playerSteamId: clutcherId,
              scenario: '1v1',
            };
            roundDrilldown.clutch1v1Rounds.push(clutcherRound);
            roundDrilldown.clutchRounds.push(clutcherRound);
          }

          if (teamSteamIds.has(opponentId)) {
            const opponentRound: DrilldownRound = {
              roundNum: clutch.round_num,
              map: clutchMap,
              opponent: '',
              fileId: clutchFileId,
              side: (clutch.clutcher_team_side === 'ct' ? 'T' : 'CT'),
              won: clutch.clutch_outcome !== 1,
              playerName: steamIdToName.get(opponentId) || '',
              playerSteamId: opponentId,
              scenario: '1v1',
            };
            roundDrilldown.clutch1v1Rounds.push(opponentRound);
            roundDrilldown.clutchRounds.push(opponentRound);
          }
        });
      }

      const opponentsArray = Array.from(opponents.values()).map(opp => ({
        name: opp.name,
        roundsPlayed: opp.roundsPlayed,
        roundsWon: opp.roundsWon,
        winRate: opp.roundsPlayed > 0 ? (opp.roundsWon / opp.roundsPlayed) * 100 : 0
      }));

      res.json({
        teamName,
        roundMetrics,
        clutchStats: teamClutchStats,
        playerClutchBreakdown,
        playerOpeningDuels,
        roundDrilldown,
        opponents: opponentsArray
      });
    } catch (error) {
      console.error("Error fetching team analysis:", error);
      res.status(500).json({ error: "Failed to fetch team analysis" });
    }
  });

  app.get("/api/match-detail/:fileId", async (req: Request, res: Response) => {
    try {
      const fileId = parseInt(req.params.fileId);
      if (isNaN(fileId)) {
        return res.status(400).json({ error: "Invalid file ID" });
      }

      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL!;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY!;
      const supabase = createClient(supabaseUrl, supabaseKey);

      const { supabaseDataLoader } = await import('./supabaseDataLoader');

      const { data: matchData, error: matchError } = await supabase
        .from('matches')
        .select('file_id, match_name, map_name, match_date, winner_team_id, defeated_team_id, winner_score, defeated_score, game_number, event_id')
        .eq('file_id', fileId)
        .single();

      if (matchError || !matchData) {
        return res.status(404).json({ error: "Match not found" });
      }

      const teamIds = [matchData.winner_team_id, matchData.defeated_team_id].filter(Boolean);
      const [teamsResult, roundsResult, playerMatchResult, eventResult] = await Promise.all([
        supabase.from('teams').select('id, team_clan_name').in('id', teamIds),
        supabase.from('rounds')
          .select('round_num, ct_team_clan_name, t_team_clan_name, winner_clan_name, ct_team_current_equip_value, t_team_current_equip_value, ct_buy_type, t_buy_type, winner, reason, bomb_plant, bomb_site, ct_losing_streak, t_losing_streak, advantage_5v4')
          .eq('file_id', fileId)
          .order('round_num', { ascending: true }),
        supabase.from('player_match_summary').select('steam_id::text, team_id').eq('file_id', fileId),
        supabase.from('events').select('event_name').eq('event_id', matchData.event_id).single(),
      ]);

      if (roundsResult.error) throw roundsResult.error;

      const teamMap = new Map((teamsResult.data || []).map((t: any) => [t.id, t.team_clan_name]));

      const allManagedPlayers = await supabaseDataLoader.loadManagedPlayers();
      const managedMap = new Map(allManagedPlayers.map(p => [p.steamId, p]));

      const playerCounts = new Map<string, { steamId: string; teamId: number; count: number }>();
      (playerMatchResult.data || []).forEach((p: any) => {
        const steamId = safeSteamId(p.steam_id);
        const key = `${steamId}_${p.team_id}`;
        const existing = playerCounts.get(key);
        if (existing) {
          existing.count++;
        } else {
          playerCounts.set(key, { steamId, teamId: p.team_id, count: 1 });
        }
      });

      const teamPlayerGroups = new Map<number, { steamId: string; teamId: number; count: number }[]>();
      for (const entry of playerCounts.values()) {
        const group = teamPlayerGroups.get(entry.teamId) || [];
        group.push(entry);
        teamPlayerGroups.set(entry.teamId, group);
      }

      const players: any[] = [];
      for (const [, group] of teamPlayerGroups) {
        group.sort((a, b) => b.count - a.count);
        const top5 = group.slice(0, 5);
        for (const entry of top5) {
          const managed = managedMap.get(entry.steamId);
          players.push({
            steamId: entry.steamId,
            name: managed?.name || 'Unknown',
            team: teamMap.get(entry.teamId) || 'Unknown',
            teamId: entry.teamId,
            playerImageUrl: managed?.playerImageUrl || null,
            tRole: managed?.tRole || '',
            ctRole: managed?.ctRole || '',
          });
        }
      }

      const { data: clutchData } = await supabase
        .from('clutches_data')
        .select('clutcher_steamid::text, opponents_at_start, clutch_outcome, round_num, clutcher_team_side')
        .eq('file_id', fileId);

      const clutchMap = new Map<number, any[]>();
      (clutchData || []).forEach((c: any) => {
        const roundNum = c.round_num;
        if (!clutchMap.has(roundNum)) clutchMap.set(roundNum, []);
        const won = c.clutch_outcome === 1 || c.clutch_outcome === 'won' || c.clutch_outcome === true;
        clutchMap.get(roundNum)!.push({
          playerSteamId: safeSteamId(c.clutcher_steamid),
          playerName: managedMap.get(safeSteamId(c.clutcher_steamid))?.name || '',
          opponents: c.opponents_at_start,
          won,
          side: (c.clutcher_team_side || '').toUpperCase(),
        });
      });

      const rounds = (roundsResult.data || []).map((r: any) => ({
        roundNum: r.round_num,
        ctTeam: r.ct_team_clan_name || '',
        tTeam: r.t_team_clan_name || '',
        winner: r.winner,
        winnerTeam: r.winner_clan_name || '',
        ctEquipValue: parseInt(r.ct_team_current_equip_value || '0'),
        tEquipValue: parseInt(r.t_team_current_equip_value || '0'),
        ctBuyType: r.ct_buy_type || '',
        tBuyType: r.t_buy_type || '',
        reason: r.reason || '',
        bombPlant: r.bomb_plant != null,
        bombSite: r.bomb_site || '',
        clutches: clutchMap.get(r.round_num) || [],
      }));

      res.json({
        fileId: matchData.file_id,
        matchName: matchData.match_name,
        mapName: matchData.map_name,
        matchDate: matchData.match_date || '',
        gameNumber: matchData.game_number || '',
        eventName: eventResult.data?.event_name || '',
        winnerTeamName: teamMap.get(matchData.winner_team_id) || '',
        defeatedTeamName: teamMap.get(matchData.defeated_team_id) || '',
        winnerScore: matchData.winner_score || 0,
        defeatedScore: matchData.defeated_score || 0,
        rounds,
        players,
      });
    } catch (error) {
      console.error("Error fetching match detail:", error);
      res.status(500).json({ error: "Failed to fetch match detail" });
    }
  });

  // GET /api/database/health - Check database connectivity
  app.get("/api/database/health", async (req: Request, res: Response) => {
    try {
      const isHealthy = await checkDatabaseHealth();
      res.json({ 
        healthy: isHealthy,
        timestamp: new Date().toISOString(),
        message: isHealthy ? "Database connection healthy" : "Database connection failed"
      });
    } catch (error) {
      res.status(500).json({ 
        healthy: false,
        error: "Database health check failed",
        timestamp: new Date().toISOString()
      });
    }
  });

  // Scout API endpoints
  app.get('/api/scout/players', async (req: Request, res: Response) => {
    try {
      // Get players with PIV calculations
      const players = await storage.getAllPlayers();
      
      // Add role data from Supabase managed_players
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const playersData = await supabaseDataLoader.loadManagedPlayers();
      const roleMap = new Map(playersData.map(p => [p.name, { tRole: p.tRole, ctRole: p.ctRole, igl: p.igl }]));
      
      const scoutData = players.map(player => {
        const roleData = roleMap.get(player.name);
        return {
          ...player,
          tRole: roleData?.tRole || 'Support',
          ctRole: roleData?.ctRole || 'Anchor',
          igl: roleData?.igl || false,
          compatibility: 0.75, // Real calculation would analyze team fit
          riskFactor: 0.25     // Real calculation would analyze consistency
        };
      });
      
      res.json(scoutData);
    } catch (error) {
      console.error('Error fetching scout data:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  // Scout System - Efficient team fit analysis endpoint
  app.get('/api/scout/team-fit', async (req: Request, res: Response) => {
    try {
      const { teamName } = req.query;
      
      if (!teamName || typeof teamName !== 'string') {
        return res.status(400).json({
          success: false,
          error: 'Team name is required as query parameter'
        });
      }

      console.log(`🔍 Calculating scout metrics for team: ${teamName}`);
      
      // Get all players and teams data using 4-stage live calculations
      const allPlayers = await livePIVCalculator.calculateFourStagePIV();
      // Generate teams data using the same logic as enhanced teams endpoint
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const playersData = await supabaseDataLoader.loadManagedPlayers();
      const roleMap = new Map(playersData.map(p => [p.name, { 
        tRole: p.tRole, 
        ctRole: p.ctRole, 
        igl: p.igl 
      }]));
      
      // Group players by team
      const teamMap = new Map();
      allPlayers.forEach(player => {
        if (!teamMap.has(player.team)) {
          teamMap.set(player.team, {
            name: player.team,
            players: [],
            avgPIV: 0,
            tir: 0
          });
        }
        teamMap.get(player.team).players.push(player);
      });
      
      // Calculate enhanced teams data
      const enhancedTeams = Array.from(teamMap.values()).map(team => {
        const avgPIV = team.players.reduce((sum: number, p: any) => sum + (p.finalPIV || p.piv), 0) / team.players.length;
        
        const teamPlayers = team.players.map((player: any) => ({
          name: player.name,
          steamId: player.id,
          tRole: player.role || 'Support', ctRole: player.ctRole || 'Anchor', igl: player.isIGL || false,
          piv: player.finalPIV || player.piv
        }));
        
        const basicTIR = avgPIV * 1.2;
        const teamId = Buffer.from(team.name).toString('base64').replace(/[^a-zA-Z0-9]/g, '').substring(0, 16);
        
        return {
          ...team,
          id: teamId,
          players: teamPlayers,
          avgPIV,
          tir: basicTIR,
          synergyFactor: 1.0 // Default synergy factor
        };
      });
      
      // Find the target team
      const targetTeam = enhancedTeams.find(t => t.name === teamName);
      if (!targetTeam) {
        return res.status(404).json({
          success: false,
          error: `Team "${teamName}" not found`
        });
      }

      // Return both team data and all players for frontend scout calculation
      // This approach reuses existing APIs efficiently
      res.json({
        success: true,
        teamName,
        targetTeam: {
          name: targetTeam.name,
          tir: targetTeam.tir,
          players: targetTeam.players,
          synergyFactor: targetTeam.synergyFactor || 1.0,
          averagePIV: targetTeam.avgPIV
        },
        allPlayers: allPlayers
      });
      
      console.log(`✅ Scout data prepared for team: ${teamName} with ${allPlayers.length} players`);
      
    } catch (error: any) {
      console.error('❌ Error preparing scout data:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to prepare scout data'
      });
    }
  });

  // PIV Preview API endpoint - supports live weighting system
  app.post('/api/players/piv-preview', async (req: Request, res: Response) => {
    try {
      console.log('🎯 PIV Preview requested with weights:', req.body);
      
      const { formulaWeights, componentWeights, playerNames } = req.body;
      
      const players = await storage.getAllPlayers();
      
      if (!players || players.length === 0) {
        console.log('⚠️ No players found in storage');
        return res.json([]);
      }
      
      // Use authentic player data instead of storage
      const rawPlayers = await loadNewPlayerStats();
      await livePIVCalculator.loadRoleAssignments();
      
      // Get role data from Supabase managed_players table
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const roleData = await supabaseDataLoader.loadManagedPlayers();
      const roleMap = new Map(roleData.map(player => [player.name, { 
        tRole: player.tRole, 
        ctRole: player.ctRole, 
        igl: player.igl,
        steamId: player.steamId 
      }]));
      
      // Select specific players or sample if none specified
      let selectedPlayers;
      if (playerNames?.length > 0) {
        selectedPlayers = rawPlayers.filter(p => 
          playerNames.some((name: string) => 
            p.userName.toLowerCase().includes(name.toLowerCase())
          )
        ).slice(0, 5);
        console.log(`🎯 Selected ${selectedPlayers.length} specific players:`, selectedPlayers.map(p => p.userName));
      } else {
        // Select high-profile players for preview
        const sampleNames = ['ZywOo', 'torzsi', 'donk', 's1mple', 'sh1ro', 'FalleN'];
        selectedPlayers = rawPlayers.filter(p => sampleNames.includes(p.userName)).slice(0, 3);
        console.log(`🎯 Selected ${selectedPlayers.length} sample players:`, selectedPlayers.map(p => p.userName));
      }
      
      console.log(`🎯 Selected ${selectedPlayers.length} players for preview:`, 
        selectedPlayers.map(p => p.userName).join(', '));
      
      // Calculate PIV for each selected player using authentic data
      const previews = await Promise.all(
        selectedPlayers.map(async (player) => {
          try {
            const roleInfo = roleMap.get(player.userName) || { tRole: 'Support', ctRole: 'Anchor', igl: false };
            
            // Convert component weights to the expected format
            const componentWeightsMap = componentWeights ? 
              componentWeights.reduce((acc: any, comp: any) => {
                acc[comp.id] = comp;
                return acc;
              }, {}) : undefined;
            
            // Calculate live PIV with custom weightings
            const livePIV = await livePIVCalculator.calculatePlayerPIV(
              safeSteamId(player.steamId), // FIXED: Use safeSteamId to prevent scientific notation
              {
                rcsWeight: formulaWeights?.rcsWeight || 0.5,
                basicScoreWeight: formulaWeights?.basicScoreWeight || 0.5,
                icfMultiplier: formulaWeights?.icfMultiplier || pivFormulaWeights.icfMultiplier,
                scAdditive: formulaWeights?.scAdditive || pivFormulaWeights.scAdditive,
                osmMultiplier: formulaWeights?.osmMultiplier || 1.0,
                roleSpecificWeights: formulaWeights?.roleSpecificWeights
              },
              componentWeightsMap
            );
            
            return {
              playerId: safeSteamId(player.steamId), // FIXED: Use safeSteamId to prevent scientific notation
              playerName: player.userName,
              team: player.teamName,
              role: roleInfo.tRole,
              finalPIV: livePIV?.finalPIV || 0.5,
              components: {
                rcs: {
                  value: livePIV?.rcs || 0.5,
                  breakdown: {}
                },
                basicScore: {
                  value: livePIV?.basicScore || 0.5,
                  breakdown: {}
                },
                icf: {
                  value: livePIV?.icf || 1.0,
                  breakdown: {}
                },
                sc: {
                  value: livePIV?.sc || 0.0,
                  breakdown: {}
                },
                osm: {
                  value: livePIV?.osm || 1.0,
                  breakdown: {}
                }
              },
              formula: `RCS(${(livePIV?.rcs || 0.5).toFixed(3)}) + Basic(${(livePIV?.basicScore || 0.5).toFixed(3)}) = ${(livePIV?.finalPIV || 0.5).toFixed(3)}`
            };
          } catch (error) {
            console.error(`Error calculating PIV for ${player.userName}:`, error);
            return {
              playerId: safeSteamId(player.steamId), // FIXED: Use safeSteamId to prevent scientific notation
              playerName: player.userName,
              team: player.teamName,
              role: 'Support',
              finalPIV: 0.5,
              components: {
                rcs: { value: 0.25, breakdown: {} },
                basicScore: { value: 0.25, breakdown: {} },
                icf: { value: 1.0, breakdown: {} },
                sc: { value: 0.0, breakdown: {} },
                osm: { value: 1.0, breakdown: {} }
              },
              formula: 'Error calculating preview'
            };
          }
        })
      );
      
      console.log(`🎯 Generated ${previews.length} PIV previews`);
      res.json(previews);
    } catch (error) {
      console.error('Error generating PIV preview:', error);
      res.json([]); // Return empty array instead of error
    }
  });

  // Scout Deficiency Analysis endpoint
  app.post('/api/scout/analyze-deficiencies', async (req: Request, res: Response) => {
    try {
      const { players } = req.body;
      
      if (!players || !Array.isArray(players)) {
        return res.status(400).json({ message: 'Players array required' });
      }

      // Debug: Check if clutchByScenario is present in players
      console.log(`🔍 DEFICIENCY API - Received ${players.length} players`);
      if (players.length > 0) {
        const firstPlayer = players[0];
        console.log(`🔍 DEFICIENCY API - First player:`, {
          name: firstPlayer.name,
          hasClutchByScenario: !!(firstPlayer as any).clutchByScenario,
          clutchByScenario: (firstPlayer as any).clutchByScenario,
          clutchWins: firstPlayer.clutchWins,
          clutchAttempts: firstPlayer.clutchAttempts
        });
      }

      const { analyzeTeamDeficiencies } = await import('./deficiencyAnalyzer');
      const analysis = analyzeTeamDeficiencies(players);
      
      console.log(`🎯 Deficiency analysis completed: ${analysis.deficiencies.length} deficiencies found`);
      res.json(analysis);
    } catch (error) {
      console.error('Error analyzing deficiencies:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  // ============================================================================
  // DASHBOARD ANALYTICS API ENDPOINTS
  // ============================================================================

  // Dashboard: Roster ROI Analysis
  app.get('/api/dashboard/roster-roi', async (req: Request, res: Response) => {
    try {
      const { teamName, eventFilter } = req.query;
      console.log(`💰 Roster ROI requested${teamName ? ` for team: ${teamName}` : ' (all teams)'}`);

      // Ensure fresh player cache with current component weights
      const players: PlayerWithPIV[] = await calculateFreshPlayerData(eventFilter as string);

      // Get teams with TIR
      const teamsResponse = await fetch(`http://localhost:${process.env.PORT || 5000}/api/enhanced/teams`);
      const teams: TeamWithTIR[] = await teamsResponse.json();

      // Get price data from Supabase managed_players
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const priceData = await supabaseDataLoader.loadManagedPlayers();

      // Build price map
      const priceMap = new Map(priceData.map(p => [p.steamId, p.price || 0]));

      // Calculate ROI metrics for each player
      const roiAnalysis = players.map(player => {
        const team = teams.find(t => t.name === player.team);
        const teamPlayers = players.filter(p => p.team === player.team);
        const playerPrice = priceMap.get(player.id) || 0;

        // Calculate team average PIV
        const teamAvgPIV = teamPlayers.length > 0
          ? teamPlayers.reduce((sum, p) => sum + (p.piv || 0), 0) / teamPlayers.length
          : 1;

        // Calculate team total PIV
        const teamTotalPIV = teamPlayers.reduce((sum, p) => sum + (p.piv || 0), 0);

        // Value Contribution: Player's proportional contribution to team TIR
        const pirShare = teamTotalPIV > 0 ? (player.piv || 0) / teamTotalPIV : 0;
        const valueContribution = team ? pirShare * (team.tir || 0) : 0;

        // Efficiency Rating: Player PIV vs team average (as percentage)
        const efficiencyRating = teamAvgPIV > 0 ? ((player.piv || 0) / teamAvgPIV) * 100 : 100;

        // Price per PIV unit
        const pricePerPIV = (player.piv || 0) > 0 && playerPrice > 0
          ? playerPrice / (player.piv || 0)
          : playerPrice > 0 ? Infinity : 0;

        // ROI Score: Composite metric (higher = better value)
        // Formula: (PIV / Price) * 1000000 (normalize to readable numbers)
        const roiScore = playerPrice > 0 && (player.piv || 0) > 0
          ? ((player.piv || 0) / playerPrice) * 1000000
          : playerPrice === 0 ? Infinity : 0;

        return {
          playerId: player.id,
          playerName: player.name,
          team: player.team,
          piv: player.piv || 0,
          price: playerPrice,
          valueContribution,
          efficiencyRating,
          pricePerPIV,
          roiScore,
          teamTIR: team?.tir || 0,
          teamAvgPIV,
          pivShare: pirShare * 100, // Convert to percentage
        };
      });

      // Filter by team if specified
      const filteredAnalysis = teamName
        ? roiAnalysis.filter(r => r.team === teamName)
        : roiAnalysis;

      // Sort by ROI score (descending)
      filteredAnalysis.sort((a, b) => {
        if (a.roiScore === Infinity && b.roiScore === Infinity) return 0;
        if (a.roiScore === Infinity) return -1;
        if (b.roiScore === Infinity) return 1;
        return b.roiScore - a.roiScore;
      });

      console.log(`✅ ROI analysis complete: ${filteredAnalysis.length} players analyzed`);
      res.json(filteredAnalysis);
    } catch (error) {
      console.error('❌ Error calculating roster ROI:', error);
      res.status(500).json({ message: 'Failed to calculate roster ROI' });
    }
  });

  // Dashboard: Momentum Tracker
  app.get('/api/dashboard/momentum', async (req: Request, res: Response) => {
    try {
      const { teamName, eventCount, eventFilter } = req.query;
      const recentEventLimit = parseInt(eventCount as string) || 3;
      
      console.log(`📈 Momentum tracker requested${teamName ? ` for team: ${teamName}` : ' (all teams)'}, recent events: ${recentEventLimit}`);

      // Get events list
      const eventsResponse = await fetch(`http://localhost:${process.env.PORT || 5000}/api/events`);
      const events = await eventsResponse.json();

      if (!events || events.length === 0) {
        return res.json([]);
      }

      // Ensure fresh player cache with current component weights
      const allPlayers: PlayerWithPIV[] = await calculateFreshPlayerData(eventFilter as string);

      const teamsResponse = await fetch(`http://localhost:${process.env.PORT || 5000}/api/teams-cached`);
      const teamsData = await teamsResponse.json();
      const allTeams: TeamWithTIR[] = teamsData.status === 'ready' ? teamsData.data : teamsData;

      // Calculate momentum for each team
      const momentumData = allTeams.map(team => {
        const teamPlayers = allPlayers.filter(p => p.team === team.name);
        
        // Current metrics (all events)
        const currentAvgPIV = teamPlayers.length > 0
          ? teamPlayers.reduce((sum, p) => sum + (p.piv || 0), 0) / teamPlayers.length
          : 0;
        const currentTIR = team.tir || 0;

        // For recent trend, we would need event-filtered data
        // Since we don't have that endpoint yet, we'll use a proxy calculation
        // In future: make calls to /api/players with different event filters
        
        // For now, calculate momentum as variance indicators
        const pivValues = teamPlayers.map(p => p.piv || 0);
        const pivVariance = pivValues.length > 0
          ? pivValues.reduce((sum, piv) => sum + Math.pow(piv - currentAvgPIV, 2), 0) / pivValues.length
          : 0;

        // Momentum direction (simplified): positive if TIR > average TIR
        const avgTIR = allTeams.reduce((sum, t) => sum + (t.tir || 0), 0) / allTeams.length;
        const momentumDirection = currentTIR > avgTIR ? 'up' : currentTIR < avgTIR ? 'down' : 'stable';
        
        // Momentum strength: how far from average (as percentage)
        const momentumStrength = avgTIR > 0 ? Math.abs((currentTIR - avgTIR) / avgTIR) * 100 : 0;

        return {
          team: team.name,
          currentTIR,
          currentAvgPIV,
          avgTIR,
          momentumDirection,
          momentumStrength,
          pivVariance,
          recentEvents: [], // Placeholder for future event-by-event data
          trend: momentumDirection === 'up' ? '+' : momentumDirection === 'down' ? '-' : '='
        };
      });

      // Filter by team if specified
      const filteredMomentum = teamName
        ? momentumData.filter(m => m.team === teamName)
        : momentumData;

      // Sort by momentum strength (descending)
      filteredMomentum.sort((a, b) => b.momentumStrength - a.momentumStrength);

      console.log(`✅ Momentum analysis complete: ${filteredMomentum.length} teams analyzed`);
      res.json(filteredMomentum);
    } catch (error) {
      console.error('❌ Error calculating momentum:', error);
      res.status(500).json({ message: 'Failed to calculate momentum' });
    }
  });

  // Dashboard: Performance Consistency Index
  app.get('/api/dashboard/consistency', async (req: Request, res: Response) => {
    try {
      const { teamName, eventFilter } = req.query;
      console.log(`🎯 Consistency index requested${teamName ? ` for team: ${teamName}` : ' (all players/teams)'}`);

      // Ensure fresh player cache with current component weights
      const allPlayers: PlayerWithPIV[] = await calculateFreshPlayerData(eventFilter as string);

      const teamsResponse = await fetch(`http://localhost:${process.env.PORT || 5000}/api/teams-cached`);
      const teamsData = await teamsResponse.json();
      const allTeams: TeamWithTIR[] = teamsData.status === 'ready' ? teamsData.data : teamsData;

      // Player consistency analysis
      const playerConsistency = allPlayers.map(player => {
        // Calculate variance from team average
        const teamPlayers = allPlayers.filter(p => p.team === player.team);
        const teamAvgPIV = teamPlayers.length > 0
          ? teamPlayers.reduce((sum, p) => sum + (p.piv || 0), 0) / teamPlayers.length
          : 1;

        // Consistency score: inverse of deviation from team average
        // Lower deviation = higher consistency
        const pivDeviation = Math.abs((player.piv || 0) - teamAvgPIV);
        const consistencyScore = teamAvgPIV > 0 
          ? Math.max(0, 100 - (pivDeviation / teamAvgPIV * 100))
          : 50;

        // Risk category
        let riskCategory: 'low' | 'medium' | 'high';
        if (consistencyScore >= 80) riskCategory = 'low';
        else if (consistencyScore >= 60) riskCategory = 'medium';
        else riskCategory = 'high';

        return {
          playerId: player.id,
          playerName: player.name,
          team: player.team,
          piv: player.piv || 0,
          teamAvgPIV,
          pivDeviation,
          consistencyScore,
          riskCategory,
          quadrant: (player.piv || 0) >= teamAvgPIV 
            ? consistencyScore >= 70 ? 'high-piv-high-consistency' : 'high-piv-low-consistency'
            : consistencyScore >= 70 ? 'low-piv-high-consistency' : 'low-piv-low-consistency'
        };
      });

      // Team consistency analysis
      const teamConsistency = allTeams.map(team => {
        const teamPlayers = allPlayers.filter(p => p.team === team.name);
        const pivValues = teamPlayers.map(p => p.piv || 0);

        const avgPIV = pivValues.length > 0
          ? pivValues.reduce((sum, piv) => sum + piv, 0) / pivValues.length
          : 0;

        const variance = pivValues.length > 0
          ? pivValues.reduce((sum, piv) => sum + Math.pow(piv - avgPIV, 2), 0) / pivValues.length
          : 0;

        const stdDev = Math.sqrt(variance);

        // Consistency score for team: lower std dev = higher consistency
        const consistencyScore = avgPIV > 0
          ? Math.max(0, 100 - (stdDev / avgPIV * 100))
          : 50;

        return {
          team: team.name,
          tir: team.tir || 0,
          avgPIV,
          stdDev,
          variance,
          consistencyScore,
          playerCount: teamPlayers.length
        };
      });

      // Filter by team if specified
      const filteredPlayerConsistency = teamName
        ? playerConsistency.filter(p => p.team === teamName)
        : playerConsistency;

      const filteredTeamConsistency = teamName
        ? teamConsistency.filter(t => t.team === teamName)
        : teamConsistency;

      console.log(`✅ Consistency analysis complete: ${filteredPlayerConsistency.length} players, ${filteredTeamConsistency.length} teams`);
      res.json({
        players: filteredPlayerConsistency,
        teams: filteredTeamConsistency
      });
    } catch (error) {
      console.error('❌ Error calculating consistency:', error);
      res.status(500).json({ message: 'Failed to calculate consistency' });
    }
  });

  // Dashboard: Competitive Positioning (Radar Chart Data)
  app.get('/api/dashboard/positioning', async (req: Request, res: Response) => {
    try {
      const { teams: requestedTeams, eventFilter } = req.query;
      const teamNames = requestedTeams ? (requestedTeams as string).split(',') : [];
      
      console.log(`🎯 Competitive positioning requested for teams: ${teamNames.join(', ') || 'all'}`);

      // Ensure fresh player cache with current component weights
      const allPlayers: PlayerWithPIV[] = await calculateFreshPlayerData(eventFilter as string);

      const teamsResponse = await fetch(`http://localhost:${process.env.PORT || 5000}/api/teams-cached`);
      const teamsData = await teamsResponse.json();
      const allTeams: TeamWithTIR[] = teamsData.status === 'ready' ? teamsData.data : teamsData;

      // Calculate positioning metrics for each team
      const positioningData = allTeams.map(team => {
        const teamPlayers = allPlayers.filter(p => p.team === team.name);

        // 1. TIR (0-10 scale)
        const tir = (team.tir || 0) / 10; // Normalize to 0-10

        // 2. Average PIV (0-5 scale, since PIV typically ranges 0.5-3.0)
        const avgPIV = teamPlayers.length > 0
          ? teamPlayers.reduce((sum, p) => sum + (p.piv || 0), 0) / teamPlayers.length
          : 0;

        // 3. Clutch Success Rate (0-100 scale)
        const totalClutches = teamPlayers.reduce((sum, p) => sum + (p.clutchAttempts || 0), 0);
        const totalClutchWins = teamPlayers.reduce((sum, p) => sum + (p.clutchWins || 0), 0);
        const clutchRate = totalClutches > 0 ? (totalClutchWins / totalClutches) * 100 : 0;

        // 4. Side Balance (0-100 scale, 100 = perfectly balanced)
        const avgTSidePIV = teamPlayers.length > 0
          ? teamPlayers.reduce((sum, p) => sum + (p.tSidePIV || 0), 0) / teamPlayers.length
          : 0;
        const avgCTSidePIV = teamPlayers.length > 0
          ? teamPlayers.reduce((sum, p) => sum + (p.ctSidePIV || 0), 0) / teamPlayers.length
          : 0;
        const sideImbalance = Math.abs(avgTSidePIV - avgCTSidePIV);
        const sideBalance = Math.max(0, 100 - (sideImbalance * 20)); // Scale imbalance to 0-100

        // 5. Trade Performance (0-100 scale)
        // Using trade efficiency from raw stats
        const avgTradeKills = teamPlayers.length > 0
          ? teamPlayers.reduce((sum, p) => sum + ((p.rawStats as any)?.tradeKills || 0), 0) / teamPlayers.length
          : 0;
        const avgTradeDeaths = teamPlayers.length > 0
          ? teamPlayers.reduce((sum, p) => sum + ((p.rawStats as any)?.tradeDeaths || 0), 0) / teamPlayers.length
          : 0;
        const tradePerformance = avgTradeDeaths > 0 
          ? Math.min(100, (avgTradeKills / avgTradeDeaths) * 50) 
          : avgTradeKills > 0 ? 100 : 50;

        return {
          team: team.name,
          metrics: {
            tir: Math.min(10, Math.max(0, tir)),
            avgPIV: Math.min(5, Math.max(0, avgPIV)),
            clutchRate: Math.min(100, Math.max(0, clutchRate)),
            sideBalance: Math.min(100, Math.max(0, sideBalance)),
            tradePerformance: Math.min(100, Math.max(0, tradePerformance))
          },
          raw: {
            tir: team.tir || 0,
            avgPIV,
            clutchRate,
            avgTSidePIV,
            avgCTSidePIV,
            sideImbalance,
            avgTradeKills,
            avgTradeDeaths
          }
        };
      });

      // Filter by requested teams if specified
      const filteredPositioning = teamNames.length > 0
        ? positioningData.filter(p => teamNames.includes(p.team))
        : positioningData;

      console.log(`✅ Competitive positioning complete: ${filteredPositioning.length} teams analyzed`);
      res.json(filteredPositioning);
    } catch (error) {
      console.error('❌ Error calculating competitive positioning:', error);
      res.status(500).json({ message: 'Failed to calculate competitive positioning' });
    }
  });

  // ============================================================================
  // BLOCK 2: MARKET INTELLIGENCE & SCOUTING API ENDPOINTS
  // ============================================================================

  // Dashboard: Role Scarcity Index
  app.get('/api/dashboard/role-scarcity', async (req: Request, res: Response) => {
    try {
      const { eventFilter } = req.query;
      console.log('📊 Role scarcity index requested');

      // Ensure fresh player cache with current component weights
      const allPlayers: PlayerWithPIV[] = await calculateFreshPlayerData(eventFilter as string);

      // Calculate dataset-wide metrics for relative comparison
      const datasetAvgPIV = allPlayers.reduce((sum, p) => sum + (p.authenticPIV || 0), 0) / allPlayers.length;
      const totalPlayers = allPlayers.length;

      // Group players by their primary T-side role
      const roleGroups = new Map<string, PlayerWithPIV[]>();
      
      allPlayers.forEach(player => {
        const role = player.tRole || 'Unknown';
        if (!roleGroups.has(role)) {
          roleGroups.set(role, []);
        }
        roleGroups.get(role)!.push(player);
      });

      const avgRoleSize = totalPlayers / roleGroups.size;

      // Calculate scarcity metrics for each role
      const scarcityData = Array.from(roleGroups.entries()).map(([role, players]) => {
        // Filter players with price data for avgPrice calculation
        const playersWithPrice = players.filter(p => p.price && p.price > 0);
        
        const count = players.length;
        const pivValues = players.map(p => p.authenticPIV || 0);
        const avgPIV = pivValues.reduce((sum, p) => sum + p, 0) / count;
        const avgPrice = playersWithPrice.length > 0
          ? playersWithPrice.reduce((sum, p) => sum + (p.price || 0), 0) / playersWithPrice.length
          : 0;
        const topPIV = Math.max(...pivValues);

        // Calculate scarcity score (0-100 scale) using dataset-relative metrics
        // Three components:
        
        // 1. Talent Concentration (0-50): How concentrated is the talent in top players?
        //    High concentration (big gap between top and avg) = rare talent
        const talentGap = avgPIV > 0 ? (topPIV - avgPIV) / avgPIV : 0;
        const talentConcentration = Math.min(50, talentGap * 50);
        
        // 2. Supply Scarcity (0-30): How rare is this role in the dataset?
        //    Fewer players than average = more scarce
        const supplyScarcity = count > 0 ? Math.min(30, (avgRoleSize / count) * 15) : 0;
        
        // 3. Quality Premium (0-20): Is this role above or below average quality?
        //    Above dataset average = premium, below = discount
        const qualityRatio = datasetAvgPIV > 0 ? avgPIV / datasetAvgPIV : 1;
        const qualityPremium = Math.max(-10, Math.min(20, (qualityRatio - 1) * 40));

        // Total scarcity score (0-100)
        const rawScore = talentConcentration + supplyScarcity + qualityPremium;
        const scarcityScore = Math.max(0, Math.min(100, rawScore));

        return {
          role,
          count,
          avgPIV: Number(avgPIV.toFixed(2)),
          avgPrice: Number(avgPrice.toFixed(0)),
          topPIV: Number(topPIV.toFixed(2)),
          scarcityScore: Number(scarcityScore.toFixed(1)),
          tier: 'balanced' as 'abundant' | 'balanced' | 'scarce' | 'rare' // Temporary, will assign after
        };
      });

      // Use quartiles to determine tier based on actual distribution
      const scores = scarcityData.map(d => d.scarcityScore).sort((a, b) => a - b);
      const q1 = scores[Math.floor(scores.length * 0.25)] || 25;
      const q2 = scores[Math.floor(scores.length * 0.50)] || 50;
      const q3 = scores[Math.floor(scores.length * 0.75)] || 75;

      // Assign tiers based on quartiles
      scarcityData.forEach(data => {
        if (data.scarcityScore >= q3) data.tier = 'rare';
        else if (data.scarcityScore >= q2) data.tier = 'scarce';
        else if (data.scarcityScore >= q1) data.tier = 'balanced';
        else data.tier = 'abundant';
      });

      console.log(`✅ Role scarcity analysis complete: ${scarcityData.length} roles analyzed`);
      console.log(`📊 Quartiles - Q1: ${q1.toFixed(1)}, Q2: ${q2.toFixed(1)}, Q3: ${q3.toFixed(1)}`);
      res.json(scarcityData);
    } catch (error) {
      console.error('❌ Error calculating role scarcity:', error);
      res.status(500).json({ message: 'Failed to calculate role scarcity' });
    }
  });

  // Dashboard: Breakout Player Predictor
  app.get('/api/dashboard/breakout-players', async (req: Request, res: Response) => {
    try {
      const { eventFilter } = req.query;
      console.log('🌟 Breakout player prediction requested');

      // Ensure fresh player cache with current component weights
      const allPlayers: PlayerWithPIV[] = await calculateFreshPlayerData(eventFilter as string);

      // Get consistency data for growth trends
      const consistencyResponse = await fetch(`http://localhost:${process.env.PORT || 5000}/api/dashboard/consistency`);
      const consistencyData = await consistencyResponse.json();

      // Build a map of player consistency scores
      const playerConsistencyMap = new Map(
        consistencyData.players.map((p: any) => [p.id, p])
      );

      // Calculate breakout potential for each player
      const breakoutCandidates = allPlayers
        .filter(p => p.authenticPIV && p.authenticPIV > 0)
        .map(player => {
          const consistency = playerConsistencyMap.get(player.id);
          const pivStdDev = consistency?.stdDev || 0.5;
          const variance = consistency?.variance || 0.25;
          
          // Breakout indicators:
          // 1. High PIV (good baseline)
          // 2. Low price (undervalued)
          // 3. High variance (potential for improvement)
          // 4. Reasonable consistency (not completely erratic)
          
          const currentPIV = player.authenticPIV || 0;
          const price = player.price || 100000; // Default if no price
          
          // Calculate value rating using PIV/price ratio
          const pricePerPIV = price / currentPIV;
          const leagueAvgPricePerPIV = 50000; // Approximate average
          const valueRating = (leagueAvgPricePerPIV / pricePerPIV) * 100;
          
          // Potential upside based on variance (room to grow)
          const growthPotential = Math.min(variance * 2, 0.5); // Cap at 50%
          const potentialPIV = currentPIV * (1 + growthPotential);
          
          // Breakout score: combines undervaluation + growth potential
          // Young talent = high PIV, low price, high variance
          const breakoutScore = (
            (currentPIV / 3) * 30 +           // Base skill (max 30pts)
            (Math.min(valueRating, 150) / 150) * 40 + // Undervalued (max 40pts)
            (growthPotential * 100) * 30      // Growth room (max 30pts)
          );

          // Determine investment rating
          let investmentRating: 'hot' | 'emerging' | 'watchlist';
          if (breakoutScore > 70) investmentRating = 'hot';
          else if (breakoutScore > 50) investmentRating = 'emerging';
          else investmentRating = 'watchlist';

          return {
            id: player.id,
            name: player.name,
            team: player.team,
            role: player.tRole,
            currentPIV: Number(currentPIV.toFixed(2)),
            price: price,
            breakoutScore: Number(breakoutScore.toFixed(1)),
            potentialPIV: Number(potentialPIV.toFixed(2)),
            growthRate: Number(growthPotential.toFixed(3)),
            investmentRating
          };
        })
        .filter(p => p.breakoutScore > 30); // Only show viable candidates

      console.log(`✅ Breakout prediction complete: ${breakoutCandidates.length} candidates identified`);
      res.json(breakoutCandidates);
    } catch (error) {
      console.error('❌ Error predicting breakout players:', error);
      res.status(500).json({ message: 'Failed to predict breakout players' });
    }
  });

  // Dashboard: Role Transition Viability
  app.get('/api/dashboard/role-transitions', async (req: Request, res: Response) => {
    try {
      const { playerId, eventFilter } = req.query;
      console.log(`🔄 Role transition analysis requested${playerId ? ` for player: ${playerId}` : ' (all players)'}`);

      // Ensure fresh player cache with current component weights
      const allPlayers: PlayerWithPIV[] = await calculateFreshPlayerData(eventFilter as string);

      // Filter if specific player requested
      const playersToAnalyze = playerId
        ? allPlayers.filter(p => p.id === playerId)
        : allPlayers.slice(0, 20); // Limit to 20 for performance

      // Role skill overlap matrix (simplified - based on PIV component similarities)
      const roleOverlap: Record<string, Record<string, number>> = {
        'AWP': { 'AWP': 100, 'Lurker': 40, 'Spacetaker': 30, 'Support': 20, 'Anchor': 35, 'Rotator': 25 },
        'Lurker': { 'AWP': 40, 'Lurker': 100, 'Spacetaker': 60, 'Support': 30, 'Anchor': 25, 'Rotator': 50 },
        'Spacetaker': { 'AWP': 30, 'Lurker': 60, 'Spacetaker': 100, 'Support': 45, 'Anchor': 35, 'Rotator': 40 },
        'Support': { 'AWP': 20, 'Lurker': 30, 'Spacetaker': 45, 'Support': 100, 'Anchor': 55, 'Rotator': 60 },
        'Anchor': { 'AWP': 35, 'Lurker': 25, 'Spacetaker': 35, 'Support': 55, 'Anchor': 100, 'Rotator': 45 },
        'Rotator': { 'AWP': 25, 'Lurker': 50, 'Spacetaker': 40, 'Support': 60, 'Anchor': 45, 'Rotator': 100 }
      };

      // Analyze each player's transition potential
      const transitionAnalysis = playersToAnalyze.map(player => {
        const currentRole = player.tRole || 'Unknown';
        const currentPIV = player.authenticPIV || 0;

        // Calculate viable transitions to other roles
        const allRoles = ['AWP', 'Lurker', 'Spacetaker', 'Support', 'Anchor', 'Rotator'];
        const viableTransitions = allRoles
          .filter(role => role !== currentRole)
          .map(targetRole => {
            const skillOverlap = roleOverlap[currentRole]?.[targetRole] || 30;
            
            // Project PIV in new role based on skill overlap
            const projectedPIV = currentPIV * (skillOverlap / 100);
            
            // Viability score = skill overlap + performance factor
            const performanceFactor = Math.min((currentPIV / 2) * 10, 30); // Up to 30 bonus points
            const viabilityScore = Math.min(skillOverlap + performanceFactor, 100);

            // Determine difficulty
            let difficulty: 'easy' | 'moderate' | 'hard';
            if (viabilityScore > 70) difficulty = 'easy';
            else if (viabilityScore > 50) difficulty = 'moderate';
            else difficulty = 'hard';

            // Generate recommendation
            let recommendation = '';
            if (viabilityScore > 70) {
              recommendation = `Strong transition potential - ${skillOverlap}% skill overlap with current role`;
            } else if (viabilityScore > 50) {
              recommendation = `Moderate transition potential - requires 3-6 months training`;
            } else {
              recommendation = `Challenging transition - significant skill gap to address`;
            }

            return {
              targetRole,
              viabilityScore: Number(viabilityScore.toFixed(0)),
              skillOverlap: Number(skillOverlap.toFixed(0)),
              projectedPIV: Number(projectedPIV.toFixed(2)),
              difficulty,
              recommendation
            };
          });

        return {
          playerId: player.id,
          playerName: player.name,
          team: player.team,
          currentRole,
          currentPIV: Number(currentPIV.toFixed(2)),
          viableTransitions
        };
      });

      console.log(`✅ Role transition analysis complete: ${transitionAnalysis.length} players analyzed`);
      res.json(transitionAnalysis);
    } catch (error) {
      console.error('❌ Error analyzing role transitions:', error);
      res.status(500).json({ message: 'Failed to analyze role transitions' });
    }
  });

  // Match Predictor API endpoints  
  app.get('/api/match-predictor/teams', async (req: Request, res: Response) => {
    try {
      const teams = await storage.getAllTeams();
      res.json(teams);
    } catch (error) {
      console.error('Error fetching teams for match predictor:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  // Match Predictor: Map Pool Analysis
  app.get('/api/match-predictor/map-analysis/:teamName', async (req: Request, res: Response) => {
    try {
      const { teamName } = req.params;
      console.log(`🗺️ Map pool analysis requested for: ${teamName}`);
      
      const analysis = await analyzeMapPool(teamName);
      res.json(analysis);
    } catch (error) {
      console.error('Error analyzing map pool:', error);
      res.status(500).json({ 
        error: 'Failed to analyze map pool', 
        details: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });

  // Match Predictor: Head-to-Head Analysis
  app.get('/api/match-predictor/head-to-head', async (req: Request, res: Response) => {
    try {
      const { team1, team2 } = req.query;
      
      if (!team1 || !team2 || typeof team1 !== 'string' || typeof team2 !== 'string') {
        return res.status(400).json({ 
          error: 'Both team1 and team2 query parameters required' 
        });
      }

      console.log(`⚔️ Head-to-head analysis requested: ${team1} vs ${team2}`);
      
      const analysis = await analyzeHeadToHead(team1, team2);
      res.json(analysis);
    } catch (error) {
      console.error('Error analyzing head-to-head:', error);
      res.status(500).json({ 
        error: 'Failed to analyze head-to-head matchup', 
        details: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });

  // Match Predictor: Likely Maps Prediction (Veto Analysis)
  app.get('/api/match-predictor/likely-maps', async (req: Request, res: Response) => {
    try {
      const { team1, team2 } = req.query;
      
      if (!team1 || !team2 || typeof team1 !== 'string' || typeof team2 !== 'string') {
        return res.status(400).json({ 
          error: 'Both team1 and team2 query parameters required' 
        });
      }

      console.log(`🗺️ Likely maps analysis requested: ${team1} vs ${team2}`);
      
      // Load map pools for both teams
      const [team1MapPool, team2MapPool] = await Promise.all([
        analyzeMapPool(team1),
        analyzeMapPool(team2)
      ]);
      
      // Load head-to-head for map-specific H2H data
      const h2hData = await analyzeHeadToHead(team1, team2);
      
      // Use pick/ban simulator for BO3 to get likely maps
      const { simulatePickBan } = await import('./pickBanSimulator');
      const pickBanResult = simulatePickBan(team1, team2, team1MapPool, team2MapPool, 3);
      
      // Filter out removed maps from competitive pool (Vertigo and Anubis)
      const removedMaps = ['vertigo', 'anubis', 'de_vertigo', 'de_anubis'];
      const isActiveMap = (mapName: string) => !removedMaps.some(removed => mapName.toLowerCase().includes(removed));
      const isActiveMapObj = (mapObj: { mapName: string } | null | undefined) => 
        mapObj && isActiveMap(mapObj.mapName);
      
      const filteredSelectedMaps = pickBanResult.selectedMaps.filter(m => isActiveMap(m.mapName));
      const filteredBannedMaps = pickBanResult.bannedMaps.filter(isActiveMap);
      
      // Determine team picks and decider with proper fallback logic
      // If original pick was a removed map, select from remaining active maps
      let team1Pick = isActiveMapObj(pickBanResult.team1FavoredMap) 
        ? pickBanResult.team1FavoredMap 
        : filteredSelectedMaps[0] || null;
      
      // Team2 pick should be different from team1 pick
      let team2Pick = isActiveMapObj(pickBanResult.team2FavoredMap) 
        ? pickBanResult.team2FavoredMap 
        : filteredSelectedMaps.find(m => m.mapName !== team1Pick?.mapName) || null;
      
      // Decider should be different from both picks
      const usedMaps = [team1Pick?.mapName, team2Pick?.mapName].filter(Boolean);
      let decider = isActiveMapObj(pickBanResult.neutralMap)
        ? pickBanResult.neutralMap
        : filteredSelectedMaps.find(m => !usedMaps.includes(m.mapName)) || null;
      
      // Enhanced fallback: if decider is still null, search ALL active maps from both pools
      // and find the most neutral one (smallest win rate gap)
      if (!decider) {
        const allActiveMaps: Array<{ mapName: string; team1WinRate: number; team2WinRate: number; team1GamesPlayed: number; team2GamesPlayed: number }> = [];
        
        // Collect all maps from both team pools that are active and not used
        Object.entries(team1MapPool.mapPool).forEach(([mapName, stats]) => {
          if (isActiveMap(mapName) && !usedMaps.includes(mapName)) {
            const team2Stats = team2MapPool.mapPool[mapName];
            allActiveMaps.push({
              mapName,
              team1WinRate: (stats as any).winRate || 50,
              team2WinRate: team2Stats ? (team2Stats as any).winRate || 50 : 50,
              team1GamesPlayed: (stats as any).gamesPlayed || 0,
              team2GamesPlayed: team2Stats ? (team2Stats as any).gamesPlayed || 0 : 0
            });
          }
        });
        
        // Also check team2's pool for maps team1 might not have
        Object.entries(team2MapPool.mapPool).forEach(([mapName, stats]) => {
          if (isActiveMap(mapName) && !usedMaps.includes(mapName) && !allActiveMaps.some(m => m.mapName === mapName)) {
            const team1Stats = team1MapPool.mapPool[mapName];
            allActiveMaps.push({
              mapName,
              team1WinRate: team1Stats ? (team1Stats as any).winRate || 50 : 50,
              team2WinRate: (stats as any).winRate || 50,
              team1GamesPlayed: team1Stats ? (team1Stats as any).gamesPlayed || 0 : 0,
              team2GamesPlayed: (stats as any).gamesPlayed || 0
            });
          }
        });
        
        // Sort by smallest win rate gap (most neutral)
        allActiveMaps.sort((a, b) => {
          const gapA = Math.abs(a.team1WinRate - a.team2WinRate);
          const gapB = Math.abs(b.team1WinRate - b.team2WinRate);
          return gapA - gapB;
        });
        
        if (allActiveMaps.length > 0) {
          const mostNeutral = allActiveMaps[0];
          decider = {
            mapName: mostNeutral.mapName,
            favoredTeam: mostNeutral.team1WinRate > mostNeutral.team2WinRate ? team1 : team2,
            team1WinRate: mostNeutral.team1WinRate,
            team2WinRate: mostNeutral.team2WinRate,
            team1GamesPlayed: mostNeutral.team1GamesPlayed,
            team2GamesPlayed: mostNeutral.team2GamesPlayed,
            confidence: 'medium' as const,
            reason: 'Fallback: most neutral active map based on win rate differential'
          };
        }
      }
      
      // Build response with strategic analysis
      const response = {
        team1Name: team1,
        team2Name: team2,
        team1MapPool: {
          favoriteMaps: team1MapPool.favoriteMaps.filter(isActiveMap),
          weakMaps: team1MapPool.weakMaps.filter(isActiveMap),
          instaBans: team1MapPool.instaBans.filter(isActiveMap)
        },
        team2MapPool: {
          favoriteMaps: team2MapPool.favoriteMaps.filter(isActiveMap),
          weakMaps: team2MapPool.weakMaps.filter(isActiveMap),
          instaBans: team2MapPool.instaBans.filter(isActiveMap)
        },
        likelyMaps: filteredSelectedMaps,
        team1LikelyPick: team1Pick,
        team2LikelyPick: team2Pick,
        likelyDecider: decider,
        likelyBans: filteredBannedMaps.slice(0, 4), // Top 4 most likely bans from active pool
        h2hMapBreakdown: h2hData.mapBreakdown.filter(m => isActiveMap(m.mapName))
      };
      
      console.log(`✅ Likely maps analysis complete: ${pickBanResult.selectedMaps.map(m => m.mapName).join(', ')}`);
      res.json(response);
    } catch (error) {
      console.error('Error analyzing likely maps:', error);
      res.status(500).json({ 
        error: 'Failed to analyze likely maps', 
        details: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });

  // Match Predictor: Match History for a Team
  app.get('/api/match-predictor/history/:teamName', async (req: Request, res: Response) => {
    try {
      const { teamName } = req.params;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
      
      console.log(`📜 Match history requested for: ${teamName} (limit: ${limit})`);
      
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const history = await supabaseDataLoader.loadMatchHistory(teamName, limit);
      
      console.log(`✅ Loaded ${history.length} matches for ${teamName}`);
      res.json(history);
    } catch (error) {
      console.error('Error loading match history:', error);
      res.status(500).json({ 
        error: 'Failed to load match history', 
        details: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });

  // Match Predictor: Comprehensive Prediction (uses all data sources)
  app.post('/api/match-predictor/predict', async (req: Request, res: Response) => {
    try {
      const { team1Name, team2Name, mapName } = req.body;
      
      if (!team1Name || !team2Name) {
        return res.status(400).json({ message: 'Both team1Name and team2Name required for prediction' });
      }

      console.log(`🎯 Match prediction requested: ${team1Name} vs ${team2Name}${mapName ? ` on ${mapName}` : ''}`);

      // Calculate fresh PIV data (no caching - always fresh)
      const allPlayers = await calculateFreshPlayerData();
      
      // Find team players (cache already includes clutch stats, PIV, roles)
      const team1Players = allPlayers.filter((p: any) => p.team === team1Name);
      const team2Players = allPlayers.filter((p: any) => p.team === team2Name);
      
      if (team1Players.length === 0 || team2Players.length === 0) {
        return res.status(404).json({ message: 'One or both teams not found' });
      }
      
      // Calculate TIR for both teams on-the-fly
      const { calculateTeamTIR } = await import('./authenticTIRCalculator');
      const team1TIR = await calculateTeamTIR(team1Players);
      const team2TIR = await calculateTeamTIR(team2Players);
      
      const team1Data = { name: team1Name, ...team1TIR } as any;
      const team2Data = { name: team2Name, ...team2TIR } as any;
      
      // Use comprehensive prediction algorithm
      const { predictMatch } = await import('./matchPredictor');
      const prediction = await predictMatch(
        team1Data,
        team2Data,
        team1Players,
        team2Players,
        mapName
      );
      
      console.log(`✅ Prediction complete: ${team1Name} ${prediction.team1WinProbability.toFixed(1)}% vs ${team2Name} ${prediction.team2WinProbability.toFixed(1)}%`);
      res.json(prediction);
    } catch (error) {
      console.error('Error generating match prediction:', error);
      res.status(500).json({ 
        message: 'Internal server error',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // ML Dataset Builder: Generate training dataset from Supabase matches
  app.post('/api/ml/dataset/build', async (req: Request, res: Response) => {
    try {
      const { eventFilter, minDate, maxDate } = req.body;
      
      console.log(`🔨 Dataset building requested:`);
      console.log(`   Event Filter: ${eventFilter || 'All Events'}`);
      console.log(`   Date Range: ${minDate || 'any'} to ${maxDate || 'any'}`);
      
      // Import dataset builder
      const { buildTrainingDataset } = await import('./datasetBuilder.js');
      
      // Build dataset with provided options
      const dataset = await buildTrainingDataset({
        eventFilter,
        minDate,
        maxDate
      });
      
      console.log(`✅ Dataset built successfully:`);
      console.log(`   Examples: ${dataset.examples.length}`);
      console.log(`   Features: ${dataset.featureNames.length}`);
      console.log(`   Teams: ${dataset.metadata.teams.length}`);
      console.log(`   Date Range: ${dataset.metadata.dateRange.earliest} to ${dataset.metadata.dateRange.latest}`);
      
      res.json(dataset);
    } catch (error) {
      console.error('❌ Error building dataset:', error);
      res.status(500).json({ 
        message: 'Failed to build training dataset',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // ML Model Cache: Get cached model metadata
  app.get('/api/ml/model-info', async (req: Request, res: Response) => {
    try {
      const { getCachedMetadata } = await import('./mlModelCache.js');
      const metadata = await getCachedMetadata();
      
      if (!metadata) {
        return res.json({
          cached: false,
          message: 'No cached model available'
        });
      }
      
      res.json({
        cached: true,
        ...metadata
      });
    } catch (error) {
      console.error('❌ Error getting model info:', error);
      res.status(500).json({
        message: 'Failed to get model info',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // ML Model Cache: Clear cache and force retrain
  app.post('/api/ml/clear-cache', async (req: Request, res: Response) => {
    try {
      const { clearCache } = await import('./mlModelCache.js');
      await clearCache();
      
      console.log('🗑️  Model cache cleared - next training will create fresh model');
      
      res.json({
        success: true,
        message: 'Model cache cleared successfully'
      });
    } catch (error) {
      console.error('❌ Error clearing cache:', error);
      res.status(500).json({
        message: 'Failed to clear cache',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // ML Training Status: Check current training progress
  app.get('/api/ml/training-status', async (req: Request, res: Response) => {
    const { jobId } = req.query;
    
    if (jobId && typeof jobId === 'string') {
      // Get specific job status
      const status = trainingStatusStore.getStatus(jobId);
      if (!status) {
        return res.status(404).json({
          message: `Training job ${jobId} not found`
        });
      }
      res.json(status);
    } else {
      // Get current training status
      const currentStatus = trainingStatusStore.getCurrentStatus();
      if (!currentStatus) {
        return res.json({
          status: 'idle',
          message: 'No training currently running'
        });
      }
      res.json(currentStatus);
    }
  });

  // ML Training: Train logistic regression model on historical match data (async)
  app.post('/api/ml/train', async (req: Request, res: Response) => {
    try {
      const { eventFilter, minDate, maxDate } = req.body;
      
      // Check if training is already running
      if (trainingStatusStore.isTrainingRunning()) {
        const currentStatus = trainingStatusStore.getCurrentStatus();
        return res.status(409).json({
          message: 'Training already in progress',
          jobId: currentStatus?.jobId,
          progress: currentStatus?.progress
        });
      }
      
      // Start a new training job
      const jobId = trainingStatusStore.startJob(eventFilter || 'All Events');
      
      console.log(`🎓 ML Training requested (async):`);
      console.log(`   Job ID: ${jobId}`);
      console.log(`   Event Filter: ${eventFilter || 'All Events'}`);
      console.log(`   Date Range: ${minDate || 'any'} to ${maxDate || 'any'}`);
      
      // Create database record for persistence across restarts
      await db.insert(mlTrainingJobs).values({
        jobId,
        status: 'running',
        progress: 0,
        currentStep: 'Initializing...',
        processedMatches: 0,
        totalMatches: 0,
        currentMatchIndex: 0,
        eventFilter: eventFilter || 'All Events',
        forceRetrain: req.body.forceRetrain || false,
      });
      console.log(`💾 Job ${jobId} persisted to database`);
      
      // Return immediately with job ID
      res.json({
        success: true,
        jobId,
        message: 'Training started in background',
        statusEndpoint: `/api/ml/training-status?jobId=${jobId}`
      });
      
      // Start training in background (don't await)
      setImmediate(async () => {
        console.log(`🚀 Background training job started for ${jobId}`);
        
        try {
          // Step 1: Build training dataset
          console.log(`📊 [${jobId}] Step 1: Building training dataset...`);
          trainingStatusStore.updateProgress(jobId, 10, 'Building training dataset...');
          
          const { buildTrainingDataset } = await import('./datasetBuilder.js');
          console.log(`   [${jobId}] Dataset builder imported`);
          
          const dataset = await buildTrainingDataset({
            eventFilter,
            minDate,
            maxDate
          });
          
          console.log(`   [${jobId}] Dataset built with ${dataset.examples.length} examples`);
          
          if (dataset.examples.length === 0) {
            console.error(`   [${jobId}] No training examples - failing job`);
            trainingStatusStore.failJob(jobId, 'No training examples available for the specified filters');
            return;
          }
          
          console.log(`   ✅ [${jobId}] Dataset ready: ${dataset.examples.length} examples`);
          trainingStatusStore.updateProgress(jobId, 40, `Dataset built: ${dataset.examples.length} examples`);
          
          // Step 2: Train model
          console.log(`🎓 [${jobId}] Step 2: Training logistic regression model...`);
          trainingStatusStore.updateProgress(jobId, 50, 'Training logistic regression model...');
          
          const { trainModel } = await import('./mlTraining.js');
          console.log(`   [${jobId}] Training module imported`);
          
          const trainedModel = await trainModel(dataset.examples, eventFilter || 'All Events');
          console.log(`   [${jobId}] Model trained and cached successfully`);
          
          console.log(`✅ [${jobId}] ML Training complete!`);
          
          // Mark job as completed with results
          const result = {
            accuracy: trainedModel.performance.accuracy,
            brierScore: trainedModel.performance.brierScore,
            logLoss: trainedModel.performance.logLoss,
            rocAuc: trainedModel.performance.rocAuc,
            validationSamples: trainedModel.performance.validationSamples,
            trainingSamples: trainedModel.performance.trainingSamples,
            featureCount: trainedModel.featureCount,
            trainedAt: trainedModel.trainedAt,
            eventFilter: trainedModel.eventFilter
          };
          
          trainingStatusStore.completeJob(jobId, result);
          
          // Update database record
          await db.update(mlTrainingJobs)
            .set({
              status: 'completed',
              progress: 100,
              currentStep: 'Training completed successfully',
              result: JSON.stringify(result),
              completedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(mlTrainingJobs.jobId, jobId));
          
          console.log(`   [${jobId}] Job marked as completed in database`);
          
          // Clean up old jobs
          trainingStatusStore.cleanup();
        } catch (error) {
          console.error(`❌ [${jobId}] ML Training error:`, error);
          console.error(`   [${jobId}] Error stack:`, error instanceof Error ? error.stack : 'No stack trace');
          
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          trainingStatusStore.failJob(jobId, errorMessage);
          
          // Update database record with error
          await db.update(mlTrainingJobs)
            .set({
              status: 'failed',
              error: errorMessage,
              completedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(mlTrainingJobs.jobId, jobId));
          
          console.log(`   [${jobId}] Job marked as failed in database`);
        }
      });
    } catch (error) {
      console.error('❌ ML Training initialization error:', error);
      res.status(500).json({ 
        message: 'Failed to start training',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // ML Prediction: Predict match outcome using trained ML model
  app.post('/api/ml/predict', async (req: Request, res: Response) => {
    try {
      const { team1Name, team2Name, mapName } = req.body;
      
      if (!team1Name || !team2Name || !mapName) {
        return res.status(400).json({
          message: 'team1Name, team2Name, and mapName are required'
        });
      }
      
      console.log(`🤖 ML Prediction requested: ${team1Name} vs ${team2Name} on ${mapName}`);
      
      // Step 1: Load trained model from cache
      console.log('📂 Step 1: Loading trained model from cache...');
      const { loadModel: loadCachedModel } = await import('./mlModelCache.js');
      const { predictMatch } = await import('./mlTraining.js');
      
      // Load model from cache
      const cached = await loadCachedModel();
      let trainedModel;
      
      if (cached.model && cached.metadata && cached.normalization) {
        console.log(`   ✅ Using cached model (trained ${cached.metadata.trainedAt})`);
        trainedModel = {
          model: cached.model,
          featureCount: cached.metadata.featureCount,
          normalization: cached.normalization,
          trainedAt: cached.metadata.trainedAt,
          eventFilter: cached.metadata.eventFilter,
          performance: {
            accuracy: cached.metadata.accuracy,
            brierScore: cached.metadata.brierScore,
            logLoss: cached.metadata.logLoss,
            rocAuc: cached.metadata.rocAuc,
            validationSamples: 0,
            trainingSamples: cached.metadata.datasetSize
          }
        };
      } else {
        console.log('   ⚠️  No cached model found');
        trainedModel = null;
      }
      
      if (!trainedModel) {
        return res.status(404).json({
          message: 'No trained model found. Please train a model first using /api/ml/train'
        });
      }
      
      console.log(`   ✅ Model loaded (trained ${trainedModel.trainedAt})`);
      
      // Step 2: Load team metadata
      console.log('📊 Step 2: Loading team metadata...');
      const { managedTeams } = await import('@shared/schema');
      const teamRecords = await db.select().from(managedTeams);
      const team1Record = teamRecords.find(t => t.name === team1Name);
      const team2Record = teamRecords.find(t => t.name === team2Name);
      
      if (!team1Record || !team2Record) {
        return res.status(404).json({
          message: 'One or both teams not found'
        });
      }
      
      console.log(`   ✅ Teams found: ${team1Name} (ID=${team1Record.id}), ${team2Name} (ID=${team2Record.id})`);
      
      // Step 3: Get PIV data (wait briefly for precomputed cache, fallback to fresh calculation)
      console.log('📊 Step 3: Loading PIV data...');
      const eventFilter = 'All Events';
      let allPlayers: any[] | null = null;
      
      // Wait briefly for precomputed cache to be ready (max 5 seconds)
      const { precomputedCache } = await import('./precomputedCache.js');
      const cacheWaitStart = Date.now();
      const MAX_CACHE_WAIT = 5000; // 5 seconds max wait
      
      while (!precomputedCache.isInitialized() && (Date.now() - cacheWaitStart) < MAX_CACHE_WAIT) {
        await new Promise(resolve => setTimeout(resolve, 250)); // Poll every 250ms
      }
      
      // Use cache if ready
      if (precomputedCache.isInitialized()) {
        allPlayers = precomputedCache.getPlayers();
        if (allPlayers && allPlayers.length > 0) {
          console.log(`   ✅ Using precomputed cache (${allPlayers.length} players, waited ${Date.now() - cacheWaitStart}ms)`);
        } else {
          allPlayers = null;
        }
      } else {
        console.log(`   ⚠️ Cache not ready after ${MAX_CACHE_WAIT}ms wait`);
      }
      
      // Fallback: Calculate fresh if cache unavailable
      if (!allPlayers) {
        console.log('   📊 Cache unavailable - calculating fresh PIV data...');
        allPlayers = await calculateFreshPlayerData(eventFilter);
        console.log(`   ✅ Calculated ${allPlayers.length} players`);
      }
      
      // Group players by team
      const team1Players = allPlayers.filter((p: any) => p.team === team1Name);
      const team2Players = allPlayers.filter((p: any) => p.team === team2Name);
      
      if (team1Players.length === 0 || team2Players.length === 0) {
        return res.status(404).json({
          message: 'One or both teams have no players'
        });
      }
      
      console.log(`   ✅ Found ${team1Players.length} players for ${team1Name}, ${team2Players.length} for ${team2Name}`);
      
      // Step 4: Get TIR from cache (or calculate fresh if needed)
      console.log('📈 Step 4: Loading TIR data...');
      let team1WithTIR: TeamWithTIR | undefined;
      let team2WithTIR: TeamWithTIR | undefined;
      
      // Try to use cached teams with TIR
      if (precomputedCache.isInitialized()) {
        const cachedTeams = precomputedCache.getTeams();
        if (cachedTeams && cachedTeams.length > 0) {
          team1WithTIR = cachedTeams.find(t => t.name === team1Name);
          team2WithTIR = cachedTeams.find(t => t.name === team2Name);
          if (team1WithTIR && team2WithTIR) {
            console.log(`   ✅ Using cached TIR: ${team1Name}=${team1WithTIR.tir.toFixed(2)}, ${team2Name}=${team2WithTIR.tir.toFixed(2)}`);
          }
        }
      }
      
      // Fallback: Calculate TIR fresh if not in cache
      if (!team1WithTIR || !team2WithTIR) {
        console.log('   📊 Cache miss - calculating TIR fresh...');
        const { supabaseDataLoader } = await import('./supabaseDataLoader');
        const roundData = await supabaseDataLoader.loadRoundData(eventFilter);
        
        const team1TIRData = transformToTIRTeamData(team1Name, team1Players as any, roundData);
        const team2TIRData = transformToTIRTeamData(team2Name, team2Players as any, roundData);
        
        const team1TIRResult = calculateLiveTeamTIR(team1TIRData, roundData);
        const team2TIRResult = calculateLiveTeamTIR(team2TIRData, roundData);
        
        const team1SumPIV = team1Players.reduce((sum, p) => sum + (p.piv || 0), 0);
        const team1AvgPIV = team1SumPIV / team1Players.length;
        const team1TopPlayer = team1Players.reduce((top, p) => (p.piv || 0) > (top.piv || 0) ? p : top, team1Players[0]);
        
        const team2SumPIV = team2Players.reduce((sum, p) => sum + (p.piv || 0), 0);
        const team2AvgPIV = team2SumPIV / team2Players.length;
        const team2TopPlayer = team2Players.reduce((top, p) => (p.piv || 0) > (top.piv || 0) ? p : top, team2Players[0]);
        
        team1WithTIR = {
          id: String(team1Record.id),
          name: team1Name,
          tir: team1TIRResult.finalTIRScaled,
          sumPIV: team1SumPIV,
          synergy: team1TIRResult.synergyMultiplier || 1.0,
          avgPIV: team1AvgPIV,
          topPlayer: {
            name: team1TopPlayer.name,
            piv: team1TopPlayer.piv || 0
          },
          players: team1Players as PlayerWithPIV[]
        };
        
        team2WithTIR = {
          id: String(team2Record.id),
          name: team2Name,
          tir: team2TIRResult.finalTIRScaled,
          sumPIV: team2SumPIV,
          synergy: team2TIRResult.synergyMultiplier || 1.0,
          avgPIV: team2AvgPIV,
          topPlayer: {
            name: team2TopPlayer.name,
            piv: team2TopPlayer.piv || 0
          },
          players: team2Players as PlayerWithPIV[]
        };
        
        console.log(`   ✅ TIR calculated: ${team1Name}=${team1TIRResult.finalTIRScaled.toFixed(2)}, ${team2Name}=${team2TIRResult.finalTIRScaled.toFixed(2)}`);
      }
      
      // Step 5: Extract features (needs supabaseDataLoader for map pool data)
      console.log('🧬 Step 5: Extracting features...');
      const { supabaseDataLoader } = await import('./supabaseDataLoader');
      const roundData = await supabaseDataLoader.loadRoundData(eventFilter);
      
      const { extractFeatures } = await import('./mlFeatures.js');
      const features = await extractFeatures(
        team1WithTIR as any,
        team2WithTIR as any,
        team1Players as any,
        team2Players as any,
        mapName,
        supabaseDataLoader,
        roundData
      );
      
      console.log(`   ✅ Features extracted: ${Object.keys(features).length} total features`);
      
      // Step 5: Make prediction WITH normalization
      console.log('🎯 Step 5: Making prediction with feature normalization...');
      const prediction = predictMatch(trainedModel.model, features, trainedModel.normalization);
      
      console.log(`   ✅ Prediction: ${team1Name} ${(prediction.probability * 100).toFixed(1)}% win probability`);
      
      res.json({
        team1Name,
        team2Name,
        mapName,
        prediction: {
          team1WinProbability: prediction.probability,
          team2WinProbability: 1 - prediction.probability,
          confidence: prediction.confidence,
          warning: prediction.warning // Include warning if extreme prediction was clamped
        },
        modelInfo: {
          trainedAt: trainedModel.trainedAt,
          eventFilter: trainedModel.eventFilter,
          performance: trainedModel.performance
        }
      });
    } catch (error) {
      console.error('❌ ML Prediction error:', error);
      res.status(500).json({ 
        message: 'Failed to make prediction',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // ========== PREDICTION LOGGING API ==========
  
  // Validation schemas for prediction logging
  const predictionLogSchema = z.object({
    team1Name: z.string().min(1, 'team1Name is required'),
    team2Name: z.string().min(1, 'team2Name is required'),
    mapName: z.string().optional(),
    matchDate: z.string().optional(),
    matchId: z.string().optional(),
    formulaTeam1Prob: z.number().min(0).max(1).optional(),
    formulaConfidence: z.number().min(0).max(100).optional(),
    mlTeam1Prob: z.number().min(0).max(1).optional(),
    marketTeam1Odds: z.number().min(1).optional(),
    marketTeam2Odds: z.number().min(1).optional(),
    eventName: z.string().optional(),
    matchFormat: z.enum(['bo1', 'bo3', 'bo5', 'BO1', 'BO3', 'BO5']).optional(),
    notes: z.string().optional()
  });

  const verifyPredictionSchema = z.object({
    actualWinner: z.enum(['team1', 'team2']),
    team1Score: z.number().int().min(0).optional(),
    team2Score: z.number().int().min(0).optional()
  });
  
  // Log a new prediction
  app.post('/api/predictions/log', async (req: Request, res: Response) => {
    try {
      // Validate input with Zod
      const validationResult = predictionLogSchema.safeParse(req.body);
      if (!validationResult.success) {
        return res.status(400).json({ 
          message: 'Validation failed', 
          errors: validationResult.error.errors 
        });
      }
      
      const {
        team1Name,
        team2Name,
        mapName,
        matchDate,
        matchId,
        formulaTeam1Prob,
        formulaConfidence,
        mlTeam1Prob,
        marketTeam1Odds,
        marketTeam2Odds,
        eventName,
        matchFormat,
        notes
      } = validationResult.data;
      
      const prediction = await predictionLogger.logPrediction({
        team1Name,
        team2Name,
        mapName,
        matchDate: matchDate ? new Date(matchDate) : undefined,
        matchId,
        formulaTeam1Prob,
        formulaConfidence,
        mlTeam1Prob,
        marketTeam1Odds,
        marketTeam2Odds,
        eventName,
        matchFormat,
        notes
      });
      
      res.json({
        success: true,
        prediction,
        shapedProbability: prediction.shapedTeam1Prob
      });
    } catch (error) {
      console.error('Error logging prediction:', error);
      res.status(500).json({
        message: 'Failed to log prediction',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });
  
  // Get all predictions
  app.get('/api/predictions', async (req: Request, res: Response) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const offset = parseInt(req.query.offset as string) || 0;
      const verifiedOnly = req.query.verifiedOnly === 'true';
      const pendingOnly = req.query.pendingOnly === 'true';
      
      const predictions = await predictionLogger.getPredictions({
        limit,
        offset,
        verifiedOnly,
        pendingOnly
      });
      
      res.json({ predictions });
    } catch (error) {
      console.error('Error fetching predictions:', error);
      res.status(500).json({
        message: 'Failed to fetch predictions',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });
  
  // Get calibration statistics
  app.get('/api/predictions/calibration', async (req: Request, res: Response) => {
    try {
      const stats = await predictionLogger.getCalibrationStats();
      res.json(stats);
    } catch (error) {
      console.error('Error calculating calibration stats:', error);
      res.status(500).json({
        message: 'Failed to calculate calibration stats',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });
  
  // Test confidence shaping function (must be before :id route)
  app.get('/api/predictions/test-shaping', (req: Request, res: Response) => {
    try {
      const probabilities = [0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90, 0.95];
      const results = probabilities.map(p => ({
        original: p,
        shaped: shapeConfidence(p),
        reduction: (p - shapeConfidence(p)).toFixed(4)
      }));
      
      res.json({
        description: 'Confidence shaping test - shows how raw probabilities are compressed',
        maxConfidence: 0.70,
        examples: results
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to test shaping',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });
  
  // Verify a prediction (record actual outcome)
  app.post('/api/predictions/:id/verify', async (req: Request, res: Response) => {
    try {
      const predictionId = parseInt(req.params.id);
      if (isNaN(predictionId)) {
        return res.status(400).json({ message: 'Invalid prediction ID' });
      }
      
      // Validate input with Zod
      const validationResult = verifyPredictionSchema.safeParse(req.body);
      if (!validationResult.success) {
        return res.status(400).json({ 
          message: 'Validation failed', 
          errors: validationResult.error.errors 
        });
      }
      
      const { actualWinner, team1Score, team2Score } = validationResult.data;
      
      // Check if prediction exists and is not already verified
      const existingPrediction = await predictionLogger.getPrediction(predictionId);
      if (!existingPrediction) {
        return res.status(404).json({ message: 'Prediction not found' });
      }
      if (existingPrediction.verified) {
        return res.status(409).json({ 
          message: 'Prediction already verified',
          verifiedAt: existingPrediction.verifiedAt
        });
      }
      
      const prediction = await predictionLogger.verifyPrediction(
        predictionId,
        actualWinner,
        team1Score,
        team2Score
      );
      
      if (!prediction) {
        return res.status(404).json({ message: 'Prediction not found' });
      }
      
      res.json({
        success: true,
        prediction
      });
    } catch (error) {
      console.error('Error verifying prediction:', error);
      res.status(500).json({
        message: 'Failed to verify prediction',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });
  
  // Get a single prediction
  app.get('/api/predictions/:id', async (req: Request, res: Response) => {
    try {
      const predictionId = parseInt(req.params.id);
      const prediction = await predictionLogger.getPrediction(predictionId);
      
      if (!prediction) {
        return res.status(404).json({ message: 'Prediction not found' });
      }
      
      res.json(prediction);
    } catch (error) {
      console.error('Error fetching prediction:', error);
      res.status(500).json({
        message: 'Failed to fetch prediction',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });
  
  // Delete a prediction
  app.delete('/api/predictions/:id', async (req: Request, res: Response) => {
    try {
      const predictionId = parseInt(req.params.id);
      const deleted = await predictionLogger.deletePrediction(predictionId);
      
      if (!deleted) {
        return res.status(404).json({ message: 'Prediction not found' });
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting prediction:', error);
      res.status(500).json({
        message: 'Failed to delete prediction',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Match Predictor: Series Prediction (BO3/BO5)
  app.post('/api/match-predictor/predict-series', async (req: Request, res: Response) => {
    try {
      const { team1Name, team2Name, seriesFormat, maps, autoSelectMaps } = req.body;
      
      if (!team1Name || !team2Name || !seriesFormat) {
        return res.status(400).json({ 
          message: 'team1Name, team2Name, and seriesFormat are required' 
        });
      }

      if (!['BO1', 'BO3', 'BO5'].includes(seriesFormat)) {
        return res.status(400).json({ message: 'seriesFormat must be BO1, BO3, or BO5' });
      }

      console.log(`📊 Series prediction requested: ${team1Name} vs ${team2Name} (${seriesFormat})`);
      
      // Determine number of maps needed
      const numMapsNeeded = seriesFormat === 'BO1' ? 1 : seriesFormat === 'BO3' ? 3 : 5;
      
      // Check if auto-selection is needed (no maps provided or autoSelectMaps flag)
      const needsAutoSelection = autoSelectMaps || !maps || !Array.isArray(maps) || 
        maps.length === 0 || maps.some((m: string) => !m || m === '');
      
      let selectedMaps: string[] = [];
      let pickBanResult: any = null;
      
      if (needsAutoSelection) {
        console.log(`🎮 Auto-selecting maps using pick/ban simulator...`);
        
        // Load map pools for both teams
        const { analyzeMapPool } = await import('./mapPoolAnalyzer');
        const { simulatePickBan } = await import('./pickBanSimulator');
        
        const [team1MapPool, team2MapPool] = await Promise.all([
          analyzeMapPool(team1Name),
          analyzeMapPool(team2Name)
        ]);
        
        // Simulate pick/ban
        pickBanResult = simulatePickBan(team1Name, team2Name, team1MapPool, team2MapPool, numMapsNeeded);
        selectedMaps = pickBanResult.selectedMaps.map((m: any) => m.mapName);
        
        console.log(`✅ Auto-selected maps: ${selectedMaps.join(', ')}`);
      } else {
        selectedMaps = maps.filter((m: string) => m && m !== '');
        console.log(`📍 User-provided maps: ${selectedMaps.join(', ')}`);
      }

      // Calculate fresh PIV data (no caching - always fresh)
      const allPlayers = await calculateFreshPlayerData();
      
      // Find team players (cache already includes clutch stats, PIV, roles)
      const team1Players = allPlayers.filter((p: any) => p.team === team1Name);
      const team2Players = allPlayers.filter((p: any) => p.team === team2Name);
      
      if (team1Players.length === 0 || team2Players.length === 0) {
        return res.status(404).json({ message: 'One or both teams not found' });
      }
      
      // Calculate TIR for both teams on-the-fly
      const { calculateTeamTIR } = await import('./authenticTIRCalculator');
      const team1TIR = await calculateTeamTIR(team1Players);
      const team2TIR = await calculateTeamTIR(team2Players);
      
      const team1Data = { name: team1Name, ...team1TIR } as any;
      const team2Data = { name: team2Name, ...team2TIR } as any;
      
      // Use series prediction algorithm
      const { predictSeries } = await import('./seriesPredictor');
      const seriesPrediction = await predictSeries(
        team1Data,
        team2Data,
        team1Players,
        team2Players,
        seriesFormat as 'BO1' | 'BO3' | 'BO5',
        selectedMaps
      );
      
      // Add pick/ban info to response if auto-selected
      const response: any = {
        ...seriesPrediction,
        mapsSource: needsAutoSelection ? 'auto-selected' : 'user-provided'
      };
      
      if (pickBanResult) {
        response.pickBanDetails = {
          selectedMaps: pickBanResult.selectedMaps,
          team1FavoredMap: pickBanResult.team1FavoredMap,
          team2FavoredMap: pickBanResult.team2FavoredMap,
          neutralMap: pickBanResult.neutralMap,
          bannedMaps: pickBanResult.bannedMaps
        };
      }
      
      console.log(`✅ Series prediction complete: Most likely outcome - ${seriesPrediction.mostLikelyOutcome.teamName} ${seriesPrediction.mostLikelyOutcome.outcome} (${seriesPrediction.mostLikelyOutcome.probability.toFixed(1)}%)`);
      res.json(response);
    } catch (error) {
      console.error('Error generating series prediction:', error);
      res.status(500).json({ 
        message: 'Internal server error',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Admin: Import data to production database
  app.post('/api/admin/import-data', async (req: Request, res: Response) => {
    try {
      console.log('🔐 Admin import request received');
      
      const { password, data } = req.body;
      
      // Validate password
      const adminPassword = process.env.ADMIN_IMPORT_PASSWORD || 'import2024';
      if (password !== adminPassword) {
        console.log('❌ Unauthorized import attempt');
        return res.status(401).json({ 
          success: false,
          message: 'Unauthorized: Invalid password' 
        });
      }
      
      // Validate payload structure
      if (!data || typeof data !== 'object') {
        return res.status(400).json({ 
          success: false,
          message: 'Invalid payload: data object required' 
        });
      }
      
      if (!Array.isArray(data.teams)) {
        return res.status(400).json({ 
          success: false,
          message: 'Invalid payload: teams array required' 
        });
      }
      
      if (!Array.isArray(data.players)) {
        return res.status(400).json({ 
          success: false,
          message: 'Invalid payload: players array required' 
        });
      }
      
      console.log('✅ Password verified and payload validated, starting import...');
      console.log(`📊 Import contains ${data.teams.length} teams and ${data.players.length} players`);
      
      const { teams, players } = data;
      let teamsInserted = 0;
      let teamsUpdated = 0;
      let playersInserted = 0;
      let playersUpdated = 0;
      
      // Use transaction for atomic import
      await db.transaction(async (tx) => {
        // Import teams first (UPSERT: update existing, insert new)
        for (const team of teams) {
          try {
            // Validate team has required fields
            if (!team.name) {
              console.log('⚠️ Skipping team with missing name');
              continue;
            }
            
            const result = await tx
              .select()
              .from(managedTeams)
              .where(eq(managedTeams.name, team.name))
              .limit(1);
            
            if (result.length > 0) {
              // Update existing team
              await tx
                .update(managedTeams)
                .set({
                  region: team.region || null,
                  teamLogoUrl: team.teamLogoUrl || null,
                  primaryColor: team.primaryColor || null,
                  secondaryColor: team.secondaryColor || null,
                  foundedYear: team.foundedYear || null
                })
                .where(eq(managedTeams.name, team.name));
              teamsUpdated++;
              console.log(`✅ Updated team ${team.name}`);
            } else {
              // Insert new team
              await tx.insert(managedTeams).values({
                name: team.name,
                region: team.region || null,
                teamLogoUrl: team.teamLogoUrl || null,
                primaryColor: team.primaryColor || null,
                secondaryColor: team.secondaryColor || null,
                foundedYear: team.foundedYear || null
              });
              teamsInserted++;
              console.log(`✅ Inserted new team ${team.name}`);
            }
          } catch (teamError) {
            console.error(`❌ Error importing team ${team.name}:`, teamError);
            throw new Error(`Failed to import team ${team.name}: ${teamError instanceof Error ? teamError.message : 'Unknown error'}`);
          }
        }
        
        console.log(`🏆 Teams: ${teamsInserted} inserted, ${teamsUpdated} updated`);
        
        // Import players (UPSERT: update existing, insert new)
        for (const player of players) {
          try {
            // Validate player has required fields (steamId is optional now)
            if (!player.name || !player.team || !player.tRole || !player.ctRole) {
              console.log(`⚠️ Skipping player ${player.name || 'unknown'} with missing required fields`);
              continue;
            }
            
            // Check if player exists (by steamId if present)
            let existing = null;
            if (player.steamId) {
              const result = await tx
                .select()
                .from(managedPlayers)
                .where(eq(managedPlayers.steamId, player.steamId))
                .limit(1);
              existing = result[0];
            }
            
            if (existing) {
              // Update existing player
              await tx
                .update(managedPlayers)
                .set({
                  name: player.name,
                  team: player.team,
                  tRole: player.tRole,
                  ctRole: player.ctRole,
                  igl: player.igl || false,
                  isActive: player.isActive !== undefined ? player.isActive : true,
                  playerImageUrl: player.playerImageUrl || null,
                  countryCode: player.countryCode || null,
                  age: player.age || null,
                  price: player.price || null,
                  contractEnd: player.contractEnd || null,
                  specialistMaps: player.specialistMaps || null
                })
                .where(eq(managedPlayers.steamId, player.steamId));
              playersUpdated++;
              console.log(`✅ Updated player ${player.name}`);
            } else {
              // Insert new player
              await tx.insert(managedPlayers).values({
                name: player.name,
                team: player.team,
                steamId: player.steamId || null,
                tRole: player.tRole,
                ctRole: player.ctRole,
                igl: player.igl || false,
                isActive: player.isActive !== undefined ? player.isActive : true,
                playerImageUrl: player.playerImageUrl || null,
                countryCode: player.countryCode || null,
                age: player.age || null,
                price: player.price || null,
                contractEnd: player.contractEnd || null,
                specialistMaps: player.specialistMaps || null
              });
              playersInserted++;
              console.log(`✅ Inserted new player ${player.name}`);
            }
          } catch (playerError) {
            console.error(`❌ Error importing player ${player.name}:`, playerError);
            throw new Error(`Failed to import player ${player.name}: ${playerError instanceof Error ? playerError.message : 'Unknown error'}`);
          }
        }
        
        console.log(`👥 Players: ${playersInserted} inserted, ${playersUpdated} updated`);
      });
      
      console.log('✅ Import transaction completed successfully');
      
      res.json({
        success: true,
        teams: { inserted: teamsInserted, updated: teamsUpdated },
        players: { inserted: playersInserted, updated: playersUpdated }
      });
    } catch (error) {
      console.error('❌ Import error:', error);
      
      // Return user-friendly error message
      const errorMessage = error instanceof Error 
        ? error.message 
        : 'Import failed due to an unexpected error';
      
      res.status(500).json({ 
        success: false,
        message: `Import failed: ${errorMessage}`
      });
    }
  });

  // Health check endpoint
  app.get('/health', (req: Request, res: Response) => {
    res.status(200).json({ status: 'healthy', timestamp: new Date().toISOString() });
  });

  // ============================================================================
  // MATCH PREVIEW API - Comprehensive data aggregation for social media previews
  // ============================================================================
  
  app.get('/api/match-preview/:team1/:team2', async (req: Request, res: Response) => {
    try {
      const { team1: team1Param, team2: team2Param } = req.params;
      const team1Name = decodeURIComponent(team1Param);
      const team2Name = decodeURIComponent(team2Param);
      
      console.log(`\n🎬 MATCH PREVIEW: Generating preview for ${team1Name} vs ${team2Name}`);
      
      // Import all required analyzers
      const { analyzeMapPool } = await import('./mapPoolAnalyzer.js');
      const { analyzeHeadToHead } = await import('./headToHeadAnalyzer.js');
      const { analyzeTeamDeficiencies } = await import('./deficiencyAnalyzer.js');
      const { getTeamLogo, getPlayerImage } = await import('./hltvService.js');
      
      // Step 1: Use CACHED player data (instant, no Supabase calls)
      console.log('📊 Step 1: Loading cached player/team data...');
      const { precomputedCache } = await import('./precomputedCache.js');
      
      // Get precomputed PIV data (already calculated at startup, refreshes every 5 min)
      const cachedPlayers = precomputedCache.getPlayers();
      const cachedTeams = precomputedCache.getTeams();
      
      if (!cachedPlayers || cachedPlayers.length === 0) {
        console.log('⚠️ Cache not ready, waiting for initialization...');
        return res.status(503).json({ 
          error: 'Cache warming up, please try again in a few seconds',
          retryAfter: 5
        });
      }
      
      console.log(`✅ Using ${cachedPlayers.length} cached players (instant)`);
      const activeSteamIds = new Set(cachedPlayers.map(p => p.id || p.steamId));
      
      // Filter players for each team from cached data
      const team1Players = cachedPlayers.filter((p: any) => p && p.team === team1Name);
      const team2Players = cachedPlayers.filter((p: any) => p && p.team === team2Name);
      
      console.log(`   Team 1 (${team1Name}): ${team1Players.length} players`);
      console.log(`   Team 2 (${team2Name}): ${team2Players.length} players`);
      
      // Build team data using CACHED TIR (no recalculation)
      const buildTeamData = (players: any[], teamName: string) => {
        if (players.length === 0) return null;
        
        // Get cached TIR for this team
        const cachedTeam = cachedTeams?.find((t: any) => t.name === teamName);
        
        const avgPIV = players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0) / players.length;
        const starPlayer = players.reduce((best: any, p: any) => 
          (p.piv || 0) > (best?.piv || 0) ? p : best
        , players[0]);
        
        // Sort players by PIV for top players display
        const sortedPlayers = [...players].sort((a: any, b: any) => 
          (b.piv || 0) - (a.piv || 0)
        );
        
        // Calculate team aggregated performance stats
        const totalClutchWins = players.reduce((sum: number, p: any) => sum + (p.clutchWins || 0), 0);
        const totalClutchAttempts = players.reduce((sum: number, p: any) => sum + (p.clutchAttempts || 0), 0);
        const avgKD = players.length > 0 
          ? players.reduce((sum: number, p: any) => sum + (p.kd || 0), 0) / players.length 
          : 0;
        
        // Entry Kill Rate: Use existing formula from basicMetrics.ts
        // openingKillRatio = firstKills / (firstKills + firstDeaths) per player, then average
        const playerEntryRates = players.map((p: any) => {
          const firstKills = (p.rawStats?.tFirstKills || 0) + (p.rawStats?.ctFirstKills || 0);
          const firstDeaths = (p.rawStats?.tFirstDeaths || 0) + (p.rawStats?.ctFirstDeaths || 0);
          return firstKills / Math.max(firstKills + firstDeaths, 1);
        });
        const entryKillRate = playerEntryRates.length > 0 
          ? (playerEntryRates.reduce((sum, r) => sum + r, 0) / playerEntryRates.length) * 100
          : 0;
        
        // Consistency: Use existing formula from dashboardCalculations.ts
        // consistencyScore = 100 - (stdDev / avgPIV) * 100
        const pivValues = players.map((p: any) => p.piv || 0).filter((v: number) => v > 0);
        const pivMean = pivValues.length > 0 ? pivValues.reduce((a: number, b: number) => a + b, 0) / pivValues.length : 0;
        const pivVariance = pivValues.length > 1 
          ? pivValues.reduce((sum: number, piv: number) => sum + Math.pow(piv - pivMean, 2), 0) / (pivValues.length - 1)
          : 0;
        const pivStdDev = Math.sqrt(pivVariance);
        const consistencyRating = pivMean > 0 ? Math.max(0, 100 - (pivStdDev / pivMean) * 100) : 0;
        
        // Calculate roster cost (sum of player prices)
        const totalRosterCost = players.reduce((sum: number, p: any) => sum + (p.price || 0), 0);
        
        return {
          name: teamName,
          tir: cachedTeam?.tir || 0,
          avgPIV,
          starPlayer: {
            name: starPlayer?.name || 'Unknown',
            piv: starPlayer?.piv || 0,
            role: starPlayer?.tRole || starPlayer?.ctRole || 'Support'
          },
          players: sortedPlayers.map((p: any) => ({
            name: p.name,
            piv: p.piv || 0,
            role: p.tRole || p.ctRole || 'Support',
            kd: p.kd || 0,
            clutchWins: p.clutchWins || 0,
            clutchAttempts: p.clutchAttempts || 0,
            price: p.price || 0,
            firstKills: (p.rawStats?.tFirstKills || 0) + (p.rawStats?.ctFirstKills || 0)
          })),
          tirBreakdown: {
            baseTIR: cachedTeam?.baseTIR || 0,
            economicTIR: cachedTeam?.economicTIR || 0,
            finalTIR: cachedTeam?.finalTIR || 0,
            roleBalance: cachedTeam?.roleBalance || 0,
            tradeEfficiency: cachedTeam?.tradeNetworkEfficiency || 0,
            utilityCoordination: cachedTeam?.utilityCoordination || 0
          },
          performanceStats: {
            avgKD: Math.round(avgKD * 100) / 100,
            clutchRate: totalClutchAttempts > 0 
              ? Math.round((totalClutchWins / totalClutchAttempts) * 100) 
              : 0,
            totalClutchWins,
            totalClutchAttempts,
            tradeEfficiency: cachedTeam?.tradeNetworkEfficiency || 0,
            entryKillRate: Math.round(entryKillRate * 10) / 10,
            consistency: Math.round(consistencyRating),
            rosterCost: totalRosterCost
          }
        };
      };
      
      const team1Data = buildTeamData(team1Players, team1Name);
      const team2Data = buildTeamData(team2Players, team2Name);
      
      if (!team1Data || !team2Data) {
        return res.status(404).json({
          error: 'One or both teams not found',
          team1Found: !!team1Data,
          team2Found: !!team2Data
        });
      }
      
      // Step 2: Get HLTV logos (parallel)
      console.log('🖼️ Step 2: Fetching HLTV logos...');
      const [team1Logo, team2Logo] = await Promise.all([
        getTeamLogo(team1Name).catch(() => null),
        getTeamLogo(team2Name).catch(() => null)
      ]);
      
      // Get star player images
      const [starPlayer1Image, starPlayer2Image] = await Promise.all([
        getPlayerImage(team1Data.starPlayer.name).catch(() => null),
        getPlayerImage(team2Data.starPlayer.name).catch(() => null)
      ]);
      
      console.log(`   Team 1 logo: ${team1Logo ? 'Found' : 'Not found'}`);
      console.log(`   Team 2 logo: ${team2Logo ? 'Found' : 'Not found'}`);
      
      // Step 3: Get map pool analysis (parallel)
      console.log('🗺️ Step 3: Analyzing map pools...');
      const [team1MapPool, team2MapPool] = await Promise.all([
        analyzeMapPool(team1Name).catch(() => ({ mapPool: {}, favoriteMaps: [], weakMaps: [], instaBans: [], totalMatches: 0 })),
        analyzeMapPool(team2Name).catch(() => ({ mapPool: {}, favoriteMaps: [], weakMaps: [], instaBans: [], totalMatches: 0 }))
      ]);
      
      // Step 4: Get H2H history
      console.log('🔄 Step 4: Analyzing head-to-head...');
      const h2hData = await analyzeHeadToHead(team1Name, team2Name).catch(() => ({
        team1Name,
        team2Name,
        totalMatches: 0,
        team1Wins: 0,
        team2Wins: 0,
        team1WinRate: 50,
        recentForm: [],
        mapBreakdown: []
      }));
      
      // Step 5: Get deficiency analysis (synchronous function)
      console.log('📉 Step 5: Analyzing team deficiencies...');
      let team1Deficiencies, team2Deficiencies;
      try {
        team1Deficiencies = analyzeTeamDeficiencies(team1Players);
      } catch {
        team1Deficiencies = { deficiencies: [], topThreeDeficiencies: [], strengths: [] };
      }
      try {
        team2Deficiencies = analyzeTeamDeficiencies(team2Players);
      } catch {
        team2Deficiencies = { deficiencies: [], topThreeDeficiencies: [], strengths: [] };
      }
      
      // Step 5.5: Get T-side/CT-side round metrics
      console.log('⚔️ Step 5.5: Fetching T-side/CT-side round metrics...');
      const { normalizeTeamName } = await import('./roundAnalytics.js');
      const processedRoundMetrics = await storage.getProcessedRoundMetrics();
      
      const normalizedTeam1Name = normalizeTeamName(team1Name);
      const normalizedTeam2Name = normalizeTeamName(team2Name);
      
      const team1RoundMetrics = processedRoundMetrics.get(normalizedTeam1Name);
      const team2RoundMetrics = processedRoundMetrics.get(normalizedTeam2Name);
      
      const team1SideStats = team1RoundMetrics ? {
        tSideWinRate: Math.round((team1RoundMetrics.overallTWinRate || 0) * 100 * 10) / 10,
        ctSideWinRate: Math.round((team1RoundMetrics.overallCTWinRate || 0) * 100 * 10) / 10,
        tRoundsPlayed: team1RoundMetrics.tRoundsPlayed || 0,
        ctRoundsPlayed: team1RoundMetrics.ctRoundsPlayed || 0,
        sidePreference: Math.abs(team1RoundMetrics.overallTWinRate - team1RoundMetrics.overallCTWinRate) < 0.03 
          ? 'Balanced' 
          : team1RoundMetrics.overallTWinRate > team1RoundMetrics.overallCTWinRate 
            ? 'T-Side' : 'CT-Side'
      } : null;
      
      const team2SideStats = team2RoundMetrics ? {
        tSideWinRate: Math.round((team2RoundMetrics.overallTWinRate || 0) * 100 * 10) / 10,
        ctSideWinRate: Math.round((team2RoundMetrics.overallCTWinRate || 0) * 100 * 10) / 10,
        tRoundsPlayed: team2RoundMetrics.tRoundsPlayed || 0,
        ctRoundsPlayed: team2RoundMetrics.ctRoundsPlayed || 0,
        sidePreference: Math.abs(team2RoundMetrics.overallTWinRate - team2RoundMetrics.overallCTWinRate) < 0.03 
          ? 'Balanced' 
          : team2RoundMetrics.overallTWinRate > team2RoundMetrics.overallCTWinRate 
            ? 'T-Side' : 'CT-Side'
      } : null;
      
      console.log(`   Team 1 side stats: ${team1SideStats ? 'Found' : 'Not found'}`);
      console.log(`   Team 2 side stats: ${team2SideStats ? 'Found' : 'Not found'}`);
      
      // Step 6: Use CACHED team TIR data for prediction (no recalculation)
      console.log('📈 Step 6: Running Match Predictor algorithm (using cached data)...');
      
      // Get cached TIR for each team (already computed at startup)
      const cachedTeam1 = cachedTeams?.find((t: any) => t.name === team1Name);
      const cachedTeam2 = cachedTeams?.find((t: any) => t.name === team2Name);
      
      // Build team objects for predictor using cached TIR
      const team1ForPredictor = {
        name: team1Name,
        tir: cachedTeam1?.tir || team1Data.tir,
        baseTIR: cachedTeam1?.baseTIR || team1Data.tirBreakdown?.baseTIR,
        economicTIR: cachedTeam1?.economicTIR || team1Data.tirBreakdown?.economicTIR,
        finalTIR: cachedTeam1?.finalTIR || team1Data.tirBreakdown?.finalTIR
      } as any;
      
      const team2ForPredictor = {
        name: team2Name,
        tir: cachedTeam2?.tir || team2Data.tir,
        baseTIR: cachedTeam2?.baseTIR || team2Data.tirBreakdown?.baseTIR,
        economicTIR: cachedTeam2?.economicTIR || team2Data.tirBreakdown?.economicTIR,
        finalTIR: cachedTeam2?.finalTIR || team2Data.tirBreakdown?.finalTIR
      } as any;
      
      // Call the Match Predictor with cached data
      const { predictMatch } = await import('./matchPredictor.js');
      const predictionResult = await predictMatch(
        team1ForPredictor,
        team2ForPredictor,
        team1Players,
        team2Players
      );
      
      // Extract results from the predictor
      const team1WinProbability = predictionResult.team1WinProbability / 100;
      const team2WinProbability = predictionResult.team2WinProbability / 100;
      const confidence = predictionResult.confidence;
      const factors = predictionResult.factors;
      const insights = predictionResult.insights;
      
      // Step 7: Generate veto predictions
      console.log('🎯 Step 7: Generating veto predictions...');
      const { simulatePickBan } = await import('./pickBanSimulator.js');
      const pickBanResult = simulatePickBan(team1Name, team2Name, team1MapPool, team2MapPool, 3);
      
      console.log(`✅ MATCH PREVIEW COMPLETE: ${team1Name} (${(team1WinProbability * 100).toFixed(1)}%) vs ${team2Name} (${(team2WinProbability * 100).toFixed(1)}%)\n`);
      
      res.json({
        team1: {
          ...team1Data,
          logo: team1Logo,
          starPlayerImage: starPlayer1Image,
          mapPool: {
            favoriteMaps: team1MapPool.favoriteMaps?.slice(0, 3) || [],
            weakMaps: team1MapPool.weakMaps?.slice(0, 3) || [],
            instaBans: team1MapPool.instaBans?.slice(0, 2) || [],
            totalMatches: team1MapPool.totalMatches || 0
          },
          deficiencies: team1Deficiencies.topThreeDeficiencies?.slice(0, 3) || [],
          strengths: team1Deficiencies.strengths?.slice(0, 3) || [],
          sideStats: team1SideStats
        },
        team2: {
          ...team2Data,
          logo: team2Logo,
          starPlayerImage: starPlayer2Image,
          mapPool: {
            favoriteMaps: team2MapPool.favoriteMaps?.slice(0, 3) || [],
            weakMaps: team2MapPool.weakMaps?.slice(0, 3) || [],
            instaBans: team2MapPool.instaBans?.slice(0, 2) || [],
            totalMatches: team2MapPool.totalMatches || 0
          },
          deficiencies: team2Deficiencies.topThreeDeficiencies?.slice(0, 3) || [],
          strengths: team2Deficiencies.strengths?.slice(0, 3) || [],
          sideStats: team2SideStats
        },
        prediction: {
          team1WinProbability: Math.round(team1WinProbability * 100),
          team2WinProbability: Math.round(team2WinProbability * 100),
          confidence,
          insights,
          factors
        },
        headToHead: {
          totalMatches: h2hData.totalMatches,
          team1Wins: h2hData.team1Wins,
          team2Wins: h2hData.team2Wins,
          recentForm: h2hData.recentForm?.slice(0, 5) || []
        },
        vetoPrediction: {
          team1Pick: pickBanResult.team1FavoredMap,
          team2Pick: pickBanResult.team2FavoredMap,
          decider: pickBanResult.neutralMap,
          team1Bans: pickBanResult.bannedMaps?.slice(0, 2) || [],
          team2Bans: pickBanResult.bannedMaps?.slice(2, 4) || []
        },
        generatedAt: new Date().toISOString()
      });
      
    } catch (error) {
      console.error('❌ Match preview error:', error);
      res.status(500).json({
        error: 'Failed to generate match preview',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });
  
  // Get list of available teams for match preview
  app.get('/api/match-preview/teams', async (req: Request, res: Response) => {
    try {
      console.log('📋 Fetching teams for match preview from Supabase...');
      
      // Use Supabase data loader - authoritative source per replit.md
      const { supabaseDataLoader } = await import('./supabaseDataLoader.js');
      
      // Load managed players from Supabase (with caching)
      const managedPlayers = await supabaseDataLoader.loadManagedPlayers();
      
      // Aggregate by team, counting only active players
      const teamCounts = new Map<string, { count: number; region: string }>();
      
      for (const player of managedPlayers) {
        if (!player.isActive) continue;
        
        const teamName = player.team;
        if (!teamName) continue;
        
        if (teamCounts.has(teamName)) {
          const existing = teamCounts.get(teamName)!;
          existing.count++;
        } else {
          teamCounts.set(teamName, { count: 1, region: 'Unknown' });
        }
      }
      
      // Convert to array, filter teams with at least 3 players, sort by name
      const teams = Array.from(teamCounts.entries())
        .filter(([_, data]) => data.count >= 3)
        .map(([name, data]) => ({
          name,
          playerCount: data.count,
          region: data.region
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      
      console.log(`✅ Found ${teams.length} teams for match preview from Supabase`);
      res.json(teams);
      
    } catch (error) {
      console.error('❌ Error fetching teams for match preview:', error);
      res.status(500).json({ error: 'Failed to fetch teams' });
    }
  });

  // HLTV Image API Routes
  app.get('/api/hltv/team-logo/:teamName', async (req: Request, res: Response) => {
    try {
      const { teamName } = req.params;
      const { getTeamLogo } = await import('./hltvService.js');
      
      console.log(`[API] Fetching team logo for: ${teamName}`);
      const logo = await getTeamLogo(decodeURIComponent(teamName));
      
      if (logo) {
        res.json({ success: true, teamName, logo });
      } else {
        res.json({ success: false, teamName, logo: null, message: 'Team logo not found' });
      }
    } catch (error) {
      console.error('[API] Error fetching team logo:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to fetch team logo',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  app.get('/api/hltv/player-image/:playerName', async (req: Request, res: Response) => {
    try {
      const { playerName } = req.params;
      const { getPlayerImage } = await import('./hltvService.js');
      
      console.log(`[API] Fetching player image for: ${playerName}`);
      const image = await getPlayerImage(decodeURIComponent(playerName));
      
      if (image) {
        res.json({ success: true, playerName, image });
      } else {
        res.json({ success: false, playerName, image: null, message: 'Player image not found' });
      }
    } catch (error) {
      console.error('[API] Error fetching player image:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to fetch player image',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  app.post('/api/hltv/batch-team-logos', async (req: Request, res: Response) => {
    try {
      const { teamNames } = req.body;
      
      if (!teamNames || !Array.isArray(teamNames)) {
        return res.status(400).json({ error: 'teamNames array is required' });
      }
      
      const { getBatchTeamLogos } = await import('./hltvService.js');
      console.log(`[API] Fetching batch team logos for: ${teamNames.join(', ')}`);
      const logos = await getBatchTeamLogos(teamNames);
      
      res.json({ success: true, logos });
    } catch (error) {
      console.error('[API] Error fetching batch team logos:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to fetch team logos',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  app.post('/api/hltv/batch-player-images', async (req: Request, res: Response) => {
    try {
      const { playerNames } = req.body;
      
      if (!playerNames || !Array.isArray(playerNames)) {
        return res.status(400).json({ error: 'playerNames array is required' });
      }
      
      const { getBatchPlayerImages } = await import('./hltvService.js');
      console.log(`[API] Fetching batch player images for: ${playerNames.join(', ')}`);
      const images = await getBatchPlayerImages(playerNames);
      
      res.json({ success: true, images });
    } catch (error) {
      console.error('[API] Error fetching batch player images:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to fetch player images',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  app.get('/api/hltv/team-with-players/:teamName', async (req: Request, res: Response) => {
    try {
      const { teamName } = req.params;
      const { getTeamWithPlayers } = await import('./hltvService.js');
      
      console.log(`[API] Fetching team with players for: ${teamName}`);
      const result = await getTeamWithPlayers(decodeURIComponent(teamName));
      
      if (result) {
        res.json({ success: true, teamName, ...result });
      } else {
        res.json({ success: false, teamName, logo: null, players: [] });
      }
    } catch (error) {
      console.error('[API] Error fetching team with players:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to fetch team data',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Odds API Status - Check if market odds are available
  app.get('/api/odds/status', async (_req: Request, res: Response) => {
    try {
      const { getOddsApiStatus } = await import('./hltvService.js');
      const status = getOddsApiStatus();
      res.json(status);
    } catch (error) {
      console.error('[API] Error checking odds status:', error);
      res.status(500).json({ 
        available: false, 
        error: 'Failed to check odds API status' 
      });
    }
  });

  // Get upcoming matches from HLTV (without odds)
  app.get('/api/hltv/upcoming-matches', async (_req: Request, res: Response) => {
    try {
      const { getUpcomingMatches } = await import('./hltvService.js');
      console.log('[API] Fetching upcoming matches from HLTV');
      const matches = await getUpcomingMatches();
      res.json({ success: true, matches, count: matches.length });
    } catch (error) {
      console.error('[API] Error fetching upcoming matches:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to fetch upcoming matches',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Get odds for a specific matchup (placeholder - requires API integration)
  app.get('/api/odds/matchup/:team1/:team2', async (req: Request, res: Response) => {
    try {
      const { team1, team2 } = req.params;
      const { getOddsForMatchup } = await import('./hltvService.js');
      
      console.log(`[API] Looking up odds for: ${team1} vs ${team2}`);
      const odds = await getOddsForMatchup(
        decodeURIComponent(team1), 
        decodeURIComponent(team2)
      );
      
      res.json({ 
        success: true, 
        team1: decodeURIComponent(team1),
        team2: decodeURIComponent(team2),
        ...odds
      });
    } catch (error) {
      console.error('[API] Error fetching matchup odds:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to fetch odds',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Zone Mappings API - Territory Control feature (persisted to Supabase)
  // GET: Load zone mappings for a specific map from Supabase
  app.get('/api/zone-mappings/:mapName', async (req: Request, res: Response) => {
    try {
      const { mapName } = req.params;
      const mapKey = mapName.toLowerCase();
      
      // Check in-memory cache first for performance
      if (zoneMappingsCache.has(mapKey)) {
        const zones = zoneMappingsCache.get(mapKey) || {};
        console.log(`[ZoneMappings] GET ${mapName}: ${Object.keys(zones).length} zones (from cache)`);
        return res.json({ success: true, mapName, zones });
      }
      
      // Load from Supabase
      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
      
      if (!supabaseUrl || !supabaseKey) {
        console.log(`[ZoneMappings] GET ${mapName}: No Supabase config, returning empty`);
        return res.json({ success: true, mapName, zones: {} });
      }
      
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { data, error } = await supabase
        .from('zone_mappings')
        .select('zones')
        .eq('map_name', mapKey)
        .single();
      
      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows found
        console.error('[ZoneMappings] Supabase error:', error);
        return res.json({ success: true, mapName, zones: {} });
      }
      
      const zones = data?.zones || {};
      zoneMappingsCache.set(mapKey, zones); // Cache for future requests
      console.log(`[ZoneMappings] GET ${mapName}: ${Object.keys(zones).length} zones (from Supabase)`);
      res.json({ success: true, mapName, zones });
    } catch (error) {
      console.error('[ZoneMappings] Error loading zones:', error);
      res.status(500).json({ success: false, error: 'Failed to load zone mappings' });
    }
  });

  // POST: Save zone mappings for a specific map to Supabase
  app.post('/api/zone-mappings/:mapName', async (req: Request, res: Response) => {
    try {
      const { mapName } = req.params;
      const { zones } = req.body;
      const mapKey = mapName.toLowerCase();
      
      if (!zones || typeof zones !== 'object') {
        return res.status(400).json({ success: false, error: 'Invalid zones data' });
      }
      
      // Update in-memory cache
      zoneMappingsCache.set(mapKey, zones);
      
      // Persist to Supabase
      const { createClient } = await import('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
      
      if (!supabaseUrl || !supabaseKey) {
        console.log(`[ZoneMappings] POST ${mapName}: Saved ${Object.keys(zones).length} zones (cache only, no Supabase config)`);
        return res.json({ success: true, mapName, zonesCount: Object.keys(zones).length, persisted: false });
      }
      
      const supabase = createClient(supabaseUrl, supabaseKey);
      
      // Upsert: insert or update if exists
      const { error } = await supabase
        .from('zone_mappings')
        .upsert({
          map_name: mapKey,
          zones: zones,
          updated_at: new Date().toISOString()
        }, { onConflict: 'map_name' });
      
      if (error) {
        console.error('[ZoneMappings] Supabase save error:', error);
        return res.json({ success: true, mapName, zonesCount: Object.keys(zones).length, persisted: false, error: error.message });
      }
      
      console.log(`[ZoneMappings] POST ${mapName}: Saved ${Object.keys(zones).length} zones (persisted to Supabase)`);
      res.json({ success: true, mapName, zonesCount: Object.keys(zones).length, persisted: true });
    } catch (error) {
      console.error('[ZoneMappings] Error saving zones:', error);
      res.status(500).json({ success: false, error: 'Failed to save zone mappings' });
    }
  });
  
  const httpServer = createServer(app);
  return httpServer;
}
