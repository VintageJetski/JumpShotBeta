import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlusCircle, Save, Users, Shield, Target, Eye, Anchor, RotateCcw } from "lucide-react";
import { PlayerRole } from "@shared/types";

interface TeamPlayer {
  name: string;
  team: string;
  role: string;
  igl: boolean;
  awp: boolean;
}

const ROLE_ICONS = {
  [PlayerRole.IGL]: Shield,
  [PlayerRole.AWP]: Target,
  [PlayerRole.Spacetaker]: PlusCircle,
  [PlayerRole.Lurker]: Eye,
  [PlayerRole.Anchor]: Anchor,
  [PlayerRole.Support]: Users,
  [PlayerRole.Rotator]: RotateCcw,
};

const ROLE_COLORS = {
  [PlayerRole.IGL]: "bg-red-500/20 text-red-300 border-red-500/30",
  [PlayerRole.AWP]: "bg-purple-500/20 text-purple-300 border-purple-500/30",
  [PlayerRole.Spacetaker]: "bg-orange-500/20 text-orange-300 border-orange-500/30",
  [PlayerRole.Lurker]: "bg-green-500/20 text-green-300 border-green-500/30",
  [PlayerRole.Anchor]: "bg-blue-500/20 text-blue-300 border-blue-500/30",
  [PlayerRole.Support]: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
  [PlayerRole.Rotator]: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30",
};

export default function TeamsPlayersPage() {
  const [editingPlayer, setEditingPlayer] = useState<TeamPlayer | null>(null);
  const [newPlayer, setNewPlayer] = useState<Partial<TeamPlayer>>({});
  const [filterTeam, setFilterTeam] = useState<string>("all");
  const [filterRole, setFilterRole] = useState<string>("all");
  const queryClient = useQueryClient();

  // Fetch teams and players data
  const { data: teamsData, isLoading } = useQuery({
    queryKey: ['/api/teams-players'],
    queryFn: async () => {
      const response = await fetch('/api/teams-players');
      if (!response.ok) throw new Error('Failed to fetch teams data');
      return response.json();
    }
  });

  // Update player mutation
  const updatePlayerMutation = useMutation({
    mutationFn: async (player: TeamPlayer) => {
      const response = await fetch('/api/teams-players', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(player)
      });
      if (!response.ok) throw new Error('Failed to update player');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/teams-players'] });
      setEditingPlayer(null);
    }
  });

  // Add player mutation
  const addPlayerMutation = useMutation({
    mutationFn: async (player: TeamPlayer) => {
      const response = await fetch('/api/teams-players', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(player)
      });
      if (!response.ok) throw new Error('Failed to add player');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/teams-players'] });
      setNewPlayer({});
    }
  });

  const teams = useMemo(() => {
    if (!teamsData) return [];
    return Array.from(new Set(teamsData.map((p: TeamPlayer) => p.team))).sort();
  }, [teamsData]);

  const filteredPlayers = useMemo(() => {
    if (!teamsData) return [];
    return teamsData.filter((player: TeamPlayer) => {
      const teamMatch = filterTeam === "all" || player.team === filterTeam;
      const roleMatch = filterRole === "all" || player.role === filterRole;
      return teamMatch && roleMatch;
    });
  }, [teamsData, filterTeam, filterRole]);

  const teamStats = useMemo(() => {
    if (!teamsData) return {};
    return teams.reduce((acc: Record<string, any>, team: string) => {
      const teamPlayers = teamsData.filter((p: TeamPlayer) => p.team === team);
      const roles = teamPlayers.map((p: TeamPlayer) => p.role);
      const uniqueRoles = Array.from(new Set(roles));
      
      acc[team] = {
        playerCount: teamPlayers.length,
        roles: uniqueRoles,
        hasIGL: teamPlayers.some((p: TeamPlayer) => p.igl),
        hasAWP: teamPlayers.some((p: TeamPlayer) => p.awp),
        completeness: uniqueRoles.length >= 5 ? "Complete" : "Incomplete"
      };
      return acc;
    }, {} as Record<string, any>);
  }, [teamsData, teams]);

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-700 rounded w-1/3"></div>
          <div className="h-64 bg-gray-700 rounded"></div>
        </div>
      </div>
    );
  }

  const RoleIcon = ({ role }: { role: string }) => {
    const Icon = ROLE_ICONS[role as PlayerRole] || Users;
    return <Icon className="w-4 h-4" />;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-white">Teams & Players Management</h1>
          <p className="text-gray-400 mt-2">
            Manage role assignments and team compositions for accurate PIV calculations
          </p>
        </div>
        <Badge variant="outline" className="px-3 py-1">
          {teamsData?.length || 0} Players • {teams.length} Teams
        </Badge>
      </div>

      <Tabs defaultValue="players" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="players">Players</TabsTrigger>
          <TabsTrigger value="teams">Teams Overview</TabsTrigger>
          <TabsTrigger value="add">Add Player</TabsTrigger>
        </TabsList>

        <TabsContent value="players" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                Player Roles & Assignments
              </CardTitle>
              <CardDescription>
                Edit player roles to ensure accurate PIV calculations based on authentic tournament data
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex gap-4 mb-6">
                <Select value={filterTeam} onValueChange={setFilterTeam}>
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="Filter by team" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Teams</SelectItem>
                    {teams.map(team => (
                      <SelectItem key={team} value={team}>{team}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={filterRole} onValueChange={setFilterRole}>
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="Filter by role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Roles</SelectItem>
                    {Object.values(PlayerRole).map(role => (
                      <SelectItem key={role} value={role}>{role}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Player</TableHead>
                    <TableHead>Team</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>IGL</TableHead>
                    <TableHead>AWP</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPlayers.map((player: TeamPlayer, index: number) => (
                    <TableRow key={`${player.name}-${player.team}-${index}`}>
                      <TableCell className="font-medium">{player.name}</TableCell>
                      <TableCell>{player.team}</TableCell>
                      <TableCell>
                        <Badge className={`${ROLE_COLORS[player.role as PlayerRole]} flex items-center gap-1 w-fit`}>
                          <RoleIcon role={player.role} />
                          {player.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {player.igl && <Badge variant="destructive">IGL</Badge>}
                      </TableCell>
                      <TableCell>
                        {player.awp && <Badge variant="secondary">AWP</Badge>}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingPlayer(player)}
                        >
                          Edit
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="teams" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teams.map((team: string) => {
              const stats = (teamStats as Record<string, any>)[team];
              return (
                <Card key={team}>
                  <CardHeader>
                    <CardTitle className="text-lg">{team}</CardTitle>
                    <CardDescription>
                      {stats.playerCount} players • {stats.completeness}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-1">
                        {stats.roles.map((role: string, index: number) => (
                          <Badge key={`${role}-${index}`} className={`${ROLE_COLORS[role as PlayerRole]} text-xs`}>
                            <RoleIcon role={role} />
                            {role}
                          </Badge>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        {stats.hasIGL && <Badge variant="destructive" className="text-xs">IGL</Badge>}
                        {stats.hasAWP && <Badge variant="secondary" className="text-xs">AWP</Badge>}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="add" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Add New Player</CardTitle>
              <CardDescription>
                Add a new player with role assignment for PIV calculations
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">Player Name</label>
                  <Input
                    value={newPlayer.name || ""}
                    onChange={(e) => setNewPlayer({...newPlayer, name: e.target.value})}
                    placeholder="Enter player name"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Team</label>
                  <Select 
                    value={newPlayer.team || ""} 
                    onValueChange={(value) => setNewPlayer({...newPlayer, team: value})}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select team" />
                    </SelectTrigger>
                    <SelectContent>
                      {teams.map(team => (
                        <SelectItem key={team} value={team}>{team}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-sm font-medium">Role</label>
                  <Select 
                    value={newPlayer.role || ""} 
                    onValueChange={(value) => setNewPlayer({...newPlayer, role: value})}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.values(PlayerRole).map(role => (
                        <SelectItem key={role} value={role}>{role}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button 
                onClick={() => addPlayerMutation.mutate(newPlayer as TeamPlayer)}
                disabled={!newPlayer.name || !newPlayer.team || !newPlayer.role}
                className="w-full"
              >
                <PlusCircle className="w-4 h-4 mr-2" />
                Add Player
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Player Modal */}
      {editingPlayer && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-96">
            <CardHeader>
              <CardTitle>Edit Player: {editingPlayer.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium">Role</label>
                <Select 
                  value={editingPlayer.role} 
                  onValueChange={(value) => setEditingPlayer({...editingPlayer, role: value})}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(PlayerRole).map(role => (
                      <SelectItem key={role} value={role}>{role}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex gap-4">
                <Button
                  variant="outline"
                  onClick={() => setEditingPlayer(null)}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => updatePlayerMutation.mutate(editingPlayer)}
                  className="flex-1"
                >
                  <Save className="w-4 h-4 mr-2" />
                  Save Changes
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}