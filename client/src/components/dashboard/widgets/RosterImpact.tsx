import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Loader2, TrendingUp, TrendingDown, ArrowRight, Users, AlertCircle, Clock, Search, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState, useMemo } from 'react';
import ExpandableWidget from '../ExpandableWidget';

interface RosterImpactData {
  playerName: string;
  steamId: string;
  previousTeam: string;
  newTeam: string;
  changeEventName: string;
  playerPivBefore: number;
  playerPivAfter: number;
  playerPivDelta: number;
  teamTirBefore: number;
  teamTirAfter: number;
  teamTirDelta: number;
  impactScore: number;
  mapsPlayed: number;
}

interface RosterImpactResponse {
  status: 'ready' | 'warming';
  data: RosterImpactData[];
  message?: string;
}

export default function RosterImpact() {
  const [searchQuery, setSearchQuery] = useState('');
  
  const { data: response, isLoading, error } = useQuery<RosterImpactResponse>({
    queryKey: ['/api/roster-impact'],
    staleTime: (query) => {
      const data = query.state.data;
      if (data?.status === 'warming' || (data?.status === 'ready' && data?.data?.length === 0)) {
        return 0;
      }
      return 5 * 60 * 1000;
    },
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.status === 'warming' || (data?.status === 'ready' && data?.data?.length === 0)) {
        return 5000;
      }
      return 5 * 60 * 1000;
    },
  });
  
  const impacts = response?.data || [];
  const isWarming = response?.status === 'warming' || (response?.status === 'ready' && impacts.length === 0);
  
  // Filter impacts by search query (player name or team name)
  const filteredImpacts = useMemo(() => {
    if (!searchQuery.trim()) return impacts;
    const query = searchQuery.toLowerCase();
    return impacts.filter(impact => 
      impact.playerName.toLowerCase().includes(query) ||
      impact.previousTeam.toLowerCase().includes(query) ||
      impact.newTeam.toLowerCase().includes(query)
    );
  }, [impacts, searchQuery]);

  if (isLoading) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-purple-500" />
            Top Performer Impact
          </CardTitle>
        </CardHeader>
        <CardContent className="flex justify-center items-center p-12">
          <Loader2 className="h-8 w-8 animate-spin text-purple-500" />
        </CardContent>
      </Card>
    );
  }

  if (isWarming) {
    const warmingContent = (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm" data-testid="widget-roster-impact-warming">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-purple-500" />
            Top Performer Impact
          </CardTitle>
          <CardDescription>Elite players making the biggest impact vs league average</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <Clock className="h-12 w-12 text-purple-500/50 mx-auto mb-4 animate-pulse" />
          <p className="text-muted-foreground">Preparing data...</p>
          <p className="text-xs text-muted-foreground mt-2">Cache is warming up, will refresh automatically</p>
        </CardContent>
      </Card>
    );
    return (
      <ExpandableWidget title="Top Performer Impact - Detailed View">
        {warmingContent}
      </ExpandableWidget>
    );
  }

  if (error || impacts.length === 0) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-purple-500" />
            Top Performer Impact
          </CardTitle>
          <CardDescription>Elite players making the biggest impact vs league average</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-purple-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No roster impact data available</p>
          <p className="text-xs text-muted-foreground mt-2">Roster changes are detected from match history</p>
        </CardContent>
      </Card>
    );
  }

  const displayData = searchQuery ? filteredImpacts : filteredImpacts.slice(0, 5);

  const getImpactColor = (impactScore: number) => {
    if (impactScore > 5) return 'bg-green-500/20 border-green-500/30';
    if (impactScore > 0) return 'bg-emerald-500/20 border-emerald-500/30';
    if (impactScore > -5) return 'bg-yellow-500/20 border-yellow-500/30';
    return 'bg-red-500/20 border-red-500/30';
  };

  const getDeltaDisplay = (delta: number, prefix: string = '') => {
    const color = delta > 0 ? 'text-green-400' : delta < 0 ? 'text-red-400' : 'text-gray-400';
    const icon = delta > 0 ? <TrendingUp className="h-3 w-3" /> : delta < 0 ? <TrendingDown className="h-3 w-3" /> : null;
    return (
      <span className={`flex items-center gap-1 ${color}`}>
        {icon}
        {delta > 0 ? '+' : ''}{delta.toFixed(2)} {prefix}
      </span>
    );
  };

  const widgetContent = (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-roster-impact">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Users className="h-5 w-5 text-purple-500" />
          Top Performer Impact
        </CardTitle>
        <CardDescription>Elite players making the biggest impact vs league average</CardDescription>
        <div className="relative mt-2">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search player or team..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 h-9 text-sm"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-2.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {searchQuery && (
          <p className="text-xs text-muted-foreground mt-1">
            {filteredImpacts.length} result{filteredImpacts.length !== 1 ? 's' : ''} found
          </p>
        )}
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
          {displayData.length === 0 && searchQuery && (
            <div className="text-center py-6 text-muted-foreground">
              <p>No matches found for "{searchQuery}"</p>
              <p className="text-xs mt-1">Try a different player or team name</p>
            </div>
          )}
          {displayData.map((transfer, index) => (
            <div
              key={`${transfer.steamId}-${transfer.changeEventName}`}
              className={`p-4 rounded-lg border-2 transition-all ${getImpactColor(transfer.impactScore)}`}
              data-testid={`roster-impact-${index}`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2 py-1 rounded bg-purple-500/30 text-purple-300">
                    #{index + 1}
                  </span>
                  <span className="font-semibold text-sm">{transfer.playerName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium px-2 py-1 rounded bg-black/30">
                    Impact: {transfer.impactScore > 0 ? '+' : ''}{transfer.impactScore.toFixed(1)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 mb-3 text-sm">
                <span className="text-muted-foreground truncate max-w-[100px]">{transfer.previousTeam}</span>
                <ArrowRight className="h-4 w-4 text-purple-400 flex-shrink-0" />
                <span className="font-medium text-purple-300 truncate max-w-[100px]">{transfer.newTeam}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-black/20 rounded-md p-2">
                  <div className="text-xs text-muted-foreground mb-1">PIV Change</div>
                  <div className="text-sm font-bold">
                    {getDeltaDisplay(transfer.playerPivDelta)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {transfer.playerPivBefore.toFixed(2)} → {transfer.playerPivAfter.toFixed(2)}
                  </div>
                </div>
                <div className="bg-black/20 rounded-md p-2">
                  <div className="text-xs text-muted-foreground mb-1">Team TIR Change</div>
                  <div className="text-sm font-bold">
                    {getDeltaDisplay(transfer.teamTirDelta)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {transfer.teamTirBefore.toFixed(2)} → {transfer.teamTirAfter.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="mt-2 text-xs text-muted-foreground">
                Joined at: {transfer.changeEventName.replace(/_/g, ' ')}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t border-purple-800/20">
          <div className="flex items-center gap-4 text-xs flex-wrap">
            <div className="flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-green-500" />
              <span className="text-muted-foreground">Positive Impact</span>
            </div>
            <div className="flex items-center gap-1">
              <TrendingDown className="h-3 w-3 text-red-500" />
              <span className="text-muted-foreground">Negative Impact</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <ExpandableWidget title="Top Performer Impact - Detailed View">
      {widgetContent}
    </ExpandableWidget>
  );
}
