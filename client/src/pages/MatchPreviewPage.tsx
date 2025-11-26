import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TeamWithTIR, PlayerWithPIV, PlayerRole } from '@shared/schema';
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
  Percent,
  Video,
  Image as ImageIcon,
  Play,
  Pause
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Player } from '@remotion/player';
import { MatchPreviewVideo, matchPreviewComposition } from '@/components/video/MatchPreviewVideo';

type TemplateFormat = 'twitter' | 'square' | 'story';
type TemplateStyle = 'dark' | 'vibrant' | 'minimal';
type OutputType = 'image' | 'video';

interface TeamImages {
  logo: string | null;
  players: Array<{ name: string; image: string | null }>;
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
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  
  const [team1Images, setTeam1Images] = useState<TeamImages | null>(null);
  const [team2Images, setTeam2Images] = useState<TeamImages | null>(null);
  const [isLoadingImages, setIsLoadingImages] = useState(false);
  
  const previewRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const { data: teams, isLoading: isLoadingTeams } = useQuery<TeamWithTIR[]>({
    queryKey: ['/api/teams'],
  });

  const team1 = teams?.find(t => t.name === team1Name);
  const team2 = teams?.find(t => t.name === team2Name);
  const isLoadingTeam1 = isLoadingTeams && !!team1Name;
  const isLoadingTeam2 = isLoadingTeams && !!team2Name;

  useEffect(() => {
    const fetchTeamImages = async () => {
      if (!team1Name || !team2Name) return;
      
      setIsLoadingImages(true);
      try {
        const [team1Result, team2Result] = await Promise.all([
          fetch(`/api/hltv/team-logo/${encodeURIComponent(team1Name)}`).then(r => r.json()).catch(() => ({ logo: null })),
          fetch(`/api/hltv/team-logo/${encodeURIComponent(team2Name)}`).then(r => r.json()).catch(() => ({ logo: null }))
        ]);
        
        setTeam1Images({ logo: team1Result.logo || null, players: [] });
        setTeam2Images({ logo: team2Result.logo || null, players: [] });
      } catch (error) {
        console.error('Error fetching team images:', error);
      } finally {
        setIsLoadingImages(false);
      }
    };
    
    fetchTeamImages();
  }, [team1Name, team2Name]);

  const hasSelectedTeams = !!team1Name && !!team2Name;
  const hasCompleteData = hasSelectedTeams && team1 && team2;
  const isDataLoading = isLoadingTeam1 || isLoadingTeam2 || isLoadingImages;

  const calculateFormulaPrediction = () => {
    if (!team1 || !team2) return { team1: 50, team2: 50 };
    
    const team1TIR = team1.tir || 0;
    const team2TIR = team2.tir || 0;
    const totalTIR = team1TIR + team2TIR;
    
    if (totalTIR === 0) return { team1: 50, team2: 50 };
    
    const team1Prob = Math.round((team1TIR / totalTIR) * 100);
    const team2Prob = 100 - team1Prob;
    
    return { team1: team1Prob, team2: team2Prob };
  };

  const getKeyInsights = () => {
    if (!team1 || !team2) return [];
    
    const insights: string[] = [];
    const prediction = calculateFormulaPrediction();
    
    if (prediction.team1 > 60) {
      insights.push(`${team1.name} favored with ${prediction.team1}% win probability`);
    } else if (prediction.team2 > 60) {
      insights.push(`${team2.name} favored with ${prediction.team2}% win probability`);
    } else {
      insights.push("Close matchup expected - could go either way");
    }
    
    const team1StarPlayer = team1.players.sort((a, b) => (b.piv || 0) - (a.piv || 0))[0];
    const team2StarPlayer = team2.players.sort((a, b) => (b.piv || 0) - (a.piv || 0))[0];
    
    if (team1StarPlayer && team2StarPlayer) {
      if ((team1StarPlayer.piv || 0) > (team2StarPlayer.piv || 0) * 1.2) {
        insights.push(`${team1StarPlayer.name} (${team1.name}) has star player advantage`);
      } else if ((team2StarPlayer.piv || 0) > (team1StarPlayer.piv || 0) * 1.2) {
        insights.push(`${team2StarPlayer.name} (${team2.name}) has star player advantage`);
      }
    }
    
    const avgTIR = (team1.tir + team2.tir) / 2;
    if (avgTIR > 70) {
      insights.push("High-level matchup between top-tier teams");
    }
    
    return insights;
  };

  const handleGenerate = () => {
    if (hasCompleteData) {
      setIsGenerated(true);
    }
  };

  const handleReset = () => {
    setIsGenerated(false);
    setTeam1Name(undefined);
    setTeam2Name(undefined);
    setTeam1Images(null);
    setTeam2Images(null);
    setIsVideoPlaying(false);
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
      link.download = `${team1?.name}_vs_${team2?.name}_match_preview_${selectedFormat}.png`;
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
        const file = new File([blob], `${team1?.name}_vs_${team2?.name}_match_preview.png`, { type: 'image/png' });
        
        await navigator.share({
          title: `CS2 Match Preview: ${team1?.name} vs ${team2?.name}`,
          text: `Check out this CS2 match preview! ${team1?.name} vs ${team2?.name}`,
          files: [file]
        });
        
        toast({
          title: "Shared successfully",
          description: "Your match preview has been shared",
        });
      } else {
        await navigator.clipboard.writeText(
          `CS2 Match Preview: ${team1?.name} vs ${team2?.name} | Generated by CS2 Analytics Platform`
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

  const prediction = calculateFormulaPrediction();
  const insights = getKeyInsights();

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
          Create visually compelling, shareable match previews for Twitter, Instagram, and Stories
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
                        key={team.id} 
                        value={team.name}
                        disabled={team.name === team2Name}
                      >
                        {team.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {team1 && (
                  <div className="flex items-center gap-2 p-2 bg-blue-900/20 rounded-md">
                    {team1Images?.logo ? (
                      <img src={team1Images.logo} alt={team1.name} className="w-8 h-8 object-contain" />
                    ) : (
                      <div className="w-8 h-8 bg-blue-600 rounded flex items-center justify-center text-xs font-bold">
                        {team1.name.charAt(0)}
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-medium">{team1.name}</div>
                      <div className="text-xs text-blue-400">TIR: {team1.tir?.toFixed(1) || 'N/A'}</div>
                    </div>
                  </div>
                )}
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
                        key={team.id} 
                        value={team.name}
                        disabled={team.name === team1Name}
                      >
                        {team.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {team2 && (
                  <div className="flex items-center gap-2 p-2 bg-red-900/20 rounded-md">
                    {team2Images?.logo ? (
                      <img src={team2Images.logo} alt={team2.name} className="w-8 h-8 object-contain" />
                    ) : (
                      <div className="w-8 h-8 bg-red-600 rounded flex items-center justify-center text-xs font-bold">
                        {team2.name.charAt(0)}
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-medium">{team2.name}</div>
                      <div className="text-xs text-red-400">TIR: {team2.tir?.toFixed(1) || 'N/A'}</div>
                    </div>
                  </div>
                )}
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
                </div>
              )}

              {outputType === 'video' && (
                <div className="p-3 bg-blue-900/20 rounded-lg border border-blue-500/20">
                  <div className="text-sm text-blue-300 mb-1 flex items-center gap-2">
                    <Video className="w-4 h-4" />
                    Animated Preview
                  </div>
                  <p className="text-xs text-gray-400">
                    3-second animated clip in 16:9 format. Preview in browser, MP4 export coming soon.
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
            </CardContent>
          </Card>

          <div className="space-y-2">
            {!isGenerated ? (
              <Button 
                className="w-full" 
                onClick={handleGenerate}
                disabled={!hasCompleteData || isDataLoading}
                data-testid="btn-generate"
              >
                {isDataLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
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
                  disabled={isDownloading}
                  data-testid="btn-download"
                >
                  {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                  Download
                </Button>
                <Button 
                  variant="outline" 
                  className="flex-1"
                  onClick={handleShare}
                  disabled={isSharing}
                  data-testid="btn-share"
                >
                  {isSharing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Share2 className="mr-2 h-4 w-4" />}
                  Share
                </Button>
              </div>
            )}
          </div>

          {hasCompleteData && (
            <Card className="glassmorphism border-white/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-green-400" />
                  Quick Insights
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {insights.map((insight, i) => (
                  <div key={i} className="text-xs text-gray-300 flex items-start gap-2">
                    <span className="text-blue-400">•</span>
                    {insight}
                  </div>
                ))}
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
                  ? 'Your match preview is ready to download or share' 
                  : 'Select two teams and generate a preview'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!hasCompleteData && !isGenerated && (
                <div className="aspect-video bg-gray-900/50 rounded-lg flex items-center justify-center border border-dashed border-white/20">
                  <div className="text-center text-gray-500">
                    <Users className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>Select two teams to preview</p>
                  </div>
                </div>
              )}

              {hasCompleteData && !isGenerated && (
                <div className="aspect-video bg-gray-900/50 rounded-lg flex items-center justify-center border border-dashed border-white/20">
                  <div className="text-center">
                    <Eye className="w-12 h-12 mx-auto mb-2 text-purple-400 opacity-50" />
                    <p className="text-gray-400">Click "Generate Preview" to create your match preview</p>
                    <p className="text-sm text-gray-500 mt-1">{team1Name} vs {team2Name}</p>
                  </div>
                </div>
              )}

              {isGenerated && hasCompleteData && outputType === 'image' && (
                <div className="overflow-auto max-h-[600px] rounded-lg border border-white/10">
                  <div 
                    ref={previewRef}
                    className={`
                      ${selectedFormat === 'twitter' ? 'aspect-video' : ''}
                      ${selectedFormat === 'square' ? 'aspect-square' : ''}
                      ${selectedFormat === 'story' ? 'aspect-[9/16] max-h-[600px]' : ''}
                    `}
                  >
                    <MatchPreviewTemplate
                      team1={team1}
                      team2={team2}
                      team1Logo={team1Images?.logo}
                      team2Logo={team2Images?.logo}
                      prediction={prediction}
                      format={selectedFormat}
                      style={selectedStyle}
                    />
                  </div>
                </div>
              )}

              {isGenerated && hasCompleteData && outputType === 'video' && (
                <div className="rounded-lg border border-white/10 overflow-hidden">
                  <div className="aspect-video relative">
                    <Player
                      component={MatchPreviewVideo as any}
                      inputProps={{
                        team1: {
                          name: team1.name,
                          tir: team1.tir || 0,
                          players: team1.players.map(p => ({
                            name: p.name,
                            piv: p.piv || 0,
                            role: p.tRole || 'Support'
                          }))
                        },
                        team2: {
                          name: team2.name,
                          tir: team2.tir || 0,
                          players: team2.players.map(p => ({
                            name: p.name,
                            piv: p.piv || 0,
                            role: p.tRole || 'Support'
                          }))
                        },
                        team1Logo: team1Images?.logo || undefined,
                        team2Logo: team2Images?.logo || undefined,
                        winProbability: prediction,
                        style: selectedStyle
                      }}
                      durationInFrames={matchPreviewComposition.durationInFrames}
                      fps={matchPreviewComposition.fps}
                      compositionWidth={matchPreviewComposition.width}
                      compositionHeight={matchPreviewComposition.height}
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
                        <span>3s animated clip @ 30fps</span>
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
  team1: TeamWithTIR;
  team2: TeamWithTIR;
  team1Logo: string | null | undefined;
  team2Logo: string | null | undefined;
  prediction: { team1: number; team2: number };
  format: TemplateFormat;
  style: TemplateStyle;
}

function MatchPreviewTemplate({ 
  team1, 
  team2, 
  team1Logo, 
  team2Logo, 
  prediction, 
  format, 
  style 
}: MatchPreviewTemplateProps) {
  const getStyleClasses = () => {
    switch (style) {
      case 'dark':
        return {
          bg: 'bg-gradient-to-br from-gray-900 via-black to-gray-900',
          header: 'bg-gradient-to-r from-blue-900/80 via-purple-900/80 to-red-900/80',
          accent: 'from-blue-500 to-purple-500',
          text: 'text-white'
        };
      case 'vibrant':
        return {
          bg: 'bg-gradient-to-br from-purple-900 via-pink-900 to-red-900',
          header: 'bg-gradient-to-r from-blue-600/90 via-purple-600/90 to-pink-600/90',
          accent: 'from-yellow-400 to-pink-500',
          text: 'text-white'
        };
      case 'minimal':
        return {
          bg: 'bg-gray-950',
          header: 'bg-gray-900/90',
          accent: 'from-gray-400 to-gray-600',
          text: 'text-gray-100'
        };
    }
  };

  const styles = getStyleClasses();
  const team1Star = team1.players.sort((a, b) => (b.piv || 0) - (a.piv || 0))[0];
  const team2Star = team2.players.sort((a, b) => (b.piv || 0) - (a.piv || 0))[0];

  if (format === 'story') {
    return (
      <div className={`w-full h-full ${styles.bg} p-6 flex flex-col`}>
        <div className={`${styles.header} rounded-lg p-4 text-center mb-4`}>
          <div className="text-xs uppercase tracking-wider text-gray-300">Match Preview</div>
          <h2 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            CS2 ANALYTICS
          </h2>
        </div>

        <div className="flex-1 flex flex-col justify-center space-y-6">
          <div className="flex flex-col items-center">
            {team1Logo ? (
              <img src={team1Logo} alt={team1.name} className="w-24 h-24 object-contain mb-2" />
            ) : (
              <div className="w-24 h-24 bg-blue-600 rounded-full flex items-center justify-center text-4xl font-bold mb-2">
                {team1.name.charAt(0)}
              </div>
            )}
            <h3 className="text-2xl font-bold text-white">{team1.name}</h3>
            <div className="text-blue-400 text-sm">TIR: {team1.tir?.toFixed(1) || 'N/A'}</div>
            <div className="text-4xl font-bold mt-2 bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
              {prediction.team1}%
            </div>
          </div>

          <div className="flex items-center justify-center">
            <div className="text-3xl font-bold text-gray-500">VS</div>
          </div>

          <div className="flex flex-col items-center">
            {team2Logo ? (
              <img src={team2Logo} alt={team2.name} className="w-24 h-24 object-contain mb-2" />
            ) : (
              <div className="w-24 h-24 bg-red-600 rounded-full flex items-center justify-center text-4xl font-bold mb-2">
                {team2.name.charAt(0)}
              </div>
            )}
            <h3 className="text-2xl font-bold text-white">{team2.name}</h3>
            <div className="text-red-400 text-sm">TIR: {team2.tir?.toFixed(1) || 'N/A'}</div>
            <div className="text-4xl font-bold mt-2 bg-gradient-to-r from-red-400 to-pink-400 bg-clip-text text-transparent">
              {prediction.team2}%
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div className="bg-gray-800/50 rounded-lg p-3">
            <div className="text-xs text-gray-400 mb-1">Star Players</div>
            <div className="flex justify-between">
              <div className="text-sm">
                <span className="text-blue-400">{team1Star?.name}</span>
                <span className="text-gray-500 ml-1">({team1Star?.piv?.toFixed(1) || 'N/A'})</span>
              </div>
              <div className="text-sm">
                <span className="text-red-400">{team2Star?.name}</span>
                <span className="text-gray-500 ml-1">({team2Star?.piv?.toFixed(1) || 'N/A'})</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 text-center text-xs text-gray-500">
          CS2 Analytics Platform • {new Date().toLocaleDateString()}
        </div>
      </div>
    );
  }

  if (format === 'square') {
    return (
      <div className={`w-full h-full ${styles.bg} p-6 flex flex-col`}>
        <div className={`${styles.header} rounded-lg p-4 text-center mb-4`}>
          <h2 className="text-xl font-bold">MATCH PREVIEW</h2>
        </div>

        <div className="flex-1 flex items-center justify-center">
          <div className="flex items-center gap-8">
            <div className="text-center">
              {team1Logo ? (
                <img src={team1Logo} alt={team1.name} className="w-28 h-28 object-contain mx-auto mb-2" />
              ) : (
                <div className="w-28 h-28 bg-blue-600 rounded-full flex items-center justify-center text-5xl font-bold mx-auto mb-2">
                  {team1.name.charAt(0)}
                </div>
              )}
              <h3 className="text-xl font-bold">{team1.name}</h3>
              <div className="text-3xl font-bold mt-2 text-blue-400">{prediction.team1}%</div>
            </div>

            <div className="text-3xl font-bold text-gray-500">VS</div>

            <div className="text-center">
              {team2Logo ? (
                <img src={team2Logo} alt={team2.name} className="w-28 h-28 object-contain mx-auto mb-2" />
              ) : (
                <div className="w-28 h-28 bg-red-600 rounded-full flex items-center justify-center text-5xl font-bold mx-auto mb-2">
                  {team2.name.charAt(0)}
                </div>
              )}
              <h3 className="text-xl font-bold">{team2.name}</h3>
              <div className="text-3xl font-bold mt-2 text-red-400">{prediction.team2}%</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mt-4">
          <div className="bg-gray-800/50 rounded-lg p-3 text-center">
            <div className="text-xs text-gray-400">Star Player</div>
            <div className="text-sm font-medium text-blue-300">{team1Star?.name}</div>
            <div className="text-lg font-bold">{team1Star?.piv?.toFixed(1) || 'N/A'} PIV</div>
          </div>
          <div className="bg-gray-800/50 rounded-lg p-3 text-center">
            <div className="text-xs text-gray-400">Star Player</div>
            <div className="text-sm font-medium text-red-300">{team2Star?.name}</div>
            <div className="text-lg font-bold">{team2Star?.piv?.toFixed(1) || 'N/A'} PIV</div>
          </div>
        </div>

        <div className="mt-4 text-center text-xs text-gray-500">
          CS2 Analytics Platform • {new Date().toLocaleDateString()}
        </div>
      </div>
    );
  }

  return (
    <div className={`w-full h-full ${styles.bg}`}>
      <div className={`${styles.header} p-4 flex items-center justify-between`}>
        <div>
          <div className="text-xs uppercase tracking-wider text-gray-300">Match Preview</div>
          <h2 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            CS2 ANALYTICS
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="border-white/30">
            <Zap className="w-3 h-3 mr-1" />
            Live Analysis
          </Badge>
        </div>
      </div>

      <div className="p-6 flex items-center h-[calc(100%-80px)]">
        <div className="flex items-center justify-center w-full gap-8">
          <div className="text-center flex-1">
            <div className="flex flex-col items-center">
              {team1Logo ? (
                <img src={team1Logo} alt={team1.name} className="w-24 h-24 object-contain mb-2" />
              ) : (
                <div className="w-24 h-24 bg-blue-600 rounded-full flex items-center justify-center text-4xl font-bold mb-2">
                  {team1.name.charAt(0)}
                </div>
              )}
              <h3 className="text-2xl font-bold">{team1.name}</h3>
              <div className="text-sm text-blue-400">TIR: {team1.tir?.toFixed(1) || 'N/A'}</div>
            </div>
            <div className="mt-4">
              <div className="text-5xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
                {prediction.team1}%
              </div>
              <div className="text-xs text-gray-400 mt-1">Win Probability</div>
            </div>
            
            <div className="mt-4 bg-gray-800/50 rounded-lg p-3 inline-block">
              <div className="text-xs text-gray-400">Star Player</div>
              <div className="text-lg font-medium text-blue-300">{team1Star?.name}</div>
              <div className="text-2xl font-bold">{team1Star?.piv?.toFixed(1) || 'N/A'}</div>
            </div>
          </div>

          <div className="text-center">
            <div className="text-4xl font-bold text-gray-500 mb-4">VS</div>
            <div className="w-32 h-2 bg-gray-700 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-blue-500 to-blue-400" 
                style={{ width: `${prediction.team1}%` }}
              />
            </div>
          </div>

          <div className="text-center flex-1">
            <div className="flex flex-col items-center">
              {team2Logo ? (
                <img src={team2Logo} alt={team2.name} className="w-24 h-24 object-contain mb-2" />
              ) : (
                <div className="w-24 h-24 bg-red-600 rounded-full flex items-center justify-center text-4xl font-bold mb-2">
                  {team2.name.charAt(0)}
                </div>
              )}
              <h3 className="text-2xl font-bold">{team2.name}</h3>
              <div className="text-sm text-red-400">TIR: {team2.tir?.toFixed(1) || 'N/A'}</div>
            </div>
            <div className="mt-4">
              <div className="text-5xl font-bold bg-gradient-to-r from-red-400 to-pink-400 bg-clip-text text-transparent">
                {prediction.team2}%
              </div>
              <div className="text-xs text-gray-400 mt-1">Win Probability</div>
            </div>
            
            <div className="mt-4 bg-gray-800/50 rounded-lg p-3 inline-block">
              <div className="text-xs text-gray-400">Star Player</div>
              <div className="text-lg font-medium text-red-300">{team2Star?.name}</div>
              <div className="text-2xl font-bold">{team2Star?.piv?.toFixed(1) || 'N/A'}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute bottom-4 left-0 right-0 text-center text-xs text-gray-500">
        CS2 Analytics Platform • Formula-Based Prediction • {new Date().toLocaleDateString()}
      </div>
    </div>
  );
}
