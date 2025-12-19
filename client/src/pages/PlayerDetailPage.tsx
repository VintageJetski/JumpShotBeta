import { useRoute } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, User, Shield, Target, Lightbulb, Crown, Award, TrendingUp, Loader2 } from "lucide-react";
import { PlayerRole } from "@shared/schema";
import { useLocation } from "wouter";
import { useCoreData } from "@/contexts/CoreDataContext";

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

// Helper component for displaying a metric
function MetricDisplay({ 
  label, 
  value, 
  format = "number", 
  description 
}: { 
  label: string; 
  value: number; 
  format?: "number" | "percentage" | "ratio"; 
  description?: string;
}) {
  let displayValue = "";
  let progressValue = 0;

  switch (format) {
    case "percentage":
      displayValue = `${(value * 100).toFixed(1)}%`;
      progressValue = Math.min(100, value * 100);
      break;
    case "ratio":
      displayValue = value.toFixed(2);
      progressValue = Math.min(100, (value / 3) * 100); // Assuming 3.0 is excellent ratio
      break;
    default:
      displayValue = value.toFixed(1);
      progressValue = Math.min(100, (value / 100) * 100); // Assuming 100 is max for most metrics
  }

  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <span className="text-sm text-gray-400">{label}</span>
        <span className="text-sm font-medium">{displayValue}</span>
      </div>
      <Progress value={progressValue} className="h-2" />
      {description && (
        <p className="text-xs text-gray-500">{description}</p>
      )}
    </div>
  );
}

export default function PlayerDetailPage() {
  const [, params] = useRoute("/players/:id");
  const [, setLocation] = useLocation();
  const playerId = params?.id;

  // Use precomputed cache via CoreDataContext for instant load
  const { players, isPlayersLoading, isWarming } = useCoreData();
  const isLoading = isPlayersLoading;
  const player = players?.find(p => p.id === playerId);

  if (isLoading || isWarming) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
          <p className="text-muted-foreground">
            {isWarming ? 'Cache warming up...' : 'Loading player data...'}
          </p>
        </div>
      </div>
    );
  }

  if (!player) {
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

      {/* Player header */}
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="h-16 w-16 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-2xl font-bold text-white">
                {player.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h1 className="text-3xl font-bold">{player.name}</h1>
                <p className="text-lg text-gray-400">{player.team}</p>
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="secondary" className="text-orange-400">
                    T: {player.tRole}
                  </Badge>
                  <Badge variant="secondary" className="text-blue-400">
                    CT: {player.ctRole}
                  </Badge>
                  {player.isIGL && (
                    <Badge variant="outline" className="text-yellow-400 border-yellow-400">
                      IGL
                    </Badge>
                  )}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-4xl font-bold text-green-400">
                {player.piv.toFixed(2)}
              </div>
              <p className="text-sm text-gray-400">Overall PIV</p>
              <div className="text-sm text-gray-500 mt-1">
                {player.primaryMetric.name}: {player.primaryMetric.value.toFixed(1)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Side-specific PIV scores */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TRoleIcon className="h-5 w-5 text-orange-400" />
              T-Side Performance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-400 mb-2">
              {player.tSidePIV?.toFixed(2) || 'N/A'} PIV
            </div>
            <p className="text-sm text-gray-400 mb-4">
              Role: {player.tRole}
            </p>
            <div className="space-y-4">
              <MetricDisplay
                label="T-Side ADR"
                value={player.rawStats?.adrTSide || 0}
                description="Average damage per round on T-side"
              />
              <MetricDisplay
                label="T-Side KAST"
                value={player.rawStats?.kastTSide || 0}
                format="percentage"
                description="Kill, Assist, Survive, Trade percentage"
              />
              <MetricDisplay
                label="T-Side Entry Frags"
                value={player.rawStats?.tFirstKills || 0}
                description="First kills on T-side executes"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CTRoleIcon className="h-5 w-5 text-blue-400" />
              CT-Side Performance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-400 mb-2">
              {player.ctSidePIV?.toFixed(2) || 'N/A'} PIV
            </div>
            <p className="text-sm text-gray-400 mb-4">
              Role: {player.ctRole}
            </p>
            <div className="space-y-4">
              <MetricDisplay
                label="CT-Side ADR"
                value={player.rawStats?.adrCtSide || 0}
                description="Average damage per round on CT-side"
              />
              <MetricDisplay
                label="CT-Side KAST"
                value={player.rawStats?.kastCtSide || 0}
                format="percentage"
                description="Kill, Assist, Survive, Trade percentage"
              />
              <MetricDisplay
                label="CT-Side First Kills"
                value={player.rawStats?.ctFirstKills || 0}
                description="Opening kills on CT-side"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Detailed statistics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Combat Statistics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <MetricDisplay
              label="Kills"
              value={player.rawStats?.kills || 0}
              description="Total eliminations"
            />
            <MetricDisplay
              label="Deaths"
              value={player.rawStats?.deaths || 0}
              description="Total deaths"
            />
            <MetricDisplay
              label="Assists"
              value={player.rawStats?.assists || 0}
              description="Kill assists"
            />
            <MetricDisplay
              label="K/D Ratio"
              value={player.rawStats?.kd || 0}
              format="ratio"
              description="Kills per death"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Multi-Kill Performance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <MetricDisplay
              label="2k Rounds"
              value={player.rawStats?.["2k"] || 0}
              description="Rounds with 2 kills"
            />
            <MetricDisplay
              label="3k Rounds"
              value={player.rawStats?.["3k"] || 0}
              description="Rounds with 3 kills"
            />
            <MetricDisplay
              label="4k Rounds"
              value={player.rawStats?.["4k"] || 0}
              description="Rounds with 4 kills"
            />
            <MetricDisplay
              label="5k Rounds"
              value={player.rawStats?.["5k"] || 0}
              description="Rounds with 5 kills (ace)"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Trade Performance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <MetricDisplay
              label="Trade Kills"
              value={player.rawStats?.tradeKills || 0}
              description="Revenge kills for teammates"
            />
            <MetricDisplay
              label="Trade Deaths"
              value={player.rawStats?.tradeDeaths || 0}
              description="Deaths that were traded"
            />
            <MetricDisplay
              label="Trade Efficiency"
              value={player.rawStats?.tradeKills && player.rawStats?.tradeDeaths ? 
                     player.rawStats.tradeKills / (player.rawStats.tradeKills + player.rawStats.tradeDeaths) : 0}
              format="percentage"
              description="Trade kill success rate"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Utility Impact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <MetricDisplay
              label="Utility Damage"
              value={player.rawStats?.totalUtilDmg || 0}
              description="Total damage from grenades"
            />
            <MetricDisplay
              label="Assisted Flashes"
              value={player.rawStats?.assistedFlashes || 0}
              description="Successful flash assists"
            />
            <MetricDisplay
              label="Victim Blind Kills"
              value={player.rawStats?.victimBlindKills || 0}
              description="Kills while enemy was flashed"
            />
            <MetricDisplay
              label="Pistol Round Kills"
              value={player.rawStats?.pistolKills || 0}
              description="Eliminations in pistol rounds"
            />
          </CardContent>
        </Card>
      </div>

      {/* Round performance */}
      <Card>
        <CardHeader>
          <CardTitle>Round Statistics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <MetricDisplay
              label="Total Rounds Won"
              value={player.rawStats?.totalRoundsWon || 0}
              description="All rounds participated in wins"
            />
            <MetricDisplay
              label="T-Side Rounds Won"
              value={player.rawStats?.tRoundsWon || 0}
              description="Terrorist side round wins"
            />
            <MetricDisplay
              label="CT-Side Rounds Won"
              value={player.rawStats?.ctRoundsWon || 0}
              description="Counter-terrorist side round wins"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}