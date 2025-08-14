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
import { Search, Users, Trash2, RefreshCw, PlusCircle, UserSearch } from "lucide-react";
import RoleBadge from "@/components/ui/role-badge";
import { PlayerRole } from "@shared/types";
import { 
  calculatePlayerScoutData, 
  PlayerScoutData, 
  PlayerWithCurrentData, 
  TeamWithCurrentData 
} from "@/lib/scoutCalculator";

// Define player with scout data interface
interface PlayerWithScout extends PlayerWithCurrentData, PlayerScoutData {}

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
  playersWithPIV: any[],
  teams: TeamWithCurrentData[]
): number => {
  // Get authentic PIV data for this player
  const pivPlayer = playersWithPIV.find(p => p.name === player.name || p.id === player.id);
  if (!pivPlayer || !pivPlayer.tPIV || !pivPlayer.ctPIV) {
    return 0; // No score without authentic PIV data
  }

  const playerOverallPIV = (pivPlayer.tPIV + pivPlayer.ctPIV) / 2;
  const positionRole = position.role;
  
  // 1. Role-Specific Base Scaling (Dynamic baselines based on role impact)
  let roleMultiplier = 40; // Default
  let roleBonus = 0;
  
  // Declare baseFIT variable at the start
  let baseFIT: number;
  
  // NEW: IGL Hybrid Calculation - Use separate formula for IGLs
  if (positionRole === 'IGL' && pivPlayer.isIGL && pivPlayer.tIGLPIV && pivPlayer.ctIGLPIV) {
    // IGL Formula: (tRolePIV × 0.3) + (ctRolePIV × 0.3) + (tIGLPIV × 0.2) + (ctIGLPIV × 0.2)
    const tRolePIV = (pivPlayer.tSidePIV || pivPlayer.tPIV || 0) / 100; // Convert to 0-2 range
    const ctRolePIV = (pivPlayer.ctSidePIV || pivPlayer.ctPIV || 0) / 100; // Convert to 0-2 range
    const tIGLPIV = pivPlayer.tIGLPIV / 100; // Convert to 0-2 range
    const ctIGLPIV = pivPlayer.ctIGLPIV / 100; // Convert to 0-2 range
    
    const hybridPIV = (tRolePIV * 0.3) + (ctRolePIV * 0.3) + (tIGLPIV * 0.2) + (ctIGLPIV * 0.2);
    baseFIT = Math.round(hybridPIV * 60); // IGL role multiplier
    roleBonus += 10; // Leadership premium
  } else {
    // Regular role calculations
    switch (positionRole) {
      case 'AWP':
        roleMultiplier = 50; // High impact role
        if (pivPlayer.tRole === 'AWP' || pivPlayer.ctRole === 'AWP') roleBonus += 8;
        break;
      case 'IGL':
        roleMultiplier = 60;
        if (pivPlayer.tRole === 'IGL' || pivPlayer.ctRole === 'IGL') roleBonus += 10; // Leadership premium (fallback for non-authentic IGLs)
        break;
      case 'Spacetaker':
        roleMultiplier = 40;
        if (pivPlayer.tRole === 'Spacetaker') roleBonus += 6;
        break;
      case 'Support':
        roleMultiplier = 35;
        // Utility bonus based on authentic utility damage
        const utilityBonus = Math.min(8, Math.floor((pivPlayer.utilityDamage || 0) / 200));
        roleBonus += utilityBonus + (pivPlayer.ctRole === 'Support' ? 5 : 0);
        break;
      case 'Anchor':
        roleMultiplier = 38;
        if (pivPlayer.ctRole === 'Anchor') roleBonus += 7;
        break;
      case 'Rotator':
        roleMultiplier = 37;
        if (pivPlayer.ctRole === 'Rotator') roleBonus += 5;
        break;
      case 'Lurker':
        roleMultiplier = 42;
        if (pivPlayer.tRole === 'Lurker') roleBonus += 6;
        break;
    }
    
    // Use regular calculation for non-IGL roles
    baseFIT = Math.round(playerOverallPIV * roleMultiplier);
  }
  
  // 2. TIR Synergy Multiplier
  const isCurrentTeamPlayer = currentTeamPlayers.some(p => p.name === player.name || p.id === player.id);
  let tirMultiplier = 1.0;
  let teamTIR = 0.5; // Default
  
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
      const piv = playersWithPIV.find(pp => pp.name === p.name);
      return piv?.role || 'Unknown';
    });
    
    // Complementary role bonuses
    if (positionRole === 'Support' && currentRoles.includes('AWP')) chemistryBonus += 5;
    if (positionRole === 'Anchor' && currentRoles.includes('IGL')) chemistryBonus += 4;
    if (positionRole === 'Spacetaker' && currentRoles.includes('Support')) chemistryBonus += 3;
    
    // Role conflict penalties
    if (positionRole === 'IGL' && currentRoles.includes('IGL')) chemistryBonus -= 8;
    if (positionRole === 'AWP' && currentRoles.filter(r => r === 'AWP').length >= 1) chemistryBonus -= 6;
  }
  
  // 5. Side Balance Bonus
  let balanceBonus = 0;
  const sideBalance = Math.abs(pivPlayer.tPIV - pivPlayer.ctPIV);
  if (sideBalance < 0.1) balanceBonus = 4; // Well-balanced players
  else if (sideBalance > 0.25) balanceBonus = -3; // One-sided players
  
  // Calculate final score
  const finalScore = Math.round(baseFIT + roleBonus + performanceBonus + chemistryBonus + balanceBonus);
  
  // Debug logging for IGL calculations
  if (positionRole === 'IGL' || pivPlayer.role === 'IGL') {
    console.log(`🎯 IGL FIT Debug for ${player.name}:`, {
      positionRole,
      playerRole: pivPlayer.role,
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

  // Fetch teams data using enhanced API with authentic TIR calculations
  const { data: teams, isLoading: isLoadingTeams, refetch: refetchTeams } = useQuery<TeamWithCurrentData[]>({
    queryKey: ['/api/enhanced/teams'],
  });

  // Fetch players data using enhanced API with authentic PIV calculations
  const { data: players, isLoading: isLoadingPlayers, refetch: refetchPlayers } = useQuery<PlayerWithCurrentData[]>({
    queryKey: ['/api/enhanced/players'],
  });

  // Get authentic PIV data from the correct API endpoint
  const { data: playersWithPIV = [] } = useQuery<any[]>({
    queryKey: ['/api/players'],
    enabled: true,
  });
  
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

  // Calculate scout metrics for all players using current data structure
  const playersWithScoutMetrics = useMemo(() => {
    if (!players || !selectedTeam || !playersWithPIV.length) return [];
    
    return players.map((player) => {
      // Merge with authentic PIV data
      const pivData = playersWithPIV.find(p => p.name === player.name || p.id === player.id);
      
      // Use the updated scout calculator with authentic data
      const scoutData = calculatePlayerScoutData(player, selectedTeam, players);
      
      // Return player with calculated scout data and authentic PIV values
      return {
        ...player,
        ...scoutData,
        // Override with authentic PIV values
        tPIV: pivData?.tPIV || player.tPIV,
        ctPIV: pivData?.ctPIV || player.ctPIV,
        tRole: pivData?.tRole || player.tRole,
        ctRole: pivData?.ctRole || player.ctRole
      } as PlayerWithScout;
    });
  }, [players, selectedTeam, playersWithPIV]);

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
            if (position && position.role !== player.role && 
                player.tRole !== position.role && 
                player.ctRole !== position.role) {
              return false;
            }
          } else if (player.role !== roleFilter && 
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
      
      // Try to populate with current team players using steamId and name matching
      if (selectedTeam.players && playersWithScoutMetrics.length > 0) {
        selectedTeam.players.forEach((teamPlayer, index) => {
          if (index < newPositions.length) {
            // Match by name (most reliable) or steamId via id field
            const playerWithScout = playersWithScoutMetrics.find(p => 
              p.name === teamPlayer.name ||
              p.id === teamPlayer.steamId
            );
            if (playerWithScout) {
              // Merge with authentic PIV data from /api/players
              const pivData = playersWithPIV.find(p => p.name === teamPlayer.name || p.id === teamPlayer.steamId);
              newPositions[index].player = {
                ...playerWithScout,
                // Override with authentic PIV values if available
                tPIV: pivData?.tPIV || playerWithScout.tPIV,
                ctPIV: pivData?.ctPIV || playerWithScout.ctPIV,
                tRole: pivData?.tRole || playerWithScout.tRole,
                ctRole: pivData?.ctRole || playerWithScout.ctRole
              };
              // Use the player's actual role assignments from the database
              if (teamPlayer.tRole && teamPlayer.ctRole) {
                // Determine best role match for the position
                const positionRole = newPositions[index].role;
                if (teamPlayer.tRole === positionRole || teamPlayer.ctRole === positionRole) {
                  newPositions[index].role = positionRole;
                } else {
                  // Use T-side role as primary
                  newPositions[index].role = teamPlayer.tRole as PlayerRole;
                }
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
            
            // Try to match the position role with the player's primary role
            if (playerWithScout.role) {
              newPositions[emptyPositionIndex].role = playerWithScout.role;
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
      const player = filteredPlayers[playerIndex];
      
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
    
    // Handle position swapping
    if (source.droppableId.startsWith('position-') && destination.droppableId.startsWith('position-')) {
      const sourceId = source.droppableId.replace('position-', '');
      const destId = destination.droppableId.replace('position-', '');
      
      const newPositions = [...positions];
      const sourcePos = newPositions.find(p => p.id === sourceId);
      const destPos = newPositions.find(p => p.id === destId);
      
      if (sourcePos && destPos) {
        // Swap players between positions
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
    
    // Set role filter based on position
    const position = positions.find(p => p.id === positionId);
    if (position) {
      setRoleFilter(position.role);
    }
    
    setIsSearchDialogOpen(true);
  };

  // Calculate team chemistry
  const calculateTeamChemistry = (positions: Position[]) => {
    // Only calculate if we have players in positions
    const playersInPositions = positions.filter(p => p.player !== null);
    
    if (playersInPositions.length < 2) {
      setTeamSynergy(0);
      setTeamChemistry([]);
      return;
    }
    
    // Chemistry calculation between pairs of players
    const pairChemistry: number[] = [];
    let totalSynergy = 0;
    
    for (let i = 0; i < playersInPositions.length; i++) {
      for (let j = i + 1; j < playersInPositions.length; j++) {
        const player1 = playersInPositions[i].player;
        const player2 = playersInPositions[j].player;
        
        if (player1 && player2) {
          // Calculate chemistry between these two players
          const sameTeam = player1.team === player2.team;
          const complementaryRoles = isComplementaryRole(player1.role, player2.role);
          
          // Base chemistry score
          let chemistry = 50;
          
          // Adjust based on team
          if (sameTeam) chemistry += 25;
          
          // Adjust based on roles
          if (complementaryRoles) chemistry += 25;
          
          // Adjust based on synergy - with null safety for authentic data
          const synergy1 = player1.scoutMetrics?.synergy || 50;
          const synergy2 = player2.scoutMetrics?.synergy || 50;
          chemistry += (synergy1 + synergy2) / 4;
          
          // Ensure in range 0-100
          chemistry = Math.min(100, Math.max(0, chemistry));
          
          pairChemistry.push(chemistry);
          totalSynergy += chemistry;
        }
      }
    }
    
    // Average synergy
    const averageSynergy = pairChemistry.length > 0 ? totalSynergy / pairChemistry.length : 0;
    
    setTeamSynergy(averageSynergy);
    setTeamChemistry(pairChemistry);
  };

  // Check if two roles are complementary
  const isComplementaryRole = (role1: PlayerRole, role2: PlayerRole): boolean => {
    // Simplistic role synergy check
    // In a real implementation, this would have a comprehensive role complementary matrix
    
    // IGL works well with any role
    if (role1 === PlayerRole.IGL || role2 === PlayerRole.IGL) return true;
    
    // AWP works well with Support
    if ((role1 === PlayerRole.AWP && role2 === PlayerRole.Support) ||
        (role2 === PlayerRole.AWP && role1 === PlayerRole.Support)) return true;
    
    // Spacetaker works well with Support
    if ((role1 === PlayerRole.Spacetaker && role2 === PlayerRole.Support) ||
        (role2 === PlayerRole.Spacetaker && role1 === PlayerRole.Support)) return true;
    
    // Lurker works well with Spacetakers
    if ((role1 === PlayerRole.Lurker && role2 === PlayerRole.Spacetaker) ||
        (role2 === PlayerRole.Lurker && role1 === PlayerRole.Spacetaker)) return true;
    
    // Anchor works well with Rotator
    if ((role1 === PlayerRole.Anchor && role2 === PlayerRole.Rotator) ||
        (role2 === PlayerRole.Anchor && role1 === PlayerRole.Rotator)) return true;
    
    return false;
  };

  // Optimize team composition automatically
  const optimizeTeamComposition = () => {
    if (!selectedTeam || !playersWithScoutMetrics.length) return;
    
    // Clone current positions
    const newPositions = [...positions];
    
    // Sort players by their role score
    const sortedPlayers = [...playersWithScoutMetrics]
      .sort((a, b) => b.scoutMetrics.overall - a.scoutMetrics.overall);
    
    // Track players we've already assigned
    const assignedPlayerIds = new Set<string>();
    
    // First, look for an IGL
    const iglPlayer = sortedPlayers.find(p => 
      p.role === PlayerRole.IGL && 
      !assignedPlayerIds.has(p.id));
    
    if (iglPlayer) {
      const iglPosition = newPositions.find(p => p.role === PlayerRole.IGL);
      if (iglPosition) {
        iglPosition.player = iglPlayer;
        assignedPlayerIds.add(iglPlayer.id);
      }
    }
    
    // Then look for an AWP
    const awpPlayer = sortedPlayers.find(p => 
      p.role === PlayerRole.AWP && 
      !assignedPlayerIds.has(p.id));
    
    if (awpPlayer) {
      const awpPosition = newPositions.find(p => p.role === PlayerRole.AWP);
      if (awpPosition) {
        awpPosition.player = awpPlayer;
        assignedPlayerIds.add(awpPlayer.id);
      }
    }
    
    // Fill remaining positions with best role fit
    for (const position of newPositions) {
      if (!position.player) {
        // Find the best player for this role who hasn't been assigned
        const bestPlayer = sortedPlayers.find(p => 
          (p.role === position.role || p.tRole === position.role || p.ctRole === position.role) && 
          !assignedPlayerIds.has(p.id));
        
        if (bestPlayer) {
          position.player = bestPlayer;
          assignedPlayerIds.add(bestPlayer.id);
        } else {
          // If no perfect role match, just take the highest scored available player
          const anyPlayer = sortedPlayers.find(p => !assignedPlayerIds.has(p.id));
          if (anyPlayer) {
            position.player = anyPlayer;
            assignedPlayerIds.add(anyPlayer.id);
          }
        }
      }
    }
    
    setPositions(newPositions);
    calculateTeamChemistry(newPositions);
    
    toast({
      title: "Team Optimized",
      description: "The team composition has been optimized based on player roles and synergy.",
    });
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
        (p.role === position.role || p.tRole === position.role || p.ctRole === position.role)
      )
      .sort((a, b) => b.scoutMetrics.overall - a.scoutMetrics.overall)
      .slice(0, 3);
    
    setReplacementSuggestions(suggestions);
    setSelectedPosition(positionId);
  };

  // Replace a player with a suggested replacement
  const replacePlayer = (positionId: string, player: PlayerWithScout) => {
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
    return <div className="flex justify-center items-center h-64">Loading team data...</div>;
  }

  // Render team selection page if no team is selected
  if (!selectedTeam) {
    return (
      <div className="container mx-auto p-4">
        <CardHeader className="px-0">
          <CardTitle className="text-2xl">Team Chemistry Simulator</CardTitle>
          <CardDescription>
            Select a team to start building and optimizing your lineup
          </CardDescription>
        </CardHeader>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
          {teams?.map((team) => (
            <Card 
              key={team.name} 
              className="cursor-pointer hover:border-primary transition-colors"
              onClick={() => handleTeamSelect(team.name)}
            >
              <CardHeader>
                <CardTitle>{team.name}</CardTitle>
                <CardDescription>TIR: {team.tir ? team.tir.toFixed(2) : 'N/A'}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {team.players.slice(0, 5).map((player) => (
                    <Badge key={player.id || player.name} variant="outline">
                      {player.name}
                    </Badge>
                  ))}
                </div>
              </CardContent>
              <CardFooter>
                <Button variant="outline" className="w-full" onClick={() => handleTeamSelect(team.name)}>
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
    <div className="container mx-auto p-4">
      <CardHeader className="px-0 flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl">
            {selectedTeam.name} - Team Chemistry Simulator
          </CardTitle>
          <CardDescription>
            Add, remove, and replace players to optimize your lineup
          </CardDescription>
        </div>
        
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            onClick={handleRefreshData}
            disabled={isRefreshing}
            size="sm"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Refreshing...' : 'Refresh Data'}
          </Button>
          <Button variant="outline" onClick={() => setSelectedTeam(null)}>
            Change Team
          </Button>
          <Button variant="outline" onClick={() => setLocation('/players')}>
            <UserSearch className="h-4 w-4 mr-2" />
            Find Players
          </Button>
          <Button variant="default" onClick={optimizeTeamComposition}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Auto-Optimize
          </Button>
        </div>
      </CardHeader>
      
      <div className="mt-6">
        <div>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Team Lineup</span>
                <div className="text-right">
                  <div className="text-2xl font-bold">{teamSynergy.toFixed(1)}</div>
                  <div className="text-sm text-muted-foreground">Team Synergy</div>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <DragDropContext onDragEnd={handleDragEnd}>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                  {positions.map((position) => (
                    <div key={position.id} className="relative">
                      <Droppable droppableId={`position-${position.id}`}>
                        {(provided) => (
                          <Card 
                            className="h-full border-dashed bg-slate-800/50"
                            ref={provided.innerRef} 
                            {...provided.droppableProps}
                          >
                            <CardHeader className="p-3">
                              <CardTitle className="text-sm flex justify-end items-center">
                                {position.player && (
                                  <div className="bg-primary text-primary-foreground text-xs font-bold px-2 py-1 rounded">
                                    {Math.round(position.player.piv)}
                                  </div>
                                )}
                              </CardTitle>
                            </CardHeader>
                            <CardContent className="p-3 flex flex-col items-center relative">
                              {position.player ? (
                                <Draggable 
                                  draggableId={position.player.id} 
                                  index={0}
                                >
                                  {(provided) => (
                                    <div
                                      ref={provided.innerRef}
                                      {...provided.draggableProps}
                                      {...provided.dragHandleProps}
                                      className="w-full text-center relative"
                                    >

                                      
                                      {/* Player name and team */}
                                      <div className="text-lg font-bold truncate mb-1">
                                        {position.player?.name || ''}
                                      </div>
                                      <div className="text-xs text-muted-foreground mb-3">
                                        {position.player?.team || ''}
                                      </div>
                                      
                                      {position.player && (
                                        <>
                                          {/* Side-specific roles and PIV values */}
                                          <div className="grid grid-cols-2 gap-3 mb-3">
                                            <div className="flex flex-col items-center p-2 bg-amber-900/80 rounded-lg">
                                              <span className="text-amber-200 text-xs font-medium mb-1">{position.player.tRole}</span>
                                              <span className="font-bold text-sm text-white">{position.player.tPIV ? Math.round(position.player.tPIV * 100) : '0'}</span>
                                            </div>
                                            <div className="flex flex-col items-center p-2 bg-blue-900/80 rounded-lg">
                                              <span className="text-blue-200 text-xs font-medium mb-1">{position.player.ctRole}</span>
                                              <span className="font-bold text-sm text-white">{position.player.ctPIV ? Math.round(position.player.ctPIV * 100) : '0'}</span>
                                            </div>
                                          </div>
                                          
                                          {/* Dynamic FIT score with Current/Potential labeling */}
                                          <div className="w-16 h-10 mx-auto rounded bg-gradient-to-br from-primary/20 to-primary/40 border-2 border-primary flex items-center justify-center mb-2">
                                            <div className="flex flex-col items-center">
                                              <span className="text-[8px] text-foreground font-medium">
                                                {(selectedTeam && position.player?.team === selectedTeam.name) ? 'FIT' : 'POT'}
                                              </span>
                                              <span className="text-lg font-bold text-foreground">
                                                {calculateAuthenticFitScore(
                                                  position.player, 
                                                  position, 
                                                  positions.filter(p => p.player !== null).map(p => p.player!),
                                                  playersWithPIV,
                                                  teams || []
                                                )}
                                              </span>
                                            </div>
                                          </div>
                                          
                                          {/* IGL badge */}
                                          {position.player.isIGL && (
                                            <div className="flex justify-center mb-2">
                                              <Badge className="bg-purple-600 text-xs">IGL</Badge>
                                            </div>
                                          )}
                                        </>
                                      )}
                                      
                                      {/* Action buttons */}
                                      <div className="flex gap-1 justify-center mt-2">
                                        <Button 
                                          variant="destructive" 
                                          size="sm" 
                                          className="h-7 px-2 text-xs"
                                          onClick={() => removePlayer(position.id)}
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </Button>
                                        <Button 
                                          variant="outline" 
                                          size="sm" 
                                          className="h-7 px-2 text-xs"
                                          onClick={() => findReplacements(position.id)}
                                        >
                                          Replace
                                        </Button>
                                      </div>
                                    </div>
                                  )}
                                </Draggable>
                              ) : (
                                <>
                                  <div className="text-muted-foreground mb-3">No player assigned</div>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openSearchDialog(position.id)}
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
                        <Card className="absolute top-full left-0 right-0 z-10 mt-2 shadow-lg">
                          <CardHeader className="p-3">
                            <CardTitle className="text-sm">Suggested Replacements</CardTitle>
                          </CardHeader>
                          <CardContent className="p-3">
                            <div className="space-y-2">
                              {replacementSuggestions.map((player) => (
                                <Button
                                  key={player.id}
                                  variant="outline"
                                  size="sm"
                                  className="w-full justify-start"
                                  onClick={() => replacePlayer(position.id, player)}
                                >
                                  <div className="flex items-center">
                                    <div className="w-6 h-6 rounded-full bg-white flex items-center justify-center text-black text-xs font-bold mr-2">
                                      {Math.round(player.scoutMetrics.roleScore)}
                                    </div>
                                    <div>
                                      <div className="text-sm">{player.name}</div>
                                      <div className="text-xs text-muted-foreground">{player.team}</div>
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
                              className="w-full"
                              onClick={() => {
                                setReplacementSuggestions([]);
                                setSelectedPosition(null);
                              }}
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
        </div>
      </div>
      
      {/* Player search dialog */}
      <Dialog 
        open={isSearchDialogOpen} 
        onOpenChange={setIsSearchDialogOpen}
      >
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Find Players</DialogTitle>
            <DialogDescription>
              Search for players to add to your lineup
            </DialogDescription>
          </DialogHeader>
          
          <div className="my-4">
            <div className="relative mb-4">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search players..."
                className="pl-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            
            <div className="flex flex-wrap gap-2 mb-4">
              <Button 
                variant={roleFilter === "ANY" ? "default" : "outline"}
                size="sm"
                onClick={() => setRoleFilter("ANY")}
              >
                Any Role
              </Button>
              {Object.values(PlayerRole).map(role => (
                <Button 
                  key={role}
                  variant={roleFilter === role ? "default" : "outline"}
                  size="sm"
                  onClick={() => setRoleFilter(role)}
                >
                  {role}
                </Button>
              ))}
            </div>
            
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {filteredPlayers.map((player) => (
                <div
                  key={player.id}
                  className="flex items-center border rounded-md p-2 hover:bg-accent cursor-pointer"
                  onClick={() => selectedPosition && handlePlayerSelect(selectedPosition, player)}
                >
                  <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-black text-sm font-bold mr-3">
                    {Math.round(player.scoutMetrics.roleScore)}
                  </div>
                  <div className="flex-1">
                    <div className="font-medium">{player.name}</div>
                    <div className="text-xs text-muted-foreground">
                      <span>{player.team}</span>
                    </div>
                    <div className="text-xs flex items-center gap-2 mt-1">
                      <span className="text-amber-500 font-medium">T:</span>
                      <RoleBadge role={player.tRole} size="xs" />
                      <span className="text-blue-500 font-medium">CT:</span>
                      <RoleBadge role={player.ctRole} size="xs" />
                      {player.isIGL && <Badge variant="outline" className="text-xs ml-1">IGL</Badge>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="grid grid-cols-2 gap-x-3 text-xs">
                      <div>POT</div>
                      <div>PIV</div>
                      <div className="font-medium">
                        {selectedPosition && playersWithPIV && teams ? 
                          calculateAuthenticFitScore(
                            player, 
                            positions.find(p => p.id === selectedPosition) || { id: '', name: '', role: 'Support', player: null },
                            positions.filter(p => p.player !== null).map(p => p.player!),
                            playersWithPIV,
                            teams
                          ) : 0}
                      </div>
                      <div className="font-medium">{(player.piv * 100).toFixed(0)}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="secondary" onClick={() => setIsSearchDialogOpen(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}