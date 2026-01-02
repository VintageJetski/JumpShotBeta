import { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { 
  Loader2, 
  Download, 
  Share2, 
  Eye,
  Twitter,
  Instagram,
  MonitorPlay,
  Trophy,
  Target,
  Zap,
  Users,
  TrendingUp,
  Shield,
  Crosshair,
  Map,
  Swords,
  AlertTriangle,
  CheckCircle,
  Video,
  Image as ImageIcon,
  BarChart3,
  History,
  ArrowRight,
  Star
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { useToast } from '@/hooks/use-toast';
import { Player } from '@remotion/player';
import { MatchPreviewVideo, matchPreviewComposition } from '@/components/video/MatchPreviewVideo';
import logoImage from '@assets/freepik__background__55629_1759681985167.png';
import { getMapImage } from '@/lib/mapImages';

function probabilityToOdds(probability: number): string {
  if (probability <= 0 || probability >= 100) return '-';
  return (100 / probability).toFixed(2);
}

function formatFactorAdvantage(team1Score: number, team2Score: number): string {
  if (Math.abs(team1Score) < 0.03) return '=';
  const displayValue = Math.round(team1Score * 100);
  return displayValue > 0 ? `+${displayValue}` : `${displayValue}`;
}

function detectEdge(modelProbability: number, impliedOdds?: number): { hasEdge: boolean; edgePercentage: number; favoredTeam: 1 | 2 | null; needsMarketData: boolean } {
  // Edge detection requires real market implied odds to be credible
  // Without market data, we can't claim an edge vs bookmakers
  if (!impliedOdds) return { hasEdge: false, edgePercentage: 0, favoredTeam: null, needsMarketData: true };
  
  const impliedProbability = 100 / impliedOdds;
  const edge = modelProbability - impliedProbability;
  
  // Threshold: 5% edge is the minimum for actionable value
  if (Math.abs(edge) >= 5) {
    return {
      hasEdge: true,
      edgePercentage: Math.round(edge * 10) / 10,
      favoredTeam: edge > 0 ? 1 : 2,
      needsMarketData: false
    };
  }
  
  return { hasEdge: false, edgePercentage: 0, favoredTeam: null, needsMarketData: false };
}

type TemplateFormat = 'twitter' | 'square' | 'story';
type TemplateStyle = 'dark' | 'vibrant' | 'minimal';
type OutputType = 'image' | 'video';

interface SideStats {
  tSideWinRate: number;
  ctSideWinRate: number;
  tRoundsPlayed: number;
  ctRoundsPlayed: number;
  sidePreference: 'T-Side' | 'CT-Side' | 'Balanced';
}

interface PerformanceStats {
  avgKD: number;
  clutchRate: number;
  totalClutchWins: number;
  totalClutchAttempts: number;
  tradeEfficiency: number;
  entryKillRate?: number;
  consistency?: number;
  rosterCost?: number;
}

interface TeamPlayer {
  name: string;
  piv: number;
  role: string;
  kd?: number;
  clutchWins?: number;
  clutchAttempts?: number;
}

interface MatchPreviewData {
  team1: {
    name: string;
    tir: number;
    avgPIV: number;
    logo: string | null;
    starPlayerImage: string | null;
    starPlayer: { name: string; piv: number; role: string };
    players: TeamPlayer[];
    mapPool: {
      favoriteMaps: string[];
      weakMaps: string[];
      instaBans: string[];
      totalMatches: number;
    };
    deficiencies: Array<{ name: string; flag: string; severity: string }>;
    strengths: Array<{ name: string; flag: string }>;
    sideStats: SideStats | null;
    performanceStats?: PerformanceStats;
  };
  team2: {
    name: string;
    tir: number;
    avgPIV: number;
    logo: string | null;
    starPlayerImage: string | null;
    starPlayer: { name: string; piv: number; role: string };
    players: TeamPlayer[];
    mapPool: {
      favoriteMaps: string[];
      weakMaps: string[];
      instaBans: string[];
      totalMatches: number;
    };
    deficiencies: Array<{ name: string; flag: string; severity: string }>;
    strengths: Array<{ name: string; flag: string }>;
    sideStats: SideStats | null;
    performanceStats?: PerformanceStats;
  };
  prediction: {
    team1WinProbability: number;
    team2WinProbability: number;
    confidence: 'low' | 'medium' | 'high';
    insights: string[];
    factors?: {
      basePrediction: { team1Score: number; team2Score: number; weight: number; breakdown?: any };
      mapSpecific: { team1Score: number; team2Score: number; weight: number; breakdown?: any };
      economic: { team1Score: number; team2Score: number; weight: number; breakdown?: any };
      momentum: { team1Score: number; team2Score: number; weight: number; breakdown?: any };
      headToHead: { team1Score: number; team2Score: number; weight: number; breakdown?: any };
      deficiency: { team1Score: number; team2Score: number; weight: number; breakdown?: any };
    };
  };
  headToHead: {
    totalMatches: number;
    team1Wins: number;
    team2Wins: number;
    recentForm: Array<{ winner: string; date: string }>;
  };
  vetoPrediction: {
    team1Pick: { mapName: string } | null;
    team2Pick: { mapName: string } | null;
    decider: { mapName: string } | null;
    team1Bans: string[];
    team2Bans: string[];
  };
  generatedAt: string;
}

interface TeamOption {
  name: string;
  playerCount: number;
  avgPIV: number;
}

interface MetricToggles {
  roster: boolean;
  mapPool: boolean;
  strengths: boolean;
  sideStats: boolean;
  h2h: boolean;
  factors: boolean;
  bo3Prediction: boolean;
  clutchStats: boolean;
  momentum: boolean;
  entryKill: boolean;
  tradeEfficiency: boolean;
  avgKD: boolean;
  consistency: boolean;
  rosterCost: boolean;
}

type MetricKey = keyof MetricToggles;

interface FormatConfig {
  maxSections: number;
  maxPerformanceStats: number;
  sectionPriority: MetricKey[];
  performancePriority: MetricKey[];
}

const FORMAT_CONFIGS: Record<TemplateFormat, FormatConfig> = {
  twitter: {
    maxSections: 8,
    maxPerformanceStats: 6,
    sectionPriority: ['roster', 'mapPool', 'h2h', 'strengths', 'sideStats', 'factors', 'bo3Prediction', 'momentum'],
    performancePriority: ['clutchStats', 'avgKD', 'entryKill', 'tradeEfficiency', 'consistency', 'rosterCost'],
  },
  square: {
    maxSections: 6,
    maxPerformanceStats: 4,
    sectionPriority: ['roster', 'mapPool', 'h2h', 'strengths', 'sideStats', 'factors', 'bo3Prediction', 'momentum'],
    performancePriority: ['clutchStats', 'avgKD', 'entryKill', 'tradeEfficiency', 'consistency', 'rosterCost'],
  },
  story: {
    maxSections: 5,
    maxPerformanceStats: 3,
    sectionPriority: ['roster', 'h2h', 'mapPool', 'strengths', 'sideStats', 'factors', 'bo3Prediction', 'momentum'],
    performancePriority: ['clutchStats', 'avgKD', 'entryKill', 'tradeEfficiency', 'consistency', 'rosterCost'],
  },
};

function getEffectiveToggles(toggles: MetricToggles, format: TemplateFormat): MetricToggles {
  const config = FORMAT_CONFIGS[format];
  const result = { ...toggles };
  
  let sectionCount = 0;
  for (const key of config.sectionPriority) {
    if (toggles[key]) {
      if (sectionCount >= config.maxSections) {
        result[key] = false;
      } else {
        sectionCount++;
      }
    }
  }
  
  let perfCount = 0;
  for (const key of config.performancePriority) {
    if (toggles[key]) {
      if (perfCount >= config.maxPerformanceStats) {
        result[key] = false;
      } else {
        perfCount++;
      }
    }
  }
  
  return result;
}

function countExceedingMetrics(toggles: MetricToggles, format: TemplateFormat): number {
  const config = FORMAT_CONFIGS[format];
  const sectionToggles = config.sectionPriority.filter(k => toggles[k]).length;
  const perfToggles = config.performancePriority.filter(k => toggles[k]).length;
  const sectionExcess = Math.max(0, sectionToggles - config.maxSections);
  const perfExcess = Math.max(0, perfToggles - config.maxPerformanceStats);
  return sectionExcess + perfExcess;
}

export default function MatchPreviewPage() {
  const [team1Name, setTeam1Name] = useState<string | undefined>(undefined);
  const [team2Name, setTeam2Name] = useState<string | undefined>(undefined);
  const [selectedFormat, setSelectedFormat] = useState<TemplateFormat>('twitter');
  const [selectedStyle, setSelectedStyle] = useState<TemplateStyle>('dark');
  const [outputType, setOutputType] = useState<OutputType>('image');
  const [isGenerated, setIsGenerated] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [showWatermark, setShowWatermark] = useState(true);
  const [metricToggles, setMetricToggles] = useState<MetricToggles>({
    roster: true,
    mapPool: true,
    strengths: true,
    sideStats: true,
    h2h: true,
    factors: true,
    bo3Prediction: true,
    clutchStats: false,
    momentum: false,
    entryKill: false,
    tradeEfficiency: false,
    avgKD: false,
    consistency: false,
    rosterCost: false,
  });

  const toggleMetric = (metric: keyof MetricToggles) => {
    setMetricToggles(prev => ({ ...prev, [metric]: !prev[metric] }));
  };
  
  const previewRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const { data: teams, isLoading: isLoadingTeams } = useQuery<TeamOption[]>({
    queryKey: ['/api/match-preview/teams'],
  });

  const { data: previewData, isLoading: isLoadingPreview, refetch: refetchPreview } = useQuery<MatchPreviewData>({
    queryKey: ['/api/match-preview', team1Name, team2Name],
    queryFn: async () => {
      if (!team1Name || !team2Name) throw new Error('Teams not selected');
      const response = await fetch(`/api/match-preview/${encodeURIComponent(team1Name)}/${encodeURIComponent(team2Name)}`);
      if (!response.ok) throw new Error('Failed to fetch preview data');
      return response.json();
    },
    enabled: !!team1Name && !!team2Name && isGenerated,
    staleTime: 60000,
  });

  const hasSelectedTeams = !!team1Name && !!team2Name;
  const hasCompleteData = hasSelectedTeams && previewData;
  const isDataLoading = isLoadingPreview;
  
  const effectiveToggles = getEffectiveToggles(metricToggles, selectedFormat);
  const exceededMetricsCount = countExceedingMetrics(metricToggles, selectedFormat);

  const handleGenerate = async () => {
    if (hasSelectedTeams) {
      setIsGenerated(true);
    }
  };

  const handleReset = () => {
    setIsGenerated(false);
    setTeam1Name(undefined);
    setTeam2Name(undefined);
    setOutputType('image');
  };

  const getTemplateSize = () => {
    switch (selectedFormat) {
      case 'twitter': return { width: 1200, height: 675 };
      case 'square': return { width: 1080, height: 1080 };
      case 'story': return { width: 1080, height: 1920 };
    }
  };

  const handleDownload = async () => {
    if (!previewRef.current) return;
    
    try {
      setIsDownloading(true);
      const size = getTemplateSize();
      
      const dataUrl = await toPng(previewRef.current, { 
        quality: 0.95,
        backgroundColor: '#000000',
        canvasWidth: size.width,
        canvasHeight: size.height,
        pixelRatio: 2
      });
      
      const link = document.createElement('a');
      link.download = `${team1Name}_vs_${team2Name}_match_preview_${selectedFormat}.png`;
      link.href = dataUrl;
      link.click();
      
      toast({
        title: "Download successful",
        description: `Your ${selectedFormat} match preview has been saved`,
      });
    } catch (err) {
      console.error('Error generating image:', err);
      toast({
        title: "Download failed",
        description: "There was an error generating the image",
        variant: "destructive",
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleShare = async () => {
    if (!previewRef.current) return;
    
    try {
      setIsSharing(true);
      const size = getTemplateSize();
      
      const dataUrl = await toPng(previewRef.current, { 
        quality: 0.95,
        backgroundColor: '#000000',
        canvasWidth: size.width,
        canvasHeight: size.height,
        pixelRatio: 2
      });
      
      if (navigator.share) {
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], `${team1Name}_vs_${team2Name}_match_preview.png`, { type: 'image/png' });
        
        await navigator.share({
          title: `CS2 Match Preview: ${team1Name} vs ${team2Name}`,
          text: `Check out this CS2 match preview! ${team1Name} vs ${team2Name}`,
          files: [file]
        });
        
        toast({
          title: "Shared successfully",
          description: "Your match preview has been shared",
        });
      } else {
        await navigator.clipboard.writeText(
          `CS2 Match Preview: ${team1Name} vs ${team2Name} | Generated by CS2 Analytics Platform`
        );
        
        toast({
          title: "Link copied",
          description: "Share text has been copied to clipboard",
        });
      }
    } catch (err) {
      console.error('Error sharing:', err);
      toast({
        title: "Share failed",
        description: "There was an error sharing the preview",
        variant: "destructive",
      });
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex flex-col space-y-2">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent" data-testid="page-title">
            Match Preview Generator
          </h1>
          <Badge variant="outline" className="border-purple-500/50 text-purple-400">
            <Zap className="w-3 h-3 mr-1" />
            Social Media Ready
          </Badge>
        </div>
        <p className="text-gray-400">
          Create visually compelling, shareable match previews with comprehensive analytics
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <Card className="glassmorphism border-white/10">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-400" />
                Select Teams
              </CardTitle>
              <CardDescription>
                Choose two teams for the match preview
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-blue-300">Team 1</label>
                <Select 
                  value={team1Name ?? ''} 
                  onValueChange={(v) => setTeam1Name(v || undefined)}
                  disabled={isGenerated}
                >
                  <SelectTrigger className="bg-gray-900/50 border-white/10" data-testid="select-team1">
                    <SelectValue placeholder="Select team...">{team1Name || 'Select team...'}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {isLoadingTeams ? (
                      <div className="p-2"><Skeleton className="h-8 w-full" /></div>
                    ) : (teams ?? []).map(team => (
                      <SelectItem 
                        key={team.name} 
                        value={team.name}
                        disabled={team.name === team2Name}
                      >
                        {team.name} ({team.playerCount} players)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="flex items-center justify-center">
                <div className="text-lg font-bold text-gray-500">VS</div>
              </div>
              
              <div className="space-y-2">
                <label className="text-sm font-medium text-red-300">Team 2</label>
                <Select 
                  value={team2Name ?? ''} 
                  onValueChange={(v) => setTeam2Name(v || undefined)}
                  disabled={isGenerated}
                >
                  <SelectTrigger className="bg-gray-900/50 border-white/10" data-testid="select-team2">
                    <SelectValue placeholder="Select team...">{team2Name || 'Select team...'}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {isLoadingTeams ? (
                      <div className="p-2"><Skeleton className="h-8 w-full" /></div>
                    ) : (teams ?? []).map(team => (
                      <SelectItem 
                        key={team.name} 
                        value={team.name}
                        disabled={team.name === team1Name}
                      >
                        {team.name} ({team.playerCount} players)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card className="glassmorphism border-white/10">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MonitorPlay className="w-5 h-5 text-purple-400" />
                Template Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Output Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant={outputType === 'image' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setOutputType('image')}
                    disabled={isGenerated}
                    className="flex items-center justify-center gap-2"
                    data-testid="btn-output-image"
                  >
                    <ImageIcon className="w-4 h-4" />
                    Image
                  </Button>
                  <Button
                    variant={outputType === 'video' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setOutputType('video')}
                    disabled={isGenerated}
                    className="flex items-center justify-center gap-2"
                    data-testid="btn-output-video"
                  >
                    <Video className="w-4 h-4" />
                    Video
                    <Badge variant="secondary" className="text-[10px] px-1 py-0">
                      New
                    </Badge>
                  </Button>
                </div>
              </div>

              {outputType === 'image' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Format</label>
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      variant={selectedFormat === 'twitter' ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setSelectedFormat('twitter')}
                      disabled={isGenerated}
                      className="flex flex-col h-auto py-2"
                      data-testid="btn-format-twitter"
                    >
                      <Twitter className="w-4 h-4 mb-1" />
                      <span className="text-xs">16:9</span>
                    </Button>
                    <Button
                      variant={selectedFormat === 'square' ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setSelectedFormat('square')}
                      disabled={isGenerated}
                      className="flex flex-col h-auto py-2"
                      data-testid="btn-format-square"
                    >
                      <Instagram className="w-4 h-4 mb-1" />
                      <span className="text-xs">1:1</span>
                    </Button>
                    <Button
                      variant={selectedFormat === 'story' ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setSelectedFormat('story')}
                      disabled={isGenerated}
                      className="flex flex-col h-auto py-2"
                      data-testid="btn-format-story"
                    >
                      <MonitorPlay className="w-4 h-4 mb-1" />
                      <span className="text-xs">9:16</span>
                    </Button>
                  </div>
                  {exceededMetricsCount > 0 && (
                    <div className="mt-2 p-2 bg-yellow-900/30 border border-yellow-500/30 rounded-lg">
                      <div className="text-xs text-yellow-300 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        {exceededMetricsCount} metric{exceededMetricsCount > 1 ? 's' : ''} will be hidden in {selectedFormat === 'story' ? '9:16' : selectedFormat === 'square' ? '1:1' : '16:9'} format
                      </div>
                      <div className="text-[10px] text-gray-400 mt-1">
                        Lower priority metrics are automatically omitted to fit the layout
                      </div>
                    </div>
                  )}
                </div>
              )}

              {outputType === 'video' && (
                <div className="p-3 bg-blue-900/20 rounded-lg border border-blue-500/20">
                  <div className="text-sm text-blue-300 mb-1 flex items-center gap-2">
                    <Video className="w-4 h-4" />
                    Animated Preview
                  </div>
                  <p className="text-xs text-gray-400">
                    10-second animated clip in 16:9 format with comprehensive data reveals.
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-sm font-medium">Style</label>
                <Select value={selectedStyle} onValueChange={(v) => setSelectedStyle(v as TemplateStyle)} disabled={isGenerated}>
                  <SelectTrigger className="bg-gray-900/50 border-white/10" data-testid="select-style">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dark">Dark & Professional</SelectItem>
                    <SelectItem value="vibrant">Vibrant & Bold</SelectItem>
                    <SelectItem value="minimal">Minimal & Clean</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <label className="text-sm font-medium flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-blue-400" />
                  Display Metrics
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                    <span className="text-gray-300">Roster</span>
                    <Switch
                      checked={metricToggles.roster}
                      onCheckedChange={() => toggleMetric('roster')}
                      disabled={isGenerated}
                      data-testid="toggle-roster"
                      className="h-4 w-7"
                    />
                  </div>
                  <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                    <span className="text-gray-300">Map Pool</span>
                    <Switch
                      checked={metricToggles.mapPool}
                      onCheckedChange={() => toggleMetric('mapPool')}
                      disabled={isGenerated}
                      data-testid="toggle-mappool"
                      className="h-4 w-7"
                    />
                  </div>
                  <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                    <span className="text-gray-300">Strengths</span>
                    <Switch
                      checked={metricToggles.strengths}
                      onCheckedChange={() => toggleMetric('strengths')}
                      disabled={isGenerated}
                      data-testid="toggle-strengths"
                      className="h-4 w-7"
                    />
                  </div>
                  <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                    <span className="text-gray-300">Side Stats</span>
                    <Switch
                      checked={metricToggles.sideStats}
                      onCheckedChange={() => toggleMetric('sideStats')}
                      disabled={isGenerated}
                      data-testid="toggle-sidestats"
                      className="h-4 w-7"
                    />
                  </div>
                  <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                    <span className="text-gray-300">H2H</span>
                    <Switch
                      checked={metricToggles.h2h}
                      onCheckedChange={() => toggleMetric('h2h')}
                      disabled={isGenerated}
                      data-testid="toggle-h2h"
                      className="h-4 w-7"
                    />
                  </div>
                  <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                    <span className="text-gray-300">Factors</span>
                    <Switch
                      checked={metricToggles.factors}
                      onCheckedChange={() => toggleMetric('factors')}
                      disabled={isGenerated}
                      data-testid="toggle-factors"
                      className="h-4 w-7"
                    />
                  </div>
                  <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30 col-span-2">
                    <span className="text-gray-300">BO3 Prediction</span>
                    <Switch
                      checked={metricToggles.bo3Prediction}
                      onCheckedChange={() => toggleMetric('bo3Prediction')}
                      disabled={isGenerated}
                      data-testid="toggle-bo3"
                      className="h-4 w-7"
                    />
                  </div>
                </div>
                
                <div className="pt-2 border-t border-white/5">
                  <span className="text-xs text-gray-500 mb-1.5 block">Player Performance</span>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                      <span className="text-gray-300">Clutch Stats</span>
                      <Switch
                        checked={metricToggles.clutchStats}
                        onCheckedChange={() => toggleMetric('clutchStats')}
                        disabled={isGenerated}
                        data-testid="toggle-clutch"
                        className="h-4 w-7"
                      />
                    </div>
                    <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                      <span className="text-gray-300">Entry Kill%</span>
                      <Switch
                        checked={metricToggles.entryKill}
                        onCheckedChange={() => toggleMetric('entryKill')}
                        disabled={isGenerated}
                        data-testid="toggle-entry"
                        className="h-4 w-7"
                      />
                    </div>
                    <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                      <span className="text-gray-300">Trade Eff.</span>
                      <Switch
                        checked={metricToggles.tradeEfficiency}
                        onCheckedChange={() => toggleMetric('tradeEfficiency')}
                        disabled={isGenerated}
                        data-testid="toggle-trade"
                        className="h-4 w-7"
                      />
                    </div>
                    <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                      <span className="text-gray-300">Avg K/D</span>
                      <Switch
                        checked={metricToggles.avgKD}
                        onCheckedChange={() => toggleMetric('avgKD')}
                        disabled={isGenerated}
                        data-testid="toggle-kd"
                        className="h-4 w-7"
                      />
                    </div>
                    <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                      <span className="text-gray-300">Consistency</span>
                      <Switch
                        checked={metricToggles.consistency}
                        onCheckedChange={() => toggleMetric('consistency')}
                        disabled={isGenerated}
                        data-testid="toggle-consistency"
                        className="h-4 w-7"
                      />
                    </div>
                    <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30">
                      <span className="text-gray-300">Momentum</span>
                      <Switch
                        checked={metricToggles.momentum}
                        onCheckedChange={() => toggleMetric('momentum')}
                        disabled={isGenerated}
                        data-testid="toggle-momentum"
                        className="h-4 w-7"
                      />
                    </div>
                  </div>
                </div>
                
                <div className="pt-2 border-t border-white/5">
                  <span className="text-xs text-gray-500 mb-1.5 block">Economic</span>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center justify-between p-1.5 rounded bg-gray-900/30 col-span-2">
                      <span className="text-gray-300">Roster Cost</span>
                      <Switch
                        checked={metricToggles.rosterCost}
                        onCheckedChange={() => toggleMetric('rosterCost')}
                        disabled={isGenerated}
                        data-testid="toggle-cost"
                        className="h-4 w-7"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <span className="text-sm text-gray-400">Show Watermark</span>
                <Switch
                  checked={showWatermark}
                  onCheckedChange={setShowWatermark}
                  data-testid="toggle-watermark"
                />
              </div>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {!isGenerated ? (
              <Button 
                className="w-full" 
                onClick={handleGenerate}
                disabled={!hasSelectedTeams}
                data-testid="btn-generate"
              >
                <Eye className="mr-2 h-4 w-4" />
                Generate Preview
              </Button>
            ) : (
              <Button variant="outline" className="w-full" onClick={handleReset} data-testid="btn-reset">
                Reset & Start Over
              </Button>
            )}

            {isGenerated && (
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  className="flex-1" 
                  onClick={handleDownload}
                  disabled={isDownloading || !previewData}
                  data-testid="btn-download"
                >
                  {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                  Download
                </Button>
                <Button 
                  variant="outline" 
                  className="flex-1"
                  onClick={handleShare}
                  disabled={isSharing || !previewData}
                  data-testid="btn-share"
                >
                  {isSharing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Share2 className="mr-2 h-4 w-4" />}
                  Share
                </Button>
              </div>
            )}
          </div>

          {previewData && (
            <Card className="glassmorphism border-white/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-green-400" />
                  Key Insights
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {previewData.prediction.insights.map((insight, i) => (
                  <div key={i} className="text-xs text-gray-300 flex items-start gap-2">
                    <span className="text-blue-400">•</span>
                    {insight}
                  </div>
                ))}
                <div className="pt-2 border-t border-white/10">
                  <div className="text-xs text-gray-400">
                    Confidence: <Badge variant="outline" className={
                      previewData.prediction.confidence === 'high' ? 'border-green-500 text-green-400' :
                      previewData.prediction.confidence === 'medium' ? 'border-yellow-500 text-yellow-400' :
                      'border-red-500 text-red-400'
                    }>{previewData.prediction.confidence}</Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-2">
          <Card className="glassmorphism border-white/10 h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye className="w-5 h-5 text-green-400" />
                Preview
              </CardTitle>
              <CardDescription>
                {isGenerated 
                  ? isLoadingPreview 
                    ? 'Loading comprehensive analytics...'
                    : 'Your match preview is ready to download or share' 
                  : 'Select two teams and generate a preview'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!hasSelectedTeams && !isGenerated && (
                <div className="aspect-video bg-gray-900/50 rounded-lg flex items-center justify-center border border-dashed border-white/20">
                  <div className="text-center text-gray-500">
                    <Users className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>Select two teams to preview</p>
                  </div>
                </div>
              )}

              {hasSelectedTeams && !isGenerated && (
                <div className="aspect-video bg-gray-900/50 rounded-lg flex items-center justify-center border border-dashed border-white/20">
                  <div className="text-center">
                    <Eye className="w-12 h-12 mx-auto mb-2 text-purple-400 opacity-50" />
                    <p className="text-gray-400">Click "Generate Preview" to create your match preview</p>
                    <p className="text-sm text-gray-500 mt-1">{team1Name} vs {team2Name}</p>
                  </div>
                </div>
              )}

              {isGenerated && isLoadingPreview && (
                <div className="aspect-video bg-gray-900/50 rounded-lg flex items-center justify-center border border-white/20">
                  <div className="text-center">
                    <Loader2 className="w-12 h-12 mx-auto mb-2 text-purple-400 animate-spin" />
                    <p className="text-gray-400">Generating comprehensive analytics...</p>
                    <p className="text-xs text-gray-500 mt-1">Loading TIR, PIV, map pools, H2H, and more</p>
                  </div>
                </div>
              )}

              {isGenerated && previewData && outputType === 'image' && (
                <div className="overflow-auto max-h-[700px] rounded-lg border border-white/10">
                  <div 
                    ref={previewRef}
                    className={`
                      ${selectedFormat === 'twitter' ? 'aspect-video' : ''}
                      ${selectedFormat === 'square' ? 'aspect-square' : ''}
                      ${selectedFormat === 'story' ? 'aspect-[9/16] max-h-[700px]' : ''}
                    `}
                  >
                    <MatchPreviewTemplate
                      data={previewData}
                      format={selectedFormat}
                      style={selectedStyle}
                      showWatermark={showWatermark}
                      metricToggles={metricToggles}
                    />
                  </div>
                </div>
              )}

              {isGenerated && previewData && outputType === 'video' && (
                <div className="rounded-lg border border-white/10 overflow-hidden">
                  <div className="aspect-video relative">
                    <Player
                      component={MatchPreviewVideo as any}
                      inputProps={{
                        team1: {
                          name: previewData.team1.name,
                          tir: previewData.team1.tir || 0,
                          logo: previewData.team1.logo || undefined,
                          players: previewData.team1.players.slice(0, 5).map(p => ({
                            name: p.name,
                            piv: p.piv || 0,
                            role: p.role || 'Support'
                          }))
                        },
                        team2: {
                          name: previewData.team2.name,
                          tir: previewData.team2.tir || 0,
                          logo: previewData.team2.logo || undefined,
                          players: previewData.team2.players.slice(0, 5).map(p => ({
                            name: p.name,
                            piv: p.piv || 0,
                            role: p.role || 'Support'
                          }))
                        },
                        team1Logo: previewData.team1.logo || undefined,
                        team2Logo: previewData.team2.logo || undefined,
                        winProbability: {
                          team1: previewData.prediction.team1WinProbability,
                          team2: previewData.prediction.team2WinProbability
                        },
                        style: selectedStyle,
                        headToHead: previewData.headToHead,
                        vetoPrediction: previewData.vetoPrediction,
                        insights: previewData.prediction.insights
                      }}
                      durationInFrames={450}
                      fps={30}
                      compositionWidth={1920}
                      compositionHeight={1080}
                      style={{
                        width: '100%',
                        height: '100%'
                      }}
                      controls
                      loop
                      autoPlay
                    />
                  </div>
                  <div className="p-3 bg-gray-900/50 border-t border-white/10">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2 text-gray-400">
                        <Video className="w-4 h-4" />
                        <span>15s animated clip @ 30fps</span>
                      </div>
                      <Badge variant="outline" className="text-xs border-yellow-500/50 text-yellow-400">
                        Preview Only - MP4 Export Coming Soon
                      </Badge>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

interface MatchPreviewTemplateProps {
  data: MatchPreviewData;
  format: TemplateFormat;
  style: TemplateStyle;
  showWatermark?: boolean;
  metricToggles: MetricToggles;
}

function MatchPreviewTemplate({ data, format, style, showWatermark = true, metricToggles }: MatchPreviewTemplateProps) {
  const effectiveToggles = getEffectiveToggles(metricToggles, format);
  
  const getStyleClasses = () => {
    switch (style) {
      case 'dark':
        return {
          bg: 'bg-gradient-to-br from-gray-900 via-black to-gray-900',
          header: 'bg-gradient-to-r from-blue-900/80 via-purple-900/80 to-red-900/80',
          accent: 'from-blue-500 to-purple-500',
          text: 'text-white',
          cardBg: 'bg-gray-800/50'
        };
      case 'vibrant':
        return {
          bg: 'bg-gradient-to-br from-purple-900 via-pink-900 to-red-900',
          header: 'bg-gradient-to-r from-blue-600/90 via-purple-600/90 to-pink-600/90',
          accent: 'from-yellow-400 to-pink-500',
          text: 'text-white',
          cardBg: 'bg-white/10'
        };
      case 'minimal':
        return {
          bg: 'bg-gray-950',
          header: 'bg-gray-900/90',
          accent: 'from-gray-400 to-gray-600',
          text: 'text-gray-100',
          cardBg: 'bg-gray-800/30'
        };
    }
  };

  const styles = getStyleClasses();
  const { team1, team2, prediction, headToHead, vetoPrediction } = data;
  
  // Get map background for all formats
  const deciderMap = vetoPrediction.decider?.mapName || vetoPrediction.team1Pick?.mapName || '';
  const mapBgUrl = getMapImage(deciderMap);
  const edgeInfo = detectEdge(prediction.team1WinProbability);

  if (format === 'story') {
    return (
      <div 
        className={`w-full h-full ${styles.bg} p-4 flex flex-col text-white relative overflow-hidden`}
        style={mapBgUrl ? { backgroundImage: `url(${mapBgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}
      >
        {mapBgUrl && <div className="absolute inset-0 bg-black/70" />}
        <div className={`relative z-10 ${styles.header} rounded-lg p-3 text-center mb-3`}>
          <div className="flex items-center justify-center gap-2">
            {edgeInfo.hasEdge && (
              <Badge className="text-xs py-0.5 bg-gradient-to-r from-green-600 to-emerald-600 border-0">
                <Zap className="w-3 h-3 mr-1" />
                {edgeInfo.edgePercentage > 0 ? '+' : ''}{edgeInfo.edgePercentage}% Edge
              </Badge>
            )}
          </div>
          <div className="text-xs uppercase tracking-wider text-gray-300 mt-1">Match Preview</div>
          <h2 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            CS2 ANALYTICS
          </h2>
        </div>

        <div className="relative z-10 flex-1 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="text-center flex-1">
              {team1.logo ? (
                <img src={team1.logo} alt={team1.name} className="w-16 h-16 object-contain mx-auto mb-1" />
              ) : (
                <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center text-2xl font-bold mx-auto mb-1">
                  {team1.name.charAt(0)}
                </div>
              )}
              <h3 className="text-lg font-bold">{team1.name}</h3>
              <div className="text-blue-400 text-xs">TIR: {team1.tir?.toFixed(1)}</div>
              <div className="text-3xl font-bold mt-1 text-blue-400">{prediction.team1WinProbability}%</div>
            </div>
            
            <div className="text-xl font-bold text-gray-500">VS</div>
            
            <div className="text-center flex-1">
              {team2.logo ? (
                <img src={team2.logo} alt={team2.name} className="w-16 h-16 object-contain mx-auto mb-1" />
              ) : (
                <div className="w-16 h-16 bg-red-600 rounded-full flex items-center justify-center text-2xl font-bold mx-auto mb-1">
                  {team2.name.charAt(0)}
                </div>
              )}
              <h3 className="text-lg font-bold">{team2.name}</h3>
              <div className="text-red-400 text-xs">TIR: {team2.tir?.toFixed(1)}</div>
              <div className="text-3xl font-bold mt-1 text-red-400">{prediction.team2WinProbability}%</div>
            </div>
          </div>

          {effectiveToggles.roster && (
          <div className="grid grid-cols-2 gap-2 mb-3">
            <div className={`${styles.cardBg} rounded-lg p-2`}>
              <div className="text-[10px] text-gray-400 mb-1 flex items-center gap-1">
                <Users className="w-3 h-3" /> {team1.name}
              </div>
              <div className="space-y-0.5">
                {team1.players.slice(0, 5).map((player, idx) => (
                  <div key={idx} className="flex justify-between text-[9px]">
                    <div className="flex items-center gap-0.5">
                      <span className={idx === 0 ? 'text-blue-300' : 'text-gray-300'}>{player.name}</span>
                      <span className="text-gray-500 text-[7px]">({player.role})</span>
                    </div>
                    <span className={idx === 0 ? 'text-blue-400 font-bold' : 'text-gray-400'}>{player.piv.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className={`${styles.cardBg} rounded-lg p-2`}>
              <div className="text-[10px] text-gray-400 mb-1 flex items-center gap-1">
                <Users className="w-3 h-3" /> {team2.name}
              </div>
              <div className="space-y-0.5">
                {team2.players.slice(0, 5).map((player, idx) => (
                  <div key={idx} className="flex justify-between text-[9px]">
                    <div className="flex items-center gap-0.5">
                      <span className={idx === 0 ? 'text-red-300' : 'text-gray-300'}>{player.name}</span>
                      <span className="text-gray-500 text-[7px]">({player.role})</span>
                    </div>
                    <span className={idx === 0 ? 'text-red-400 font-bold' : 'text-gray-400'}>{player.piv.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          )}

          {effectiveToggles.h2h && headToHead.totalMatches > 0 && (
            <div className={`${styles.cardBg} rounded-lg p-3 mb-3`}>
              <div className="text-xs text-gray-400 mb-2 flex items-center gap-1">
                <History className="w-3 h-3" />
                Head-to-Head
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-blue-400">{headToHead.team1Wins} wins</span>
                <span className="text-gray-400">{headToHead.totalMatches} matches</span>
                <span className="text-red-400">{headToHead.team2Wins} wins</span>
              </div>
            </div>
          )}

          {effectiveToggles.bo3Prediction && vetoPrediction.team1Pick && (
            <div className={`${styles.cardBg} rounded-lg p-3 mb-3`}>
              <div className="text-xs text-gray-400 mb-2 flex items-center gap-1">
                <Map className="w-3 h-3" />
                Likely Maps
              </div>
              <div className="flex justify-between text-xs">
                <div>
                  <span className="text-blue-400">Pick:</span> {vetoPrediction.team1Pick?.mapName}
                </div>
                <div>
                  <span className="text-gray-400">Decider:</span> {vetoPrediction.decider?.mapName}
                </div>
                <div>
                  <span className="text-red-400">Pick:</span> {vetoPrediction.team2Pick?.mapName}
                </div>
              </div>
            </div>
          )}

          {prediction.insights.length > 0 && (
            <div className={`${styles.cardBg} rounded-lg p-3`}>
              <div className="text-xs text-gray-400 mb-1">Key Insight</div>
              <div className="text-sm">{prediction.insights[0]}</div>
            </div>
          )}
        </div>

        {showWatermark && (
          <div className="relative z-10 mt-3 text-center text-xs text-gray-500">
            <span className="font-medium">Jumpshot</span> • PIV/TIR Analytics • {new Date().toLocaleDateString()}
          </div>
        )}
      </div>
    );
  }

  if (format === 'square') {
    return (
      <div 
        className={`w-full h-full ${styles.bg} p-6 flex flex-col text-white relative overflow-hidden`}
        style={mapBgUrl ? { backgroundImage: `url(${mapBgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}
      >
        {mapBgUrl && <div className="absolute inset-0 bg-black/70" />}
        <div className={`relative z-10 ${styles.header} rounded-lg p-4 text-center mb-4`}>
          <div className="flex items-center justify-center gap-2">
            {edgeInfo.hasEdge && (
              <Badge className="text-xs py-0.5 bg-gradient-to-r from-green-600 to-emerald-600 border-0">
                <Zap className="w-3 h-3 mr-1" />
                {edgeInfo.edgePercentage > 0 ? '+' : ''}{edgeInfo.edgePercentage}% Edge
              </Badge>
            )}
          </div>
          <div className="text-xs uppercase tracking-wider text-gray-300 mt-1">Match Preview</div>
          <h2 className="text-xl font-bold">CS2 ANALYTICS</h2>
        </div>

        <div className="relative z-10 flex-1 flex flex-col justify-center">
          <div className="flex items-center justify-center gap-8 mb-6">
            <div className="text-center flex-1">
              {team1.logo ? (
                <img src={team1.logo} alt={team1.name} className="w-24 h-24 object-contain mx-auto mb-2" />
              ) : (
                <div className="w-24 h-24 bg-blue-600 rounded-full flex items-center justify-center text-4xl font-bold mx-auto mb-2">
                  {team1.name.charAt(0)}
                </div>
              )}
              <h3 className="text-xl font-bold">{team1.name}</h3>
              <div className="text-blue-400 text-sm">TIR: {team1.tir?.toFixed(1)}</div>
              <div className="text-4xl font-bold mt-2 text-blue-400">{prediction.team1WinProbability}%</div>
            </div>

            <div className="text-3xl font-bold text-gray-500">VS</div>

            <div className="text-center flex-1">
              {team2.logo ? (
                <img src={team2.logo} alt={team2.name} className="w-24 h-24 object-contain mx-auto mb-2" />
              ) : (
                <div className="w-24 h-24 bg-red-600 rounded-full flex items-center justify-center text-4xl font-bold mx-auto mb-2">
                  {team2.name.charAt(0)}
                </div>
              )}
              <h3 className="text-xl font-bold">{team2.name}</h3>
              <div className="text-red-400 text-sm">TIR: {team2.tir?.toFixed(1)}</div>
              <div className="text-4xl font-bold mt-2 text-red-400">{prediction.team2WinProbability}%</div>
            </div>
          </div>

          {metricToggles.roster && (
          <div className="grid grid-cols-2 gap-4">
            <div className={`${styles.cardBg} rounded-lg p-3`}>
              <div className="text-xs text-gray-400 mb-2 flex items-center gap-1">
                <Users className="w-3 h-3" /> Roster
              </div>
              <div className="space-y-1">
                {team1.players.slice(0, 5).map((player, idx) => (
                  <div key={idx} className="flex justify-between text-xs">
                    <div className="flex items-center gap-1">
                      <span className={idx === 0 ? 'text-blue-300 font-medium' : 'text-gray-300'}>{player.name}</span>
                      <span className="text-gray-500 text-[10px]">({player.role})</span>
                    </div>
                    <span className={idx === 0 ? 'text-blue-400 font-bold' : 'text-gray-400'}>{player.piv.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className={`${styles.cardBg} rounded-lg p-3`}>
              <div className="text-xs text-gray-400 mb-2 flex items-center gap-1">
                <Users className="w-3 h-3" /> Roster
              </div>
              <div className="space-y-1">
                {team2.players.slice(0, 5).map((player, idx) => (
                  <div key={idx} className="flex justify-between text-xs">
                    <div className="flex items-center gap-1">
                      <span className={idx === 0 ? 'text-red-300 font-medium' : 'text-gray-300'}>{player.name}</span>
                      <span className="text-gray-500 text-[10px]">({player.role})</span>
                    </div>
                    <span className={idx === 0 ? 'text-red-400 font-bold' : 'text-gray-400'}>{player.piv.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          )}

          {metricToggles.h2h && headToHead.totalMatches > 0 && (
            <div className={`${styles.cardBg} rounded-lg p-3 mt-4 text-center`}>
              <div className="text-xs text-gray-400 mb-1">Head-to-Head Record</div>
              <div className="flex justify-center items-center gap-4">
                <span className="text-xl font-bold text-blue-400">{headToHead.team1Wins}</span>
                <span className="text-gray-500">-</span>
                <span className="text-xl font-bold text-red-400">{headToHead.team2Wins}</span>
              </div>
            </div>
          )}
        </div>

        {showWatermark && (
          <div className="relative z-10 mt-4 text-center text-xs text-gray-500">
            <span className="font-medium">Jumpshot</span> • PIV/TIR Analytics • {new Date().toLocaleDateString()}
          </div>
        )}
      </div>
    );
  }

  // Twitter format (default)
  return (
    <div 
      className={`w-full h-full ${styles.bg} text-white overflow-hidden relative`} 
      style={{ height: format === 'twitter' ? '675px' : 'auto' }}
    >
      {mapBgUrl && (
        <div 
          className="absolute inset-0 opacity-15 bg-cover bg-center"
          style={{ backgroundImage: `url(${mapBgUrl})` }}
        />
      )}
      <div className="relative z-10 h-full flex flex-col">
      <div className="p-4 h-full">
        <div className="h-full grid grid-cols-[1fr_auto_1fr] gap-4">
          <div className="flex flex-col">
            <div className="text-center mb-2">
              <div className="flex items-center justify-center mb-1">
                {team1.logo ? (
                  <img src={team1.logo} alt={team1.name} className="w-14 h-14 object-contain" />
                ) : (
                  <div className="w-14 h-14 bg-blue-600 rounded-full flex items-center justify-center text-2xl font-bold">
                    {team1.name.charAt(0)}
                  </div>
                )}
              </div>
              <h3 className="text-lg font-bold">{team1.name}</h3>
              <div className="text-blue-400 text-xs">TIR: {team1.tir?.toFixed(1)}</div>
              <div className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
                {prediction.team1WinProbability}%
              </div>
              <div className="text-xs text-gray-400">@ {probabilityToOdds(prediction.team1WinProbability)} odds</div>
            </div>
            
            <div className="flex-1 space-y-2">
              {effectiveToggles.roster && (
              <div className={`${styles.cardBg} rounded-lg p-2`}>
                <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                  <Users className="w-3 h-3" /> Roster
                </div>
                <div className="space-y-0.5">
                  {team1.players.slice(0, 5).map((player, idx) => (
                    <div key={idx} className="flex items-center justify-between text-[10px]">
                      <div className="flex items-center gap-1 flex-1 min-w-0">
                        <span className={`font-medium ${idx === 0 ? 'text-blue-300' : 'text-gray-300'} truncate`}>
                          {player.name}
                        </span>
                        <span className="text-gray-500 text-[9px]">({player.role})</span>
                      </div>
                      <span className={`${idx === 0 ? 'text-blue-400 font-bold' : 'text-gray-400'} ml-1`}>
                        {player.piv.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {effectiveToggles.mapPool && team1.mapPool.favoriteMaps.length > 0 && (
                <div className={`${styles.cardBg} rounded-lg p-2`}>
                  <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                    <Map className="w-3 h-3" /> Best Maps
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {team1.mapPool.favoriteMaps.slice(0, 3).map(map => (
                      <Badge key={map} variant="outline" className="text-xs border-blue-500/50 text-blue-300 py-0">
                        {map}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {effectiveToggles.strengths && team1.strengths.length > 0 && (
                <div className={`${styles.cardBg} rounded-lg p-2`}>
                  <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> Strengths
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {team1.strengths.slice(0, 2).map((s, i) => (
                      <Badge key={i} variant="outline" className="text-xs border-green-500/50 text-green-300 py-0">
                        {s.flag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {effectiveToggles.sideStats && team1.sideStats && (
                <div className={`${styles.cardBg} rounded-lg p-2`}>
                  <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                    <Swords className="w-3 h-3" /> Side Performance
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden flex">
                        <div 
                          className="h-full bg-red-500/80" 
                          style={{ width: `${(team1.sideStats.tSideWinRate / (team1.sideStats.tSideWinRate + team1.sideStats.ctSideWinRate)) * 100}%` }}
                        />
                        <div 
                          className="h-full bg-blue-500/80" 
                          style={{ width: `${(team1.sideStats.ctSideWinRate / (team1.sideStats.tSideWinRate + team1.sideStats.ctSideWinRate)) * 100}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[9px] mt-0.5">
                        <span className="text-red-400">T {team1.sideStats.tSideWinRate}%</span>
                        <span className="text-blue-400">CT {team1.sideStats.ctSideWinRate}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {(effectiveToggles.clutchStats || effectiveToggles.avgKD || effectiveToggles.tradeEfficiency || effectiveToggles.entryKill || effectiveToggles.consistency || effectiveToggles.rosterCost) && team1.performanceStats && (
                <div className={`${styles.cardBg} rounded-lg p-2`}>
                  <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                    <Target className="w-3 h-3" /> Performance
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-center">
                    {effectiveToggles.clutchStats && (
                      <div>
                        <div className="text-[9px] text-gray-500">Clutch</div>
                        <div className="text-[10px] font-bold text-blue-300">{team1.performanceStats.clutchRate}%</div>
                      </div>
                    )}
                    {effectiveToggles.avgKD && (
                      <div>
                        <div className="text-[9px] text-gray-500">K/D</div>
                        <div className="text-[10px] font-bold text-blue-300">{team1.performanceStats.avgKD.toFixed(2)}</div>
                      </div>
                    )}
                    {effectiveToggles.tradeEfficiency && (
                      <div>
                        <div className="text-[9px] text-gray-500">Trade</div>
                        <div className="text-[10px] font-bold text-blue-300">{Math.round(team1.performanceStats.tradeEfficiency * 100)}%</div>
                      </div>
                    )}
                    {effectiveToggles.entryKill && team1.performanceStats.entryKillRate !== undefined && (
                      <div>
                        <div className="text-[9px] text-gray-500">Entry</div>
                        <div className="text-[10px] font-bold text-blue-300">{team1.performanceStats.entryKillRate}%</div>
                      </div>
                    )}
                    {effectiveToggles.consistency && team1.performanceStats.consistency !== undefined && (
                      <div>
                        <div className="text-[9px] text-gray-500">Consist.</div>
                        <div className="text-[10px] font-bold text-blue-300">{team1.performanceStats.consistency}%</div>
                      </div>
                    )}
                    {effectiveToggles.rosterCost && team1.performanceStats.rosterCost !== undefined && (
                      <div>
                        <div className="text-[9px] text-gray-500">Cost</div>
                        <div className="text-[10px] font-bold text-blue-300">${(team1.performanceStats.rosterCost / 1000).toFixed(0)}k</div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center px-2">
            {showWatermark && (
              <div className="flex flex-col items-center mb-3">
                <img src={logoImage} alt="Jumpshot" className="h-6 w-auto mb-1" />
                <div className="text-[9px] text-gray-400 uppercase tracking-wider">
                  Match Preview powered by <span className="text-blue-400 font-medium">JumpShot</span>
                </div>
              </div>
            )}
            <div className="text-2xl font-bold text-gray-500 mb-2">VS</div>
            <div className="w-32 space-y-1">
              <div className="w-full h-1.5 bg-gray-700 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-blue-500 to-blue-400 transition-all" 
                  style={{ width: `${prediction.team1WinProbability}%` }}
                />
              </div>
              
              {effectiveToggles.factors && prediction.factors && (
                <div className={`${styles.cardBg} rounded-lg p-1.5 text-center`}>
                  <div className="text-[10px] text-gray-400 mb-0.5">Factor Breakdown</div>
                  <div className="space-y-0.5 text-[9px]">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Base</span>
                      <span className={prediction.factors.basePrediction.team1Score > prediction.factors.basePrediction.team2Score ? 'text-blue-400' : prediction.factors.basePrediction.team1Score < prediction.factors.basePrediction.team2Score ? 'text-red-400' : 'text-gray-400'}>
                        {formatFactorAdvantage(prediction.factors.basePrediction.team1Score, prediction.factors.basePrediction.team2Score)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Map</span>
                      <span className={prediction.factors.mapSpecific.team1Score > prediction.factors.mapSpecific.team2Score ? 'text-blue-400' : prediction.factors.mapSpecific.team1Score < prediction.factors.mapSpecific.team2Score ? 'text-red-400' : 'text-gray-400'}>
                        {formatFactorAdvantage(prediction.factors.mapSpecific.team1Score, prediction.factors.mapSpecific.team2Score)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Econ</span>
                      <span className={prediction.factors.economic.team1Score > prediction.factors.economic.team2Score ? 'text-blue-400' : prediction.factors.economic.team1Score < prediction.factors.economic.team2Score ? 'text-red-400' : 'text-gray-400'}>
                        {formatFactorAdvantage(prediction.factors.economic.team1Score, prediction.factors.economic.team2Score)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Momentum</span>
                      <span className={prediction.factors.momentum.team1Score > prediction.factors.momentum.team2Score ? 'text-blue-400' : prediction.factors.momentum.team1Score < prediction.factors.momentum.team2Score ? 'text-red-400' : 'text-gray-400'}>
                        {formatFactorAdvantage(prediction.factors.momentum.team1Score, prediction.factors.momentum.team2Score)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">H2H</span>
                      <span className={prediction.factors.headToHead.team1Score > prediction.factors.headToHead.team2Score ? 'text-blue-400' : prediction.factors.headToHead.team1Score < prediction.factors.headToHead.team2Score ? 'text-red-400' : 'text-gray-400'}>
                        {formatFactorAdvantage(prediction.factors.headToHead.team1Score, prediction.factors.headToHead.team2Score)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Deficiency</span>
                      <span className={prediction.factors.deficiency.team1Score > prediction.factors.deficiency.team2Score ? 'text-blue-400' : prediction.factors.deficiency.team1Score < prediction.factors.deficiency.team2Score ? 'text-red-400' : 'text-gray-400'}>
                        {formatFactorAdvantage(prediction.factors.deficiency.team1Score, prediction.factors.deficiency.team2Score)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
              
              {effectiveToggles.h2h && headToHead.totalMatches > 0 && (
                <div className={`${styles.cardBg} rounded-lg p-1.5 text-center`}>
                  <div className="text-[10px] text-gray-400">H2H</div>
                  <div className="flex justify-center items-center gap-1">
                    <span className="text-sm font-bold text-blue-400">{headToHead.team1Wins}</span>
                    <span className="text-gray-500 text-xs">-</span>
                    <span className="text-sm font-bold text-red-400">{headToHead.team2Wins}</span>
                  </div>
                </div>
              )}
              
              {effectiveToggles.bo3Prediction && (vetoPrediction.team1Pick || vetoPrediction.team2Pick || vetoPrediction.decider) && (
                <div className={`${styles.cardBg} rounded-lg p-1.5`}>
                  <div className="text-[10px] text-gray-400 mb-1 text-center flex items-center justify-center gap-1">
                    <Map className="w-3 h-3" /> BO3 Prediction
                  </div>
                  <div className="space-y-1">
                    {vetoPrediction.team1Pick && (
                      <div className="flex items-center gap-1.5">
                        <div className="w-8 h-5 rounded overflow-hidden bg-gray-700 flex-shrink-0">
                          {getMapImage(vetoPrediction.team1Pick.mapName) && (
                            <img src={getMapImage(vetoPrediction.team1Pick.mapName)!} alt={vetoPrediction.team1Pick.mapName} className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[9px] text-blue-400 truncate">{team1.name} Pick</div>
                          <div className="text-[10px] font-medium truncate">{vetoPrediction.team1Pick.mapName}</div>
                        </div>
                      </div>
                    )}
                    {vetoPrediction.team2Pick && (
                      <div className="flex items-center gap-1.5">
                        <div className="w-8 h-5 rounded overflow-hidden bg-gray-700 flex-shrink-0">
                          {getMapImage(vetoPrediction.team2Pick.mapName) && (
                            <img src={getMapImage(vetoPrediction.team2Pick.mapName)!} alt={vetoPrediction.team2Pick.mapName} className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[9px] text-red-400 truncate">{team2.name} Pick</div>
                          <div className="text-[10px] font-medium truncate">{vetoPrediction.team2Pick.mapName}</div>
                        </div>
                      </div>
                    )}
                    {vetoPrediction.decider && (
                      <div className="flex items-center gap-1.5">
                        <div className="w-8 h-5 rounded overflow-hidden bg-gray-700 flex-shrink-0">
                          {getMapImage(vetoPrediction.decider.mapName) && (
                            <img src={getMapImage(vetoPrediction.decider.mapName)!} alt={vetoPrediction.decider.mapName} className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[9px] text-purple-400 truncate">Decider</div>
                          <div className="text-[10px] font-medium truncate">{vetoPrediction.decider.mapName}</div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col">
            <div className="text-center mb-2">
              <div className="flex items-center justify-center mb-1">
                {team2.logo ? (
                  <img src={team2.logo} alt={team2.name} className="w-14 h-14 object-contain" />
                ) : (
                  <div className="w-14 h-14 bg-red-600 rounded-full flex items-center justify-center text-2xl font-bold">
                    {team2.name.charAt(0)}
                  </div>
                )}
              </div>
              <h3 className="text-lg font-bold">{team2.name}</h3>
              <div className="text-red-400 text-xs">TIR: {team2.tir?.toFixed(1)}</div>
              <div className="text-3xl font-bold bg-gradient-to-r from-red-400 to-pink-400 bg-clip-text text-transparent">
                {prediction.team2WinProbability}%
              </div>
              <div className="text-xs text-gray-400">@ {probabilityToOdds(prediction.team2WinProbability)} odds</div>
            </div>
            
            <div className="flex-1 space-y-2">
              {effectiveToggles.roster && (
              <div className={`${styles.cardBg} rounded-lg p-2`}>
                <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                  <Users className="w-3 h-3" /> Roster
                </div>
                <div className="space-y-0.5">
                  {team2.players.slice(0, 5).map((player, idx) => (
                    <div key={idx} className="flex items-center justify-between text-[10px]">
                      <div className="flex items-center gap-1 flex-1 min-w-0">
                        <span className={`font-medium ${idx === 0 ? 'text-red-300' : 'text-gray-300'} truncate`}>
                          {player.name}
                        </span>
                        <span className="text-gray-500 text-[9px]">({player.role})</span>
                      </div>
                      <span className={`${idx === 0 ? 'text-red-400 font-bold' : 'text-gray-400'} ml-1`}>
                        {player.piv.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {effectiveToggles.mapPool && team2.mapPool.favoriteMaps.length > 0 && (
                <div className={`${styles.cardBg} rounded-lg p-2`}>
                  <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                    <Map className="w-3 h-3" /> Best Maps
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {team2.mapPool.favoriteMaps.slice(0, 3).map(map => (
                      <Badge key={map} variant="outline" className="text-xs border-red-500/50 text-red-300 py-0">
                        {map}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {effectiveToggles.strengths && team2.strengths.length > 0 && (
                <div className={`${styles.cardBg} rounded-lg p-2`}>
                  <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> Strengths
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {team2.strengths.slice(0, 2).map((s, i) => (
                      <Badge key={i} variant="outline" className="text-xs border-green-500/50 text-green-300 py-0">
                        {s.flag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {effectiveToggles.sideStats && team2.sideStats && (
                <div className={`${styles.cardBg} rounded-lg p-2`}>
                  <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                    <Swords className="w-3 h-3" /> Side Performance
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden flex">
                        <div 
                          className="h-full bg-red-500/80" 
                          style={{ width: `${(team2.sideStats.tSideWinRate / (team2.sideStats.tSideWinRate + team2.sideStats.ctSideWinRate)) * 100}%` }}
                        />
                        <div 
                          className="h-full bg-blue-500/80" 
                          style={{ width: `${(team2.sideStats.ctSideWinRate / (team2.sideStats.tSideWinRate + team2.sideStats.ctSideWinRate)) * 100}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[9px] mt-0.5">
                        <span className="text-red-400">T {team2.sideStats.tSideWinRate}%</span>
                        <span className="text-blue-400">CT {team2.sideStats.ctSideWinRate}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {(effectiveToggles.clutchStats || effectiveToggles.avgKD || effectiveToggles.tradeEfficiency || effectiveToggles.entryKill || effectiveToggles.consistency || effectiveToggles.rosterCost) && team2.performanceStats && (
                <div className={`${styles.cardBg} rounded-lg p-2`}>
                  <div className="text-xs text-gray-400 mb-1 flex items-center gap-1">
                    <Target className="w-3 h-3" /> Performance
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-center">
                    {effectiveToggles.clutchStats && (
                      <div>
                        <div className="text-[9px] text-gray-500">Clutch</div>
                        <div className="text-[10px] font-bold text-red-300">{team2.performanceStats.clutchRate}%</div>
                      </div>
                    )}
                    {effectiveToggles.avgKD && (
                      <div>
                        <div className="text-[9px] text-gray-500">K/D</div>
                        <div className="text-[10px] font-bold text-red-300">{team2.performanceStats.avgKD.toFixed(2)}</div>
                      </div>
                    )}
                    {effectiveToggles.tradeEfficiency && (
                      <div>
                        <div className="text-[9px] text-gray-500">Trade</div>
                        <div className="text-[10px] font-bold text-red-300">{Math.round(team2.performanceStats.tradeEfficiency * 100)}%</div>
                      </div>
                    )}
                    {effectiveToggles.entryKill && team2.performanceStats.entryKillRate !== undefined && (
                      <div>
                        <div className="text-[9px] text-gray-500">Entry</div>
                        <div className="text-[10px] font-bold text-red-300">{team2.performanceStats.entryKillRate}%</div>
                      </div>
                    )}
                    {effectiveToggles.consistency && team2.performanceStats.consistency !== undefined && (
                      <div>
                        <div className="text-[9px] text-gray-500">Consist.</div>
                        <div className="text-[10px] font-bold text-red-300">{team2.performanceStats.consistency}%</div>
                      </div>
                    )}
                    {effectiveToggles.rosterCost && team2.performanceStats.rosterCost !== undefined && (
                      <div>
                        <div className="text-[9px] text-gray-500">Cost</div>
                        <div className="text-[10px] font-bold text-red-300">${(team2.performanceStats.rosterCost / 1000).toFixed(0)}k</div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        
      </div>
      </div>
    </div>
  );
}
