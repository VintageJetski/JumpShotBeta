import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence, Img } from 'remotion';
import jumpshotLogo from '@assets/freepik__background__55629_1759681985167.png';
import cs2Bg1 from '@assets/stock_images/counter-strike_video_4c1dfc01.jpg';
import cs2Bg2 from '@assets/stock_images/counter-strike_video_4cc531eb.jpg';
import cs2Bg3 from '@assets/stock_images/counter-strike_video_4cdd5915.jpg';
import cs2Bg4 from '@assets/stock_images/counter-strike_video_9211cd93.jpg';
import cs2Bg5 from '@assets/stock_images/counter-strike_video_b330ad61.jpg';

const normalizeMapName = (name: string): string => {
  return name.toLowerCase()
    .replace(/^de_/, '')
    .replace(/[^a-z0-9]/g, '');
};

const mapBackgrounds: Record<string, string> = {
  'dust2': cs2Bg1,
  'dust': cs2Bg1,
  'mirage': cs2Bg2,
  'nuke': cs2Bg3,
  'ancient': cs2Bg4,
  'anubis': cs2Bg4,
  'inferno': cs2Bg5,
  'vertigo': cs2Bg3,
  'overpass': cs2Bg2,
  'train': cs2Bg1,
};

const defaultBackgrounds = [cs2Bg1, cs2Bg2, cs2Bg3, cs2Bg4, cs2Bg5];

interface TeamData {
  name: string;
  tir: number;
  logo?: string;
  players: Array<{
    name: string;
    piv: number;
    role?: string;
  }>;
  avgPIV?: number;
}

interface RecentMatch {
  winner: string;
  team1Score: number;
  team2Score: number;
  date?: string;
  event?: string;
}

interface HeadToHeadData {
  totalMatches: number;
  team1Wins: number;
  team2Wins: number;
  recentForm?: RecentMatch[];
}

interface VetoPrediction {
  team1Pick: { mapName: string } | null;
  team2Pick: { mapName: string } | null;
  decider: { mapName: string } | null;
}

interface MatchPreviewVideoProps {
  team1: TeamData;
  team2: TeamData;
  team1Logo?: string;
  team2Logo?: string;
  winProbability: {
    team1: number;
    team2: number;
  };
  style?: 'dark' | 'vibrant' | 'minimal';
  headToHead?: HeadToHeadData;
  vetoPrediction?: VetoPrediction;
  insights?: string[];
}

const getStyleConfig = (style: 'dark' | 'vibrant' | 'minimal' = 'dark') => {
  switch (style) {
    case 'vibrant':
      return {
        bgGradient: 'linear-gradient(135deg, #7c3aed 0%, #db2777 50%, #ea580c 100%)',
        accentGradient: 'linear-gradient(135deg, #f59e0b 0%, #ec4899 100%)',
        orb1Color: 'rgba(244,114,182,0.2)',
        orb2Color: 'rgba(234,88,12,0.2)',
        vsBg: 'linear-gradient(135deg, #f59e0b 0%, #ec4899 100%)',
        cardBg: 'rgba(255,255,255,0.15)',
      };
    case 'minimal':
      return {
        bgGradient: 'linear-gradient(135deg, #18181b 0%, #27272a 50%, #18181b 100%)',
        accentGradient: 'linear-gradient(135deg, #71717a 0%, #a1a1aa 100%)',
        orb1Color: 'rgba(161,161,170,0.1)',
        orb2Color: 'rgba(113,113,122,0.1)',
        vsBg: 'linear-gradient(135deg, #52525b 0%, #71717a 100%)',
        cardBg: 'rgba(255,255,255,0.08)',
      };
    default:
      return {
        bgGradient: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)',
        accentGradient: 'linear-gradient(135deg, #3b82f6 0%, #9333ea 100%)',
        orb1Color: 'rgba(59,130,246,0.15)',
        orb2Color: 'rgba(147,51,234,0.15)',
        vsBg: 'linear-gradient(135deg, #3b82f6 0%, #9333ea 100%)',
        cardBg: 'rgba(255,255,255,0.1)',
      };
  }
};

const safeNumber = (val: number | null | undefined, defaultVal: number = 0): number => {
  if (val === null || val === undefined || isNaN(val)) return defaultVal;
  return val;
};

const TeamIntro: React.FC<{
  team: TeamData;
  logo?: string;
  position: 'left' | 'right';
  winProb: number;
  styleConfig: ReturnType<typeof getStyleConfig>;
}> = ({ team, logo, position, winProb, styleConfig }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  
  const slideIn = spring({
    frame,
    fps,
    config: { damping: 100 },
    from: position === 'left' ? -500 : 500,
    to: 0,
  });

  const fadeIn = interpolate(frame, [0, 15], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const scaleUp = spring({
    frame: frame - 10,
    fps,
    config: { damping: 80, stiffness: 200 },
    from: 0.8,
    to: 1,
  });

  const safeTir = safeNumber(team?.tir);
  const safeWinProb = safeNumber(winProb, 50);
  const displayLogo = logo || team?.logo;

  return (
    <div
      style={{
        position: 'absolute',
        [position]: '80px',
        top: '50%',
        transform: `translateY(-50%) translateX(${slideIn}px) scale(${scaleUp})`,
        opacity: fadeIn,
        display: 'flex',
        flexDirection: 'column',
        alignItems: position === 'left' ? 'flex-start' : 'flex-end',
        gap: '20px',
      }}
    >
      {displayLogo ? (
        <img
          src={displayLogo}
          alt={team?.name || 'Team'}
          style={{
            width: '200px',
            height: '200px',
            objectFit: 'contain',
            filter: 'drop-shadow(0 10px 40px rgba(0,0,0,0.5))',
          }}
        />
      ) : (
        <div style={{
          width: '200px',
          height: '200px',
          borderRadius: '50%',
          background: position === 'left' ? 'linear-gradient(135deg, #3b82f6, #1d4ed8)' : 'linear-gradient(135deg, #ef4444, #b91c1c)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '90px',
          fontWeight: 'bold',
          color: '#ffffff',
          boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
        }}>
          {(team?.name || 'T').charAt(0)}
        </div>
      )}
      <div style={{
        textAlign: position === 'left' ? 'left' : 'right',
      }}>
        <h2 style={{
          fontSize: '56px',
          fontWeight: 'bold',
          color: '#ffffff',
          margin: 0,
          textShadow: '0 4px 20px rgba(0,0,0,0.5)',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}>
          {team?.name || 'Team'}
        </h2>
        <div style={{
          fontSize: '28px',
          color: 'rgba(255,255,255,0.8)',
          marginTop: '8px',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}>
          TIR: <span style={{ color: position === 'left' ? '#60a5fa' : '#f87171', fontWeight: 'bold' }}>{safeTir.toFixed(1)}</span>
        </div>
      </div>
      <div style={{
        background: styleConfig.cardBg,
        borderRadius: '24px',
        padding: '24px 40px',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255,255,255,0.2)',
        textAlign: 'center',
      }}>
        <div style={{
          fontSize: '72px',
          fontWeight: 'bold',
          color: position === 'left' ? '#60a5fa' : '#f87171',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}>
          {safeWinProb.toFixed(0)}%
        </div>
        <div style={{
          fontSize: '22px',
          color: 'rgba(255,255,255,0.5)',
          fontFamily: 'Inter, system-ui, sans-serif',
          marginTop: '4px',
        }}>
          @ {safeWinProb > 0 ? (100 / safeWinProb).toFixed(2) : '-'} odds
        </div>
        <div style={{
          fontSize: '16px',
          color: 'rgba(255,255,255,0.5)',
          fontFamily: 'Inter, system-ui, sans-serif',
          marginTop: '4px',
        }}>
          Win Probability
        </div>
      </div>
    </div>
  );
};

const VSBadge: React.FC<{ styleConfig: ReturnType<typeof getStyleConfig> }> = ({ styleConfig }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  
  const scale = spring({
    frame: frame - 20,
    fps,
    config: { damping: 50, stiffness: 300 },
    from: 0,
    to: 1,
  });

  const pulse = interpolate(
    frame % 60,
    [0, 30, 60],
    [1, 1.05, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        transform: `translate(-50%, -50%) scale(${scale * pulse})`,
        zIndex: 10,
      }}
    >
      <div style={{
        width: '180px',
        height: '180px',
        borderRadius: '50%',
        background: styleConfig.vsBg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 10px 50px rgba(59,130,246,0.5)',
      }}>
        <span style={{
          fontSize: '56px',
          fontWeight: 'bold',
          color: '#ffffff',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}>
          VS
        </span>
      </div>
    </div>
  );
};

const PlayerStats: React.FC<{
  team: TeamData;
  position: 'left' | 'right';
  startFrame: number;
}> = ({ team, position, startFrame }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  
  const validPlayers = (team?.players || [])
    .filter(p => p && p.name)
    .slice(0, 5);
  
  if (validPlayers.length === 0) {
    return null;
  }
  
  return (
    <div
      style={{
        position: 'absolute',
        [position]: '100px',
        top: '160px',
        bottom: '80px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        justifyContent: 'center',
      }}
    >
      <div style={{
        fontSize: '22px',
        color: 'rgba(255,255,255,0.6)',
        marginBottom: '16px',
        textAlign: position,
        fontFamily: 'Inter, system-ui, sans-serif',
        letterSpacing: '1px',
        textTransform: 'uppercase',
      }}>
        Top Players by PIV
      </div>
      {validPlayers.map((player, index) => {
        const slideIn = spring({
          frame: frame - startFrame - (index * 4),
          fps,
          config: { damping: 80 },
          from: position === 'left' ? -200 : 200,
          to: 0,
        });
        
        const opacity = interpolate(
          frame,
          [startFrame + (index * 4), startFrame + (index * 4) + 8],
          [0, 1],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );

        const safePiv = safeNumber(player.piv);

        return (
          <div
            key={player.name || `player-${index}`}
            style={{
              transform: `translateX(${slideIn}px)`,
              opacity,
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              background: index === 0 
                ? 'linear-gradient(135deg, rgba(234,179,8,0.15), rgba(234,179,8,0.05))'
                : 'rgba(255,255,255,0.1)',
              padding: '18px 28px',
              borderRadius: '14px',
              backdropFilter: 'blur(10px)',
              flexDirection: position === 'left' ? 'row' : 'row-reverse',
              border: index === 0 ? '2px solid rgba(234,179,8,0.5)' : '1px solid rgba(255,255,255,0.15)',
            }}
          >
            {index === 0 && (
              <span style={{
                fontSize: '22px',
                color: '#eab308',
                marginRight: position === 'left' ? '4px' : '0',
                marginLeft: position === 'right' ? '4px' : '0',
              }}>
                ⭐
              </span>
            )}
            <span style={{
              fontSize: '26px',
              fontWeight: '600',
              color: '#ffffff',
              fontFamily: 'Inter, system-ui, sans-serif',
              minWidth: '180px',
              textAlign: position === 'left' ? 'left' : 'right',
            }}>
              {player.name}
            </span>
            <div style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              padding: '10px 20px',
              borderRadius: '12px',
              fontSize: '22px',
              fontWeight: 'bold',
              color: '#ffffff',
              fontFamily: 'Inter, system-ui, sans-serif',
            }}>
              {safePiv.toFixed(1)}
            </div>
            {player.role && (
              <span style={{
                fontSize: '16px',
                color: 'rgba(255,255,255,0.6)',
                fontFamily: 'Inter, system-ui, sans-serif',
                background: 'rgba(255,255,255,0.1)',
                padding: '6px 14px',
                borderRadius: '8px',
              }}>
                {player.role}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};

const HeadToHeadSection: React.FC<{
  h2h: HeadToHeadData;
  team1Name: string;
  team2Name: string;
  styleConfig: ReturnType<typeof getStyleConfig>;
}> = ({ h2h, team1Name, team2Name, styleConfig }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  
  const fadeIn = interpolate(frame, [0, 15], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const scaleUp = spring({
    frame,
    fps,
    config: { damping: 80, stiffness: 200 },
    from: 0.9,
    to: 1,
  });

  if (!h2h || h2h.totalMatches === 0) return null;

  const recentMatches = h2h.recentForm?.slice(0, 5) || [];

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        transform: `translate(-50%, -50%) scale(${scaleUp})`,
        opacity: fadeIn,
        zIndex: 5,
        width: '90%',
        maxWidth: '1200px',
      }}
    >
      <div style={{
        background: styleConfig.cardBg,
        borderRadius: '24px',
        padding: '32px 48px',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.2)',
        textAlign: 'center',
      }}>
        <div style={{
          fontSize: '20px',
          color: 'rgba(255,255,255,0.6)',
          marginBottom: '24px',
          fontFamily: 'Inter, system-ui, sans-serif',
          letterSpacing: '2px',
          textTransform: 'uppercase',
        }}>
          Head-to-Head Record
        </div>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '60px',
          marginBottom: recentMatches.length > 0 ? '28px' : '0',
        }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{
              fontSize: '72px',
              fontWeight: 'bold',
              color: '#60a5fa',
              fontFamily: 'Inter, system-ui, sans-serif',
            }}>
              {h2h.team1Wins}
            </div>
            <div style={{
              fontSize: '18px',
              color: 'rgba(255,255,255,0.7)',
              fontFamily: 'Inter, system-ui, sans-serif',
            }}>
              {team1Name}
            </div>
          </div>
          <div style={{
            fontSize: '32px',
            color: 'rgba(255,255,255,0.4)',
            fontFamily: 'Inter, system-ui, sans-serif',
          }}>
            -
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{
              fontSize: '72px',
              fontWeight: 'bold',
              color: '#f87171',
              fontFamily: 'Inter, system-ui, sans-serif',
            }}>
              {h2h.team2Wins}
            </div>
            <div style={{
              fontSize: '18px',
              color: 'rgba(255,255,255,0.7)',
              fontFamily: 'Inter, system-ui, sans-serif',
            }}>
              {team2Name}
            </div>
          </div>
        </div>
        
        {recentMatches.length > 0 && (
          <div style={{ marginTop: '16px' }}>
            <div style={{
              fontSize: '14px',
              color: 'rgba(255,255,255,0.5)',
              marginBottom: '12px',
              fontFamily: 'Inter, system-ui, sans-serif',
              letterSpacing: '1px',
              textTransform: 'uppercase',
            }}>
              Last {recentMatches.length} Matches
            </div>
            <div style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}>
              {recentMatches.map((match, idx) => {
                const matchFade = interpolate(
                  frame,
                  [10 + idx * 5, 20 + idx * 5],
                  [0, 1],
                  { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                );
                const team1Won = match.winner === team1Name;
                return (
                  <div
                    key={idx}
                    style={{
                      opacity: matchFade,
                      background: team1Won 
                        ? 'linear-gradient(135deg, rgba(96,165,250,0.3), rgba(96,165,250,0.1))'
                        : 'linear-gradient(135deg, rgba(248,113,113,0.3), rgba(248,113,113,0.1))',
                      border: team1Won 
                        ? '1px solid rgba(96,165,250,0.5)'
                        : '1px solid rgba(248,113,113,0.5)',
                      borderRadius: '12px',
                      padding: '10px 16px',
                      textAlign: 'center',
                      minWidth: '100px',
                    }}
                  >
                    <div style={{
                      fontSize: '22px',
                      fontWeight: 'bold',
                      color: '#ffffff',
                      fontFamily: 'Inter, system-ui, sans-serif',
                    }}>
                      {match.team1Score} - {match.team2Score}
                    </div>
                    <div style={{
                      fontSize: '11px',
                      color: team1Won ? '#60a5fa' : '#f87171',
                      fontFamily: 'Inter, system-ui, sans-serif',
                      marginTop: '4px',
                    }}>
                      {match.winner}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        
        <div style={{
          fontSize: '14px',
          color: 'rgba(255,255,255,0.4)',
          marginTop: '16px',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}>
          {h2h.totalMatches} matches played
        </div>
      </div>
    </div>
  );
};

const VetoPredictionSection: React.FC<{
  veto: VetoPrediction;
  team1Name: string;
  team2Name: string;
  styleConfig: ReturnType<typeof getStyleConfig>;
}> = ({ veto, team1Name, team2Name, styleConfig }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  
  const fadeIn = interpolate(frame, [0, 20], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const scaleUp = spring({
    frame,
    fps,
    config: { damping: 80, stiffness: 200 },
    from: 0.9,
    to: 1,
  });

  if (!veto) return null;

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        transform: `translate(-50%, -50%) scale(${scaleUp})`,
        opacity: fadeIn,
        zIndex: 5,
      }}
    >
      <div style={{
        background: styleConfig.cardBg,
        borderRadius: '24px',
        padding: '40px 60px',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.2)',
        textAlign: 'center',
      }}>
        <div style={{
          fontSize: '18px',
          color: 'rgba(255,255,255,0.6)',
          marginBottom: '30px',
          fontFamily: 'Inter, system-ui, sans-serif',
          letterSpacing: '2px',
          textTransform: 'uppercase',
        }}>
          Predicted Map Pool
        </div>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '30px',
        }}>
          {veto.team1Pick && (
            <div style={{
              background: 'rgba(59,130,246,0.2)',
              borderRadius: '16px',
              padding: '20px 30px',
              border: '1px solid rgba(59,130,246,0.4)',
            }}>
              <div style={{
                fontSize: '12px',
                color: 'rgba(255,255,255,0.5)',
                marginBottom: '8px',
                fontFamily: 'Inter, system-ui, sans-serif',
              }}>
                {team1Name} Pick
              </div>
              <div style={{
                fontSize: '24px',
                fontWeight: 'bold',
                color: '#60a5fa',
                fontFamily: 'Inter, system-ui, sans-serif',
                textTransform: 'capitalize',
              }}>
                {veto.team1Pick.mapName}
              </div>
            </div>
          )}
          {veto.decider && (
            <div style={{
              background: 'rgba(168,85,247,0.2)',
              borderRadius: '16px',
              padding: '20px 30px',
              border: '1px solid rgba(168,85,247,0.4)',
            }}>
              <div style={{
                fontSize: '12px',
                color: 'rgba(255,255,255,0.5)',
                marginBottom: '8px',
                fontFamily: 'Inter, system-ui, sans-serif',
              }}>
                Decider
              </div>
              <div style={{
                fontSize: '24px',
                fontWeight: 'bold',
                color: '#a855f7',
                fontFamily: 'Inter, system-ui, sans-serif',
                textTransform: 'capitalize',
              }}>
                {veto.decider.mapName}
              </div>
            </div>
          )}
          {veto.team2Pick && (
            <div style={{
              background: 'rgba(239,68,68,0.2)',
              borderRadius: '16px',
              padding: '20px 30px',
              border: '1px solid rgba(239,68,68,0.4)',
            }}>
              <div style={{
                fontSize: '12px',
                color: 'rgba(255,255,255,0.5)',
                marginBottom: '8px',
                fontFamily: 'Inter, system-ui, sans-serif',
              }}>
                {team2Name} Pick
              </div>
              <div style={{
                fontSize: '24px',
                fontWeight: 'bold',
                color: '#f87171',
                fontFamily: 'Inter, system-ui, sans-serif',
                textTransform: 'capitalize',
              }}>
                {veto.team2Pick.mapName}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const InsightSection: React.FC<{
  insights: string[];
  styleConfig: ReturnType<typeof getStyleConfig>;
}> = ({ insights, styleConfig }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  
  if (!insights || insights.length === 0) return null;

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        bottom: '80px',
        transform: 'translateX(-50%)',
        zIndex: 5,
      }}
    >
      {insights.slice(0, 2).map((insight, index) => {
        const fadeIn = interpolate(
          frame,
          [index * 30, index * 30 + 20],
          [0, 1],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );

        const slideUp = spring({
          frame: frame - (index * 30),
          fps,
          config: { damping: 80 },
          from: 30,
          to: 0,
        });

        return (
          <div
            key={index}
            style={{
              opacity: fadeIn,
              transform: `translateY(${slideUp}px)`,
              background: styleConfig.cardBg,
              borderRadius: '16px',
              padding: '16px 32px',
              backdropFilter: 'blur(20px)',
              border: '1px solid rgba(255,255,255,0.2)',
              marginBottom: '12px',
              textAlign: 'center',
            }}
          >
            <div style={{
              fontSize: '18px',
              color: '#ffffff',
              fontFamily: 'Inter, system-ui, sans-serif',
            }}>
              💡 {insight}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const Background: React.FC<{ 
  styleConfig: ReturnType<typeof getStyleConfig>;
  mapName?: string;
}> = ({ styleConfig, mapName }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  
  const getMapBackground = (name?: string): string => {
    if (name) {
      const normalized = normalizeMapName(name);
      if (mapBackgrounds[normalized]) {
        return mapBackgrounds[normalized];
      }
      for (const [key, value] of Object.entries(mapBackgrounds)) {
        if (normalized.includes(key) || key.includes(normalized)) {
          return value;
        }
      }
    }
    const bgIndex = Math.floor((frame / durationInFrames) * defaultBackgrounds.length) % defaultBackgrounds.length;
    return defaultBackgrounds[bgIndex];
  };
  
  const bgImage = getMapBackground(mapName);
  
  const bgScale = interpolate(frame, [0, durationInFrames], [1.0, 1.15], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  
  const bgOpacity = interpolate(frame % 90, [0, 45, 90], [0.18, 0.25, 0.18], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  
  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: styleConfig.bgGradient,
        }}
      />
      <Img
        src={bgImage}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: bgOpacity,
          transform: `scale(${bgScale})`,
          filter: 'blur(2px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.2) 50%, rgba(0,0,0,0.5) 100%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '-50%',
          left: '-25%',
          width: '150%',
          height: '200%',
          background: `radial-gradient(circle, ${styleConfig.orb1Color} 0%, transparent 50%)`,
          transform: `rotate(${frame * 0.3}deg)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '-50%',
          right: '-25%',
          width: '150%',
          height: '200%',
          background: `radial-gradient(circle, ${styleConfig.orb2Color} 0%, transparent 50%)`,
          transform: `rotate(-${frame * 0.2}deg)`,
        }}
      />
    </AbsoluteFill>
  );
};

const Header: React.FC = () => {
  const frame = useCurrentFrame();
  
  const fadeIn = interpolate(frame, [0, 20], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        top: '24px',
        left: '50%',
        transform: 'translateX(-50%)',
        opacity: fadeIn,
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
      }}
    >
      <Img 
        src={jumpshotLogo}
        style={{
          width: '48px',
          height: '48px',
          objectFit: 'contain',
        }}
      />
      <div style={{
        fontSize: '32px',
        fontWeight: 'bold',
        background: 'linear-gradient(135deg, #60a5fa, #a855f7)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}>
        Jumpshot CS2 Analytics
      </div>
      <div style={{
        fontSize: '14px',
        color: 'rgba(255,255,255,0.5)',
        letterSpacing: '3px',
        fontFamily: 'Inter, system-ui, sans-serif',
        textTransform: 'uppercase',
      }}>
        Match Preview
      </div>
    </div>
  );
};

export const MatchPreviewVideo: React.FC<MatchPreviewVideoProps> = ({
  team1,
  team2,
  team1Logo,
  team2Logo,
  winProbability,
  style = 'dark',
  headToHead,
  vetoPrediction,
  insights,
}) => {
  const styleConfig = getStyleConfig(style);
  
  const safeTeam1: TeamData = {
    name: team1?.name || 'Team 1',
    tir: safeNumber(team1?.tir),
    logo: team1Logo || team1?.logo,
    players: (team1?.players || []).filter(p => p && p.name).map(p => ({
      name: p.name,
      piv: safeNumber(p.piv),
      role: p.role,
    })),
  };
  
  const safeTeam2: TeamData = {
    name: team2?.name || 'Team 2',
    tir: safeNumber(team2?.tir),
    logo: team2Logo || team2?.logo,
    players: (team2?.players || []).filter(p => p && p.name).map(p => ({
      name: p.name,
      piv: safeNumber(p.piv),
      role: p.role,
    })),
  };
  
  const safeWinProb = {
    team1: safeNumber(winProbability?.team1, 50),
    team2: safeNumber(winProbability?.team2, 50),
  };
  
  const primaryMap = vetoPrediction?.decider?.mapName || 
    vetoPrediction?.team1Pick?.mapName || 
    vetoPrediction?.team2Pick?.mapName;
  
  return (
    <AbsoluteFill>
      <Background styleConfig={styleConfig} mapName={primaryMap} />
      <Header />
      
      {/* Phase 1: Team Intros (frames 0-75) - 2.5 sec */}
      <Sequence from={0} durationInFrames={75}>
        <TeamIntro 
          team={safeTeam1} 
          logo={team1Logo || safeTeam1.logo} 
          position="left" 
          winProb={safeWinProb.team1}
          styleConfig={styleConfig}
        />
      </Sequence>
      
      <Sequence from={5} durationInFrames={70}>
        <TeamIntro 
          team={safeTeam2} 
          logo={team2Logo || safeTeam2.logo} 
          position="right" 
          winProb={safeWinProb.team2}
          styleConfig={styleConfig}
        />
      </Sequence>
      
      <Sequence from={15} durationInFrames={60}>
        <VSBadge styleConfig={styleConfig} />
      </Sequence>
      
      {/* Phase 2: Player Stats (frames 75-195) - 4 sec */}
      <Sequence from={75} durationInFrames={120}>
        <PlayerStats team={safeTeam1} position="left" startFrame={0} />
        <PlayerStats team={safeTeam2} position="right" startFrame={3} />
      </Sequence>
      
      {/* Phase 3: Head-to-Head (frames 195-285) - 3 sec */}
      {headToHead && headToHead.totalMatches > 0 && (
        <Sequence from={195} durationInFrames={90}>
          <HeadToHeadSection 
            h2h={headToHead} 
            team1Name={safeTeam1.name} 
            team2Name={safeTeam2.name}
            styleConfig={styleConfig}
          />
        </Sequence>
      )}
      
      {/* Phase 4: Veto Prediction (frames 285-375) - 3 sec */}
      {vetoPrediction && (vetoPrediction.team1Pick || vetoPrediction.decider) && (
        <Sequence from={285} durationInFrames={90}>
          <VetoPredictionSection 
            veto={vetoPrediction} 
            team1Name={safeTeam1.name} 
            team2Name={safeTeam2.name}
            styleConfig={styleConfig}
          />
        </Sequence>
      )}
      
      {/* Phase 5: Insights (frames 375-450) - 2.5 sec */}
      {insights && insights.length > 0 && (
        <Sequence from={375} durationInFrames={75}>
          <InsightSection insights={insights} styleConfig={styleConfig} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
};

export const matchPreviewComposition = {
  component: MatchPreviewVideo,
  durationInFrames: 450,
  fps: 30,
  width: 1920,
  height: 1080,
};
