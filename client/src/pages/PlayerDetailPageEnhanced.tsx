import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { usePIVPlayers } from "@/hooks/usePIVPlayers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, User, Shield, Target, Lightbulb, Crown, Award, TrendingUp, BarChart3, Activity, Zap, Crosshair, Loader2 } from "lucide-react";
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
    adrTSide: number;
    adrCtSide: number;
    kastTSide: number;
    kastCtSide: number;
    tradeKills: number;
    tradeDeaths: number;
    tFirstKills: number;
    ctFirstKills: number;
    tFirstDeaths: number;
    ctFirstDeaths: number;
    "2k": number;
    "3k": number;
    "4k": number;
    "5k": number;
    totalUtilDmg: number;
    assistedFlashes: number;
    victimBlindKills: number;
    pistolKills: number;
    tRoundsWon: number;
    ctRoundsWon: number;
    totalRoundsWon: number;
  };
}

// Role effectiveness grading based on PIV score
function getRoleEffectivenessGrade(pivScore: number): string {
  if (pivScore >= 2.0) return 'S';
  if (pivScore >= 1.6) return 'A';
  if (pivScore >= 1.3) return 'B';
  if (pivScore >= 1.1) return 'C';
  if (pivScore >= 1.0) return 'D';
  return 'F';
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
  const totalRounds = (rawStats.tRoundsWon || 0) + (rawStats.ctRoundsWon || 0);
  const safeTotalRounds = Math.max(totalRounds, 1); // Prevent division by zero
  const totalADR = ((rawStats.adrTSide || 0) + (rawStats.adrCtSide || 0)) / 2;
  const totalKAST = ((rawStats.kastTSide || 0) + (rawStats.kastCtSide || 0)) / 2;
  const firstKillRate = totalRounds > 0 ? (rawStats.tFirstKills + rawStats.ctFirstKills) / totalRounds : 0;
  const firstDeathRate = totalRounds > 0 ? (rawStats.tFirstDeaths + rawStats.ctFirstDeaths) / totalRounds : 0;
  const tradeEfficiency = rawStats.tradeKills / Math.max(rawStats.tradeKills + rawStats.tradeDeaths, 1);
  const utilityPerRound = totalRounds > 0 ? (rawStats.totalUtilDmg || 0) / totalRounds : 0;
  const multiKillRate = totalRounds > 0 ? (rawStats["2k"] + rawStats["3k"] + rawStats["4k"] + rawStats["5k"]) / totalRounds : 0;
  
  // Role-specific calculations
  const roleMetrics = {
    Support: {
      "Utility Impact": Math.min(100, (rawStats.totalUtilDmg / 50)),
      "Flash Efficiency": Math.min(100, (rawStats.assistedFlashes / totalRounds) * 100),
      "Trade Support": Math.min(100, (rawStats.tradeKills / rawStats.kills) * 100),
      "KAST Performance": totalKAST * 100,
    },
    AWP: {
      "ADR Performance": Math.min(100, totalADR / 1.2),
      "Opening Success": Math.min(100, ((rawStats.tFirstKills + rawStats.ctFirstKills) / Math.max((rawStats.tFirstKills + rawStats.ctFirstKills + rawStats.tFirstDeaths + rawStats.ctFirstDeaths), 1)) * 100),
      "Multi-kill Context": Math.min(100, multiKillRate * 100),
      "Trade Avoidance": Math.min(100, (1 - (rawStats.tradeDeaths / rawStats.deaths)) * 100),
      "Consistency": totalKAST * 100
    },
    Spacetaker: {
      "ADR Combat": Math.min(100, (rawStats.adrTSide || 0) / 1.2),
      "Entry Success": Math.min(100, (rawStats.tFirstKills / Math.max(rawStats.tFirstKills + rawStats.tFirstDeaths, 1)) * 100),
      "Trade Generation": Math.min(100, (rawStats.tradeKills / rawStats.kills) * 100),
      "Multi-kill Impact": Math.min(100, multiKillRate * 100),
      "T-Side KAST": (rawStats.kastTSide || 0) * 100
    },
    Lurker: {
      "Non-Entry Kills": Math.min(100, ((rawStats.kills - rawStats.tFirstKills) / rawStats.tRoundsWon) * 50),
      "KAST Foundation": (rawStats.kastTSide || 0) * 100,
      "Multi-kill Context": Math.min(100, multiKillRate * 100),
      "Trade Avoidance": Math.min(100, (1 - (rawStats.tradeDeaths / rawStats.deaths)) * 100),
      "Flash Elimination": rawStats.kills > 0 ? Math.min(100, ((rawStats.victimBlindKills || 0) / rawStats.kills) * 100) : 0
    },
    Anchor: {
      "Utility Effectiveness": Math.min(100, (rawStats.totalUtilDmg / 25)),
      "Site Hold Success": Math.min(100, (rawStats.ctFirstKills / Math.max(rawStats.ctFirstKills + rawStats.ctFirstDeaths, 1)) * 100),
      "CT-Side KAST": (rawStats.kastCtSide || 0) * 100,
      "Multi-kill Defense": Math.min(100, multiKillRate * 100),
      "Survival Rate": Math.min(100, (1 - (rawStats.tradeDeaths / rawStats.deaths)) * 100)
    },
    IGL: {
      "Strategic ADR": Math.min(100, totalADR / 1.0),
      "Trade Efficiency": Math.min(100, tradeEfficiency * 100),
      "Team Coordination": Math.min(100, ((rawStats.assists + rawStats.assistedFlashes) / totalRounds) * 20),
      "Leadership KAST": totalKAST * 100,
      "Economic Discipline": Math.min(100, (rawStats.pistolKills / totalRounds) * 100)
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
  
  // State for lazy-loaded images (must be before any early returns)
  const [playerImage, setPlayerImage] = useState<string | null>(null);
  const [teamLogo, setTeamLogo] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(true);
  const [logoLoading, setLogoLoading] = useState(true);
  const [imageError, setImageError] = useState(false);
  const [logoError, setLogoError] = useState(false);
  
  // Find the specific player from the dynamic PIV data
  const player = players?.find(p => p.id === params?.id) || null;
  
  // Lazy load player image
  useEffect(() => {
    if (!player?.name) return;
    
    setPlayerImage(null);
    setImageError(false);
    setImageLoading(true);
    
    const fetchPlayerImage = async () => {
      try {
        const response = await fetch(`/api/hltv/player-image/${encodeURIComponent(player.name)}`);
        if (!response.ok) {
          setImageError(true);
          return;
        }
        const data = await response.json();
        if (data.success && data.image) {
          setPlayerImage(data.image);
        } else {
          setImageError(true);
        }
      } catch (error) {
        console.error('Failed to fetch player image:', error);
        setImageError(true);
      } finally {
        setImageLoading(false);
      }
    };
    
    fetchPlayerImage();
  }, [player?.name]);

  // Lazy load team logo
  useEffect(() => {
    if (!player?.team) {
      setLogoLoading(false);
      setLogoError(true);
      return;
    }
    
    setTeamLogo(null);
    setLogoError(false);
    setLogoLoading(true);
    
    const fetchTeamLogo = async () => {
      try {
        const response = await fetch(`/api/hltv/team-logo/${encodeURIComponent(player.team)}`);
        if (!response.ok) {
          setLogoError(true);
          return;
        }
        const data = await response.json();
        if (data.success && data.logo) {
          setTeamLogo(data.logo);
        } else {
          setLogoError(true);
        }
      } catch (error) {
        console.error('Failed to fetch team logo:', error);
        setLogoError(true);
      } finally {
        setLogoLoading(false);
      }
    };
    
    fetchTeamLogo();
  }, [player?.team]);
  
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

  const totalRounds = player.rawStats.tRoundsWon + player.rawStats.ctRoundsWon;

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
              {/* Player Avatar with lazy loading */}
              <div className="relative w-16 h-16 rounded-full overflow-hidden bg-muted flex items-center justify-center">
                {imageLoading ? (
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                ) : playerImage && !imageError ? (
                  <img 
                    src={playerImage} 
                    alt={player.name}
                    className="w-full h-full object-cover"
                    data-testid="player-detail-avatar"
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <div className={`w-full h-full flex items-center justify-center ${roleConfig?.color} text-white`}>
                    <RoleIcon className="h-6 w-6" />
                  </div>
                )}
              </div>
              <div>
                <CardTitle className="text-3xl">{player.name}</CardTitle>
                <div className="flex items-center gap-3 mt-2">
                  {/* Team Badge with lazy-loaded logo */}
                  <Badge variant="secondary" className="text-sm flex items-center gap-1.5">
                    {logoLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : teamLogo && !logoError ? (
                      <img 
                        src={teamLogo} 
                        alt={player.team}
                        className="h-4 w-4 object-contain"
                        data-testid="player-detail-team-logo"
                        onError={() => setLogoError(true)}
                      />
                    ) : null}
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
                        {(((player.rawStats.adrTSide || 0) + (player.rawStats.adrCtSide || 0)) / 2).toFixed(1)}
                      </span>
                    </div>
                    <Progress value={Math.min(100, (((player.rawStats.adrTSide || 0) + (player.rawStats.adrCtSide || 0)) / 2) / 1.2)} className="h-2" />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>KAST %</span>
                      <span className="font-semibold">
                        {((((player.rawStats.kastTSide || 0) + (player.rawStats.kastCtSide || 0)) / 2) * 100).toFixed(1)}%
                      </span>
                    </div>
                    <Progress value={((player.rawStats.kastTSide || 0) + (player.rawStats.kastCtSide || 0)) / 2 * 100} className="h-2" />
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

          {/* Role Effectiveness Panel */}
          <Card>
            <CardHeader>
              <CardTitle>Role Effectiveness by Side</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* T-Side Role Effectiveness */}
                <div className="space-y-4 p-4 rounded-lg border bg-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-orange-500" />
                      <span className="font-semibold">T-Side</span>
                    </div>
                    <Badge variant="outline" className="text-sm">
                      {player.tRole}
                    </Badge>
                  </div>
                  <div className="text-center space-y-2">
                    <div className="text-4xl font-bold text-primary">
                      {getRoleEffectivenessGrade(player.tSidePIV)}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {player.tRole} Effectiveness
                    </div>
                    <div className="text-2xl font-semibold">
                      {player.tSidePIV.toFixed(2)}
                    </div>
                    <div className="text-xs text-muted-foreground">PIV Score</div>
                  </div>
                  <Progress 
                    value={Math.min(100, (player.tSidePIV / 4) * 100)} 
                    className="h-2" 
                  />
                </div>

                {/* CT-Side Role Effectiveness */}
                <div className="space-y-4 p-4 rounded-lg border bg-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shield className="h-5 w-5 text-blue-500" />
                      <span className="font-semibold">CT-Side</span>
                    </div>
                    <Badge variant="outline" className="text-sm">
                      {player.ctRole}
                    </Badge>
                  </div>
                  <div className="text-center space-y-2">
                    <div className="text-4xl font-bold text-primary">
                      {getRoleEffectivenessGrade(player.ctSidePIV)}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {player.ctRole} Effectiveness
                    </div>
                    <div className="text-2xl font-semibold">
                      {player.ctSidePIV.toFixed(2)}
                    </div>
                    <div className="text-xs text-muted-foreground">PIV Score</div>
                  </div>
                  <Progress 
                    value={Math.min(100, (player.ctSidePIV / 4) * 100)} 
                    className="h-2" 
                  />
                </div>
              </div>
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
                    <span className="font-semibold">{(player.rawStats.adrTSide || 0).toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>KAST</span>
                    <span className="font-semibold">{((player.rawStats.kastTSide || 0) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>First Kills</span>
                    <span className="font-semibold">{player.rawStats.tFirstKills}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>First Deaths</span>
                    <span className="font-semibold">{player.rawStats.tFirstDeaths}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Rounds Won</span>
                    <span className="font-semibold">{player.rawStats.tRoundsWon}</span>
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
                    <span className="font-semibold">{(player.rawStats.adrCtSide || 0).toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>KAST</span>
                    <span className="font-semibold">{((player.rawStats.kastCtSide || 0) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>First Kills</span>
                    <span className="font-semibold">{player.rawStats.ctFirstKills}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>First Deaths</span>
                    <span className="font-semibold">{player.rawStats.ctFirstDeaths}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Rounds Won</span>
                    <span className="font-semibold">{player.rawStats.ctRoundsWon}</span>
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
                        <TableCell className="font-semibold">{player.rawStats.tradeKills}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Trade Deaths</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.tradeDeaths}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Trade Efficiency</TableCell>
                        <TableCell className="font-semibold">
                          {(player.rawStats.tradeKills / Math.max(player.rawStats.tradeKills + player.rawStats.tradeDeaths, 1) * 100).toFixed(1)}%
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
                        <TableCell className="font-semibold">{player.rawStats.totalUtilDmg}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Utility per Round</TableCell>
                        <TableCell className="font-semibold">
                          {totalRounds > 0 ? ((player.rawStats.totalUtilDmg || 0) / totalRounds).toFixed(1) : '0.0'}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Assisted Flashes</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.assistedFlashes}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Victim Blind Kills</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.victimBlindKills}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Pistol Kills</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.pistolKills}</TableCell>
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
                        <TableCell className="font-semibold">{player.rawStats.tRoundsWon}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>CT-Side Rounds</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.ctRoundsWon}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Round Win Rate</TableCell>
                        <TableCell className="font-semibold">
                          {totalRounds > 0 ? ((player.rawStats.totalRoundsWon || 0) / totalRounds * 100).toFixed(1) : '0.0'}%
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
                        <TableCell className="font-semibold">{player.rawStats.tFirstKills}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>T-Side First Deaths</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.tFirstDeaths}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>CT-Side First Kills</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.ctFirstKills}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>CT-Side First Deaths</TableCell>
                        <TableCell className="font-semibold">{player.rawStats.ctFirstDeaths}</TableCell>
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