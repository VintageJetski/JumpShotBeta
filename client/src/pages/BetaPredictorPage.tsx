import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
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
import { usePIVData } from "@/hooks/usePIVData";

interface TrainingStatus {
  jobId: string;
  status: 'running' | 'completed' | 'failed' | 'idle';
  progress: number;
  currentStep: string;
  error?: string;
  result?: {
    accuracy: number;
    brierScore: number;
    logLoss: number;
    rocAuc: number;
    validationSamples: number;
    trainingSamples: number;
  };
}

interface ModelInfo {
  cached: boolean;
  trainedAt?: string;
  datasetSize?: number;
  accuracy?: number;
  logLoss?: number;
  rocAuc?: number;
  brierScore?: number;
  featureCount?: number;
  eventFilter?: string;
  hyperparameters?: {
    learningRate: number;
    iterations: number;
  };
}

export default function BetaPredictorPage() {
  const [team1Id, setTeam1Id] = useState("");
  const [team2Id, setTeam2Id] = useState("");
  const [searchQuery1, setSearchQuery1] = useState("");
  const [searchQuery2, setSearchQuery2] = useState("");
  const [selectedMap, setSelectedMap] = useState("all");
  const [predictionResult, setPredictionResult] = useState<any>(null);
  const [formulaPrediction, setFormulaPrediction] = useState<any>(null);
  const [trainingStatus, setTrainingStatus] = useState<TrainingStatus | null>(null);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch model cache info
  const { data: modelInfo, refetch: refetchModelInfo } = useQuery<ModelInfo>({
    queryKey: ['/api/ml/model-info'],
    refetchInterval: trainingStatus?.status === 'completed' ? false : 5000,
  });

  const clearCacheMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/ml/clear-cache", {});
      return response.json();
    },
    onSuccess: () => {
      refetchModelInfo();
      setTrainingStatus(null);
    }
  });

  // Fetch teams
  const { data: teams = [], isLoading: isLoadingTeams } = usePIVData<TeamWithTIR[]>({
    endpoint: '/api/enhanced/teams',
    queryKeySuffix: 'with-weights',
    eventFilter: 'All Events'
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

  // ML Training Mutation
  const trainMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/ml/train", {
        eventFilter: "All Events"
      });
      return response.json();
    },
    onSuccess: (data: { jobId: string }) => {
      setCurrentJobId(data.jobId);
      setTrainingStatus({
        jobId: data.jobId,
        status: 'running',
        progress: 0,
        currentStep: 'Starting training...'
      });
    },
  });

  // Poll training status
  useEffect(() => {
    if (!currentJobId || trainingStatus?.status === 'completed' || trainingStatus?.status === 'failed') {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
      return;
    }

    const pollStatus = async () => {
      try {
        const response = await fetch(`/api/ml/training-status?jobId=${currentJobId}`);
        const data = await response.json();
        
        setTrainingStatus(data);
        
        if (data.status === 'completed' || data.status === 'failed') {
          setCurrentJobId(null);
          if (pollingIntervalRef.current) {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }
          // Refresh model info when training completes
          refetchModelInfo();
        }
      } catch (error) {
        console.error('Failed to poll training status:', error);
      }
    };

    pollStatus();
    pollingIntervalRef.current = setInterval(pollStatus, 2000);

    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, [currentJobId, trainingStatus?.status, refetchModelInfo]);

  // ML Prediction Mutation
  const predictMutation = useMutation({
    mutationFn: async () => {
      if (!selectedTeam1 || !selectedTeam2) {
        throw new Error("Both teams must be selected");
      }
      
      // Normalize map name: Add de_ prefix if not present (ML backend expects de_dust2 format)
      const normalizedMap = selectedMap === "all" ? "de_dust2" : 
                           selectedMap.startsWith("de_") ? selectedMap : `de_${selectedMap}`;
      
      console.log(`🎯 ML Prediction: ${selectedTeam1.name} vs ${selectedTeam2.name}, Map: ${selectedMap} → Normalized: ${normalizedMap}`);
      
      // Fetch both ML and Formula predictions separately with individual error handling
      let mlResult = null;
      let formulaResult = null;
      
      try {
        console.log('📡 Calling ML prediction API...');
        const mlResponse = await apiRequest("POST", "/api/ml/predict", {
          team1Name: selectedTeam1.name,
          team2Name: selectedTeam2.name,
          mapName: normalizedMap,
        });
        
        if (!mlResponse.ok) {
          const errorText = await mlResponse.text();
          console.error(`❌ ML API error (${mlResponse.status}):`, errorText);
          throw new Error(`ML prediction failed: ${mlResponse.status} - ${errorText}`);
        }
        
        mlResult = await mlResponse.json();
        console.log('✅ ML prediction result:', mlResult);
      } catch (error) {
        console.error('❌ ML prediction error:', error);
        throw error;
      }
      
      try {
        console.log('📡 Calling Formula prediction API...');
        const formulaResponse = await apiRequest("POST", "/api/match-predictor/predict", {
          team1Name: selectedTeam1.name,
          team2Name: selectedTeam2.name,
          mapName: selectedMap === "all" ? undefined : selectedMap,
        });
        
        if (!formulaResponse.ok) {
          const errorText = await formulaResponse.text();
          console.error(`❌ Formula API error (${formulaResponse.status}):`, errorText);
          throw new Error(`Formula prediction failed: ${formulaResponse.status} - ${errorText}`);
        }
        
        formulaResult = await formulaResponse.json();
        console.log('✅ Formula prediction result:', formulaResult);
      } catch (error) {
        console.error('❌ Formula prediction error:', error);
        throw error;
      }
      
      return { ml: mlResult, formula: formulaResult };
    },
    onSuccess: (data) => {
      setPredictionResult(data.ml);
      setFormulaPrediction(data.formula);
    },
    onError: (error) => {
      console.error('❌ Prediction mutation error:', error);
    },
  });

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

      {/* ML Training Section */}
      <Card className="border-purple-500/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Brain className="h-5 w-5 text-purple-500" />
            Model Training
          </CardTitle>
          <CardDescription>
            Train a new ML model on authentic match data
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Model Cache Status */}
          {modelInfo && modelInfo.cached && (
            <div className="p-4 rounded-lg bg-green-900/10 border border-green-500/30">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <span className="font-semibold text-green-400">Cached Model Available</span>
                </div>
                <Button
                  onClick={() => clearCacheMutation.mutate()}
                  disabled={clearCacheMutation.isPending}
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  data-testid="button-clear-cache"
                >
                  Clear Cache
                </Button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                <div>
                  <span className="text-gray-400">Trained:</span>
                  <div className="font-medium text-gray-200">
                    {modelInfo.trainedAt ? new Date(modelInfo.trainedAt).toLocaleDateString() : 'Unknown'}
                  </div>
                </div>
                <div>
                  <span className="text-gray-400">Dataset Size:</span>
                  <div className="font-medium text-gray-200">{modelInfo.datasetSize ?? 0} matches</div>
                </div>
                <div>
                  <span className="text-gray-400">Accuracy:</span>
                  <div className="font-medium text-green-400">
                    {((modelInfo.accuracy ?? 0) * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <span className="text-gray-400">Log Loss:</span>
                  <div className="font-medium text-blue-400">{(modelInfo.logLoss ?? 0).toFixed(3)}</div>
                </div>
              </div>
            </div>
          )}

          {!trainingStatus && (
            <div className="flex items-center justify-between p-4 rounded-lg bg-gray-800/50 border border-gray-700">
              <div className="flex-1">
                <p className="text-sm text-gray-300 mb-2">
                  {modelInfo?.cached 
                    ? 'Retrain to update the model with latest match data'
                    : 'Train a new model to get predictions based on authentic match data'}
                </p>
                <p className="text-xs text-gray-500">
                  Training typically takes 2-5 minutes depending on dataset size
                </p>
              </div>
              <Button
                onClick={() => trainMutation.mutate()}
                disabled={trainMutation.isPending}
                className="ml-4 bg-purple-600 hover:bg-purple-700"
                data-testid="button-start-training"
              >
                <Zap className="h-4 w-4 mr-2" />
                {modelInfo?.cached ? 'Force Retrain' : 'Start Training'}
              </Button>
            </div>
          )}

          {trainingStatus && trainingStatus.status === 'running' && (
            <div className="space-y-3">
              <div className="p-4 rounded-lg bg-blue-900/20 border border-blue-500/30">
                <div className="flex items-center gap-2 mb-3">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500"></div>
                  <span className="font-medium text-blue-400">Training in progress...</span>
                </div>
                <Progress value={trainingStatus.progress} className="h-2 mb-2" data-testid="progress-training" />
                <p className="text-sm text-gray-400">{trainingStatus.currentStep}</p>
                <p className="text-xs text-gray-500 mt-1">
                  Progress: {trainingStatus.progress}%
                </p>
              </div>
            </div>
          )}

          {trainingStatus && trainingStatus.status === 'completed' && (
            <div className="space-y-3">
              <div className="p-4 rounded-lg bg-green-900/20 border border-green-500/30">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle className="h-5 w-5 text-green-500" />
                  <span className="font-medium text-green-400">Training Complete!</span>
                </div>
                <p className="text-sm text-gray-300 mb-3">
                  Model trained successfully with {trainingStatus.result?.trainingSamples} training examples
                </p>
                
                {trainingStatus.result && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg bg-gray-800/50">
                      <div className="text-xs text-gray-400 mb-1">Accuracy</div>
                      <div className="text-lg font-bold text-green-400">
                        {(trainingStatus.result.accuracy * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-gray-800/50">
                      <div className="text-xs text-gray-400 mb-1">ROC-AUC</div>
                      <div className="text-lg font-bold text-blue-400">
                        {trainingStatus.result.rocAuc.toFixed(3)}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-gray-800/50">
                      <div className="text-xs text-gray-400 mb-1">Brier Score</div>
                      <div className="text-lg font-bold text-purple-400">
                        {trainingStatus.result.brierScore.toFixed(3)}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-gray-800/50">
                      <div className="text-xs text-gray-400 mb-1">Validation</div>
                      <div className="text-lg font-bold text-orange-400">
                        {trainingStatus.result.validationSamples}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <Button
                onClick={() => setTrainingStatus(null)}
                variant="outline"
                className="w-full"
                data-testid="button-train-again"
              >
                Train Again
              </Button>
            </div>
          )}

          {trainingStatus && trainingStatus.status === 'failed' && (
            <div className="space-y-3">
              <div className="p-4 rounded-lg bg-red-900/20 border border-red-500/30">
                <div className="flex items-center gap-2 mb-2">
                  <AlertCircle className="h-5 w-5 text-red-500" />
                  <span className="font-medium text-red-400">Training Failed</span>
                </div>
                <p className="text-sm text-gray-300">
                  {trainingStatus.error || 'An unknown error occurred during training'}
                </p>
              </div>
              <Button
                onClick={() => setTrainingStatus(null)}
                variant="outline"
                className="w-full"
                data-testid="button-retry-training"
              >
                Try Again
              </Button>
            </div>
          )}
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
                      t.name.toLowerCase().includes(searchQuery1.toLowerCase()) &&
                      t.id.toString() !== team2Id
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
                      t.name.toLowerCase().includes(searchQuery2.toLowerCase()) &&
                      t.id.toString() !== team1Id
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
          onClick={() => predictMutation.mutate()}
          disabled={predictMutation.isPending}
        >
          <Brain className="h-5 w-5 mr-2" />
          {predictMutation.isPending ? "Predicting..." : "Run ML Prediction"}
        </Button>
      )}

      {/* Error Display */}
      {predictMutation.isError && (
        <Card className="border-red-500/30 bg-red-900/10">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3 text-red-400">
              <AlertCircle className="h-5 w-5" />
              <span>Error: {predictMutation.error instanceof Error ? predictMutation.error.message : "Failed to generate prediction"}</span>
            </div>
          </CardContent>
        </Card>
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
              Model Detail
            </TabsTrigger>
            <TabsTrigger value="performance">
              <TrendingUp className="h-4 w-4 mr-2" />
              Model Performance
            </TabsTrigger>
          </TabsList>

          <TabsContent value="prediction" className="space-y-4">
            {!predictionResult && !predictMutation.isPending && (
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
            )}

            {predictMutation.isPending && (
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-center py-12">
                    <div className="text-center">
                      <Brain className="h-12 w-12 mx-auto mb-3 text-orange-500 animate-pulse" />
                      <p className="text-gray-300">Running ML prediction...</p>
                      <p className="text-sm text-gray-400 mt-1">Analyzing match features</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {predictionResult && (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle>ML Model Prediction</CardTitle>
                    <CardDescription>
                      Data-driven win probability from trained model
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-6">
                      {/* Win Probabilities */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="p-6 rounded-lg bg-blue-900/20 border border-blue-500/30">
                          <div className="text-sm text-gray-400 mb-2">
                            {selectedTeam1?.name}
                          </div>
                          <div className="text-4xl font-bold text-blue-400">
                            {(predictionResult.prediction.team1WinProbability * 100).toFixed(1)}%
                          </div>
                          <Progress 
                            value={predictionResult.prediction.team1WinProbability * 100} 
                            className="mt-3 h-2"
                          />
                        </div>
                        <div className="p-6 rounded-lg bg-purple-900/20 border border-purple-500/30">
                          <div className="text-sm text-gray-400 mb-2">
                            {selectedTeam2?.name}
                          </div>
                          <div className="text-4xl font-bold text-purple-400">
                            {(predictionResult.prediction.team2WinProbability * 100).toFixed(1)}%
                          </div>
                          <Progress 
                            value={predictionResult.prediction.team2WinProbability * 100} 
                            className="mt-3 h-2"
                          />
                        </div>
                      </div>

                      {/* Model Confidence */}
                      <div className="p-4 rounded-lg bg-orange-900/10 border border-orange-500/30">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Target className="h-5 w-5 text-orange-500" />
                            <span className="font-medium">Model Confidence</span>
                          </div>
                          <Badge className="bg-orange-900/40">
                            {predictionResult.prediction.confidence ? 
                              (predictionResult.prediction.confidence > 0.7 ? 'High' : 
                               predictionResult.prediction.confidence > 0.4 ? 'Medium' : 'Low') : 
                              'Medium'}
                          </Badge>
                        </div>
                        {predictionResult.modelInfo?.performance?.accuracy && (
                          <p className="text-sm text-gray-400 mt-2">
                            Model Accuracy: {(predictionResult.modelInfo.performance.accuracy * 100).toFixed(1)}%
                          </p>
                        )}
                      </div>

                      {/* Warning if prediction was clamped */}
                      {predictionResult.prediction.warning && (
                        <div className="p-4 rounded-lg bg-yellow-900/10 border border-yellow-500/30">
                          <div className="flex items-center gap-2 mb-2">
                            <AlertCircle className="h-5 w-5 text-yellow-500" />
                            <span className="font-medium text-yellow-500">Model Warning</span>
                          </div>
                          <p className="text-sm text-gray-300">
                            {predictionResult.prediction.warning}
                          </p>
                        </div>
                      )}

                      {/* Match Context */}
                      {predictionResult.mapName && (
                        <div className="text-sm text-gray-400">
                          Map: <span className="text-gray-300 font-medium">
                            {predictionResult.mapName.replace('de_', '').charAt(0).toUpperCase() + 
                             predictionResult.mapName.replace('de_', '').slice(1)}
                          </span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* ML vs Formula Comparison */}
                {formulaPrediction && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Comparison: ML vs Formula</CardTitle>
                      <CardDescription>
                        Data-driven ML model vs rule-based formula approach
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <Brain className="h-4 w-4 text-orange-500" />
                              <span className="font-medium text-orange-400">ML Model</span>
                            </div>
                            <div className="p-4 rounded-lg bg-orange-900/10 border border-orange-500/30">
                              <div className="text-sm text-gray-400 mb-1">
                                {selectedTeam1?.name}
                              </div>
                              <div className="text-2xl font-bold text-orange-400">
                                {(predictionResult.prediction.team1WinProbability * 100).toFixed(1)}%
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <BarChart3 className="h-4 w-4 text-blue-500" />
                              <span className="font-medium text-blue-400">Formula</span>
                            </div>
                            <div className="p-4 rounded-lg bg-blue-900/10 border border-blue-500/30">
                              <div className="text-sm text-gray-400 mb-1">
                                {selectedTeam1?.name}
                              </div>
                              <div className="text-2xl font-bold text-blue-400">
                                {(formulaPrediction.prediction?.team1WinProbability * 100).toFixed(1)}%
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Difference Analysis */}
                        {(() => {
                          const mlProb = predictionResult.prediction.team1WinProbability;
                          const formulaProb = formulaPrediction.prediction?.team1WinProbability || 0;
                          const diff = Math.abs(mlProb - formulaProb) * 100;
                          const agreement = diff < 10 ? 'High' : diff < 20 ? 'Medium' : 'Low';
                          
                          return (
                            <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-sm font-medium">Model Agreement</span>
                                <Badge variant={agreement === 'High' ? 'default' : agreement === 'Medium' ? 'outline' : 'destructive'}>
                                  {agreement}
                                </Badge>
                              </div>
                              <p className="text-xs text-gray-400">
                                Prediction difference: {diff.toFixed(1)}% 
                                {diff < 10 && " - Both models strongly agree"}
                                {diff >= 10 && diff < 20 && " - Models moderately agree"}
                                {diff >= 20 && " - Significant disagreement between models"}
                              </p>
                            </div>
                          );
                        })()}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="features" className="space-y-4">
            {/* Feature Categories Card */}
            <Card>
              <CardHeader>
                <CardTitle>Feature Categories</CardTitle>
                <CardDescription>
                  80+ features analyzed across 8 categories for comprehensive match prediction
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                    <div className="font-medium text-orange-400 mb-2">Team Baseline (12 features)</div>
                    <ul className="text-sm text-gray-300 space-y-1">
                      <li>• Team Impact Rating (TIR)</li>
                      <li>• Average Player PIV</li>
                      <li>• PIV Standard Deviation</li>
                      <li>• Role distribution (AWP, IGL, etc.)</li>
                    </ul>
                  </div>
                  
                  <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                    <div className="font-medium text-orange-400 mb-2">Player Aggregation (8 features)</div>
                    <ul className="text-sm text-gray-300 space-y-1">
                      <li>• Clutch success rates</li>
                      <li>• KAST percentages</li>
                      <li>• Role-specific strengths</li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                    <div className="font-medium text-orange-400 mb-2">Map-Specific (12 features)</div>
                    <ul className="text-sm text-gray-300 space-y-1">
                      <li>• Map win rates</li>
                      <li>• T-side vs CT-side performance</li>
                      <li>• Side-specific round win %</li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                    <div className="font-medium text-orange-400 mb-2">Economic (6 features)</div>
                    <ul className="text-sm text-gray-300 space-y-1">
                      <li>• Economic efficiency</li>
                      <li>• Force buy win rates</li>
                      <li>• Full buy performance</li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                    <div className="font-medium text-orange-400 mb-2">Momentum & Form (8 features)</div>
                    <ul className="text-sm text-gray-300 space-y-1">
                      <li>• Last 5 games win rate</li>
                      <li>• Last 10 games win rate</li>
                      <li>• Recent form trends</li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                    <div className="font-medium text-orange-400 mb-2">Head-to-Head (4 features)</div>
                    <ul className="text-sm text-gray-300 space-y-1">
                      <li>• Overall H2H win rate</li>
                      <li>• Map-specific H2H</li>
                      <li>• Recent matchup results</li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                    <div className="font-medium text-orange-400 mb-2">Contextual (6 features)</div>
                    <ul className="text-sm text-gray-300 space-y-1">
                      <li>• Days since last match</li>
                      <li>• Recent activity level</li>
                      <li>• Match frequency</li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                    <div className="font-medium text-orange-400 mb-2">Delta Features (12 features)</div>
                    <ul className="text-sm text-gray-300 space-y-1">
                      <li>• TIR difference</li>
                      <li>• PIV difference</li>
                      <li>• Form difference</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Implementation Notes Card */}
            <Card>
              <CardHeader>
                <CardTitle>Implementation Notes</CardTitle>
                <CardDescription>
                  Technical details of the ML model implementation and caching system
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {/* Hyperparameter Tuning */}
                  <div>
                    <h3 className="text-lg font-semibold text-orange-400 mb-3">Hyperparameter Tuning</h3>
                    <div className="space-y-3 text-sm text-gray-300">
                      <p>
                        The model uses <span className="text-orange-400 font-medium">grid search</span> to find optimal hyperparameters:
                      </p>
                      <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                        <ul className="space-y-2 text-xs">
                          <li>• <span className="text-blue-400 font-medium">Learning Rate:</span> [0.01, 0.05, 0.1] - Controls training step size</li>
                          <li>• <span className="text-blue-400 font-medium">Iterations:</span> [500, 1000, 2000] - Number of gradient descent steps</li>
                          <li>• <span className="text-blue-400 font-medium">Selection Metric:</span> Log loss (lower is better)</li>
                        </ul>
                        <p className="mt-2 text-xs text-gray-400">
                          Each configuration is evaluated on a validation set, and the best-performing combination is selected automatically.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Cache Architecture */}
                  <div>
                    <h3 className="text-lg font-semibold text-orange-400 mb-3">Cache Architecture</h3>
                    <div className="space-y-3 text-sm text-gray-300">
                      <p>
                        The ML model caching system enables a <span className="text-orange-400 font-medium">train-once-use-many</span> workflow 
                        by persisting trained models to disk. This eliminates the need to retrain the model on every server restart or prediction request.
                      </p>
                      <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                        <div className="font-medium text-blue-400 mb-2">File Storage Location</div>
                        <code className="text-xs text-green-400">/server/ml_cache/</code>
                        <ul className="mt-2 space-y-1 text-xs">
                          <li>• <code className="text-green-400">model.json</code> - Serialized logistic regression model weights</li>
                          <li>• <code className="text-green-400">metadata.json</code> - Training metadata and performance metrics</li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Normalization Persistence */}
                  <div>
                    <h3 className="text-lg font-semibold text-orange-400 mb-3">Normalization Persistence</h3>
                    <div className="space-y-3 text-sm text-gray-300">
                      <p>
                        Feature normalization parameters (mean/std for each feature) are now saved alongside the model. 
                        This was a <span className="text-red-400 font-medium">critical bug fix</span> - predictions failed when normalization 
                        data was missing from cache.
                      </p>
                      <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                        <div className="font-medium text-blue-400 mb-2">Stored Normalization Data</div>
                        <ul className="space-y-1 text-xs">
                          <li>• <span className="text-orange-400">mean[]</span> - Mean value for each of 80+ features</li>
                          <li>• <span className="text-orange-400">std[]</span> - Standard deviation for each feature</li>
                          <li>• <span className="text-orange-400">featureCount</span> - Number of features (validation check)</li>
                        </ul>
                        <p className="mt-2 text-xs text-gray-400">
                          Normalization ensures consistent feature scaling across training and prediction time
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Save/Load Workflow */}
                  <div>
                    <h3 className="text-lg font-semibold text-orange-400 mb-3">Automatic Save/Load</h3>
                    <div className="space-y-3 text-sm text-gray-300">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-4 rounded-lg bg-green-900/10 border border-green-500/30">
                          <div className="font-medium text-green-400 mb-2">Save on Training</div>
                          <ul className="space-y-1 text-xs">
                            <li>✓ Triggered automatically when training completes</li>
                            <li>✓ Saves model weights as 2D array</li>
                            <li>✓ Saves normalization parameters</li>
                            <li>✓ Records metadata (accuracy, log loss, ROC-AUC)</li>
                            <li>✓ Timestamp for cache age tracking</li>
                          </ul>
                        </div>
                        
                        <div className="p-4 rounded-lg bg-blue-900/10 border border-blue-500/30">
                          <div className="font-medium text-blue-400 mb-2">Load on Startup</div>
                          <ul className="space-y-1 text-xs">
                            <li>✓ Checks for cached model at server startup</li>
                            <li>✓ Validates model structure and normalization</li>
                            <li>✓ Reconstructs LogisticRegression instance</li>
                            <li>✓ Falls back to training if cache invalid</li>
                            <li>✓ In-memory caching for fast predictions</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Cache Health Checks */}
                  <div>
                    <h3 className="text-lg font-semibold text-orange-400 mb-3">Cache Health & Management</h3>
                    <div className="space-y-3 text-sm text-gray-300">
                      <div className="p-4 rounded-lg bg-gray-800/30 border border-gray-700">
                        <div className="font-medium text-purple-400 mb-2">API Endpoints</div>
                        <ul className="space-y-2 text-xs">
                          <li>
                            <code className="text-green-400">GET /api/ml/model-info</code>
                            <p className="mt-1 text-gray-400">
                              Returns cache status, training date, dataset size, accuracy, log loss. 
                              Used by UI to display green "Cached Model Available" banner.
                            </p>
                          </li>
                          <li className="mt-3">
                            <code className="text-green-400">POST /api/ml/clear-cache</code>
                            <p className="mt-1 text-gray-400">
                              Deletes cached files and clears in-memory cache. Forces full retrain on next prediction.
                            </p>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Bug Fixes Implemented */}
                  <div>
                    <h3 className="text-lg font-semibold text-orange-400 mb-3">Critical Bug Fixes</h3>
                    <div className="space-y-3 text-sm text-gray-300">
                      <div className="space-y-3">
                        <div className="p-3 rounded-lg bg-red-900/10 border border-red-500/30">
                          <div className="font-medium text-red-400 mb-1">Fixed: to1DArray Crash</div>
                          <p className="text-xs text-gray-400">
                            Added null checks to prevent crashes when model weights undefined during feature importance analysis
                          </p>
                        </div>
                        
                        <div className="p-3 rounded-lg bg-red-900/10 border border-red-500/30">
                          <div className="font-medium text-red-400 mb-1">Fixed: Matrix Orientation</div>
                          <p className="text-xs text-gray-400">
                            Corrected model weight serialization - must save as 2D array [weights] not column vector [[weight1], [weight2]]
                          </p>
                        </div>
                        
                        <div className="p-3 rounded-lg bg-red-900/10 border border-red-500/30">
                          <div className="font-medium text-red-400 mb-1">Fixed: Missing Normalization</div>
                          <p className="text-xs text-gray-400">
                            Normalization parameters now persist to cache - predictions failed when mean/std missing after restart
                          </p>
                        </div>

                        <div className="p-3 rounded-lg bg-red-900/10 border border-red-500/30">
                          <div className="font-medium text-red-400 mb-1">Fixed: Stale UI Cache Status</div>
                          <p className="text-xs text-gray-400">
                            UI now auto-refreshes model info when training completes or cache cleared
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Train-Once-Use-Many Workflow */}
                  <div>
                    <h3 className="text-lg font-semibold text-orange-400 mb-3">Train-Once-Use-Many Workflow</h3>
                    <div className="space-y-3 text-sm text-gray-300">
                      <p>
                        The caching system optimizes the development workflow by eliminating redundant training:
                      </p>
                      <div className="p-4 rounded-lg bg-orange-900/10 border border-orange-500/30">
                        <ol className="space-y-2 text-xs list-decimal list-inside">
                          <li><span className="text-orange-400 font-medium">Initial Training:</span> User clicks "Start Training" → Model trains on 80+ features → Saves to /server/ml_cache/</li>
                          <li><span className="text-orange-400 font-medium">Cached Predictions:</span> All subsequent predictions load cached model instantly (no retraining)</li>
                          <li><span className="text-orange-400 font-medium">Server Restart:</span> Model automatically loads from cache on startup</li>
                          <li><span className="text-orange-400 font-medium">Data Updates:</span> When new matches added to Supabase → Click "Force Retrain" to update model</li>
                          <li><span className="text-orange-400 font-medium">Cache Management:</span> "Clear Cache" button available for manual cache invalidation</li>
                        </ol>
                      </div>
                    </div>
                  </div>

                  {/* Current Limitations */}
                  <div>
                    <h3 className="text-lg font-semibold text-orange-400 mb-3">Current Data Limitations</h3>
                    <div className="p-4 rounded-lg bg-yellow-900/10 border border-yellow-500/30">
                      <div className="flex items-center gap-2 mb-2">
                        <AlertCircle className="h-4 w-4 text-yellow-500" />
                        <span className="font-medium text-yellow-400 text-sm">Insufficient Training Data</span>
                      </div>
                      <p className="text-xs text-gray-300">
                        Dataset contains only ~106 matches (212 examples with home/away flipping). 
                        This is insufficient for training on 80+ features. ML models typically require 
                        at least 10-20 examples per feature (800-1600 matches minimum) for reliable predictions.
                      </p>
                      <p className="text-xs text-gray-400 mt-2">
                        <span className="text-orange-400 font-medium">Solution:</span> Add more tournament matches to Supabase database. 
                        The caching system will efficiently retrain when new data is available.
                      </p>
                    </div>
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
                    <div className="text-sm text-gray-400 mb-1">Accuracy</div>
                    <div className="text-2xl font-bold text-orange-400">
                      {predictionResult?.modelInfo?.performance?.accuracy 
                        ? `${(predictionResult.modelInfo.performance.accuracy * 100).toFixed(1)}%`
                        : '-'}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Validation set</div>
                  </div>
                  <div className="p-4 rounded-lg bg-gray-800/50 border border-gray-700">
                    <div className="text-sm text-gray-400 mb-1">Training Examples</div>
                    <div className="text-2xl font-bold text-orange-400">
                      {predictionResult?.modelInfo?.performance?.examples || '-'}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Historical matches</div>
                  </div>
                  <div className="p-4 rounded-lg bg-gray-800/50 border border-gray-700">
                    <div className="text-sm text-gray-400 mb-1">Features Used</div>
                    <div className="text-2xl font-bold text-orange-400">68</div>
                    <div className="text-xs text-gray-500 mt-1">Match attributes</div>
                  </div>
                </div>

                {!predictionResult && (
                  <div className="flex items-center justify-center py-8 text-gray-400">
                    <div className="text-center">
                      <TrendingUp className="h-12 w-12 mx-auto mb-3 text-orange-500/50" />
                      <p>Run a prediction to see model performance metrics</p>
                      <p className="text-sm mt-1">Model trained on authentic match data</p>
                    </div>
                  </div>
                )}

                {predictionResult && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-green-900/10 border border-green-500/30">
                      <div className="flex items-center gap-2 mb-2">
                        <CheckCircle className="h-5 w-5 text-green-500" />
                        <span className="font-medium text-green-400">Model Information</span>
                      </div>
                      <p className="text-sm text-gray-300">
                        This prediction is powered by a logistic regression model trained on 
                        {predictionResult.modelInfo?.performance?.examples ? ` ${predictionResult.modelInfo.performance.examples}` : ''} historical 
                        CS2 matches. The model analyzes 68 features including team TIR, player PIV, 
                        map-specific performance, economic metrics, momentum, and head-to-head history.
                      </p>
                    </div>

                    {predictionResult.modelInfo?.performance?.accuracy && predictionResult.modelInfo.performance.accuracy < 0.5 && (
                      <div className="p-4 rounded-lg bg-yellow-900/10 border border-yellow-500/30">
                        <div className="flex items-center gap-2 mb-2">
                          <AlertCircle className="h-5 w-5 text-yellow-500" />
                          <span className="font-medium text-yellow-400">Limited Training Data</span>
                        </div>
                        <p className="text-sm text-gray-300">
                          The current model accuracy is relatively low due to limited historical match data. 
                          As more matches are added to the database, the model's predictive power will improve.
                        </p>
                      </div>
                    )}
                  </div>
                )}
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

    </div>
  );
}
