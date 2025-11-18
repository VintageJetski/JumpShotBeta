import { useQuery } from "@tanstack/react-query";
import { useLocation, useParams } from "wouter";
import { TeamWithTIR, PlayerRole, TeamRoundMetrics, PlayerWithPIV } from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import RoleBadge from "@/components/ui/role-badge";
import ProgressMetric from "@/components/stats/ProgressMetric";
import RoleDistributionChart from "@/components/charts/RoleDistributionChart";
import TeamPIVBarChart from "@/components/charts/TeamPIVBarChart";
import { ArrowLeft, Rocket, Users, ShieldCheck, Star, Activity, Zap, BarChart } from "lucide-react";
import { DataTable } from "@/components/ui/data-table";
import RoundMetricsCard from "@/components/team-detail/RoundMetricsCard";
import TeamRosterROI from "@/components/team-detail/TeamRosterROI";
import TeamSideWinRate from "@/components/team-detail/TeamSideWinRate";
import { usePIVDataWithFilters } from "@/hooks/usePIVDataWithFilters";
import { DataFilterProvider } from "@/contexts/DataFilterContext";
import { UniversalDataFilter } from "@/components/filters/UniversalDataFilter";

function TeamDetailPageContent() {
  const { name } = useParams();
  const decodedName = name ? decodeURIComponent(name) : "";
  const [location, setLocation] = useLocation();
  
  // Use usePIVDataWithFilters to fetch teams with weighted PIV calculations and filters
  const { data: teams = [], isLoading, isError } = usePIVDataWithFilters<TeamWithTIR[]>({
    endpoint: '/api/enhanced/teams',
    queryKeySuffix: 'team-detail-filtered'
  });
  
  // Use usePIVDataWithFilters to fetch players with weighted PIV calculations and filters
  const { data: allPlayers = [], isLoading: isLoadingPlayers } = usePIVDataWithFilters<PlayerWithPIV[]>({
    endpoint: '/api/players',
    queryKeySuffix: 'team-detail-players-filtered'
  });
  
  // Find the specific team from the enhanced teams data
  const team = teams.find(t => t.name === decodedName);
  
  // Filter players for this specific team from the players API
  const teamPlayers = allPlayers.filter(p => p.team === decodedName);
  
  const { data: roundMetrics, isLoading: isLoadingRoundMetrics } = useQuery<TeamRoundMetrics>({
    queryKey: [`/api/round-metrics/${decodedName}`],
    enabled: !!decodedName // Only run query if we have a team name
  });

  if (isLoading || isLoadingPlayers) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Rocket className="h-8 w-8 animate-spin text-primary mx-auto" />
          <p className="mt-2 text-sm text-gray-400">Loading team data...</p>
        </div>
      </div>
    );
  }

  if (isError || !team) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center text-red-400">
          <p>Error loading team data. Please try again.</p>
          <button 
            className="mt-4 text-primary hover:text-primary-dark"
            onClick={() => setLocation('/teams')}
          >
            Back to Teams
          </button>
        </div>
      </div>
    );
  }

  // Get team roles distribution for current PIV system
  const roleCount = (team.players || []).reduce((acc, player) => {
    if (player.tRole) {
      acc[player.tRole] = (acc[player.tRole] || 0) + 1;
    }
    return acc;
  }, {} as Record<string, number>);

  // Table columns for team players
  const columns = [
    {
      header: "Player",
      accessorKey: "name",
      cell: ({ row }: any) => {
        const player = row.original;
        const teamInitial = (player.team || decodedName).charAt(0).toUpperCase();
        
        return (
          <div className="flex items-center">
            <div className="flex-shrink-0 h-10 w-10 rounded-full bg-gray-700 flex items-center justify-center text-xl font-bold text-primary">
              {teamInitial}
            </div>
            <div className="ml-4">
              <div className="text-sm font-medium">{player.name}</div>
              <div className="text-sm text-gray-400">{player.steamId || player.id}</div>
            </div>
          </div>
        );
      }
    },
    {
      header: "PIV",
      accessorKey: "piv",
      cell: ({ row }: any) => {
        // PIV values are already properly sized (5-7 range) - display directly
        const pivValue = row.original.piv;
        return (
          <div className="font-medium text-white">{pivValue?.toFixed(1) || '0.0'}</div>
        );
      }
    },
    {
      header: "T-Side Role",
      accessorKey: "tRole",
      cell: ({ row }: any) => {
        return (
          <RoleBadge 
            role={row.original.tRole || "Support"}
          />
        );
      }
    },
    {
      header: "CT-Side Role",
      accessorKey: "ctRole",
      cell: ({ row }: any) => {
        return (
          <RoleBadge 
            role={row.original.ctRole || "Anchor"}
          />
        );
      }
    },
    {
      header: "Actions",
      id: "actions",
      cell: ({ row }: any) => (
        <div className="text-right">
          <button 
            onClick={() => setLocation(`/players/${row.original.steamId || row.original.id}`)}
            className="text-primary hover:text-primary-light"
            data-testid={`button-player-details-${row.original.name}`}
          >
            Player Details
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <button 
          className="text-primary hover:text-primary-dark flex items-center"
          onClick={() => setLocation('/teams')}
          data-testid="button-back-to-teams"
        >
          <ArrowLeft className="h-5 w-5 mr-1" />
          Back to Teams
        </button>
      </div>

      {/* Universal Data Filter */}
      <UniversalDataFilter />
      
      <Card className="bg-background-light rounded-lg border border-gray-700 p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between">
          <div className="flex items-center">
            <div className="h-16 w-16 rounded-full bg-gray-700 flex items-center justify-center text-3xl font-bold text-primary">
              {team.name.charAt(0).toUpperCase()}
            </div>
            <div className="ml-4">
              <h2 className="text-2xl font-bold">{team.name}</h2>
              <div className="flex items-center mt-1">
                <span className="text-gray-400">Team Impact Rating</span>
                <span className="mx-2 text-green-400 font-bold">{team.tir?.toFixed(1) || '0.0'}</span>
              </div>
            </div>
          </div>
          
          <div className="mt-4 md:mt-0 flex flex-col items-start md:items-end">
            <div className="bg-green-500/20 text-green-400 rounded-full px-3 py-1 text-sm font-medium">
              TIR: {team.tir?.toFixed(1) || '0.0'}
            </div>
            <div className="text-sm text-gray-400 mt-1">
              {team.players?.length || 0} Players
            </div>
          </div>
        </div>
        
        {/* Team Players Table - Moved to top */}
        <div className="mt-8">
          <h3 className="text-lg font-medium mb-4">Team Players</h3>
          <Card className="bg-background-light rounded-lg border border-gray-700 overflow-hidden">
            <DataTable
              columns={columns}
              data={team.players.sort((a, b) => b.piv - a.piv)}
              pageSize={10}
              defaultSortField="piv"
              defaultSortDir="desc"
            />
          </Card>
        </div>
        
        {/* Team Performance Metrics */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-lg font-medium mb-4">Team Impact Metrics</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card className="bg-gray-800 border-gray-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-gray-400 flex items-center">
                    <Activity className="h-4 w-4 mr-2 text-green-400" />
                    TIR Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span>Team Impact Rating</span>
                      <span className="font-medium text-green-400 text-lg">{team.tir?.toFixed(1) || '0.0'}</span>
                    </div>
                    <div className="w-full bg-gray-700 rounded-full h-2">
                      <div className="bg-green-500 rounded-full h-2" style={{width: `${Math.min((team.tir || 0) * 10, 100)}%`}} />
                    </div>
                    
                    <div className="flex justify-between text-sm">
                      <span>Average PIV</span>
                      <span className="font-medium">{team.avgPIV?.toFixed(2) || '0.00'}</span>
                    </div>
                    <div className="w-full bg-gray-700 rounded-full h-2">
                      <div className="bg-blue-500 rounded-full h-2" style={{width: `${Math.min((team.avgPIV || 0) * 100, 100)}%`}} />
                    </div>
                    
                    <div className="flex justify-between text-sm">
                      <span>Players</span>
                      <span className="font-medium">{team.players?.length || 0}</span>
                    </div>
                    
                    <div className="text-xs text-gray-500">
                      TIR: Live calculation with current weightings
                    </div>
                  </div>
                </CardContent>
              </Card>
              
              <Card className="bg-gray-800 border-gray-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-gray-400 flex items-center">
                    <Zap className="h-4 w-4 mr-2 text-blue-400" />
                    TIR Components
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span>Individual PIV</span>
                      <span className="font-medium">35%</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>Trade Network</span>
                      <span className="font-medium">25%</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>Utility Coordination</span>
                      <span className="font-medium">25%</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>Role Balance</span>
                      <span className="font-medium">15%</span>
                    </div>
                    <div className="text-xs text-gray-500 mt-2">
                      Current TIR weightings applied
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
          
          <div>
            <h3 className="text-lg font-medium mb-4">Team Tactical Insights</h3>
            <Card className="bg-gray-800 border-gray-700">
              <CardContent className="py-6">
                <div className="space-y-4">
                  <div className="text-sm text-gray-400 mb-3">TIR-Based Team Analysis:</div>
                  <div className="grid grid-cols-1 gap-3">
                    {(() => {
                      const topPerformer = team.players.reduce((max, p) => p.piv > max.piv ? p : max);
                      const weakestLink = team.players.reduce((min, p) => p.piv < min.piv ? p : min);
                      const pivSpread = topPerformer.piv - weakestLink.piv;
                      const hasIGL = team.players.some(p => p.isIGL);
                      const hasAWP = team.players.some(p => p.tRole === PlayerRole.AWP || p.ctRole === PlayerRole.AWP);
                      // ✅ FIXED: Use teamPlayers data from /api/players for side PIV calculations
                      const playersWithTSidePIV = teamPlayers.filter(p => p.tSidePIV !== undefined && p.tSidePIV !== null);
                      const playersWithCTSidePIV = teamPlayers.filter(p => p.ctSidePIV !== undefined && p.ctSidePIV !== null);
                      const avgTSidePIV = playersWithTSidePIV.length > 0 ? playersWithTSidePIV.reduce((sum, p) => sum + (p.tSidePIV || 0), 0) / playersWithTSidePIV.length : 0;
                      const avgCTSidePIV = playersWithCTSidePIV.length > 0 ? playersWithCTSidePIV.reduce((sum, p) => sum + (p.ctSidePIV || 0), 0) / playersWithCTSidePIV.length : 0;
                      
                      const insights = [];
                      
                      // Performance consistency analysis
                      if (pivSpread < 0.15) {
                        insights.push({ 
                          icon: "🎯", 
                          text: "Highly Consistent Performance", 
                          color: "text-green-400",
                          desc: `Low PIV variance (${pivSpread.toFixed(2)}) indicates balanced team strength`
                        });
                      } else if (pivSpread > 0.3) {
                        insights.push({ 
                          icon: "⚖️", 
                          text: "Star-Carry Dynamic", 
                          color: "text-amber-400",
                          desc: `High PIV spread (${pivSpread.toFixed(2)}) shows reliance on top performer`
                        });
                      }
                      
                      // Side preference analysis
                      if (avgTSidePIV > avgCTSidePIV + 0.05) {
                        insights.push({ 
                          icon: "🔥", 
                          text: "T-Side Specialists", 
                          color: "text-red-400",
                          desc: `Stronger on attack (${avgTSidePIV.toFixed(2)} vs ${avgCTSidePIV.toFixed(2)})`
                        });
                      } else if (avgCTSidePIV > avgTSidePIV + 0.05) {
                        insights.push({ 
                          icon: "🛡️", 
                          text: "Defensive Powerhouse", 
                          color: "text-blue-400",
                          desc: `Stronger on defense (${avgCTSidePIV.toFixed(2)} vs ${avgTSidePIV.toFixed(2)})`
                        });
                      } else {
                        insights.push({ 
                          icon: "⚖️", 
                          text: "Balanced Side Performance", 
                          color: "text-purple-400",
                          desc: `Even T/CT performance (${avgTSidePIV.toFixed(2)} vs ${avgCTSidePIV.toFixed(2)})`
                        });
                      }
                      
                      // Leadership analysis
                      if (hasIGL) {
                        const iglPlayer = team.players.find(p => p.isIGL);
                        if (iglPlayer && iglPlayer.piv > team.avgPIV) {
                          insights.push({ 
                            icon: "👑", 
                            text: "Elite IGL Leadership", 
                            color: "text-purple-400",
                            desc: `${iglPlayer.name} excels at both calling and fragging`
                          });
                        } else if (iglPlayer) {
                          insights.push({ 
                            icon: "🎖️", 
                            text: "Tactical IGL Focus", 
                            color: "text-blue-400",
                            desc: `${iglPlayer.name} prioritizes team strategy over individual stats`
                          });
                        }
                      }
                      
                      // Key player highlight
                      insights.push({ 
                        icon: "⭐", 
                        text: "Team Anchor", 
                        color: "text-green-400",
                        desc: `${topPerformer.name} leading with ${topPerformer.piv.toFixed(1)} PIV`
                      });
                      
                      return insights.slice(0, 4).map((insight, idx) => (
                        <div key={idx} className={`flex flex-col bg-gray-700 rounded-lg px-4 py-3 ${insight.color}`}>
                          <div className="flex items-center text-sm font-medium">
                            <span className="text-base mr-2">{insight.icon}</span>
                            {insight.text}
                          </div>
                          <div className="text-xs text-gray-400 mt-1">{insight.desc}</div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
        
        {/* Player Impact Value Comparison */}
        <div className="mt-8">
          <Card className="bg-gray-800 border-gray-700 p-4">
            <TeamPIVBarChart players={teamPlayers} />
          </Card>
        </div>
        
        {/* Economy Metrics */}
        <div className="mt-8">
          <h3 className="text-lg font-medium mb-4 flex items-center">
            <BarChart className="h-5 w-5 mr-2 text-blue-400" />
            Economy Performance Metrics
          </h3>
          <RoundMetricsCard metrics={roundMetrics} isLoading={isLoadingRoundMetrics} />
        </div>
        
        {/* Roster ROI and Side Win Rate */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <TeamRosterROI teamName={decodedName} />
          <TeamSideWinRate teamName={decodedName} />
        </div>
      </Card>
    </div>
  );
}

export default function TeamDetailPage() {
  return (
    <DataFilterProvider storageKey="team-detail-filters">
      <TeamDetailPageContent />
    </DataFilterProvider>
  );
}

function getRoleBarColor(role: string): string {
  switch (role) {
    case 'AWPer':
      return "bg-amber-500 rounded-full h-2";
    case 'IGL':
      return "bg-purple-500 rounded-full h-2";
    case 'Spacetaker':
      return "bg-red-500 rounded-full h-2";
    case 'Lurker':
      return "bg-blue-500 rounded-full h-2";
    case 'Anchor':
      return "bg-teal-500 rounded-full h-2";
    case 'Support':
      return "bg-green-500 rounded-full h-2";
    default:
      return "bg-gray-500 rounded-full h-2";
  }
}