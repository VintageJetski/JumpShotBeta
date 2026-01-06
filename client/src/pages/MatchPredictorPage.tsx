import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle,
  CardFooter
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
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
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Progress } from "@/components/ui/progress";
import { 
  Box, 
  TrendingUp, 
  Users, 
  Map, 
  Zap,
  AlignCenter,
  ChevronRight,
  Percent,
  Gauge,
  Award,
  Shield,
  Target,
  Eye,
  Trophy,
  RotateCcw,
  Sparkles,
  History,
  Save,
  Check
} from "lucide-react";
import { PlayerWithPIV, TeamWithTIR } from "@shared/schema";
import ConfidenceRatingSystem from "@/components/match-predictor/ConfidenceRatingSystem";
import { cn } from "@/lib/utils";
import { useCoreData } from "@/contexts/CoreDataContext";
import LazyTeamLogo from "@/components/ui/LazyTeamLogo";
import LazyPlayerImage from "@/components/ui/LazyPlayerImage";

// Utility function to convert probability percentage to decimal odds
function convertProbabilityToDecimalOdds(probability: number): number {
  if (probability <= 0 || probability > 100) return 1.01;
  return Number((100 / probability).toFixed(2));
}

// Helper component for toggle options
function ToggleOption({ 
  label, 
  isActive, 
  onChange 
}: { 
  label: string;
  isActive: boolean;
  onChange: () => void;
}) {
  return (
    <button 
      className={`px-3 py-1 text-xs rounded-full ${isActive ? 'bg-blue-900/40 text-blue-200 border border-blue-500/50' : 'bg-gray-800 text-gray-400'}`}
      onClick={onChange}
    >
      {label}
    </button>
  );
}

// Interface for team deficiency summary
interface TeamDeficiency {
  name: string;
  currentValue: number;
  benchmark: number;
  deficit: number;
  severity: string;
  flag: string;
}

interface TeamStrength {
  name: string;
  currentValue: number;
  flag: string;
}

interface TeamDeficiencySummary {
  topDeficiencies: TeamDeficiency[];
  strengths: TeamStrength[];
}

// Head-to-Head data interface
interface HeadToHeadData {
  team1Name: string;
  team2Name: string;
  totalMatches: number;
  team1Wins: number;
  team2Wins: number;
  team1WinRate: number;
  recentForm: Array<{
    matchName: string;
    mapName: string;
    winner: string;
    team1Score: number;
    team2Score: number;
    date: string;
  }>;
  mapBreakdown: Array<{
    mapName: string;
    team1Wins: number;
    team2Wins: number;
    totalGames: number;
    team1WinRate: number;
  }>;
  lastMeeting?: {
    matchName: string;
    mapName: string;
    winner: string;
    team1Score: number;
    team2Score: number;
    date: string;
  };
}

// Interface for map performance data
interface MapPerformance {
  strongest: Array<{ mapName: string; winRate: number; gamesPlayed: number; }>;
  weakest: Array<{ mapName: string; winRate: number; gamesPlayed: number; }>;
}

// Interface for prediction API response
interface PredictionResult {
  team1Name: string;
  team2Name: string;
  team1WinProbability: number;
  team2WinProbability: number;
  confidence: 'low' | 'medium' | 'high';
  factors: {
    basePrediction: { team1Score: number; team2Score: number; weight: number; };
    mapSpecific: { team1Score: number; team2Score: number; weight: number; };
    economic: { team1Score: number; team2Score: number; weight: number; };
    momentum: { team1Score: number; team2Score: number; weight: number; };
    headToHead: { team1Score: number; team2Score: number; weight: number; data?: HeadToHeadData; };
    deficiency: { team1Score: number; team2Score: number; weight: number; };
  };
  insights: string[];
  team1Deficiencies?: TeamDeficiencySummary;
  team2Deficiencies?: TeamDeficiencySummary;
  team1MapPerformance?: MapPerformance;
  team2MapPerformance?: MapPerformance;
}

// Interface for series prediction API response
interface SeriesScenario {
  outcome: string;
  probability: number;
  teamName: string;
}

interface SeriesPredictionResult {
  team1Name: string;
  team2Name: string;
  seriesFormat: 'BO1' | 'BO3' | 'BO5';
  maps: string[];
  scenarios: SeriesScenario[];
  mostLikelyOutcome: SeriesScenario;
  mapPredictions: Array<{
    mapName: string;
    team1Probability: number;
    team2Probability: number;
    confidence: 'low' | 'medium' | 'high';
    insights: string[];
    factors: {
      basePrediction: { team1Score: number; team2Score: number; weight: number; };
      mapSpecific: { team1Score: number; team2Score: number; weight: number; };
      economic: { team1Score: number; team2Score: number; weight: number; };
      momentum: { team1Score: number; team2Score: number; weight: number; };
      headToHead: { team1Score: number; team2Score: number; weight: number; data?: HeadToHeadData; };
      deficiency: { team1Score: number; team2Score: number; weight: number; };
    };
  }>;
  confidence: 'low' | 'medium' | 'high';
  insights: string[];
  team1Deficiencies?: TeamDeficiencySummary;
  team2Deficiencies?: TeamDeficiencySummary;
  team1MapPerformance?: MapPerformance;
  team2MapPerformance?: MapPerformance;
}

// Interface for likely maps prediction (veto analysis)
interface LikelyMapSelection {
  mapName: string;
  favoredTeam: string;
  team1WinRate: number;
  team2WinRate: number;
  team1GamesPlayed: number;
  team2GamesPlayed: number;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

interface LikelyMapsData {
  team1Name: string;
  team2Name: string;
  likelyMaps: LikelyMapSelection[];
  team1LikelyPick: LikelyMapSelection;
  team2LikelyPick: LikelyMapSelection;
  likelyDecider: LikelyMapSelection;
  likelyBans: string[];
  h2hMapBreakdown: Array<{
    mapName: string;
    team1Wins: number;
    team2Wins: number;
    totalGames: number;
    team1WinRate: number;
  }>;
}

export default function MatchPredictorPage() {
  const [team1Id, setTeam1Id] = useState<string>("");
  const [team2Id, setTeam2Id] = useState<string>("");
  const [searchQuery1, setSearchQuery1] = useState<string>("");
  const [searchQuery2, setSearchQuery2] = useState<string>("");
  const [selectedMap, setSelectedMap] = useState<string>(""); 
  const [analysisTab, setAnalysisTab] = useState<string>("confidence");
  
  // Series prediction state
  const [seriesFormat, setSeriesFormat] = useState<'BO1' | 'BO3' | 'BO5'>('BO1');
  const [seriesMaps, setSeriesMaps] = useState<string[]>(['']);
  const [showSeriesResult, setShowSeriesResult] = useState(false);
  
  // Refs for auto-scroll
  const seriesOutcomeRef = useRef<HTMLDivElement>(null);
  
  // Use cached data from CoreDataProvider for instant loading
  const { players: playersData, teams: teamsData, isPlayersLoading, isTeamsLoading } = useCoreData();
  const teams = teamsData || [];
  const allPlayers = playersData || [];
  const isLoadingTeams = isTeamsLoading;
  const isLoadingPlayers = isPlayersLoading;
  
  // Fetch available maps from backend
  const { data: availableMapsData, isLoading: isLoadingMaps } = useQuery<{ maps: string[] }>({
    queryKey: ['/api/available-maps'],
  });
  
  // Fallback to static list while loading to prevent empty dropdown (current active pool: no Vertigo/Anubis)
  const availableMaps = availableMapsData?.maps || ['ancient', 'dust2', 'inferno', 'mirage', 'nuke', 'overpass', 'train'];
  
  // Fetch likely maps when both teams are selected
  const { data: likelyMapsData, isLoading: isLoadingLikelyMaps } = useQuery<LikelyMapsData>({
    queryKey: ['/api/match-predictor/likely-maps', team1Id, team2Id],
    queryFn: async () => {
      const response = await fetch(`/api/match-predictor/likely-maps?team1=${encodeURIComponent(team1Id)}&team2=${encodeURIComponent(team2Id)}`);
      if (!response.ok) throw new Error('Failed to fetch likely maps');
      return response.json();
    },
    enabled: !!team1Id && !!team2Id,
  });
  
  // Prediction API mutation
  const predictionMutation = useMutation<PredictionResult, Error, { team1Name: string; team2Name: string; mapName?: string }>({
    mutationFn: async (params) => {
      const response = await apiRequest('POST', '/api/match-predictor/predict', params);
      return await response.json();
    },
  });

  // Series prediction mutation
  const seriesPredictionMutation = useMutation<SeriesPredictionResult, Error, { team1Name: string; team2Name: string; seriesFormat: 'BO1' | 'BO3' | 'BO5'; maps: string[] }>({
    mutationFn: async (params) => {
      const response = await apiRequest('POST', '/api/match-predictor/predict-series', params);
      return await response.json();
    },
    onSuccess: () => {
      // Auto-scroll to series outcome after prediction completes
      setTimeout(() => {
        seriesOutcomeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  });

  // Log prediction mutation (manual - user triggered)
  const [predictionLogged, setPredictionLogged] = useState(false);
  const logPredictionMutation = useMutation<{ id: number }, Error, {
    team1Name: string;
    team2Name: string;
    formulaTeam1Prob: number;
    formulaTeam2Prob: number;
    shapedTeam1Prob?: number;
    shapedTeam2Prob?: number;
    seriesFormat?: string;
    eventName?: string;
    mapName?: string;
  }>({
    mutationFn: async (params) => {
      const response = await apiRequest('POST', '/api/predictions/log', params);
      return await response.json();
    },
    onSuccess: () => {
      setPredictionLogged(true);
    }
  });
  
  // Reset logged state when teams or map changes
  useEffect(() => {
    setPredictionLogged(false);
  }, [team1Id, team2Id, selectedMap, seriesFormat]);
  
  // Filter players for selected teams using team names as identifiers
  const team1 = teams.find(t => t.name === team1Id);
  const team2 = teams.find(t => t.name === team2Id);
  
  // Update maps array when series format changes
  useEffect(() => {
    const mapCount = seriesFormat === 'BO1' ? 1 : seriesFormat === 'BO3' ? 3 : 5;
    setSeriesMaps(Array(mapCount).fill(''));
    setShowSeriesResult(false); // Reset series result when format changes
  }, [seriesFormat]);

  // Trigger prediction when teams or map change (BO1 only)
  useEffect(() => {
    if (team1 && team2 && seriesFormat === 'BO1') {
      predictionMutation.mutate({
        team1Name: team1.name,
        team2Name: team2.name,
        mapName: selectedMap || undefined,
      });
    }
  }, [team1?.name, team2?.name, selectedMap, seriesFormat]);
  
  // Auto-switch to prediction tab when prediction data is available
  useEffect(() => {
    if (predictionMutation.data && seriesFormat === 'BO1') {
      setAnalysisTab('prediction');
    }
  }, [predictionMutation.data, seriesFormat]);
  
  const team1Players = allPlayers.filter(p => p.team === team1?.name);
  const team2Players = allPlayers.filter(p => p.team === team2?.name);
  
  // Auto-select first two teams if none selected
  useEffect(() => {
    if (teams.length >= 2 && !team1Id && !team2Id) {
      // Find two teams that aren't the same
      const firstTeam = teams[0];
      const secondTeam = teams[1];
      
      setTeam1Id(firstTeam.name);
      setTeam2Id(secondTeam.name);
    }
  }, [teams, team1Id, team2Id]);
  
  // Reset function
  const handleReset = () => {
    setTeam1Id("");
    setTeam2Id("");
    setSearchQuery1("");
    setSearchQuery2("");
    setSelectedMap("");
    setAnalysisTab("confidence");
    setSeriesFormat('BO1');
    setSeriesMaps(['']);
    setShowSeriesResult(false);
    predictionMutation.reset();
    seriesPredictionMutation.reset();
  };
  
  // If loading, show skeleton UI
  if (isLoadingTeams || isLoadingPlayers) {
    return (
      <div className="container mx-auto py-6 space-y-6 px-4">
        <h1 className="text-3xl font-bold">Match Predictor</h1>
        <Skeleton className="h-[300px] w-full rounded-lg" />
        <Skeleton className="h-[200px] w-full rounded-lg" />
      </div>
    );
  }
  
  return (
    <div className="container mx-auto py-6 space-y-6 px-4 min-h-screen max-w-5xl">
      {/* Header with Beta and Reset Buttons */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center">
            Match Predictor
          </h1>
          <p className="text-gray-400 mt-1">
            Advanced match prediction with confidence rating system
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/match-predictor/history">
            <Button 
              variant="outline"
              className="flex items-center gap-2"
              data-testid="button-prediction-history"
            >
              <History className="h-4 w-4" />
              History
            </Button>
          </Link>
          <Link href="/match-predictor/beta">
            <Button 
              className="flex items-center gap-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white border-0"
              data-testid="button-beta-predictor"
            >
              <Sparkles className="h-4 w-4" />
              Beta
            </Button>
          </Link>
          <Button 
            variant="outline" 
            onClick={handleReset}
            className="flex items-center gap-2"
            data-testid="button-start-new-prediction"
          >
            <RotateCcw className="h-4 w-4" />
            Start New Prediction
          </Button>
        </div>
      </div>
      
      {/* 1. Team Selection Section */}
      <Card>
        <CardHeader>
          <CardTitle>Team Selection</CardTitle>
          <CardDescription>
            Select two teams to predict match outcome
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
                        key={team.name}
                        className={`flex items-center justify-between p-2 rounded-md cursor-pointer hover:bg-gray-800 ${
                          team1Id === team.name ? 'bg-blue-950 border border-blue-500' : ''
                        }`}
                        onClick={() => setTeam1Id(team.name)}
                        data-testid={`select-team1-${team.name}`}
                      >
                        <div className="flex items-center gap-3">
                          <LazyTeamLogo teamName={team.name} size="sm" />
                          <div>
                            <div className="font-medium text-sm">{team.name}</div>
                            <div className="text-xs text-gray-400">TIR: {team.tir ? team.tir.toFixed(2) : 'N/A'}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
              
              {team1 && (
                <div className="p-3 rounded-lg bg-gray-800/50">
                  <div className="flex items-center gap-3 mb-3">
                    <LazyTeamLogo teamName={team1.name} size="lg" />
                    <div>
                      <div className="font-medium">{team1.name}</div>
                      <div className="text-sm text-gray-400">
                        Team Impact Rating: {team1.tir ? team1.tir.toFixed(2) : 'N/A'}
                      </div>
                    </div>
                  </div>
                  
                  <div className="mt-3">
                    <div className="text-xs text-gray-400 mb-1">Core Players:</div>
                    <div className="flex flex-wrap gap-1">
                      {team1Players.slice(0, 5).map(player => (
                        <Badge key={player.id || player.name} variant="outline" className="bg-blue-900/20 flex items-center gap-1">
                          <LazyPlayerImage playerName={player.name} size="sm" className="h-5 w-5" />
                          {player.name}
                        </Badge>
                      ))}
                    </div>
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
                        key={team.name}
                        className={`flex items-center justify-between p-2 rounded-md cursor-pointer hover:bg-gray-800 ${
                          team2Id === team.name ? 'bg-blue-950 border border-blue-500' : ''
                        }`}
                        onClick={() => setTeam2Id(team.name)}
                        data-testid={`select-team2-${team.name}`}
                      >
                        <div className="flex items-center gap-3">
                          <LazyTeamLogo teamName={team.name} size="sm" />
                          <div>
                            <div className="font-medium text-sm">{team.name}</div>
                            <div className="text-xs text-gray-400">TIR: {team.tir ? team.tir.toFixed(2) : 'N/A'}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
              
              {team2 && (
                <div className="p-3 rounded-lg bg-gray-800/50">
                  <div className="flex items-center gap-3 mb-3">
                    <LazyTeamLogo teamName={team2.name} size="lg" />
                    <div>
                      <div className="font-medium">{team2.name}</div>
                      <div className="text-sm text-gray-400">
                        Team Impact Rating: {team2.tir ? team2.tir.toFixed(2) : 'N/A'}
                      </div>
                    </div>
                  </div>
                  
                  <div className="mt-3">
                    <div className="text-xs text-gray-400 mb-1">Core Players:</div>
                    <div className="flex flex-wrap gap-1">
                      {team2Players.slice(0, 5).map(player => (
                        <Badge key={player.id || player.name} variant="outline" className="bg-blue-900/20 flex items-center gap-1">
                          <LazyPlayerImage playerName={player.name} size="sm" className="h-5 w-5" />
                          {player.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* 2. Team Analysis Section - Deficiencies & Strengths */}
      {team1 && team2 && (seriesPredictionMutation.data || predictionMutation.data) && ((seriesPredictionMutation.data?.team1Deficiencies || predictionMutation.data?.team1Deficiencies) || (seriesPredictionMutation.data?.team2Deficiencies || predictionMutation.data?.team2Deficiencies)) && (() => {
        const analysisData = seriesPredictionMutation.data ?? predictionMutation.data;
        if (!analysisData) return null;
        return (
        <Card>
          <CardHeader>
            <CardTitle>Team Analysis</CardTitle>
            <CardDescription>
              Side-by-side comparison of deficiencies, strengths & map performance
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Team Headers */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="flex items-center gap-2">
                <LazyTeamLogo teamName={analysisData.team1Name} size="sm" />
                <span className="font-medium text-sm">{analysisData.team1Name}</span>
              </div>
              <div className="flex items-center gap-2">
                <LazyTeamLogo teamName={analysisData.team2Name} size="sm" />
                <span className="font-medium text-sm">{analysisData.team2Name}</span>
              </div>
            </div>

            <div className="space-y-6">
              {/* Deficiencies Section */}
              {(analysisData.team1Deficiencies?.topDeficiencies && analysisData.team1Deficiencies.topDeficiencies.length > 0 || analysisData.team2Deficiencies?.topDeficiencies && analysisData.team2Deficiencies.topDeficiencies.length > 0) && (
                <div>
                  <div className="text-xs font-medium text-red-400 mb-3">Deficiencies</div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {analysisData.team1Deficiencies?.topDeficiencies.map((def, i) => (
                        <div key={i} className="p-2 bg-red-900/10 rounded-lg border border-red-900/30" data-testid={`team1-deficiency-${i}`}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-medium">{def.flag}</span>
                            <Badge variant="outline" className={`text-xs ${
                              def.severity === 'critical' ? 'border-red-500 text-red-400' :
                              def.severity === 'high' ? 'border-orange-500 text-orange-400' :
                              'border-yellow-500 text-yellow-400'
                            }`}>
                              {def.severity}
                            </Badge>
                          </div>
                          <div className="text-xs text-gray-400">
                            {def.name}: {def.currentValue.toFixed(1)}% (benchmark: {def.benchmark}%)
                          </div>
                        </div>
                      ))}
                      {(!analysisData.team1Deficiencies?.topDeficiencies.length) && (
                        <div className="text-xs text-gray-500 italic p-2">No critical deficiencies</div>
                      )}
                    </div>
                    <div className="space-y-2">
                      {analysisData.team2Deficiencies?.topDeficiencies.map((def, i) => (
                        <div key={i} className="p-2 bg-red-900/10 rounded-lg border border-red-900/30" data-testid={`team2-deficiency-${i}`}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-medium">{def.flag}</span>
                            <Badge variant="outline" className={`text-xs ${
                              def.severity === 'critical' ? 'border-red-500 text-red-400' :
                              def.severity === 'high' ? 'border-orange-500 text-orange-400' :
                              'border-yellow-500 text-yellow-400'
                            }`}>
                              {def.severity}
                            </Badge>
                          </div>
                          <div className="text-xs text-gray-400">
                            {def.name}: {def.currentValue.toFixed(1)}% (benchmark: {def.benchmark}%)
                          </div>
                        </div>
                      ))}
                      {(!analysisData.team2Deficiencies?.topDeficiencies.length) && (
                        <div className="text-xs text-gray-500 italic p-2">No critical deficiencies</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Strengths Section */}
              {(analysisData.team1Deficiencies?.strengths && analysisData.team1Deficiencies.strengths.length > 0 || analysisData.team2Deficiencies?.strengths && analysisData.team2Deficiencies.strengths.length > 0) && (
                <div>
                  <div className="text-xs font-medium text-green-400 mb-3">Strengths</div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {analysisData.team1Deficiencies?.strengths.slice(0, 3).map((strength, i) => (
                        <div key={i} className="p-2 bg-green-900/10 rounded-lg border border-green-900/30" data-testid={`team1-strength-${i}`}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-green-400">{strength.flag}</span>
                            <span className="text-xs text-gray-400">{strength.currentValue.toFixed(1)}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2">
                      {analysisData.team2Deficiencies?.strengths.slice(0, 3).map((strength, i) => (
                        <div key={i} className="p-2 bg-green-900/10 rounded-lg border border-green-900/30" data-testid={`team2-strength-${i}`}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-green-400">{strength.flag}</span>
                            <span className="text-xs text-gray-400">{strength.currentValue.toFixed(1)}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Strongest Maps Section */}
              {(analysisData.team1MapPerformance?.strongest && analysisData.team1MapPerformance.strongest.length > 0 || analysisData.team2MapPerformance?.strongest && analysisData.team2MapPerformance.strongest.length > 0) && (
                <div>
                  <div className="text-xs font-medium text-blue-400 mb-3 flex items-center gap-1">
                    <Map className="h-3 w-3" />
                    Strongest Maps
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {analysisData.team1MapPerformance?.strongest.map((map, i) => (
                        <div key={i} className="p-2 bg-blue-900/10 rounded-lg border border-blue-900/30" data-testid={`team1-strong-map-${i}`}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium capitalize">{map.mapName}</span>
                            <span className="text-xs text-blue-400 font-bold">{map.winRate.toFixed(1)}%</span>
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">{map.gamesPlayed} games</div>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2">
                      {analysisData.team2MapPerformance?.strongest.map((map, i) => (
                        <div key={i} className="p-2 bg-blue-900/10 rounded-lg border border-blue-900/30" data-testid={`team2-strong-map-${i}`}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium capitalize">{map.mapName}</span>
                            <span className="text-xs text-blue-400 font-bold">{map.winRate.toFixed(1)}%</span>
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">{map.gamesPlayed} games</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Weakest Maps Section */}
              {(analysisData.team1MapPerformance?.weakest && analysisData.team1MapPerformance.weakest.length > 0 || analysisData.team2MapPerformance?.weakest && analysisData.team2MapPerformance.weakest.length > 0) && (
                <div>
                  <div className="text-xs font-medium text-orange-400 mb-3 flex items-center gap-1">
                    <Map className="h-3 w-3" />
                    Weakest Maps
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {analysisData.team1MapPerformance?.weakest.map((map, i) => (
                        <div key={i} className="p-2 bg-orange-900/10 rounded-lg border border-orange-900/30" data-testid={`team1-weak-map-${i}`}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium capitalize">{map.mapName}</span>
                            <span className="text-xs text-orange-400 font-bold">{map.winRate.toFixed(1)}%</span>
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">{map.gamesPlayed} games</div>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2">
                      {analysisData.team2MapPerformance?.weakest.map((map, i) => (
                        <div key={i} className="p-2 bg-orange-900/10 rounded-lg border border-orange-900/30" data-testid={`team2-weak-map-${i}`}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium capitalize">{map.mapName}</span>
                            <span className="text-xs text-orange-400 font-bold">{map.winRate.toFixed(1)}%</span>
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">{map.gamesPlayed} games</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
        );
      })()}
      
      {/* 3. Confidence Rating & Prediction Section */}
      {team1 && team2 && (
        <>
        <Tabs defaultValue="confidence" className="w-full" value={analysisTab} onValueChange={setAnalysisTab}>
          <TabsList className="grid grid-cols-3 mb-4">
            <TabsTrigger value="confidence" className="flex items-center gap-1" data-testid="tab-confidence">
              <Gauge className="h-4 w-4" />
              <span>Confidence Rating</span>
            </TabsTrigger>
            <TabsTrigger value="prediction" className="flex items-center gap-1" data-testid="tab-prediction">
              <Percent className="h-4 w-4" />
              <span>Prediction</span>
            </TabsTrigger>
            <TabsTrigger value="odds" className="flex items-center gap-1" data-testid="tab-odds">
              <Target className="h-4 w-4" />
              <span>Odds</span>
            </TabsTrigger>
          </TabsList>
          
          <TabsContent value="confidence" className="space-y-4 mt-0">
            <ConfidenceRatingSystem 
              teamA={team1}
              teamB={team2}
              playersA={team1Players}
              playersB={team2Players}
              predictionResult={predictionMutation.data ? {
                factors: predictionMutation.data.factors,
                team1MatchHistory: undefined,
                team2MatchHistory: undefined
              } : undefined}
            />
          </TabsContent>
          
          <TabsContent value="prediction" className="space-y-4 mt-0">
            <Card className="border-blue-900/30 glassmorphism">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Percent className="h-5 w-5 text-blue-400" />
                  {seriesPredictionMutation.data ? 'Series Prediction' : 'Match Prediction'}
                </CardTitle>
                <CardDescription>
                  {seriesPredictionMutation.data 
                    ? `${seriesPredictionMutation.data.seriesFormat} prediction across ${seriesPredictionMutation.data.maps.length} map(s)` 
                    : 'Comprehensive prediction using 6-factor weighted algorithm'
                  }
                </CardDescription>
              </CardHeader>
              
              <CardContent>
                {(predictionMutation.isPending || seriesPredictionMutation.isPending) ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                  </div>
                ) : seriesPredictionMutation.data ? (
                  <div className="space-y-8">
                    {/* Series Outcome Section */}
                    <div className="space-y-4">
                      <h3 className="text-sm font-medium flex items-center gap-2">
                        <Trophy className="h-4 w-4 text-yellow-400" />
                        Series Outcome
                      </h3>
                      
                      {/* Most Likely Outcome */}
                      <div className="p-4 bg-gradient-to-br from-blue-900/30 to-purple-900/30 rounded-lg border border-blue-500/30">
                        <div className="text-xs text-gray-400 mb-2">Most Likely Outcome</div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Award className="h-8 w-8 text-yellow-400" />
                            <div>
                              <div className="text-lg font-bold">{seriesPredictionMutation.data.mostLikelyOutcome.teamName}</div>
                              <div className="text-sm text-gray-400">wins {seriesPredictionMutation.data.mostLikelyOutcome.outcome}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-3xl font-bold text-blue-400">
                              {convertProbabilityToDecimalOdds(seriesPredictionMutation.data.mostLikelyOutcome.probability)}
                            </div>
                            <div className="text-sm text-gray-400">
                              ({seriesPredictionMutation.data.mostLikelyOutcome.probability.toFixed(1)}%)
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* All Scenarios */}
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-gray-400 mb-2">All Scenarios</div>
                        {seriesPredictionMutation.data.scenarios.map((scenario, i) => {
                          const isTeam1 = scenario.teamName === seriesPredictionMutation.data.team1Name;
                          return (
                            <div key={i} className="flex items-center gap-2">
                              <div className={`flex-1 p-2 rounded-lg ${isTeam1 ? 'bg-blue-900/20' : 'bg-purple-900/20'}`}>
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className={`h-6 w-6 rounded-full flex items-center justify-center text-xs ${isTeam1 ? 'bg-blue-900/40' : 'bg-purple-900/40'}`}>
                                      {scenario.teamName.substring(0, 2)}
                                    </div>
                                    <span className="text-sm font-medium">{scenario.teamName} wins {scenario.outcome}</span>
                                  </div>
                                  <span className={`text-sm font-bold ${isTeam1 ? 'text-blue-400' : 'text-purple-400'}`}>
                                    {convertProbabilityToDecimalOdds(scenario.probability)} <span className="text-gray-400 font-normal">({scenario.probability.toFixed(1)}%)</span>
                                  </span>
                                </div>
                              </div>
                              <Progress value={scenario.probability} className="w-20 h-2" />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Per-Map Breakdown */}
                    <div className="space-y-3">
                      <h3 className="text-sm font-medium flex items-center gap-2">
                        <Map className="h-4 w-4 text-blue-400" />
                        Per-Map Breakdown
                      </h3>
                      {seriesPredictionMutation.data.mapPredictions.map((mapPred, idx) => (
                        <Card key={idx} className="border-gray-700 bg-gray-900/40">
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base capitalize">{mapPred.mapName.replace('de_', '')}</CardTitle>
                              <Badge variant="outline" className={`${
                                mapPred.confidence === 'high' ? 'bg-green-900/40 text-green-300 border-green-500/50' :
                                mapPred.confidence === 'medium' ? 'bg-yellow-900/40 text-yellow-300 border-yellow-500/50' :
                                'bg-gray-800 text-gray-400 border-gray-600'
                              }`}>
                                {mapPred.confidence} confidence
                              </Badge>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            {/* Win Probabilities with Odds */}
                            <div className="grid grid-cols-5 gap-2 items-center">
                              <div className="col-span-2 text-center">
                                <div className="flex items-center justify-center gap-2 mb-1">
                                  <LazyTeamLogo teamName={team1.name} size="sm" />
                                  <span className="font-medium text-sm">{team1.name}</span>
                                </div>
                                <div className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent">
                                  {convertProbabilityToDecimalOdds(mapPred.team1Probability)}
                                </div>
                                <div className="text-sm text-gray-400">
                                  ({mapPred.team1Probability.toFixed(1)}%)
                                </div>
                              </div>
                              <div className="flex flex-col items-center justify-center">
                                <div className="text-lg font-bold">VS</div>
                              </div>
                              <div className="col-span-2 text-center">
                                <div className="flex items-center justify-center gap-2 mb-1">
                                  <LazyTeamLogo teamName={team2.name} size="sm" />
                                  <span className="font-medium text-sm">{team2.name}</span>
                                </div>
                                <div className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-purple-600 bg-clip-text text-transparent">
                                  {convertProbabilityToDecimalOdds(mapPred.team2Probability)}
                                </div>
                                <div className="text-sm text-gray-400">
                                  ({mapPred.team2Probability.toFixed(1)}%)
                                </div>
                              </div>
                            </div>

                            {/* Insights */}
                            {mapPred.insights && mapPred.insights.length > 0 && (
                              <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-3">
                                <h4 className="text-xs font-medium mb-2 flex items-center gap-2">
                                  <TrendingUp className="h-3 w-3 text-blue-400" />
                                  Key Insights
                                </h4>
                                <ul className="space-y-1">
                                  {mapPred.insights.map((insight, i) => (
                                    <li key={i} className="text-xs text-gray-300 flex items-start gap-2">
                                      <span className="text-blue-400 mt-0.5">•</span>
                                      <span>{insight}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* Factor Breakdown */}
                            <div>
                              <h4 className="text-xs font-medium mb-2">Factor Breakdown</h4>
                              <div className="space-y-2">
                                {mapPred.factors && Object.entries(mapPred.factors).map(([key, value]) => {
                                  const factorName = key === 'mapSpecific' ? 'Map Analysis' :
                                                   key === 'headToHead' ? 'Head-to-Head' :
                                                   key === 'basePrediction' ? 'Base Prediction' :
                                                   key.charAt(0).toUpperCase() + key.slice(1);
                                  const team1Score = value.team1Score;
                                  const team2Score = value.team2Score;
                                  const weight = value.weight;
                                  
                                  const team1Contribution = team1Score * weight * 0.48 * 100;
                                  const team2Contribution = team2Score * weight * 0.48 * 100;
                                  
                                  const total = Math.abs(team1Score) + Math.abs(team2Score);
                                  const team1Pct = total > 0 ? (Math.abs(team1Score) / total) * 100 : 50;
                                  
                                  return (
                                    <div key={key} className="space-y-1">
                                      <div className="flex justify-between text-xs">
                                        <span className="font-medium">{factorName} ({(weight * 100).toFixed(0)}% weight)</span>
                                        <div className="flex items-center gap-2">
                                          <span className={team1Contribution > 0 ? 'text-blue-400 font-medium' : 'text-blue-300'}>
                                            {team1Contribution > 0 ? '+' : ''}{team1Contribution.toFixed(1)}%
                                          </span>
                                          <span className="text-gray-500 text-xs">vs</span>
                                          <span className={team2Contribution > 0 ? 'text-purple-400 font-medium' : 'text-purple-300'}>
                                            {team2Contribution > 0 ? '+' : ''}{team2Contribution.toFixed(1)}%
                                          </span>
                                        </div>
                                      </div>
                                      <div className="h-1 w-full bg-gray-800 rounded-full overflow-hidden">
                                        <div 
                                          className="h-full bg-gradient-to-r from-blue-500 to-blue-400" 
                                          style={{ width: `${team1Pct}%` }}
                                        ></div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>

                    {/* Series-Level Insights */}
                    {seriesPredictionMutation.data.insights && seriesPredictionMutation.data.insights.length > 0 && (
                      <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4">
                        <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
                          <TrendingUp className="h-4 w-4 text-blue-400" />
                          Series Insights
                        </h3>
                        <ul className="space-y-1">
                          {seriesPredictionMutation.data.insights.map((insight, i) => (
                            <li key={i} className="text-sm text-gray-300 flex items-start gap-2">
                              <span className="text-blue-400 mt-0.5">•</span>
                              <span>{insight}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : predictionMutation.data ? (
                  <div className="space-y-8">
                    {/* Prediction Display */}
                    <div className="grid grid-cols-5 gap-2 items-center" data-testid="prediction-results">
                      {/* Team 1 */}
                      <div className="col-span-2 text-center">
                        <div className="h-16 w-16 rounded-full bg-blue-900/40 flex items-center justify-center mx-auto overflow-hidden">
                          <LazyTeamLogo teamName={team1.name} size="lg" className="h-14 w-14" />
                        </div>
                        <div className="mt-2 font-medium" data-testid="prediction-team1-name">{team1.name}</div>
                        <div className="text-2xl font-bold mt-1 bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent" data-testid="prediction-team1-probability">
                          {convertProbabilityToDecimalOdds(predictionMutation.data.team1WinProbability)}
                        </div>
                        <div className="text-sm text-gray-400">
                          ({predictionMutation.data.team1WinProbability.toFixed(1)}%)
                        </div>
                      </div>
                      
                      {/* VS */}
                      <div className="flex flex-col items-center justify-center">
                        <div className="text-xl font-bold">VS</div>
                        <div className="h-0.5 w-16 bg-gray-700 my-2"></div>
                        <div className="text-xs text-gray-400">{selectedMap || "All Maps"}</div>
                        <div className={`text-xs mt-1 px-2 py-0.5 rounded-full ${
                          predictionMutation.data.confidence === 'high' ? 'bg-green-900/40 text-green-300' :
                          predictionMutation.data.confidence === 'medium' ? 'bg-yellow-900/40 text-yellow-300' :
                          'bg-gray-800 text-gray-400'
                        }`} data-testid="prediction-confidence">
                          {predictionMutation.data.confidence}
                        </div>
                      </div>
                      
                      {/* Team 2 */}
                      <div className="col-span-2 text-center">
                        <div className="h-16 w-16 rounded-full bg-blue-900/40 flex items-center justify-center mx-auto overflow-hidden">
                          <LazyTeamLogo teamName={team2.name} size="lg" className="h-14 w-14" />
                        </div>
                        <div className="mt-2 font-medium" data-testid="prediction-team2-name">{team2.name}</div>
                        <div className="text-2xl font-bold mt-1 bg-gradient-to-r from-purple-400 to-purple-600 bg-clip-text text-transparent" data-testid="prediction-team2-probability">
                          {convertProbabilityToDecimalOdds(predictionMutation.data.team2WinProbability)}
                        </div>
                        <div className="text-sm text-gray-400">
                          ({predictionMutation.data.team2WinProbability.toFixed(1)}%)
                        </div>
                      </div>
                    </div>
                    
                    {/* Insights */}
                    {predictionMutation.data.insights && predictionMutation.data.insights.length > 0 && (
                      <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4">
                        <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
                          <TrendingUp className="h-4 w-4 text-blue-400" />
                          Key Insights
                        </h3>
                        <ul className="space-y-1">
                          {predictionMutation.data.insights.map((insight, i) => (
                            <li key={i} className="text-sm text-gray-300 flex items-start gap-2">
                              <span className="text-blue-400 mt-0.5">•</span>
                              <span>{insight}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    
                    {/* Prediction Factors */}
                    <div data-testid="prediction-factors-breakdown">
                      <h3 className="text-sm font-medium mb-3">Prediction Factor Breakdown</h3>
                      <div className="space-y-3">
                        {predictionMutation.data.factors && Object.entries(predictionMutation.data.factors).map(([key, value]) => {
                          const factorName = key === 'mapSpecific' ? 'Map Analysis' :
                                           key === 'headToHead' ? 'Head-to-Head' :
                                           key === 'basePrediction' ? 'BasePrediction' :
                                           key.charAt(0).toUpperCase() + key.slice(1);
                          const team1Score = value.team1Score;
                          const team2Score = value.team2Score;
                          const weight = value.weight;
                          
                          // Calculate weighted contribution to final probability (in percentage points)
                          // Score is on -1 to 1 scale, weight is the factor importance
                          // Contribution = score * weight * probability_multiplier (0.48)
                          const team1Contribution = team1Score * weight * 0.48 * 100; // Convert to percentage points
                          const team2Contribution = team2Score * weight * 0.48 * 100;
                          
                          // For visualization bar: show which team is favored
                          const total = Math.abs(team1Score) + Math.abs(team2Score);
                          const team1Pct = total > 0 ? (Math.abs(team1Score) / total) * 100 : 50;
                          
                          return (
                            <div key={key} className="space-y-1" data-testid={`factor-${key}`}>
                              <div className="flex justify-between text-xs">
                                <span className="font-medium" data-testid={`factor-${key}-name`}>{factorName} ({(weight * 100).toFixed(0)}% weight)</span>
                                <div className="flex items-center gap-2">
                                  <span className={team1Contribution > 0 ? 'text-blue-400 font-medium' : 'text-blue-300'} data-testid={`factor-${key}-team1-contribution`}>
                                    {team1Contribution > 0 ? '+' : ''}{team1Contribution.toFixed(1)}%
                                  </span>
                                  <span className="text-gray-500">vs</span>
                                  <span className={team2Contribution > 0 ? 'text-purple-400 font-medium' : 'text-purple-300'} data-testid={`factor-${key}-team2-contribution`}>
                                    {team2Contribution > 0 ? '+' : ''}{team2Contribution.toFixed(1)}%
                                  </span>
                                </div>
                              </div>
                              <div className="h-1.5 w-full bg-gray-800 rounded-full overflow-hidden">
                                <div 
                                  className="h-full bg-gradient-to-r from-blue-500 to-blue-400" 
                                  style={{ width: `${team1Pct}%` }}
                                ></div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-400">
                    Select two teams to see prediction
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="odds" className="space-y-4 mt-0">
            <Card className="border-blue-900/30 glassmorphism">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Target className="h-5 w-5 text-blue-400" />
                  {seriesPredictionMutation.data ? 'Series Odds' : 'Match Odds'}
                </CardTitle>
                <CardDescription>
                  {seriesPredictionMutation.data 
                    ? `Decimal odds for ${seriesPredictionMutation.data.seriesFormat} across ${seriesPredictionMutation.data.maps.length} map(s)` 
                    : 'Betting odds in decimal format (e.g., 1.67 = 60% probability)'
                  }
                </CardDescription>
              </CardHeader>
              
              <CardContent>
                {(predictionMutation.isPending || seriesPredictionMutation.isPending) ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                  </div>
                ) : seriesPredictionMutation.data ? (
                  <div className="space-y-8">
                    {/* Series Outcome Section */}
                    <div className="space-y-4">
                      <h3 className="text-sm font-medium flex items-center gap-2">
                        <Trophy className="h-4 w-4 text-yellow-400" />
                        Series Outcome
                      </h3>
                      
                      {/* Most Likely Outcome */}
                      <div className="p-4 bg-gradient-to-br from-blue-900/30 to-purple-900/30 rounded-lg border border-blue-500/30">
                        <div className="text-xs text-gray-400 mb-2">Most Likely Outcome</div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Award className="h-8 w-8 text-yellow-400" />
                            <div>
                              <div className="text-lg font-bold">{seriesPredictionMutation.data.mostLikelyOutcome.teamName}</div>
                              <div className="text-sm text-gray-400">wins {seriesPredictionMutation.data.mostLikelyOutcome.outcome}</div>
                            </div>
                          </div>
                          <div className="text-3xl font-bold text-blue-400" data-testid="odds-most-likely-value">
                            {convertProbabilityToDecimalOdds(seriesPredictionMutation.data.mostLikelyOutcome.probability)}
                          </div>
                        </div>
                      </div>

                      {/* All Scenarios */}
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-gray-400 mb-2">All Scenarios (Decimal Odds)</div>
                        {seriesPredictionMutation.data.scenarios.map((scenario, i) => {
                          const isTeam1 = scenario.teamName === seriesPredictionMutation.data.team1Name;
                          return (
                            <div key={i} className="flex items-center gap-2">
                              <div className={`flex-1 p-2 rounded-lg ${isTeam1 ? 'bg-blue-900/20' : 'bg-purple-900/20'}`}>
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className={`h-6 w-6 rounded-full flex items-center justify-center text-xs ${isTeam1 ? 'bg-blue-900/40' : 'bg-purple-900/40'}`}>
                                      {scenario.teamName.substring(0, 2)}
                                    </div>
                                    <span className="text-sm font-medium">{scenario.teamName} wins {scenario.outcome}</span>
                                  </div>
                                  <span className={`text-sm font-bold ${isTeam1 ? 'text-blue-400' : 'text-purple-400'}`} data-testid={`odds-scenario-${i}`}>
                                    {convertProbabilityToDecimalOdds(scenario.probability)}
                                  </span>
                                </div>
                              </div>
                              <Progress value={scenario.probability} className="w-20 h-2" />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Per-Map Breakdown */}
                    <div className="space-y-3">
                      <h3 className="text-sm font-medium flex items-center gap-2">
                        <Map className="h-4 w-4 text-blue-400" />
                        Per-Map Odds
                      </h3>
                      {seriesPredictionMutation.data.mapPredictions.map((mapPred, idx) => (
                        <Card key={idx} className="border-gray-700 bg-gray-900/40">
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base capitalize">{mapPred.mapName.replace('de_', '')}</CardTitle>
                              <Badge variant="outline" className={`${
                                mapPred.confidence === 'high' ? 'bg-green-900/40 text-green-300 border-green-500/50' :
                                mapPred.confidence === 'medium' ? 'bg-yellow-900/40 text-yellow-300 border-yellow-500/50' :
                                'bg-gray-800 text-gray-400 border-gray-600'
                              }`}>
                                {mapPred.confidence} confidence
                              </Badge>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            {/* Win Odds */}
                            <div className="grid grid-cols-5 gap-2 items-center">
                              <div className="col-span-2 text-center">
                                <div className="font-medium text-sm">{team1.name}</div>
                                <div className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent" data-testid={`odds-map-${idx}-team1`}>
                                  {convertProbabilityToDecimalOdds(mapPred.team1Probability)}
                                </div>
                              </div>
                              <div className="flex flex-col items-center justify-center">
                                <div className="text-lg font-bold">VS</div>
                              </div>
                              <div className="col-span-2 text-center">
                                <div className="font-medium text-sm">{team2.name}</div>
                                <div className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-purple-600 bg-clip-text text-transparent" data-testid={`odds-map-${idx}-team2`}>
                                  {convertProbabilityToDecimalOdds(mapPred.team2Probability)}
                                </div>
                              </div>
                            </div>

                            {/* Insights */}
                            {mapPred.insights && mapPred.insights.length > 0 && (
                              <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-3">
                                <h4 className="text-xs font-medium mb-2 flex items-center gap-2">
                                  <TrendingUp className="h-3 w-3 text-blue-400" />
                                  Key Insights
                                </h4>
                                <ul className="space-y-1">
                                  {mapPred.insights.map((insight, i) => (
                                    <li key={i} className="text-xs text-gray-300 flex items-start gap-2">
                                      <span className="text-blue-400 mt-0.5">•</span>
                                      <span>{insight}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* Factor Breakdown */}
                            <div>
                              <h4 className="text-xs font-medium mb-2">Factor Breakdown</h4>
                              <div className="space-y-2">
                                {mapPred.factors && Object.entries(mapPred.factors).map(([key, value]) => {
                                  const factorName = key === 'mapSpecific' ? 'Map Analysis' :
                                                   key === 'headToHead' ? 'Head-to-Head' :
                                                   key === 'basePrediction' ? 'Base Prediction' :
                                                   key.charAt(0).toUpperCase() + key.slice(1);
                                  const team1Score = value.team1Score;
                                  const team2Score = value.team2Score;
                                  const weight = value.weight;
                                  
                                  const team1Contribution = team1Score * weight * 0.48 * 100;
                                  const team2Contribution = team2Score * weight * 0.48 * 100;
                                  
                                  const total = Math.abs(team1Score) + Math.abs(team2Score);
                                  const team1Pct = total > 0 ? (Math.abs(team1Score) / total) * 100 : 50;
                                  
                                  return (
                                    <div key={key} className="space-y-1">
                                      <div className="flex justify-between text-xs">
                                        <span className="font-medium">{factorName} ({(weight * 100).toFixed(0)}% weight)</span>
                                        <div className="flex items-center gap-2">
                                          <span className={team1Contribution > 0 ? 'text-blue-400 font-medium' : 'text-blue-300'}>
                                            {team1Contribution > 0 ? '+' : ''}{team1Contribution.toFixed(1)}%
                                          </span>
                                          <span className="text-gray-500 text-xs">vs</span>
                                          <span className={team2Contribution > 0 ? 'text-purple-400 font-medium' : 'text-purple-300'}>
                                            {team2Contribution > 0 ? '+' : ''}{team2Contribution.toFixed(1)}%
                                          </span>
                                        </div>
                                      </div>
                                      <div className="h-1 w-full bg-gray-800 rounded-full overflow-hidden">
                                        <div 
                                          className="h-full bg-gradient-to-r from-blue-500 to-blue-400" 
                                          style={{ width: `${team1Pct}%` }}
                                        ></div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>

                    {/* Series-Level Insights */}
                    {seriesPredictionMutation.data.insights && seriesPredictionMutation.data.insights.length > 0 && (
                      <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4">
                        <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
                          <TrendingUp className="h-4 w-4 text-blue-400" />
                          Series Insights
                        </h3>
                        <ul className="space-y-1">
                          {seriesPredictionMutation.data.insights.map((insight, i) => (
                            <li key={i} className="text-sm text-gray-300 flex items-start gap-2">
                              <span className="text-blue-400 mt-0.5">•</span>
                              <span>{insight}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : predictionMutation.data ? (
                  <div className="space-y-8">
                    {/* Odds Display */}
                    <div className="grid grid-cols-5 gap-2 items-center" data-testid="odds-results">
                      {/* Team 1 */}
                      <div className="col-span-2 text-center">
                        <div className="h-16 w-16 rounded-full bg-blue-900/40 flex items-center justify-center mx-auto overflow-hidden">
                          <LazyTeamLogo teamName={team1.name} size="lg" className="h-14 w-14" />
                        </div>
                        <div className="mt-2 font-medium" data-testid="odds-team1-name">{team1.name}</div>
                        <div className="text-2xl font-bold mt-1 bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent" data-testid="odds-team1-value">
                          {convertProbabilityToDecimalOdds(predictionMutation.data.team1WinProbability)}
                        </div>
                      </div>
                      
                      {/* VS */}
                      <div className="flex flex-col items-center justify-center">
                        <div className="text-xl font-bold">VS</div>
                        <div className="h-0.5 w-16 bg-gray-700 my-2"></div>
                        <div className="text-xs text-gray-400">{selectedMap || "All Maps"}</div>
                        <div className={`text-xs mt-1 px-2 py-0.5 rounded-full ${
                          predictionMutation.data.confidence === 'high' ? 'bg-green-900/40 text-green-300' :
                          predictionMutation.data.confidence === 'medium' ? 'bg-yellow-900/40 text-yellow-300' :
                          'bg-gray-800 text-gray-400'
                        }`} data-testid="odds-confidence">
                          {predictionMutation.data.confidence}
                        </div>
                      </div>
                      
                      {/* Team 2 */}
                      <div className="col-span-2 text-center">
                        <div className="h-16 w-16 rounded-full bg-blue-900/40 flex items-center justify-center mx-auto overflow-hidden">
                          <LazyTeamLogo teamName={team2.name} size="lg" className="h-14 w-14" />
                        </div>
                        <div className="mt-2 font-medium" data-testid="odds-team2-name">{team2.name}</div>
                        <div className="text-2xl font-bold mt-1 bg-gradient-to-r from-purple-400 to-purple-600 bg-clip-text text-transparent" data-testid="odds-team2-value">
                          {convertProbabilityToDecimalOdds(predictionMutation.data.team2WinProbability)}
                        </div>
                      </div>
                    </div>
                    
                    {/* Insights */}
                    {predictionMutation.data.insights && predictionMutation.data.insights.length > 0 && (
                      <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4">
                        <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
                          <TrendingUp className="h-4 w-4 text-blue-400" />
                          Key Insights
                        </h3>
                        <ul className="space-y-1">
                          {predictionMutation.data.insights.map((insight, i) => (
                            <li key={i} className="text-sm text-gray-300 flex items-start gap-2">
                              <span className="text-blue-400 mt-0.5">•</span>
                              <span>{insight}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    
                    {/* Prediction Factors */}
                    <div data-testid="odds-factors-breakdown">
                      <h3 className="text-sm font-medium mb-3">Prediction Factor Breakdown</h3>
                      <div className="space-y-3">
                        {predictionMutation.data.factors && Object.entries(predictionMutation.data.factors).map(([key, value]) => {
                          const factorName = key === 'mapSpecific' ? 'Map Analysis' :
                                           key === 'headToHead' ? 'Head-to-Head' :
                                           key === 'basePrediction' ? 'BasePrediction' :
                                           key.charAt(0).toUpperCase() + key.slice(1);
                          const team1Score = value.team1Score;
                          const team2Score = value.team2Score;
                          const weight = value.weight;
                          
                          const team1Contribution = team1Score * weight * 0.48 * 100;
                          const team2Contribution = team2Score * weight * 0.48 * 100;
                          
                          const total = Math.abs(team1Score) + Math.abs(team2Score);
                          const team1Pct = total > 0 ? (Math.abs(team1Score) / total) * 100 : 50;
                          
                          return (
                            <div key={key} className="space-y-1" data-testid={`odds-factor-${key}`}>
                              <div className="flex justify-between text-xs">
                                <span className="font-medium" data-testid={`odds-factor-${key}-name`}>{factorName} ({(weight * 100).toFixed(0)}% weight)</span>
                                <div className="flex items-center gap-2">
                                  <span className={team1Contribution > 0 ? 'text-blue-400 font-medium' : 'text-blue-300'} data-testid={`odds-factor-${key}-team1-contribution`}>
                                    {team1Contribution > 0 ? '+' : ''}{team1Contribution.toFixed(1)}%
                                  </span>
                                  <span className="text-gray-500">vs</span>
                                  <span className={team2Contribution > 0 ? 'text-purple-400 font-medium' : 'text-purple-300'} data-testid={`odds-factor-${key}-team2-contribution`}>
                                    {team2Contribution > 0 ? '+' : ''}{team2Contribution.toFixed(1)}%
                                  </span>
                                </div>
                              </div>
                              <div className="h-1.5 w-full bg-gray-800 rounded-full overflow-hidden">
                                <div 
                                  className="h-full bg-gradient-to-r from-blue-500 to-blue-400" 
                                  style={{ width: `${team1Pct}%` }}
                                ></div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-400">
                    Select two teams to see odds
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        
        {/* Log Prediction Button - Visible on all tabs when prediction exists */}
        {(predictionMutation.data || seriesPredictionMutation.data) && (
          <Card className="border-green-900/30 bg-gradient-to-r from-green-900/10 to-blue-900/10">
            <CardContent className="pt-4 pb-4">
              <Button
                onClick={() => {
                  if (team1 && team2) {
                    // Use series prediction if available, otherwise single map prediction
                    const predData = seriesPredictionMutation.data || predictionMutation.data;
                    if (!predData) return;
                    
                    let team1Prob: number;
                    let team2Prob: number;
                    
                    if (seriesPredictionMutation.data) {
                      // For series, use the most likely outcome probability
                      const isTeam1Winner = seriesPredictionMutation.data.mostLikelyOutcome.teamName === team1.name;
                      team1Prob = isTeam1Winner 
                        ? seriesPredictionMutation.data.mostLikelyOutcome.probability / 100
                        : (100 - seriesPredictionMutation.data.mostLikelyOutcome.probability) / 100;
                      team2Prob = 1 - team1Prob;
                    } else if (predictionMutation.data) {
                      team1Prob = predictionMutation.data.team1WinProbability / 100;
                      team2Prob = predictionMutation.data.team2WinProbability / 100;
                    } else {
                      return;
                    }
                    
                    logPredictionMutation.mutate({
                      team1Name: team1.name,
                      team2Name: team2.name,
                      formulaTeam1Prob: team1Prob,
                      formulaTeam2Prob: team2Prob,
                      shapedTeam1Prob: team1Prob,
                      shapedTeam2Prob: team2Prob,
                      seriesFormat: seriesFormat,
                      mapName: selectedMap || undefined,
                    });
                  }
                }}
                disabled={predictionLogged || logPredictionMutation.isPending}
                variant={predictionLogged ? "secondary" : "default"}
                className="w-full"
                data-testid="button-log-prediction"
              >
                {predictionLogged ? (
                  <>
                    <Check className="h-4 w-4 mr-2" />
                    Prediction Logged
                  </>
                ) : logPredictionMutation.isPending ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                    Logging...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Log Prediction for Tracking
                  </>
                )}
              </Button>
              <p className="text-xs text-gray-500 mt-2 text-center">
                Logged predictions can be verified after the match to track accuracy
              </p>
            </CardContent>
          </Card>
        )}
        </>
      )}
      
      {/* Likely Maps Prediction (Veto Analysis) */}
      {team1 && team2 && likelyMapsData && (
        <Card className="border-cyan-900/30">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Eye className="h-4 w-4 text-cyan-400" />
              Likely Maps
            </CardTitle>
            <CardDescription className="text-xs">
              Strategic veto prediction based on map pools and head-to-head history
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingLikelyMaps ? (
              <div className="flex items-center justify-center py-4">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-cyan-500"></div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Likely Picks Row */}
                <div className="grid grid-cols-3 gap-3">
                  {/* Team 1 Pick */}
                  <div className="p-3 bg-blue-900/20 rounded-lg border border-blue-500/30">
                    <div className="text-xs text-gray-400 mb-1">{team1.name}'s Pick</div>
                    <div className="font-medium capitalize text-blue-400">
                      {likelyMapsData.team1LikelyPick?.mapName?.replace('de_', '') || 'Unknown'}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      {likelyMapsData.team1LikelyPick?.team1WinRate?.toFixed(1) || 0}% WR ({likelyMapsData.team1LikelyPick?.team1GamesPlayed || 0} games)
                    </div>
                  </div>
                  
                  {/* Decider */}
                  <div className="p-3 bg-gray-800/50 rounded-lg border border-gray-600/30">
                    <div className="text-xs text-gray-400 mb-1">Decider</div>
                    <div className="font-medium capitalize text-gray-300">
                      {likelyMapsData.likelyDecider?.mapName?.replace('de_', '') || 'Unknown'}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      {Math.abs((likelyMapsData.likelyDecider?.team1WinRate || 50) - (likelyMapsData.likelyDecider?.team2WinRate || 50)).toFixed(1)}% WR gap
                    </div>
                  </div>
                  
                  {/* Team 2 Pick */}
                  <div className="p-3 bg-purple-900/20 rounded-lg border border-purple-500/30">
                    <div className="text-xs text-gray-400 mb-1">{team2.name}'s Pick</div>
                    <div className="font-medium capitalize text-purple-400">
                      {likelyMapsData.team2LikelyPick?.mapName?.replace('de_', '') || 'Unknown'}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      {likelyMapsData.team2LikelyPick?.team2WinRate?.toFixed(1) || 0}% WR ({likelyMapsData.team2LikelyPick?.team2GamesPlayed || 0} games)
                    </div>
                  </div>
                </div>
                
                {/* Likely Bans */}
                {likelyMapsData.likelyBans && likelyMapsData.likelyBans.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-red-400">Likely Bans:</span>
                    {likelyMapsData.likelyBans.slice(0, 4).map((map, i) => (
                      <Badge 
                        key={i} 
                        variant="outline" 
                        className="text-xs bg-red-900/20 border-red-500/30 text-red-300 capitalize"
                        data-testid={`likely-ban-${i}`}
                      >
                        {map.replace('de_', '')}
                      </Badge>
                    ))}
                  </div>
                )}
                
                {/* H2H Map Insight (if available) */}
                {likelyMapsData.h2hMapBreakdown && likelyMapsData.h2hMapBreakdown.length > 0 && (
                  <div className="text-xs text-gray-500 pt-2 border-t border-gray-700/50">
                    <span className="text-gray-400">H2H context:</span> {likelyMapsData.h2hMapBreakdown.length} maps with direct matchup history
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
      
      {/* 4. Series Prediction Configuration */}
      {team1 && team2 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Box className="h-5 w-5 text-primary" />
              Series Prediction
            </CardTitle>
            <CardDescription>
              Configure match format and map order
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {/* Series Format Selector */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Series Format</label>
                <Select 
                  value={seriesFormat} 
                  onValueChange={(value) => setSeriesFormat(value as 'BO1' | 'BO3' | 'BO5')}
                >
                  <SelectTrigger data-testid="select-series-format">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BO1">Best of 1 (BO1)</SelectItem>
                    <SelectItem value="BO3">Best of 3 (BO3)</SelectItem>
                    <SelectItem value="BO5">Best of 5 (BO5)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Map Order Selectors */}
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Map Order {seriesFormat !== 'BO1' && `(${seriesMaps.length} maps)`}
                </label>
                <div className="space-y-2">
                  {seriesMaps.map((map, index) => (
                    <Select 
                      key={index}
                      value={map} 
                      onValueChange={(value) => {
                        const newMaps = [...seriesMaps];
                        newMaps[index] = value;
                        setSeriesMaps(newMaps);
                      }}
                    >
                      <SelectTrigger data-testid={`select-map-${index + 1}`}>
                        <SelectValue placeholder={`Map ${index + 1}`} />
                      </SelectTrigger>
                      <SelectContent>
                        {availableMaps.map((mapName) => {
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
                  ))}
                </div>
              </div>
              
              <div className="p-3 bg-gray-800/30 rounded-lg">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <LazyTeamLogo teamName={team1.name} size="sm" />
                    <span className="text-xs font-medium">{team1.name}</span>
                  </div>
                  <span className="text-xs font-medium">vs</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium">{team2.name}</span>
                    <LazyTeamLogo teamName={team2.name} size="sm" />
                  </div>
                </div>
                
                <div className="text-center text-xs text-gray-400">
                  {seriesFormat === 'BO1' ? 'Single map prediction' : `${seriesFormat} series with ${seriesMaps.length} maps`}
                </div>
              </div>
              
              <Button 
                className="w-full" 
                variant="secondary"
                onClick={() => {
                  if (team1 && team2 && seriesMaps.every(m => m !== '')) {
                    seriesPredictionMutation.mutate({
                      team1Name: team1.name,
                      team2Name: team2.name,
                      seriesFormat,
                      maps: seriesMaps
                    });
                    setShowSeriesResult(true);
                  }
                }}
                disabled={!team1 || !team2 || seriesMaps.some(m => m === '') || seriesPredictionMutation.isPending}
                data-testid="button-run-series-prediction"
              >
                <AlignCenter className="h-4 w-4 mr-2" />
                {seriesPredictionMutation.isPending ? 'Analyzing...' : `Run ${seriesFormat} Prediction`}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      
      {/* 5. Series Outcome Section */}
      {showSeriesResult && seriesPredictionMutation.data && (
        <div ref={seriesOutcomeRef}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-yellow-400" />
                Series Outcome
              </CardTitle>
              <CardDescription>
                {seriesPredictionMutation.data.seriesFormat} prediction across {seriesPredictionMutation.data.maps.length} map(s)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Most Likely Outcome */}
                <div className="p-4 bg-gradient-to-br from-blue-900/30 to-purple-900/30 rounded-lg border border-blue-500/30">
                  <div className="text-xs text-gray-400 mb-2">Most Likely Outcome</div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Award className="h-8 w-8 text-yellow-400" />
                      <div>
                        <div className="text-lg font-bold">{seriesPredictionMutation.data.mostLikelyOutcome.teamName}</div>
                        <div className="text-sm text-gray-400">wins {seriesPredictionMutation.data.mostLikelyOutcome.outcome}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-3xl font-bold text-blue-400">
                        {convertProbabilityToDecimalOdds(seriesPredictionMutation.data.mostLikelyOutcome.probability)}
                      </div>
                      <div className="text-sm text-gray-400">
                        ({seriesPredictionMutation.data.mostLikelyOutcome.probability.toFixed(1)}%)
                      </div>
                    </div>
                  </div>
                </div>

                {/* All Scenarios */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-gray-400 mb-2">All Scenarios</div>
                  {seriesPredictionMutation.data.scenarios.map((scenario, i) => {
                    const isTeam1 = scenario.teamName === seriesPredictionMutation.data.team1Name;
                    return (
                      <div key={i} className="flex items-center gap-2">
                        <div className={`flex-1 p-2 rounded-lg ${isTeam1 ? 'bg-blue-900/20' : 'bg-gray-800/30'}`}>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className={`h-6 w-6 rounded-full flex items-center justify-center text-xs ${isTeam1 ? 'bg-blue-900/40' : 'bg-gray-700'}`}>
                                {scenario.teamName.substring(0, 2)}
                              </div>
                              <span className="text-sm font-medium">{scenario.teamName}</span>
                              <Badge variant="outline" className="text-xs">{scenario.outcome}</Badge>
                            </div>
                            <span className="text-sm font-bold">{convertProbabilityToDecimalOdds(scenario.probability)} ({scenario.probability.toFixed(1)}%)</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Map-by-Map Breakdown */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-gray-400 mb-2">Map Predictions</div>
                  {seriesPredictionMutation.data.mapPredictions.map((mapPred, i) => (
                    <div key={i} className="p-2 bg-gray-800/30 rounded-lg">
                      <div className="text-xs text-gray-400 mb-1">
                        Map {i + 1}: {mapPred.mapName.replace('de_', '').charAt(0).toUpperCase() + mapPred.mapName.replace('de_', '').slice(1)}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span>{seriesPredictionMutation.data.team1Name}</span>
                            <span className="font-bold">{convertProbabilityToDecimalOdds(mapPred.team1Probability)} ({mapPred.team1Probability.toFixed(1)}%)</span>
                          </div>
                          <Progress value={mapPred.team1Probability} className="h-1.5" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
