import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { TeamWithTIR } from "@shared/schema";
import { DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import StatsCard from "@/components/stats/StatsCard";
import { Search, BarChart3, Users, Zap, Rocket, Loader2 } from "lucide-react";
import { usePIVDataWithFilters } from "@/hooks/usePIVDataWithFilters";
import { DataFilterProvider } from "@/contexts/DataFilterContext";
import { UniversalDataFilter } from "@/components/filters/UniversalDataFilter";

function TeamLogoCell({ teamName }: { teamName: string }) {
  const [logo, setLogo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  
  useEffect(() => {
    if (!teamName) {
      setLoading(false);
      setError(true);
      return;
    }
    
    setLogo(null);
    setError(false);
    setLoading(true);
    
    const fetchLogo = async () => {
      try {
        const response = await fetch(`/api/hltv/team-logo/${encodeURIComponent(teamName)}`);
        if (!response.ok) {
          setError(true);
          return;
        }
        const data = await response.json();
        if (data.success && data.logo) {
          setLogo(data.logo);
        } else {
          setError(true);
        }
      } catch (err) {
        console.error('Failed to fetch team logo:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    };
    
    fetchLogo();
  }, [teamName]);
  
  const initial = teamName.charAt(0).toUpperCase();
  
  return (
    <div className="flex items-center">
      <div className="flex-shrink-0 h-10 w-10 rounded-full bg-gray-700 flex items-center justify-center overflow-hidden">
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        ) : logo && !error ? (
          <img 
            src={logo} 
            alt={teamName} 
            className="h-8 w-8 object-contain"
            data-testid={`team-logo-${teamName.replace(/\s+/g, '-').toLowerCase()}`}
          />
        ) : (
          <span className="text-xl font-bold">{initial}</span>
        )}
      </div>
      <div className="ml-4">
        <div className="text-sm font-medium">{teamName}</div>
      </div>
    </div>
  );
}

function TeamsPageContent() {
  const [location, setLocation] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");

  // Fetch enhanced teams data with universal filters from DataFilterContext
  const { data: teams, isLoading, isError } = usePIVDataWithFilters<TeamWithTIR[]>({
    endpoint: '/api/enhanced/teams',
    queryKeySuffix: 'teams-filtered'
  });

  // Apply search filter
  const filteredTeams = teams ? teams
    .filter(team => 
      team.name.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => (b.tir || 0) - (a.tir || 0)) : [];

  // Get top teams for cards
  const topTeams = {
    highest: filteredTeams[0] || null,
    bestSynergy: filteredTeams.length > 0 ? 
      [...filteredTeams].sort((a, b) => (b.tir || 0) - (a.tir || 0))[0] : null,
    highestAvg: filteredTeams.length > 0 ? 
      [...filteredTeams].sort((a, b) => (b.avgPIV || 0) - (a.avgPIV || 0))[0] : null,
  };

  // Table columns definition
  const columns = [
    {
      header: "Team",
      accessorKey: "name",
      cell: ({ row }: any) => <TeamLogoCell teamName={row.original.name} />
    },
    {
      header: "TIR",
      accessorKey: "tir", 
      cell: ({ row }: any) => (
        <div className="font-medium text-white">
          {(row.original.tir || 0).toFixed(1)}
          <div className="text-xs text-gray-400">
            Team Impact Rating
          </div>
        </div>
      )
    },
    {
      header: "Players",
      accessorKey: "players",
      cell: ({ row }: any) => (
        <div className="text-sm">{row.original.players?.length || 0}</div>
      )
    },
    {
      header: "Avg PIV",
      accessorKey: "avgPIV",
      cell: ({ row }: any) => (
        <div className="text-sm">{(row.original.avgPIV || 0).toFixed(2)}</div>
      )
    },
    {
      header: "Top Player",
      accessorKey: "topPlayer",
      cell: ({ row }: any) => {
        const players = row.original.players || [];
        const topPlayer = players.length > 0 ? 
          players.reduce((top: any, player: any) => 
            (player.piv || 0) > (top.piv || 0) ? player : top
          ) : null;
        
        return topPlayer ? (
          <div className="flex items-center">
            <span className="text-sm font-medium">{topPlayer.name}</span>
            <span className="ml-2 text-xs rounded-full bg-green-500/20 text-green-400 px-2">
              {(topPlayer.piv || 0).toFixed(2)}
            </span>
          </div>
        ) : (
          <div className="text-sm text-gray-400">N/A</div>
        );
      }
    },
    {
      header: "Actions",
      id: "actions",
      cell: ({ row }: any) => (
        <div className="text-right">
          <button 
            className="text-primary hover:text-primary-light"
            onClick={() => setLocation(`/teams/${encodeURIComponent(row.original.name)}`)}
          >
            Details
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center">
        <div>
          <h2 className="text-2xl font-bold" data-testid="text-teams-title">Teams</h2>
          <p className="text-gray-400 text-sm">Ranked by Team Impact Rating (TIR)</p>
        </div>
        
        <div className="flex space-x-4 mt-4 md:mt-0">
          <div className="relative">
            <Input
              type="text"
              placeholder="Search teams..."
              className="rounded-lg bg-gray-800 border-gray-700 text-sm py-2 pl-10 pr-4 w-full sm:w-64"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid="input-search-teams"
            />
            <Search className="h-5 w-5 text-gray-400 absolute left-3 top-2.5" />
          </div>
        </div>
      </div>

      {/* Universal Data Filter */}
      <UniversalDataFilter />
      
      {/* Team Stats Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {topTeams.highest && (
          <StatsCard
            title="Highest TIR"
            value={topTeams.highest.name}
            metric={`${topTeams.highest.tir?.toFixed(1) || '0.0'} TIR`}
            metricColor="text-green-400"
            bgColor="bg-green-500/10"
            icon={<BarChart3 className="h-6 w-6 text-green-500" />}
            subtext={
              <div className="mt-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-400">Avg PIV:</span>
                  <span className="font-medium">{topTeams.highest.avgPIV?.toFixed(2) || '0.00'}</span>
                </div>
                <div className="flex items-center justify-between text-sm mt-1">
                  <span className="text-gray-400">Players:</span>
                  <span className="font-medium">{topTeams.highest.players?.length || 0}</span>
                </div>
              </div>
            }
          />
        )}
        
        {topTeams.bestSynergy && (
          <StatsCard
            title="Highest TIR"
            value={topTeams.bestSynergy.name}
            metric={`${topTeams.bestSynergy.tir?.toFixed(1) || '0.0'} TIR`}
            metricColor="text-blue-400"
            bgColor="bg-blue-500/10"
            icon={<Zap className="h-6 w-6 text-blue-500" />}
            subtext={
              <div className="mt-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-400">Avg PIV:</span>
                  <span className="font-medium">{topTeams.bestSynergy.avgPIV?.toFixed(2) || '0.00'}</span>
                </div>
                <div className="flex items-center justify-between text-sm mt-1">
                  <span className="text-gray-400">Players:</span>
                  <span className="font-medium">{topTeams.bestSynergy.players?.length || 0}</span>
                </div>
              </div>
            }
          />
        )}
        
        {topTeams.highestAvg && (
          <StatsCard
            title="Highest Avg PIV"
            value={topTeams.highestAvg.name}
            metric={`${topTeams.highestAvg.avgPIV?.toFixed(2) || '0.00'} Avg PIV`}
            metricColor="text-amber-400"
            bgColor="bg-amber-500/10"
            icon={<Users className="h-6 w-6 text-amber-500" />}
            subtext={
              <div className="mt-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-400">Total PIV:</span>
                  <span className="font-medium">{topTeams.highestAvg.sumPIV}</span>
                </div>
                <div className="flex items-center justify-between text-sm mt-1">
                  <span className="text-gray-400">TIR:</span>
                  <span className="font-medium">{topTeams.highestAvg.tir}</span>
                </div>
              </div>
            }
          />
        )}
      </div>
      
      {/* Teams Table */}
      <Card className="bg-background-light rounded-lg border border-gray-700 overflow-hidden">
        {isLoading ? (
          <CardContent className="p-8 flex justify-center">
            <div className="text-center">
              <Rocket className="h-8 w-8 animate-spin text-primary mx-auto" />
              <p className="mt-2 text-sm text-gray-400">Loading team data...</p>
            </div>
          </CardContent>
        ) : isError ? (
          <CardContent className="p-8">
            <div className="text-center text-red-400">
              <p>Error loading team data. Please try again.</p>
            </div>
          </CardContent>
        ) : (
          <DataTable
            columns={columns}
            data={filteredTeams}
            pageSize={10}
            defaultSortField="tir"
            defaultSortDir="desc"
          />
        )}
      </Card>
    </div>
  );
}

export default function TeamsPage() {
  return (
    <DataFilterProvider storageKey="teams-filters">
      <TeamsPageContent />
    </DataFilterProvider>
  );
}
