import HLTVModule from 'hltv';

const HLTV = HLTVModule.default || HLTVModule;

interface HLTVTeamResult {
  id: number;
  name: string;
  logo: string;
}

interface HLTVPlayerResult {
  id: number;
  name: string;
  image: string;
  team?: {
    id: number;
    name: string;
  };
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const CACHE_TTL = 24 * 60 * 60 * 1000;
const FAILURE_CACHE_TTL = 5 * 60 * 1000; // Cache failures for 5 minutes to avoid hammering HLTV
const teamCache = new Map<string, CacheEntry<HLTVTeamResult>>();
const playerCache = new Map<string, CacheEntry<HLTVPlayerResult>>();
const playerFailureCache = new Map<string, number>(); // Timestamp of last failure
const teamIdCache = new Map<string, number>();
const playerIdCache = new Map<string, number>();

const TEAM_ID_MAP: Record<string, number> = {
  'natus vincere': 4608,
  'navi': 4608,
  'g2': 5995,
  'g2 esports': 5995,
  'faze': 6667,
  'faze clan': 6667,
  'vitality': 9565,
  'team vitality': 9565,
  'team spirit': 7020,
  'spirit': 7020,
  'mouz': 6651,
  'mousesports': 6651,
  'heroic': 7175,
  'furia': 8297,
  'furia esports': 8297,
  'astralis': 6665,
  'liquid': 5973,
  'team liquid': 5973,
  'complexity': 5005,
  'complexity gaming': 5005,
  'cloud9': 5752,
  'fnatic': 4991,
  'big': 7532,
  'virtus.pro': 5378,
  'eternal fire': 11595,
  'ef': 11595,
  'the mongolz': 12354,
  'mongolz': 12354,
  'paiN': 4773,
  'pain gaming': 4773,
  '3dmax': 4692,
  'monte': 11811,
  'flyquest': 12376,
  'saw': 10567,
  'gamerlegion': 11096,
  'm80': 11954,
  'apeks': 10577,
  'betboom': 12315,
  'betboom team': 12315,
  'falcons': 12325,
  'rare atom': 12297,
  'boss': 12445,
  'wildcard': 10615,
  'legacy': 10581,
  'nemiga': 10837,
};

const normalizeTeamName = (name: string): string => {
  return name.toLowerCase().trim().replace(/[^\w\s]/g, '');
};

const getTeamIdFromName = (teamName: string): number | undefined => {
  const normalized = normalizeTeamName(teamName);
  
  for (const [key, id] of Object.entries(TEAM_ID_MAP)) {
    if (key === normalized || normalized.includes(key) || key.includes(normalized)) {
      return id;
    }
  }
  
  return teamIdCache.get(normalized);
};

const isCacheValid = <T>(entry: CacheEntry<T> | undefined): boolean => {
  if (!entry) return false;
  return Date.now() - entry.timestamp < CACHE_TTL;
};

export const getTeamLogo = async (teamName: string): Promise<string | null> => {
  try {
    const normalized = normalizeTeamName(teamName);
    const cached = teamCache.get(normalized);
    
    if (isCacheValid(cached)) {
      return cached!.data.logo;
    }
    
    let teamId = getTeamIdFromName(teamName);
    
    if (!teamId) {
      const searchResults = await HLTV.getTeamByName({ name: teamName });
      if (searchResults && searchResults.id) {
        teamId = searchResults.id;
        teamIdCache.set(normalized, teamId);
      }
    }
    
    if (!teamId) {
      console.log(`[HLTV] Team not found: ${teamName}`);
      return null;
    }
    
    const team = await HLTV.getTeam({ id: teamId });
    
    if (team && team.logo) {
      const result: HLTVTeamResult = {
        id: teamId,
        name: team.name,
        logo: team.logo
      };
      
      teamCache.set(normalized, { data: result, timestamp: Date.now() });
      console.log(`[HLTV] Found team logo for ${teamName}: ${team.logo}`);
      return team.logo;
    }
    
    const fallbackLogo = `https://static.hltv.org/images/team/logo/${teamId}`;
    return fallbackLogo;
    
  } catch (error) {
    console.error(`[HLTV] Error fetching team logo for ${teamName}:`, error);
    return null;
  }
};

export const getPlayerImage = async (playerName: string): Promise<string | null> => {
  try {
    const normalized = playerName.toLowerCase().trim();
    
    // Check success cache first
    const cached = playerCache.get(normalized);
    if (isCacheValid(cached)) {
      return cached!.data.image;
    }
    
    // Check failure cache to avoid hammering HLTV when rate-limited
    const failureTimestamp = playerFailureCache.get(normalized);
    if (failureTimestamp && (Date.now() - failureTimestamp) < FAILURE_CACHE_TTL) {
      // Recently failed, skip API call
      return null;
    }
    
    let playerId = playerIdCache.get(normalized);
    
    if (!playerId) {
      const searchResults = await HLTV.getPlayerByName({ name: playerName });
      if (searchResults && searchResults.id) {
        playerId = searchResults.id;
        playerIdCache.set(normalized, playerId);
      }
    }
    
    if (!playerId) {
      console.log(`[HLTV] Player not found: ${playerName}`);
      playerFailureCache.set(normalized, Date.now());
      return null;
    }
    
    const player = await HLTV.getPlayer({ id: playerId });
    
    if (player && player.image) {
      const result: HLTVPlayerResult = {
        id: playerId,
        name: player.ign,
        image: player.image,
        team: player.team && player.team.id ? { id: player.team.id, name: player.team.name } : undefined
      };
      
      playerCache.set(normalized, { data: result, timestamp: Date.now() });
      // Clear failure cache on success
      playerFailureCache.delete(normalized);
      console.log(`[HLTV] Found player image for ${playerName}: ${player.image}`);
      return player.image;
    }
    
    // Try static fallback URL if we have player ID but no image in API
    const fallbackImage = `https://static.hltv.org/images/playerprofile/bodyshot/${playerId}.png`;
    return fallbackImage;
    
  } catch (error) {
    const normalized = playerName.toLowerCase().trim();
    console.error(`[HLTV] Error fetching player image for ${playerName}:`, error);
    // Cache the failure to avoid repeated failed requests (Cloudflare rate limiting)
    playerFailureCache.set(normalized, Date.now());
    return null;
  }
};

export const getTeamWithPlayers = async (teamName: string): Promise<{
  logo: string | null;
  players: Array<{ name: string; image: string | null }>;
} | null> => {
  try {
    const logo = await getTeamLogo(teamName);
    
    const normalized = normalizeTeamName(teamName);
    let teamId = getTeamIdFromName(teamName);
    
    if (!teamId) {
      const searchResults = await HLTV.getTeamByName({ name: teamName });
      if (searchResults && searchResults.id) {
        teamId = searchResults.id;
      }
    }
    
    if (!teamId) {
      return { logo, players: [] };
    }
    
    const team = await HLTV.getTeam({ id: teamId });
    
    if (!team || !team.players) {
      return { logo, players: [] };
    }
    
    const playerImages = await Promise.all(
      team.players.map(async (player: any) => {
        const image = await getPlayerImage(player.name);
        return { name: player.name, image };
      })
    );
    
    return { logo, players: playerImages };
    
  } catch (error) {
    console.error(`[HLTV] Error fetching team with players for ${teamName}:`, error);
    return null;
  }
};

export const getBatchTeamLogos = async (teamNames: string[]): Promise<Record<string, string | null>> => {
  const results: Record<string, string | null> = {};
  
  for (const teamName of teamNames) {
    results[teamName] = await getTeamLogo(teamName);
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  return results;
};

export const getBatchPlayerImages = async (playerNames: string[]): Promise<Record<string, string | null>> => {
  const results: Record<string, string | null> = {};
  
  for (const playerName of playerNames) {
    results[playerName] = await getPlayerImage(playerName);
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  return results;
};

export const clearCache = () => {
  teamCache.clear();
  playerCache.clear();
  playerFailureCache.clear();
  console.log('[HLTV] Cache cleared');
};
