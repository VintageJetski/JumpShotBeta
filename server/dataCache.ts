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

class DataCache {
  private playerStatsCache = new Map<string, CacheEntry<any[]>>();
  private clutchDataCache = new Map<string, CacheEntry<any[]>>();
  private roundDataCache = new Map<string, CacheEntry<any[]>>();
  
  private readonly TTL = 60 * 60 * 1000; // 1 hour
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
   * Uses request-scoped memoization (2s TTL) to avoid redundant DB queries
   * when multiple loaders run in the same request
   */
  async getRosterVersion(): Promise<string> {
    // Check memo cache first
    if (this.rosterVersionMemo && Date.now() - this.rosterVersionMemo.timestamp < this.ROSTER_VERSION_MEMO_TTL) {
      this.stats.rosterVersionMemoHits++;
      return this.rosterVersionMemo.version;
    }
    
    // Memo cache miss or expired - query database
    this.stats.rosterVersionQueries++;
    const { db } = await import('./db');
    const { managedPlayers } = await import('@shared/schema');
    
    const players = await db.select({
      steamId: managedPlayers.steamId,
      name: managedPlayers.name,
      team: managedPlayers.team,
      tRole: managedPlayers.tRole,
      ctRole: managedPlayers.ctRole,
      igl: managedPlayers.igl,
      isActive: managedPlayers.isActive
    }).from(managedPlayers);
    
    // Create deterministic hash of roster state
    const rosterString = JSON.stringify(players.sort((a, b) => 
      a.steamId.localeCompare(b.steamId)
    ));
    
    const version = crypto.createHash('md5').update(rosterString).digest('hex').substring(0, 8);
    
    // Update memo cache
    this.rosterVersionMemo = {
      version,
      timestamp: Date.now()
    };
    
    return version;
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
   * Clear all caches (useful when roster changes or manual invalidation needed)
   */
  clearAll(): void {
    const totalEntries = this.playerStatsCache.size + this.clutchDataCache.size + this.roundDataCache.size;
    
    this.playerStatsCache.clear();
    this.clutchDataCache.clear();
    this.roundDataCache.clear();
    
    console.log(`🗑️  [DataCache] Cleared all caches (${totalEntries} entries removed)`);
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
