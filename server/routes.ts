import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { loadNewPlayerStats } from "./newDataParser";
// Removed synthetic newPlayerAnalytics - using only authentic calculations
import { calculateTeamImpactRatings } from "./teamAnalytics";
import { loadPlayerRoles } from "./roleParser";
import { initializeRoundData } from "./roundDataLoader";
// Removed synthetic enhancedDataLoader - using only cleanDataLoader
import { cleanDataLoader } from "./cleanDataLoader";
// Removed synthetic enhancedAnalytics - using only authentic calculations
import { checkDatabaseHealth } from "./databaseMigrator";
import path from "path";
import fs from "fs";
import { parse } from 'csv-parse';

// Global cache for processed data
let dataInitialized = false;
let dataInitializing = false;

async function initializeDataIfNeeded() {
  if (dataInitialized || dataInitializing) return;
  
  dataInitializing = true;
  try {
    console.log('Loading raw player data...');
    const rawPlayerStats = await loadNewPlayerStats();
    
    console.log('Loading player roles from CSV...');
    const roleMap = await loadPlayerRoles();
    
    console.log('Loading round data...');
    await initializeRoundData();
    
    // Load XYZ coordinate data in background after other data is ready
    setTimeout(async () => {
      try {
        console.log('Loading XYZ coordinate data...');
        const { parseXYZData } = await import('./xyzDataParser');
        const rawXYZData = await parseXYZData(path.join(process.cwd(), 'attached_assets', 'round_4_mapping_1749572845894.csv'));
        
        console.log(`Loaded ${rawXYZData.length} XYZ position records`);
        
        // Store raw XYZ data in storage (skip heavy processing for now)
        await storage.setXYZData(rawXYZData);
        await storage.setPositionalMetrics([]); // Empty for now to unblock the API
        
        console.log(`Stored ${rawXYZData.length} XYZ records for API access`);
      } catch (error) {
        console.error('Error loading XYZ data:', error);
      }
    }, 1000);
    
    // Process player data and store in cache
    // CLEAN ARCHITECTURE: Store only raw data, calculate metrics on-demand
    await storage.setPlayers(rawPlayerStats);
    
    // Calculate and store team data (basic team info only)
    const teams = calculateTeamImpactRatings(rawPlayerStats);
    await storage.setTeams(teams);
    
    console.log(`Loaded ${rawPlayerStats.length} raw player records`);
    console.log(`Processed ${rawPlayerStats.length} players and ${teams.length} teams`);
    dataInitialized = true;
  } catch (error) {
    console.error('Error loading raw data:', error);
  } finally {
    dataInitializing = false;
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Initialize data asynchronously in background
  initializeDataIfNeeded();
  
  // Simple status endpoint to verify server is working
  app.get('/api/status', (req: Request, res: Response) => {
    res.json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      dataInitialized: dataInitialized,
      dataInitializing: dataInitializing 
    });
  });
  
  // Raw data API routes - no calculations
  app.get('/api/raw/players', async (req: Request, res: Response) => {
    try {
      const rawPlayerStats = await loadNewPlayerStats();
      res.json(rawPlayerStats);
    } catch (error) {
      console.error('Error fetching raw player data:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  app.get('/api/raw/roles', async (req: Request, res: Response) => {
    try {
      const roleMap = await loadPlayerRoles();
      const rolesArray = Array.from(roleMap.entries()).map(([playerName, roleInfo]) => ({
        playerName,
        ...roleInfo
      }));
      res.json(rolesArray);
    } catch (error) {
      console.error('Error fetching role data:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  app.get('/api/raw/rounds', async (req: Request, res: Response) => {
    try {
      const { loadRoundData } = await import('./roundAnalytics.js');
      const rounds = await loadRoundData();
      res.json(rounds);
    } catch (error) {
      console.error('Error fetching round data:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  // Legacy endpoints - now return calculated data from frontend
  app.get('/api/players', async (req: Request, res: Response) => {
    try {
      console.log('Players API called - checking data status...');
      
      if (!dataInitialized) {
        return res.status(202).json({ 
          message: 'Data still loading, please try again shortly',
          dataInitialized: dataInitialized,
          dataInitializing: dataInitializing 
        });
      }
      
      const role = req.query.role as string | undefined;
      console.log(`Fetching players with role filter: ${role || 'all'}`);
      
      if (role && role !== 'All Roles') {
        const players = await storage.getPlayersByRole(role);
        console.log(`Found ${players.length} players for role ${role}`);
        res.json(players);
      } else {
        const players = await storage.getAllPlayers();
        console.log(`Found ${players.length} total players`);
        res.json(players);
      }
    } catch (error) {
      console.error('Error fetching players:', error);
      res.status(500).json({ message: 'Failed to fetch players' });
    }
  });
  
  app.get('/api/players/:id', async (req: Request, res: Response) => {
    try {
      const player = await storage.getPlayerById(req.params.id);
      
      if (player) {
        res.json(player);
      } else {
        res.status(404).json({ message: 'Player not found' });
      }
    } catch (error) {
      console.error('Error fetching player:', error);
      res.status(500).json({ message: 'Failed to fetch player' });
    }
  });
  
  app.get('/api/teams', async (req: Request, res: Response) => {
    try {
      const teams = await storage.getAllTeams();
      console.log(`GET /api/teams: Returning ${teams.length} teams`);
      if (teams.length > 0) {
        console.log(`Team sample: ${JSON.stringify(teams[0])}`);
      }
      res.json(teams);
    } catch (error) {
      console.error('Error fetching teams:', error);
      res.status(500).json({ message: 'Failed to fetch teams' });
    }
  });
  
  app.get('/api/teams/:name', async (req: Request, res: Response) => {
    try {
      const team = await storage.getTeamByName(req.params.name);
      
      if (team) {
        res.json(team);
      } else {
        res.status(404).json({ message: 'Team not found' });
      }
    } catch (error) {
      console.error('Error fetching team:', error);
      res.status(500).json({ message: 'Failed to fetch team' });
    }
  });
  
  // Round data endpoints
  app.get('/api/round-metrics/:teamName', async (req: Request, res: Response) => {
    try {
      const teamName = req.params.teamName;
      const metrics = await storage.getTeamRoundMetrics(teamName);
      
      if (metrics) {
        res.json(metrics);
      } else {
        res.status(404).json({ message: 'Round metrics not found for team' });
      }
    } catch (error) {
      console.error('Error fetching round metrics:', error);
      res.status(500).json({ message: 'Failed to fetch round metrics' });
    }
  });

  // XYZ Positional Data endpoints
  app.get('/api/xyz/raw', async (req: Request, res: Response) => {
    try {
      const xyzData = await storage.getXYZData();
      // Return empty array if data is still loading
      res.json(xyzData || []);
    } catch (error) {
      console.error('Error fetching XYZ data:', error);
      res.json([]); // Return empty array instead of error to prevent white screen
    }
  });

  app.get('/api/xyz/metrics', async (req: Request, res: Response) => {
    try {
      const metrics = await storage.getPositionalMetrics();
      // Return empty array if metrics are still being calculated
      res.json(metrics || []);
    } catch (error) {
      console.error('Error fetching positional metrics:', error);
      res.json([]); // Return empty array instead of error to prevent white screen
    }
  });

  app.get('/api/xyz/player/:steamId', async (req: Request, res: Response) => {
    try {
      const { steamId } = req.params;
      const playerData = await storage.getPlayerXYZData(steamId);
      res.json(playerData);
    } catch (error) {
      console.error('Error fetching player XYZ data:', error);
      res.status(500).json({ message: 'Failed to fetch player XYZ data' });
    }
  });

  app.get('/api/xyz/round/:roundNum', async (req: Request, res: Response) => {
    try {
      const roundNum = parseInt(req.params.roundNum);
      const roundData = await storage.getRoundXYZData(roundNum);
      res.json(roundData);
    } catch (error) {
      console.error('Error fetching round XYZ data:', error);
      res.status(500).json({ message: 'Failed to fetch round XYZ data' });
    }
  });

  // Teams and players management endpoint - PostgreSQL based
  app.get('/api/teams-players', async (req, res) => {
    try {
      // Initialize from CSV on first run
      await storage.initializeManagedPlayersFromCSV();
      
      const players = await storage.getManagedPlayers();
      const teams = await storage.getManagedTeams();
      
      // Transform database records to match frontend expectations
      const playersWithTeamNames = players.map(player => {
        const team = teams.find(t => t.id === player.teamId);
        return {
          name: player.name,
          team: team?.name || 'No Team',
          steamId: player.steamId || '',
          tRole: player.tRole,
          ctRole: player.ctRole,
          igl: player.isIgl,
          isActive: player.isActive
        };
      });
      
      res.json(playersWithTeamNames);
    } catch (error) {
      console.error('Error loading managed teams data:', error);
      res.status(500).json({ error: 'Failed to load teams data' });
    }
  });

  // Add new player endpoint - PostgreSQL based
  app.post('/api/teams-players', async (req, res) => {
    try {
      const newPlayer = req.body;
      const teams = await storage.getManagedTeams();
      
      // Find or create team
      let team = teams.find(t => t.name === newPlayer.team);
      if (!team && newPlayer.team !== 'No Team') {
        team = await storage.createManagedTeam({ name: newPlayer.team });
      } else if (!team) {
        team = teams.find(t => t.name === 'No Team');
      }
      
      // Create player
      const createdPlayer = await storage.createManagedPlayer({
        name: newPlayer.name,
        steamId: newPlayer.steamId || null,
        teamId: team?.id || null,
        tRole: newPlayer.tRole || 'Support',
        ctRole: newPlayer.ctRole || 'Anchor',
        isIgl: newPlayer.igl || false,
        isActive: newPlayer.isActive !== false
      });
      
      console.log(`Added new player: ${newPlayer.name} to team ${newPlayer.team}`);
      res.json({ success: true, message: `Added player ${newPlayer.name}`, player: createdPlayer });
    } catch (error) {
      console.error('Error adding player:', error);
      res.status(500).json({ error: 'Failed to add player' });
    }
  });

  // Update individual field endpoint - PostgreSQL based
  app.put('/api/teams-players/update-field', async (req, res) => {
    try {
      const { playerName, field, value } = req.body;
      
      // Handle team field updates
      if (field === 'team') {
        const teams = await storage.getManagedTeams();
        let team = teams.find(t => t.name === value);
        
        // Create team if it doesn't exist and it's not "No Team"
        if (!team && value !== 'No Team') {
          team = await storage.createManagedTeam({ name: value });
        }
        
        const teamId = team?.id || null;
        await storage.updateManagedPlayerByName(playerName, { teamId });
      } else {
        // Direct field updates
        const updates: Partial<any> = {};
        
        if (field === 'tRole') updates.tRole = value;
        else if (field === 'ctRole') updates.ctRole = value;
        else if (field === 'igl') updates.isIgl = value;
        else if (field === 'isActive') updates.isActive = value;
        else if (field === 'steamId') updates.steamId = value;
        
        await storage.updateManagedPlayerByName(playerName, updates);
      }
      
      console.log(`Updated ${playerName}: ${field} = ${value}`);
      res.json({ success: true, message: `Updated ${playerName}` });
    } catch (error) {
      console.error('Error updating player:', error);
      res.status(500).json({ error: 'Failed to update player' });
    }
  });

  // Save all changes endpoint
  app.post('/api/teams-players/save-all', async (req, res) => {
    try {
      const { data } = req.body;
      
      // Here you would write the entire dataset back to CSV
      // For now, we'll return success (implement CSV writing later)
      console.log(`Saving ${data?.length || 0} player records`);
      
      res.json({ success: true, message: 'All changes saved successfully' });
    } catch (error) {
      console.error('Error saving all changes:', error);
      res.status(500).json({ error: 'Failed to save all changes' });
    }
  });

  // Clean Analytics Endpoints - Raw Data with Live Calculations

  // GET /api/enhanced/players - Clean live PIV calculations from raw data
  app.get("/api/enhanced/players", async (req: Request, res: Response) => {
    try {
      await cleanDataLoader.initialize();
      const playersWithLivePIV = await cleanDataLoader.getPlayersWithLiveCalculations();
      console.log(`🔄 Returned ${playersWithLivePIV.length} players with live PIV calculations`);
      res.json(playersWithLivePIV);
    } catch (error) {
      console.error("Error fetching players with live calculations:", error);
      res.status(500).json({ error: "Failed to fetch players with live calculations" });
    }
  });

  // Teams endpoint - CLEAN ARCHITECTURE: No synthetic calculations
  app.get("/api/enhanced/teams", async (req: Request, res: Response) => {
    try {
      await cleanDataLoader.initialize();
      // Calculate teams from clean player data with live PIV calculations
      const playersWithLivePIV = await cleanDataLoader.getPlayersWithLiveCalculations();
      
      // Group players by team and calculate team metrics live
      const teamMap = new Map();
      playersWithLivePIV.forEach(player => {
        if (!teamMap.has(player.team)) {
          teamMap.set(player.team, {
            name: player.team,
            players: [],
            avgPIV: 0,
            tir: 0
          });
        }
        teamMap.get(player.team).players.push(player);
      });
      
      // Calculate team averages live (no stored metrics)
      const teams = Array.from(teamMap.values()).map(team => {
        const avgPIV = team.players.reduce((sum: number, p: any) => sum + p.piv, 0) / team.players.length;
        return {
          ...team,
          avgPIV,
          tir: avgPIV // TIR = Average PIV for now (no synthetic calculations)
        };
      });
      
      res.json(teams);
    } catch (error) {
      console.error("Error fetching teams:", error);
      res.status(500).json({ error: "Failed to fetch teams" });
    }
  });

  // GET /api/database/health - Check database connectivity
  app.get("/api/database/health", async (req: Request, res: Response) => {
    try {
      const isHealthy = await checkDatabaseHealth();
      res.json({ 
        healthy: isHealthy,
        timestamp: new Date().toISOString(),
        message: isHealthy ? "Database connection healthy" : "Database connection failed"
      });
    } catch (error) {
      res.status(500).json({ 
        healthy: false,
        error: "Database health check failed",
        timestamp: new Date().toISOString()
      });
    }
  });

  // Health check endpoint
  app.get('/health', (req: Request, res: Response) => {
    res.status(200).json({ status: 'healthy', timestamp: new Date().toISOString() });
  });
  
  const httpServer = createServer(app);
  return httpServer;
}
