/**
 * PIV/TIR Calculation Results Cache
 * 
 * Caches computed PIV and TIR values to avoid redundant calculations when
 * the same weights are used. Automatically invalidates when weight versions
 * or roster versions change.
 * 
 * Cache Keys: (eventFilter, weightVersion, rosterVersion)
 * TTL: 2 hours (calculations are deterministic for given inputs)
 */

interface PIVCacheEntry {
  data: any[];
  timestamp: number;
  eventFilter: string;
  weightVersion: string;
  rosterVersion: string;
}

interface TIRCacheEntry {
  data: any[];
  timestamp: number;
  eventFilter: string;
  weightVersion: string;
  rosterVersion: string;
}

interface CalculationCacheStats {
  hits: number;
  misses: number;
  entries: number;
  hitRate: number;
}

class CalculationCache {
  private pivCache = new Map<string, PIVCacheEntry>();
  private tirCache = new Map<string, TIRCacheEntry>();
  
  private readonly TTL = 2 * 60 * 60 * 1000; // 2 hours
  
  private stats = {
    piv: { hits: 0, misses: 0 },
    tir: { hits: 0, misses: 0 }
  };

  /**
   * Generate cache key from filter, weight version, and roster version
   */
  private generateKey(eventFilter: string, weightVersion: string, rosterVersion: string): string {
    return `${eventFilter}::${weightVersion}::${rosterVersion}`;
  }

  /**
   * Check if cache entry is still valid
   */
  private isValid(entry: PIVCacheEntry | TIRCacheEntry): boolean {
    return Date.now() - entry.timestamp < this.TTL;
  }

  /**
   * Get cached PIV results or return null if cache miss
   */
  getPIVResults(
    eventFilter: string,
    weightVersion: string,
    rosterVersion: string
  ): any[] | null {
    const key = this.generateKey(eventFilter, weightVersion, rosterVersion);
    const entry = this.pivCache.get(key);
    
    if (entry && this.isValid(entry)) {
      this.stats.piv.hits++;
      console.log(`✅ [CalculationCache] PIV HIT for ${eventFilter} (weight: ${weightVersion.substring(0, 6)}, roster: ${rosterVersion.substring(0, 6)})`);
      return entry.data;
    }
    
    this.stats.piv.misses++;
    console.log(`❌ [CalculationCache] PIV MISS for ${eventFilter} (weight: ${weightVersion.substring(0, 6)}, roster: ${rosterVersion.substring(0, 6)})`);
    return null;
  }

  /**
   * Cache PIV calculation results
   */
  setPIVResults(
    eventFilter: string,
    weightVersion: string,
    rosterVersion: string,
    data: any[]
  ): void {
    const key = this.generateKey(eventFilter, weightVersion, rosterVersion);
    
    this.pivCache.set(key, {
      data,
      timestamp: Date.now(),
      eventFilter,
      weightVersion,
      rosterVersion
    });
    
    console.log(`💾 [CalculationCache] Cached ${data.length} PIV results for ${eventFilter} (weight: ${weightVersion.substring(0, 6)}, roster: ${rosterVersion.substring(0, 6)})`);
  }

  /**
   * Get cached TIR results or return null if cache miss
   */
  getTIRResults(
    eventFilter: string,
    weightVersion: string,
    rosterVersion: string
  ): any[] | null {
    const key = this.generateKey(eventFilter, weightVersion, rosterVersion);
    const entry = this.tirCache.get(key);
    
    if (entry && this.isValid(entry)) {
      this.stats.tir.hits++;
      console.log(`✅ [CalculationCache] TIR HIT for ${eventFilter} (weight: ${weightVersion.substring(0, 6)}, roster: ${rosterVersion.substring(0, 6)})`);
      return entry.data;
    }
    
    this.stats.tir.misses++;
    console.log(`❌ [CalculationCache] TIR MISS for ${eventFilter} (weight: ${weightVersion.substring(0, 6)}, roster: ${rosterVersion.substring(0, 6)})`);
    return null;
  }

  /**
   * Cache TIR calculation results
   */
  setTIRResults(
    eventFilter: string,
    weightVersion: string,
    rosterVersion: string,
    data: any[]
  ): void {
    const key = this.generateKey(eventFilter, weightVersion, rosterVersion);
    
    this.tirCache.set(key, {
      data,
      timestamp: Date.now(),
      eventFilter,
      weightVersion,
      rosterVersion
    });
    
    console.log(`💾 [CalculationCache] Cached ${data.length} TIR results for ${eventFilter} (weight: ${weightVersion.substring(0, 6)}, roster: ${rosterVersion.substring(0, 6)})`);
  }

  /**
   * Clear all caches
   */
  clearAll(): void {
    const totalEntries = this.pivCache.size + this.tirCache.size;
    
    this.pivCache.clear();
    this.tirCache.clear();
    
    console.log(`🗑️  [CalculationCache] Cleared all caches (${totalEntries} entries removed)`);
  }

  /**
   * Clear PIV cache entries for specific weight version
   */
  clearPIVByWeightVersion(weightVersion: string): void {
    let removed = 0;
    
    for (const key of Array.from(this.pivCache.keys())) {
      const entry = this.pivCache.get(key);
      if (entry && entry.weightVersion === weightVersion) {
        this.pivCache.delete(key);
        removed++;
      }
    }
    
    console.log(`🗑️  [CalculationCache] Cleared ${removed} PIV entries for weight version: ${weightVersion.substring(0, 6)}`);
  }

  /**
   * Clear TIR cache entries for specific weight version
   */
  clearTIRByWeightVersion(weightVersion: string): void {
    let removed = 0;
    
    for (const key of Array.from(this.tirCache.keys())) {
      const entry = this.tirCache.get(key);
      if (entry && entry.weightVersion === weightVersion) {
        this.tirCache.delete(key);
        removed++;
      }
    }
    
    console.log(`🗑️  [CalculationCache] Cleared ${removed} TIR entries for weight version: ${weightVersion.substring(0, 6)}`);
  }

  /**
   * Clear cache entries for specific roster version
   */
  clearByRosterVersion(rosterVersion: string): void {
    let removed = 0;
    
    for (const key of Array.from(this.pivCache.keys())) {
      const entry = this.pivCache.get(key);
      if (entry && entry.rosterVersion === rosterVersion) {
        this.pivCache.delete(key);
        removed++;
      }
    }
    
    for (const key of Array.from(this.tirCache.keys())) {
      const entry = this.tirCache.get(key);
      if (entry && entry.rosterVersion === rosterVersion) {
        this.tirCache.delete(key);
        removed++;
      }
    }
    
    console.log(`🗑️  [CalculationCache] Cleared ${removed} entries for roster version: ${rosterVersion.substring(0, 6)}`);
  }

  /**
   * Clear cache entries for specific event filter
   */
  clearByEventFilter(eventFilter: string): void {
    let removed = 0;
    
    for (const key of Array.from(this.pivCache.keys())) {
      const entry = this.pivCache.get(key);
      if (entry && entry.eventFilter === eventFilter) {
        this.pivCache.delete(key);
        removed++;
      }
    }
    
    for (const key of Array.from(this.tirCache.keys())) {
      const entry = this.tirCache.get(key);
      if (entry && entry.eventFilter === eventFilter) {
        this.tirCache.delete(key);
        removed++;
      }
    }
    
    console.log(`🗑️  [CalculationCache] Cleared ${removed} entries for event filter: ${eventFilter}`);
  }

  /**
   * Remove expired entries
   */
  pruneExpired(): number {
    let removed = 0;
    const now = Date.now();
    
    for (const key of Array.from(this.pivCache.keys())) {
      const entry = this.pivCache.get(key);
      if (entry && now - entry.timestamp >= this.TTL) {
        this.pivCache.delete(key);
        removed++;
      }
    }
    
    for (const key of Array.from(this.tirCache.keys())) {
      const entry = this.tirCache.get(key);
      if (entry && now - entry.timestamp >= this.TTL) {
        this.tirCache.delete(key);
        removed++;
      }
    }
    
    if (removed > 0) {
      console.log(`🗑️  [CalculationCache] Pruned ${removed} expired entries`);
    }
    
    return removed;
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    piv: CalculationCacheStats;
    tir: CalculationCacheStats;
    totalHits: number;
    totalMisses: number;
    overallHitRate: number;
  } {
    const pivHitRate = this.stats.piv.hits + this.stats.piv.misses > 0
      ? (this.stats.piv.hits / (this.stats.piv.hits + this.stats.piv.misses)) * 100
      : 0;

    const tirHitRate = this.stats.tir.hits + this.stats.tir.misses > 0
      ? (this.stats.tir.hits / (this.stats.tir.hits + this.stats.tir.misses)) * 100
      : 0;

    const totalHits = this.stats.piv.hits + this.stats.tir.hits;
    const totalMisses = this.stats.piv.misses + this.stats.tir.misses;
    const overallHitRate = totalHits + totalMisses > 0
      ? (totalHits / (totalHits + totalMisses)) * 100
      : 0;

    return {
      piv: {
        hits: this.stats.piv.hits,
        misses: this.stats.piv.misses,
        entries: this.pivCache.size,
        hitRate: pivHitRate
      },
      tir: {
        hits: this.stats.tir.hits,
        misses: this.stats.tir.misses,
        entries: this.tirCache.size,
        hitRate: tirHitRate
      },
      totalHits,
      totalMisses,
      overallHitRate
    };
  }
}

// Singleton instance
export const calculationCache = new CalculationCache();

// Auto-prune expired entries every 30 minutes
setInterval(() => {
  calculationCache.pruneExpired();
}, 30 * 60 * 1000);
