import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import RoleBadge from "@/components/ui/role-badge";
import LazyPlayerImage from "@/components/ui/LazyPlayerImage";
import LazyTeamLogo from "@/components/ui/LazyTeamLogo";
import RoleFilterChips from "@/components/players/RoleFilterChips";
import { Search, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { PlayerRole } from "@shared/schema";
import { 
  calculatePlayerValuation, 
  formatContractPrice, 
  getValueTierColor, 
  getValueTierLabel,
  PlayerValuation
} from "@/lib/playerValuation";
import { PlayerWithPIV } from "@shared/schema";

interface TeamWithPlayers {
  id: string;
  name: string;
  players: PlayerWithPIV[];
  avgPIV: number;
  tir: number;
}

export default function TransferMarketPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [budgetMax, setBudgetMax] = useState(4000000); // $4M max
  const [sortBy, setSortBy] = useState<"valueRating" | "piv" | "price">("valueRating");
  const [roleFilter, setRoleFilter] = useState<string>("All Roles");

  const hasRole = (player: PlayerWithPIV, role: string): boolean => {
    if (role === "All Roles") return true;
    return (
      player.role === role ||
      player.ctRole === role ||
      player.tRole === role ||
      (role === PlayerRole.IGL && player.isIGL === true)
    );
  };

  // Fetch all teams with players using cached PIV data
  // Use same queryKey as CoreDataContext to share cache and avoid duplicate fetches
  const { data: teams, isLoading } = useQuery<TeamWithPlayers[]>({
    queryKey: ['teams-cached'],
    queryFn: async () => {
      console.log('🎯 Transfer Market: Fetching cached teams...');
      
      const teamsResponse = await fetch('/api/teams-cached');
      if (!teamsResponse.ok) {
        throw new Error(`Teams API failed: ${teamsResponse.statusText}`);
      }
      
      const responseData = await teamsResponse.json();
      
      // Handle various cache states
      if (responseData.status === 'ready' && Array.isArray(responseData.data)) {
        const teamsData = responseData.data;
        console.log('✅ Transfer Market: Teams loaded:', teamsData.length, 'teams');
        if (teamsData.length > 0 && teamsData[0]?.players?.length > 0) {
          console.log('📊 Sample player PIV:', teamsData[0].players[0].name, '=', teamsData[0].players[0].piv);
        }
        return teamsData;
      }
      
      // If cache is still warming/building, return empty and let refetch handle it
      if (responseData.status === 'loading' || responseData.status === 'warming' || responseData.status === 'building') {
        console.log('⏳ Transfer Market: Cache still building, will retry...');
        throw new Error('Cache still building');
      }
      
      // Fallback for direct array response
      if (Array.isArray(responseData)) {
        console.log('✅ Transfer Market: Direct array response:', responseData.length, 'teams');
        return responseData;
      }
      
      console.log('⚠️ Transfer Market: Unexpected response format');
      return [];
    },
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 10 * 60 * 1000, // 10 minutes
    retry: 10, // Retry up to 10 times while cache builds
    retryDelay: 3000, // Wait 3 seconds between retries
  });

  // Flatten all players and calculate valuations
  const playersWithValuation = useMemo(() => {
    if (!teams || !Array.isArray(teams)) return [];

    const allPlayers = teams.flatMap(team => 
      team.players.map(player => ({
        ...player,
        team: team.name,
        id: player.id,
      }))
    );

    // Calculate valuations for each player
    const valuations = allPlayers.map(player => {
      const valuation = calculatePlayerValuation(
        player.price || 0,
        player.piv || player.authenticPIV || 0,
        allPlayers
      );

      return {
        player,
        valuation,
      };
    });

    return valuations;
  }, [teams]);

  // Filter and sort players
  const filteredPlayers = useMemo(() => {
    let filtered = playersWithValuation;

    // Apply search filter
    if (searchQuery) {
      filtered = filtered.filter(item => 
        item.player.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.player.team.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // Apply budget filter
    filtered = filtered.filter(item => 
      (item.player.price || 0) <= budgetMax
    );

    // Apply role filter
    filtered = filtered.filter(item => hasRole(item.player, roleFilter));

    // Apply sorting
    filtered.sort((a, b) => {
      if (sortBy === "valueRating") {
        return b.valuation.valueRating - a.valuation.valueRating;
      } else if (sortBy === "piv") {
        return (b.player.piv || 0) - (a.player.piv || 0);
      } else {
        return (b.player.price || 0) - (a.player.price || 0);
      }
    });

    return filtered;
  }, [playersWithValuation, searchQuery, budgetMax, sortBy, roleFilter]);

  const getValueTierIcon = (tier: PlayerValuation['valueTier']) => {
    if (tier === 'bargain') return <TrendingUp className="w-4 h-4 text-green-400" />;
    if (tier === 'good_value') return <TrendingUp className="w-4 h-4 text-blue-400" />;
    if (tier === 'expensive' || tier === 'overpriced') return <TrendingDown className="w-4 h-4 text-red-400" />;
    return <Minus className="w-4 h-4 text-slate-400" />;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent mb-2">
            Transfer Market
          </h1>
          <p className="text-slate-400">
            Discover undervalued talent using PIV-to-Value analysis
          </p>
        </div>

        <Card className="bg-slate-900/50 border-slate-800 mb-6">
          <CardHeader>
            <CardTitle className="text-slate-100">Market Filters</CardTitle>
            <CardDescription className="text-slate-400">
              Search for diamonds in the rough
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search by player or team..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-slate-800/50 border-slate-700 text-slate-100"
                data-testid="input-search-player"
              />
            </div>

            {/* Budget Slider */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm text-slate-400">Max Budget</label>
                <span className="text-sm font-medium text-cyan-400">
                  {formatContractPrice(budgetMax)}
                </span>
              </div>
              <Slider
                value={[budgetMax]}
                onValueChange={(value) => setBudgetMax(value[0])}
                min={0}
                max={4000000}
                step={50000}
                className="w-full"
                data-testid="slider-budget"
              />
            </div>

            {/* Sort */}
            <div>
              <label className="text-sm text-slate-400 mb-2 block">Sort By</label>
              <Select value={sortBy} onValueChange={(value: any) => setSortBy(value)}>
                <SelectTrigger className="bg-slate-800/50 border-slate-700 text-slate-100" data-testid="select-sort">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="valueRating">Value Rating (Best Deals)</SelectItem>
                  <SelectItem value="piv">PIV (Performance)</SelectItem>
                  <SelectItem value="price">Contract Price</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Role Filter */}
            <div>
              <label className="text-sm text-slate-400 mb-2 block">Filter by Role</label>
              <RoleFilterChips 
                selectedRole={roleFilter}
                onSelectRole={setRoleFilter}
              />
            </div>
          </CardContent>
        </Card>

        {/* Results */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-slate-100">
              Players ({filteredPlayers.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-slate-400">Loading players...</div>
            ) : filteredPlayers.length === 0 ? (
              <div className="text-center py-8 text-slate-400">
                No players found matching your criteria
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-800 hover:bg-slate-800/30">
                      <TableHead className="text-slate-400">Player</TableHead>
                      <TableHead className="text-slate-400">Team</TableHead>
                      <TableHead className="text-slate-400">Roles</TableHead>
                      <TableHead className="text-slate-400 text-right">PIV</TableHead>
                      <TableHead className="text-slate-400 text-right">Price</TableHead>
                      <TableHead className="text-slate-400 text-right">Value Rating</TableHead>
                      <TableHead className="text-slate-400">Value Tier</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPlayers.map(({ player, valuation }) => (
                      <TableRow 
                        key={player.id} 
                        className="border-slate-800 hover:bg-slate-800/30 transition-colors"
                        data-testid={`row-player-${player.id}`}
                      >
                        <TableCell className="font-medium text-slate-200" data-testid={`text-player-name-${player.id}`}>
                          <div className="flex items-center gap-2">
                            <LazyPlayerImage playerName={player.name} size="sm" />
                            <span>{player.name}</span>
                            {player.isIGL && (
                              <Badge variant="outline" className="ml-1 text-xs border-purple-500 text-purple-300">
                                IGL
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-300">
                          <div className="flex items-center gap-2">
                            <LazyTeamLogo teamName={player.team} size="sm" />
                            <span>{player.team}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-amber-400">T:</span>
                            <RoleBadge role={player.tRole} size="xs" />
                            <span className="text-xs text-blue-400">CT:</span>
                            <RoleBadge role={player.ctRole} size="xs" />
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium text-blue-400" data-testid={`text-piv-${player.id}`}>
                          {(player.piv || player.authenticPIV || 0).toFixed(1)}
                        </TableCell>
                        <TableCell className="text-right font-medium text-emerald-400" data-testid={`text-price-${player.id}`}>
                          {formatContractPrice(player.price || 0)}
                        </TableCell>
                        <TableCell className="text-right font-medium text-cyan-400" data-testid={`text-value-rating-${player.id}`}>
                          {valuation.valueRating.toFixed(0)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {getValueTierIcon(valuation.valueTier)}
                            <Badge 
                              className={`${getValueTierColor(valuation.valueTier)} border-0`}
                              data-testid={`badge-value-tier-${player.id}`}
                            >
                              {getValueTierLabel(valuation.valueTier)}
                            </Badge>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
