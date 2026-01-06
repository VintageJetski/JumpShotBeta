/**
 * Centralized Raw Data Cache
 * 
 * Caches raw Supabase data (player stats, clutch data, round data) to avoid
 * redundant database queries when weight configurations change.
 * 
 * Cache Keys: (eventFilter, rosterVersion)
 * TTL: 1 hour (data rarely changes, but we want fresh tournament data eventually)
 */

import crypto from 'crypto';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  eventFilter: string;
  rosterVersion: string;
}

interface CacheStats {
  hits: number;
  misses: number;
  entries: number;
  oldestEntry?: number;
  newestEntry?: number;
}

// Interface for managed players data from Supabase
export interface ManagedPlayerData {
  id: number;
  name: string;
  team: string;
  steamId: string | null;
  tRole: string;
  ctRole: string;
  igl: boolean;
  isActive: boolean;
  playerImageUrl: string | null;
  countryCode: string | null;
  age: number | null;
  price: number | null;
  contractEnd: string | null;
  specialistMaps: string[] | null;
}

class DataCache {
  private playerStatsCache = new Map<string, CacheEntry<any[]>>();
  private clutchDataCache = new Map<string, CacheEntry<any[]>>();
  private roundDataCache = new Map<string, CacheEntry<any[]>>();
  private managedPlayersCache: { data: ManagedPlayerData[]; timestamp: number } | null = null;
  private activeManagedPlayersCache: { data: ManagedPlayerData[]; timestamp: number } | null = null;
  
  private readonly TTL = 30 * 24 * 60 * 60 * 1000; // 30 days - cache persists until manual refresh
  private readonly MANAGED_PLAYERS_TTL = 30 * 24 * 60 * 60 * 1000; // 30 days - cache persists until manual refresh
  private readonly ROSTER_VERSION_MEMO_TTL = 2000; // 2 seconds - request-scoped memoization
  
  // Request-scoped memoization for roster version (avoids redundant DB queries)
  private rosterVersionMemo: { version: string; timestamp: number } | null = null;
  
  private stats = {
    playerStats: { hits: 0, misses: 0 },
    clutchData: { hits: 0, misses: 0 },
    roundData: { hits: 0, misses: 0 },
    rosterVersionQueries: 0,
    rosterVersionMemoHits: 0
  };

  /**
   * Generate cache key from event filter, roster version, and optional roster constraint
   * @param eventFilter - Event filter string
   * @param rosterVersion - Global roster state hash
   * @param rosterConstraint - Optional hash of specific player subset (for team-scoped requests)
   */
  private generateKey(eventFilter: string, rosterVersion: string, rosterConstraint?: string): string {
    if (rosterConstraint) {
      return `${eventFilter}::${rosterVersion}::${rosterConstraint}`;
    }
    return `${eventFilter}::${rosterVersion}`;
  }

  /**
   * Check if cache entry is still valid
   */
  private isValid(entry: CacheEntry<any>): boolean {
    return Date.now() - entry.timestamp < this.TTL;
  }

  /**
   * Get roster version hash from managed_players state
   * Uses the cached Supabase managed players data with request-scoped memoization (2s TTL)
   * to avoid redundant queries when multiple loaders run in the same request
   */
  async getRosterVersion(): Promise<string> {
    // Check memo cache first
    if (this.rosterVersionMemo && Date.now() - this.rosterVersionMemo.timestamp < this.ROSTER_VERSION_MEMO_TTL) {
      this.stats.rosterVersionMemoHits++;
      return this.rosterVersionMemo.version;
    }
    
    // Memo cache miss or expired - use cached Supabase managed players
    this.stats.rosterVersionQueries++;
    
    // First check if we have cached managed players from Supabase
    const cachedPlayers = this.getManagedPlayersFromCache();
    let players: Array<{ steamId: string | null; name: string; team: string; tRole: string; ctRole: string; igl: boolean; isActive: boolean }>;
    
    if (cachedPlayers) {
      // Use cached Supabase data
      players = cachedPlayers;
    } else {
      // Cache miss - need to load from Supabase (will be done by supabaseDataLoader and cached)
      // For now, return a temporary version that will be updated when data loads
      // This prevents circular dependency between getRosterVersion and loadManagedPlayers
      const tempVersion = 'vc9e088'; // Stable default version for cold starts
      this.rosterVersionMemo = {
        version: tempVersion,
        timestamp: Date.now()
      };
      return tempVersion;
    }
    
    // Create deterministic hash of roster state
    const rosterString = JSON.stringify(players.map(p => ({
      steamId: p.steamId || '',
      name: p.name,
      team: p.team,
      tRole: p.tRole,
      ctRole: p.ctRole,
      igl: p.igl,
      isActive: p.isActive
    })).sort((a, b) => 
      a.steamId.localeCompare(b.steamId)
    ));
    
    const version = 'v' + crypto.createHash('md5').update(rosterString).digest('hex').substring(0, 7);
    
    // Update memo cache
    this.rosterVersionMemo = {
      version,
      timestamp: Date.now()
    };
    
    return version;
  }

  /**
   * Get managed players directly from cache (no async Supabase call)
   * Used internally by getRosterVersion to avoid circular dependencies
   */
  getManagedPlayersFromCache(): Array<{ steamId: string | null; name: string; team: string; tRole: string; ctRole: string; igl: boolean; isActive: boolean }> | null {
    // Check all managed players cache (simple object, not Map)
    if (this.managedPlayersCache && Date.now() - this.managedPlayersCache.timestamp < this.MANAGED_PLAYERS_TTL) {
      return this.managedPlayersCache.data;
    }
    
    // Check active managed players cache
    if (this.activeManagedPlayersCache && Date.now() - this.activeManagedPlayersCache.timestamp < this.MANAGED_PLAYERS_TTL) {
      return this.activeManagedPlayersCache.data;
    }
    
    return null;
  }

  /**
   * Generate hash for roster constraint (subset of players)
   * @param steamIds - Array of steam IDs to hash
   */
  hashRosterConstraint(steamIds: string[]): string {
    if (!steamIds || steamIds.length === 0) {
      return '';
    }
    // Sort for deterministic hashing
    const sorted = [...steamIds].sort();
    const constraintString = JSON.stringify(sorted);
    return crypto.createHash('md5').update(constraintString).digest('hex').substring(0, 8);
  }

  /**
   * Get cached player stats or return null if cache miss
   * @param rosterConstraintIds - Optional steamIds array for team-scoped requests
   */
  async getPlayerStats(eventFilter: string, rosterVersion?: string, rosterConstraintIds?: string[]): Promise<any[] | null> {
    const version = rosterVersion || await this.getRosterVersion();
    const constraint = rosterConstraintIds ? this.hashRosterConstraint(rosterConstraintIds) : '';
    const key = this.generateKey(eventFilter, version, constraint);
    const entry = this.playerStatsCache.get(key);
    
    if (entry && this.isValid(entry)) {
      this.stats.playerStats.hits++;
      const scope = constraint ? `team-scoped c${constraint.substring(0, 6)}` : 'full-roster';
      console.log(`✅ [DataCache] Player stats HIT for ${eventFilter} (roster v${version.substring(0, 6)}, ${scope})`);
      return entry.data;
    }
    
    this.stats.playerStats.misses++;
    const scope = constraint ? `team-scoped c${constraint.substring(0, 6)}` : 'full-roster';
    console.log(`❌ [DataCache] Player stats MISS for ${eventFilter} (roster v${version.substring(0, 6)}, ${scope})`);
    return null;
  }

  /**
   * Cache player stats data
   * @param rosterConstraintIds - Optional steamIds array for team-scoped requests
   */
  async setPlayerStats(eventFilter: string, data: any[], rosterVersion?: string, rosterConstraintIds?: string[]): Promise<void> {
    const version = rosterVersion || await this.getRosterVersion();
    const constraint = rosterConstraintIds ? this.hashRosterConstraint(rosterConstraintIds) : '';
    const key = this.generateKey(eventFilter, version, constraint);
    
    this.playerStatsCache.set(key, {
      data,
      timestamp: Date.now(),
      eventFilter,
      rosterVersion: version
    });
    
    const scope = constraint ? `team-scoped c${constraint.substring(0, 6)}` : 'full-roster';
    console.log(`💾 [DataCache] Cached ${data.length} player stats for ${eventFilter} (roster v${version.substring(0, 6)}, ${scope})`);
  }

  /**
   * Get cached clutch data or return null if cache miss
   * @param rosterConstraintIds - Optional steamIds array for team-scoped requests
   */
  async getClutchData(eventFilter: string, rosterVersion?: string, rosterConstraintIds?: string[]): Promise<any[] | null> {
    const version = rosterVersion || await this.getRosterVersion();
    const constraint = rosterConstraintIds ? this.hashRosterConstraint(rosterConstraintIds) : '';
    const key = this.generateKey(eventFilter, version, constraint);
    const entry = this.clutchDataCache.get(key);
    
    if (entry && this.isValid(entry)) {
      this.stats.clutchData.hits++;
      const scope = constraint ? `team-scoped c${constraint.substring(0, 6)}` : 'full-roster';
      console.log(`✅ [DataCache] Clutch data HIT for ${eventFilter} (roster v${version.substring(0, 6)}, ${scope})`);
      return entry.data;
    }
    
    this.stats.clutchData.misses++;
    const scope = constraint ? `team-scoped c${constraint.substring(0, 6)}` : 'full-roster';
    console.log(`❌ [DataCache] Clutch data MISS for ${eventFilter} (roster v${version.substring(0, 6)}, ${scope})`);
    return null;
  }

  /**
   * Cache clutch data
   * @param rosterConstraintIds - Optional steamIds array for team-scoped requests
   */
  async setClutchData(eventFilter: string, data: any[], rosterVersion?: string, rosterConstraintIds?: string[]): Promise<void> {
    const version = rosterVersion || await this.getRosterVersion();
    const constraint = rosterConstraintIds ? this.hashRosterConstraint(rosterConstraintIds) : '';
    const key = this.generateKey(eventFilter, version, constraint);
    
    this.clutchDataCache.set(key, {
      data,
      timestamp: Date.now(),
      eventFilter,
      rosterVersion: version
    });
    
    const scope = constraint ? `team-scoped c${constraint.substring(0, 6)}` : 'full-roster';
    console.log(`💾 [DataCache] Cached ${data.length} clutch records for ${eventFilter} (roster v${version.substring(0, 6)}, ${scope})`);
  }

  /**
   * Get cached round data or return null if cache miss
   */
  async getRoundData(eventFilter: string, rosterVersion?: string): Promise<any[] | null> {
    const version = rosterVersion || await this.getRosterVersion();
    const key = this.generateKey(eventFilter, version);
    const entry = this.roundDataCache.get(key);
    
    if (entry && this.isValid(entry)) {
      this.stats.roundData.hits++;
      console.log(`✅ [DataCache] Round data HIT for ${eventFilter} (roster v${version.substring(0, 6)})`);
      return entry.data;
    }
    
    this.stats.roundData.misses++;
    console.log(`❌ [DataCache] Round data MISS for ${eventFilter} (roster v${version.substring(0, 6)})`);
    return null;
  }

  /**
   * Cache round data
   */
  async setRoundData(eventFilter: string, data: any[], rosterVersion?: string): Promise<void> {
    const version = rosterVersion || await this.getRosterVersion();
    const key = this.generateKey(eventFilter, version);
    
    this.roundDataCache.set(key, {
      data,
      timestamp: Date.now(),
      eventFilter,
      rosterVersion: version
    });
    
    console.log(`💾 [DataCache] Cached ${data.length} rounds for ${eventFilter} (roster v${version.substring(0, 6)})`);
  }

  /**
   * Get cached managed players (all) or return null if cache miss
   */
  getManagedPlayers(): ManagedPlayerData[] | null {
    if (this.managedPlayersCache && Date.now() - this.managedPlayersCache.timestamp < this.MANAGED_PLAYERS_TTL) {
      console.log(`✅ [DataCache] Managed players HIT (${this.managedPlayersCache.data.length} players)`);
      return this.managedPlayersCache.data;
    }
    console.log(`❌ [DataCache] Managed players MISS`);
    return null;
  }

  /**
   * Cache managed players (all)
   */
  setManagedPlayers(data: ManagedPlayerData[]): void {
    this.managedPlayersCache = {
      data,
      timestamp: Date.now()
    };
    console.log(`💾 [DataCache] Cached ${data.length} managed players (all)`);
  }

  /**
   * Get cached active managed players or return null if cache miss
   */
  getActiveManagedPlayers(): ManagedPlayerData[] | null {
    if (this.activeManagedPlayersCache && Date.now() - this.activeManagedPlayersCache.timestamp < this.MANAGED_PLAYERS_TTL) {
      console.log(`✅ [DataCache] Active managed players HIT (${this.activeManagedPlayersCache.data.length} players)`);
      return this.activeManagedPlayersCache.data;
    }
    console.log(`❌ [DataCache] Active managed players MISS`);
    return null;
  }

  /**
   * Cache active managed players
   */
  setActiveManagedPlayers(data: ManagedPlayerData[]): void {
    this.activeManagedPlayersCache = {
      data,
      timestamp: Date.now()
    };
    console.log(`💾 [DataCache] Cached ${data.length} active managed players`);
  }

  /**
   * Clear managed players caches (when data is updated locally)
   */
  clearManagedPlayersCache(): void {
    this.managedPlayersCache = null;
    this.activeManagedPlayersCache = null;
    console.log(`🗑️  [DataCache] Cleared managed players caches`);
  }

  /**
   * Clear all caches (useful when roster changes or manual invalidation needed)
   */
  clearAll(): void {
    const totalEntries = this.playerStatsCache.size + this.clutchDataCache.size + this.roundDataCache.size;
    
    this.playerStatsCache.clear();
    this.clutchDataCache.clear();
    this.roundDataCache.clear();
    this.managedPlayersCache = null;
    this.activeManagedPlayersCache = null;
    
    console.log(`🗑️  [DataCache] Cleared all caches (${totalEntries} entries removed + managed players)`);
  }

  /**
   * Clear cache entries for specific event filter
   */
  clearEventFilter(eventFilter: string): void {
    let removed = 0;
    
    for (const key of Array.from(this.playerStatsCache.keys())) {
      const entry = this.playerStatsCache.get(key);
      if (entry && entry.eventFilter === eventFilter) {
        this.playerStatsCache.delete(key);
        removed++;
      }
    }
    
    for (const key of Array.from(this.clutchDataCache.keys())) {
      const entry = this.clutchDataCache.get(key);
      if (entry && entry.eventFilter === eventFilter) {
        this.clutchDataCache.delete(key);
        removed++;
      }
    }
    
    for (const key of Array.from(this.roundDataCache.keys())) {
      const entry = this.roundDataCache.get(key);
      if (entry && entry.eventFilter === eventFilter) {
        this.roundDataCache.delete(key);
        removed++;
      }
    }
    
    console.log(`🗑️  [DataCache] Cleared ${removed} entries for event filter: ${eventFilter}`);
  }

  /**
   * Clear cache entries for specific roster version
   */
  clearRosterVersion(rosterVersion: string): void {
    let removed = 0;
    
    for (const key of Array.from(this.playerStatsCache.keys())) {
      const entry = this.playerStatsCache.get(key);
      if (entry && entry.rosterVersion === rosterVersion) {
        this.playerStatsCache.delete(key);
        removed++;
      }
    }
    
    for (const key of Array.from(this.clutchDataCache.keys())) {
      const entry = this.clutchDataCache.get(key);
      if (entry && entry.rosterVersion === rosterVersion) {
        this.clutchDataCache.delete(key);
        removed++;
      }
    }
    
    for (const key of Array.from(this.roundDataCache.keys())) {
      const entry = this.roundDataCache.get(key);
      if (entry && entry.rosterVersion === rosterVersion) {
        this.roundDataCache.delete(key);
        removed++;
      }
    }
    
    console.log(`🗑️  [DataCache] Cleared ${removed} entries for roster version: ${rosterVersion.substring(0, 6)}`);
  }

  /**
   * Remove expired entries
   */
  pruneExpired(): number {
    let removed = 0;
    const now = Date.now();
    
    for (const key of Array.from(this.playerStatsCache.keys())) {
      const entry = this.playerStatsCache.get(key);
      if (entry && now - entry.timestamp >= this.TTL) {
        this.playerStatsCache.delete(key);
        removed++;
      }
    }
    
    for (const key of Array.from(this.clutchDataCache.keys())) {
      const entry = this.clutchDataCache.get(key);
      if (entry && now - entry.timestamp >= this.TTL) {
        this.clutchDataCache.delete(key);
        removed++;
      }
    }
    
    for (const key of Array.from(this.roundDataCache.keys())) {
      const entry = this.roundDataCache.get(key);
      if (entry && now - entry.timestamp >= this.TTL) {
        this.roundDataCache.delete(key);
        removed++;
      }
    }
    
    if (removed > 0) {
      console.log(`🗑️  [DataCache] Pruned ${removed} expired entries`);
    }
    
    return removed;
  }

  /**
   * Get cache statistics including roster version memoization metrics
   */
  getStats(): {
    playerStats: CacheStats;
    clutchData: CacheStats;
    roundData: CacheStats;
    totalHits: number;
    totalMisses: number;
    hitRate: number;
    rosterVersionQueries: number;
    rosterVersionMemoHits: number;
    rosterVersionMemoHitRate: number;
  } {
    const getMapStats = (map: Map<string, CacheEntry<any>>): CacheStats => {
      const timestamps = Array.from(map.values()).map(e => e.timestamp);
      return {
        hits: 0,
        misses: 0,
        entries: map.size,
        oldestEntry: timestamps.length > 0 ? Math.min(...timestamps) : undefined,
        newestEntry: timestamps.length > 0 ? Math.max(...timestamps) : undefined
      };
    };

    const totalHits = this.stats.playerStats.hits + this.stats.clutchData.hits + this.stats.roundData.hits;
    const totalMisses = this.stats.playerStats.misses + this.stats.clutchData.misses + this.stats.roundData.misses;
    const hitRate = totalHits + totalMisses > 0 ? (totalHits / (totalHits + totalMisses)) * 100 : 0;

    const totalRosterVersionCalls = this.stats.rosterVersionQueries + this.stats.rosterVersionMemoHits;
    const rosterVersionMemoHitRate = totalRosterVersionCalls > 0 
      ? (this.stats.rosterVersionMemoHits / totalRosterVersionCalls) * 100 
      : 0;

    return {
      playerStats: {
        ...getMapStats(this.playerStatsCache),
        hits: this.stats.playerStats.hits,
        misses: this.stats.playerStats.misses
      },
      clutchData: {
        ...getMapStats(this.clutchDataCache),
        hits: this.stats.clutchData.hits,
        misses: this.stats.clutchData.misses
      },
      roundData: {
        ...getMapStats(this.roundDataCache),
        hits: this.stats.roundData.hits,
        misses: this.stats.roundData.misses
      },
      totalHits,
      totalMisses,
      hitRate,
      rosterVersionQueries: this.stats.rosterVersionQueries,
      rosterVersionMemoHits: this.stats.rosterVersionMemoHits,
      rosterVersionMemoHitRate
    };
  }
}

// Singleton instance
export const dataCache = new DataCache();

// Auto-prune expired entries every 15 minutes
setInterval(() => {
  dataCache.pruneExpired();
}, 15 * 60 * 1000);
