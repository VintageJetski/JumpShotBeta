import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, Link } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, ChevronDown, ChevronRight, X, Check, Search, Maximize2 } from 'lucide-react';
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

interface PlayerOpeningDuel {
  steamId: string;
  playerName: string;
  firstKills: number;
  firstDeaths: number;
  ctFirstKills: number;
  tFirstKills: number;
  ctFirstDeaths: number;
  tFirstDeaths: number;
  openingKillRate: number;
  ctOpeningKillRate: number;
  tOpeningKillRate: number;
}

interface TeamAnalysisData {
  teamName: string;
  roundMetrics: TeamRoundMetrics | null;
  clutchStats: TeamClutchStats;
  playerClutchBreakdown: PlayerClutchBreakdown[];
  playerOpeningDuels: PlayerOpeningDuel[];
  roundDrilldown: Record<string, RoundDrilldownItem[]>;
  opponents: OpponentData[];
}

interface TeamTendencyData {
  teamName: string;
  buyingBehaviour: {
    totalRounds: number;
    bySide: Record<string, Record<string, { rounds: number; wins: number; winRate: number; frequency: number }>>;
    afterLoss: { forceBuyRate: number; saveRate: number; forceCount: number; saveCount: number };
  };
  utilityAndTrades: {
    utility: {
      totalThrown: number;
      perRound: number;
      breakdown: { flashes: number; he: number; molotovs: number; smokes: number };
      utilDamage: { total: number; perRound: number; ctSide: number; tSide: number };
      assistedFlashes: number;
      flashesBySide: { ct: number; t: number };
    };
    trades: {
      teamTradeKillRate: number;
      teamTradedWhenDied: number;
      totalTradeKills: number;
      totalTradeDeaths: number;
      playerBreakdown: Array<{ name: string; tradeKills: number; tradeDeaths: number; tradeKillRate: number; tradedWhenDied: number; kills: number; deaths: number }>;
    };
    opening: { firstKills: number; firstDeaths: number; openingKillRate: number };
  } | null;
  mapBreakdown: Array<{
    map: string;
    matchesPlayed: number;
    totalRounds: number;
    winRate: number;
    ctWinRate: number;
    tWinRate: number;
    ctRounds: number;
    tRounds: number;
    sitePreference: { a: number; b: number; aCount: number; bCount: number; aPostPlantWinRate?: number; bPostPlantWinRate?: number; aPostPlantWins?: number; bPostPlantWins?: number } | null;
    roundEndReasons: Record<string, number>;
    buyTypes: Record<string, Record<string, { rounds: number; wins: number; winRate: number }>>;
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
    <div className="space-y-6 bg-gradient-to-b from-gray-800/30 to-transparent rounded-2xl p-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 flex items-center justify-center">
            <LazyTeamLogo teamName={team.name} size="lg" />
          </div>
          <div>
            <h2 className="text-3xl font-bold text-white">{team.name}</h2>
            <p className="text-sm text-gray-400 mt-1">{team.players?.length || 0} players</p>
          </div>
        </div>
        <div className="flex items-center gap-8">
          <div className="text-center">
            <div className="text-3xl font-bold text-green-400">{team.tir?.toFixed(2) || '0.00'}</div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mt-1">TIR</div>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold text-blue-400">{team.avgPIV?.toFixed(2) || '0.00'}</div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mt-1">Avg PIV</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {sortedPlayers.map((player, idx) => {
          const playerDetail = teamPlayers.find(p => p.name === player.name);
          const isDimmed = filterActive && !selectedPlayers.has(player.name);
          const isSelected = filterActive && selectedPlayers.has(player.name);
          return (
            <Card
              key={player.name}
              onClick={() => onPlayerToggle(player.name)}
              className={`border cursor-pointer transition-all rounded-xl ${
                isSelected
                  ? 'border-purple-500/50 bg-purple-500/10 ring-1 ring-purple-500/30'
                  : isDimmed
                  ? 'border-gray-700/50 bg-gray-800/50 opacity-40'
                  : idx === 0
                  ? 'border-yellow-500/30 bg-yellow-500/5 hover:border-purple-500/30'
                  : 'border-gray-700/50 bg-gray-800/50 hover:border-purple-500/30'
              }`}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-3 mb-3">
                  <LazyPlayerImage playerName={player.name} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{player.name}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{player.tRole || 'Unknown'}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xl font-bold text-white">{player.piv?.toFixed(2)}</span>
                  <span className="text-xs text-gray-500 uppercase tracking-wider">PIV</span>
                </div>
                {playerDetail && (
                  <div className="flex gap-3 mt-2 text-xs text-gray-500">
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

      <div className="grid grid-cols-2 gap-4">
        <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
          <CardContent className="p-6">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-medium text-gray-300">T-Side Performance</span>
            </div>
            <div className="text-2xl font-bold text-white">{avgTSidePIV.toFixed(2)}</div>
            <div className="text-xs text-gray-500 mt-1">Average T-Side PIV</div>
          </CardContent>
        </Card>
        <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
          <CardContent className="p-6">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-medium text-gray-300">CT-Side Performance</span>
            </div>
            <div className="text-2xl font-bold text-white">{avgCTSidePIV.toFixed(2)}</div>
            <div className="text-xs text-gray-500 mt-1">Average CT-Side PIV</div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function RoundDrilldownList({
  rounds,
  outcomeFilter,
  setOutcomeFilter,
  totalCount,
  maxItems,
  maxHeight
}: {
  rounds: RoundDrilldownItem[];
  outcomeFilter: 'all' | 'W' | 'L';
  setOutcomeFilter: (f: 'all' | 'W' | 'L') => void;
  totalCount: number;
  maxItems?: number;
  maxHeight?: string;
}) {
  const displayRounds = maxItems ? rounds.slice(0, maxItems) : rounds;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-medium text-gray-400 uppercase tracking-wider">
          Round Details ({rounds.length}{outcomeFilter !== 'all' ? `/${totalCount}` : ''} rounds)
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={(e) => { e.stopPropagation(); setOutcomeFilter(outcomeFilter === 'W' ? 'all' : 'W'); }}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
              outcomeFilter === 'W'
                ? 'bg-green-500/20 text-green-400 border border-green-500/40'
                : 'bg-gray-800 text-gray-500 border border-gray-700/50 hover:text-green-400 hover:border-green-500/30'
            }`}
          >W</button>
          <button
            onClick={(e) => { e.stopPropagation(); setOutcomeFilter(outcomeFilter === 'L' ? 'all' : 'L'); }}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
              outcomeFilter === 'L'
                ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                : 'bg-gray-800 text-gray-500 border border-gray-700/50 hover:text-red-400 hover:border-red-500/30'
            }`}
          >L</button>
        </div>
      </div>
      <div className={`${maxHeight || ''} overflow-y-auto space-y-1`}>
        {displayRounds.length === 0 ? (
          <div className="text-xs text-gray-500 text-center py-4">
            No {outcomeFilter === 'W' ? 'won' : 'lost'} rounds
          </div>
        ) : (
          displayRounds.map((round, idx) => {
            const rowContent = (
              <>
                <Badge variant="outline" className={`text-xs px-2 py-0.5 ${round.won ? 'border-green-500/30 text-green-400' : 'border-red-500/30 text-red-400'}`}>
                  {round.won ? 'W' : 'L'}
                </Badge>
                <span className="text-sm text-gray-400 w-8 text-right">R{round.roundNum}</span>
                <span className="text-gray-500">|</span>
                <span className="text-sm text-gray-300 min-w-[60px]">{round.map || 'Unknown'}</span>
                {round.opponent && (
                  <>
                    <span className="text-gray-500">vs</span>
                    <span className="text-sm text-gray-300">{round.opponent}</span>
                  </>
                )}
                <span className="text-gray-500">|</span>
                <Badge variant="outline" className={`text-xs px-2 py-0.5 ${round.side === 'CT' ? 'border-blue-500/30 text-blue-400' : 'border-orange-500/30 text-orange-400'}`}>
                  {round.side}
                </Badge>
                {round.buyType && <span className="text-sm text-gray-500">{round.buyType}</span>}
                {round.scenario && <Badge variant="outline" className="text-xs px-2 py-0.5 border-purple-500/30 text-purple-400">{round.scenario}</Badge>}
                {round.playerName && (
                  <span className="text-sm text-blue-400 ml-auto">{round.playerName}</span>
                )}
              </>
            );
            return round.fileId ? (
              <Link key={idx} href={`/matches/${round.fileId}?round=${round.roundNum}`}>
                <a className="flex items-center gap-2 py-2.5 px-3 rounded-lg bg-gray-800/50 hover:bg-gray-700/50 text-sm transition-colors cursor-pointer" onClick={e => e.stopPropagation()}>
                  {rowContent}
                </a>
              </Link>
            ) : (
              <div key={idx} className="flex items-center gap-2 py-2.5 px-3 rounded-lg bg-gray-800/50 text-sm">
                {rowContent}
              </div>
            );
          })
        )}
        {maxItems && rounds.length > maxItems && (
          <div className="text-xs text-gray-500 text-center py-2">
            Showing first {maxItems} of {rounds.length} rounds
          </div>
        )}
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
  const [isExpanded, setIsExpanded] = useState(false);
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
    <>
      <Card className={`border ${borderColor} ${bgColor} rounded-xl transition-all`}>
        <Collapsible open={isOpen} onOpenChange={onToggle}>
          <CollapsibleTrigger asChild>
            <CardContent className="p-5 cursor-pointer hover:bg-white/[0.02] transition-colors">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 flex-1">
                  <div className="flex-1">
                    <div className="text-base font-medium text-white">{item.label}</div>
                    <div className="text-sm text-gray-500 mt-1">{item.description}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className={`text-base font-bold ${iconColor}`}>
                      {typeof item.value === 'number' && item.value <= 1 ? formatPct(item.value) : formatRate(item.value)}
                    </div>
                    <div className="text-xs text-gray-500">
                      avg: {typeof item.benchmark === 'number' && item.benchmark <= 1 ? formatPct(item.benchmark) : formatRate(item.benchmark)}
                    </div>
                  </div>
                  {hasDrilldown && (
                    isOpen ? <ChevronDown className="w-5 h-5 text-gray-500" /> : <ChevronRight className="w-5 h-5 text-gray-500" />
                  )}
                </div>
              </div>
            </CardContent>
          </CollapsibleTrigger>
          {hasDrilldown && (
            <CollapsibleContent>
              <div className="px-5 pb-5 border-t border-white/5">
                <div className="mt-3 flex items-center justify-end mb-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-60 hover:opacity-100 transition-opacity"
                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); setIsExpanded(true); }}
                    data-testid="expand-drilldown"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <RoundDrilldownList
                  rounds={filteredRounds}
                  outcomeFilter={outcomeFilter}
                  setOutcomeFilter={setOutcomeFilter}
                  totalCount={drilldownRounds.length}
                  maxItems={50}
                  maxHeight="max-h-64"
                />
              </div>
            </CollapsibleContent>
          )}
        </Collapsible>
      </Card>

      {hasDrilldown && (
        <Dialog open={isExpanded} onOpenChange={setIsExpanded}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-6" data-testid="drilldown-dialog">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <span>{item.label}</span>
                <span className={`text-sm font-bold ${iconColor}`}>
                  {typeof item.value === 'number' && item.value <= 1 ? formatPct(item.value) : formatRate(item.value)}
                </span>
              </DialogTitle>
              <DialogDescription>{item.description}</DialogDescription>
            </DialogHeader>
            <div className="mt-4">
              <RoundDrilldownList
                rounds={filteredRounds}
                outcomeFilter={outcomeFilter}
                setOutcomeFilter={setOutcomeFilter}
                totalCount={drilldownRounds.length}
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function OpeningDuelsPanel({ openingDuels, teamPlayers, roundMetrics }: { openingDuels: PlayerOpeningDuel[]; teamPlayers: PlayerWithPIV[]; roundMetrics: TeamRoundMetrics | null }) {
  const sorted = [...openingDuels].sort((a, b) => (b.firstKills + b.firstDeaths) - (a.firstKills + a.firstDeaths));

  return (
    <div>
      <h4 className="text-base font-medium text-gray-300 mb-4">Opening Duels</h4>
      {roundMetrics && (roundMetrics.advantage5v4Rounds > 0 || roundMetrics.disadvantage4v5Rounds > 0) && (
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div className="bg-gray-800/80 border border-gray-700/50 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-400">Round Win After FK</span>
              <span className="text-xs text-gray-500">{roundMetrics.advantage5v4Rounds} rounds</span>
            </div>
            <div className={`text-2xl font-bold mt-1 ${roundMetrics.advantage5v4Rate >= 0.70 ? 'text-green-400' : roundMetrics.advantage5v4Rate >= 0.60 ? 'text-yellow-400' : 'text-red-400'}`}>
              {(roundMetrics.advantage5v4Rate * 100).toFixed(1)}%
            </div>
          </div>
          <div className="bg-gray-800/80 border border-gray-700/50 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-400">Round Win After FD</span>
              <span className="text-xs text-gray-500">{roundMetrics.disadvantage4v5Rounds} rounds</span>
            </div>
            <div className={`text-2xl font-bold mt-1 ${roundMetrics.disadvantage4v5Rate >= 0.35 ? 'text-green-400' : roundMetrics.disadvantage4v5Rate >= 0.25 ? 'text-yellow-400' : 'text-red-400'}`}>
              {(roundMetrics.disadvantage4v5Rate * 100).toFixed(1)}%
            </div>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3">
        {sorted.map(player => {
          const playerData = teamPlayers.find(p => p.name === player.playerName);
          const totalDuels = player.firstKills + player.firstDeaths;
          return (
            <Card key={player.steamId} className="border-gray-700/50 bg-gray-800/50 rounded-xl">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <LazyPlayerImage playerName={player.playerName} size="md" />
                    <div>
                      <div className="text-base font-medium text-white">{player.playerName}</div>
                      <div className="text-sm text-gray-500">{playerData?.tRole || 'Unknown'}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-center">
                      <div className={`text-base font-bold ${player.openingKillRate >= 0.55 ? 'text-green-400' : player.openingKillRate >= 0.45 ? 'text-yellow-400' : 'text-red-400'}`}>
                        {(player.openingKillRate * 100).toFixed(1)}%
                      </div>
                      <div className="text-xs text-gray-500">Win Rate</div>
                    </div>
                    <div className="text-center">
                      <div className="text-base font-bold text-green-400">{player.firstKills}</div>
                      <div className="text-xs text-gray-500">FK</div>
                    </div>
                    <div className="text-center">
                      <div className="text-base font-bold text-red-400">{player.firstDeaths}</div>
                      <div className="text-xs text-gray-500">FD</div>
                    </div>
                    <div className="text-center border-l border-gray-700/50 pl-3">
                      <div className={`text-sm font-bold ${player.tOpeningKillRate >= 0.55 ? 'text-green-400' : player.tOpeningKillRate >= 0.45 ? 'text-yellow-400' : 'text-red-400'}`}>
                        {(player.tOpeningKillRate * 100).toFixed(0)}%
                      </div>
                      <div className="text-xs text-gray-500">T</div>
                    </div>
                    <div className="text-center">
                      <div className={`text-sm font-bold ${player.ctOpeningKillRate >= 0.55 ? 'text-green-400' : player.ctOpeningKillRate >= 0.45 ? 'text-yellow-400' : 'text-red-400'}`}>
                        {(player.ctOpeningKillRate * 100).toFixed(0)}%
                      </div>
                      <div className="text-xs text-gray-500">CT</div>
                    </div>
                    <div className="text-center border-l border-gray-700/50 pl-3">
                      <div className="text-sm text-gray-400">{totalDuels}</div>
                      <div className="text-xs text-gray-500">Duels</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function PlayerAttributionPanel({ 
  playerClutchBreakdown, 
  playerOpeningDuels,
  teamPlayers,
  roundMetrics
}: { 
  playerClutchBreakdown: PlayerClutchBreakdown[];
  playerOpeningDuels: PlayerOpeningDuel[];
  teamPlayers: PlayerWithPIV[];
  roundMetrics: TeamRoundMetrics | null;
}) {
  const [sortBy, setSortBy] = useState<'totalClutches' | 'clutchConversionRate'>('totalClutches');
  
  const sorted = [...playerClutchBreakdown].sort((a, b) => b[sortBy] - a[sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-semibold text-white flex items-center gap-2">
          Player Attribution
        </h3>
        <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
          <SelectTrigger className="w-52 h-9 text-sm bg-gray-800 border-gray-700">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="totalClutches">Sort by Attempts</SelectItem>
            <SelectItem value="clutchConversionRate">Sort by Win %</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {playerOpeningDuels.length > 0 && (
        <OpeningDuelsPanel openingDuels={playerOpeningDuels} teamPlayers={teamPlayers} roundMetrics={roundMetrics} />
      )}

      <h4 className="text-base font-medium text-gray-300 mb-4">Clutch Performance</h4>
      <div className="grid grid-cols-1 gap-3">
        {sorted.map(player => {
          const playerData = teamPlayers.find(p => p.name === player.playerName);
          return (
            <Card key={player.steamId} className="border-gray-700/50 bg-gray-800/50 rounded-xl">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <LazyPlayerImage playerName={player.playerName} size="sm" />
                    <div>
                      <div className="text-base font-medium text-white">{player.playerName}</div>
                      <div className="text-sm text-gray-500">{playerData?.tRole || 'Unknown'}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-center">
                      <div className="text-base font-bold text-white">{player.totalClutches}</div>
                      <div className="text-xs text-gray-500">Clutches</div>
                    </div>
                    <div className="text-center">
                      <div className="text-base font-bold text-white">{player.clutchesWon}</div>
                      <div className="text-xs text-gray-500">Won</div>
                    </div>
                    <div className="text-center">
                      <div className={`text-base font-bold ${player.clutchConversionRate >= 40 ? 'text-green-400' : player.clutchConversionRate >= 25 ? 'text-yellow-400' : 'text-red-400'}`}>
                        {player.clutchConversionRate.toFixed(1)}%
                      </div>
                      <div className="text-xs text-gray-500">Win %</div>
                    </div>
                    <div className="flex gap-1">
                      {Object.entries(player.clutchByScenario).map(([scenario, data]) => (
                        <div key={scenario} className="text-center px-1.5">
                          <div className="text-xs text-gray-500">{scenario}</div>
                          <div className="text-xs font-medium text-gray-300">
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

      <div className="mt-6">
        <h4 className="text-base font-medium text-gray-300 mb-4">Player Performance Summary</h4>
        <div className="grid grid-cols-1 gap-3">
          {teamPlayers.sort((a, b) => b.piv - a.piv).map(player => (
            <Card key={player.name} className="border-gray-700/50 bg-gray-800/50 rounded-xl">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <LazyPlayerImage playerName={player.name} size="sm" />
                    <div>
                      <div className="text-base font-medium text-white">{player.name}</div>
                      <div className="text-sm text-gray-500">T: {player.tRole} / CT: {player.ctRole}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-center">
                      <div className="text-base font-bold text-white">{player.piv?.toFixed(2)}</div>
                      <div className="text-xs text-gray-500">PIV</div>
                    </div>
                    <div className="text-center">
                      <div className="text-base font-bold text-white">{player.tSidePIV?.toFixed(2) || '—'}</div>
                      <div className="text-xs text-gray-500">T PIV</div>
                    </div>
                    <div className="text-center">
                      <div className="text-base font-bold text-white">{player.ctSidePIV?.toFixed(2) || '—'}</div>
                      <div className="text-xs text-gray-500">CT PIV</div>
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

function BuyTypeBar({ label, rounds, wins, winRate, frequency, totalRounds, color }: {
  label: string; rounds: number; wins: number; winRate: number; frequency: number; totalRounds: number; color: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-300">{label}</span>
        <span className="text-sm text-gray-500">{rounds} rounds ({(frequency * 100).toFixed(0)}%)</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex-1 h-4 bg-gray-800 rounded-full overflow-hidden">
          <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(frequency * 100 * 2, 100)}%` }} />
        </div>
        <span className={`text-sm font-medium min-w-[50px] text-right ${winRate >= 0.5 ? 'text-green-400' : 'text-red-400'}`}>
          {(winRate * 100).toFixed(0)}% W
        </span>
      </div>
    </div>
  );
}

function MapCard({ mapInfo, isExpanded, onToggle }: {
  mapInfo: TeamTendencyData['mapBreakdown'][0]; isExpanded: boolean; onToggle: () => void;
}) {
  const totalEndReasons = Object.values(mapInfo.roundEndReasons).reduce((a, b) => a + b, 0);
  const mapDisplayName = mapInfo.map.charAt(0).toUpperCase() + mapInfo.map.slice(1);

  return (
    <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
      <div className="cursor-pointer" onClick={onToggle}>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white text-base">{mapDisplayName}</span>
              <Badge variant="outline" className="text-xs">{mapInfo.matchesPlayed} matches</Badge>
            </div>
            <div className="flex items-center gap-3">
              <span className={`text-base font-bold ${mapInfo.winRate >= 0.5 ? 'text-green-400' : 'text-red-400'}`}>
                {(mapInfo.winRate * 100).toFixed(1)}%
              </span>
              {isExpanded ? <ChevronDown className="w-5 h-5 text-gray-500" /> : <ChevronRight className="w-5 h-5 text-gray-500" />}
            </div>
          </div>
          <div className="flex gap-4 mt-2 text-xs text-gray-500">
            <span>{mapInfo.totalRounds} rounds</span>
            <span className="text-blue-400">CT {(mapInfo.ctWinRate * 100).toFixed(0)}%</span>
            <span className="text-red-400">T {(mapInfo.tWinRate * 100).toFixed(0)}%</span>
          </div>
        </CardContent>
      </div>
      {isExpanded && (
        <div className="border-t border-gray-700/50 px-4 pb-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div className="bg-blue-500/10 rounded-xl p-4 text-center">
              <div className={`text-2xl font-bold ${mapInfo.ctWinRate >= 0.5 ? 'text-green-400' : 'text-red-400'}`}>
                {(mapInfo.ctWinRate * 100).toFixed(1)}%
              </div>
              <div className="text-xs text-blue-400">{mapInfo.ctRounds} CT rounds</div>
            </div>
            <div className="bg-red-500/10 rounded-xl p-4 text-center">
              <div className={`text-2xl font-bold ${mapInfo.tWinRate >= 0.5 ? 'text-green-400' : 'text-red-400'}`}>
                {(mapInfo.tWinRate * 100).toFixed(1)}%
              </div>
              <div className="text-xs text-red-400">{mapInfo.tRounds} T rounds</div>
            </div>
          </div>

          {mapInfo.sitePreference && (
            <div>
              <div className="text-xs text-gray-500 uppercase tracking-wider mb-2">T-Side Site Preference & Post-Plant</div>
              <div className="flex gap-2">
                <div className="flex-1 bg-gray-900/50 rounded-xl p-3">
                  <div className="text-center mb-1">
                    <div className="text-base font-bold text-white">{(mapInfo.sitePreference.a * 100).toFixed(0)}%</div>
                    <div className="text-xs text-gray-500">A Site ({mapInfo.sitePreference.aCount} plants)</div>
                  </div>
                  {mapInfo.sitePreference.aCount > 0 && (
                    <div className="text-center border-t border-gray-700/50 pt-1">
                      <div className={`text-xs font-bold ${(mapInfo.sitePreference.aPostPlantWinRate || 0) >= 0.5 ? 'text-green-400' : 'text-red-400'}`}>
                        {((mapInfo.sitePreference.aPostPlantWinRate || 0) * 100).toFixed(0)}%
                      </div>
                      <div className="text-xs text-gray-500">Post-Plant Win ({mapInfo.sitePreference.aPostPlantWins || 0})</div>
                    </div>
                  )}
                </div>
                <div className="flex-1 bg-gray-900/50 rounded-xl p-3">
                  <div className="text-center mb-1">
                    <div className="text-base font-bold text-white">{(mapInfo.sitePreference.b * 100).toFixed(0)}%</div>
                    <div className="text-xs text-gray-500">B Site ({mapInfo.sitePreference.bCount} plants)</div>
                  </div>
                  {mapInfo.sitePreference.bCount > 0 && (
                    <div className="text-center border-t border-gray-700/50 pt-1">
                      <div className={`text-xs font-bold ${(mapInfo.sitePreference.bPostPlantWinRate || 0) >= 0.5 ? 'text-green-400' : 'text-red-400'}`}>
                        {((mapInfo.sitePreference.bPostPlantWinRate || 0) * 100).toFixed(0)}%
                      </div>
                      <div className="text-xs text-gray-500">Post-Plant Win ({mapInfo.sitePreference.bPostPlantWins || 0})</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {totalEndReasons > 0 && (
            <div>
              <div className="text-xs text-gray-500 uppercase tracking-wider mb-2">How Rounds End</div>
              <div className="space-y-1">
                {Object.entries(mapInfo.roundEndReasons)
                  .sort(([,a], [,b]) => b - a)
                  .map(([reason, count]) => {
                    const pct = totalEndReasons > 0 ? (count / totalEndReasons) * 100 : 0;
                    const labels: Record<string, string> = {
                      ct_elimination: 'CT Elimination Win',
                      t_elimination: 'T Elimination Win',
                      bomb_exploded: 'Bomb Exploded Win',
                      lost_defused: 'Lost (Defused)',
                      lost_timeout: 'Lost (Time)',
                      lost_eliminated: 'Lost (Eliminated)'
                    };
                    const isWin = reason.startsWith('ct_') || reason.startsWith('t_') || reason.startsWith('bomb_');
                    return (
                      <div key={reason} className="flex items-center gap-2 text-sm">
                        <span className="text-gray-400 min-w-[140px]">{labels[reason] || reason}</span>
                        <div className="flex-1 h-3 bg-gray-900 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${isWin ? 'bg-green-500/60' : 'bg-red-500/40'}`} style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-gray-500 min-w-[30px] text-right">{count}</span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mb-2">Buy Type Win Rates</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              {['CT', 'T'].map(side => (
                <div key={side}>
                  <div className={`text-xs font-medium mb-1 ${side === 'CT' ? 'text-blue-400' : 'text-red-400'}`}>{side}</div>
                  {['Full Buy', 'Semi-Buy', 'Pistol'].map(bt => {
                    const stat = mapInfo.buyTypes[side]?.[bt];
                    if (!stat || stat.rounds === 0) return null;
                    return (
                      <div key={bt} className="flex justify-between text-xs text-gray-400">
                        <span>{bt}</span>
                        <span className={stat.winRate >= 0.5 ? 'text-green-400' : 'text-red-400'}>
                          {(stat.winRate * 100).toFixed(0)}% ({stat.rounds})
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

interface MatchInfo {
  fileId: string;
  map: string;
  opponent: string;
  date: string;
  eventName: string;
  score: string;
}

function formatMatchDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function MatchSelector({ teamName, selectedFileIds, onSelectionChange }: {
  teamName: string;
  selectedFileIds: string[];
  onSelectionChange: (fileIds: string[]) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const { data: matchData } = useQuery<{ teamName: string; matches: MatchInfo[] }>({
    queryKey: ['/api/team-analysis/matches', teamName],
    queryFn: async () => {
      const res = await fetch(`/api/team-analysis/matches/${encodeURIComponent(teamName)}`);
      if (!res.ok) throw new Error('Failed to fetch matches');
      return res.json();
    },
    enabled: !!teamName
  });

  const matches = matchData?.matches || [];
  const selectedSet = new Set(selectedFileIds);
  const isAllSelected = selectedFileIds.length === 0;

  if (matches.length === 0) return null;

  const threeMonthsAgo = new Date();
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

  const recentFileIds = matches.filter(m => m.date && new Date(m.date) >= threeMonthsAgo).map(m => m.fileId);

  const toggleMatch = (fileId: string) => {
    if (selectedSet.has(fileId)) {
      const next = selectedFileIds.filter(id => id !== fileId);
      onSelectionChange(next);
    } else {
      onSelectionChange([...selectedFileIds, fileId]);
    }
  };

  const selectAll = () => onSelectionChange([]);
  const selectRecent = () => onSelectionChange(recentFileIds);

  const label = isAllSelected
    ? `All Matches (${matches.length})`
    : `${selectedFileIds.length} of ${matches.length} matches`;

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-gray-800 border border-gray-700 hover:border-purple-500/50 transition-colors text-sm"
      >
        <span className={isAllSelected ? 'text-gray-400' : 'text-purple-300'}>{label}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute top-full mt-1 right-0 z-50 w-80 max-h-96 overflow-y-auto rounded-lg border border-gray-700 bg-gray-900 shadow-xl">
            <div className="sticky top-0 bg-gray-900 border-b border-gray-700/50 p-2 flex gap-2">
              <button
                onClick={selectAll}
                className={`flex-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${isAllSelected ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' : 'bg-gray-800 text-gray-400 border border-gray-700 hover:border-gray-600'}`}
              >
                All Matches
              </button>
              {recentFileIds.length > 0 && (
                <button
                  onClick={selectRecent}
                  className={`flex-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${!isAllSelected && selectedFileIds.length === recentFileIds.length && recentFileIds.every(id => selectedSet.has(id)) ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' : 'bg-gray-800 text-gray-400 border border-gray-700 hover:border-gray-600'}`}
                >
                  Last 3 Months
                </button>
              )}
              {!isAllSelected && (
                <button onClick={selectAll} className="px-2 py-1.5 rounded text-xs text-gray-500 hover:text-gray-300 border border-gray-700 bg-gray-800">
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="p-1">
              {matches.map(m => {
                const isSelected = isAllSelected || selectedSet.has(m.fileId);
                return (
                  <button
                    key={m.fileId}
                    onClick={() => {
                      if (isAllSelected) {
                        const allExcept = matches.filter(x => x.fileId !== m.fileId).map(x => x.fileId);
                        onSelectionChange(allExcept);
                      } else {
                        toggleMatch(m.fileId);
                      }
                    }}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left text-xs transition-colors ${isSelected ? 'bg-gray-800/80 text-gray-200' : 'text-gray-500 hover:bg-gray-800/40'}`}
                  >
                    <div className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${isSelected ? 'border-purple-500 bg-purple-500/20' : 'border-gray-600'}`}>
                      {isSelected && <Check className="w-2.5 h-2.5 text-purple-400" />}
                    </div>
                    <span className="text-gray-500 w-12 flex-shrink-0">{formatMatchDate(m.date)}</span>
                    <span className="text-gray-400">vs</span>
                    <span className={`flex-1 truncate ${isSelected ? 'text-white' : 'text-gray-400'}`}>{m.opponent}</span>
                    <Badge variant="outline" className="text-xs px-1.5 py-0 border-gray-600 text-gray-400">{m.map}</Badge>
                    {m.score && <span className="text-gray-500 text-xs">{m.score}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function TeamTendencies({ teamName, fileIds }: { teamName: string; fileIds?: string[] }) {
  const [expandedMaps, setExpandedMaps] = useState<Set<string>>(new Set());

  const fileIdsParam = fileIds && fileIds.length > 0 ? fileIds.join(',') : '';
  const { data: tendencyData, isLoading } = useQuery<TeamTendencyData>({
    queryKey: ['/api/team-analysis/tendencies', teamName, fileIdsParam],
    queryFn: async () => {
      const url = fileIdsParam
        ? `/api/team-analysis/tendencies/${encodeURIComponent(teamName)}?fileIds=${encodeURIComponent(fileIdsParam)}`
        : `/api/team-analysis/tendencies/${encodeURIComponent(teamName)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to fetch tendencies');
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

  if (!tendencyData) {
    return (
      <div className="text-center py-8 text-gray-500">
        <p className="text-sm">No tendency data available</p>
      </div>
    );
  }

  const { buyingBehaviour, utilityAndTrades, mapBreakdown } = tendencyData;

  const toggleMap = (map: string) => {
    setExpandedMaps(prev => {
      const next = new Set(prev);
      if (next.has(map)) next.delete(map); else next.add(map);
      return next;
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2">
        <h3 className="text-xl font-semibold text-white">Team Tendencies</h3>
        <Badge variant="outline" className="text-xs">{buyingBehaviour.totalRounds} rounds analysed</Badge>
      </div>

      <div>
        <div className="flex items-center gap-2 mb-3">
          <h4 className="text-base font-semibold text-yellow-400 uppercase tracking-wide">Buying Behaviour</h4>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {['CT', 'T'].map(side => (
            <Card key={side} className={`border-gray-700/50 rounded-xl ${side === 'CT' ? 'bg-blue-500/5' : 'bg-red-500/5'}`}>
              <CardContent className="p-4 space-y-2">
                <div className={`text-sm font-medium ${side === 'CT' ? 'text-blue-400' : 'text-red-400'}`}>{side}-Side Buy Distribution</div>
                {['Full Buy', 'Semi-Buy', 'Semi-Eco', 'Full Eco', 'Pistol'].map(bt => {
                  const stat = buyingBehaviour.bySide[side]?.[bt];
                  if (!stat || stat.rounds === 0) return null;
                  const colors: Record<string, string> = {
                    'Full Buy': 'bg-green-500/70',
                    'Semi-Buy': 'bg-yellow-500/70',
                    'Semi-Eco': 'bg-orange-500/70',
                    'Full Eco': 'bg-red-500/70',
                    'Pistol': 'bg-purple-500/70'
                  };
                  return (
                    <BuyTypeBar
                      key={bt}
                      label={bt}
                      rounds={stat.rounds}
                      wins={stat.wins}
                      winRate={stat.winRate}
                      frequency={stat.frequency}
                      totalRounds={buyingBehaviour.totalRounds}
                      color={colors[bt] || 'bg-gray-500/70'}
                    />
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl mt-3">
          <CardContent className="p-5">
            <div className="text-sm font-medium text-gray-400 mb-3">After a Loss</div>
            <div className="grid grid-cols-2 gap-3">
              <div className="text-center">
                <div className="text-2xl font-bold text-yellow-400">{(buyingBehaviour.afterLoss.forceBuyRate * 100).toFixed(0)}%</div>
                <div className="text-xs text-gray-500">Force Buy ({buyingBehaviour.afterLoss.forceCount})</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-400">{(buyingBehaviour.afterLoss.saveRate * 100).toFixed(0)}%</div>
                <div className="text-xs text-gray-500">Save/Eco ({buyingBehaviour.afterLoss.saveCount})</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {utilityAndTrades && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <h4 className="text-base font-semibold text-orange-400 uppercase tracking-wide">Utility & Trades</h4>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-3">
            <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
              <CardContent className="p-5 text-center">
                <div className="text-2xl font-bold text-white">{utilityAndTrades.utility.perRound.toFixed(1)}</div>
                <div className="text-xs text-gray-500">Util / Round</div>
              </CardContent>
            </Card>
            <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
              <CardContent className="p-5 text-center">
                <div className="text-2xl font-bold text-white">{utilityAndTrades.utility.utilDamage.perRound.toFixed(1)}</div>
                <div className="text-xs text-gray-500">Util DMG / Round</div>
              </CardContent>
            </Card>
            <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
              <CardContent className="p-5 text-center">
                <div className="text-2xl font-bold text-white">{utilityAndTrades.utility.assistedFlashes}</div>
                <div className="text-xs text-gray-500">Flash Assists</div>
              </CardContent>
            </Card>
            <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
              <CardContent className="p-5 text-center">
                <div className={`text-2xl font-bold ${utilityAndTrades.opening.openingKillRate >= 0.5 ? 'text-green-400' : 'text-red-400'}`}>
                  {(utilityAndTrades.opening.openingKillRate * 100).toFixed(0)}%
                </div>
                <div className="text-xs text-gray-500">Opening Kill Rate</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
              <CardContent className="p-5">
                <div className="text-sm font-medium text-gray-400 mb-3">Utility Breakdown</div>
                <div className="space-y-2">
                  {[
                    { label: 'Smokes', value: utilityAndTrades.utility.breakdown.smokes, color: 'bg-gray-400/70' },
                    { label: 'Flashes', value: utilityAndTrades.utility.breakdown.flashes, color: 'bg-yellow-400/70' },
                    { label: 'Molotovs', value: utilityAndTrades.utility.breakdown.molotovs, color: 'bg-orange-500/70' },
                    { label: 'HE Grenades', value: utilityAndTrades.utility.breakdown.he, color: 'bg-red-400/70' },
                  ].sort((a, b) => b.value - a.value).map(item => {
                    const maxUtil = Math.max(
                      utilityAndTrades.utility.breakdown.smokes,
                      utilityAndTrades.utility.breakdown.flashes,
                      utilityAndTrades.utility.breakdown.molotovs,
                      utilityAndTrades.utility.breakdown.he
                    );
                    return (
                      <div key={item.label} className="flex items-center gap-2">
                        <span className="text-sm text-gray-400 min-w-[90px]">{item.label}</span>
                        <div className="flex-1 h-4 bg-gray-900 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${item.color}`} style={{ width: `${maxUtil > 0 ? (item.value / maxUtil) * 100 : 0}%` }} />
                        </div>
                        <span className="text-sm text-gray-300 min-w-[30px] text-right">{item.value}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between mt-2 pt-2 border-t border-gray-700/30">
                  <span className="text-xs text-blue-400">CT Util DMG: {utilityAndTrades.utility.utilDamage.ctSide}</span>
                  <span className="text-xs text-red-400">T Util DMG: {utilityAndTrades.utility.utilDamage.tSide}</span>
                </div>
              </CardContent>
            </Card>

            <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
              <CardContent className="p-5">
                <div className="text-sm font-medium text-gray-400 mb-3">Trade Performance</div>
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div className="text-center bg-green-500/10 rounded-lg p-2">
                    <div className="text-2xl font-bold text-green-400">{(utilityAndTrades.trades.teamTradeKillRate * 100).toFixed(0)}%</div>
                    <div className="text-xs text-gray-500">Trade Kill Rate</div>
                  </div>
                  <div className="text-center bg-blue-500/10 rounded-lg p-2">
                    <div className="text-2xl font-bold text-blue-400">{(utilityAndTrades.trades.teamTradedWhenDied * 100).toFixed(0)}%</div>
                    <div className="text-xs text-gray-500">Traded When Died</div>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-xs text-gray-500 uppercase tracking-wider mb-2">Per Player</div>
                  {utilityAndTrades.trades.playerBreakdown
                    .sort((a, b) => b.tradeKillRate - a.tradeKillRate)
                    .map(p => (
                      <div key={p.name} className="flex items-center justify-between text-sm">
                        <span className="text-gray-300">{p.name}</span>
                        <div className="flex gap-3">
                          <span className="text-green-400">{(p.tradeKillRate * 100).toFixed(0)}% TK</span>
                          <span className="text-blue-400">{(p.tradedWhenDied * 100).toFixed(0)}% TD</span>
                        </div>
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center gap-2 mb-3">
          <h4 className="text-base font-semibold text-cyan-400 uppercase tracking-wide">Map Breakdown</h4>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {mapBreakdown.map(mapInfo => (
            <MapCard
              key={mapInfo.map}
              mapInfo={mapInfo}
              isExpanded={expandedMaps.has(mapInfo.map)}
              onToggle={() => toggleMap(mapInfo.map)}
            />
          ))}
        </div>
      </div>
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

  const buyTypeMetrics = [
    { label: 'Full Buy Win Rate', value: roundMetrics.fullBuyWinRate },
    { label: 'Force Round Win Rate', value: roundMetrics.forceRoundWinRate },
    { label: 'Eco Round Win Rate', value: roundMetrics.ecoRoundWinRate },
    { label: 'Pistol Round Win Rate', value: roundMetrics.pistolRoundWinRate },
  ];

  const getAntiEcoColor = (v: number) => v >= 0.80 ? 'text-green-400' : v >= 0.65 ? 'text-yellow-400' : 'text-red-400';
  const getAntiForceColor = (v: number) => v >= 0.65 ? 'text-green-400' : v >= 0.50 ? 'text-yellow-400' : 'text-red-400';

  const getWinAfterLossColor = (v: number) => v >= 0.45 ? 'text-green-400' : v >= 0.35 ? 'text-yellow-400' : 'text-red-400';
  const getWinAfter2LossColor = (v: number) => v >= 0.35 ? 'text-green-400' : v >= 0.25 ? 'text-yellow-400' : 'text-red-400';
  const getWinAfter3PlusLossColor = (v: number) => v >= 0.25 ? 'text-green-400' : v >= 0.15 ? 'text-yellow-400' : 'text-red-400';
  const getWinAfterWinColor = (v: number) => v >= 0.60 ? 'text-green-400' : v >= 0.50 ? 'text-yellow-400' : 'text-red-400';

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {buyTypeMetrics.map(m => (
          <Card key={m.label} className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-sm font-medium text-gray-400">{m.label}</span>
              </div>
              <div className="text-3xl font-bold text-white">{formatPct(m.value)}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div>
        <h4 className="text-base font-medium text-gray-300 mb-4">Opponent Economy Close-Out</h4>
        <div className="grid grid-cols-3 gap-4">
          <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-5">
              <span className="text-sm text-gray-400">Anti-Eco Win Rate</span>
              <div className={`text-2xl font-bold mt-1 ${getAntiEcoColor(roundMetrics.antiEcoWinRate)}`}>
                {formatPct(roundMetrics.antiEcoWinRate)}
              </div>
              <div className="text-xs text-gray-500 mt-2">{roundMetrics.antiEcoRounds} rounds</div>
            </CardContent>
          </Card>
          <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-5">
              <span className="text-sm text-gray-400">Anti-Force Win Rate</span>
              <div className={`text-2xl font-bold mt-1 ${getAntiForceColor(roundMetrics.antiForceWinRate)}`}>
                {formatPct(roundMetrics.antiForceWinRate)}
              </div>
              <div className="text-xs text-gray-500 mt-2">{roundMetrics.antiForceRounds} rounds</div>
            </CardContent>
          </Card>
          <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-5">
              <span className="text-sm text-gray-400">Overall vs Eco+Force</span>
              <div className="text-2xl font-bold mt-1 text-white">
                {formatPct(roundMetrics.antiEcoForceOverall)}
              </div>
              <div className="text-xs text-gray-500 mt-2">{roundMetrics.antiEcoRounds + roundMetrics.antiForceRounds} rounds</div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div>
        <h4 className="text-base font-medium text-gray-300 mb-4">Streak & Momentum</h4>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-5">
              <span className="text-sm text-gray-400">Win After Loss</span>
              <div className={`text-2xl font-bold mt-1 ${getWinAfterLossColor(roundMetrics.winAfterLossRate)}`}>
                {formatPct(roundMetrics.winAfterLossRate)}
              </div>
              <div className="text-xs text-gray-500 mt-2">{roundMetrics.winAfterLossRounds} rounds</div>
            </CardContent>
          </Card>
          <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-5">
              <span className="text-sm text-gray-400">Win After 2-Loss Streak</span>
              <div className={`text-2xl font-bold mt-1 ${getWinAfter2LossColor(roundMetrics.winAfter2LossStreakRate)}`}>
                {formatPct(roundMetrics.winAfter2LossStreakRate)}
              </div>
              <div className="text-xs text-gray-500 mt-2">{roundMetrics.winAfter2LossStreakRounds} rounds</div>
            </CardContent>
          </Card>
          <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-5">
              <span className="text-sm text-gray-400">Win After 3+ Loss Streak</span>
              <div className={`text-2xl font-bold mt-1 ${getWinAfter3PlusLossColor(roundMetrics.winAfter3PlusLossStreakRate)}`}>
                {formatPct(roundMetrics.winAfter3PlusLossStreakRate)}
              </div>
              <div className="text-xs text-gray-500 mt-2">{roundMetrics.winAfter3PlusLossStreakRounds} rounds</div>
            </CardContent>
          </Card>
          <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-5">
              <span className="text-sm text-gray-400">Win After Win</span>
              <div className={`text-2xl font-bold mt-1 ${getWinAfterWinColor(roundMetrics.winAfterWinRate)}`}>
                {formatPct(roundMetrics.winAfterWinRate)}
              </div>
              <div className="text-xs text-gray-500 mt-2">{roundMetrics.winAfterWinRounds} rounds</div>
            </CardContent>
          </Card>
          <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-5">
              <span className="text-sm text-gray-400">Eco After Loss</span>
              <div className="text-2xl font-bold mt-1 text-white">
                {formatPct(roundMetrics.ecoAfterLossRate)}
              </div>
              <div className="text-xs text-gray-500 mt-2">{roundMetrics.ecoAfterLossRounds} rounds</div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function AdvantageCard({ 
  label, rate, roundCount, borderColor, bgColor, colorFn, drilldownRounds 
}: { 
  label: string; rate: number; roundCount: number; borderColor: string; bgColor: string; 
  colorFn: (v: number) => string; drilldownRounds: RoundDrilldownItem[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'W' | 'L'>('all');
  const hasDrilldown = drilldownRounds.length > 0;
  const filteredRounds = outcomeFilter === 'W' ? drilldownRounds.filter(r => r.won)
    : outcomeFilter === 'L' ? drilldownRounds.filter(r => !r.won)
    : drilldownRounds;

  return (
    <>
      <Card className={`${borderColor} ${bgColor} rounded-xl`}>
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
          <CollapsibleTrigger asChild>
            <CardContent className={`p-6 ${hasDrilldown ? 'cursor-pointer hover:bg-white/[0.02]' : ''} transition-colors`}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-sm font-medium text-gray-400">{label}</span>
                  </div>
                  <div className={`text-3xl font-bold ${colorFn(rate)}`}>
                    {rate.toFixed(1)}%
                  </div>
                  <div className="text-xs text-gray-500 mt-2">{roundCount} rounds</div>
                </div>
                {hasDrilldown && (
                  isOpen ? <ChevronDown className="w-5 h-5 text-gray-500" /> : <ChevronRight className="w-5 h-5 text-gray-500" />
                )}
              </div>
            </CardContent>
          </CollapsibleTrigger>
          {hasDrilldown && (
            <CollapsibleContent>
              <div className="px-6 pb-6 border-t border-white/5">
                <div className="mt-3 flex items-center justify-end mb-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-60 hover:opacity-100 transition-opacity"
                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); setIsExpanded(true); }}
                    data-testid="expand-drilldown"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <RoundDrilldownList
                  rounds={filteredRounds}
                  outcomeFilter={outcomeFilter}
                  setOutcomeFilter={setOutcomeFilter}
                  totalCount={drilldownRounds.length}
                  maxItems={50}
                  maxHeight="max-h-64"
                />
              </div>
            </CollapsibleContent>
          )}
        </Collapsible>
      </Card>

      {hasDrilldown && (
        <Dialog open={isExpanded} onOpenChange={setIsExpanded}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-6" data-testid="drilldown-dialog">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <span>{label}</span>
                <span className={`text-sm font-bold ${colorFn(rate)}`}>{rate.toFixed(1)}%</span>
              </DialogTitle>
              <DialogDescription>{roundCount} rounds analyzed</DialogDescription>
            </DialogHeader>
            <div className="mt-4">
              <RoundDrilldownList
                rounds={filteredRounds}
                outcomeFilter={outcomeFilter}
                setOutcomeFilter={setOutcomeFilter}
                totalCount={drilldownRounds.length}
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function SidePerformancePanel({ roundMetrics, drilldownData }: { roundMetrics: TeamRoundMetrics | null; drilldownData?: Record<string, RoundDrilldownItem[]> }) {
  if (!roundMetrics) return null;

  const tWinRate = (roundMetrics.overallTWinRate || 0) * 100;
  const ctWinRate = (roundMetrics.overallCTWinRate || 0) * 100;
  const adv5v4 = (roundMetrics.advantage5v4Rate || 0) * 100;
  const disadv4v5 = (roundMetrics.disadvantage4v5Rate || 0) * 100;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <Card className="border-red-500/20 bg-red-500/5 rounded-xl">
        <CardContent className="p-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm font-medium text-gray-400">T-Side</span>
          </div>
          <div className={`text-3xl font-bold ${tWinRate >= 50 ? 'text-green-400' : 'text-red-400'}`}>
            {tWinRate.toFixed(1)}%
          </div>
          <div className="text-xs text-gray-500 mt-2">{roundMetrics.tRoundsPlayed} rounds played</div>
        </CardContent>
      </Card>
      <Card className="border-blue-500/20 bg-blue-500/5 rounded-xl">
        <CardContent className="p-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm font-medium text-gray-400">CT-Side</span>
          </div>
          <div className={`text-3xl font-bold ${ctWinRate >= 50 ? 'text-green-400' : 'text-red-400'}`}>
            {ctWinRate.toFixed(1)}%
          </div>
          <div className="text-xs text-gray-500 mt-2">{roundMetrics.ctRoundsPlayed} rounds played</div>
        </CardContent>
      </Card>
      <AdvantageCard
        label="5v4 Conversion"
        rate={adv5v4}
        roundCount={roundMetrics.advantage5v4Rounds || 0}
        borderColor="border-green-500/20"
        bgColor="bg-green-500/5"
        colorFn={(v) => v >= 70 ? 'text-green-400' : v >= 60 ? 'text-blue-400' : 'text-yellow-400'}
        drilldownRounds={drilldownData?.advantage5v4DrilldownRounds || []}
      />
      <AdvantageCard
        label="4v5 Conversion"
        rate={disadv4v5}
        roundCount={roundMetrics.disadvantage4v5Rounds || 0}
        borderColor="border-orange-500/20"
        bgColor="bg-orange-500/5"
        colorFn={(v) => v >= 30 ? 'text-green-400' : v >= 20 ? 'text-blue-400' : 'text-yellow-400'}
        drilldownRounds={drilldownData?.disadvantage4v5DrilldownRounds || []}
      />
    </div>
  );
}

function TeamSelectorDropdown({ teams, selectedTeam, onSelect }: { teams: TeamWithTIR[]; selectedTeam: string; onSelect: (name: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');

  const filtered = search.trim()
    ? teams.filter(t => t.name.toLowerCase().includes(search.toLowerCase()))
    : teams;

  const current = teams.find(t => t.name === selectedTeam);

  return (
    <div className="relative">
      <button
        onClick={() => { setIsOpen(!isOpen); setSearch(''); }}
        className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 hover:border-purple-500/50 transition-colors text-sm min-w-[280px]"
      >
        {current && <LazyTeamLogo teamName={current.name} size="sm" />}
        <span className="text-white flex-1 text-left">{current?.name || 'Select a team...'}</span>
        {current && <span className="text-gray-500 text-xs">TIR: {current.tir?.toFixed(2)}</span>}
        <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute top-full mt-1.5 right-0 z-50 w-80 rounded-xl border border-gray-700 bg-gray-900 shadow-2xl">
            <div className="p-3 border-b border-gray-700/50">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search teams..."
                  autoFocus
                  className="w-full pl-9 pr-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50"
                />
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <div className="px-3 py-4 text-center text-sm text-gray-500">No teams found</div>
              ) : (
                filtered.map(team => (
                  <button
                    key={team.name}
                    onClick={() => { onSelect(team.name); setIsOpen(false); }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${team.name === selectedTeam ? 'bg-purple-500/15 text-white' : 'text-gray-300 hover:bg-gray-800'}`}
                  >
                    <LazyTeamLogo teamName={team.name} size="sm" />
                    <span className="flex-1">{team.name}</span>
                    <span className="text-gray-500 text-xs">TIR: {team.tir?.toFixed(2)}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

interface HeadToHeadData {
  team1Name: string;
  team2Name: string;
  totalMatches: number;
  team1Wins: number;
  team2Wins: number;
  team1WinRate: number;
  recentForm: Array<{
    matchName: string;
    mapName: string;
    winner: string;
    team1Score: number;
    team2Score: number;
    date?: string;
    gameNumber?: string;
  }>;
  mapBreakdown: Array<{
    mapName: string;
    team1Wins: number;
    team2Wins: number;
    totalGames: number;
    team1WinRate: number;
  }>;
  lastMeeting?: {
    matchName: string;
    mapName: string;
    winner: string;
    team1Score: number;
    team2Score: number;
    date?: string;
    gameNumber?: string;
  };
}

function HeadToHeadPanel({ teamName, opponents }: { teamName: string; opponents: OpponentData[] }) {
  const [selectedOpponent, setSelectedOpponent] = useState<string>('');

  const sortedOpponents = [...opponents].sort((a, b) => b.roundsPlayed - a.roundsPlayed);

  const { data: h2hData, isLoading: isLoadingH2H } = useQuery<HeadToHeadData>({
    queryKey: ['/api/match-predictor/head-to-head', teamName, selectedOpponent],
    queryFn: async () => {
      const res = await fetch(`/api/match-predictor/head-to-head?team1=${encodeURIComponent(teamName)}&team2=${encodeURIComponent(selectedOpponent)}`);
      if (!res.ok) throw new Error('Failed to fetch H2H data');
      return res.json();
    },
    enabled: !!selectedOpponent,
  });

  return (
    <div className="space-y-8">
      <div>
        <Select value={selectedOpponent} onValueChange={setSelectedOpponent}>
          <SelectTrigger className="w-full md:w-96 h-11 bg-gray-800/80 border-gray-700/50 rounded-xl text-sm">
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
      </div>

      {!selectedOpponent && (
        <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
          <CardContent className="py-16 text-center text-gray-500">
            <p className="text-base">Select an opponent to view head-to-head analysis</p>
          </CardContent>
        </Card>
      )}

      {selectedOpponent && isLoadingH2H && (
        <div className="space-y-4">
          <div className="h-40 bg-gray-800/50 border border-gray-700/50 rounded-xl animate-pulse" />
          <div className="h-56 bg-gray-800/50 border border-gray-700/50 rounded-xl animate-pulse" />
          <div className="h-40 bg-gray-800/50 border border-gray-700/50 rounded-xl animate-pulse" />
        </div>
      )}

      {selectedOpponent && !isLoadingH2H && h2hData && h2hData.totalMatches === 0 && (
        <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
          <CardContent className="py-16 text-center text-gray-500">
            <p className="text-base">No head-to-head matches found between {teamName} and {selectedOpponent}</p>
          </CardContent>
        </Card>
      )}

      {selectedOpponent && !isLoadingH2H && h2hData && h2hData.totalMatches > 0 && (
        <>
          <Card className="border-gray-700/50 bg-gray-800/50 rounded-xl">
            <CardContent className="p-8">
              <div className="flex items-center justify-between mb-4">
                <div className="text-center flex-1">
                  <div className="text-2xl font-bold text-white">{h2hData.team1Name}</div>
                  <div className="text-4xl font-bold text-green-400 mt-1">{h2hData.team1Wins}</div>
                  <div className="text-sm text-gray-500">wins</div>
                </div>
                <div className="text-center px-6">
                  <div className="text-sm text-gray-500 uppercase tracking-wider">Total Maps</div>
                  <div className="text-3xl font-bold text-white">{h2hData.totalMatches}</div>
                  <div className="text-sm text-gray-500">played</div>
                </div>
                <div className="text-center flex-1">
                  <div className="text-2xl font-bold text-white">{h2hData.team2Name}</div>
                  <div className="text-4xl font-bold text-red-400 mt-1">{h2hData.team2Wins}</div>
                  <div className="text-sm text-gray-500">wins</div>
                </div>
              </div>
              <div className="w-full h-4 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full transition-all"
                  style={{ width: `${(h2hData.team1WinRate * 100).toFixed(1)}%` }}
                />
              </div>
              <div className="flex justify-between mt-2">
                <span className="text-sm text-green-400">{(h2hData.team1WinRate * 100).toFixed(1)}%</span>
                <span className="text-sm text-red-400">{((1 - h2hData.team1WinRate) * 100).toFixed(1)}%</span>
              </div>
            </CardContent>
          </Card>

          {h2hData.recentForm.length > 0 && (
            <div>
              <h3 className="text-base font-semibold text-gray-400 uppercase tracking-wide mb-4">Recent Matches</h3>
              <div className="space-y-3">
                {h2hData.recentForm.map((match, idx) => {
                  const team1Won = match.winner === h2hData.team1Name;
                  return (
                    <Card key={idx} className="border-gray-700/50 bg-gray-800/50 rounded-xl">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            {match.date && (
                              <span className="text-sm text-gray-500 min-w-[100px]">
                                {new Date(match.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                              </span>
                            )}
                            <Badge variant="outline" className="text-sm border-gray-600/50 rounded-lg px-3 py-1 text-gray-300">
                              {match.mapName}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className={`text-base font-bold ${team1Won ? 'text-green-400' : 'text-gray-400'}`}>
                              {h2hData.team1Name}
                            </span>
                            <span className="text-base font-bold text-white">
                              {match.team1Score} - {match.team2Score}
                            </span>
                            <span className={`text-base font-bold ${!team1Won ? 'text-red-400' : 'text-gray-400'}`}>
                              {h2hData.team2Name}
                            </span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {h2hData.mapBreakdown.length > 0 && (
            <div>
              <h3 className="text-base font-semibold text-gray-400 uppercase tracking-wide mb-4">Map Breakdown</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {h2hData.mapBreakdown.map(map => {
                  const winRate = map.team1WinRate * 100;
                  const favorable = winRate >= 50;
                  return (
                    <Card key={map.mapName} className="border-gray-700/50 bg-gray-800/50 rounded-xl">
                      <CardContent className="p-5">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-base font-medium text-white">{map.mapName}</span>
                          <Badge
                            variant="outline"
                            className={`text-sm rounded-lg px-2.5 py-1 ${favorable ? 'border-green-500/30 text-green-400' : 'border-red-500/30 text-red-400'}`}
                          >
                            {winRate.toFixed(0)}%
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between text-sm text-gray-400 mb-2">
                          <span>{h2hData.team1Name}: {map.team1Wins}W</span>
                          <span>{h2hData.team2Name}: {map.team2Wins}W</span>
                        </div>
                        <div className="w-full h-3 bg-gray-700 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${favorable ? 'bg-green-500' : 'bg-red-500'}`}
                            style={{ width: `${winRate}%` }}
                          />
                        </div>
                        <div className="text-sm text-gray-500 mt-2 text-center">
                          {map.totalGames} game{map.totalGames !== 1 ? 's' : ''}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function TeamAnalysisPage() {
  const { teams, players, isReady } = useCoreData();
  const [selectedTeam, setSelectedTeam] = useLocalStorage<string>('cs2-team-analysis-selected', '');
  const [openDrilldowns, setOpenDrilldowns] = useState<Set<string>>(new Set());
  const [selectedPlayers, setSelectedPlayers] = useState<Set<string>>(new Set());
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [, setLocation] = useLocation();

  const managedTeams = (teams || []).filter(t => t.name !== 'No Team');
  const allPlayers = players || [];

  const currentTeam = managedTeams.find(t => t.name === selectedTeam);

  useEffect(() => {
    if ((!selectedTeam || selectedTeam === 'No Team') && managedTeams.length > 0) {
      const og = managedTeams.find(t => t.name === 'OG');
      setSelectedTeam(og ? og.name : managedTeams[0].name);
    }
  }, [managedTeams, selectedTeam, setSelectedTeam]);

  useEffect(() => {
    setSelectedPlayers(new Set());
    setSelectedFileIds([]);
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
    <div className="px-8 py-10 max-w-7xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Team Analysis</h1>
          <p className="text-sm text-gray-400 mt-1">In-depth team performance breakdown and tactical insights</p>
        </div>
        <TeamSelectorDropdown
          teams={managedTeams}
          selectedTeam={selectedTeam}
          onSelect={setSelectedTeam}
        />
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
              <TabsList className="w-full bg-gray-800/20 border border-gray-700/30 p-1.5 rounded-xl gap-1">
                <TabsTrigger value="strengths" className="flex-1 rounded-lg py-2.5 text-sm font-medium data-[state=active]:bg-gray-700/80 data-[state=active]:text-white data-[state=active]:shadow-sm transition-all">
                  Strengths & Weaknesses
                </TabsTrigger>
                <TabsTrigger value="economy" className="flex-1 rounded-lg py-2.5 text-sm font-medium data-[state=active]:bg-gray-700/80 data-[state=active]:text-white data-[state=active]:shadow-sm transition-all">
                  Economy
                </TabsTrigger>
                <TabsTrigger value="players" className="flex-1 rounded-lg py-2.5 text-sm font-medium data-[state=active]:bg-gray-700/80 data-[state=active]:text-white data-[state=active]:shadow-sm transition-all">
                  Player Attribution
                </TabsTrigger>
                <TabsTrigger value="tendencies" className="flex-1 rounded-lg py-2.5 text-sm font-medium data-[state=active]:bg-gray-700/80 data-[state=active]:text-white data-[state=active]:shadow-sm transition-all">
                  Team Tendencies
                </TabsTrigger>
                <TabsTrigger value="h2h" className="flex-1 rounded-lg py-2.5 text-sm font-medium data-[state=active]:bg-gray-700/80 data-[state=active]:text-white data-[state=active]:shadow-sm transition-all">
                  H2H
                </TabsTrigger>
              </TabsList>

              <TabsContent value="strengths" className="mt-4 space-y-8">
                <SidePerformancePanel roundMetrics={analysisData?.roundMetrics || null} drilldownData={analysisData?.roundDrilldown} />

                {weaknesses.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-4">
                      <h3 className="text-base font-semibold text-red-400 uppercase tracking-wide">Weaknesses</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                    <div className="flex items-center gap-2 mb-4">
                      <h3 className="text-base font-semibold text-green-400 uppercase tracking-wide">Strengths & Neutral</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  playerOpeningDuels={analysisData?.playerOpeningDuels || []}
                  teamPlayers={filteredTeamPlayers}
                  roundMetrics={analysisData?.roundMetrics || null}
                />
              </TabsContent>

              <TabsContent value="tendencies" className="mt-4 space-y-4">
                <div className="flex items-center justify-end">
                  <MatchSelector
                    teamName={selectedTeam}
                    selectedFileIds={selectedFileIds}
                    onSelectionChange={setSelectedFileIds}
                  />
                </div>
                <TeamTendencies teamName={selectedTeam} fileIds={selectedFileIds} />
              </TabsContent>

              <TabsContent value="h2h" className="mt-4">
                <HeadToHeadPanel teamName={selectedTeam} opponents={analysisData?.opponents || []} />
              </TabsContent>
            </Tabs>
          )}
        </>
      )}
    </div>
  );
}
