import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Link } from "wouter";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  TrendingUp,
  TrendingDown,
  Target,
  BarChart3,
  RefreshCw,
} from "lucide-react";

interface PredictionLog {
  id: number;
  matchId: string | null;
  team1Name: string;
  team2Name: string;
  mapName: string | null;
  matchDate: string | null;
  predictionDate: string;
  formulaTeam1Prob: number | null;
  formulaTeam2Prob: number | null;
  formulaConfidence: number | null;
  mlTeam1Prob: number | null;
  mlTeam2Prob: number | null;
  shapedTeam1Prob: number | null;
  shapedTeam2Prob: number | null;
  marketTeam1Odds: number | null;
  marketTeam2Odds: number | null;
  actualWinner: string | null;
  team1Score: number | null;
  team2Score: number | null;
  verified: boolean;
  verifiedAt: string | null;
  eventName: string | null;
  matchFormat: string | null;
  predictionSource: 'formula' | 'ml' | 'both' | null;
  notes: string | null;
}

interface CalibrationStats {
  totalPredictions: number;
  verifiedPredictions: number;
  pendingPredictions: number;
  formulaAccuracy?: number;
  mlAccuracy?: number;
  shapedAccuracy?: number;
  marketAccuracy?: number;
  formulaBrier?: number;
  mlBrier?: number;
  shapedBrier?: number;
  calibrationBuckets: Array<{
    bucket: number;
    avgPredicted: number;
    actualWinRate: number;
    count: number;
  }>;
}

export default function PredictionHistoryPage() {
  const [filter, setFilter] = useState<"all" | "pending" | "verified">("all");
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false);
  const [selectedPrediction, setSelectedPrediction] = useState<PredictionLog | null>(null);
  const [verifyWinner, setVerifyWinner] = useState<"team1" | "team2">("team1");
  const [verifyScore1, setVerifyScore1] = useState("");
  const [verifyScore2, setVerifyScore2] = useState("");

  const { data: predictionsData, isLoading: loadingPredictions } = useQuery<{ predictions: PredictionLog[] }>({
    queryKey: ["/api/predictions", filter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filter === "pending") params.append("pendingOnly", "true");
      if (filter === "verified") params.append("verifiedOnly", "true");
      const response = await fetch(`/api/predictions?${params.toString()}`);
      return response.json();
    },
  });

  const { data: calibrationStats, isLoading: loadingCalibration } = useQuery<CalibrationStats>({
    queryKey: ["/api/predictions/calibration"],
  });

  const verifyMutation = useMutation({
    mutationFn: async ({ id, actualWinner, team1Score, team2Score }: {
      id: number;
      actualWinner: "team1" | "team2";
      team1Score?: number;
      team2Score?: number;
    }) => {
      const response = await apiRequest("POST", `/api/predictions/${id}/verify`, {
        actualWinner,
        team1Score,
        team2Score,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/predictions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/predictions/calibration"] });
      setVerifyDialogOpen(false);
      setSelectedPrediction(null);
    },
  });

  const predictions = predictionsData?.predictions || [];

  const formatProbability = (prob: number | null): string => {
    if (prob === null) return "-";
    return `${(prob * 100).toFixed(1)}%`;
  };

  const formatOdds = (odds: number | null): string => {
    if (odds === null) return "-";
    return odds.toFixed(2);
  };

  const getPredictedWinner = (prediction: PredictionLog): "team1" | "team2" | null => {
    const prob = prediction.formulaTeam1Prob ?? prediction.mlTeam1Prob;
    if (prob === null) return null;
    return prob >= 0.5 ? "team1" : "team2";
  };

  const isPredictionCorrect = (prediction: PredictionLog): boolean | null => {
    if (!prediction.verified || !prediction.actualWinner) return null;
    const predictedWinner = getPredictedWinner(prediction);
    if (!predictedWinner) return null;
    return predictedWinner === prediction.actualWinner;
  };

  const handleVerifyClick = (prediction: PredictionLog) => {
    setSelectedPrediction(prediction);
    setVerifyWinner("team1");
    setVerifyScore1("");
    setVerifyScore2("");
    setVerifyDialogOpen(true);
  };

  const handleVerifySubmit = () => {
    if (!selectedPrediction) return;
    verifyMutation.mutate({
      id: selectedPrediction.id,
      actualWinner: verifyWinner,
      team1Score: verifyScore1 ? parseInt(verifyScore1) : undefined,
      team2Score: verifyScore2 ? parseInt(verifyScore2) : undefined,
    });
  };

  return (
    <div className="container mx-auto p-6 space-y-6" data-testid="prediction-history-page">
      <div className="flex items-center gap-4">
        <Link href="/match-predictor">
          <Button variant="ghost" size="icon" data-testid="link-back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">Prediction History</h1>
          <p className="text-muted-foreground">
            Track prediction accuracy and calibration over time
          </p>
        </div>
      </div>

      {/* Calibration Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card data-testid="card-total-predictions">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Predictions
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loadingCalibration ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold" data-testid="text-total-count">
                {calibrationStats?.totalPredictions ?? 0}
              </div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="card-verified-predictions">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Verified
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loadingCalibration ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold text-green-500" data-testid="text-verified-count">
                  {calibrationStats?.verifiedPredictions ?? 0}
                </span>
                <span className="text-muted-foreground">
                  / {calibrationStats?.pendingPredictions ?? 0} pending
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="card-accuracy">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
              <Target className="h-4 w-4" />
              Formula Accuracy
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loadingCalibration ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold" data-testid="text-formula-accuracy">
                {calibrationStats?.formulaAccuracy !== undefined
                  ? `${(calibrationStats.formulaAccuracy * 100).toFixed(1)}%`
                  : "-"}
              </div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="card-brier">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
              <BarChart3 className="h-4 w-4" />
              Brier Score
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loadingCalibration ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold" data-testid="text-brier-score">
                {calibrationStats?.formulaBrier !== undefined
                  ? calibrationStats.formulaBrier.toFixed(3)
                  : "-"}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              (Lower is better, 0.25 = random)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Calibration Buckets */}
      {calibrationStats && calibrationStats.calibrationBuckets.some(b => b.count > 0) && (
        <Card data-testid="card-calibration-buckets">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Calibration by Confidence Bucket
            </CardTitle>
            <CardDescription>
              Comparing predicted probabilities to actual win rates
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-5 md:grid-cols-11 gap-2">
              {calibrationStats.calibrationBuckets.map((bucket) => (
                <div
                  key={bucket.bucket}
                  className={`p-2 rounded text-center text-xs ${
                    bucket.count > 0 ? "bg-muted" : "bg-muted/30"
                  }`}
                  data-testid={`bucket-${bucket.bucket}`}
                >
                  <div className="font-bold">{bucket.bucket}%</div>
                  {bucket.count > 0 ? (
                    <>
                      <div className="text-blue-500">{bucket.avgPredicted.toFixed(0)}%</div>
                      <div className="text-green-500">{bucket.actualWinRate.toFixed(0)}%</div>
                      <div className="text-muted-foreground">n={bucket.count}</div>
                    </>
                  ) : (
                    <div className="text-muted-foreground">-</div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-2 text-xs text-muted-foreground flex gap-4">
              <span><span className="text-blue-500">Blue</span> = Avg Predicted</span>
              <span><span className="text-green-500">Green</span> = Actual Win Rate</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Predictions Table */}
      <Card data-testid="card-predictions-table">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Prediction Log</CardTitle>
            <div className="flex items-center gap-2">
              <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
                <SelectTrigger className="w-[150px]" data-testid="select-filter">
                  <SelectValue placeholder="Filter" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="verified">Verified</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                onClick={() => {
                  queryClient.invalidateQueries({ queryKey: ["/api/predictions"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/predictions/calibration"] });
                }}
                data-testid="button-refresh"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loadingPredictions ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : predictions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <p>No predictions logged yet.</p>
              <p className="text-sm mt-2">
                Predictions will appear here when you use the Match Predictor.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Match</TableHead>
                  <TableHead>Event</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Formula</TableHead>
                  <TableHead>Shaped</TableHead>
                  <TableHead>Market</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {predictions.map((prediction) => {
                  const correct = isPredictionCorrect(prediction);
                  const predictedWinner = getPredictedWinner(prediction);
                  
                  return (
                    <TableRow key={prediction.id} data-testid={`row-prediction-${prediction.id}`}>
                      <TableCell>
                        <div className="font-medium">
                          {prediction.team1Name} vs {prediction.team2Name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {prediction.matchFormat?.toUpperCase() ?? "BO?"}
                          {prediction.mapName && ` • ${prediction.mapName}`}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{prediction.eventName ?? "-"}</div>
                        <div className="text-xs text-muted-foreground">
                          {new Date(prediction.predictionDate).toLocaleDateString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge 
                          variant="outline" 
                          className={
                            prediction.predictionSource === 'ml' 
                              ? "text-purple-500 border-purple-500" 
                              : prediction.predictionSource === 'both'
                              ? "text-cyan-500 border-cyan-500"
                              : "text-blue-500 border-blue-500"
                          }
                        >
                          {prediction.predictionSource === 'ml' ? 'ML' : 
                           prediction.predictionSource === 'both' ? 'Both' : 'Formula'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className={predictedWinner === "team1" ? "font-bold text-blue-500" : ""}>
                          {formatProbability(prediction.formulaTeam1Prob)}
                        </div>
                        <div className={predictedWinner === "team2" ? "font-bold text-blue-500" : ""}>
                          {formatProbability(prediction.formulaTeam2Prob)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>{formatProbability(prediction.shapedTeam1Prob)}</div>
                        <div>{formatProbability(prediction.shapedTeam2Prob)}</div>
                      </TableCell>
                      <TableCell>
                        <div>{formatOdds(prediction.marketTeam1Odds)}</div>
                        <div>{formatOdds(prediction.marketTeam2Odds)}</div>
                      </TableCell>
                      <TableCell>
                        {prediction.verified ? (
                          <div className="flex items-center gap-1">
                            {correct ? (
                              <TrendingUp className="h-4 w-4 text-green-500" />
                            ) : (
                              <TrendingDown className="h-4 w-4 text-red-500" />
                            )}
                            <span className={correct ? "text-green-500" : "text-red-500"}>
                              {prediction.actualWinner === "team1"
                                ? prediction.team1Name
                                : prediction.team2Name}
                            </span>
                            {prediction.team1Score !== null && prediction.team2Score !== null && (
                              <span className="text-muted-foreground text-xs">
                                ({prediction.team1Score}-{prediction.team2Score})
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {prediction.verified ? (
                          <Badge variant="outline" className="text-green-500 border-green-500">
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            Verified
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-yellow-500 border-yellow-500">
                            <Clock className="h-3 w-3 mr-1" />
                            Pending
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {!prediction.verified && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleVerifyClick(prediction)}
                            data-testid={`button-verify-${prediction.id}`}
                          >
                            Verify
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Verify Dialog */}
      <Dialog open={verifyDialogOpen} onOpenChange={setVerifyDialogOpen}>
        <DialogContent data-testid="dialog-verify">
          <DialogHeader>
            <DialogTitle>Verify Prediction</DialogTitle>
            <DialogDescription>
              {selectedPrediction && (
                <span>
                  Record the outcome for {selectedPrediction.team1Name} vs{" "}
                  {selectedPrediction.team2Name}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Winner</label>
              <Select value={verifyWinner} onValueChange={(v) => setVerifyWinner(v as "team1" | "team2")}>
                <SelectTrigger data-testid="select-winner">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="team1">
                    {selectedPrediction?.team1Name}
                  </SelectItem>
                  <SelectItem value="team2">
                    {selectedPrediction?.team2Name}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  {selectedPrediction?.team1Name} Score
                </label>
                <Input
                  type="number"
                  value={verifyScore1}
                  onChange={(e) => setVerifyScore1(e.target.value)}
                  placeholder="Optional"
                  data-testid="input-score-1"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  {selectedPrediction?.team2Name} Score
                </label>
                <Input
                  type="number"
                  value={verifyScore2}
                  onChange={(e) => setVerifyScore2(e.target.value)}
                  placeholder="Optional"
                  data-testid="input-score-2"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVerifyDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleVerifySubmit}
              disabled={verifyMutation.isPending}
              data-testid="button-submit-verify"
            >
              {verifyMutation.isPending ? "Saving..." : "Confirm Result"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
