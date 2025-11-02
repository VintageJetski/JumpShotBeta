import { useState, useEffect, useMemo } from "react";
import { DragDropContext, Draggable, Droppable, DropResult } from "react-beautiful-dnd";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle,
  CardDescription,
  CardFooter
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Search, Users, Trash2, RefreshCw, PlusCircle, UserSearch, ArrowLeft } from "lucide-react";
import RoleBadge from "@/components/ui/role-badge";
import { PlayerRole } from "@shared/types";
import { 
  calculatePlayerScoutData, 
  PlayerScoutData, 
  PlayerWithCurrentData, 
  TeamWithCurrentData 
} from "@/lib/scoutCalculator";
import { TeamAnalyticsEngine } from "@/lib/advancedTeamAnalytics";
import TeamAnalytics from "./TeamAnalytics";
import DeficiencyPanel, { DeficiencyAnalysis } from "./DeficiencyPanel";
import { formatContractPrice } from "@/lib/playerValuation";

// Define player with scout data interface
interface PlayerWithScout extends PlayerWithCurrentData, PlayerScoutData {
  price?: number;
  contractPrice?: number;
  isAffordable?: boolean;
}

// Define a position interface for the squad builder
interface Position {
  id: string;
  name: string;
  role: PlayerRole;
  player: PlayerWithScout | null;
}

// Enhanced FIT calculation with role-specific scaling and TIR integration
const calculateAuthenticFitScore = (
  player: PlayerWithScout, 
  position: Position, 
  currentTeamPlayers: PlayerWithScout[],
  teams: TeamWithCurrentData[]
): number => {
  // Check for PIV data in correct fields (teams API uses tSidePIV/ctSidePIV)
  const tPIV = player.tPIV || player.tSidePIV || 0;
  const ctPIV = player.ctPIV || player.ctSidePIV || 0;

  const playerOverallPIV = (tPIV + ctPIV) / 2;
  const positionRole = position.role;
  
  // 1. Role-Specific Base Scaling (Dynamic baselines based on role impact)
  let roleMultiplier = 40; // Default
  let roleBonus = 0;
  
  // Declare baseFIT variable at the start
  let baseFIT: number;
  
  // IGLs now have integrated PIV values (tactical + leadership already combined)
  // Use integrated PIV calculation without special IGL bonuses
  if (positionRole === PlayerRole.IGL && player.isIGL) {
    roleMultiplier = 60; // IGL role multiplier
    baseFIT = Math.round(playerOverallPIV * roleMultiplier);
  } else {
    // Regular role calculations
    switch (positionRole) {
      case PlayerRole.AWP:
        roleMultiplier = 50; // High impact role
        if (player.tRole === PlayerRole.AWP || player.ctRole === PlayerRole.AWP) roleBonus += 8;
        break;
      case PlayerRole.IGL:
        roleMultiplier = 60;
        // No special bonus - IGL value comes from integrated PIV
        break;
      case PlayerRole.Spacetaker:
        roleMultiplier = 40;
        if (player.tRole === PlayerRole.Spacetaker) roleBonus += 6;
        break;
      case PlayerRole.Support:
        roleMultiplier = 35;
        // Utility bonus based on authentic utility damage
        const utilityBonus = Math.min(8, Math.floor((player.rawStats?.totalUtilityDamage || 0) / 200));
        roleBonus += utilityBonus + (player.ctRole === PlayerRole.Support ? 5 : 0);
        break;
      case PlayerRole.Anchor:
        roleMultiplier = 38;
        if (player.ctRole === PlayerRole.Anchor) roleBonus += 7;
        break;
      case PlayerRole.Support: // Rotator role
        roleMultiplier = 37;
        if (player.ctRole === PlayerRole.Support) roleBonus += 5;
        break;
      case PlayerRole.Lurker:
        roleMultiplier = 42;
        if (player.tRole === PlayerRole.Lurker) roleBonus += 6;
        break;
    }
    
    // Use regular calculation for non-IGL roles
    baseFIT = Math.round(playerOverallPIV * roleMultiplier);
  }
  
  // 2. TIR Synergy Multiplier
  const isCurrentTeamPlayer = currentTeamPlayers.some(p => p.name === player.name || p.id === player.id);
  let tirMultiplier = 1.0;
  let teamTIR = 0;
  
  if (isCurrentTeamPlayer) {
    // Use current team's TIR
    const currentTeam = currentTeamPlayers[0]?.team;
    if (currentTeam) {
      const teamData = teams.find(t => t.name === currentTeam);
      if (teamData?.tir) {
        teamTIR = teamData.tir;
      }
    }
  } else {
    // Use target team's TIR for replacement calculations
    if (currentTeamPlayers.length > 0) {
      const targetTeam = currentTeamPlayers[0]?.team;
      if (targetTeam) {
        const teamData = teams.find(t => t.name === targetTeam);
        if (teamData?.tir) {
          teamTIR = teamData.tir;
        }
      }
    }
  }
  
  // Apply TIR scaling
  if (teamTIR >= 0.8) {
    tirMultiplier = 1.1; // Elite teams boost player potential
  } else if (teamTIR >= 0.5) {
    tirMultiplier = 1.0; // Stable teams maintain player level
  } else {
    tirMultiplier = 0.85; // Poor teams drag down performance
  }
  
  baseFIT = Math.round(baseFIT * tirMultiplier);
  
  // 3. Performance Tier Bonuses (amplify skill differences)
  let performanceBonus = 0;
  if (playerOverallPIV >= 0.95) {
    performanceBonus = 15; // Elite players
  } else if (playerOverallPIV >= 0.85) {
    performanceBonus = 8; // High-tier players
  } else if (playerOverallPIV <= 0.65) {
    performanceBonus = -10; // Struggling players
  }
  
  // 4. Role Chemistry Matrix (authentic tournament-based)
  let chemistryBonus = 0;
  if (currentTeamPlayers.length > 0) {
    const currentRoles = currentTeamPlayers.map(p => {
      // Player already has PIV data from team API - use T-side role
      return p.tRole || 'Unknown';
    });
    
    // Complementary role bonuses
    if (positionRole === PlayerRole.Support && currentRoles.includes(PlayerRole.AWP)) chemistryBonus += 5;
    if (positionRole === PlayerRole.Anchor && currentRoles.includes(PlayerRole.IGL)) chemistryBonus += 4;
    if (positionRole === PlayerRole.Spacetaker && currentRoles.includes(PlayerRole.Support)) chemistryBonus += 3;
    
    // Role conflict penalties
    if (positionRole === PlayerRole.IGL && currentRoles.includes(PlayerRole.IGL)) chemistryBonus -= 8;
    if (positionRole === PlayerRole.AWP && currentRoles.filter(r => r === PlayerRole.AWP).length >= 1) chemistryBonus -= 6;
  }
  
  // 5. Side Balance Bonus
  let balanceBonus = 0;
  const sideBalance = Math.abs(tPIV - ctPIV);
  if (sideBalance < 0.1) balanceBonus = 4; // Well-balanced players
  else if (sideBalance > 0.25) balanceBonus = -3; // One-sided players
  
  // Calculate final score
  const finalScore = Math.round(baseFIT + roleBonus + performanceBonus + chemistryBonus + balanceBonus);
  
  // Debug logging for IGL calculations
  if (positionRole === PlayerRole.IGL || player.tRole === PlayerRole.IGL) {
    console.log(`🎯 IGL FIT Debug for ${player.name}:`, {
      positionRole,
      playerRole: player.tRole,
      roleMultiplier,
      baseFIT,
      roleBonus,
      performanceBonus,
      chemistryBonus,
      balanceBonus,
      finalScore,
      playerOverallPIV
    });
  }
  
  // 6. Sigmoid compression to 30-99 range
  const compressed = 30 + (69 * (1 / (1 + Math.exp(-(finalScore - 50) / 15))));
  
  return Math.round(Math.max(30, Math.min(99, compressed)));
};

// Helper function to aggregate team clutch stats from individual players
const aggregateTeamClutchStats = (teamPlayers: PlayerWithScout[]): any => {
  const clutchStats = {
    totalClutches: 0,
    clutchesWon: 0,
    clutchConversionRate: 0,
    clutchByScenario: {
      '1v1': { attempts: 0, wins: 0, rate: 0 },
      '1v2': { attempts: 0, wins: 0, rate: 0 },
      '1v3': { attempts: 0, wins: 0, rate: 0 },
      '1v4+': { attempts: 0, wins: 0, rate: 0 }
    },
    clutchBySide: {
      ct: { attempts: 0, wins: 0, rate: 0 },
      t: { attempts: 0, wins: 0, rate: 0 }
    }
  };

  for (const player of teamPlayers) {
    // Aggregate overall stats
    clutchStats.totalClutches += player.clutchAttempts || 0;
    clutchStats.clutchesWon += player.clutchWins || 0;

    // Aggregate scenario stats
    if (player.clutchByScenario) {
      for (const scenario of ['1v1', '1v2', '1v3', '1v4+'] as const) {
        const playerScenario = player.clutchByScenario[scenario];
        if (playerScenario) {
          clutchStats.clutchByScenario[scenario].attempts += playerScenario.attempts || 0;
          clutchStats.clutchByScenario[scenario].wins += playerScenario.wins || 0;
        }
      }
    }
  }

  // Calculate rates
  clutchStats.clutchConversionRate = clutchStats.totalClutches > 0 
    ? (clutchStats.clutchesWon / clutchStats.totalClutches) * 100 
    : 0;

  for (const scenario of ['1v1', '1v2', '1v3', '1v4+'] as const) {
    const scenarioData = clutchStats.clutchByScenario[scenario];
    scenarioData.rate = scenarioData.attempts > 0 
      ? (scenarioData.wins / scenarioData.attempts) * 100 
      : 0;
  }

  return clutchStats;
};

interface TeamChemistrySimulatorProps {
  selectedPlayerId?: string | null;
}

export default function TeamChemistrySimulator({ selectedPlayerId = null }: TeamChemistrySimulatorProps) {
  const [selectedTeam, setSelectedTeam] = useState<TeamWithCurrentData | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<PlayerRole | "ANY">("ANY");
  const [isSearchDialogOpen, setIsSearchDialogOpen] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState<string | null>(null);
  const [teamSynergy, setTeamSynergy] = useState<number>(0);
  const [teamChemistry, setTeamChemistry] = useState<number[]>([]);
  const [replacementSuggestions, setReplacementSuggestions] = useState<PlayerWithScout[]>([]);
  
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Phase 3: Budget Constraint System
  const [teamBudget, setTeamBudget] = useState<number>(1500000); // Default $1.5M
  
  // Phase 4: Deficiency Analysis
  const [deficiencyAnalysis, setDeficiencyAnalysis] = useState<DeficiencyAnalysis | null>(null);
  const [isAnalyzingDeficiencies, setIsAnalyzingDeficiencies] = useState(false);

  // Fetch teams data using POST endpoint with component weights (like Dashboard does)
  const { data: teams, isLoading: isLoadingTeams, refetch: refetchTeams } = useQuery<TeamWithCurrentData[]>({
    queryKey: ['/api/enhanced/teams', 'with-weights'],
    queryFn: async () => {
      console.log('🎯 Scout: Fetching PIV weightings first...');
      
      // Step 1: Fetch PIV component weights
      const pivResponse = await fetch('/api/piv-weightings');
      if (!pivResponse.ok) {
        throw new Error(`PIV weightings fetch failed: ${pivResponse.statusText}`);
      }
      
      const pivWeightings = await pivResponse.json();
      console.log('✅ Scout: PIV weightings loaded:', Object.keys(pivWeightings.componentWeights).length, 'components');
      
      // Step 2: Call teams API with component weights via POST
      const requestBody = {
        components: pivWeightings.componentWeights,
        weights: pivWeightings.formulaWeights,
        eventFilter: 'All Events'
      };
      
      console.log('🚀 Scout: Fetching teams with PIV weights via POST...');
      
      const teamsResponse = await fetch('/api/enhanced/teams', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });
      
      if (!teamsResponse.ok) {
        const errorData = await teamsResponse.json().catch(() => ({}));
        throw new Error(`Teams API failed: ${teamsResponse.status} - ${errorData.message || teamsResponse.statusText}`);
      }
      
      const teamsData = await teamsResponse.json();
      console.log('✅ Scout: Teams loaded:', Array.isArray(teamsData) ? `${teamsData.length} teams` : typeof teamsData);
      
      return teamsData;
    },
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 10 * 60 * 1000, // 10 minutes
    refetchOnWindowFocus: true,
  });

  // Fetch players data using POST endpoint with component weights (like Dashboard does)
  const { data: players, isLoading: isLoadingPlayers, refetch: refetchPlayers } = useQuery<PlayerWithCurrentData[]>({
    queryKey: ['/api/enhanced/players', 'with-weights'],
    queryFn: async () => {
      console.log('🎯 Scout: Fetching PIV weightings for players...');
      
      // Step 1: Fetch PIV component weights
      const pivResponse = await fetch('/api/piv-weightings');
      if (!pivResponse.ok) {
        throw new Error(`PIV weightings fetch failed: ${pivResponse.statusText}`);
      }
      
      const pivWeightings = await pivResponse.json();
      console.log('✅ Scout: PIV weightings loaded for players:', Object.keys(pivWeightings.componentWeights).length, 'components');
      
      // Step 2: Call players API with component weights via POST
      const requestBody = {
        components: pivWeightings.componentWeights,
        weights: pivWeightings.formulaWeights,
        eventFilter: 'All Events'
      };
      
      console.log('🚀 Scout: Fetching players with PIV weights via POST...');
      
      const playersResponse = await fetch('/api/players', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });
      
      if (!playersResponse.ok) {
        const errorData = await playersResponse.json().catch(() => ({}));
        throw new Error(`Players API failed: ${playersResponse.status} - ${errorData.message || playersResponse.statusText}`);
      }
      
      const playersData = await playersResponse.json();
      console.log('✅ Scout: Players loaded:', Array.isArray(playersData) ? `${playersData.length} players` : typeof playersData);
      
      // Ensure we always return an array
      if (!Array.isArray(playersData)) {
        console.error('⚠️ Expected array but got:', typeof playersData, playersData);
        throw new Error('Invalid data format: expected array of players');
      }
      
      return playersData;
    },
    staleTime: 30 * 1000, // 30 seconds  
    gcTime: 10 * 60 * 1000, // 10 minutes
    refetchOnWindowFocus: true,
  });

  // Teams already include PlayerWithPIV data - no separate PIV fetch needed
  
  // Manual refresh function for scout data
  const handleRefreshData = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refetchTeams(), refetchPlayers()]);
      toast({
        title: "Data Refreshed",
        description: "Scout data has been updated with latest calculations",
      });
    } catch (error) {
      toast({
        title: "Refresh Failed", 
        description: "Failed to refresh scout data",
        variant: "destructive"
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  // Calculate scout metrics using team players (already have PIV data)
  const playersWithScoutMetrics = useMemo(() => {
    if (!players || !selectedTeam) return [];
    
    return players.map((player) => {
      // Ensure player has required PIV fields for scout calculation
      // Fall back to tSidePIV/ctSidePIV if tPIV/ctPIV aren't present (critical for weighted PIV)
      const tPIV = player.tPIV ?? player.tSidePIV ?? 0;
      const ctPIV = player.ctPIV ?? player.ctSidePIV ?? 0;
      
      const playerWithCorrectFields = {
        ...player,
        tPIV,
        ctPIV,
        piv: player.piv || (tPIV + ctPIV) / 2,
      };
      
      // Use the updated scout calculator with authentic data
      const scoutData = calculatePlayerScoutData(playerWithCorrectFields, selectedTeam, players);
      
      // Return player with calculated scout data 
      return {
        ...playerWithCorrectFields,
        ...scoutData,
      } as PlayerWithScout;
    });
  }, [players, selectedTeam]);

  // Filter players based on search and filters for replacement
  const filteredPlayers = useMemo(() => {
    if (!playersWithScoutMetrics) return [];
    
    return playersWithScoutMetrics
      .filter((player: PlayerWithScout) => {
        // Don't show players already in the lineup
        const existingPlayerIds = positions
          .filter(p => p.player !== null)
          .map(p => p.player?.id);
        
        if (existingPlayerIds.includes(player.id)) {
          return false;
        }
        
        // Apply role filter
        if (roleFilter !== "ANY") {
          if (selectedPosition) {
            const position = positions.find(p => p.id === selectedPosition);
            if (position && position.role !== player.tRole && 
                player.tRole !== position.role && 
                player.ctRole !== position.role) {
              return false;
            }
          } else if (player.tRole !== roleFilter && 
                    player.tRole !== roleFilter && 
                    player.ctRole !== roleFilter) {
            return false;
          }
        }
        
        // Apply search filter
        if (searchQuery && !player.name.toLowerCase().includes(searchQuery.toLowerCase())) {
          return false;
        }
        
        return true;
      })
      .sort((a: PlayerWithScout, b: PlayerWithScout) => b.scoutMetrics.overall - a.scoutMetrics.overall);
  }, [playersWithScoutMetrics, roleFilter, searchQuery, positions, selectedPosition]);

  // Phase 3: Budget Calculations
  const currentTeamSalary = useMemo(() => {
    return positions.reduce((total, position) => {
      const playerPrice = position.player?.price || position.player?.contractPrice || 0;
      return total + playerPrice;
    }, 0);
  }, [positions]);

  const availableBudget = teamBudget - currentTeamSalary;

  // Check if a player fits within the budget (accounting for position replacement)
  const canAffordPlayer = (player: PlayerWithScout, positionId?: string): boolean => {
    const playerPrice = player.price || player.contractPrice || 0;
    
    // If replacing an existing player, add their salary back to available budget
    let effectiveAvailableBudget = availableBudget;
    if (positionId) {
      const position = positions.find(p => p.id === positionId);
      if (position?.player) {
        const currentPlayerPrice = position.player.price || position.player.contractPrice || 0;
        effectiveAvailableBudget += currentPlayerPrice;
      }
    }
    
    return effectiveAvailableBudget >= playerPrice;
  };

  // Filter players by budget in addition to other filters (accounting for selected position)
  const budgetFilteredPlayers = useMemo(() => {
    return filteredPlayers.map(player => ({
      ...player,
      isAffordable: canAffordPlayer(player, selectedPosition || undefined)
    }));
  }, [filteredPlayers, availableBudget, selectedPosition, positions]);

  // Initialize positions when team is selected
  useEffect(() => {
    if (selectedTeam) {
      // Create positions based on team roles
      const newPositions: Position[] = [];
      
      // Create default positions based on common CS2 roles
      newPositions.push({ id: "pos-1", name: "IGL", role: PlayerRole.IGL, player: null });
      newPositions.push({ id: "pos-2", name: "AWP", role: PlayerRole.AWP, player: null });
      newPositions.push({ id: "pos-3", name: "Entry", role: PlayerRole.Spacetaker, player: null });
      newPositions.push({ id: "pos-4", name: "Support", role: PlayerRole.Support, player: null });
      newPositions.push({ id: "pos-5", name: "Lurker", role: PlayerRole.Lurker, player: null });
      
      // Populate with current team players (already have PIV data)
      if (selectedTeam.players && selectedTeam.players.length > 0) {
        selectedTeam.players.forEach((teamPlayer, index) => {
          if (index < newPositions.length) {
            // Find scout metrics for this player
            const playerWithScout = playersWithScoutMetrics.find(p => 
              p.name === teamPlayer.name || p.id === teamPlayer.id
            );
            
            if (playerWithScout) {
              // Merge team player data (with tPIV/ctPIV) and scout metrics
              newPositions[index].player = {
                ...teamPlayer, // Keep original PIV data from team
                ...playerWithScout, // Add scout metrics
                tPIV: teamPlayer.tPIV || playerWithScout.tPIV || 0,
                ctPIV: teamPlayer.ctPIV || playerWithScout.ctPIV || 0
              } as PlayerWithScout;
              
              // Set position role based on player's T-side role
              if (teamPlayer.tRole) {
                newPositions[index].role = teamPlayer.tRole as PlayerRole;
              }
            }
          }
        });
      }
      
      setPositions(newPositions);
      calculateTeamChemistry(newPositions);
    }
  }, [selectedTeam, playersWithScoutMetrics]);
  
  // Handle selectedPlayerId when it changes
  useEffect(() => {
    // Make sure we have a team selected and players loaded
    if (selectedPlayerId && players && positions.length > 0) {
      const selectedPlayer = players.find(p => p.id === selectedPlayerId);
      
      if (selectedPlayer) {
        // Find the first empty position
        const emptyPositionIndex = positions.findIndex(p => p.player === null);
        
        if (emptyPositionIndex !== -1) {
          // Create a copy of positions
          const newPositions = [...positions];
          
          // Find the player with scout metrics
          const playerWithScout = playersWithScoutMetrics.find(p => p.id === selectedPlayerId);
          
          if (playerWithScout) {
            // Add the player to the empty position
            newPositions[emptyPositionIndex].player = playerWithScout;
            
            // Try to match the position role with the player's T-side role
            if (playerWithScout.tRole) {
              newPositions[emptyPositionIndex].role = playerWithScout.tRole;
            }
            
            // Update positions
            setPositions(newPositions);
            calculateTeamChemistry(newPositions);
            
            toast({
              title: "Player Added",
              description: `${playerWithScout.name} has been added to the ${newPositions[emptyPositionIndex].name} position.`,
            });
          }
        } else {
          toast({
            title: "Team Full",
            description: "Remove a player first to add a new one.",
            variant: "destructive"
          });
        }
      }
    }
  }, [selectedPlayerId, players, playersWithScoutMetrics, positions, toast]);

  // Phase 4: Auto-analyze deficiencies when team composition changes
  useEffect(() => {
    const analyzeDeficiencies = async () => {
      const currentPlayers = positions
        .filter(p => p.player !== null)
        .map(p => p.player!);
      
      if (currentPlayers.length === 0) {
        setDeficiencyAnalysis(null);
        return;
      }
      
      setIsAnalyzingDeficiencies(true);
      
      try {
        const response = await fetch('/api/scout/analyze-deficiencies', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ players: currentPlayers })
        });
        
        if (response.ok) {
          const analysis = await response.json();
          setDeficiencyAnalysis(analysis);
        }
      } catch (error) {
        console.error('Failed to analyze deficiencies:', error);
      } finally {
        setIsAnalyzingDeficiencies(false);
      }
    };
    
    analyzeDeficiencies();
  }, [positions]);

  // Handle team selection
  const handleTeamSelect = (teamName: string) => {
    const team = teams?.find(t => t.name === teamName) || null;
    setSelectedTeam(team);
  };

  // Handle drag and drop of players
  const handleDragEnd = (result: DropResult) => {
    const { source, destination } = result;
    
    // Dropped outside a droppable area
    if (!destination) return;
    
    // Handle drop from player search to position
    if (source.droppableId === 'player-search' && destination.droppableId.startsWith('position-')) {
      const positionId = destination.droppableId.replace('position-', '');
      const playerIndex = source.index;
      const player = budgetFilteredPlayers[playerIndex]; // Use budgetFilteredPlayers instead of filteredPlayers
      
      // Phase 3: Budget validation for drag-and-drop
      if (!canAffordPlayer(player, positionId)) {
        const position = positions.find(p => p.id === positionId);
        const currentPlayerPrice = position?.player ? (position.player.price || position.player.contractPrice || 0) : 0;
        const effectiveAvailable = availableBudget + currentPlayerPrice;
        const playerPrice = player.price || player.contractPrice || 0;
        
        toast({
          title: "Budget Exceeded",
          description: `Cannot add ${player.name}. ${formatContractPrice(playerPrice)} needed but only ${formatContractPrice(effectiveAvailable)} available after releasing current player.`,
          variant: "destructive"
        });
        return; // Prevent the drag operation
      }
      
      // Update the position with the player
      const newPositions = [...positions];
      const positionIndex = newPositions.findIndex(p => p.id === positionId);
      if (positionIndex !== -1) {
        newPositions[positionIndex].player = player;
        setPositions(newPositions);
        calculateTeamChemistry(newPositions);
        
        // Close the search dialog
        setIsSearchDialogOpen(false);
        setSelectedPosition(null);
        
        toast({
          title: "Player Added",
          description: `${player.name} has been added to the ${newPositions[positionIndex].name} position.`,
        });
      }
    }
    
    // Handle position swapping (swaps always maintain budget since it's just rearranging)
    if (source.droppableId.startsWith('position-') && destination.droppableId.startsWith('position-')) {
      const sourceId = source.droppableId.replace('position-', '');
      const destId = destination.droppableId.replace('position-', '');
      
      const newPositions = [...positions];
      const sourcePos = newPositions.find(p => p.id === sourceId);
      const destPos = newPositions.find(p => p.id === destId);
      
      if (sourcePos && destPos) {
        // Swap players between positions (no budget check needed - just rearranging)
        const tempPlayer = sourcePos.player;
        sourcePos.player = destPos.player;
        destPos.player = tempPlayer;
        
        setPositions(newPositions);
        calculateTeamChemistry(newPositions);
        
        toast({
          title: "Players Swapped",
          description: "Player positions have been swapped.",
        });
      }
    }
  };

  // Handle player selection for a position
  const handlePlayerSelect = (positionId: string, player: PlayerWithScout) => {
    // Phase 3: Budget validation (accounts for replacing existing player)
    const playerPrice = player.price || player.contractPrice || 0;
    if (!canAffordPlayer(player, positionId)) {
      // Calculate effective budget for error message
      const position = positions.find(p => p.id === positionId);
      const currentPlayerPrice = position?.player ? (position.player.price || position.player.contractPrice || 0) : 0;
      const effectiveAvailable = availableBudget + currentPlayerPrice;
      
      toast({
        title: "Budget Exceeded",
        description: `This player would exceed your ${formatContractPrice(teamBudget)} budget. ${formatContractPrice(playerPrice)} needed but only ${formatContractPrice(effectiveAvailable)} available after releasing current player.`,
        variant: "destructive"
      });
      return;
    }

    const newPositions = [...positions];
    const position = newPositions.find(p => p.id === positionId);
    
    if (position) {
      position.player = player;
      setPositions(newPositions);
      calculateTeamChemistry(newPositions);
      
      // Close the search dialog
      setIsSearchDialogOpen(false);
      setSelectedPosition(null);
      
      toast({
        title: "Player Added",
        description: `${player.name} has been added to the ${position.name} position.`,
      });
    }
  };

  // Remove a player from a position
  const removePlayer = (positionId: string) => {
    const newPositions = [...positions];
    const position = newPositions.find(p => p.id === positionId);
    
    if (position) {
      position.player = null;
      setPositions(newPositions);
      calculateTeamChemistry(newPositions);
      
      toast({
        title: "Player Removed",
        description: `Player has been removed from the ${position.name} position.`,
      });
    }
  };

  // Open search dialog for a position
  const openSearchDialog = (positionId: string) => {
    setSelectedPosition(positionId);
    setIsSearchDialogOpen(true);
  };

  // Calculate team chemistry based on positions
  const calculateTeamChemistry = (currentPositions: Position[]) => {
    const filledPositions = currentPositions.filter(p => p.player !== null);
    
    if (filledPositions.length === 0) {
      setTeamSynergy(0);
      setTeamChemistry([]);
      return;
    }
    
    // Calculate average scout metrics
    const avgMetrics = filledPositions.reduce((acc, pos) => {
      return {
        overall: acc.overall + (pos.player?.scoutMetrics.overall || 0),
        roleScore: acc.roleScore + (pos.player?.scoutMetrics.roleScore || 0),
        synergy: acc.synergy + (pos.player?.scoutMetrics.synergy || 0),
        consistency: acc.consistency + (pos.player?.scoutMetrics.consistency || 0),
        performance: acc.performance + (pos.player?.scoutMetrics.performance || 0),
      };
    }, { overall: 0, roleScore: 0, synergy: 0, consistency: 0, performance: 0 });
    
    const count = filledPositions.length;
    const teamScore = avgMetrics.overall / count;
    
    setTeamSynergy(teamScore);
    setTeamChemistry([
      avgMetrics.roleScore / count,
      avgMetrics.synergy / count,
      avgMetrics.consistency / count,
      avgMetrics.performance / count,
    ]);
  };

  // Auto-optimize team composition
  const optimizeTeamComposition = async () => {
    const newPositions = [...positions];
    
    // STEP 1: Analyze current lineup deficiencies
    const currentPlayers = newPositions
      .filter(p => p.player !== null)
      .map(p => p.player!);
    
    let deficiencyAnalysis = null;
    let topDeficiencies: any[] = [];
    
    if (currentPlayers.length > 0) {
      try {
        const response = await fetch('/api/scout/analyze-deficiencies', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ players: currentPlayers })
        });
        
        if (response.ok) {
          deficiencyAnalysis = await response.json();
          topDeficiencies = deficiencyAnalysis.topThreeDeficiencies || [];
          console.log('🎯 Top Deficiencies:', topDeficiencies.map((d: any) => d.flag).join(', '));
        }
      } catch (error) {
        console.error('Failed to analyze deficiencies:', error);
      }
    }
    
    // STEP 2: Budget tracking with running total
    let runningTotalSalary = newPositions.reduce((total, pos) => {
      const playerPrice = pos.player?.price || pos.player?.contractPrice || 0;
      return total + playerPrice;
    }, 0);
    
    const tryAssignPlayer = (position: Position, player: PlayerWithScout): boolean => {
      const playerPrice = player.price || player.contractPrice || 0;
      const currentPlayerPrice = position.player ? (position.player.price || position.player.contractPrice || 0) : 0;
      
      const newTotal = runningTotalSalary - currentPlayerPrice + playerPrice;
      
      if (newTotal > teamBudget) {
        return false;
      }
      
      runningTotalSalary = newTotal;
      position.player = player;
      return true;
    };
    
    // STEP 3: Calculate deficiency coverage for each candidate
    const calculateDeficiencyCoverage = (player: PlayerWithScout): number => {
      if (!topDeficiencies || topDeficiencies.length === 0) return 50;
      
      let totalCoverage = 0;
      let totalWeight = 0;
      
      for (const def of topDeficiencies) {
        const weight = def.priority / 10;
        let playerMetric = 0;
        
        switch (def.metric) {
          case 'openingDuelWinRate':
            const ok = player.rawStats?.openingKills || 0;
            const od = player.rawStats?.openingDeaths || 0;
            playerMetric = ok + od > 0 ? (ok / (ok + od)) * 100 : 0;
            break;
          case 'flashAssistRate':
            const fa = player.rawStats?.flashAssists || 0;
            const tf = player.rawStats?.totalFlashes || 1;
            playerMetric = (fa / tf) * 100;
            break;
          case 'awpKillShare':
            const awk = player.rawStats?.awpKills || 0;
            const tk = player.rawStats?.totalKills || 1;
            playerMetric = (awk / tk) * 100;
            break;
          case 'tradeSuccessRate':
            const trk = player.rawStats?.tradeKills || 0;
            const trd = player.rawStats?.tradeDeaths || 0;
            playerMetric = trk + trd > 0 ? (trk / (trk + trd)) * 100 : 0;
            break;
          case 'tSideAvgPIV':
            playerMetric = ((player.tPIV || player.tSidePIV || 0) * 100);
            break;
          case 'ctSideAvgPIV':
            playerMetric = ((player.ctPIV || player.ctSidePIV || 0) * 100);
            break;
        }
        
        const benchmarkValue = def.metric.includes('PIV') ? def.benchmark * 100 : def.benchmark;
        const coverageAmount = Math.min(1.0, playerMetric / benchmarkValue);
        totalCoverage += coverageAmount * weight;
        totalWeight += weight;
      }
      
      return totalWeight > 0 ? (totalCoverage / totalWeight) * 100 : 50;
    };
    
    // STEP 4: Score candidates with new weighting
    const scoredCandidates = [...playersWithScoutMetrics].map(player => {
      const roleEffectiveness = player.scoutMetrics?.overall || 50;
      const deficiencyCoverage = calculateDeficiencyCoverage(player);
      const chemistryFit = player.scoutMetrics?.fit || player.scoutMetrics?.pot || 50;
      
      const combinedScore = 
        (roleEffectiveness * 0.50) +
        (deficiencyCoverage * 0.30) +
        (chemistryFit * 0.20);
      
      return {
        ...player,
        combinedScore,
        deficiencyCoverage,
        roleEffectiveness,
        chemistryFit
      };
    });
    
    scoredCandidates.sort((a, b) => b.combinedScore - a.combinedScore);
    
    // STEP 5: Assign players with priority roles first
    const assignedPlayerIds = new Set<string>();
    
    // IGL first
    const iglPlayer = scoredCandidates.find(p => 
      (p.tRole === PlayerRole.IGL || p.ctRole === PlayerRole.IGL) && 
      !assignedPlayerIds.has(p.id));
    
    if (iglPlayer) {
      const iglPosition = newPositions.find(p => p.role === PlayerRole.IGL);
      if (iglPosition && tryAssignPlayer(iglPosition, iglPlayer)) {
        assignedPlayerIds.add(iglPlayer.id);
      }
    }
    
    // AWP second
    const awpPlayer = scoredCandidates.find(p => 
      (p.tRole === PlayerRole.AWP || p.ctRole === PlayerRole.AWP) && 
      !assignedPlayerIds.has(p.id));
    
    if (awpPlayer) {
      const awpPosition = newPositions.find(p => p.role === PlayerRole.AWP);
      if (awpPosition && tryAssignPlayer(awpPosition, awpPlayer)) {
        assignedPlayerIds.add(awpPlayer.id);
      }
    }
    
    // STEP 6: Fill remaining positions
    let budgetExceeded = false;
    for (const position of newPositions) {
      if (!position.player) {
        const bestPlayer = scoredCandidates.find(p => 
          (p.tRole === position.role || p.ctRole === position.role) && 
          !assignedPlayerIds.has(p.id));
        
        if (bestPlayer && tryAssignPlayer(position, bestPlayer)) {
          assignedPlayerIds.add(bestPlayer.id);
        } else {
          const currentPosPrice = position.player ? (position.player.price || position.player.contractPrice || 0) : 0;
          const availableForThisSlot = teamBudget - (runningTotalSalary - currentPosPrice);
          
          const affordablePlayers = scoredCandidates.filter(p => {
            if (assignedPlayerIds.has(p.id)) return false;
            const playerPrice = p.price || p.contractPrice || 0;
            return playerPrice <= availableForThisSlot;
          });
          
          if (affordablePlayers.length > 0 && tryAssignPlayer(position, affordablePlayers[0])) {
            assignedPlayerIds.add(affordablePlayers[0].id);
          } else {
            budgetExceeded = true;
          }
        }
      }
    }
    
    setPositions(newPositions);
    calculateTeamChemistry(newPositions);
    
    if (budgetExceeded) {
      toast({
        title: "Partial Optimization",
        description: "Some positions couldn't be filled due to budget constraints.",
        variant: "destructive"
      });
    } else {
      toast({
        title: "Team Optimized with Deficiency Detection",
        description: "The team composition has been optimized based on player roles, synergy, and budget.",
      });
    }
  };

  // Find replacement suggestions for a position
  const findReplacements = (positionId: string) => {
    const position = positions.find(p => p.id === positionId);
    if (!position) return;
    
    // Get top 3 players for this role who aren't already in the lineup
    const existingPlayerIds = positions
      .filter(p => p.player !== null)
      .map(p => p.player?.id);
    
    const suggestions = playersWithScoutMetrics
      .filter(p => 
        !existingPlayerIds.includes(p.id) && 
        (p.tRole === position.role || p.ctRole === position.role)
      )
      .sort((a, b) => b.scoutMetrics.overall - a.scoutMetrics.overall)
      .slice(0, 3);
    
    setReplacementSuggestions(suggestions);
    setSelectedPosition(positionId);
  };

  // Replace a player with a suggested replacement
  const replacePlayer = (positionId: string, player: PlayerWithScout) => {
    // Phase 3: Budget validation for replacement suggestions
    if (!canAffordPlayer(player, positionId)) {
      const position = positions.find(p => p.id === positionId);
      const currentPlayerPrice = position?.player ? (position.player.price || position.player.contractPrice || 0) : 0;
      const effectiveAvailable = availableBudget + currentPlayerPrice;
      const playerPrice = player.price || player.contractPrice || 0;
      
      toast({
        title: "Budget Exceeded",
        description: `Cannot replace with ${player.name}. ${formatContractPrice(playerPrice)} needed but only ${formatContractPrice(effectiveAvailable)} available.`,
        variant: "destructive"
      });
      return;
    }
    
    const newPositions = [...positions];
    const position = newPositions.find(p => p.id === positionId);
    
    if (position) {
      position.player = player;
      setPositions(newPositions);
      calculateTeamChemistry(newPositions);
      
      toast({
        title: "Player Replaced",
        description: `${player.name} has been added to the ${position.name} position.`,
      });
      
      // Clear suggestions
      setReplacementSuggestions([]);
      setSelectedPosition(null);
    }
  };

  // Loading state
  if (isLoadingTeams || isLoadingPlayers) {
    return <div className="flex justify-center items-center h-64 text-slate-400 text-lg">Loading team data...</div>;
  }

  // Render team selection page if no team is selected
  if (!selectedTeam) {
    return (
      <div className="container mx-auto p-4 animate-in fade-in duration-700">
        <CardHeader className="px-0">
          <CardTitle className="text-3xl bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
            Team Chemistry Simulator
          </CardTitle>
          <CardDescription className="text-slate-400 text-lg">
            Select a team to start building and optimizing your lineup
          </CardDescription>
        </CardHeader>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
          {teams?.map((team, index) => (
            <Card 
              key={team.name} 
              className="group cursor-pointer bg-gradient-to-br from-slate-900/90 to-slate-800/90 border-slate-700/50 backdrop-blur-sm hover:shadow-2xl hover:shadow-cyan-900/30 transition-all duration-300 hover:scale-105 hover:-translate-y-1 animate-in slide-in-from-bottom"
              style={{ animationDelay: `${index * 100}ms` }}
              onClick={() => handleTeamSelect(team.name)}
              data-testid={`card-team-${team.name}`}
            >
              <CardHeader className="pb-4">
                <CardTitle className="text-2xl group-hover:text-transparent group-hover:bg-gradient-to-r group-hover:from-cyan-400 group-hover:to-blue-400 group-hover:bg-clip-text transition-all duration-300">
                  {team.name}
                </CardTitle>
                <CardDescription className="text-slate-400">
                  <span className="flex items-center gap-2">
                    <span className="text-sm">TIR:</span>
                    <span className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
                      {team.tir ? team.tir.toFixed(2) : 'N/A'}
                    </span>
                  </span>
                </CardDescription>
              </CardHeader>
              <CardContent className="pb-4">
                <div className="flex flex-wrap gap-2">
                  {team.players.slice(0, 5).map((player) => (
                    <Badge 
                      key={player.id || player.name} 
                      variant="outline" 
                      className="bg-slate-800/50 border-slate-600 text-slate-300 group-hover:border-cyan-500/50 transition-colors"
                    >
                      {player.name}
                    </Badge>
                  ))}
                </div>
              </CardContent>
              <CardFooter>
                <Button 
                  variant="outline" 
                  className="w-full bg-gradient-to-r from-cyan-600/20 to-blue-600/20 border-cyan-500/30 hover:from-cyan-600 hover:to-blue-600 hover:text-white transition-all group-hover:scale-105" 
                  onClick={() => handleTeamSelect(team.name)}
                  data-testid={`button-select-team-${team.name}`}
                >
                  <Users className="h-4 w-4 mr-2" />
                  Select Team
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  // Render team chemistry simulator
  return (
    <div className="container mx-auto p-4 animate-in fade-in duration-500">
      <CardHeader className="px-0 flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-3xl bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
            {selectedTeam.name} - Team Chemistry Simulator
          </CardTitle>
          <CardDescription className="text-slate-400 text-lg">
            Add, remove, and replace players to optimize your lineup
          </CardDescription>
        </div>
        
        <div className="flex gap-2">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => setSelectedTeam(null)}
            className="mr-2"
            data-testid="button-back"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back
          </Button>
          <Button 
            variant="outline" 
            onClick={handleRefreshData}
            disabled={isRefreshing}
            size="sm"
            className="bg-slate-800/50 border-slate-600 hover:bg-slate-700"
            data-testid="button-refresh-data"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Refreshing...' : 'Refresh Data'}
          </Button>
          <Button 
            variant="outline" 
            onClick={() => setLocation('/players')}
            className="bg-slate-800/50 border-slate-600 hover:bg-slate-700"
            data-testid="button-find-players"
          >
            <UserSearch className="h-4 w-4 mr-2" />
            Find Players
          </Button>
          <Button 
            variant="default" 
            onClick={optimizeTeamComposition}
            className="bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 shadow-lg shadow-cyan-900/50"
            data-testid="button-auto-optimize"
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Auto-Optimize
          </Button>
        </div>
      </CardHeader>
      
      <div className="mt-6">
        <div>
          <Card className="bg-gradient-to-br from-slate-900/90 to-slate-800/90 border-slate-700/50 backdrop-blur-sm shadow-2xl">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="text-2xl text-slate-200">Team Lineup</span>
                <div className="text-right">
                  <div className="text-4xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
                    {teamSynergy.toFixed(1)}
                  </div>
                  <div className="text-sm text-slate-400">Team Synergy</div>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <DragDropContext onDragEnd={handleDragEnd}>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
                  {positions.map((position, index) => (
                    <div key={position.id} className="relative animate-in slide-in-from-bottom" style={{ animationDelay: `${index * 100}ms` }}>
                      <Droppable droppableId={`position-${position.id}`}>
                        {(provided, snapshot) => (
                          <Card 
                            className={`h-full border-2 transition-all duration-300 ${
                              snapshot.isDraggingOver 
                                ? 'bg-gradient-to-br from-cyan-900/50 to-blue-900/50 border-cyan-500 shadow-xl shadow-cyan-900/50 scale-105' 
                                : position.player 
                                ? 'bg-gradient-to-br from-slate-800/90 to-slate-900/90 border-slate-600 hover:shadow-xl hover:shadow-cyan-900/30 hover:scale-105'
                                : 'bg-slate-900/50 border-dashed border-slate-700'
                            }`}
                            ref={provided.innerRef} 
                            {...provided.droppableProps}
                          >
                            <CardHeader className="p-3">
                              <CardTitle className="text-sm flex justify-center items-center">
                                {position.player && (
                                  <div className="bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-bold px-3 py-1 rounded-full shadow-lg">
                                    {position.player.piv.toFixed(2)}
                                  </div>
                                )}
                              </CardTitle>
                            </CardHeader>
                            <CardContent className="p-4 flex flex-col items-center relative">
                              {position.player ? (
                                <Draggable 
                                  draggableId={position.player.id} 
                                  index={0}
                                >
                                  {(provided, snapshot) => (
                                    <div
                                      ref={provided.innerRef}
                                      {...provided.draggableProps}
                                      {...provided.dragHandleProps}
                                      className={`w-full text-center relative transition-all duration-200 cursor-pointer group ${
                                        snapshot.isDragging ? 'scale-110 rotate-3' : ''
                                      }`}
                                      onClick={(e) => {
                                        // Only open dialog if not clicking the remove button
                                        if (!(e.target as HTMLElement).closest('button')) {
                                          openSearchDialog(position.id);
                                        }
                                      }}
                                      data-testid={`card-player-${position.id}`}
                                    >
                                      {/* Player name and team */}
                                      <div className="text-xl font-bold truncate mb-1 text-white">
                                        {position.player?.name || ''}
                                      </div>
                                      <div className="text-sm text-slate-400 mb-1">
                                        {position.player?.team || ''}
                                      </div>
                                      {position.player?.price !== undefined && (
                                        <div className="text-xs text-green-400 mb-3 font-semibold">
                                          {formatContractPrice(position.player.price)}
                                        </div>
                                      )}
                                      
                                      {position.player && (
                                        <>
                                          {/* Side-specific roles and PIV values */}
                                          <div className="grid grid-cols-2 gap-3 mb-4">
                                            <div className="flex flex-col items-center p-3 bg-gradient-to-br from-amber-600/30 to-amber-800/30 border border-amber-600/50 rounded-lg backdrop-blur-sm">
                                              <span className="text-amber-300 text-xs font-bold mb-1">{position.player.tRole}</span>
                                              <span className="font-bold text-lg text-amber-100">
                                                {(position.player.tPIV || position.player.tSidePIV || 0).toFixed(1)}
                                              </span>
                                            </div>
                                            <div className="flex flex-col items-center p-3 bg-gradient-to-br from-blue-600/30 to-blue-800/30 border border-blue-600/50 rounded-lg backdrop-blur-sm">
                                              <span className="text-blue-300 text-xs font-bold mb-1">{position.player.ctRole}</span>
                                              <span className="font-bold text-lg text-blue-100">
                                                {(position.player.ctPIV || position.player.ctSidePIV || 0).toFixed(1)}
                                              </span>
                                            </div>
                                          </div>
                                          
                                          {/* Dynamic FIT score with Current/Potential labeling */}
                                          <div className="w-20 h-12 mx-auto rounded-lg bg-gradient-to-br from-cyan-500/30 to-blue-500/30 border-2 border-cyan-400 flex items-center justify-center mb-3 shadow-lg shadow-cyan-900/50">
                                            <div className="flex flex-col items-center">
                                              <span className="text-[10px] text-cyan-300 font-bold tracking-wide">
                                                {(selectedTeam && position.player?.team === selectedTeam.name) ? 'FIT' : 'POT'}
                                              </span>
                                              <span className="text-2xl font-bold bg-gradient-to-r from-cyan-300 to-blue-300 bg-clip-text text-transparent">
                                                {calculateAuthenticFitScore(
                                                  position.player, 
                                                  position, 
                                                  positions.filter(p => p.player !== null).map(p => p.player!),
                                                  teams || []
                                                )}
                                              </span>
                                            </div>
                                          </div>
                                          
                                          {/* IGL badge */}
                                          {position.player.isIGL && (
                                            <div className="flex justify-center mb-3">
                                              <Badge className="bg-gradient-to-r from-purple-600 to-violet-600 text-white text-xs shadow-lg">IGL</Badge>
                                            </div>
                                          )}
                                        </>
                                      )}
                                      
                                      {/* Action buttons */}
                                      <div className="flex gap-2 justify-center mt-3">
                                        <Button 
                                          variant="destructive" 
                                          size="sm" 
                                          className="h-8 px-3 text-xs bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800"
                                          onClick={() => removePlayer(position.id)}
                                          data-testid={`button-remove-${position.id}`}
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </Button>
                                      </div>
                                    </div>
                                  )}
                                </Draggable>
                              ) : (
                                <>
                                  <div className="text-slate-500 mb-4 text-sm">No player assigned</div>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openSearchDialog(position.id)}
                                    className="bg-gradient-to-r from-cyan-600/20 to-blue-600/20 border-cyan-500/30 hover:from-cyan-600 hover:to-blue-600 hover:text-white transition-all"
                                    data-testid={`button-add-player-${position.id}`}
                                  >
                                    <PlusCircle className="h-4 w-4 mr-2" />
                                    Add Player
                                  </Button>
                                </>
                              )}
                              {provided.placeholder}
                            </CardContent>
                          </Card>
                        )}
                      </Droppable>
                      
                      {/* Replacement suggestions */}
                      {selectedPosition === position.id && replacementSuggestions.length > 0 && (
                        <Card className="absolute top-full left-0 right-0 z-10 mt-2 shadow-2xl shadow-red-900/30 bg-gradient-to-br from-slate-900 to-slate-800 border-slate-700 animate-in slide-in-from-top duration-200">
                          <CardHeader className="p-3">
                            <CardTitle className="text-sm text-slate-200">Suggested Replacements</CardTitle>
                          </CardHeader>
                          <CardContent className="p-3">
                            <div className="space-y-2">
                              {replacementSuggestions.map((player) => (
                                <Button
                                  key={player.id}
                                  variant="outline"
                                  size="sm"
                                  className="w-full justify-start bg-slate-800/50 border-slate-600 hover:bg-gradient-to-r hover:from-cyan-600/30 hover:to-blue-600/30 hover:border-cyan-500/50"
                                  onClick={() => replacePlayer(position.id, player)}
                                  data-testid={`button-replacement-${player.id}`}
                                >
                                  <div className="flex items-center w-full">
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-blue-500 flex items-center justify-center text-white text-xs font-bold mr-3 shadow-lg">
                                      {Math.round(player.scoutMetrics.roleScore)}
                                    </div>
                                    <div className="flex-1 text-left">
                                      <div className="text-sm font-medium text-slate-200">{player.name}</div>
                                      <div className="text-xs text-slate-400">{player.team}</div>
                                    </div>
                                  </div>
                                </Button>
                              ))}
                            </div>
                          </CardContent>
                          <CardFooter className="p-3">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="w-full text-slate-400 hover:text-slate-200"
                              onClick={() => {
                                setReplacementSuggestions([]);
                                setSelectedPosition(null);
                              }}
                              data-testid="button-close-suggestions"
                            >
                              Close
                            </Button>
                          </CardFooter>
                        </Card>
                      )}
                    </div>
                  ))}
                </div>
              </DragDropContext>
            </CardContent>
          </Card>

          {/* Phase 3: Budget Slider - Compact version below Team Lineup */}
          <Card className="mt-4 bg-gradient-to-br from-slate-900/90 to-slate-800/90 border-slate-700/50 backdrop-blur-sm shadow-lg">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-slate-200">Team Budget</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pb-3">
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-400">Budget Limit</span>
                <span className="text-lg font-bold text-cyan-400">{formatContractPrice(teamBudget)}</span>
              </div>
              <Slider
                value={[teamBudget]}
                onValueChange={(values) => setTeamBudget(values[0])}
                min={250000}
                max={10000000}
                step={50000}
                className="w-full"
                data-testid="slider-team-budget"
              />
              <div className="flex justify-between text-xs text-slate-500">
                <span>$250K</span>
                <span>$10M</span>
              </div>
              
              <div className="pt-2 border-t border-slate-700/50 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-slate-400">Current Team Salary</span>
                  <span className={`text-base font-bold ${
                    currentTeamSalary > teamBudget 
                      ? 'text-red-500' 
                      : currentTeamSalary > teamBudget * 0.9 
                      ? 'text-yellow-500' 
                      : 'text-green-500'
                  }`}>
                    {formatContractPrice(currentTeamSalary)} / {formatContractPrice(teamBudget)}
                  </span>
                </div>
                
                {currentTeamSalary > teamBudget && (
                  <div className="p-1.5 bg-red-900/20 border border-red-500/30 rounded-md">
                    <p className="text-xs text-red-400">
                      ⚠️ Budget exceeded by {formatContractPrice(currentTeamSalary - teamBudget)}
                    </p>
                  </div>
                )}
                
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Available Budget</span>
                  <span className={`font-semibold ${availableBudget < 0 ? 'text-red-500' : 'text-green-500'}`}>
                    {formatContractPrice(availableBudget)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Deficiency Analysis - Below Team Budget */}
          {selectedTeam && positions.some(p => p.player !== null) && (
            <div className="mt-6">
              <DeficiencyPanel 
                analysis={deficiencyAnalysis}
                isLoading={isAnalyzingDeficiencies}
              />
            </div>
          )}

          {/* Team Analytics - Below Deficiency Panel */}
          {selectedTeam && positions.some(p => p.player !== null) && (
            <Card className="mt-6 bg-gradient-to-br from-slate-900/90 to-slate-800/90 border-slate-700/50 backdrop-blur-sm shadow-2xl">
              <CardContent className="pt-6">
                <TeamAnalytics 
                  analytics={TeamAnalyticsEngine.calculateAnalytics(
                    positions
                      .filter(p => p.player !== null)
                      .map(p => p.player!) as any,
                    (players || []) as any,
                    aggregateTeamClutchStats(positions
                      .filter(p => p.player !== null)
                      .map(p => p.player!) as PlayerWithScout[])
                  )} 
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
      
      {/* Player search dialog */}
      <Dialog 
        open={isSearchDialogOpen} 
        onOpenChange={setIsSearchDialogOpen}
      >
        <DialogContent className="sm:max-w-[600px] bg-gradient-to-br from-slate-900 to-slate-800 border-slate-700">
          <DialogHeader>
            <DialogTitle className="text-2xl bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
              Find Players
            </DialogTitle>
            <DialogDescription className="text-slate-400">
              Search for players to add to your lineup
            </DialogDescription>
          </DialogHeader>
          
          <div className="my-4">
            <div className="relative mb-4">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <Input
                placeholder="Search players..."
                className="pl-10 bg-slate-800/50 border-slate-600 text-slate-200 placeholder:text-slate-500"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                data-testid="input-search-players"
              />
            </div>
            
            <div className="flex flex-wrap gap-2 mb-4">
              <Button 
                variant={roleFilter === "ANY" ? "default" : "outline"}
                size="sm"
                onClick={() => setRoleFilter("ANY")}
                className={roleFilter === "ANY" ? "bg-gradient-to-r from-cyan-600 to-blue-600" : "bg-slate-800/50 border-slate-600"}
                data-testid="button-filter-any-role"
              >
                Any Role
              </Button>
              {Object.values(PlayerRole).map(role => (
                <Button 
                  key={role}
                  variant={roleFilter === role ? "default" : "outline"}
                  size="sm"
                  onClick={() => setRoleFilter(role)}
                  className={roleFilter === role ? "bg-gradient-to-r from-cyan-600 to-blue-600" : "bg-slate-800/50 border-slate-600"}
                  data-testid={`button-filter-${role}`}
                >
                  {role}
                </Button>
              ))}
            </div>
            
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {budgetFilteredPlayers.map((player) => {
                const playerPrice = player.price || player.contractPrice || 0;
                const isAffordable = player.isAffordable !== false;
                
                return (
                  <div
                    key={player.id}
                    className={`flex items-center border rounded-lg p-3 transition-all duration-200 ${
                      isAffordable 
                        ? 'border-slate-700 hover:bg-gradient-to-r hover:from-cyan-600/20 hover:to-blue-600/20 hover:border-cyan-500/50 cursor-pointer bg-slate-800/30' 
                        : 'border-slate-800 bg-slate-900/20 opacity-50 cursor-not-allowed'
                    }`}
                    onClick={() => {
                      if (isAffordable && selectedPosition) {
                        handlePlayerSelect(selectedPosition, player);
                      } else if (!isAffordable) {
                        toast({
                          title: "Can't Afford",
                          description: `${player.name} costs ${formatContractPrice(playerPrice)} but you only have ${formatContractPrice(availableBudget)} available.`,
                          variant: "destructive"
                        });
                      }
                    }}
                    data-testid={`player-search-${player.id}`}
                  >
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold mr-3 shadow-lg ${
                      isAffordable ? 'bg-gradient-to-br from-cyan-500 to-blue-500' : 'bg-gradient-to-br from-slate-600 to-slate-700'
                    }`}>
                      {Math.round(player.scoutMetrics.roleScore)}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <div className={`font-medium ${isAffordable ? 'text-slate-200' : 'text-slate-500'}`}>
                          {player.name}
                        </div>
                        {!isAffordable && (
                          <Badge variant="destructive" className="text-xs">Can't Afford</Badge>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        <span>{player.team}</span>
                      </div>
                      <div className="text-xs flex items-center gap-2 mt-1">
                        <span className="text-amber-400 font-medium">T:</span>
                        <RoleBadge role={player.tRole} size="xs" />
                        <span className="text-blue-400 font-medium">CT:</span>
                        <RoleBadge role={player.ctRole} size="xs" />
                        {player.isIGL && <Badge variant="outline" className="text-xs ml-1 border-purple-500 text-purple-300">IGL</Badge>}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="space-y-1">
                        <div className="grid grid-cols-2 gap-x-3 text-xs">
                          <div className="text-slate-400">POT</div>
                          <div className="text-slate-400">PIV</div>
                          <div className={`font-medium ${isAffordable ? 'text-cyan-400' : 'text-slate-500'}`}>
                            {selectedPosition && teams ? 
                              calculateAuthenticFitScore(
                                player, 
                                positions.find(p => p.id === selectedPosition) || { id: '', name: '', role: PlayerRole.Support, player: null },
                                positions.filter(p => p.player !== null).map(p => p.player!),
                                teams
                              ) : 0}
                          </div>
                          <div className={`font-medium ${isAffordable ? 'text-blue-400' : 'text-slate-500'}`}>
                            {player.piv.toFixed(1)}
                          </div>
                        </div>
                        {playerPrice > 0 && (
                          <div className={`text-xs font-medium ${
                            isAffordable ? 'text-emerald-400' : 'text-red-400'
                          }`} data-testid={`text-contract-price-${player.id}`}>
                            {formatContractPrice(playerPrice)}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          
          <DialogFooter>
            <Button 
              variant="secondary" 
              onClick={() => setIsSearchDialogOpen(false)}
              className="bg-slate-700 hover:bg-slate-600"
              data-testid="button-cancel-search"
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
