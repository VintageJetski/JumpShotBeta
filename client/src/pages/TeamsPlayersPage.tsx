import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Save, Crown, Filter, PlusCircle, X, Edit3, DollarSign } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

interface TeamPlayer {
  name: string;
  team: string;
  steamId?: string;
  tRole: string;
  ctRole: string;
  igl: boolean;
  isActive: boolean;
  playerImageUrl?: string;
  countryCode?: string;
  age?: number;
  price?: number;
  contractEnd?: string;
  specialistMaps?: string[];
}

const T_SIDE_ROLES = ['Spacetaker', 'Lurker', 'Support', 'AWP'];
const CT_SIDE_ROLES = ['Anchor', 'Rotator', 'AWP'];

const ROLE_COLORS: Record<string, string> = {
  'AWP': "bg-purple-500/20 text-purple-300 border-purple-500/30",
  'Spacetaker': "bg-orange-500/20 text-orange-300 border-orange-500/30", 
  'Lurker': "bg-green-500/20 text-green-300 border-green-500/30",
  'Anchor': "bg-blue-500/20 text-blue-300 border-blue-500/30",
  'Support': "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
  'Rotator': "bg-cyan-500/20 text-cyan-300 border-cyan-500/30",
};

export default function TeamsPlayersPage() {
  const { toast } = useToast();
  const [filterTeam, setFilterTeam] = useState<string>("all");
  const [editingCell, setEditingCell] = useState<{playerId: string, field: string} | null>(null);
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [showAddTeam, setShowAddTeam] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [steamIdEdit, setSteamIdEdit] = useState<{player: TeamPlayer, isOpen: boolean, value: string}>({
    player: {} as TeamPlayer,
    isOpen: false,
    value: ''
  });
  const [newPlayer, setNewPlayer] = useState<Partial<TeamPlayer>>({
    name: '',
    team: '',
    steamId: '',
    tRole: T_SIDE_ROLES[0],
    ctRole: CT_SIDE_ROLES[0],
    igl: false,
    isActive: true
  });
  const queryClient = useQueryClient();

  // Fetch teams and players data
  const { data: teamsData, isLoading } = useQuery({
    queryKey: ['/api/teams-players'],
    queryFn: async () => {
      const response = await fetch('/api/teams-players');
      if (!response.ok) throw new Error('Failed to fetch teams data');
      return response.json() as TeamPlayer[];
    }
  });

  // Fetch available teams
  const { data: availableTeams } = useQuery({
    queryKey: ['/api/manage/teams'],
    queryFn: async () => {
      const response = await fetch('/api/manage/teams');
      if (!response.ok) throw new Error('Failed to fetch teams');
      return response.json() as string[];
    }
  });

  // Update field mutation for inline editing
  const updateFieldMutation = useMutation({
    mutationFn: async ({ playerName, field, value }: { playerName: string, field: string, value: any }) => {
      const response = await fetch('/api/teams-players/update-field', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName, field, value })
      });
      if (!response.ok) throw new Error('Failed to update field');
      return response.json();
    },

    onSettled: () => {
      // Invalidate all player-related queries to ensure dashboard widgets and Scout get updated data
      queryClient.invalidateQueries({ queryKey: ['/api/teams-players'] });
      queryClient.invalidateQueries({ queryKey: ['/api/players-with-piv'] });
      queryClient.invalidateQueries({ queryKey: ['/api/enhanced/players'] });
      queryClient.invalidateQueries({ queryKey: ['/api/players'] });
      setEditingCell(null);
    }
  });

  // Add player mutation
  const addPlayerMutation = useMutation({
    mutationFn: async (player: Partial<TeamPlayer>) => {
      const response = await fetch('/api/teams-players', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(player)
      });
      if (!response.ok) throw new Error('Failed to add player');
      return response.json();
    },

    onSettled: () => {
      // Always refetch to get server truth, removing optimistic update complexity
      queryClient.invalidateQueries({ queryKey: ['/api/teams-players'] });
      setShowAddPlayer(false);
      setNewPlayer({
        name: '',
        team: availableTeams?.[0] || '',
        steamId: '',
        tRole: T_SIDE_ROLES[0],
        ctRole: CT_SIDE_ROLES[0],
        igl: false,
        isActive: true
      });
    }
  });

  // Add team mutation
  const addTeamMutation = useMutation({
    mutationFn: async (teamName: string) => {
      const response = await fetch('/api/manage/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: teamName })
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to add team');
      }
      return response.json();
    },

    onSuccess: () => {
      // Refetch teams list to include the new team
      queryClient.invalidateQueries({ queryKey: ['/api/manage/teams'] });
      setShowAddTeam(false);
      setNewTeamName('');
      toast({
        title: "Team added successfully",
        description: `Team "${newTeamName}" has been added to the database.`,
      });
    },

    onError: (error: Error) => {
      toast({
        title: "Error adding team",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  // Save all changes mutation
  const saveAllMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/teams-players/save-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: teamsData })
      });
      if (!response.ok) throw new Error('Failed to save all changes');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/teams-players'] });
    }
  });

  // Filter data (exclude placeholder entries for empty teams)
  const filteredData = teamsData?.filter(player => 
    !player.name.startsWith('__EMPTY_TEAM_') && // Exclude placeholder entries
    (filterTeam === "all" || player.team === filterTeam)
  ) || [];

  // Get unique teams from data + managed teams
  const uniqueTeams = [...new Set([
    ...(teamsData?.map(p => p.team) || []),
    ...(availableTeams || [])
  ])];

  const handleFieldUpdate = (playerName: string, field: string, value: any) => {
    updateFieldMutation.mutate({ playerName, field, value });
  };

  const RoleBadge = ({ role }: { role: string }) => (
    <Badge variant="outline" className={`${ROLE_COLORS[role] || 'bg-gray-500/20 text-gray-300'} font-mono text-xs`}>
      {role}
    </Badge>
  );

  const EditableCell = ({ 
    player, 
    field, 
    value, 
    type = 'text',
    options = []
  }: {
    player: TeamPlayer,
    field: string,
    value: any,
    type?: 'text' | 'select' | 'switch' | 'number',
    options?: string[]
  }) => {
    const cellId = `${player.name}-${field}`;
    const isEditing = editingCell?.playerId === player.name && editingCell?.field === field;

    if (type === 'switch') {
      return (
        <Switch
          checked={value}
          onCheckedChange={(checked) => handleFieldUpdate(player.name, field, checked)}
          disabled={updateFieldMutation.isPending}
        />
      );
    }

    if (type === 'select') {
      return (
        <Select
          value={value}
          onValueChange={(newValue) => handleFieldUpdate(player.name, field, newValue)}
          disabled={updateFieldMutation.isPending}
        >
          <SelectTrigger className="w-full min-w-[120px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map(option => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }

    if (type === 'number') {
      const [localValue, setLocalValue] = useState(String(value || '0'));
      
      // Sync local state with prop value when it changes (e.g., after refetch)
      // Normalize to string to handle both string and number props
      useEffect(() => {
        setLocalValue(String(value || '0'));
      }, [value]);
      
      const formatPrice = (price: number) => {
        if (price >= 1000000) {
          return `$${(price / 1000000).toFixed(1)}M`;
        } else if (price >= 1000) {
          return `$${(price / 1000).toFixed(0)}K`;
        }
        return `$${price}`;
      };

      const handleSave = (newValue: string) => {
        const numValue = Number(newValue) || 0;
        const originalValue = Number(value) || 0;
        if (numValue !== originalValue) {
          handleFieldUpdate(player.name, field, numValue);
        }
      };

      return (
        <div className="flex items-center gap-2">
          <Input
            type="number"
            value={localValue}
            onChange={(e) => setLocalValue(e.target.value)}
            onBlur={(e) => handleSave(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleSave(e.currentTarget.value);
                e.currentTarget.blur();
              }
            }}
            className="min-w-[120px]"
            disabled={updateFieldMutation.isPending}
            min={0}
            step={10000}
            data-testid={`input-${field}-${player.name}`}
          />
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatPrice(Number(localValue) || 0)}
          </span>
        </div>
      );
    }

    return (
      <Input
        value={value}
        onChange={(e) => {
          // For immediate local updates, we'll handle this differently
          // For now, just trigger on blur or enter
        }}
        onBlur={(e) => {
          if (e.target.value !== value) {
            handleFieldUpdate(player.name, field, e.target.value);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            if (e.currentTarget.value !== value) {
              handleFieldUpdate(player.name, field, e.currentTarget.value);
            }
          }
        }}
        className="min-w-[100px]"
        disabled={updateFieldMutation.isPending}
      />
    );
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-8">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading teams and players...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 space-y-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Crown className="h-6 w-6" />
            Teams & Players Management
          </CardTitle>

        </CardHeader>
        <CardContent>
          {/* Filters and Actions */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4" />
                <Select value={filterTeam} onValueChange={setFilterTeam}>
                  <SelectTrigger className="w-[200px]">
                    <SelectValue placeholder="Filter by team" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Teams</SelectItem>
                    <SelectItem value="No Team">No Team</SelectItem>
                    {uniqueTeams.filter(team => team !== "No Team").map(team => (
                      <SelectItem key={team} value={team}>
                        {team}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <Button
                onClick={() => setShowAddTeam(true)}
                variant="outline"
                className="flex items-center gap-2"
              >
                <PlusCircle className="h-4 w-4" />
                Add Team
              </Button>
              <Button
                onClick={() => setShowAddPlayer(true)}
                variant="outline"
                className="flex items-center gap-2"
              >
                <PlusCircle className="h-4 w-4" />
                Add Player
              </Button>
              <Button
                onClick={() => saveAllMutation.mutate()}
                disabled={saveAllMutation.isPending}
                className="flex items-center gap-2"
              >
                <Save className="h-4 w-4" />
                {saveAllMutation.isPending ? 'Saving...' : 'Save All Changes'}
              </Button>
            </div>
          </div>

          {/* Players Table */}
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team</TableHead>
                  <TableHead>Player</TableHead>
                  <TableHead>Steam ID</TableHead>
                  <TableHead>T-Side Role</TableHead>
                  <TableHead>CT-Side Role</TableHead>
                  <TableHead>IGL</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Age</TableHead>
                  <TableHead>Est. Transfer Value (Buyout)</TableHead>
                  <TableHead>Contract End</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredData.map((player, index) => (
                  <TableRow key={`${player.name}-${index}`}>
                    <TableCell>
                      <EditableCell 
                        player={player}
                        field="team"
                        value={player.team}
                        type="select"
                        options={availableTeams || []}
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      <EditableCell 
                        player={player}
                        field="name"
                        value={player.name}
                        type="text"
                      />
                    </TableCell>
                    <TableCell>
                      <Dialog 
                        open={steamIdEdit.isOpen && steamIdEdit.player.name === player.name} 
                        onOpenChange={(open) => setSteamIdEdit(prev => ({...prev, isOpen: open}))}
                      >
                        <DialogTrigger asChild>
                          <Button
                            variant="ghost"
                            className="h-auto p-2 justify-start font-mono text-xs text-left"
                            onClick={() => setSteamIdEdit({
                              player,
                              isOpen: true,
                              value: player.steamId || ''
                            })}
                          >
                            <div className="flex items-center gap-2 w-full">
                              <span className="flex-1 truncate">
                                {player.steamId || 'Click to add Steam ID'}
                              </span>
                              <Edit3 className="h-3 w-3 opacity-50" />
                            </div>
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-md">
                          <DialogHeader>
                            <DialogTitle>Edit Steam ID</DialogTitle>
                            <DialogDescription>
                              Update Steam ID for {player.name}
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4">
                            <div className="space-y-2">
                              <Label htmlFor="steamId">Steam ID</Label>
                              <Input
                                id="steamId"
                                value={steamIdEdit.value}
                                onChange={(e) => setSteamIdEdit(prev => ({...prev, value: e.target.value}))}
                                className="font-mono"
                                placeholder="Enter Steam ID (e.g., 76561198855375325)"
                                autoFocus
                              />
                            </div>
                          </div>
                          <DialogFooter>
                            <Button
                              variant="outline"
                              onClick={() => setSteamIdEdit(prev => ({...prev, isOpen: false}))}
                            >
                              Cancel
                            </Button>
                            <Button
                              onClick={() => {
                                handleFieldUpdate(player.name, 'steamId', steamIdEdit.value);
                                setSteamIdEdit(prev => ({...prev, isOpen: false}));
                              }}
                              disabled={updateFieldMutation.isPending}
                            >
                              {updateFieldMutation.isPending ? 'Saving...' : 'Save'}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <EditableCell 
                          player={player}
                          field="tRole"
                          value={player.tRole}
                          type="select"
                          options={T_SIDE_ROLES}
                        />
                        <RoleBadge role={player.tRole} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <EditableCell 
                          player={player}
                          field="ctRole"
                          value={player.ctRole}
                          type="select"
                          options={CT_SIDE_ROLES}
                        />
                        <RoleBadge role={player.ctRole} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <EditableCell 
                          player={player}
                          field="igl"
                          value={player.igl}
                          type="switch"
                        />
                        {player.igl && <Crown className="h-4 w-4 text-yellow-500" />}
                      </div>
                    </TableCell>
                    <TableCell>
                      <EditableCell 
                        player={player}
                        field="isActive"
                        value={player.isActive}
                        type="switch"
                      />
                    </TableCell>
                    <TableCell>
                      <EditableCell 
                        player={player}
                        field="countryCode"
                        value={player.countryCode || ''}
                        type="select"
                        options={['AU', 'BA', 'BE', 'BR', 'CA', 'CN', 'DE', 'DK', 'ES', 'FI', 'FR', 'HU', 'IL', 'KZ', 'LV', 'MK', 'MN', 'NO', 'PL', 'RU', 'SE', 'SK', 'TR', 'UA', 'UK', 'US', 'Other']}
                      />
                    </TableCell>
                    <TableCell>
                      <EditableCell 
                        player={player}
                        field="age"
                        value={player.age?.toString() || ''}
                        type="select"
                        options={Array.from({length: 20}, (_, i) => (i + 18).toString())}
                      />
                    </TableCell>
                    <TableCell>
                      <EditableCell 
                        player={player}
                        field="price"
                        value={player.price?.toString() || '0'}
                        type="number"
                      />
                    </TableCell>
                    <TableCell>
                      <EditableCell 
                        player={player}
                        field="contractEnd"
                        value={player.contractEnd || ''}
                        type="select"
                        options={['2024', '2025', '2026', '2027', '2028', '2029', '2030']}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 text-sm text-muted-foreground">
            Showing {filteredData.length} players from {filterTeam === 'all' ? 'all teams' : filterTeam}
          </div>
        </CardContent>
      </Card>

      {/* Add Player Dialog */}
      <Dialog open={showAddPlayer} onOpenChange={setShowAddPlayer}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Add New Player</DialogTitle>
            <DialogDescription>
              Add a new player to the database with their role assignments.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <label htmlFor="name" className="text-right">Name</label>
              <Input
                id="name"
                value={newPlayer.name || ''}
                onChange={(e) => setNewPlayer({...newPlayer, name: e.target.value})}
                className="col-span-3"
                placeholder="Player name"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <label htmlFor="team" className="text-right">Team</label>
              <Select value={newPlayer.team} onValueChange={(value) => setNewPlayer({...newPlayer, team: value})}>
                <SelectTrigger className="col-span-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(availableTeams || []).map(team => (
                    <SelectItem key={team} value={team}>{team}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <label htmlFor="steamId" className="text-right">Steam ID</label>
              <Input
                id="steamId"
                value={newPlayer.steamId || ''}
                onChange={(e) => setNewPlayer({...newPlayer, steamId: e.target.value})}
                className="col-span-3"
                placeholder="Steam ID"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <label htmlFor="tRole" className="text-right">T-Side Role</label>
              <Select value={newPlayer.tRole} onValueChange={(value) => setNewPlayer({...newPlayer, tRole: value})}>
                <SelectTrigger className="col-span-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {T_SIDE_ROLES.map(role => (
                    <SelectItem key={role} value={role}>{role}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <label htmlFor="ctRole" className="text-right">CT-Side Role</label>
              <Select value={newPlayer.ctRole} onValueChange={(value) => setNewPlayer({...newPlayer, ctRole: value})}>
                <SelectTrigger className="col-span-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CT_SIDE_ROLES.map(role => (
                    <SelectItem key={role} value={role}>{role}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <label htmlFor="igl" className="text-right">IGL</label>
              <div className="col-span-3">
                <Switch
                  id="igl"
                  checked={newPlayer.igl || false}
                  onCheckedChange={(checked) => setNewPlayer({...newPlayer, igl: checked})}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddPlayer(false)}>
              Cancel
            </Button>
            <Button 
              onClick={() => addPlayerMutation.mutate(newPlayer)}
              disabled={addPlayerMutation.isPending || !newPlayer.name}
            >
              {addPlayerMutation.isPending ? 'Adding...' : 'Add Player'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Team Dialog */}
      <Dialog open={showAddTeam} onOpenChange={setShowAddTeam}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Add New Team</DialogTitle>
            <DialogDescription>
              Add a new team to the database. This team will be available when adding players.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="teamName" className="text-right">Team Name</Label>
              <Input
                id="teamName"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                className="col-span-3"
                placeholder="Enter team name"
                data-testid="input-team-name"
              />
            </div>
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowAddTeam(false)}
              data-testid="button-cancel-team"
            >
              Cancel
            </Button>
            <Button 
              onClick={() => addTeamMutation.mutate(newTeamName)}
              disabled={addTeamMutation.isPending || !newTeamName.trim()}
              data-testid="button-add-team"
            >
              {addTeamMutation.isPending ? 'Adding...' : 'Add Team'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}