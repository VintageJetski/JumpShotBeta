import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Progress } from "@/components/ui/progress";
import { 
  ArrowLeft,
  Sparkles,
  Brain,
  BarChart3,
  Target,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  Zap
} from "lucide-react";
import { TeamWithTIR } from "@shared/schema";
import { usePIVPlayers } from "@/hooks/usePIVPlayers";

export default function BetaPredictorPage() {
  const [team1Id, setTeam1Id] = useState("");
  const [team2Id, setTeam2Id] = useState("");
  const [searchQuery1, setSearchQuery1] = useState("");
  const [searchQuery2, setSearchQuery2] = useState("");
  const [selectedMap, setSelectedMap] = useState("all");
  const [showMLDialog, setShowMLDialog] = useState(false);

  // Fetch teams
  const { data: teams = [], isLoading: isLoadingTeams } = useQuery<TeamWithTIR[]>({
    queryKey: ['/api/enhanced/teams'],
  });

  // Fetch players with PIV
  const { data: players = [], isLoading: isLoadingPlayers } = usePIVPlayers();

  const selectedTeam1 = teams.find(t => t.id.toString() === team1Id);
  const selectedTeam2 = teams.find(t => t.id.toString() === team2Id);

  const team1Players = players.filter((p: any) => 
    selectedTeam1?.players?.some((tp: any) => tp.steamId === p.steamId)
  );
  const team2Players = players.filter((p: any) => 
    selectedTeam2?.players?.some((tp: any) => tp.steamId === p.steamId)
  );

  const availableMaps = [
    'dust2', 'mirage', 'inferno', 'nuke', 'overpass', 
    'vertigo', 'ancient', 'anubis'
  ];

  if (isLoadingTeams || isLoadingPlayers) {
    return (
      <div className="container mx-auto py-6 space-y-6 px-4">
        <div className="flex items-center gap-3">
          <Sparkles className="h-8 w-8 text-orange-500" />
          <h1 className="text-3xl font-bold">ML Predictor Beta</h1>
        </div>
        <Skeleton className="h-[300px] w-full rounded-lg" />
        <Skeleton className="h-[200px] w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6 space-y-6 px-4 min-h-screen max-w-7xl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-gradient-to-r from-orange-600/20 to-amber-600/20 border border-orange-500/30">
              <Sparkles className="h-6 w-6 text-orange-500" />
            </div>
            <div>
              <h1 className="text-3xl font-bold flex items-center gap-2">
                ML Predictor Beta
                <Badge className="bg-gradient-to-r from-orange-600 to-amber-600 text-white">
                  Experimental
                </Badge>
              </h1>
              <p className="text-gray-400 mt-1">
                Data-driven match prediction using machine learning
              </p>
            </div>
          </div>
        </div>
        <Link href="/match-predictor">
          <Button variant="outline" className="flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Formula Predictor
          </Button>
        </Link>
      </div>

      {/* Info Banner */}
      <Card className="border-orange-500/30 bg-gradient-to-r from-orange-900/10 to-amber-900/10">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <Brain className="h-5 w-5 text-orange-500 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-semibold text-orange-400 mb-1">About This Beta</h3>
              <p className="text-sm text-gray-300">
                This experimental predictor uses machine learning trained on authentic match data. 
                Unlike the formula-based approach, this model learns non-linear relationships and feature interactions 
                from historical outcomes. Performance metrics and feature importances are shown to ensure transparency.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Team Selection */}
      <Card>
        <CardHeader>
          <CardTitle>Team Selection</CardTitle>
          <CardDescription>
            Select two teams to generate ML-based prediction
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Team 1 Selection */}
            <div className="space-y-4">
              <h3 className="font-medium">Team 1</h3>
              
              <div className="space-y-2">
                <Input
                  placeholder="Search teams..."
                  value={searchQuery1}
                  onChange={(e) => setSearchQuery1(e.target.value)}
                  className="mb-2"
                  data-testid="input-search-team1"
                />
                
                <div className="h-48 overflow-y-auto rounded-md border border-gray-700 bg-background p-2">
                  {teams
                    .filter(t => 
                      t.name.toLowerCase().includes(searchQuery1.toLowerCase())
                    )
                    .map(team => (
                      <div
                        key={team.id}
                        onClick={() => {
                          setTeam1Id(team.id.toString());
                          setSearchQuery1("");
                        }}
                        className={`p-2 mb-1 rounded cursor-pointer transition-colors ${
                          team1Id === team.id.toString()
                            ? 'bg-blue-900/40 border border-blue-500/50'
                            : 'hover:bg-gray-800'
                        }`}
                        data-testid={`team1-option-${team.name.toLowerCase().replace(/\s+/g, '-')}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{team.name}</span>
                          <Badge variant="outline" className="text-xs">
                            TIR: {team.tir?.toFixed(2) || 'N/A'}
                          </Badge>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {selectedTeam1 && (
                <div className="p-3 rounded-lg bg-blue-900/20 border border-blue-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold">{selectedTeam1.name}</span>
                    <Badge className="bg-blue-900/40">
                      {team1Players.length} players
                    </Badge>
                  </div>
                  <div className="text-xs text-gray-400">
                    Avg PIV: {team1Players.length > 0 
                      ? (team1Players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0) / team1Players.length).toFixed(2)
                      : 'N/A'}
                  </div>
                </div>
              )}
            </div>

            {/* Team 2 Selection */}
            <div className="space-y-4">
              <h3 className="font-medium">Team 2</h3>
              
              <div className="space-y-2">
                <Input
                  placeholder="Search teams..."
                  value={searchQuery2}
                  onChange={(e) => setSearchQuery2(e.target.value)}
                  className="mb-2"
                  data-testid="input-search-team2"
                />
                
                <div className="h-48 overflow-y-auto rounded-md border border-gray-700 bg-background p-2">
                  {teams
                    .filter(t => 
                      t.name.toLowerCase().includes(searchQuery2.toLowerCase())
                    )
                    .map(team => (
                      <div
                        key={team.id}
                        onClick={() => {
                          setTeam2Id(team.id.toString());
                          setSearchQuery2("");
                        }}
                        className={`p-2 mb-1 rounded cursor-pointer transition-colors ${
                          team2Id === team.id.toString()
                            ? 'bg-purple-900/40 border border-purple-500/50'
                            : 'hover:bg-gray-800'
                        }`}
                        data-testid={`team2-option-${team.name.toLowerCase().replace(/\s+/g, '-')}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{team.name}</span>
                          <Badge variant="outline" className="text-xs">
                            TIR: {team.tir?.toFixed(2) || 'N/A'}
                          </Badge>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {selectedTeam2 && (
                <div className="p-3 rounded-lg bg-purple-900/20 border border-purple-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold">{selectedTeam2.name}</span>
                    <Badge className="bg-purple-900/40">
                      {team2Players.length} players
                    </Badge>
                  </div>
                  <div className="text-xs text-gray-400">
                    Avg PIV: {team2Players.length > 0 
                      ? (team2Players.reduce((sum: number, p: any) => sum + (p.piv || 0), 0) / team2Players.length).toFixed(2)
                      : 'N/A'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Map Selection */}
      {selectedTeam1 && selectedTeam2 && (
        <Card>
          <CardHeader>
            <CardTitle>Map Selection</CardTitle>
            <CardDescription>
              Select a map for prediction (optional - leave blank for cross-map prediction)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Select value={selectedMap} onValueChange={setSelectedMap}>
              <SelectTrigger data-testid="select-map">
                <SelectValue placeholder="Select map (or leave blank)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Maps (Cross-Map)</SelectItem>
                {availableMaps.map(mapName => {
                  const displayName = mapName === 'dust2' 
                    ? 'Dust 2' 
                    : mapName.charAt(0).toUpperCase() + mapName.slice(1);
                  return (
                    <SelectItem key={mapName} value={`de_${mapName}`}>
                      {displayName}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      )}

      {/* Prediction Button */}
      {selectedTeam1 && selectedTeam2 && (
        <Button 
          className="w-full py-6 text-lg bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700"
          data-testid="button-run-ml-prediction"
          onClick={() => setShowMLDialog(true)}
        >
          <Brain className="h-5 w-5 mr-2" />
          Run ML Prediction
        </Button>
      )}

      {/* Placeholder: ML Prediction Results */}
      {selectedTeam1 && selectedTeam2 && (
        <Tabs defaultValue="prediction" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="prediction">
              <Target className="h-4 w-4 mr-2" />
              Prediction
            </TabsTrigger>
            <TabsTrigger value="features">
              <BarChart3 className="h-4 w-4 mr-2" />
              Feature Importance
            </TabsTrigger>
            <TabsTrigger value="performance">
              <TrendingUp className="h-4 w-4 mr-2" />
              Model Performance
            </TabsTrigger>
          </TabsList>

          <TabsContent value="prediction" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>ML Model Prediction</CardTitle>
                <CardDescription>
                  Win probability with confidence intervals
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-center py-12 text-gray-400">
                  <div className="text-center">
                    <Zap className="h-12 w-12 mx-auto mb-3 text-orange-500/50" />
                    <p>Click "Run ML Prediction" to see results</p>
                    <p className="text-sm mt-1">Model predictions will appear here</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Comparison with Formula */}
            <Card>
              <CardHeader>
                <CardTitle>Comparison: ML vs Formula</CardTitle>
                <CardDescription>
                  Side-by-side prediction comparison
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-center py-8 text-gray-400">
                  <p className="text-sm">Comparison chart will appear after prediction</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="features" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Feature Importance</CardTitle>
                <CardDescription>
                  Top features driving this prediction
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-center py-12 text-gray-400">
                  <div className="text-center">
                    <BarChart3 className="h-12 w-12 mx-auto mb-3 text-orange-500/50" />
                    <p>Feature importance chart will appear here</p>
                    <p className="text-sm mt-1">Shows which factors most influenced the prediction</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="performance" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Model Performance Metrics</CardTitle>
                <CardDescription>
                  Validation statistics from test set
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div className="p-4 rounded-lg bg-gray-800/50 border border-gray-700">
                    <div className="text-sm text-gray-400 mb-1">Brier Score</div>
                    <div className="text-2xl font-bold text-orange-400">-</div>
                    <div className="text-xs text-gray-500 mt-1">Lower is better</div>
                  </div>
                  <div className="p-4 rounded-lg bg-gray-800/50 border border-gray-700">
                    <div className="text-sm text-gray-400 mb-1">Log Loss</div>
                    <div className="text-2xl font-bold text-orange-400">-</div>
                    <div className="text-xs text-gray-500 mt-1">Lower is better</div>
                  </div>
                  <div className="p-4 rounded-lg bg-gray-800/50 border border-gray-700">
                    <div className="text-sm text-gray-400 mb-1">ROC-AUC</div>
                    <div className="text-2xl font-bold text-orange-400">-</div>
                    <div className="text-xs text-gray-500 mt-1">Higher is better</div>
                  </div>
                </div>

                <div className="flex items-center justify-center py-8 text-gray-400">
                  <div className="text-center">
                    <TrendingUp className="h-12 w-12 mx-auto mb-3 text-orange-500/50" />
                    <p>Calibration plot and metrics will appear here</p>
                    <p className="text-sm mt-1">Model trained on historical match data</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* Status Messages */}
      {!selectedTeam1 || !selectedTeam2 && (
        <Card className="border-blue-500/30">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3 text-blue-400">
              <AlertCircle className="h-5 w-5" />
              <span>Select both teams to begin</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ML Feature Not Implemented Dialog */}
      <AlertDialog open={showMLDialog} onOpenChange={setShowMLDialog}>
        <AlertDialogContent data-testid="dialog-ml-not-implemented">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-orange-500" />
              ML Prediction Coming Soon
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                The machine learning prediction system is currently under development. 
                This feature requires:
              </p>
              <ul className="list-disc list-inside space-y-1 text-sm">
                <li>Training a model on historical match data (dataset builder is ready)</li>
                <li>Implementing ML inference endpoint for real-time predictions</li>
                <li>Validating model performance against formula-based predictions</li>
              </ul>
              <p className="text-sm pt-2">
                For now, please use the standard Match Predictor which uses a 
                formula-based approach with the same authentic data sources.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setShowMLDialog(false)} data-testid="button-close-dialog">
              Got it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
