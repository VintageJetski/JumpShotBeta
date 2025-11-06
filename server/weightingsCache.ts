/**
 * PIV and TIR Weightings Cache
 * 
 * Loads weightings from shared files into memory at startup, eliminating
 * expensive file I/O and regex parsing on every request.
 * 
 * Generates version hashes to track weight changes for cache invalidation.
 */

import crypto from 'crypto';

interface PIVWeightingsWithVersion {
  componentWeights: Record<string, any>;
  formulaWeights: any;
  version: string;
}

interface TIRWeightingsWithVersion {
  weights: any;
  version: string;
}

class WeightingsCache {
  private pivWeightings: PIVWeightingsWithVersion | null = null;
  private tirWeightings: TIRWeightingsWithVersion | null = null;
  private initialized = false;

  /**
   * Generate version hash from weights object
   */
  private generateVersionHash(weights: any): string {
    const weightsString = JSON.stringify(weights, Object.keys(weights).sort());
    return crypto.createHash('md5').update(weightsString).digest('hex').substring(0, 8);
  }

  /**
   * Initialize cache by loading weightings from shared files
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    console.log('🔧 [WeightingsCache] Initializing weightings cache...');

    try {
      // Load PIV weightings
      const { completePivWeightings, pivFormulaWeights, roleSpecificWeights } = await import('../shared/pivWeightings.js');
      
      const componentWeights: Record<string, any> = {};
      completePivWeightings.forEach((comp: any) => {
        componentWeights[comp.id] = comp;
      });

      const formulaWeights = {
        rcsWeight: pivFormulaWeights.rcsWeight,
        basicScoreWeight: pivFormulaWeights.basicScoreWeight,
        icfMultiplier: pivFormulaWeights.icfMultiplier,
        scAdditive: pivFormulaWeights.scAdditive,
        osmMultiplier: pivFormulaWeights.osmMultiplier,
        roleSpecificWeights: roleSpecificWeights
      };

      const pivVersion = this.generateVersionHash({ componentWeights, formulaWeights });

      this.pivWeightings = {
        componentWeights,
        formulaWeights,
        version: pivVersion
      };

      console.log(`✅ [WeightingsCache] PIV weightings loaded (${Object.keys(componentWeights).length} components, version: ${pivVersion})`);

      // Load TIR weightings
      const { getCurrentTIRWeightings } = await import('../shared/tirWeightings.js');
      const tirWeights = getCurrentTIRWeightings();
      const tirVersion = this.generateVersionHash(tirWeights);

      this.tirWeightings = {
        weights: tirWeights,
        version: tirVersion
      };

      console.log(`✅ [WeightingsCache] TIR weightings loaded (version: ${tirVersion})`);

      this.initialized = true;
    } catch (error) {
      console.error('❌ [WeightingsCache] Failed to initialize:', error);
      throw error;
    }
  }

  /**
   * Get PIV weightings with version
   */
  getPIVWeightings(): PIVWeightingsWithVersion {
    if (!this.initialized || !this.pivWeightings) {
      throw new Error('WeightingsCache not initialized. Call initialize() first.');
    }
    return this.pivWeightings;
  }

  /**
   * Get TIR weightings with version
   */
  getTIRWeightings(): TIRWeightingsWithVersion {
    if (!this.initialized || !this.tirWeightings) {
      throw new Error('WeightingsCache not initialized. Call initialize() first.');
    }
    return this.tirWeightings;
  }

  /**
   * Reload PIV weightings from file and update version
   * Call this after weights are saved to disk
   */
  async reloadPIVWeightings(): Promise<string> {
    console.log('🔄 [WeightingsCache] Reloading PIV weightings from disk...');

    // ESM module reload: Use dynamic import with cache-busting query parameter
    const cacheBuster = `reload=${Date.now()}`;
    const { completePivWeightings, pivFormulaWeights, roleSpecificWeights } = await import(`../shared/pivWeightings.js?${cacheBuster}`);
    
    const componentWeights: Record<string, any> = {};
    completePivWeightings.forEach((comp: any) => {
      componentWeights[comp.id] = comp;
    });

    const formulaWeights = {
      rcsWeight: pivFormulaWeights.rcsWeight,
      basicScoreWeight: pivFormulaWeights.basicScoreWeight,
      icfMultiplier: pivFormulaWeights.icfMultiplier,
      scAdditive: pivFormulaWeights.scAdditive,
      osmMultiplier: pivFormulaWeights.osmMultiplier,
      roleSpecificWeights: roleSpecificWeights
    };

    const newVersion = this.generateVersionHash({ componentWeights, formulaWeights });

    this.pivWeightings = {
      componentWeights,
      formulaWeights,
      version: newVersion
    };

    console.log(`✅ [WeightingsCache] PIV weightings reloaded (version: ${newVersion})`);
    return newVersion;
  }

  /**
   * Reload TIR weightings from file and update version
   * Call this after weights are saved to disk
   */
  async reloadTIRWeightings(): Promise<string> {
    console.log('🔄 [WeightingsCache] Reloading TIR weightings from disk...');

    // ESM module reload: Use dynamic import with cache-busting query parameter
    const cacheBuster = `reload=${Date.now()}`;
    const { getCurrentTIRWeightings } = await import(`../shared/tirWeightings.js?${cacheBuster}`);
    const tirWeights = getCurrentTIRWeightings();
    const newVersion = this.generateVersionHash(tirWeights);

    this.tirWeightings = {
      weights: tirWeights,
      version: newVersion
    };

    console.log(`✅ [WeightingsCache] TIR weightings reloaded (version: ${newVersion})`);
    return newVersion;
  }

  /**
   * Get PIV version only (for quick checks)
   */
  getPIVVersion(): string {
    if (!this.initialized || !this.pivWeightings) {
      throw new Error('WeightingsCache not initialized');
    }
    return this.pivWeightings.version;
  }

  /**
   * Get TIR version only (for quick checks)
   */
  getTIRVersion(): string {
    if (!this.initialized || !this.tirWeightings) {
      throw new Error('WeightingsCache not initialized');
    }
    return this.tirWeightings.version;
  }

  /**
   * Check if initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get cache statistics
   */
  getStats() {
    return {
      initialized: this.initialized,
      pivVersion: this.pivWeightings?.version || null,
      tirVersion: this.tirWeightings?.version || null,
      pivComponentCount: this.pivWeightings ? Object.keys(this.pivWeightings.componentWeights).length : 0
    };
  }
}

// Singleton instance
export const weightingsCache = new WeightingsCache();
