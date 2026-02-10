import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RefreshCw, Database, Clock, Users, Shield, Trash2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

interface CacheStats {
  playersCount: number;
  teamsCount: number;
  lastRefresh: number;
  version: string;
  isReady: boolean;
  refreshCount: number;
  averageRefreshTime: number;
  lastError?: string;
  initializationAttempts?: number;
  isInitializing?: boolean;
}

export default function AdminCachePage() {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshResult, setRefreshResult] = useState<{ success: boolean; message: string } | null>(null);
  const queryClient = useQueryClient();

  const { data: cacheStats, refetch: refetchStats } = useQuery<CacheStats>({
    queryKey: ['/api/precomputed-cache/stats'],
    queryFn: async () => {
      const res = await fetch('/api/precomputed-cache/stats');
      if (!res.ok) throw new Error('Failed to fetch cache stats');
      return res.json();
    },
    refetchInterval: 10000,
  });

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setRefreshResult(null);
    try {
      const res = await fetch('/api/precomputed-cache/refresh', { method: 'POST' });
      const data = await res.json();
      
      if (res.ok) {
        setRefreshResult({ success: true, message: data.message || 'Cache refreshed successfully' });
        queryClient.invalidateQueries({ queryKey: ['players-cached'] });
        queryClient.invalidateQueries({ queryKey: ['teams-cached'] });
      } else {
        setRefreshResult({ success: false, message: data.error || 'Refresh failed' });
      }
      
      refetchStats();
    } catch (error) {
      setRefreshResult({ success: false, message: error instanceof Error ? error.message : 'Unknown error' });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleClearPersisted = async () => {
    try {
      const res = await fetch('/api/precomputed-cache/clear-persisted', { method: 'POST' });
      const data = await res.json();
      setRefreshResult({ success: res.ok, message: data.message || 'Persisted cache cleared' });
    } catch (error) {
      setRefreshResult({ success: false, message: 'Failed to clear persisted cache' });
    }
  };

  const lastRefreshDate = cacheStats?.lastRefresh
    ? new Date(cacheStats.lastRefresh).toLocaleString()
    : 'Never';

  const cacheAge = cacheStats?.lastRefresh
    ? `${((Date.now() - cacheStats.lastRefresh) / (1000 * 60 * 60)).toFixed(1)} hours ago`
    : 'N/A';

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Cache Management</h1>
        <p className="text-sm text-gray-400 mt-1">
          Manage the precomputed data cache. Only refresh when new match data has been imported.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="glassmorphism border-blue-500/20">
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 text-blue-400" />
              <div>
                <p className="text-xs text-gray-400">Cached Players</p>
                <p className="text-xl font-bold text-white">{cacheStats?.playersCount || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="glassmorphism border-blue-500/20">
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <Shield className="w-5 h-5 text-purple-400" />
              <div>
                <p className="text-xs text-gray-400">Cached Teams</p>
                <p className="text-xl font-bold text-white">{cacheStats?.teamsCount || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="glassmorphism border-blue-500/20">
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-green-400" />
              <div>
                <p className="text-xs text-gray-400">Cache Age</p>
                <p className="text-sm font-medium text-white">{cacheAge}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="glassmorphism border-blue-500/20">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Database className="w-5 h-5" />
            Cache Status
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-400">Status:</span>{' '}
              <span className={cacheStats?.isReady ? 'text-green-400' : 'text-yellow-400'}>
                {cacheStats?.isReady ? 'Ready' : cacheStats?.isInitializing ? 'Initializing...' : 'Not Ready'}
              </span>
            </div>
            <div>
              <span className="text-gray-400">Last Refresh:</span>{' '}
              <span className="text-white">{lastRefreshDate}</span>
            </div>
            <div>
              <span className="text-gray-400">Total Refreshes:</span>{' '}
              <span className="text-white">{cacheStats?.refreshCount || 0}</span>
            </div>
            <div>
              <span className="text-gray-400">Avg Refresh Time:</span>{' '}
              <span className="text-white">
                {cacheStats?.averageRefreshTime
                  ? `${(cacheStats.averageRefreshTime / 1000).toFixed(1)}s`
                  : 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-gray-400">Version:</span>{' '}
              <span className="text-white font-mono text-xs">{cacheStats?.version || 'none'}</span>
            </div>
          </div>

          {cacheStats?.lastError && (
            <div className="p-3 rounded bg-red-900/30 border border-red-500/30">
              <p className="text-sm text-red-300">Last Error: {cacheStats.lastError}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glassmorphism border-orange-500/20">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <RefreshCw className="w-5 h-5" />
            Actions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-4">
            <div className="flex-1">
              <h3 className="text-sm font-medium text-white">Full Cache Refresh</h3>
              <p className="text-xs text-gray-400 mt-1">
                Recomputes all PIV, TIR, and round metrics from Supabase data. Takes ~60-90 seconds.
                Only needed when new match data has been imported.
              </p>
            </div>
            <Button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="bg-blue-600 hover:bg-blue-700 min-w-[140px]"
            >
              {isRefreshing ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  Refreshing...
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Refresh Data
                </>
              )}
            </Button>
          </div>

          <div className="border-t border-gray-700 pt-4">
            <div className="flex items-start gap-4">
              <div className="flex-1">
                <h3 className="text-sm font-medium text-white">Clear Persisted Cache</h3>
                <p className="text-xs text-gray-400 mt-1">
                  Removes the persisted cache from storage. Next server restart will trigger a full recomputation.
                  Use this if cached data appears stale or corrupted.
                </p>
              </div>
              <Button
                onClick={handleClearPersisted}
                variant="outline"
                className="border-red-500/30 text-red-400 hover:bg-red-900/30 min-w-[140px]"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear Cache
              </Button>
            </div>
          </div>

          {refreshResult && (
            <div className={`p-3 rounded border ${refreshResult.success ? 'bg-green-900/30 border-green-500/30' : 'bg-red-900/30 border-red-500/30'}`}>
              <p className={`text-sm ${refreshResult.success ? 'text-green-300' : 'text-red-300'}`}>
                {refreshResult.message}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
