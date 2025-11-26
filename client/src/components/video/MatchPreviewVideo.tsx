import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence } from 'remotion';

interface TeamData {
  name: string;
  tir: number;
  players: Array<{
    name: string;
    piv: number;
    role?: string;
  }>;
  avgPIV?: number;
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
      };
    case 'minimal':
      return {
        bgGradient: 'linear-gradient(135deg, #18181b 0%, #27272a 50%, #18181b 100%)',
        accentGradient: 'linear-gradient(135deg, #71717a 0%, #a1a1aa 100%)',
        orb1Color: 'rgba(161,161,170,0.1)',
        orb2Color: 'rgba(113,113,122,0.1)',
        vsBg: 'linear-gradient(135deg, #52525b 0%, #71717a 100%)',
      };
    default: // dark
      return {
        bgGradient: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)',
        accentGradient: 'linear-gradient(135deg, #3b82f6 0%, #9333ea 100%)',
        orb1Color: 'rgba(59,130,246,0.15)',
        orb2Color: 'rgba(147,51,234,0.15)',
        vsBg: 'linear-gradient(135deg, #3b82f6 0%, #9333ea 100%)',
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

  return (
    <div
      style={{
        position: 'absolute',
        [position]: '60px',
        top: '50%',
        transform: `translateY(-50%) translateX(${slideIn}px) scale(${scaleUp})`,
        opacity: fadeIn,
        display: 'flex',
        flexDirection: 'column',
        alignItems: position === 'left' ? 'flex-start' : 'flex-end',
        gap: '20px',
      }}
    >
      {logo && (
        <img
          src={logo}
          alt={team?.name || 'Team'}
          style={{
            width: '180px',
            height: '180px',
            objectFit: 'contain',
            filter: 'drop-shadow(0 10px 40px rgba(0,0,0,0.5))',
          }}
        />
      )}
      <div style={{
        textAlign: position === 'left' ? 'left' : 'right',
      }}>
        <h2 style={{
          fontSize: '48px',
          fontWeight: 'bold',
          color: '#ffffff',
          margin: 0,
          textShadow: '0 4px 20px rgba(0,0,0,0.5)',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}>
          {team?.name || 'Team'}
        </h2>
        <div style={{
          fontSize: '24px',
          color: 'rgba(255,255,255,0.8)',
          marginTop: '8px',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}>
          TIR: {safeTir.toFixed(1)}
        </div>
      </div>
      <div style={{
        background: styleConfig.accentGradient.replace('linear-gradient', 'linear-gradient').replace('100%)', '30%)').replace('0%,', '0%,').replace('#', 'rgba(').replace(/([a-f0-9]{6})/gi, (match) => {
          const r = parseInt(match.slice(0,2), 16);
          const g = parseInt(match.slice(2,4), 16);
          const b = parseInt(match.slice(4,6), 16);
          return `${r},${g},${b},0.3)`;
        }),
        borderRadius: '20px',
        padding: '20px 30px',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255,255,255,0.2)',
      }}>
        <div style={{
          fontSize: '56px',
          fontWeight: 'bold',
          color: '#ffffff',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}>
          {safeWinProb.toFixed(0)}%
        </div>
        <div style={{
          fontSize: '16px',
          color: 'rgba(255,255,255,0.7)',
          fontFamily: 'Inter, system-ui, sans-serif',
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

  const rotate = interpolate(frame, [20, 50], [0, 360], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        transform: `translate(-50%, -50%) scale(${scale})`,
        zIndex: 10,
      }}
    >
      <div style={{
        width: '120px',
        height: '120px',
        borderRadius: '50%',
        background: styleConfig.vsBg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 10px 50px rgba(59,130,246,0.5)',
        transform: `rotate(${rotate}deg)`,
      }}>
        <span style={{
          fontSize: '36px',
          fontWeight: 'bold',
          color: '#ffffff',
          fontFamily: 'Inter, system-ui, sans-serif',
          transform: `rotate(-${rotate}deg)`,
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
}> = ({ team, position }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  
  const startFrame = 40;
  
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
        [position]: '60px',
        bottom: '80px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      {validPlayers.map((player, index) => {
        const slideIn = spring({
          frame: frame - startFrame - (index * 5),
          fps,
          config: { damping: 80 },
          from: position === 'left' ? -200 : 200,
          to: 0,
        });
        
        const opacity = interpolate(
          frame,
          [startFrame + (index * 5), startFrame + (index * 5) + 10],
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
              gap: '12px',
              background: 'rgba(255,255,255,0.1)',
              padding: '12px 20px',
              borderRadius: '12px',
              backdropFilter: 'blur(10px)',
              flexDirection: position === 'left' ? 'row' : 'row-reverse',
            }}
          >
            <span style={{
              fontSize: '18px',
              fontWeight: '600',
              color: '#ffffff',
              fontFamily: 'Inter, system-ui, sans-serif',
              minWidth: '120px',
              textAlign: position === 'left' ? 'left' : 'right',
            }}>
              {player.name}
            </span>
            <div style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              padding: '4px 12px',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: 'bold',
              color: '#ffffff',
              fontFamily: 'Inter, system-ui, sans-serif',
            }}>
              PIV {safePiv.toFixed(1)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const Background: React.FC<{ styleConfig: ReturnType<typeof getStyleConfig> }> = ({ styleConfig }) => {
  const frame = useCurrentFrame();
  
  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: styleConfig.bgGradient,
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
          transform: `rotate(${frame * 0.5}deg)`,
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
          transform: `rotate(-${frame * 0.3}deg)`,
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
        top: '40px',
        left: '50%',
        transform: 'translateX(-50%)',
        opacity: fadeIn,
        textAlign: 'center',
      }}
    >
      <div style={{
        fontSize: '16px',
        color: 'rgba(255,255,255,0.6)',
        letterSpacing: '4px',
        fontFamily: 'Inter, system-ui, sans-serif',
        textTransform: 'uppercase',
      }}>
        Match Preview
      </div>
      <div style={{
        fontSize: '14px',
        color: 'rgba(255,255,255,0.4)',
        marginTop: '8px',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}>
        Powered by JumpShot Analytics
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
}) => {
  const styleConfig = getStyleConfig(style);
  
  const safeTeam1: TeamData = {
    name: team1?.name || 'Team 1',
    tir: safeNumber(team1?.tir),
    players: (team1?.players || []).filter(p => p && p.name).map(p => ({
      name: p.name,
      piv: safeNumber(p.piv),
      role: p.role,
    })),
  };
  
  const safeTeam2: TeamData = {
    name: team2?.name || 'Team 2',
    tir: safeNumber(team2?.tir),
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
  
  return (
    <AbsoluteFill>
      <Background styleConfig={styleConfig} />
      <Header />
      
      <Sequence from={0}>
        <TeamIntro 
          team={safeTeam1} 
          logo={team1Logo} 
          position="left" 
          winProb={safeWinProb.team1}
          styleConfig={styleConfig}
        />
      </Sequence>
      
      <Sequence from={5}>
        <TeamIntro 
          team={safeTeam2} 
          logo={team2Logo} 
          position="right" 
          winProb={safeWinProb.team2}
          styleConfig={styleConfig}
        />
      </Sequence>
      
      <Sequence from={15}>
        <VSBadge styleConfig={styleConfig} />
      </Sequence>
      
      <Sequence from={30}>
        <PlayerStats team={safeTeam1} position="left" />
        <PlayerStats team={safeTeam2} position="right" />
      </Sequence>
    </AbsoluteFill>
  );
};

export const matchPreviewComposition = {
  component: MatchPreviewVideo,
  durationInFrames: 90,
  fps: 30,
  width: 1920,
  height: 1080,
};
