import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '@/components/ui/tooltip';
import { Progress } from '@/components/ui/progress';
import { InfoIcon, TrendingUp, Activity, Users, Shield } from 'lucide-react';
import { PlayerWithPIV, TeamWithTIR } from '@shared/schema';

// Normalize team name for fuzzy matching (mirrors backend logic)
function normalizeTeamName(teamName: string): string {
  const normalized = teamName.toLowerCase().trim();
  
  const aliases: Record<string, string> = {
    // Natus Vincere variants
    'navi': 'natus vincere',
    'natus vincere': 'natus vincere',
    'na\'vi': 'natus vincere',
    
    // Ninjas in Pyjamas variants
    'nip': 'ninjas in pyjamas',
    'ninjas in pyjamas': 'ninjas in pyjamas',
    
    // FaZe Clan variants
    'faze': 'faze clan',
    'faze clan': 'faze clan',
    
    // BIG variants
    'big': 'big clan',
    'big clan': 'big clan',
    
    // OG variants
    'og': 'og esport',
    'og esport': 'og esport',
    
    // Virtus.pro variants
    'vp': 'virtus.pro',
    'virtus.pro': 'virtus.pro',
    
    // Spirit variants
    'spirit': 'team spirit',
    'team spirit': 'team spirit',
    
    // Vitality variants
    'vitality': 'team vitality',
    'team vitality': 'team vitality',
    
    // Liquid variants
    'liquid': 'team liquid',
    'team liquid': 'team liquid',
    
    // MOUZ variants
    'mouz': 'mousesports',
    'mousesports': 'mousesports',
    'mouse': 'mousesports',
    
    // GamerLegion variants
    'gl': 'gamerlegion',
    'gamerlegion': 'gamerlegion',
    'gamer legion': 'gamerlegion',
    
    // Falcons variants
    'falcons': 'team falcons',
    'team falcons': 'team falcons',
    
    // Monte variants
    'monte': 'monte esports',
    'monte esports': 'monte esports',
    
    // Additional common teams
    'ence': 'ence esports',
    'ence esports': 'ence esports',
    'astralis': 'astralis',
    'g2': 'g2 esports',
    'g2 esports': 'g2 esports',
    'heroic': 'heroic',
    'cloud9': 'cloud9',
    'c9': 'cloud9',
    'complexity': 'complexity gaming',
    'complexity gaming': 'complexity gaming',
    'col': 'complexity gaming'
  };
  
  return aliases[normalized] || normalized;
}

// Check if team names match using fuzzy comparison
function teamNamesMatch(teamName1: string, teamName2: string): boolean {
  if (!teamName1 || !teamName2) return false;
  
  const norm1 = normalizeTeamName(teamName1);
  const norm2 = normalizeTeamName(teamName2);
  
  // Exact match
  if (norm1 === norm2) return true;
  
  // Partial match (either contains the other)
  return norm1.includes(norm2) || norm2.includes(norm1);
}

export interface ConfidenceRating {
  teamA: TeamConfidenceRating;
  teamB: TeamConfidenceRating;
}

export interface TeamConfidenceRating {
  medianWinProbability: number;
  confidenceInterval: {
    lower: number;
    upper: number;
  };
  confidenceFactors: {
    historicalConsistency: number;
    recentForm: number;
    playerStability: number;
    h2hWinRate: number;
  };
  overallConfidence: number;
}

// Match history for a single team
interface MatchHistoryItem {
  file_id: string;
  match_name: string;
  map_name: string;
  match_date: string;
  winner_team_id: number;
  defeated_team_id: number;
  winner_score: number;
  defeated_score: number;
  game_number: string;
  event_id: string;
  winner_team_name?: string;
  defeated_team_name?: string;
}

// Prediction result interface (subset of full PredictionResult from MatchPredictorPage)
interface PredictionResultSubset {
  factors?: {
    headToHead?: {
      data?: {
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
      };
    };
  };
  team1MatchHistory?: MatchHistoryItem[];
  team2MatchHistory?: MatchHistoryItem[];
}

interface ConfidenceRatingSystemProps {
  teamA: TeamWithTIR;
  teamB: TeamWithTIR;
  playersA?: PlayerWithPIV[];
  playersB?: PlayerWithPIV[];
  predictionResult?: PredictionResultSubset;
}

export default function ConfidenceRatingSystem({ 
  teamA, 
  teamB, 
  playersA = [],
  playersB = [],
  predictionResult
}: ConfidenceRatingSystemProps) {
  // Calculate confidence ratings based on team and player data
  const [activeTab, setActiveTab] = useState<'interval' | 'factors'>('interval');
  
  // Calculate our confidence rating using the available data
  const confidenceRating = calculateConfidenceRating(teamA, teamB, playersA, playersB, predictionResult);
  
  return (
    <Card className="w-full border-blue-900/30 glassmorphism overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-400" />
            Match Confidence Rating
          </CardTitle>
          <div className="flex gap-2">
            <button 
              className={`px-3 py-1 text-sm rounded-full ${activeTab === 'interval' ? 'bg-blue-900/40 text-blue-200' : 'bg-transparent text-gray-400'}`}
              onClick={() => setActiveTab('interval')}
            >
              Win Probability
            </button>
            <button 
              className={`px-3 py-1 text-sm rounded-full ${activeTab === 'factors' ? 'bg-blue-900/40 text-blue-200' : 'bg-transparent text-gray-400'}`}
              onClick={() => setActiveTab('factors')}
            >
              Confidence Factors
            </button>
          </div>
        </div>
        <CardDescription>
          {activeTab === 'interval' 
            ? 'Probabilistic outcome with confidence intervals' 
            : 'Factors affecting prediction reliability'}
        </CardDescription>
      </CardHeader>
      
      <CardContent>
        {activeTab === 'interval' ? (
          <WinProbabilityView 
            teamA={teamA}
            teamB={teamB}
            confidenceRating={confidenceRating}
          />
        ) : (
          <ConfidenceFactorsView 
            teamA={teamA}
            teamB={teamB}
            confidenceRating={confidenceRating}
            predictionResult={predictionResult}
          />
        )}
      </CardContent>
    </Card>
  );
}

function WinProbabilityView({ 
  teamA, 
  teamB, 
  confidenceRating 
}: { 
  teamA: TeamWithTIR, 
  teamB: TeamWithTIR,
  confidenceRating: ConfidenceRating
}) {
  const { teamA: ratingA, teamB: ratingB } = confidenceRating;
  
  // Calculate for visualization
  const medianA = ratingA.medianWinProbability * 100;
  const lowerA = ratingA.confidenceInterval.lower * 100;
  const upperA = ratingA.confidenceInterval.upper * 100;
  
  const medianB = ratingB.medianWinProbability * 100;
  const lowerB = ratingB.confidenceInterval.lower * 100;
  const upperB = ratingB.confidenceInterval.upper * 100;
  
  // Determine ranges for visualization
  const confSpreadA = upperA - lowerA;
  const confSpreadB = upperB - lowerB;
  
  return (
    <div className="space-y-8">
      <div className="flex items-center justify-center text-center mb-6">
        <p className="text-sm text-blue-200">
          Displayed as ranges to reflect inherent uncertainty in predictions
        </p>
      </div>
      
      {/* Team A Probability */}
      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 bg-blue-900/30 rounded-full flex items-center justify-center text-sm">
              {teamA.name.substring(0, 2)}
            </div>
            <span className="font-medium">{teamA.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <ConfidenceIndicator confidence={ratingA.overallConfidence} />
            <span className="font-bold">
              {Math.round(lowerA)}% - {Math.round(upperA)}%
            </span>
          </div>
        </div>
        
        <div className="relative h-10 w-full bg-gray-800 rounded-md overflow-hidden">
          <motion.div 
            className="absolute h-full bg-gradient-to-r from-blue-900/20 to-blue-900/60 rounded-l-md"
            style={{ left: `${lowerA}%`, width: `${confSpreadA}%` }}
            initial={{ width: 0 }}
            animate={{ width: `${confSpreadA}%` }}
            transition={{ duration: 1 }}
          />
          <motion.div
            className="absolute h-full w-1 bg-blue-400"
            style={{ left: `${medianA}%` }}
            initial={{ left: "0%" }}
            animate={{ left: `${medianA}%` }}
            transition={{ duration: 1 }}
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-sm font-bold text-blue-100">
              {Math.round(medianA)}% median
            </span>
          </div>
        </div>
        
        <div className="flex justify-between text-xs text-gray-400">
          <span>Pessimistic</span>
          <span>Median</span>
          <span>Optimistic</span>
        </div>
      </div>
      
      {/* Team B Probability */}
      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 bg-blue-900/30 rounded-full flex items-center justify-center text-sm">
              {teamB.name.substring(0, 2)}
            </div>
            <span className="font-medium">{teamB.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <ConfidenceIndicator confidence={ratingB.overallConfidence} />
            <span className="font-bold">
              {Math.round(lowerB)}% - {Math.round(upperB)}%
            </span>
          </div>
        </div>
        
        <div className="relative h-10 w-full bg-gray-800 rounded-md overflow-hidden">
          <motion.div 
            className="absolute h-full bg-gradient-to-r from-purple-900/20 to-purple-900/60 rounded-l-md"
            style={{ left: `${lowerB}%`, width: `${confSpreadB}%` }}
            initial={{ width: 0 }}
            animate={{ width: `${confSpreadB}%` }}
            transition={{ duration: 1 }}
          />
          <motion.div
            className="absolute h-full w-1 bg-purple-400"
            style={{ left: `${medianB}%` }}
            initial={{ left: "0%" }}
            animate={{ left: `${medianB}%` }}
            transition={{ duration: 1 }}
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-sm font-bold text-purple-100">
              {Math.round(medianB)}% median
            </span>
          </div>
        </div>
        
        <div className="flex justify-between text-xs text-gray-400">
          <span>Pessimistic</span>
          <span>Median</span>
          <span>Optimistic</span>
        </div>
      </div>
      
      <div className="pt-4 border-t border-gray-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <InfoIcon className="h-4 w-4 text-blue-300" />
            <span className="text-sm text-gray-300">
              Prediction Confidence
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-blue-300">
              {getConfidenceLabel(ratingA.overallConfidence)}
            </span>
            <span className="text-xs">vs</span>
            <span className="text-sm font-medium text-purple-300">
              {getConfidenceLabel(ratingB.overallConfidence)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ConfidenceFactorsView({ 
  teamA,
  teamB,
  confidenceRating,
  predictionResult
}: { 
  teamA: TeamWithTIR, 
  teamB: TeamWithTIR, 
  confidenceRating: ConfidenceRating,
  predictionResult?: PredictionResultSubset
}) {
  const { teamA: ratingA, teamB: ratingB } = confidenceRating;
  
  // Extract H2H data to detect "no matchup history" state
  const h2hData = predictionResult?.factors?.headToHead?.data;
  const hasMatchupHistory = h2hData && h2hData.totalMatches > 0;
  
  // Define factors with icons and descriptions
  const confidenceFactors = [
    {
      id: 'historicalConsistency',
      name: 'Overall Win Rate',
      subtitle: 'All Matches',
      description: 'Win-loss percentage across all available match history',
      icon: Shield,
      valueA: ratingA.confidenceFactors.historicalConsistency * 100,
      valueB: ratingB.confidenceFactors.historicalConsistency * 100,
    },
    {
      id: 'recentForm',
      name: 'Recent Form',
      subtitle: 'Last 10 Matches',
      description: 'Win rate from last 10 matches against all opponents',
      icon: TrendingUp,
      valueA: ratingA.confidenceFactors.recentForm * 100,
      valueB: ratingB.confidenceFactors.recentForm * 100,
    },
    {
      id: 'h2hWinRate',
      name: 'Matchup History',
      subtitle: 'Head-to-Head Record',
      description: 'Head-to-head win rate specifically between these two teams',
      icon: Activity,
      valueA: ratingA.confidenceFactors.h2hWinRate * 100,
      valueB: ratingB.confidenceFactors.h2hWinRate * 100,
    }
  ];
  
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 mb-2">
        <div className="text-center">
          <div className="h-8 w-8 bg-blue-900/30 rounded-full flex items-center justify-center text-sm mx-auto">
            {teamA.name.substring(0, 2)}
          </div>
          <div className="text-sm font-medium mt-1">{teamA.name}</div>
        </div>
        <div className="text-center">
          <div className="h-8 w-8 bg-blue-900/30 rounded-full flex items-center justify-center text-sm mx-auto">
            {teamB.name.substring(0, 2)}
          </div>
          <div className="text-sm font-medium mt-1">{teamB.name}</div>
        </div>
      </div>
      
      {confidenceFactors.map(factor => (
        <div key={factor.id} className="space-y-2">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="cursor-help">
                  <div className="flex items-center gap-2">
                    <factor.icon className="h-4 w-4 text-blue-400" />
                    <span className="text-sm font-medium">{factor.name}</span>
                  </div>
                  <div className="text-xs text-gray-400 ml-6">({factor.subtitle})</div>
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p className="text-xs max-w-xs">{factor.description}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          
          {/* Show "No matchup history" state for H2H when no data available */}
          {factor.id === 'h2hWinRate' && !hasMatchupHistory ? (
            <div className="col-span-2 bg-gray-900/30 rounded-lg p-4 border border-gray-800">
              <div className="flex items-center justify-center gap-2 text-gray-400">
                <InfoIcon className="h-4 w-4" />
                <span className="text-sm">No previous matches found</span>
              </div>
              <p className="text-xs text-gray-500 text-center mt-2">
                These teams have not faced each other in available match data
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-2 gap-3">
            {/* Team A */}
            <div className="relative bg-gray-900/50 rounded-lg p-3 border border-gray-800">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-medium text-gray-400">{teamA.name}</span>
                <span className="text-sm font-bold text-blue-300">{Math.round(factor.valueA)}%</span>
              </div>
              <div className="relative h-4 bg-gray-800 rounded-md overflow-hidden">
                <motion.div 
                  className="h-full bg-gradient-to-r from-blue-600 to-blue-400 rounded-md"
                  style={{ width: `${factor.valueA}%` }}
                  initial={{ width: 0 }}
                  animate={{ width: `${factor.valueA}%` }}
                  transition={{ duration: 0.8, delay: 0.1 }}
                />
              </div>
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-xs text-gray-500">{getConfidenceLabel(factor.valueA/100)}</span>
                <div className={`text-xs px-1.5 py-0.5 rounded ${
                  factor.valueA >= 70 ? 'bg-green-900/40 text-green-300' :
                  factor.valueA >= 50 ? 'bg-yellow-900/40 text-yellow-300' :
                  'bg-red-900/40 text-red-300'
                }`}>
                  {factor.valueA >= 70 ? 'High' : factor.valueA >= 50 ? 'Moderate' : 'Low'}
                </div>
              </div>
            </div>
            
            {/* Team B */}
            <div className="relative bg-gray-900/50 rounded-lg p-3 border border-gray-800">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-medium text-gray-400">{teamB.name}</span>
                <span className="text-sm font-bold text-purple-300">{Math.round(factor.valueB)}%</span>
              </div>
              <div className="relative h-4 bg-gray-800 rounded-md overflow-hidden">
                <motion.div 
                  className="h-full bg-gradient-to-r from-purple-600 to-purple-400 rounded-md"
                  style={{ width: `${factor.valueB}%` }}
                  initial={{ width: 0 }}
                  animate={{ width: `${factor.valueB}%` }}
                  transition={{ duration: 0.8, delay: 0.1 }}
                />
              </div>
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-xs text-gray-500">{getConfidenceLabel(factor.valueB/100)}</span>
                <div className={`text-xs px-1.5 py-0.5 rounded ${
                  factor.valueB >= 70 ? 'bg-green-900/40 text-green-300' :
                  factor.valueB >= 50 ? 'bg-yellow-900/40 text-yellow-300' :
                  'bg-red-900/40 text-red-300'
                }`}>
                  {factor.valueB >= 70 ? 'High' : factor.valueB >= 50 ? 'Moderate' : 'Low'}
                </div>
              </div>
            </div>
          </div>
          )}
        </div>
      ))}
      
      <div className="pt-4 border-t border-gray-800 mt-6">
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium">Overall Prediction Confidence</span>
          <div className="flex items-center gap-2">
            <ConfidenceIndicator confidence={ratingA.overallConfidence} />
            <span className="text-sm">vs</span>
            <ConfidenceIndicator confidence={ratingB.overallConfidence} />
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper component for confidence indicator
function ConfidenceIndicator({ confidence }: { confidence: number }) {
  return (
    <div className={`px-2 py-0.5 rounded-full text-xs ${getConfidenceColorClass(confidence)}`}>
      {getConfidenceLabel(confidence)}
    </div>
  );
}

// Calculate overall win rate based on all match history
// Returns 0-1 where 1 = 100% win rate, 0 = 0% win rate
function calculateOverallWinRate(matches: MatchHistoryItem[], teamName: string): number {
  if (matches.length === 0) return 0.5; // No data = neutral
  
  // Normalize team name for comparison
  const normalizedTeamName = teamName.toLowerCase().replace(/\s+/g, '').replace(/team/gi, '');
  
  // Count wins by checking if this team is the winner
  const wins = matches.filter(match => {
    if (!match.winner_team_name) return false;
    const normalizedWinner = match.winner_team_name.toLowerCase().replace(/\s+/g, '').replace(/team/gi, '');
    return normalizedWinner.includes(normalizedTeamName) || normalizedTeamName.includes(normalizedWinner);
  }).length;
  
  return wins / matches.length;
}

// Calculate recent form based on win rate from last N matches across all opponents
// Returns 0-1 where 1 = all wins, 0 = all losses
function calculateRecentForm(matches: MatchHistoryItem[], teamName: string, numMatches: number = 10): number {
  if (matches.length === 0) return 0.5; // No data = neutral
  
  const recentMatches = matches.slice(0, Math.min(numMatches, matches.length));
  
  // Normalize team name for comparison
  const normalizedTeamName = teamName.toLowerCase().replace(/\s+/g, '').replace(/team/gi, '');
  
  // Count wins by checking if this team is the winner
  const wins = recentMatches.filter(match => {
    if (!match.winner_team_name) return false;
    const normalizedWinner = match.winner_team_name.toLowerCase().replace(/\s+/g, '').replace(/team/gi, '');
    return normalizedWinner.includes(normalizedTeamName) || normalizedTeamName.includes(normalizedWinner);
  }).length;
  
  return wins / recentMatches.length;
}

// Helper functions
function getConfidenceLabel(confidence: number): string {
  if (confidence >= 0.8) return 'Very High';
  if (confidence >= 0.6) return 'High';
  if (confidence >= 0.4) return 'Moderate';
  if (confidence >= 0.2) return 'Low';
  return 'Very Low';
}

function getConfidenceColorClass(confidence: number): string {
  if (confidence >= 0.8) return 'bg-green-900/30 text-green-300';
  if (confidence >= 0.6) return 'bg-blue-900/30 text-blue-300';
  if (confidence >= 0.4) return 'bg-yellow-900/30 text-yellow-300';
  if (confidence >= 0.2) return 'bg-orange-900/30 text-orange-300';
  return 'bg-red-900/30 text-red-300';
}

// Calculate confidence ratings based on team data
function calculateConfidenceRating(
  teamA: TeamWithTIR,
  teamB: TeamWithTIR,
  playersA: PlayerWithPIV[] = [],
  playersB: PlayerWithPIV[] = [],
  predictionResult?: any
): ConfidenceRating {
  // TIR is Team Impact Rating, use that as base win probability
  let medianProbA = teamA.tir > 0 && teamB.tir > 0 
    ? teamA.tir / (teamA.tir + teamB.tir)
    : 0.5;
    
  // Ensure it's in 0-1 range
  medianProbA = Math.max(0.1, Math.min(0.9, medianProbA));
  
  // Extract data from prediction result
  const h2hData = predictionResult?.factors?.headToHead?.data;
  const team1History = predictionResult?.team1MatchHistory || [];
  const team2History = predictionResult?.team2MatchHistory || [];
  
  // 1. OVERALL WIN RATE - W/L percentage across ALL matches
  // Actual win rate from complete match history
  const historicalConsistencyA = calculateOverallWinRate(team1History, teamA.name);
  const historicalConsistencyB = calculateOverallWinRate(team2History, teamB.name);
  
  // 2. RECENT FORM - Win rate from last 10 matches across ALL opponents
  const recentFormA = calculateRecentForm(team1History, teamA.name, 10);
  const recentFormB = calculateRecentForm(team2History, teamB.name, 10);
  
  // 3. MATCHUP HISTORY - H2H win rate specifically between these two teams
  const h2hWinRateA = h2hData && h2hData.totalMatches > 0 ? (h2hData.team1WinRate || 0) : 0.5;
  const h2hWinRateB = h2hData && h2hData.totalMatches > 0 ? (1 - (h2hData.team1WinRate || 0)) : 0.5;
  
  // Player stability - based on consistency metrics of individual players
  const playerStabilityA = calculatePlayerStability(playersA);
  const playerStabilityB = calculatePlayerStability(playersB);
  
  // Calculate overall confidence as weighted average of factors
  // H2H win rate contributes to confidence - higher win rate = higher confidence
  const overallConfidenceA = (
    historicalConsistencyA * 0.4 + 
    recentFormA * 0.3 + 
    h2hWinRateA * 0.15 + 
    playerStabilityA * 0.15
  );
  
  const overallConfidenceB = (
    historicalConsistencyB * 0.4 + 
    recentFormB * 0.3 + 
    h2hWinRateB * 0.15 + 
    playerStabilityB * 0.15
  );
  
  // Confidence interval width should be inverse to our confidence
  // Lower confidence = wider interval
  const intervalWidthA = 0.4 * (1 - overallConfidenceA);
  const intervalWidthB = 0.4 * (1 - overallConfidenceB);
  
  // Calculate confidence intervals
  const lowerA = Math.max(0.05, medianProbA - intervalWidthA / 2);
  const upperA = Math.min(0.95, medianProbA + intervalWidthA / 2);
  
  // For team B, we derive from team A's probability
  const medianProbB = 1 - medianProbA;
  const lowerB = Math.max(0.05, medianProbB - intervalWidthB / 2);
  const upperB = Math.min(0.95, medianProbB + intervalWidthB / 2);
  
  return {
    teamA: {
      medianWinProbability: medianProbA,
      confidenceInterval: {
        lower: lowerA,
        upper: upperA
      },
      confidenceFactors: {
        historicalConsistency: historicalConsistencyA,
        recentForm: recentFormA,
        playerStability: playerStabilityA,
        h2hWinRate: h2hWinRateA
      },
      overallConfidence: overallConfidenceA
    },
    teamB: {
      medianWinProbability: medianProbB,
      confidenceInterval: {
        lower: lowerB,
        upper: upperB
      },
      confidenceFactors: {
        historicalConsistency: historicalConsistencyB,
        recentForm: recentFormB,
        playerStability: playerStabilityB,
        h2hWinRate: h2hWinRateB
      },
      overallConfidence: overallConfidenceB
    }
  };
}

// Calculate player stability based on consistency metrics in PIV
function calculatePlayerStability(players: PlayerWithPIV[]): number {
  if (players.length === 0) return 0.5;
  
  // Use ICF (Individual Consistency Factor) from players to determine stability
  const avgConsistency = players.reduce((sum, player) => {
    return sum + (player.metrics?.icf?.value || 0); 
  }, 0) / players.length;
  
  // Scale to 0-1 range and ensure it's in bounds
  return Math.max(0.1, Math.min(0.9, avgConsistency * 1.2));
}