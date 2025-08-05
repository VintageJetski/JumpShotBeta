import { useQuery } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, User, Shield, Target, Lightbulb, Crown, Award, TrendingUp } from "lucide-react";
import { PlayerRole, PlayerWithPIV } from "@shared/schema";
import { useLocation } from "wouter";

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
          <div className="flex flex-col md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold">{player.name}</h1>
                {player.isIGL && (
                  <Badge variant="outline" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/50">
                    <Crown className="h-3 w-3 mr-1" />
                    IGL
                  </Badge>
                )}
              </div>
              <p className="text-lg text-gray-400">{player.team}</p>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <TRoleIcon className="h-4 w-4 text-orange-400" />
                  <span className="text-sm">T-Side: {player.tRole}</span>
                </div>
                <div className="flex items-center gap-2">
                  <CTRoleIcon className="h-4 w-4 text-blue-400" />
                  <span className="text-sm">CT-Side: {player.ctRole}</span>
                </div>
              </div>
            </div>
            
            <div className="mt-4 md:mt-0 flex flex-col items-start md:items-end">
              <div className="bg-primary/20 text-primary rounded-full px-4 py-2 text-lg font-bold">
                {(player.authenticPIV || player.piv).toFixed(2)} PIV
                {player.authenticPIV && <span className="text-xs ml-1 opacity-75">Raw</span>}
              </div>
              <div className="text-sm text-gray-400 mt-1">
                Steam ID: {player.id}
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
                label="K/D Ratio"
                value={player.kd || 0}
                format="ratio"
                description="Overall kills per death ratio"
              />
              <MetricDisplay
                label="T-Side First Kills"
                value={player.tFirstKills || 0}
                description="Opening kills on T-side"
              />
              <MetricDisplay
                label="Assisted Flashes"
                value={player.assistedFlashes || 0}
                description="Teammates flashed for successful kills"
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
                label="K/D Ratio"
                value={player.kd || 0}
                format="ratio"
                description="Overall kills per death ratio"
              />
              <MetricDisplay
                label="CT-Side First Kills"
                value={player.ctFirstKills || 0}
                description="Opening kills on CT-side"
              />
              <MetricDisplay
                label="Total Utility Thrown"
                value={player.totalUtilityThrown || 0}
                description="All grenades thrown"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Core Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Fragging Power</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <MetricDisplay
              label="Total Kills"
              value={player.kills || 0}
              description="Total tournament kills"
            />
            <MetricDisplay
              label="Headshots"
              value={player.headshots || 0}
              description="Headshot kills"
            />
            <MetricDisplay
              label="Wallbang Kills"
              value={player.wallbangKills || 0}
              description="Kills through walls"
            />
            <MetricDisplay
              label="No Scope Kills"
              value={player.noScope || 0}
              description="AWP kills without scoping"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team Impact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <MetricDisplay
              label="Assists"
              value={player.assists || 0}
              description="Kill assists"
            />
            <MetricDisplay
              label="First Kills"
              value={player.firstKills || 0}
              description="Opening kills per map"
            />
            <MetricDisplay
              label="First Deaths"
              value={player.firstDeaths || 0}
              description="Times killed first"
            />
            <MetricDisplay
              label="Flashes Thrown"
              value={player.flashesThrown || 0}
              description="Total flashbangs thrown"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Special Situations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <MetricDisplay
              label="Through Smoke Kills"
              value={player.throughSmoke || 0}
              description="Kills made through smoke"
            />
            <MetricDisplay
              label="Blind Kills"
              value={player.blindKills || 0}
              description="Kills while flashed"
            />
            <MetricDisplay
              label="Victim Blind Kills"
              value={player.victimBlindKills || 0}
              description="Kills on flashed enemies"
            />
            <MetricDisplay
              label="HE Grenades Thrown"
              value={player.heThrown || 0}
              description="High explosive grenades"
            />
          </CardContent>
        </Card>
      </div>

      {/* Tournament Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Tournament Statistics Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4 text-sm">
            <div>
              <div className="text-gray-400">Rounds Won</div>
              <div className="font-semibold">{player.totalRoundsWon || 0}</div>
            </div>
            <div>
              <div className="text-gray-400">T-Rounds Won</div>
              <div className="font-semibold">{player.tRoundsWon || 0}</div>
            </div>
            <div>
              <div className="text-gray-400">CT-Rounds Won</div>
              <div className="font-semibold">{player.ctRoundsWon || 0}</div>
            </div>
            <div>
              <div className="text-gray-400">Deaths</div>
              <div className="font-semibold">{player.deaths || 0}</div>
            </div>
            <div>
              <div className="text-gray-400">Smokes Thrown</div>
              <div className="font-semibold">{player.smokesThrown || 0}</div>
            </div>
            <div>
              <div className="text-gray-400">Infernos Thrown</div>
              <div className="font-semibold">{player.infernosThrown || 0}</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}