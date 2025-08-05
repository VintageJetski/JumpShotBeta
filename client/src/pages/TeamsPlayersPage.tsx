import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Save, Crown, Filter, PlusCircle, X, Edit3 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

interface TeamPlayer {
  name: string;
  team: string;
  steamId?: string;
  tRole: string;
  ctRole: string;
  igl: boolean;
  isActive: boolean;
}

const T_SIDE_ROLES = ['Spacetaker', 'Lurker', 'Support', 'AWP'];
const CT_SIDE_ROLES = ['Anchor', 'Rotator', 'AWP'];
const AVAILABLE_TEAMS = ['No Team', 'Virtus.pro', 'The MongolZ', 'Team Vitality', 'Team Spirit', 'Team Liquid', 'Team Falcons', 'Natus Vincere', 'MOUZ', 'GamerLegion', 'G2 Esports', 'FURIA', 'FaZe Clan', 'Aurora', 'BIG', 'Astralis', '3DMAX'];

const ROLE_COLORS: Record<string, string> = {
  'AWP': "bg-purple-500/20 text-purple-300 border-purple-500/30",
  'Spacetaker': "bg-orange-500/20 text-orange-300 border-orange-500/30", 
  'Lurker': "bg-green-500/20 text-green-300 border-green-500/30",
  'Anchor': "bg-blue-500/20 text-blue-300 border-blue-500/30",
  'Support': "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
  'Rotator': "bg-cyan-500/20 text-cyan-300 border-cyan-500/30",
};

export default function TeamsPlayersPage() {
  const [filterTeam, setFilterTeam] = useState<string>("all");
  const [editingCell, setEditingCell] = useState<{playerId: string, field: string} | null>(null);
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [steamIdEdit, setSteamIdEdit] = useState<{player: TeamPlayer, isOpen: boolean, value: string}>({
    player: {} as TeamPlayer,
    isOpen: false,
    value: ''
  });
  const [newPlayer, setNewPlayer] = useState<Partial<TeamPlayer>>({
    name: '',
    team: AVAILABLE_TEAMS[1], // Skip "No Team" as default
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
      // Always refetch to get server truth, removing optimistic update complexity
      queryClient.invalidateQueries({ queryKey: ['/api/teams-players'] });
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
        team: AVAILABLE_TEAMS[1], // Skip "No Team" as default
        steamId: '',
        tRole: T_SIDE_ROLES[0],
        ctRole: CT_SIDE_ROLES[0],
        igl: false,
        isActive: true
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

  // Filter data
  const filteredData = teamsData?.filter(player => 
    filterTeam === "all" || player.team === filterTeam
  ) || [];

  // Get unique teams from data
  const uniqueTeams = [...new Set(teamsData?.map(p => p.team) || [])];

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
    type?: 'text' | 'select' | 'switch',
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
                        options={AVAILABLE_TEAMS}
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
                  {AVAILABLE_TEAMS.map(team => (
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
    </div>
  );
}