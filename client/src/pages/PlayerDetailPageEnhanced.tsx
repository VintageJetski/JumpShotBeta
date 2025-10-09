import { useQuery } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { usePIVPlayers } from "@/hooks/usePIVPlayers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, User, Shield, Target, Lightbulb, Crown, Award, TrendingUp, BarChart3, Activity, Zap, Crosshair } from "lucide-react";
import { useLocation } from "wouter";
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar as RechartsRadar, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LineChart, Line } from 'recharts';

// Comprehensive player interface for detailed analytics
interface PlayerWithPIV {
  id: string;
  name: string;
  team: string;
  role: string;
  tRole: string;
  ctRole: string;
  isIGL: boolean;
  piv: number;
  tSidePIV: number;
  ctSidePIV: number;
  kd: number;
  rawStats: {
    steamId: string;
    userName: string;
    teamName: string;
    kills: number;
    deaths: number;
    assists: number;
    kd: number;
    adr_t_side: number;
    adr_ct_side: number;
    kast_t_side: number;
    kast_ct_side: number;
    trade_kills: number;
    trade_deaths: number;
    t_first_kills: number;
    ct_first_kills: number;
    t_first_deaths: number;
    ct_first_deaths: number;
    "2k": number;
    "3k": number;
    "4k": number;
    "5k": number;
    total_util_dmg: number;
    assisted_flashes: number;
    victim_blind_kills: number;
    pistol_kills: number;
    t_rounds_won: number;
    ct_rounds_won: number;
    total_rounds_won: number;
  };
}

// Role configuration for comprehensive analysis
const roleConfigs = {
  Support: {
    icon: Lightbulb,
    color: "bg-blue-500",
    metrics: ["Utility Impact", "Flash Efficiency", "Trade Support", "KAST Foundation"]
  },
  AWP: {
    icon: Target,
    color: "bg-red-500",
    metrics: ["ADR Performance", "Opening Pick Success", "Multi-kill Context", "Trade Avoidance"]
  },
  Spacetaker: {
    icon: TrendingUp,
    color: "bg-orange-500",
    metrics: ["ADR Combat", "Entry Frag Success", "Trade Generation", "Multi-kill Context", "KAST Foundation"]
  },
  Lurker: {
    icon: User,
    color: "bg-purple-500",
    metrics: ["Non-Entry Impact", "KAST Foundation", "Multi-kill Context", "Trade Avoidance", "Flash Victim Elimination"]
  },
  Anchor: {
    icon: Shield,
    color: "bg-green-500",
    metrics: ["Utility Effectiveness", "Site Hold Success", "KAST Foundation", "Multi-kill Defense", "Trade Avoidance"]
  },
  IGL: {
    icon: Crown,
    color: "bg-yellow-500",
    metrics: ["Strategic ADR Leadership", "Trade Command Efficiency", "Team Coordination", "KAST Leadership", "Economic Discipline"]
  }
};

// Calculate individual metric breakdowns from raw data
function calculateMetricBreakdowns(player: PlayerWithPIV) {
  const { rawStats } = player;
  
  // Core performance metrics
  const totalRounds = rawStats.t_rounds_won + rawStats.ct_rounds_won;
  const totalADR = ((rawStats.adr_t_side || 0) + (rawStats.adr_ct_side || 0)) / 2;
  const totalKAST = ((rawStats.kast_t_side || 0) + (rawStats.kast_ct_side || 0)) / 2;
  const firstKillRate = (rawStats.t_first_kills + rawStats.ct_first_kills) / totalRounds;
  const firstDeathRate = (rawStats.t_first_deaths + rawStats.ct_first_deaths) / totalRounds;
  const tradeEfficiency = rawStats.trade_kills / Math.max(rawStats.trade_kills + rawStats.trade_deaths, 1);
  const utilityPerRound = rawStats.total_util_dmg / totalRounds;
  const multiKillRate = (rawStats["2k"] + rawStats["3k"] + rawStats["4k"] + rawStats["5k"]) / totalRounds;
  
  // Role-specific calculations
  const roleMetrics = {
    Support: {
      "Utility Impact": Math.min(100, (rawStats.total_util_dmg / 50)),
      "Flash Efficiency": Math.min(100, (rawStats.assisted_flashes / totalRounds) * 100),
      "Trade Support": Math.min(100, (rawStats.trade_kills / rawStats.kills) * 100),
      "KAST Performance": totalKAST * 100,
    },
    AWP: {
      "ADR Performance": Math.min(100, totalADR / 1.2),
      "Opening Success": Math.min(100, ((rawStats.t_first_kills + rawStats.ct_first_kills) / Math.max((rawStats.t_first_kills + rawStats.ct_first_kills + rawStats.t_first_deaths + rawStats.ct_first_deaths), 1)) * 100),
      "Multi-kill Context": Math.min(100, multiKillRate * 100),
      "Trade Avoidance": Math.min(100, (1 - (rawStats.trade_deaths / rawStats.deaths)) * 100),
      "Consistency": totalKAST * 100
    },
    Spacetaker: {
      "ADR Combat": Math.min(100, (rawStats.adr_t_side || 0) / 1.2),
      "Entry Success": Math.min(100, (rawStats.t_first_kills / Math.max(rawStats.t_first_kills + rawStats.t_first_deaths, 1)) * 100),
      "Trade Generation": Math.min(100, (rawStats.trade_kills / rawStats.kills) * 100),
      "Multi-kill Impact": Math.min(100, multiKillRate * 100),
      "T-Side KAST": (rawStats.kast_t_side || 0) * 100
    },
    Lurker: {
      "Non-Entry Kills": Math.min(100, ((rawStats.kills - rawStats.t_first_kills) / rawStats.t_rounds_won) * 50),
      "KAST Foundation": (rawStats.kast_t_side || 0) * 100,
      "Multi-kill Context": Math.min(100, multiKillRate * 100),
      "Trade Avoidance": Math.min(100, (1 - (rawStats.trade_deaths / rawStats.deaths)) * 100),
      "Flash Elimination": Math.min(100, (rawStats.victim_blind_kills / rawStats.kills) * 100)
    },
    Anchor: {
      "Utility Effectiveness": Math.min(100, (rawStats.total_util_dmg / 25)),
      "Site Hold Success": Math.min(100, (rawStats.ct_first_kills / Math.max(rawStats.ct_first_kills + rawStats.ct_first_deaths, 1)) * 100),
      "CT-Side KAST": (rawStats.kast_ct_side || 0) * 100,
      "Multi-kill Defense": Math.min(100, multiKillRate * 100),
      "Survival Rate": Math.min(100, (1 - (rawStats.trade_deaths / rawStats.deaths)) * 100)
    },
    IGL: {
      "Strategic ADR": Math.min(100, totalADR / 1.0),
      "Trade Efficiency": Math.min(100, tradeEfficiency * 100),
      "Team Coordination": Math.min(100, ((rawStats.assists + rawStats.assisted_flashes) / totalRounds) * 20),
      "Leadership KAST": totalKAST * 100,
      "Economic Discipline": Math.min(100, (rawStats.pistol_kills / totalRounds) * 100)
    }
  };

  const displayRole = player.role || player.tRole || player.ctRole || 'Support';
  return roleMetrics[displayRole as keyof typeof roleMetrics] || {};
}

export default function PlayerDetailPageEnhanced() {
  const [, params] = useRoute('/players/:id');
  const [, setLocation] = useLocation();
  
  // Use the same PIV data source as the Players page (dynamic calculation with weights)
  const { data: players, isLoading: playersLoading } = usePIVPlayers();
  
  // Find the specific player from the dynamic PIV data
  const player = players?.find(p => p.id === params?.id) || null;
  const isLoading = playersLoading;
  const error = !playersLoading && !player ? new Error('Player not found') : null;

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading player data...</p>
        </div>
      </div>
    );
  }

  if (error || !player) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center py-8">
          <p className="text-destructive">Error loading player data</p>
          <Button onClick={() => setLocation('/players')} className="mt-4">
            Back to Players
          </Button>
        </div>
      </div>
    );
  }

  const displayRole = player.role || player.tRole || player.ctRole || 'Support';
  const roleConfig = roleConfigs[displayRole as keyof typeof roleConfigs];
  const RoleIcon = roleConfig?.icon || User;
  const metricBreakdowns = calculateMetricBreakdowns(player);

  // Prepare radar chart data
  const radarData = Object.entries(metricBreakdowns).map(([metric, value]) => ({
    metric: metric.replace(' ', '\n'),
    value: value,
    fullMark: 100
  }));

  // Performance comparison data
  const sideComparison = [
    { 
      side: 'T-Side', 
      PIV: player.tSidePIV || 0, 
      ADR: player.rawStats.adr_t_side || 0, 
      KAST: (player.rawStats.kast_t_side || 0) * 100,
      FirstKills: player.rawStats.t_first_kills,
      FirstDeaths: player.rawStats.t_first_deaths
    },
    { 
      side: 'CT-Side', 
      PIV: player.ctSidePIV || 0, 
      ADR: player.rawStats.adr_ct_side || 0, 
      KAST: (player.rawStats.kast_ct_side || 0) * 100,
      FirstKills: player.rawStats.ct_first_kills,
      FirstDeaths: player.rawStats.ct_first_deaths
    }
  ];

  const totalRounds = player.rawStats.t_rounds_won + player.rawStats.ct_rounds_won;

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header Section */}
      <div className="flex items-center justify-between">
        <Button 
          variant="outline" 
          onClick={() => setLocation('/players')}
          className="flex items-center gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Players
        </Button>
      </div>

      {/* Player Overview */}
      <Card className="w-full">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className={`p-3 rounded-full ${roleConfig?.color} text-white`}>
                <RoleIcon className="h-6 w-6" />
              </div>
              <div>
                <CardTitle className="text-3xl">{player.name}</CardTitle>
                <div className="flex items-center gap-3 mt-2">
                  <Badge variant="secondary" className="text-sm">
                    {player.team}
                  </Badge>
                  <Badge variant="outline" className="text-sm">
                    {player.role}
                  </Badge>
                  {player.isIGL && (
                    <Badge className="text-sm bg-yellow-500 hover:bg-yellow-600">
                      <Crown className="h-3 w-3 mr-1" />
                      IGL
                    </Badge>
                  )}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-primary">
                {(player.authenticPIV || player.piv || 0).toFixed(1)}
              </div>
              <div className="text-sm text-muted-foreground">PIV Rating</div>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Main Content Tabs */}
      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="t-side">T-Side Analysis</TabsTrigger>
          <TabsTrigger value="ct-side">CT-Side Analysis</TabsTrigger>
          <TabsTrigger value="raw-stats">Raw Statistics</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Role-Specific Metrics Radar */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Role Performance Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <RadarChart data={radarData}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="metric" tick={{ fontSize: 12 }} />
                    <PolarRadiusAxis 
                      angle={0} 
                      domain={[0, 100]} 
                      tick={{ fontSize: 10 }}
                      tickCount={5}
                    />
                    <RechartsRadar
                      name={displayRole}
                      dataKey="value"
                      stroke="hsl(var(--primary))"
                      fill="hsl(var(--primary))"
                      fillOpacity={0.3}
                      strokeWidth={2}
                    />
                    <Tooltip 
                      formatter={(value: number) => [`${value.toFixed(1)}%`, displayRole]}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Key Performance Indicators */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Key Performance Indicators
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>K/D Ratio</span>
                      <span className="font-semibold">{player.rawStats.kd.toFixed(2)}</span>
                    </div>
                    <Progress value={Math.min(100, player.rawStats.kd * 50)} className="h-2" />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Average ADR</span>
                      <span className="font-semibold">
                        {(((player.rawStats.adr_t_side || 0) + (player.rawStats.adr_ct_side || 0)) / 2).toFixed(1)}
                      </span>
                    </div>
                    <Progress value={Math.min(100, (((player.rawStats.adr_t_side || 0) + (player.rawStats.adr_ct_side || 0)) / 2) / 1.2)} className="h-2" />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>KAST %</span>
                      <span className="font-semibold">
                        {((((player.rawStats.kast_t_side || 0) + (player.rawStats.kast_ct_side || 0)) / 2) * 100).toFixed(1)}%
                      </span>
                    </div>
                    <Progress value={((player.rawStats.kast_t_side || 0) + (player.rawStats.kast_ct_side || 0)) / 2 * 100} className="h-2" />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Multi-kills</span>
                      <span className="font-semibold">
                        {player.rawStats["2k"] + player.rawStats["3k"] + player.rawStats["4k"] + player.rawStats["5k"]}
                      </span>
                    </div>
                    <Progress value={Math.min(100, ((player.rawStats["2k"] + player.rawStats["3k"] + player.rawStats["4k"] + player.rawStats["5k"]) / totalRounds) * 100)} className="h-2" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Role-Specific Metric Details */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RoleIcon className="h-5 w-5" />
                {player.role} Role Metrics Breakdown
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.entries(metricBreakdowns).map(([metric, value]) => (
                  <div key={metric} className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>{metric}</span>
                      <span className="font-semibold">{value.toFixed(1)}%</span>
                    </div>
                    <Progress value={value} className="h-2" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Side-by-Side Performance Comparison */}
          <Card>
            <CardHeader>
              <CardTitle>T-Side vs CT-Side Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={sideComparison}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="side" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="PIV" fill="hsl(var(--primary))" name="PIV Rating" />
                  <Bar dataKey="ADR" fill="hsl(var(--secondary))" name="ADR" />
                  <Bar dataKey="KAST" fill="hsl(var(--muted))" name="KAST %" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* T-Side Analysis Tab */}
        <TabsContent value="t-side" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5" />
                  T-Side Performance
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-center">
                  <div className="text-3xl font-bold text-primary">
                    {player.tSidePIV.toFixed(1)}
                  </div>
                  <div className="text-sm text-muted-foreground">T-Side PIV</div>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span>ADR</span>
                    <span className="font-semibold">{(player.rawStats.adr_t_side || 0).toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>KAST</span>
                    <span className="font-semibold">{((player.rawStats.kast_t_side || 0) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>First Kills</span>
                    <span className="font-semibold">{player.rawStats.t_first_kills}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>First Deaths</span>
                    <span className="font-semibold">{player.rawStats.t_first_deaths}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Rounds Won</span>
                    <span className="font-semibold">{player.rawStats.t_rounds_won}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>T-Side Role Assignment</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center space-y-4">
                  <Badge variant="outline" className="text-lg p-2">
                    {player.tRole}
                  </Badge>
                  <p className="text-sm text-muted-foreground">
                    Role-specific analysis shows this player's T-side performance in their designated tactical position.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* CT-Side Analysis Tab */}
        <TabsContent value="ct-side" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  CT-Side Performance
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-center">
                  <div className="text-3xl font-bold text-primary">
                    {player.ctSidePIV.toFixed(1)}
                  </div>
                  <div className="text-sm text-muted-foreground">CT-Side PIV</div>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span>ADR</span>
                    <span className="font-semibold">{(player.rawStats.adr_ct_side || 0).toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>KAST</span>
                    <span className="font-semibold">{((player.rawStats.kast_ct_side || 0) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>First Kills</span>
                    <span className="font-semibold">{player.rawStats.ct_first_kills}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>First Deaths</span>
                    <span className="font-semibold">{player.rawStats.ct_first_deaths}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Rounds Won</span>
                    <span className="font-semibold">{player.rawStats.ct_rounds_won}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>CT-Side Role Assignment</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center space-y-4">
                  <Badge variant="outline" className="text-lg p-2">
                    {player.ctRole}
                  </Badge>
                  <p className="text-sm text-muted-foreground">
                    Role-specific analysis shows this player's CT-side performance in their designated defensive position.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Raw Statistics Tab */}
        <TabsContent value="raw-stats" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Complete Raw Statistics
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* Core Statistics */}
                <div className="space-y-4">
                  <h4 className="font-semibold text-lg">Core Statistics</h4>
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell>Kills</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.kills}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Deaths</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.deaths}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Assists</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.assists}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>K/D Ratio</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.kd.toFixed(2)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

                {/* Multi-kill Statistics */}
                <div className="space-y-4">
                  <h4 className="font-semibold text-lg">Multi-kill Performance</h4>
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell>2K Rounds</TableCell>
                        <TableCell className="font-semibold">{player.rawStats["2k"]}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>3K Rounds</TableCell>
                        <TableCell className="font-semibold">{player.rawStats["3k"]}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>4K Rounds</TableCell>
                        <TableCell className="font-semibold">{player.rawStats["4k"]}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>5K Rounds</TableCell>
                        <TableCell className="font-semibold">{player.rawStats["5k"]}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

                {/* Trade Statistics */}
                <div className="space-y-4">
                  <h4 className="font-semibold text-lg">Trade Performance</h4>
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell>Trade Kills</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.trade_kills}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Trade Deaths</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.trade_deaths}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Trade Efficiency</TableCell>
                        <TableCell className="font-semibold">
                          {(player.rawStats.trade_kills / Math.max(player.rawStats.trade_kills + player.rawStats.trade_deaths, 1) * 100).toFixed(1)}%
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

                {/* Utility Statistics */}
                <div className="space-y-4">
                  <h4 className="font-semibold text-lg">Utility Usage</h4>
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell>Total Utility Damage</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.total_util_dmg}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Utility per Round</TableCell>
                        <TableCell className="font-semibold">{(player.rawStats.total_util_dmg / totalRounds).toFixed(1)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Assisted Flashes</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.assisted_flashes}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Victim Blind Kills</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.victim_blind_kills}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Pistol Kills</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.pistol_kills}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

                {/* Round Performance */}
                <div className="space-y-4">
                  <h4 className="font-semibold text-lg">Round Performance</h4>
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell>Total Rounds</TableCell>
                        <TableCell className="font-semibold">{totalRounds}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>T-Side Rounds</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.t_rounds_won}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>CT-Side Rounds</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.ct_rounds_won}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Round Win Rate</TableCell>
                        <TableCell className="font-semibold">
                          {(player.rawStats.total_rounds_won / totalRounds * 100).toFixed(1)}%
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

                {/* Opening Duels */}
                <div className="space-y-4">
                  <h4 className="font-semibold text-lg">Opening Duels</h4>
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell>T-Side First Kills</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.t_first_kills}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>T-Side First Deaths</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.t_first_deaths}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>CT-Side First Kills</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.ct_first_kills}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>CT-Side First Deaths</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.ct_first_deaths}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}