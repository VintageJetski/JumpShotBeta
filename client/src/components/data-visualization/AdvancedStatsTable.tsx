import { useState, useMemo } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  FileDown, 
  SortAsc, 
  SortDesc, 
  Search,
  X,
  Filter
} from 'lucide-react';
import { PlayerWithPIV } from '@shared/types';

// Define stat categories
type StatCategory = 'all' | 'offense' | 'defense' | 'utility';

// Define props for component
interface AdvancedStatsTableProps {
  players: PlayerWithPIV[];
  statFilter: StatCategory;
}

// Column definition type with optional accessor
interface StatColumn {
  key: string;
  label: string;
  accessor?: (player: PlayerWithPIV) => number | string | undefined;
  format?: (rawStats: any) => string;
}

// Stat columns for different categories - using accessors for rawStats fields
const STATS_COLUMNS: Record<string, StatColumn[]> = {
  offense: [
    { key: 'kills', label: 'Kills', accessor: (p) => p.rawStats.kills },
    { key: 'kd', label: 'K/D', accessor: (p) => p.kd },
    { key: 'firstKills', label: 'First Kills', accessor: (p) => (p.rawStats.tFirstKills || 0) + (p.rawStats.ctFirstKills || 0) },
    { key: 'tFirstKills', label: 'T First Kills', accessor: (p) => p.rawStats.tFirstKills },
    { key: 'ctFirstKills', label: 'CT First Kills', accessor: (p) => p.rawStats.ctFirstKills },
    { key: 'blindKills', label: 'Blind Kills', accessor: (p) => p.rawStats.blindKills },
    { key: 'awpKills', label: 'AWP Kills', accessor: (p) => p.rawStats.awpKills },
    { key: 'tradeKills', label: 'Trade Kills', accessor: (p) => p.rawStats.tradeKills },
    { key: '2k', label: '2K Rounds', accessor: (p) => (p.rawStats as any)['2k'] },
    { key: '3k', label: '3K Rounds', accessor: (p) => (p.rawStats as any)['3k'] },
    { key: '4k', label: '4K Rounds', accessor: (p) => (p.rawStats as any)['4k'] },
  ],
  defense: [
    { key: 'deaths', label: 'Deaths', accessor: (p) => p.rawStats.deaths },
    { key: 'firstDeaths', label: 'First Deaths', accessor: (p) => (p.rawStats.tFirstDeaths || 0) + (p.rawStats.ctFirstDeaths || 0) },
    { key: 'tFirstDeaths', label: 'T First Deaths', accessor: (p) => p.rawStats.tFirstDeaths },
    { key: 'ctFirstDeaths', label: 'CT First Deaths', accessor: (p) => p.rawStats.ctFirstDeaths },
    { key: 'victimBlindKills', label: 'Died While Blind', accessor: (p) => p.rawStats.victimBlindKills },
    { key: 'tradeDeaths', label: 'Trade Deaths', accessor: (p) => p.rawStats.tradeDeaths },
    { key: 'kd', label: 'K/D', accessor: (p) => p.kd },
  ],
  utility: [
    { key: 'flashesThrown', label: 'Flashes Thrown', accessor: (p) => p.rawStats.flashesThrown },
    { key: 'tFlashesThrown', label: 'T Flashes', accessor: (p) => p.rawStats.tFlashesThrown },
    { key: 'ctFlashesThrown', label: 'CT Flashes', accessor: (p) => p.rawStats.ctFlashesThrown },
    { key: 'assistedFlashes', label: 'Flash Assists', accessor: (p) => p.rawStats.assistedFlashes },
    { key: 'totalUtilDmg', label: 'Utility Damage', accessor: (p) => p.rawStats.totalUtilDmg },
  ],
  piv: [
    { key: 'piv', label: 'PIV', accessor: (p) => p.piv },
    { key: 'ctPIV', label: 'CT PIV', accessor: (p) => (p as any).ctSidePIV },
    { key: 'tPIV', label: 'T PIV', accessor: (p) => (p as any).tSidePIV },
    { key: 'metrics.rcs.value', label: 'RCS', accessor: (p) => p.metrics.rcs.value },
    { key: 'metrics.icf.value', label: 'ICF', accessor: (p) => p.metrics.icf.value },
    { key: 'metrics.sc.value', label: 'SC', accessor: (p) => p.metrics.sc.value },
    { key: 'adrTSide', label: 'ADR (T)', accessor: (p) => p.rawStats.adrTSide },
    { key: 'adrCtSide', label: 'ADR (CT)', accessor: (p) => p.rawStats.adrCtSide },
    { key: 'kastTSide', label: 'KAST (T)', accessor: (p) => p.rawStats.kastTSide ? p.rawStats.kastTSide * 100 : undefined },
    { key: 'kastCtSide', label: 'KAST (CT)', accessor: (p) => p.rawStats.kastCtSide ? p.rawStats.kastCtSide * 100 : undefined },
  ]
};

export default function AdvancedStatsTable({ players, statFilter }: AdvancedStatsTableProps) {
  const [sortBy, setSortBy] = useState<string>('piv');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTab, setSelectedTab] = useState<string>('piv');
  const [customColumns, setCustomColumns] = useState<string[]>([]);
  
  // Filter stats based on selected category
  const statColumns = useMemo(() => {
    if (selectedTab === 'all') {
      return [
        ...STATS_COLUMNS.piv,
        ...STATS_COLUMNS.offense,
        ...STATS_COLUMNS.defense,
        ...STATS_COLUMNS.utility
      ];
    } else if (selectedTab === 'custom' && customColumns.length > 0) {
      return [
        { key: 'piv', label: 'PIV' }, // Always include PIV for reference
        ...Object.values(STATS_COLUMNS)
          .flat()
          .filter(col => customColumns.includes(col.key))
      ];
    } else {
      return STATS_COLUMNS[selectedTab as keyof typeof STATS_COLUMNS] || STATS_COLUMNS.piv;
    }
  }, [selectedTab, customColumns]);

  // Sort players based on selected column and direction
  const sortedPlayers = useMemo(() => {
    return [...players].sort((a, b) => {
      const column = statColumns.find(col => col.key === sortBy);
      
      let aValue: number | string | undefined;
      let bValue: number | string | undefined;
      
      if (column?.accessor) {
        aValue = column.accessor(a);
        bValue = column.accessor(b);
      } else {
        aValue = 0;
        bValue = 0;
      }
      
      // Handle undefined/null values
      const aNum = typeof aValue === 'number' ? aValue : 0;
      const bNum = typeof bValue === 'number' ? bValue : 0;
      
      return sortDirection === 'asc' ? aNum - bNum : bNum - aNum;
    });
  }, [players, sortBy, sortDirection, statColumns]);

  // Filter players by search query
  const filteredPlayers = useMemo(() => {
    if (!searchQuery) return sortedPlayers;
    
    return sortedPlayers.filter(player => 
      player.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      player.team.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [sortedPlayers, searchQuery]);

  // Toggle sort direction or change sort column
  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortDirection('desc'); // Default to descending order when changing columns
    }
  };

  // Format cell value based on column definition
  const formatCellValue = (player: PlayerWithPIV, column: StatColumn) => {
    if (column.format) {
      return column.format(player.rawStats);
    }
    
    if (column.accessor) {
      const value = column.accessor(player);
      if (value === undefined || value === null) return '-';
      if (typeof value === 'number') {
        return Number.isInteger(value) ? value : value.toFixed(2);
      }
      return value;
    }
    
    // Fallback for columns without accessor
    return '-';
  };

  // Handle adding a column to custom selection
  const handleAddCustomColumn = (columnKey: string) => {
    if (!customColumns.includes(columnKey)) {
      setCustomColumns([...customColumns, columnKey]);
    }
  };

  // Handle removing a column from custom selection
  const handleRemoveCustomColumn = (columnKey: string) => {
    setCustomColumns(customColumns.filter(key => key !== columnKey));
  };

  // Get all available columns for the custom selection
  const allAvailableColumns = useMemo(() => {
    return [
      ...STATS_COLUMNS.piv,
      ...STATS_COLUMNS.offense,
      ...STATS_COLUMNS.defense,
      ...STATS_COLUMNS.utility
    ].filter(col => !customColumns.includes(col.key));
  }, [customColumns]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative w-full md:w-64">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search players or teams..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8"
            />
            {searchQuery && (
              <button 
                className="absolute right-2 top-2.5 text-muted-foreground hover:text-foreground"
                onClick={() => setSearchQuery('')}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-2 w-full md:w-auto">
          <Tabs 
            value={selectedTab} 
            onValueChange={setSelectedTab}
            className="w-full md:w-auto"
          >
            <TabsList className="grid grid-cols-5 w-full">
              <TabsTrigger value="piv">PIV</TabsTrigger>
              <TabsTrigger value="offense">Offense</TabsTrigger>
              <TabsTrigger value="defense">Defense</TabsTrigger>
              <TabsTrigger value="utility">Utility</TabsTrigger>
              <TabsTrigger value="custom">Custom</TabsTrigger>
            </TabsList>
          </Tabs>
          
          <Button variant="outline" size="icon" disabled>
            <FileDown className="h-4 w-4" />
          </Button>
        </div>
      </div>
      
      {selectedTab === 'custom' && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Custom Column Selection</CardTitle>
            <CardDescription>
              Choose up to 8 metrics to display in your custom table
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2 mb-3">
              {customColumns.map(columnKey => {
                const column = allAvailableColumns.find(col => col.key === columnKey) || 
                               Object.values(STATS_COLUMNS).flat().find(col => col.key === columnKey);
                return (
                  <div key={columnKey} className="flex items-center bg-secondary text-secondary-foreground px-3 py-1 rounded-full text-sm">
                    {column?.label || columnKey}
                    <button 
                      onClick={() => handleRemoveCustomColumn(columnKey)}
                      className="ml-1 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
              {customColumns.length === 0 && (
                <div className="text-muted-foreground text-sm">No columns selected yet</div>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              <Select 
                onValueChange={handleAddCustomColumn}
                disabled={customColumns.length >= 8}
              >
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Add column" />
                </SelectTrigger>
                <SelectContent>
                  <div className="max-h-[300px] overflow-y-auto">
                    {allAvailableColumns.map(column => (
                      <SelectItem key={column.key} value={column.key}>
                        {column.label}
                      </SelectItem>
                    ))}
                  </div>
                </SelectContent>
              </Select>
              
              {customColumns.length > 0 && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setCustomColumns([])}
                >
                  Clear All
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      
      <div className="rounded-md border overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[180px] sticky left-0 bg-background">Player</TableHead>
                {statColumns.map(column => (
                  <TableHead 
                    key={column.key}
                    className="cursor-pointer hover:bg-secondary/50"
                    onClick={() => handleSort(column.key)}
                  >
                    <div className="flex items-center gap-1">
                      {column.label}
                      {sortBy === column.key && (
                        sortDirection === 'asc' 
                          ? <SortAsc className="h-3 w-3" /> 
                          : <SortDesc className="h-3 w-3" />
                      )}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPlayers.length === 0 ? (
                <TableRow>
                  <TableCell 
                    colSpan={statColumns.length + 1} 
                    className="h-24 text-center"
                  >
                    No results found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredPlayers.map(player => (
                  <TableRow key={player.id}>
                    <TableCell className="font-medium sticky left-0 bg-background whitespace-nowrap">
                      <div className="flex flex-col">
                        <span>{player.name}</span>
                        <span className="text-xs text-muted-foreground">{player.team}</span>
                      </div>
                    </TableCell>
                    
                    {statColumns.map(column => (
                      <TableCell key={column.key} className="text-right">
                        {formatCellValue(player, column)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}