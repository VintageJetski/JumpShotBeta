import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Crown, Filter, Users, CheckCircle, XCircle } from "lucide-react";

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

  const { data: teamsData, isLoading } = useQuery({
    queryKey: ['/api/teams-players'],
    queryFn: async () => {
      const response = await fetch('/api/teams-players');
      if (!response.ok) throw new Error('Failed to fetch teams data');
      return response.json() as Promise<TeamPlayer[]>;
    }
  });

  const filteredData = teamsData?.filter(player => 
    !player.name.startsWith('__EMPTY_TEAM_') &&
    (filterTeam === "all" || player.team === filterTeam)
  ) || [];

  const uniqueTeams = [...new Set(teamsData?.map(p => p.team) || [])].filter(t => t);

  const formatPrice = (price: number | undefined) => {
    if (!price) return '-';
    if (price >= 1000000) {
      return `$${(price / 1000000).toFixed(1)}M`;
    } else if (price >= 1000) {
      return `$${(price / 1000).toFixed(0)}K`;
    }
    return `$${price}`;
  };

  const RoleBadge = ({ role }: { role: string }) => (
    <Badge variant="outline" className={`${ROLE_COLORS[role] || 'bg-gray-500/20 text-gray-300'} font-mono text-xs`}>
      {role}
    </Badge>
  );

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
            <Users className="h-6 w-6" />
            Teams & Players
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Player roster data sourced from Supabase. Contact admin to make changes.
          </p>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4 mb-6">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4" />
              <Select value={filterTeam} onValueChange={setFilterTeam}>
                <SelectTrigger className="w-[200px]" data-testid="select-team-filter">
                  <SelectValue placeholder="Filter by team" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Teams</SelectItem>
                  {uniqueTeams.map(team => (
                    <SelectItem key={team} value={team}>
                      {team}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="text-sm text-muted-foreground">
              {filteredData.length} players
            </div>
          </div>

          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team</TableHead>
                  <TableHead>Player</TableHead>
                  <TableHead>T-Side Role</TableHead>
                  <TableHead>CT-Side Role</TableHead>
                  <TableHead>IGL</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Age</TableHead>
                  <TableHead>Est. Value</TableHead>
                  <TableHead>Contract End</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredData.map((player, index) => (
                  <TableRow key={`${player.name}-${index}`} data-testid={`row-player-${player.name}`}>
                    <TableCell className="font-medium">
                      {player.team}
                    </TableCell>
                    <TableCell className="font-medium">
                      {player.name}
                    </TableCell>
                    <TableCell>
                      <RoleBadge role={player.tRole} />
                    </TableCell>
                    <TableCell>
                      <RoleBadge role={player.ctRole} />
                    </TableCell>
                    <TableCell>
                      {player.igl ? (
                        <div className="flex items-center gap-1">
                          <Crown className="h-4 w-4 text-yellow-500" />
                          <span className="text-xs text-yellow-500">IGL</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {player.isActive ? (
                        <CheckCircle className="h-4 w-4 text-green-500" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-500" />
                      )}
                    </TableCell>
                    <TableCell>
                      {player.countryCode || '-'}
                    </TableCell>
                    <TableCell>
                      {player.age || '-'}
                    </TableCell>
                    <TableCell>
                      {formatPrice(player.price)}
                    </TableCell>
                    <TableCell>
                      {player.contractEnd || '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {filteredData.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              No players found for the selected filter.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
