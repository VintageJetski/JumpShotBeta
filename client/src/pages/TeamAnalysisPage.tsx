import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, Link } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Loader2, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import LazyPlayerImage from '@/components/ui/LazyPlayerImage';
import LazyTeamLogo from '@/components/ui/LazyTeamLogo';
import { useCoreData } from '@/contexts/CoreDataContext';
import type { TeamWithTIR, PlayerWithPIV, TeamRoundMetrics } from '@shared/schema';

interface ClutchScenario {
  attempts: number;
  wins: number;
  rate: number;
}

interface TeamClutchStats {
  totalClutches: number;
  clutchesWon: number;
  clutchConversionRate: number;
  clutchByScenario: Record<string, ClutchScenario>;
  clutchBySide: {
    ct: ClutchScenario;
    t: ClutchScenario;
  };
}

interface PlayerClutchBreakdown {
  steamId: string;
  playerName: string;
  totalClutches: number;
  clutchesWon: number;
  clutchConversionRate: number;
  clutchByScenario: Record<string, ClutchScenario>;
}

interface RoundDrilldownItem {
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

interface OpponentData {
  name: string;
  roundsPlayed: number;
  roundsWon: number;
  winRate: number;
}

interface TeamAnalysisData {
  teamName: string;
  roundMetrics: TeamRoundMetrics | null;
  clutchStats: TeamClutchStats;
  playerClutchBreakdown: PlayerClutchBreakdown[];
  roundDrilldown: Record<string, RoundDrilldownItem[]>;
  opponents: OpponentData[];
}

interface OpponentTendencyData {
  teamName: string;
  opponents: Array<{
    name: string;
    roundsPlayed: number;
    roundsWon: number;
    winRate: number;
    sitePreference: { aSitePlantRate: number | null; bSitePlantRate: number | null } | null;
    bombPlantRate: number | null;
    econMetrics: {
      ecoRoundWinRate: number | null;
      forceRoundWinRate: number | null;
      fullBuyWinRate: number | null;
      pistolRoundWinRate: number | null;
    } | null;
  }>;
}

interface StrengthWeakness {
  id: string;
  label: string;
  value: number;
  benchmark: number;
  type: 'strength' | 'weakness' | 'neutral';
  category: string;
  description: string;
  drilldownKey?: string;
}

function useLocalStorage<T>(key: string, initialValue: T): [T, (value: T) => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch {
      return initialValue;
    }
  });

  const setValue = (value: T) => {
    setStoredValue(value);
    window.localStorage.setItem(key, JSON.stringify(value));
  };

  return [storedValue, setValue];
}

function getIndicatorColor(value: number, benchmark: number, higherIsBetter = true): string {
  const diff = higherIsBetter ? value - benchmark : benchmark - value;
  const pct = benchmark > 0 ? (diff / benchmark) * 100 : 0;
  if (pct > 10) return 'text-green-400';
  if (pct > 0) return 'text-blue-400';
  if (pct > -10) return 'text-yellow-400';
  return 'text-red-400';
}

function getIndicatorBg(value: number, benchmark: number, higherIsBetter = true): string {
  const diff = higherIsBetter ? value - benchmark : benchmark - value;
  const pct = benchmark > 0 ? (diff / benchmark) * 100 : 0;
  if (pct > 10) return 'bg-green-500/10 border-green-500/20';
  if (pct > 0) return 'bg-blue-500/10 border-blue-500/20';
  if (pct > -10) return 'bg-yellow-500/10 border-yellow-500/20';
  return 'bg-red-500/10 border-red-500/20';
}

function formatPct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function formatRate(value: number): string {
  return `${value.toFixed(1)}%`;
}

function TeamOverview({ team, allPlayers, selectedPlayers, onPlayerToggle }: { team: TeamWithTIR; allPlayers: PlayerWithPIV[]; selectedPlayers: Set<string>; onPlayerToggle: (name: string) => void }) {
  const teamPlayers = allPlayers.filter(p => p.team === team.name);
  const playersWithTSidePIV = teamPlayers.filter(p => p.tSidePIV != null);
  const playersWithCTSidePIV = teamPlayers.filter(p => p.ctSidePIV != null);
  const avgTSidePIV = playersWithTSidePIV.length > 0 ? playersWithTSidePIV.reduce((sum, p) => sum + (p.tSidePIV || 0), 0) / playersWithTSidePIV.length : 0;
  const avgCTSidePIV = playersWithCTSidePIV.length > 0 ? playersWithCTSidePIV.reduce((sum, p) => sum + (p.ctSidePIV || 0), 0) / playersWithCTSidePIV.length : 0;

  const sortedPlayers = [...(team.players || [])].sort((a, b) => b.piv - a.piv);
  const filterActive = selectedPlayers.size > 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <LazyTeamLogo teamName={team.name} size="lg" />
          <div>
            <h2 className="text-2xl font-bold text-white">{team.name}</h2>
            <p className="text-sm text-gray-400">{team.players?.length || 0} players</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-center">
            <div className="text-2xl font-bold text-green-400">{team.tir?.toFixed(2) || '0.00'}</div>
            <div className="text-xs text-gray-500 uppercase tracking-wider">TIR</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-blue-400">{team.avgPIV?.toFixed(2) || '0.00'}</div>
            <div className="text-xs text-gray-500 uppercase tracking-wider">Avg PIV</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {sortedPlayers.map((player, idx) => {
          const playerDetail = teamPlayers.find(p => p.name === player.name);
          const isDimmed = filterActive && !selectedPlayers.has(player.name);
          const isSelected = filterActive && selectedPlayers.has(player.name);
          return (
            <Card
              key={player.name}
              onClick={() => onPlayerToggle(player.name)}
              className={`border cursor-pointer transition-all ${
                isSelected
                  ? 'border-purple-500/50 bg-purple-500/10 ring-1 ring-purple-500/30'
                  : isDimmed
                  ? 'border-gray-700/50 bg-gray-800/50 opacity-40'
                  : idx === 0
                  ? 'border-yellow-500/30 bg-yellow-500/5 hover:border-purple-500/30'
                  : 'border-gray-700/50 bg-gray-800/50 hover:border-purple-500/30'
              }`}
            >
              <CardContent className="p-3">
                <div className="flex items-center gap-2 mb-2">
                  <LazyPlayerImage playerName={player.name} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-white truncate">{player.name}</div>
                    <div className="text-xs text-gray-500">{player.tRole || 'Unknown'}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold text-white">{player.piv?.toFixed(2)}</span>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    PIV
                  </Badge>
                </div>
                {playerDetail && (
                  <div className="flex gap-2 mt-1.5 text-[10px] text-gray-500">
                    <span>T: {playerDetail.tSidePIV?.toFixed(2) || '—'}</span>
                    <span>CT: {playerDetail.ctSidePIV?.toFixed(2) || '—'}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      {filterActive && (
        <div className="flex justify-end">
          <button
            onClick={(e) => { e.stopPropagation(); onPlayerToggle('__clear__'); }}
            className="text-xs text-gray-500 hover:text-gray-300 underline"
          >
            Clear Filter
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Card className="border-gray-700/50 bg-gray-800/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-medium text-gray-300">T-Side Performance</span>
            </div>
            <div className="text-2xl font-bold text-white">{avgTSidePIV.toFixed(2)}</div>
            <div className="text-xs text-gray-500">Average T-Side PIV</div>
          </CardContent>
        </Card>
        <Card className="border-gray-700/50 bg-gray-800/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-medium text-gray-300">CT-Side Performance</span>
            </div>
            <div className="text-2xl font-bold text-white">{avgCTSidePIV.toFixed(2)}</div>
            <div className="text-xs text-gray-500">Average CT-Side PIV</div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StrengthWeaknessCard({
  item,
  drilldownRounds,
  isOpen,
  onToggle
}: {
  item: StrengthWeakness;
  drilldownRounds?: RoundDrilldownItem[];
  isOpen: boolean;
  onToggle: () => void;
}) {
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'W' | 'L'>('all');
  const iconColor = item.type === 'strength' ? 'text-green-400' : item.type === 'weakness' ? 'text-red-400' : 'text-gray-400';
  const borderColor = item.type === 'strength' ? 'border-green-500/20' : item.type === 'weakness' ? 'border-red-500/20' : 'border-gray-700/50';
  const bgColor = item.type === 'strength' ? 'bg-green-500/5' : item.type === 'weakness' ? 'bg-red-500/5' : 'bg-gray-800/50';
  const hasDrilldown = drilldownRounds && drilldownRounds.length > 0;

  const filteredRounds = hasDrilldown
    ? outcomeFilter === 'W' ? drilldownRounds.filter(r => r.won)
      : outcomeFilter === 'L' ? drilldownRounds.filter(r => !r.won)
      : drilldownRounds
    : [];

  return (
    <Card className={`border ${borderColor} ${bgColor} transition-all`}>
      <Collapsible open={isOpen} onOpenChange={onToggle}>
        <CollapsibleTrigger asChild>
          <CardContent className="p-4 cursor-pointer hover:bg-white/[0.02] transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 flex-1">
                <div className="flex-1">
                  <div className="text-sm font-medium text-white">{item.label}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{item.description}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className={`text-sm font-bold ${iconColor}`}>
                    {typeof item.value === 'number' && item.value <= 1 ? formatPct(item.value) : formatRate(item.value)}
                  </div>
                  <div className="text-[10px] text-gray-500">
                    avg: {typeof item.benchmark === 'number' && item.benchmark <= 1 ? formatPct(item.benchmark) : formatRate(item.benchmark)}
                  </div>
                </div>
                {hasDrilldown && (
                  isOpen ? <ChevronDown className="w-4 h-4 text-gray-500" /> : <ChevronRight className="w-4 h-4 text-gray-500" />
                )}
              </div>
            </div>
          </CardContent>
        </CollapsibleTrigger>
        {hasDrilldown && (
          <CollapsibleContent>
            <div className="px-4 pb-4 border-t border-white/5">
              <div className="mt-3 flex items-center justify-between mb-2">
                <div className="text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Round Details ({filteredRounds.length}{outcomeFilter !== 'all' ? `/${drilldownRounds.length}` : ''} rounds)
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={(e) => { e.stopPropagation(); setOutcomeFilter(outcomeFilter === 'W' ? 'all' : 'W'); }}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                      outcomeFilter === 'W'
                        ? 'bg-green-500/20 text-green-400 border border-green-500/40'
                        : 'bg-gray-800 text-gray-500 border border-gray-700/50 hover:text-green-400 hover:border-green-500/30'
                    }`}
                  >
                    W
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setOutcomeFilter(outcomeFilter === 'L' ? 'all' : 'L'); }}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                      outcomeFilter === 'L'
                        ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                        : 'bg-gray-800 text-gray-500 border border-gray-700/50 hover:text-red-400 hover:border-red-500/30'
                    }`}
                  >
                    L
                  </button>
                </div>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1">
                {filteredRounds.length === 0 ? (
                  <div className="text-xs text-gray-500 text-center py-4">
                    No {outcomeFilter === 'W' ? 'won' : 'lost'} rounds
                  </div>
                ) : (
                  filteredRounds.slice(0, 50).map((round, idx) => (
                    <div key={idx} className="flex items-center gap-2 py-1.5 px-2 rounded bg-gray-800/50 text-xs group">
                      <Badge variant="outline" className={`text-[10px] px-1.5 ${round.won ? 'border-green-500/30 text-green-400' : 'border-red-500/30 text-red-400'}`}>
                        {round.won ? 'W' : 'L'}
                      </Badge>
                      <span className="text-gray-400 w-7 text-right">R{round.roundNum}</span>
                      <span className="text-gray-500">|</span>
                      <span className="text-gray-300 min-w-[60px]">{round.map || 'Unknown'}</span>
                      {round.opponent && (
                        <>
                          <span className="text-gray-500">vs</span>
                          <span className="text-gray-300">{round.opponent}</span>
                        </>
                      )}
                      <span className="text-gray-500">|</span>
                      <Badge variant="outline" className={`text-[10px] px-1.5 ${round.side === 'CT' ? 'border-blue-500/30 text-blue-400' : 'border-orange-500/30 text-orange-400'}`}>
                        {round.side}
                      </Badge>
                      {round.buyType && <span className="text-gray-500">{round.buyType}</span>}
                      {round.scenario && <Badge variant="outline" className="text-[10px] px-1.5 border-purple-500/30 text-purple-400">{round.scenario}</Badge>}
                      {round.playerName && (
                        <span className="text-blue-400 ml-auto">{round.playerName}</span>
                      )}
                      {round.fileId && (
                        <Link href={`/matches/${round.fileId}`}>
                          <a className="text-gray-600 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity ml-1" title="View match" onClick={e => e.stopPropagation()}>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </Link>
                      )}
                    </div>
                  ))
                )}
                {filteredRounds.length > 50 && (
                  <div className="text-xs text-gray-500 text-center py-2">
                    Showing first 50 of {filteredRounds.length} rounds
                  </div>
                )}
              </div>
            </div>
          </CollapsibleContent>
        )}
      </Collapsible>
    </Card>
  );
}

function PlayerAttributionPanel({ 
  playerClutchBreakdown, 
  teamPlayers 
}: { 
  playerClutchBreakdown: PlayerClutchBreakdown[];
  teamPlayers: PlayerWithPIV[];
}) {
  const [sortBy, setSortBy] = useState<'totalClutches' | 'clutchConversionRate'>('totalClutches');
  
  const sorted = [...playerClutchBreakdown].sort((a, b) => b[sortBy] - a[sortBy]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          Player Attribution
        </h3>
        <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
          <SelectTrigger className="w-44 h-8 text-xs bg-gray-800 border-gray-700">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="totalClutches">Sort by Attempts</SelectItem>
            <SelectItem value="clutchConversionRate">Sort by Win %</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {sorted.map(player => {
          const playerData = teamPlayers.find(p => p.name === player.playerName);
          return (
            <Card key={player.steamId} className="border-gray-700/50 bg-gray-800/50">
              <CardContent className="p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <LazyPlayerImage playerName={player.playerName} size="sm" />
                    <div>
                      <div className="text-sm font-medium text-white">{player.playerName}</div>
                      <div className="text-xs text-gray-500">{playerData?.tRole || 'Unknown'}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-center">
                      <div className="text-sm font-bold text-white">{player.totalClutches}</div>
                      <div className="text-[10px] text-gray-500">Clutches</div>
                    </div>
                    <div className="text-center">
                      <div className="text-sm font-bold text-white">{player.clutchesWon}</div>
                      <div className="text-[10px] text-gray-500">Won</div>
                    </div>
                    <div className="text-center">
                      <div className={`text-sm font-bold ${player.clutchConversionRate >= 40 ? 'text-green-400' : player.clutchConversionRate >= 25 ? 'text-yellow-400' : 'text-red-400'}`}>
                        {player.clutchConversionRate.toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-gray-500">Win %</div>
                    </div>
                    <div className="flex gap-1">
                      {Object.entries(player.clutchByScenario).map(([scenario, data]) => (
                        <div key={scenario} className="text-center px-1.5">
                          <div className="text-[10px] text-gray-500">{scenario}</div>
                          <div className="text-[10px] font-medium text-gray-300">
                            {data.wins}/{data.attempts}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="mt-4">
        <h4 className="text-sm font-medium text-gray-400 mb-3">Player Performance Summary</h4>
        <div className="grid grid-cols-1 gap-2">
          {teamPlayers.sort((a, b) => b.piv - a.piv).map(player => (
            <Card key={player.name} className="border-gray-700/50 bg-gray-800/50">
              <CardContent className="p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <LazyPlayerImage playerName={player.name} size="sm" />
                    <div>
                      <div className="text-sm font-medium text-white">{player.name}</div>
                      <div className="text-xs text-gray-500">T: {player.tRole} / CT: {player.ctRole}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <div className="text-center">
                      <div className="font-bold text-white">{player.piv?.toFixed(2)}</div>
                      <div className="text-gray-500">PIV</div>
                    </div>
                    <div className="text-center">
                      <div className="font-bold text-white">{player.tSidePIV?.toFixed(2) || '—'}</div>
                      <div className="text-gray-500">T PIV</div>
                    </div>
                    <div className="text-center">
                      <div className="font-bold text-white">{player.ctSidePIV?.toFixed(2) || '—'}</div>
                      <div className="text-gray-500">CT PIV</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

function OpponentTendencies({ teamName }: { teamName: string }) {
  const [selectedOpponent, setSelectedOpponent] = useState<string>('');

  const { data: opponentData, isLoading } = useQuery<OpponentTendencyData>({
    queryKey: ['/api/team-analysis/opponents', teamName],
    queryFn: async () => {
      const res = await fetch(`/api/team-analysis/opponents/${encodeURIComponent(teamName)}`);
      if (!res.ok) throw new Error('Failed to fetch opponent data');
      return res.json();
    },
    enabled: !!teamName
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
      </div>
    );
  }

  const opponents = opponentData?.opponents || [];
  const sortedOpponents = [...opponents].sort((a, b) => b.roundsPlayed - a.roundsPlayed);
  const selected = sortedOpponents.find(o => o.name === selectedOpponent) || sortedOpponents[0];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          Opponent Tendencies
          <Badge variant="outline" className="text-[10px] ml-2">Phase 1</Badge>
        </h3>
      </div>

      <p className="text-xs text-gray-500">
        Aggregate opponent stats based on available data. Location-specific utility mapping planned for Phase 2.
      </p>

      {sortedOpponents.length > 0 ? (
        <>
          <Select value={selected?.name || ''} onValueChange={setSelectedOpponent}>
            <SelectTrigger className="w-full h-9 text-sm bg-gray-800 border-gray-700">
              <SelectValue placeholder="Select opponent..." />
            </SelectTrigger>
            <SelectContent>
              {sortedOpponents.map(opp => (
                <SelectItem key={opp.name} value={opp.name}>
                  {opp.name} ({opp.roundsPlayed} rounds)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selected && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <Card className="border-gray-700/50 bg-gray-800/50">
                  <CardContent className="p-3 text-center">
                    <div className="text-lg font-bold text-white">{selected.roundsPlayed}</div>
                    <div className="text-[10px] text-gray-500">Rounds Played</div>
                  </CardContent>
                </Card>
                <Card className="border-gray-700/50 bg-gray-800/50">
                  <CardContent className="p-3 text-center">
                    <div className={`text-lg font-bold ${selected.winRate >= 50 ? 'text-green-400' : 'text-red-400'}`}>
                      {selected.winRate.toFixed(1)}%
                    </div>
                    <div className="text-[10px] text-gray-500">Your Win Rate</div>
                  </CardContent>
                </Card>
                <Card className="border-gray-700/50 bg-gray-800/50">
                  <CardContent className="p-3 text-center">
                    <div className="text-lg font-bold text-white">{selected.roundsWon}</div>
                    <div className="text-[10px] text-gray-500">Rounds Won</div>
                  </CardContent>
                </Card>
              </div>

              {selected.bombPlantRate != null && (
                <Card className="border-gray-700/50 bg-gray-800/50">
                  <CardContent className="p-3">
                    <div className="text-xs font-medium text-gray-400 mb-2">Opponent Bomb Plant Rate</div>
                    <div className="text-lg font-bold text-white">{formatPct(selected.bombPlantRate)}</div>
                  </CardContent>
                </Card>
              )}

              {selected.sitePreference && (
                <Card className="border-gray-700/50 bg-gray-800/50">
                  <CardContent className="p-3">
                    <div className="text-xs font-medium text-gray-400 mb-2">Site Preference</div>
                    <div className="flex gap-4">
                      {selected.sitePreference.aSitePlantRate != null && (
                        <div>
                          <span className="text-sm font-bold text-white">{formatPct(selected.sitePreference.aSitePlantRate)}</span>
                          <span className="text-xs text-gray-500 ml-1">A Site</span>
                        </div>
                      )}
                      {selected.sitePreference.bSitePlantRate != null && (
                        <div>
                          <span className="text-sm font-bold text-white">{formatPct(selected.sitePreference.bSitePlantRate)}</span>
                          <span className="text-xs text-gray-500 ml-1">B Site</span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {selected.econMetrics && (
                <Card className="border-gray-700/50 bg-gray-800/50">
                  <CardContent className="p-3">
                    <div className="text-xs font-medium text-gray-400 mb-2">Opponent Economy Profile</div>
                    <div className="grid grid-cols-2 gap-3">
                      {selected.econMetrics.pistolRoundWinRate != null && (
                        <div>
                          <div className="text-sm font-bold text-white">{formatPct(selected.econMetrics.pistolRoundWinRate)}</div>
                          <div className="text-[10px] text-gray-500">Pistol Win %</div>
                        </div>
                      )}
                      {selected.econMetrics.ecoRoundWinRate != null && (
                        <div>
                          <div className="text-sm font-bold text-white">{formatPct(selected.econMetrics.ecoRoundWinRate)}</div>
                          <div className="text-[10px] text-gray-500">Eco Win %</div>
                        </div>
                      )}
                      {selected.econMetrics.forceRoundWinRate != null && (
                        <div>
                          <div className="text-sm font-bold text-white">{formatPct(selected.econMetrics.forceRoundWinRate)}</div>
                          <div className="text-[10px] text-gray-500">Force Win %</div>
                        </div>
                      )}
                      {selected.econMetrics.fullBuyWinRate != null && (
                        <div>
                          <div className="text-sm font-bold text-white">{formatPct(selected.econMetrics.fullBuyWinRate)}</div>
                          <div className="text-[10px] text-gray-500">Full Buy Win %</div>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-8 text-gray-500">
          <p className="text-sm">No opponent data available</p>
        </div>
      )}
    </div>
  );
}

function EconomyPanel({ roundMetrics }: { roundMetrics: TeamRoundMetrics | null }) {
  if (!roundMetrics) {
    return (
      <div className="text-center py-6 text-gray-500">
        <p className="text-sm">Economy data not yet loaded</p>
      </div>
    );
  }

  const metrics = [
    { label: 'Full Buy Win Rate', value: roundMetrics.fullBuyWinRate },
    { label: 'Force Round Win Rate', value: roundMetrics.forceRoundWinRate },
    { label: 'Eco Round Win Rate', value: roundMetrics.ecoRoundWinRate },
    { label: 'Pistol Round Win Rate', value: roundMetrics.pistolRoundWinRate },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {metrics.map(m => (
        <Card key={m.label} className="border-gray-700/50 bg-gray-800/50">
          <CardContent className="p-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs text-gray-400">{m.label}</span>
            </div>
            <div className="text-xl font-bold text-white">{formatPct(m.value)}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function SidePerformancePanel({ roundMetrics }: { roundMetrics: TeamRoundMetrics | null }) {
  if (!roundMetrics) return null;

  const tWinRate = (roundMetrics.overallTWinRate || 0) * 100;
  const ctWinRate = (roundMetrics.overallCTWinRate || 0) * 100;

  return (
    <div className="grid grid-cols-2 gap-3">
      <Card className="border-red-500/20 bg-red-500/5">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm text-gray-300">T-Side</span>
          </div>
          <div className={`text-2xl font-bold ${tWinRate >= 50 ? 'text-green-400' : 'text-red-400'}`}>
            {tWinRate.toFixed(1)}%
          </div>
          <div className="text-xs text-gray-500 mt-1">{roundMetrics.tRoundsPlayed} rounds played</div>
        </CardContent>
      </Card>
      <Card className="border-blue-500/20 bg-blue-500/5">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm text-gray-300">CT-Side</span>
          </div>
          <div className={`text-2xl font-bold ${ctWinRate >= 50 ? 'text-green-400' : 'text-red-400'}`}>
            {ctWinRate.toFixed(1)}%
          </div>
          <div className="text-xs text-gray-500 mt-1">{roundMetrics.ctRoundsPlayed} rounds played</div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function TeamAnalysisPage() {
  const { teams, players, isReady } = useCoreData();
  const [selectedTeam, setSelectedTeam] = useLocalStorage<string>('cs2-team-analysis-selected', '');
  const [openDrilldowns, setOpenDrilldowns] = useState<Set<string>>(new Set());
  const [selectedPlayers, setSelectedPlayers] = useState<Set<string>>(new Set());
  const [, setLocation] = useLocation();

  const managedTeams = teams || [];
  const allPlayers = players || [];

  const currentTeam = managedTeams.find(t => t.name === selectedTeam);

  useEffect(() => {
    if (!selectedTeam && managedTeams.length > 0) {
      setSelectedTeam(managedTeams[0].name);
    }
  }, [managedTeams, selectedTeam, setSelectedTeam]);

  useEffect(() => {
    setSelectedPlayers(new Set());
  }, [selectedTeam]);

  const { data: analysisData, isLoading: isLoadingAnalysis } = useQuery<TeamAnalysisData>({
    queryKey: ['/api/team-analysis', selectedTeam],
    queryFn: async () => {
      const res = await fetch(`/api/team-analysis/${encodeURIComponent(selectedTeam)}`);
      if (!res.ok) throw new Error('Failed to fetch team analysis');
      return res.json();
    },
    enabled: !!selectedTeam
  });

  const teamPlayers = allPlayers.filter(p => p.team === selectedTeam);

  const filteredTeamPlayers = selectedPlayers.size > 0
    ? teamPlayers.filter(p => selectedPlayers.has(p.name))
    : teamPlayers;

  const filteredClutchBreakdown = selectedPlayers.size > 0
    ? (analysisData?.playerClutchBreakdown || []).filter(p => selectedPlayers.has(p.playerName))
    : (analysisData?.playerClutchBreakdown || []);

  const playerNameMap = new Map<string, string>();
  if (analysisData?.playerClutchBreakdown) {
    analysisData.playerClutchBreakdown.forEach(p => {
      playerNameMap.set(p.steamId, p.playerName);
    });
  }

  const strengths: StrengthWeakness[] = [];
  const weaknesses: StrengthWeakness[] = [];

  if (analysisData?.roundMetrics) {
    const rm = analysisData.roundMetrics;

    const metrics: Array<{
      id: string;
      label: string;
      value: number;
      benchmark: number;
      category: string;
      description: string;
      drilldownKey?: string;
      higherIsBetter?: boolean;
    }> = [
      { id: 'pistol-wr', label: 'Pistol Round Win Rate', value: rm.pistolRoundWinRate, benchmark: 0.50, category: 'Economy', description: 'Win rate on pistol rounds (R1, R13)', drilldownKey: 'pistolRounds' },
      { id: 'eco-wr', label: 'Eco Round Win Rate', value: rm.ecoRoundWinRate, benchmark: 0.15, category: 'Economy', description: 'Win rate when on eco/full eco buy', drilldownKey: 'econRounds' },
      { id: 'force-wr', label: 'Force Round Win Rate', value: rm.forceRoundWinRate, benchmark: 0.35, category: 'Economy', description: 'Win rate on force/semi-buy rounds', drilldownKey: 'forceRounds' },
      { id: 'fullbuy-wr', label: 'Full Buy Win Rate', value: rm.fullBuyWinRate, benchmark: 0.55, category: 'Economy', description: 'Win rate with full equipment', drilldownKey: 'fullBuyRounds' },
      { id: 'ct-wr', label: 'CT-Side Win Rate', value: rm.overallCTWinRate, benchmark: 0.53, category: 'Side Performance', description: 'Overall CT-side round win rate', drilldownKey: 'ctRounds' },
      { id: 't-wr', label: 'T-Side Win Rate', value: rm.overallTWinRate, benchmark: 0.47, category: 'Side Performance', description: 'Overall T-side round win rate', drilldownKey: 'tRounds' },
      { id: 'bomb-plant', label: 'Bomb Plant Rate', value: rm.bombPlantRate, benchmark: 0.45, category: 'Strategic', description: 'Percentage of T rounds with bomb plant', drilldownKey: 'bombPlantRounds' },
      { id: 'post-plant', label: 'Post Plant Win Rate', value: rm.postPlantWinRate, benchmark: 0.55, category: 'Strategic', description: 'Win rate after successfully planting', drilldownKey: 'postPlantRounds' },
      { id: 'retake', label: 'Retake Success Rate', value: rm.retakeSuccessRate, benchmark: 0.35, category: 'Strategic', description: 'Success rate on retake attempts', drilldownKey: 'retakeRounds' },
    ];

    metrics.forEach(m => {
      const diff = m.value - m.benchmark;
      const pctDiff = m.benchmark > 0 ? (diff / m.benchmark) * 100 : 0;
      const sw: StrengthWeakness = {
        id: m.id,
        label: m.label,
        value: m.value,
        benchmark: m.benchmark,
        type: pctDiff > 8 ? 'strength' : pctDiff < -8 ? 'weakness' : 'neutral',
        category: m.category,
        description: m.description,
        drilldownKey: m.drilldownKey,
      };
      if (sw.type === 'strength') strengths.push(sw);
      else if (sw.type === 'weakness') weaknesses.push(sw);
      else strengths.push(sw);
    });
  }

  if (analysisData?.clutchStats) {
    const cs = analysisData.clutchStats;
    const clutchItem: StrengthWeakness = {
      id: 'clutch-rate',
      label: 'Clutch Conversion Rate',
      value: cs.clutchConversionRate,
      benchmark: 10,
      type: cs.clutchConversionRate > 14 ? 'strength' : cs.clutchConversionRate < 7 ? 'weakness' : 'neutral',
      category: 'Clutch',
      description: `${cs.clutchesWon}/${cs.totalClutches} clutches won`,
      drilldownKey: 'clutchRounds',
    };
    if (clutchItem.type === 'strength') strengths.push(clutchItem);
    else if (clutchItem.type === 'weakness') weaknesses.push(clutchItem);
    else strengths.push(clutchItem);

    Object.entries(cs.clutchByScenario).forEach(([scenario, data]) => {
      if (data.attempts >= 3) {
        const benchmarkRate = scenario === '1v1' ? 50 : scenario === '1v2' ? 25 : scenario === '1v3' ? 10 : 5;
        const item: StrengthWeakness = {
          id: `clutch-${scenario}`,
          label: `${scenario} Clutch Rate`,
          value: data.rate,
          benchmark: benchmarkRate,
          type: data.rate > benchmarkRate * 1.2 ? 'strength' : data.rate < benchmarkRate * 0.7 ? 'weakness' : 'neutral',
          category: 'Clutch',
          description: `${data.wins}/${data.attempts} ${scenario} clutches won`,
          drilldownKey: `clutch${scenario}Rounds`,
        };
        if (item.type === 'strength') strengths.push(item);
        else if (item.type === 'weakness') weaknesses.push(item);
      }
    });
  }

  const getDrilldownRounds = (key?: string): RoundDrilldownItem[] => {
    if (!key || !analysisData?.roundDrilldown) return [];
    let rounds: RoundDrilldownItem[] = analysisData.roundDrilldown[key] || [];
    if (selectedPlayers.size > 0 && rounds.length > 0 && rounds[0]?.playerName) {
      rounds = rounds.filter(r => r.playerName && selectedPlayers.has(r.playerName));
    }
    return rounds;
  };

  const toggleDrilldown = (id: string) => {
    setOpenDrilldowns(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (!isReady) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-purple-400 mx-auto" />
          <p className="mt-3 text-sm text-gray-400">Loading core data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Team Analysis</h1>
          <p className="text-sm text-gray-400 mt-1">Comprehensive team insights with round-level drilldown</p>
        </div>
        <Select value={selectedTeam} onValueChange={setSelectedTeam}>
          <SelectTrigger className="w-64 h-10 bg-gray-800 border-gray-700">
            <SelectValue placeholder="Select a team..." />
          </SelectTrigger>
          <SelectContent>
            {managedTeams.map(team => (
              <SelectItem key={team.name} value={team.name}>
                {team.name} (TIR: {team.tir?.toFixed(2)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!selectedTeam || !currentTeam ? (
        <Card className="border-gray-700/50 bg-gray-800/50">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <p className="text-gray-400">Select a team to begin analysis</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <TeamOverview team={currentTeam} allPlayers={allPlayers} selectedPlayers={selectedPlayers} onPlayerToggle={(name) => {
            if (name === '__clear__') {
              setSelectedPlayers(new Set());
              return;
            }
            setSelectedPlayers(prev => {
              const next = new Set(prev);
              if (prev.size === 0) {
                return new Set([name]);
              } else if (next.has(name)) {
                next.delete(name);
                if (next.size === 0) return new Set();
                return next;
              } else {
                next.add(name);
                if (next.size === (currentTeam.players?.length || 0)) return new Set();
                return next;
              }
            });
          }} />

          {isLoadingAnalysis ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-purple-400" />
              <span className="ml-3 text-gray-400">Loading team analysis...</span>
            </div>
          ) : (
            <Tabs defaultValue="strengths" className="w-full">
              <TabsList className="w-full bg-gray-800/50 border border-gray-700/50 p-1">
                <TabsTrigger value="strengths" className="flex-1 data-[state=active]:bg-gray-700">
                  Strengths & Weaknesses
                </TabsTrigger>
                <TabsTrigger value="economy" className="flex-1 data-[state=active]:bg-gray-700">
                  Economy
                </TabsTrigger>
                <TabsTrigger value="players" className="flex-1 data-[state=active]:bg-gray-700">
                  Player Attribution
                </TabsTrigger>
                <TabsTrigger value="opponents" className="flex-1 data-[state=active]:bg-gray-700">
                  Opponent Tendencies
                </TabsTrigger>
              </TabsList>

              <TabsContent value="strengths" className="mt-4 space-y-6">
                <SidePerformancePanel roundMetrics={analysisData?.roundMetrics || null} />

                {weaknesses.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <h3 className="text-sm font-semibold text-red-400 uppercase tracking-wider">Weaknesses</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {weaknesses.map(item => (
                        <StrengthWeaknessCard
                          key={item.id}
                          item={item}
                          drilldownRounds={getDrilldownRounds(item.drilldownKey)}
                          isOpen={openDrilldowns.has(item.id)}
                          onToggle={() => toggleDrilldown(item.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {strengths.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <h3 className="text-sm font-semibold text-green-400 uppercase tracking-wider">Strengths & Neutral</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {strengths.map(item => (
                        <StrengthWeaknessCard
                          key={item.id}
                          item={item}
                          drilldownRounds={getDrilldownRounds(item.drilldownKey)}
                          isOpen={openDrilldowns.has(item.id)}
                          onToggle={() => toggleDrilldown(item.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {strengths.length === 0 && weaknesses.length === 0 && (
                  <Card className="border-gray-700/50 bg-gray-800/50">
                    <CardContent className="py-12 text-center text-gray-500">
                      <p className="text-sm">No analysis data available yet. Data may still be loading.</p>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="economy" className="mt-4">
                <EconomyPanel roundMetrics={analysisData?.roundMetrics || null} />
              </TabsContent>

              <TabsContent value="players" className="mt-4">
                <PlayerAttributionPanel
                  playerClutchBreakdown={filteredClutchBreakdown}
                  teamPlayers={filteredTeamPlayers}
                />
              </TabsContent>

              <TabsContent value="opponents" className="mt-4">
                <OpponentTendencies teamName={selectedTeam} />
              </TabsContent>
            </Tabs>
          )}
        </>
      )}
    </div>
  );
}
