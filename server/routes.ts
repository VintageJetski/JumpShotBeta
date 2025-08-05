import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { loadNewPlayerStats } from "./newDataParser";
// Removed synthetic newPlayerAnalytics - using only authentic calculations
import { calculateTeamImpactRatings } from "./teamAnalytics";
import { loadPlayerRoles } from "./roleParser";
import { initializeRoundData } from "./roundDataLoader";
import { enhancedDataLoader } from "./enhancedDataLoader";
import { cleanDataLoader } from "./cleanDataLoader";
import { generateScoutingRecommendations, generateMatchPrediction } from "./enhancedAnalytics";
import { checkDatabaseHealth } from "./databaseMigrator";
import path from "path";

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

  // Teams and players CSV management endpoint
  app.get('/api/teams-players', async (req, res) => {
    try {
      const csvPath = path.join(process.cwd(), 'attached_assets', 'CS2dkbasics - Teams and roles.csv');
      const teamsData: any[] = [];
      
      await new Promise((resolve, reject) => {
        fs.createReadStream(csvPath)
          .pipe(parse({ 
            columns: true, 
            skip_empty_lines: true,
            trim: true 
          }))
          .on('data', (row) => {
            if (row.Player && row.Team) {
              teamsData.push({
                name: row.Player,
                team: row.Team,
                role: row['T Role'] || row['CT Role'] || 'Support',
                igl: row['In-Game Leader?'] === 'Yes',
                awp: row['T Role'] === 'AWP' || row['CT Role'] === 'AWP',
                tRole: row['T Role'],
                ctRole: row['CT Role']
              });
            }
          })
          .on('end', resolve)
          .on('error', reject);
      });
      
      res.json(teamsData);
    } catch (error) {
      console.error('Error loading teams data:', error);
      res.status(500).json({ error: 'Failed to load teams data' });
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

  // GET /api/enhanced/teams - Enhanced teams with authentic TIR
  app.get("/api/enhanced/teams", async (req: Request, res: Response) => {
    try {
      await enhancedDataLoader.initialize();
      const enhancedTeams = enhancedDataLoader.getEnhancedTeams();
      res.json(enhancedTeams);
    } catch (error) {
      console.error("Error fetching enhanced teams:", error);
      res.status(500).json({ error: "Failed to fetch enhanced teams" });
    }
  });

  // GET /api/enhanced/analytics - Analytics summary
  app.get("/api/enhanced/analytics", async (req: Request, res: Response) => {
    try {
      await enhancedDataLoader.initialize();
      const summary = enhancedDataLoader.getAnalyticsSummary();
      res.json(summary);
    } catch (error) {
      console.error("Error fetching analytics summary:", error);
      res.status(500).json({ error: "Failed to fetch analytics summary" });
    }
  });

  // POST /api/enhanced/scout - Generate scouting recommendations
  app.post("/api/enhanced/scout", async (req: Request, res: Response) => {
    try {
      await enhancedDataLoader.initialize();
      const enhancedPlayers = enhancedDataLoader.getEnhancedPlayers();
      const { targetRole, minPIV, maxPrice } = req.body;
      
      const recommendations = generateScoutingRecommendations(
        enhancedPlayers,
        targetRole,
        minPIV,
        maxPrice
      );
      
      res.json(recommendations);
    } catch (error) {
      console.error("Error generating scouting recommendations:", error);
      res.status(500).json({ error: "Failed to generate scouting recommendations" });
    }
  });

  // POST /api/enhanced/predict - Generate match prediction
  app.post("/api/enhanced/predict", async (req: Request, res: Response) => {
    try {
      await enhancedDataLoader.initialize();
      const { team1Name, team2Name, mapName } = req.body;
      
      const team1 = enhancedDataLoader.getEnhancedTeamByName(team1Name);
      const team2 = enhancedDataLoader.getEnhancedTeamByName(team2Name);
      
      if (!team1 || !team2) {
        return res.status(404).json({ error: "One or both teams not found" });
      }
      
      const prediction = generateMatchPrediction(team1, team2, mapName);
      res.json(prediction);
    } catch (error) {
      console.error("Error generating match prediction:", error);
      res.status(500).json({ error: "Failed to generate match prediction" });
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
