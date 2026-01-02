import { useState } from 'react';
import { useLocalStorage } from '@/hooks/use-local-storage';
import { PlayerWithPIV, TeamWithTIR } from '@shared/schema';
import { useCoreData } from '@/contexts/CoreDataContext';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { Loader2, Grid, Plus, Save, Trash2 } from 'lucide-react';
import { PlayerCombobox } from '@/components/ui/player-combobox';
import { TeamCombobox } from '@/components/ui/team-combobox';

// Import widget components
import DetailedPlayerInfo from '@/components/dashboard/widgets/DetailedPlayerInfo';
import TopPlayersByRole from '@/components/dashboard/widgets/TopPlayersByRole';
import DetailedTeamInfo from '@/components/dashboard/widgets/DetailedTeamInfo';
import DeficiencyHeatmap from '@/components/dashboard/widgets/DeficiencyHeatmap';
import SidePerformanceSplit from '@/components/dashboard/widgets/SidePerformanceSplit';
import SideWinRate from '@/components/dashboard/widgets/SideWinRate';
import RosterROI from '@/components/dashboard/widgets/RosterROI';
import MomentumTracker from '@/components/dashboard/widgets/MomentumTracker';
import ConsistencyIndex from '@/components/dashboard/widgets/ConsistencyIndex';
import CompetitivePositioning from '@/components/dashboard/widgets/CompetitivePositioning';
import ValueGapAnalyzer from '@/components/dashboard/widgets/ValueGapAnalyzer';
import RoleScarcityIndex from '@/components/dashboard/widgets/RoleScarcityIndex';
import BreakoutPlayerPredictor from '@/components/dashboard/widgets/BreakoutPlayerPredictor';
import RoleTransitionViability from '@/components/dashboard/widgets/RoleTransitionViability';
import RosterImpact from '@/components/dashboard/widgets/RosterImpact';

// Widget types
const WIDGET_TYPES = {
  DETAILED_PLAYER_INFO: 'detailed_player_info',
  TOP_PLAYERS_BY_ROLE: 'top_players_by_role',
  DETAILED_TEAM_INFO: 'detailed_team_info',
  DEFICIENCY_HEATMAP: 'deficiency_heatmap',
  SIDE_PERFORMANCE_SPLIT: 'side_performance_split',
  SIDE_WIN_RATE: 'side_win_rate',
  ROSTER_ROI: 'roster_roi',
  MOMENTUM_TRACKER: 'momentum_tracker',
  CONSISTENCY_INDEX: 'consistency_index',
  COMPETITIVE_POSITIONING: 'competitive_positioning',
  // Block 2: Market Intelligence & Scouting
  VALUE_GAP_ANALYZER: 'value_gap_analyzer',
  ROLE_SCARCITY_INDEX: 'role_scarcity_index',
  BREAKOUT_PLAYER_PREDICTOR: 'breakout_player_predictor',
  ROLE_TRANSITION_VIABILITY: 'role_transition_viability',
  ROSTER_IMPACT: 'roster_impact',
};

// Widget info for the UI
const WIDGET_INFO = {
  [WIDGET_TYPES.DETAILED_PLAYER_INFO]: {
    name: 'Detailed Player Information',
    description: 'Shows detailed information about a selected player',
  },
  [WIDGET_TYPES.TOP_PLAYERS_BY_ROLE]: {
    name: 'Top Players by Role',
    description: 'Shows the top 10 players in a selected role',
  },
  [WIDGET_TYPES.DETAILED_TEAM_INFO]: {
    name: 'Detailed Team Information',
    description: 'Shows detailed information about a selected team',
  },
  [WIDGET_TYPES.DEFICIENCY_HEATMAP]: {
    name: 'Team Deficiency Analysis',
    description: 'Team-level performance deficiencies and strengths',
  },
  [WIDGET_TYPES.SIDE_PERFORMANCE_SPLIT]: {
    name: 'Side Performance Split',
    description: 'Compare T-side vs CT-side PIV performance for players',
  },
  [WIDGET_TYPES.SIDE_WIN_RATE]: {
    name: 'Side Win Rate',
    description: 'T-side vs CT-side win percentage comparison for teams',
  },
  [WIDGET_TYPES.ROSTER_ROI]: {
    name: 'Roster ROI Tracker',
    description: 'Player value contribution and efficiency analysis',
  },
  [WIDGET_TYPES.MOMENTUM_TRACKER]: {
    name: 'Momentum Tracker',
    description: 'Team performance trends and momentum indicators',
  },
  [WIDGET_TYPES.CONSISTENCY_INDEX]: {
    name: 'Performance Consistency',
    description: 'Player and team variance analysis with risk assessment',
  },
  [WIDGET_TYPES.COMPETITIVE_POSITIONING]: {
    name: 'Competitive Positioning',
    description: 'Multi-dimensional team comparison heatmap',
  },
  // Block 2: Market Intelligence & Scouting
  [WIDGET_TYPES.VALUE_GAP_ANALYZER]: {
    name: 'Value Gap Analyzer',
    description: 'Identify undervalued players by comparing PIV vs price',
  },
  [WIDGET_TYPES.ROLE_SCARCITY_INDEX]: {
    name: 'Role Scarcity Index',
    description: 'Talent desert identification and market analysis',
  },
  [WIDGET_TYPES.BREAKOUT_PLAYER_PREDICTOR]: {
    name: 'Breakout Player Predictor',
    description: 'Tomorrow\'s superstars at today\'s prices',
  },
  [WIDGET_TYPES.ROLE_TRANSITION_VIABILITY]: {
    name: 'Role Transition Viability',
    description: 'Multi-role capability and roster flexibility analysis',
  },
  [WIDGET_TYPES.ROSTER_IMPACT]: {
    name: 'Top Impact Transfers',
    description: 'Players who made the biggest difference when joining a new team',
  },
};

// Default dashboard structure
const DEFAULT_DASHBOARD = {
  name: 'Default Dashboard',
  layout: [
    {
      id: 'detailed-player-info-1',
      type: WIDGET_TYPES.DETAILED_PLAYER_INFO,
      config: { playerId: null },
      col: 1,
      row: 1,
      colSpan: 1,
      rowSpan: 1,
    },
    {
      id: 'top-players-by-role-1',
      type: WIDGET_TYPES.TOP_PLAYERS_BY_ROLE,
      config: { role: 'AWP', limit: 10 },
      col: 2,
      row: 1,
      colSpan: 1,
      rowSpan: 1,
    },
    {
      id: 'detailed-team-info-1',
      type: WIDGET_TYPES.DETAILED_TEAM_INFO,
      config: { teamId: null },
      col: 3,
      row: 1,
      colSpan: 1,
      rowSpan: 1,
    },
    {
      id: 'role-scarcity-index-1',
      type: WIDGET_TYPES.ROLE_SCARCITY_INDEX,
      config: {},
      col: 1,
      row: 2,
      colSpan: 1,
      rowSpan: 1,
    },
    {
      id: 'roster-roi-1',
      type: WIDGET_TYPES.ROSTER_ROI,
      config: { teamName: undefined },
      col: 2,
      row: 2,
      colSpan: 1,
      rowSpan: 1,
    },
    {
      id: 'roster-impact-1',
      type: WIDGET_TYPES.ROSTER_IMPACT,
      config: {},
      col: 3,
      row: 2,
      colSpan: 1,
      rowSpan: 1,
    },
  ],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export default function DashboardPage() {
  // Use cached data from CoreDataProvider for instant loading
  const { players: playersData, teams: teamsData, isPlayersLoading, isTeamsLoading } = useCoreData();
  const players = playersData || [];
  const teams = teamsData || [];
  const isLoadingPlayers = isPlayersLoading;
  const isLoadingTeams = isTeamsLoading;

  // Load dashboards from local storage
  const [dashboards, setDashboards] = useLocalStorage<Record<string, any>>('cs2-dashboards', {
    'default': DEFAULT_DASHBOARD
  });

  // Active dashboard state
  const [activeDashboardId, setActiveDashboardId] = useLocalStorage<string>('cs2-active-dashboard', 'default');
  
  // State for adding/editing widgets
  const [showAddWidgetDialog, setShowAddWidgetDialog] = useState(false);
  const [showDashboardDialog, setShowDashboardDialog] = useState(false);
  const [newDashboardName, setNewDashboardName] = useState('');
  const [dashboardAction, setDashboardAction] = useState<'new' | 'rename' | 'delete'>('new');
  const [selectedWidgetType, setSelectedWidgetType] = useState(WIDGET_TYPES.DETAILED_PLAYER_INFO);
  const [widgetConfig, setWidgetConfig] = useState<Record<string, any>>({});
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);

  // Active dashboard with fallback to default
  const activeDashboard = dashboards[activeDashboardId] || dashboards['default'] || DEFAULT_DASHBOARD;

  // Generate a unique ID for widgets
  const generateWidgetId = () => `widget-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Add a widget to the dashboard
  const addWidget = () => {
    console.log('🎨 ADD WIDGET CALLED - Widget Type:', selectedWidgetType);
    console.log('🎨 ADD WIDGET CALLED - Config:', widgetConfig);
    console.log('🎨 ADD WIDGET CALLED - Editing ID:', editingWidgetId);
    
    // If editing, update existing widget
    if (editingWidgetId) {
      console.log('Editing widget ID:', editingWidgetId);
      
      // Create a deep copy of the current layout
      let foundWidget = false;
      const updatedLayout = activeDashboard.layout.map((widget: any) => {
        if (widget.id === editingWidgetId) {
          foundWidget = true;
          console.log('Found widget to update:', widget);
          
          // Create a new widget object with updated config
          const updatedWidget = {
            ...widget,
            config: { ...widgetConfig },
          };
          
          console.log('Updated widget:', updatedWidget);
          return updatedWidget;
        }
        return widget;
      });
      
      if (!foundWidget) {
        console.error('Widget not found for ID:', editingWidgetId);
        toast({
          title: 'Error',
          description: 'Could not find the widget to update.',
          variant: 'destructive',
        });
        return;
      }

      setDashboards({
        ...dashboards,
        [activeDashboardId]: {
          ...activeDashboard,
          layout: updatedLayout,
          updatedAt: new Date().toISOString(),
        }
      });

      toast({
        title: 'Widget Updated',
        description: `Updated the widget configuration.`,
      });
    } else {
      // Add new widget to the end
      const newWidget = {
        id: generateWidgetId(),
        type: selectedWidgetType,
        config: widgetConfig,
        col: 1,
        row: activeDashboard.layout.length + 1,
        colSpan: 1,
        rowSpan: 1,
      };

      setDashboards({
        ...dashboards,
        [activeDashboardId]: {
          ...activeDashboard,
          layout: [...activeDashboard.layout, newWidget],
          updatedAt: new Date().toISOString(),
        }
      });

      toast({
        title: 'Widget Added',
        description: `Added new ${WIDGET_INFO[selectedWidgetType]?.name || 'Widget'} widget to your dashboard.`,
      });
    }

    // Reset state and close dialog
    setWidgetConfig({});
    setEditingWidgetId(null);
    setShowAddWidgetDialog(false);
  };

  // Delete a widget from the dashboard
  const deleteWidget = (widgetId: string) => {
    const updatedLayout = activeDashboard.layout.filter((widget: any) => widget.id !== widgetId);
    
    setDashboards({
      ...dashboards,
      [activeDashboardId]: {
        ...activeDashboard,
        layout: updatedLayout,
        updatedAt: new Date().toISOString(),
      }
    });

    toast({
      title: 'Widget Removed',
      description: 'Widget has been removed from your dashboard.',
    });
  };

  // Create a new dashboard
  const createDashboard = () => {
    if (!newDashboardName.trim()) {
      toast({
        title: 'Name Required',
        description: 'Please enter a name for your dashboard.',
        variant: 'destructive',
      });
      return;
    }

    const dashboardExists = Object.values(dashboards).some(
      (d: any) => d.name === newDashboardName
    );
    
    if (dashboardExists) {
      toast({
        title: 'Dashboard Already Exists',
        description: 'A dashboard with that name already exists.',
        variant: 'destructive',
      });
      return;
    }

    const dashboardId = `dashboard-${Date.now()}`;
    setDashboards({
      ...dashboards,
      [dashboardId]: {
        name: newDashboardName,
        layout: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    });
    
    setActiveDashboardId(dashboardId);
    setNewDashboardName('');
    setShowDashboardDialog(false);

    toast({
      title: 'Dashboard Created',
      description: `Created new dashboard "${newDashboardName}".`,
    });
  };

  // Rename the current dashboard
  const renameDashboard = () => {
    if (!newDashboardName.trim()) {
      toast({
        title: 'Name Required',
        description: 'Please enter a name for your dashboard.',
        variant: 'destructive',
      });
      return;
    }

    setDashboards({
      ...dashboards,
      [activeDashboardId]: {
        ...activeDashboard,
        name: newDashboardName,
        updatedAt: new Date().toISOString(),
      }
    });
    
    setNewDashboardName('');
    setShowDashboardDialog(false);

    toast({
      title: 'Dashboard Renamed',
      description: `Renamed dashboard to "${newDashboardName}".`,
    });
  };

  // Delete the current dashboard
  const deleteDashboard = () => {
    if (activeDashboardId === 'default') {
      toast({
        title: 'Cannot Delete Default',
        description: 'The default dashboard cannot be deleted.',
        variant: 'destructive',
      });
      return;
    }

    const { [activeDashboardId]: _, ...remainingDashboards } = dashboards;
    setDashboards(remainingDashboards);
    setActiveDashboardId('default');
    setShowDashboardDialog(false);

    toast({
      title: 'Dashboard Deleted',
      description: `Deleted dashboard "${activeDashboard.name}".`,
    });
  };

  // Handle dashboard dialog actions
  const handleDashboardAction = () => {
    switch(dashboardAction) {
      case 'new':
        createDashboard();
        break;
      case 'rename':
        renameDashboard();
        break;
      case 'delete':
        deleteDashboard();
        break;
    }
  };

  // Edit an existing widget
  const editWidget = (widget: any) => {
    console.log('Editing widget:', widget);
    
    // Ensure we have a config object
    const safeConfig = widget.config || {};
    console.log('Initial widget config:', safeConfig);
    
    // Set the widget type first
    setSelectedWidgetType(widget.type);
    
    // Use timeout to ensure state updates happen in order
    setTimeout(() => {
      // Set widget config and editing ID
      setWidgetConfig(safeConfig);
      setEditingWidgetId(widget.id);
      setShowAddWidgetDialog(true);
      
      console.log('Widget config set to:', safeConfig);
    }, 0);
  };

  // Render a widget based on its type and configuration
  const renderWidget = (widget: any) => {
    const { type, config } = widget;

    switch (type) {
      case WIDGET_TYPES.DETAILED_PLAYER_INFO: {
        return <DetailedPlayerInfo playerId={config.playerId} />;
      }
      
      case WIDGET_TYPES.TOP_PLAYERS_BY_ROLE: {
        return <TopPlayersByRole role={config.role || 'AWP'} limit={config.limit || 10} />;
      }
      
      case WIDGET_TYPES.DETAILED_TEAM_INFO: {
        return <DetailedTeamInfo teamId={config.teamId} />;
      }
      
      case WIDGET_TYPES.DEFICIENCY_HEATMAP: {
        return <DeficiencyHeatmap teamId={config.teamId} />;
      }
      
      case WIDGET_TYPES.SIDE_PERFORMANCE_SPLIT: {
        return <SidePerformanceSplit playerIds={config.playerIds} limit={config.limit || 5} />;
      }
      
      case WIDGET_TYPES.SIDE_WIN_RATE: {
        return <SideWinRate teamId={config.teamId} />;
      }
      
      case WIDGET_TYPES.ROSTER_ROI: {
        return <RosterROI teamName={config.teamName} />;
      }
      
      case WIDGET_TYPES.MOMENTUM_TRACKER: {
        return <MomentumTracker teamName={config.teamName} eventCount={config.eventCount || 3} />;
      }
      
      case WIDGET_TYPES.CONSISTENCY_INDEX: {
        return <ConsistencyIndex teamName={config.teamName} />;
      }
      
      case WIDGET_TYPES.COMPETITIVE_POSITIONING: {
        return <CompetitivePositioning teams={config.teams || []} />;
      }

      // Block 2: Market Intelligence & Scouting
      case WIDGET_TYPES.VALUE_GAP_ANALYZER: {
        return <ValueGapAnalyzer roleFilter={config.roleFilter || 'All Roles'} limit={config.limit || 15} />;
      }

      case WIDGET_TYPES.ROLE_SCARCITY_INDEX: {
        return <RoleScarcityIndex />;
      }

      case WIDGET_TYPES.BREAKOUT_PLAYER_PREDICTOR: {
        return <BreakoutPlayerPredictor limit={config.limit || 10} />;
      }

      case WIDGET_TYPES.ROLE_TRANSITION_VIABILITY: {
        return <RoleTransitionViability playerId={config.playerId || null} />;
      }
      
      case WIDGET_TYPES.ROSTER_IMPACT: {
        return <RosterImpact />;
      }
      
      default:
        return (
          <div className="flex items-center justify-center h-full">
            <p className="text-sm text-muted-foreground">Unknown widget type</p>
          </div>
        );
    }
  };

  // Widget configuration form
  const renderWidgetConfigForm = () => {
    switch (selectedWidgetType) {
      case WIDGET_TYPES.DETAILED_PLAYER_INFO:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="player-select">Select Player</Label>
              <PlayerCombobox
                players={players}
                selectedPlayerId={widgetConfig.playerId || null}
                onSelect={(value) => setWidgetConfig({ ...widgetConfig, playerId: value })}
                placeholder="Search for a player..."
              />
            </div>
          </div>
        );
      
      case WIDGET_TYPES.TOP_PLAYERS_BY_ROLE:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="role-select">Select Role</Label>
              <Select 
                onValueChange={(value) => setWidgetConfig({ ...widgetConfig, role: value })}
                value={widgetConfig.role || "AWP"}
              >
                <SelectTrigger id="role-select">
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="AWP">AWP</SelectItem>
                  <SelectItem value="IGL">IGL</SelectItem>
                  <SelectItem value="Support">Support</SelectItem>
                  <SelectItem value="Lurker">Lurker</SelectItem>
                  <SelectItem value="Spacetaker">Spacetaker</SelectItem>
                  <SelectItem value="Anchor">Anchor</SelectItem>
                  <SelectItem value="Rotator">Rotator</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="players-limit">Number of Players</Label>
              <Input
                id="players-limit"
                type="number"
                value={widgetConfig.limit || 10}
                min={1}
                max={20}
                onChange={(e) => setWidgetConfig({ ...widgetConfig, limit: parseInt(e.target.value) || 10 })}
              />
            </div>
          </div>
        );
      
      case WIDGET_TYPES.DETAILED_TEAM_INFO:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="team-select">Select Team</Label>
              <TeamCombobox
                teams={teams}
                selectedTeamId={widgetConfig.teamId || null}
                onSelect={(value) => {
                  console.log('Team combobox (Detailed Info) selected:', value);
                  
                  // Update the widget config state with the new team ID
                  const newConfig = { ...widgetConfig, teamId: value };
                  console.log('New widget config:', newConfig);
                  
                  // Immediately update the state to ensure it's captured
                  setWidgetConfig(newConfig);
                  
                  // Force a re-render
                  setTimeout(() => {
                    // Double check our config was updated 
                    console.log('Current widget config after team selection:', newConfig);
                  }, 0);
                }}
                placeholder="Search for a team..."
              />
            </div>
          </div>
        );
      
      case WIDGET_TYPES.DEFICIENCY_HEATMAP:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="team-select-deficiency">Select Team</Label>
              <TeamCombobox
                teams={teams}
                selectedTeamId={widgetConfig.teamId || null}
                onSelect={(value) => setWidgetConfig({ ...widgetConfig, teamId: value })}
                placeholder="Search for a team..."
              />
            </div>
          </div>
        );
      
      case WIDGET_TYPES.SIDE_WIN_RATE:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Select Team</Label>
              <TeamCombobox
                teams={teams}
                selectedTeamId={widgetConfig.teamId || null}
                onSelect={(teamId) => setWidgetConfig({ ...widgetConfig, teamId })}
                placeholder="Select a team..."
              />
            </div>
          </div>
        );
      
      case WIDGET_TYPES.SIDE_PERFORMANCE_SPLIT:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Select Players to Compare (Max 10)</Label>
              <div className="space-y-2">
                {[0, 1, 2, 3, 4].map((index) => (
                  <PlayerCombobox
                    key={index}
                    players={players}
                    selectedPlayerId={widgetConfig.playerIds?.[index] || null}
                    onSelect={(playerId) => {
                      const currentPlayerIds = widgetConfig.playerIds || [];
                      const newPlayerIds = [...currentPlayerIds];
                      if (playerId) {
                        newPlayerIds[index] = playerId;
                      } else {
                        newPlayerIds.splice(index, 1);
                      }
                      setWidgetConfig({ ...widgetConfig, playerIds: newPlayerIds.filter(Boolean) });
                    }}
                    placeholder={`Player ${index + 1} (optional)`}
                  />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Leave blank to show top 5 players by PIV
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="players-limit-split">Number of Top Players (if not selecting)</Label>
              <Input
                id="players-limit-split"
                type="number"
                value={widgetConfig.limit || 5}
                min={1}
                max={10}
                onChange={(e) => setWidgetConfig({ ...widgetConfig, limit: parseInt(e.target.value) || 5 })}
              />
            </div>
          </div>
        );
      
      case WIDGET_TYPES.ROSTER_ROI:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="team-select-roi">Team Filter (Optional)</Label>
              <TeamCombobox
                teams={teams}
                selectedTeamId={teams.find(t => t.name === widgetConfig.teamName)?.id || null}
                onSelect={(teamId) => {
                  const selectedTeam = teams.find(t => t.id === teamId);
                  setWidgetConfig({ ...widgetConfig, teamName: selectedTeam?.name || null });
                }}
                placeholder="All teams"
              />
              <p className="text-xs text-muted-foreground">
                Leave blank to show all teams
              </p>
            </div>
          </div>
        );
      
      case WIDGET_TYPES.MOMENTUM_TRACKER:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="team-select-momentum">Team Filter (Optional)</Label>
              <TeamCombobox
                teams={teams}
                selectedTeamId={teams.find(t => t.name === widgetConfig.teamName)?.id || null}
                onSelect={(teamId) => {
                  const selectedTeam = teams.find(t => t.id === teamId);
                  setWidgetConfig({ ...widgetConfig, teamName: selectedTeam?.name || null });
                }}
                placeholder="All teams"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="event-count">Recent Events to Compare</Label>
              <Input
                id="event-count"
                type="number"
                value={widgetConfig.eventCount || 3}
                min={1}
                max={10}
                onChange={(e) => setWidgetConfig({ ...widgetConfig, eventCount: parseInt(e.target.value) || 3 })}
              />
              <p className="text-xs text-muted-foreground">
                Compare last {widgetConfig.eventCount || 3} events vs overall average
              </p>
            </div>
          </div>
        );
      
      case WIDGET_TYPES.CONSISTENCY_INDEX:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="team-select-consistency">Team Filter (Optional)</Label>
              <TeamCombobox
                teams={teams}
                selectedTeamId={teams.find(t => t.name === widgetConfig.teamName)?.id || null}
                onSelect={(teamId) => {
                  const selectedTeam = teams.find(t => t.id === teamId);
                  setWidgetConfig({ ...widgetConfig, teamName: selectedTeam?.name || null });
                }}
                placeholder="All teams"
              />
              <p className="text-xs text-muted-foreground">
                Leave blank to show top consistent players across all teams
              </p>
            </div>
          </div>
        );
      
      case WIDGET_TYPES.COMPETITIVE_POSITIONING:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Select Teams to Compare (Max 4)</Label>
              <div className="space-y-2">
                {[0, 1, 2, 3].map((index) => (
                  <TeamCombobox
                    key={index}
                    teams={teams}
                    selectedTeamId={
                      widgetConfig.teams?.[index]
                        ? teams.find(t => t.name === widgetConfig.teams[index])?.id || null
                        : null
                    }
                    onSelect={(teamId) => {
                      const selectedTeam = teams.find(t => t.id === teamId);
                      const currentTeams = widgetConfig.teams || [];
                      const newTeams = [...currentTeams];
                      if (selectedTeam) {
                        newTeams[index] = selectedTeam.name;
                      } else {
                        newTeams.splice(index, 1);
                      }
                      setWidgetConfig({ ...widgetConfig, teams: newTeams.filter(Boolean) });
                    }}
                    placeholder={`Team ${index + 1} (optional)`}
                  />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Leave blank to show top 4 teams by TIR
              </p>
            </div>
          </div>
        );

      // Block 2 Config UIs
      case WIDGET_TYPES.VALUE_GAP_ANALYZER:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Role Filter</Label>
              <Select
                value={widgetConfig.roleFilter || 'All Roles'}
                onValueChange={(value) => setWidgetConfig({ ...widgetConfig, roleFilter: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All Roles">All Roles</SelectItem>
                  <SelectItem value="AWP">AWP</SelectItem>
                  <SelectItem value="Lurker">Lurker</SelectItem>
                  <SelectItem value="Spacetaker">Spacetaker</SelectItem>
                  <SelectItem value="Support">Support</SelectItem>
                  <SelectItem value="Anchor">Anchor</SelectItem>
                  <SelectItem value="Rotator">Rotator</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Max Results</Label>
              <Input
                type="number"
                min="5"
                max="30"
                value={widgetConfig.limit || 15}
                onChange={(e) => setWidgetConfig({ ...widgetConfig, limit: parseInt(e.target.value) || 15 })}
              />
            </div>
          </div>
        );

      case WIDGET_TYPES.ROLE_SCARCITY_INDEX:
        return (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              This widget analyzes all roles automatically. No configuration needed.
            </p>
          </div>
        );

      case WIDGET_TYPES.BREAKOUT_PLAYER_PREDICTOR:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Max Results</Label>
              <Input
                type="number"
                min="5"
                max="20"
                value={widgetConfig.limit || 10}
                onChange={(e) => setWidgetConfig({ ...widgetConfig, limit: parseInt(e.target.value) || 10 })}
              />
              <p className="text-xs text-muted-foreground">
                Number of breakout candidates to display
              </p>
            </div>
          </div>
        );

      case WIDGET_TYPES.ROLE_TRANSITION_VIABILITY:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="player-select-transition">Player (Optional)</Label>
              <PlayerCombobox
                players={players}
                selectedPlayerId={widgetConfig.playerId || null}
                onSelect={(playerId) => {
                  setWidgetConfig({ ...widgetConfig, playerId });
                }}
                placeholder="All players"
              />
              <p className="text-xs text-muted-foreground">
                Leave blank to show top 20 players with transition analysis
              </p>
            </div>
          </div>
        );
      
      case WIDGET_TYPES.ROSTER_IMPACT:
        return (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              This widget shows the top 5 most impactful roster transfers, analyzing how players improved their new teams.
            </p>
          </div>
        );
      
      default:
        return <div>No configuration needed for this widget.</div>;
    }
  };

  // Show loading spinner while fetching data
  if (isLoadingPlayers || isLoadingTeams) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)]">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6 px-4 max-w-screen-2xl">
      {/* Dashboard Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-blue-50 flex items-center">
            <Grid className="mr-2 h-5 w-5 text-blue-400" />
            <span>
              {activeDashboard.name || 'My Dashboard'}
            </span>
          </h1>
          <p className="text-sm text-blue-300 mt-1">
            Your customizable analytics hub
          </p>
        </div>
        
        <div className="flex space-x-2">
          <Select
            value={activeDashboardId}
            onValueChange={(value) => setActiveDashboardId(value)}
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Select Dashboard" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(dashboards).map(([id, dashboard]) => (
                <SelectItem key={id} value={id}>
                  {dashboard.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <Dialog open={showDashboardDialog} onOpenChange={setShowDashboardDialog}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDashboardAction('new');
                  setNewDashboardName('');
                  setShowDashboardDialog(true);
                }}
              >
                <Plus className="mr-1 h-4 w-4" />
                New
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {dashboardAction === 'new' ? 'Create New Dashboard' : 
                   dashboardAction === 'rename' ? 'Rename Dashboard' : 
                   'Delete Dashboard'}
                </DialogTitle>
                <DialogDescription>
                  {dashboardAction === 'new' ? 'Create a new dashboard with a custom name.' : 
                   dashboardAction === 'rename' ? 'Enter a new name for your dashboard.' : 
                   'Are you sure you want to delete this dashboard? This action cannot be undone.'}
                </DialogDescription>
              </DialogHeader>
              
              {dashboardAction !== 'delete' && (
                <div className="space-y-4 py-2">
                  <div className="space-y-2">
                    <Label htmlFor="dashboard-name">Dashboard Name</Label>
                    <Input
                      id="dashboard-name"
                      placeholder="Enter dashboard name"
                      value={newDashboardName}
                      onChange={(e) => setNewDashboardName(e.target.value)}
                    />
                  </div>
                </div>
              )}
              
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowDashboardDialog(false)}>
                  Cancel
                </Button>
                <Button 
                  onClick={handleDashboardAction}
                  variant={dashboardAction === 'delete' ? 'destructive' : 'default'}
                >
                  {dashboardAction === 'new' ? 'Create' : 
                   dashboardAction === 'rename' ? 'Rename' : 
                   'Delete'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDashboardAction('rename');
              setNewDashboardName(activeDashboard.name || '');
              setShowDashboardDialog(true);
            }}
          >
            Rename
          </Button>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDashboardAction('delete');
              setShowDashboardDialog(true);
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          
          <Dialog open={showAddWidgetDialog} onOpenChange={setShowAddWidgetDialog}>
            <DialogTrigger asChild>
              <Button 
                onClick={() => {
                  setSelectedWidgetType(WIDGET_TYPES.DETAILED_PLAYER_INFO);
                  setWidgetConfig({});
                  setEditingWidgetId(null);
                  setShowAddWidgetDialog(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Widget
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editingWidgetId ? 'Edit Widget' : 'Add Widget'}
                </DialogTitle>
                <DialogDescription>
                  {editingWidgetId 
                    ? 'Configure the widget settings.' 
                    : 'Select a widget type and configure its settings.'}
                </DialogDescription>
              </DialogHeader>
              
              {!editingWidgetId && (
                <div className="grid grid-cols-2 gap-2 py-4 max-h-[50vh] overflow-y-auto pr-2">
                  {Object.entries(WIDGET_TYPES).map(([key, value]) => (
                    <Card 
                      key={key} 
                      className={`cursor-pointer ${selectedWidgetType === value ? 'border-blue-500 bg-blue-950/30' : 'border-gray-700'}`}
                      onClick={() => {
                        setSelectedWidgetType(value);
                        // Set default config based on widget type
                        if (value === WIDGET_TYPES.SIDE_PERFORMANCE_SPLIT) {
                          setWidgetConfig({ limit: 5 });
                        } else if (value === WIDGET_TYPES.TOP_PLAYERS_BY_ROLE) {
                          setWidgetConfig({ role: 'AWP', limit: 10 });
                        } else {
                          setWidgetConfig({});
                        }
                      }}
                    >
                      <CardHeader className="p-3">
                        <CardTitle className="text-sm">{WIDGET_INFO[value].name}</CardTitle>
                      </CardHeader>
                      <CardContent className="px-3 pb-3 pt-0">
                        <p className="text-xs text-muted-foreground">
                          {WIDGET_INFO[value].description}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
              
              <div className="py-4">
                {renderWidgetConfigForm()}
              </div>
              
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowAddWidgetDialog(false)}>
                  Cancel
                </Button>
                <Button onClick={addWidget}>
                  <Save className="mr-2 h-4 w-4" />
                  {editingWidgetId ? 'Update Widget' : 'Add Widget'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>
      
      {/* Dashboard Content */}
      <div className="border border-blue-900/30 rounded-lg p-4 bg-blue-950/40">
        {activeDashboard.layout.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Grid className="h-12 w-12 mb-4 text-blue-500 opacity-50" />
            <h3 className="text-xl font-medium text-blue-200 mb-2">Your dashboard is empty</h3>
            <p className="text-blue-300 max-w-md mb-6">
              Add widgets to create your custom analytics view with player cards, team comparisons, and performance charts.
            </p>
            <Button onClick={() => setShowAddWidgetDialog(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Add Your First Widget
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {activeDashboard.layout.map((widget: any) => (
              <Card 
                key={widget.id}
                className="h-[28rem] overflow-hidden relative"
                style={{ 
                  gridColumn: `span ${widget.colSpan}`,
                  gridRow: `span ${widget.rowSpan}`,
                }}
              >
                <CardHeader className="pb-1 pt-2 px-3 flex flex-row justify-between items-center">
                  <CardTitle className="text-sm truncate max-w-[70%]">
                    {WIDGET_INFO[widget.type]?.name || "Widget"}
                  </CardTitle>
                  <div className="flex space-x-1">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-7 w-7"
                      onClick={() => editWidget(widget)}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 20h9"></path>
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                      </svg>
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-7 w-7"
                      onClick={() => deleteWidget(widget.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="p-0 h-[calc(100%-2.1rem)] overflow-y-auto custom-scrollbar">
                  <div className="p-3 pb-12">
                    {renderWidget(widget)}
                    <div className="absolute right-3 bottom-4 text-blue-400 bg-blue-900/50 p-1.5 rounded-full shadow-md animate-pulse border border-blue-500/30">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M7 13l5 5 5-5M7 6l5 5 5-5"/>
                      </svg>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}