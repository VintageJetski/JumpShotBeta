import { useQuery } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, User, Shield, Target, Lightbulb, Crown, Award, TrendingUp, BarChart3, Radar } from "lucide-react";
import { PlayerRole } from "@shared/schema";
import { useLocation } from "wouter";
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar as RechartsRadar, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

// Player interface matching our live PIV calculator output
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
  primaryMetric: {
    name: string;
    value: number;
  };
}

// Role icons mapping
const roleIcons = {
  [PlayerRole.IGL]: Crown,
  [PlayerRole.AWP]: Target,
  [PlayerRole.Spacetaker]: TrendingUp,
  [PlayerRole.Lurker]: User,
  [PlayerRole.Anchor]: Shield,
  [PlayerRole.Support]: Lightbulb,
  [PlayerRole.Rotator]: Award,
};

// Helper component for displaying a metric with enhanced visuals
function EnhancedMetricDisplay({ 
  label, 
  value, 
  format = "number", 
  description,
  benchmark = 0.5,
  color = "blue"
}: { 
  label: string; 
  value: number; 
  format?: "number" | "percentage" | "ratio"; 
  description?: string;
  benchmark?: number;
  color?: "blue" | "green" | "orange" | "red" | "purple";
}) {
  let displayValue = "";
  let progressValue = 0;
  
  const colorClasses = {
    blue: "text-blue-400",
    green: "text-green-400", 
    orange: "text-orange-400",
    red: "text-red-400",
    purple: "text-purple-400"
  };

  switch (format) {
    case "percentage":
      displayValue = `${(value * 100).toFixed(1)}%`;
      progressValue = Math.min(100, value * 100);
      break;
    case "ratio":
      displayValue = value.toFixed(3);
      progressValue = Math.min(100, (value / 3) * 100);
      break;
    default:
      displayValue = value.toFixed(3);
      progressValue = Math.min(100, value * 100);
  }

  return (
    <div className="space-y-3 p-4 rounded-lg bg-gray-800/50 border border-gray-700">
      <div className="flex justify-between items-center">
        <span className="text-sm font-medium text-gray-300">{label}</span>
        <span className={`text-lg font-bold ${colorClasses[color]}`}>{displayValue}</span>
      </div>
      <div className="relative">
        <Progress value={progressValue} className="h-3" />
        {benchmark > 0 && (
          <div 
            className="absolute top-0 w-0.5 h-3 bg-yellow-400 opacity-60"
            style={{ left: `${benchmark * 100}%` }}
          />
        )}
      </div>
      {description && (
        <p className="text-xs text-gray-500 leading-relaxed">{description}</p>
      )}
    </div>
  );
}

export default function PlayerDetailPageEnhanced() {
  const [, params] = useRoute("/players/:id");
  const [, setLocation] = useLocation();
  const playerId = params?.id;

  const { data: players, isLoading, error } = useQuery<PlayerWithPIV[]>({
    queryKey: ["/api/enhanced/players"],
  });

  const player = players?.find(p => p.id === playerId);

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="animate-pulse space-y-4">
          <div className="h-4 bg-gray-700 rounded w-1/4"></div>
          <div className="h-8 bg-gray-700 rounded w-1/2"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-32 bg-gray-700 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !player) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Button 
          variant="ghost" 
          onClick={() => setLocation("/players")}
          className="mb-4"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Players
        </Button>
        <Card>
          <CardContent className="p-8 text-center">
            <h2 className="text-xl font-semibold mb-2">Player Not Found</h2>
            <p className="text-gray-400">The requested player could not be found.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Calculate advanced metrics
  const tradeEfficiency = player.rawStats?.trade_kills && player.rawStats?.trade_deaths ? 
    player.rawStats.trade_kills / (player.rawStats.trade_kills + player.rawStats.trade_deaths) : 0;
  
  const multikillRate = player.rawStats ? 
    (player.rawStats["2k"] + player.rawStats["3k"] + player.rawStats["4k"] + player.rawStats["5k"]) / Math.max(player.rawStats.kills, 1) : 0;
  
  const utilityEffectiveness = player.rawStats?.total_util_dmg ? 
    Math.min(1.0, player.rawStats.total_util_dmg / 2000) : 0;
  
  const firstKillSuccess = player.rawStats ? 
    (player.rawStats.t_first_kills + player.rawStats.ct_first_kills) / 
    Math.max((player.rawStats.t_first_kills + player.rawStats.ct_first_kills + player.rawStats.t_first_deaths + player.rawStats.ct_first_deaths), 1) : 0;

  // Role Core Score (RCS) calculation
  const openingDuelSuccess = firstKillSuccess;
  const aggressionEfficiency = player.rawStats?.t_first_kills ? 
    player.rawStats.t_first_kills / Math.max(player.rawStats.t_rounds_won, 1) : 0;
  const firstBloodImpact = openingDuelSuccess;
  const tradeGenerationRate = tradeEfficiency;
  const spaceCreationIndex = aggressionEfficiency;
  const siteHoldSuccess = player.rawStats?.ct_first_kills ? 
    player.rawStats.ct_first_kills / Math.max((player.rawStats.ct_first_kills + player.rawStats.ct_first_deaths), 1) : 0;

  // Individual Consistency Factor (ICF)
  const standardDeviation = 0.15; // Placeholder - would need round-by-round data
  const icf = Math.max(0, 1 - standardDeviation);

  // Opponent Strength Modifier (OSM) - Currently 1.0 until TIR integration
  const osm = 1.0;

  // PIV Calculation Display
  const rcs = (openingDuelSuccess * 0.2 + aggressionEfficiency * 0.15 + firstBloodImpact * 0.2 + 
              tradeGenerationRate * 0.15 + spaceCreationIndex * 0.15 + siteHoldSuccess * 0.15);
  
  const calculatedPIV = rcs * icf * osm;

  // Radar chart data
  const radarData = [
    { metric: 'Opening Duels', value: openingDuelSuccess, fullMark: 1 },
    { metric: 'Multi-Kill Volume', value: multikillRate, fullMark: 0.5 },
    { metric: 'Trade Generation', value: tradeEfficiency, fullMark: 1 },
    { metric: 'Utility Impact', value: utilityEffectiveness, fullMark: 1 },
    { metric: 'Site Hold Success', value: siteHoldSuccess, fullMark: 1 },
    { metric: 'Aggression Efficiency', value: aggressionEfficiency, fullMark: 0.5 }
  ];

  // Get role icons
  const TRoleIcon = roleIcons[player.tRole as PlayerRole] || User;
  const CTRoleIcon = roleIcons[player.ctRole as PlayerRole] || Shield;

  return (
    <div className="container mx-auto px-4 py-8 space-y-6">
      {/* Back button */}
      <Button 
        variant="ghost" 
        onClick={() => setLocation("/players")}
        className="mb-4"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Players
      </Button>

      {/* Player header with comprehensive metrics */}
      <Card className="bg-gradient-to-r from-gray-900 to-gray-800 border-gray-700">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-6">
              <div className="h-20 w-20 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-3xl font-bold text-white">
                {player.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h1 className="text-4xl font-bold text-white">{player.name}</h1>
                <p className="text-xl text-gray-300">{player.team}</p>
                <div className="flex items-center gap-3 mt-3">
                  <Badge variant="secondary" className="text-orange-400 px-3 py-1">
                    T: {player.tRole}
                  </Badge>
                  <Badge variant="secondary" className="text-blue-400 px-3 py-1">
                    CT: {player.ctRole}
                  </Badge>
                  {player.isIGL && (
                    <Badge variant="outline" className="text-yellow-400 border-yellow-400 px-3 py-1">
                      IGL
                    </Badge>
                  )}
                </div>
              </div>
            </div>
            <div className="text-right space-y-2">
              <div className="text-5xl font-bold text-green-400">
                {player.piv.toFixed(3)}
              </div>
              <p className="text-sm text-gray-400">Overall PIV</p>
              <div className="text-sm text-gray-500">
                {player.primaryMetric.name}: {player.primaryMetric.value.toFixed(1)}
              </div>
              <div className="flex gap-4 text-sm">
                <div>
                  <span className="text-orange-400">T:</span> {player.tSidePIV?.toFixed(3)}
                </div>
                <div>
                  <span className="text-blue-400">CT:</span> {player.ctSidePIV?.toFixed(3)}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Enhanced tabs with comprehensive metrics */}
      <Tabs defaultValue="overall" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overall">Overall</TabsTrigger>
          <TabsTrigger value="t-side">T-Side</TabsTrigger>
          <TabsTrigger value="ct-side">CT-Side</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="overall" className="space-y-6">
          {/* Core calculation breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-blue-400" />
                  Role Core Score (RCS)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <EnhancedMetricDisplay
                  label="Opening Duel Success Rate"
                  value={openingDuelSuccess}
                  format="percentage"
                  description="Role-specific performance metric"
                  benchmark={0.5}
                  color="blue"
                />
                <EnhancedMetricDisplay
                  label="Aggression Efficiency Index"
                  value={aggressionEfficiency}
                  format="ratio"
                  description="Role-specific performance metric"
                  benchmark={0.4}
                  color="orange"
                />
                <EnhancedMetricDisplay
                  label="First Blood Impact"
                  value={firstBloodImpact}
                  format="percentage"
                  description="Role-specific performance metric"
                  benchmark={0.5}
                  color="red"
                />
                <div className="pt-4 border-t border-gray-700">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold text-gray-300">RCS Total</span>
                    <span className="text-2xl font-bold text-blue-400">{rcs.toFixed(3)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-green-400" />
                  Individual Consistency Factor (ICF)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <EnhancedMetricDisplay
                  label="Standard Deviation (σ)"
                  value={standardDeviation}
                  format="ratio"
                  description="Measure of consistency from month"
                  benchmark={0.15}
                  color="green"
                />
                <EnhancedMetricDisplay
                  label="Positive Performance Months"
                  value={0.8}
                  format="percentage"
                  description="Positive T tier PIV calculations"
                  benchmark={0.7}
                  color="green"
                />
                <div className="pt-4 border-t border-gray-700">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold text-gray-300">ICF Value</span>
                    <span className="text-2xl font-bold text-green-400">{icf.toFixed(3)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-purple-400" />
                  Opponent Strength Modifier (OSM)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <EnhancedMetricDisplay
                  label="Average Opponent Rating"
                  value={1.0}
                  format="ratio"
                  description="Based on TIR ratings (pending integration)"
                  benchmark={1.0}
                  color="purple"
                />
                <EnhancedMetricDisplay
                  label="OSM Value"
                  value={osm}
                  format="ratio"
                  description="Currently neutral pending TIR integration"
                  benchmark={1.0}
                  color="purple"
                />
                <div className="pt-4 border-t border-gray-700">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold text-gray-300">OSM Total</span>
                    <span className="text-2xl font-bold text-purple-400">{osm.toFixed(3)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* PIV Calculation */}
          <Card>
            <CardHeader>
              <CardTitle>PIV Calculation</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-lg font-mono text-center p-6 bg-gray-800 rounded-lg">
                PIV = (RCS × ICF × OSM) = ({rcs.toFixed(3)} × {icf.toFixed(3)} × {osm.toFixed(3)}) = {calculatedPIV.toFixed(3)}
              </div>
              <p className="text-sm text-gray-500 text-center mt-2">
                Actual PIV: {player.piv.toFixed(3)} (live calculation may include additional factors)
              </p>
            </CardContent>
          </Card>

          {/* Performance radar chart */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Radar className="h-5 w-5 text-green-400" />
                Performance Metrics
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData}>
                      <PolarGrid />
                      <PolarAngleAxis dataKey="metric" className="text-xs fill-gray-400" />
                      <PolarRadiusAxis domain={[0, 1]} tick={false} />
                      <RechartsRadar
                        name={player.name}
                        dataKey="value"
                        stroke="#8884d8"
                        fill="#8884d8"
                        fillOpacity={0.3}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-3">
                  {radarData.map((item, index) => (
                    <EnhancedMetricDisplay
                      key={index}
                      label={item.metric}
                      value={item.value}
                      format="percentage"
                      description={`Peak performance: ${(item.fullMark * 100).toFixed(0)}%`}
                      benchmark={item.fullMark * 0.7}
                      color={item.value > item.fullMark * 0.7 ? "green" : "orange"}
                    />
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="t-side" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TRoleIcon className="h-5 w-5 text-orange-400" />
                  T-Side Performance: {player.tRole}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-3xl font-bold text-orange-400 mb-4">
                  {player.tSidePIV?.toFixed(3)} PIV
                </div>
                <EnhancedMetricDisplay
                  label="T-Side ADR"
                  value={player.rawStats?.adr_t_side || 0}
                  description="Average damage per round on T-side"
                  benchmark={70}
                  color="orange"
                />
                <EnhancedMetricDisplay
                  label="T-Side KAST"
                  value={player.rawStats?.kast_t_side || 0}
                  format="percentage"
                  description="Kill, Assist, Survive, Trade percentage"
                  benchmark={0.7}
                  color="orange"
                />
                <EnhancedMetricDisplay
                  label="Entry Frags"
                  value={player.rawStats?.t_first_kills || 0}
                  description="First kills on T-side executes"
                  benchmark={15}
                  color="orange"
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>T-Side Raw Statistics</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="p-3 bg-gray-800 rounded">
                    <div className="text-orange-400 font-semibold">{player.rawStats?.t_rounds_won || 0}</div>
                    <div className="text-gray-400">T Rounds Won</div>
                  </div>
                  <div className="p-3 bg-gray-800 rounded">
                    <div className="text-orange-400 font-semibold">{player.rawStats?.t_first_deaths || 0}</div>
                    <div className="text-gray-400">First Deaths</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="ct-side" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CTRoleIcon className="h-5 w-5 text-blue-400" />
                  CT-Side Performance: {player.ctRole}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-3xl font-bold text-blue-400 mb-4">
                  {player.ctSidePIV?.toFixed(3)} PIV
                </div>
                <EnhancedMetricDisplay
                  label="CT-Side ADR"
                  value={player.rawStats?.adr_ct_side || 0}
                  description="Average damage per round on CT-side"
                  benchmark={70}
                  color="blue"
                />
                <EnhancedMetricDisplay
                  label="CT-Side KAST"
                  value={player.rawStats?.kast_ct_side || 0}
                  format="percentage"
                  description="Kill, Assist, Survive, Trade percentage"
                  benchmark={0.7}
                  color="blue"
                />
                <EnhancedMetricDisplay
                  label="Site Hold Kills"
                  value={player.rawStats?.ct_first_kills || 0}
                  description="First kills on CT-side defense"
                  benchmark={10}
                  color="blue"
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>CT-Side Raw Statistics</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="p-3 bg-gray-800 rounded">
                    <div className="text-blue-400 font-semibold">{player.rawStats?.ct_rounds_won || 0}</div>
                    <div className="text-gray-400">CT Rounds Won</div>
                  </div>
                  <div className="p-3 bg-gray-800 rounded">
                    <div className="text-blue-400 font-semibold">{player.rawStats?.total_util_dmg || 0}</div>
                    <div className="text-gray-400">Utility Damage</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="history" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Raw Statistics</CardTitle>
              <Badge variant="secondary" className="text-green-400">Authentic Data</Badge>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4 text-sm">
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.kills || 0}</div>
                  <div className="text-gray-400">Kills</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.deaths || 0}</div>
                  <div className="text-gray-400">Deaths</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.assists || 0}</div>
                  <div className="text-gray-400">Assists</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-green-400">{player.rawStats?.kd?.toFixed(2) || 0}</div>
                  <div className="text-gray-400">K/D</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.["2k"] || 0}</div>
                  <div className="text-gray-400">2k</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.["3k"] || 0}</div>
                  <div className="text-gray-400">3k</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.["4k"] || 0}</div>
                  <div className="text-gray-400">4k</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.["5k"] || 0}</div>
                  <div className="text-gray-400">5k</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.trade_kills || 0}</div>
                  <div className="text-gray-400">Trade Kills</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.trade_deaths || 0}</div>
                  <div className="text-gray-400">Trade Deaths</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.assisted_flashes || 0}</div>
                  <div className="text-gray-400">Flash Assists</div>
                </div>
                <div className="p-3 bg-gray-800 rounded text-center">
                  <div className="text-2xl font-bold text-white">{player.rawStats?.pistol_kills || 0}</div>
                  <div className="text-gray-400">Pistol Kills</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}