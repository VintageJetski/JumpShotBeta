import { PlayerWithPIV, TeamWithTIR, TeamRoundMetrics } from '@shared/schema';

interface PersistedCacheData {
  players: PlayerWithPIV[];
  teams: TeamWithTIR[];
  roundMetrics: Record<string, TeamRoundMetrics>;
  timestamp: number;
  version: string;
}

const BUCKET_NAME = 'app-cache';
const CACHE_FILE = 'precomputed-cache.json';

async function getSupabaseClient() {
  const { createClient } = await import('@supabase/supabase-js');
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error('Supabase credentials not configured');
  return createClient(url, key);
}

export async function savePersistedCache(
  players: PlayerWithPIV[],
  teams: TeamWithTIR[],
  roundMetrics: Map<string, TeamRoundMetrics>,
  version: string
): Promise<void> {
  try {
    const supabase = await getSupabaseClient();
    
    const data: PersistedCacheData = {
      players,
      teams,
      roundMetrics: Object.fromEntries(roundMetrics),
      timestamp: Date.now(),
      version
    };
    
    const jsonStr = JSON.stringify(data);
    const sizeMB = (jsonStr.length / (1024 * 1024)).toFixed(2);
    console.log(`💾 [CachePersistence] Saving cache to Supabase storage (${sizeMB}MB)...`);
    
    const { error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(CACHE_FILE, jsonStr, {
        contentType: 'application/json',
        upsert: true
      });
    
    if (error) throw error;
    
    console.log(`✅ [CachePersistence] Cache saved: ${players.length} players, ${teams.length} teams, ${roundMetrics.size} team metrics`);
  } catch (error) {
    console.error('❌ [CachePersistence] Failed to save cache:', error instanceof Error ? error.message : error);
  }
}

export async function loadPersistedCache(): Promise<PersistedCacheData | null> {
  try {
    const supabase = await getSupabaseClient();
    
    console.log('📂 [CachePersistence] Checking for persisted cache in Supabase storage...');
    
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .download(CACHE_FILE);
    
    if (error || !data) {
      console.log('📂 [CachePersistence] No persisted cache found (first run or cleared)');
      return null;
    }
    
    const text = await data.text();
    const parsed: PersistedCacheData = JSON.parse(text);
    
    if (!parsed.players?.length || !parsed.teams?.length) {
      console.log('⚠️ [CachePersistence] Persisted cache is empty/corrupted, ignoring');
      return null;
    }
    
    const ageHours = ((Date.now() - parsed.timestamp) / (1000 * 60 * 60)).toFixed(1);
    const cachedDate = new Date(parsed.timestamp).toISOString();
    console.log(`✅ [CachePersistence] Found persisted cache from ${cachedDate} (${ageHours}h ago)`);
    console.log(`   📊 ${parsed.players.length} players, ${parsed.teams.length} teams, ${Object.keys(parsed.roundMetrics).length} team metrics`);
    
    return parsed;
  } catch (error) {
    console.error('❌ [CachePersistence] Failed to load persisted cache:', error instanceof Error ? error.message : error);
    return null;
  }
}

export async function clearPersistedCache(): Promise<void> {
  try {
    const supabase = await getSupabaseClient();
    await supabase.storage.from(BUCKET_NAME).remove([CACHE_FILE]);
    console.log('🗑️ [CachePersistence] Persisted cache cleared');
  } catch (error) {
    console.error('❌ [CachePersistence] Failed to clear persisted cache:', error instanceof Error ? error.message : error);
  }
}
