import { useState, useEffect, type ReactNode } from 'react';
import { PlayerWithPIV, PlayerRole } from "@shared/schema";
import { motion } from 'framer-motion';
import { useLocation } from 'wouter';
import RoleBadge from '@/components/ui/role-badge';
import { Shield, Target, Lightbulb, CircleDot, Users, Gauge, ArrowRight, Crown, Loader2 } from 'lucide-react';

interface PlayerCardProps {
  player: PlayerWithPIV;
  index: number;
}

const roleIcons: Record<PlayerRole, ReactNode> = {
  [PlayerRole.IGL]: <Lightbulb className="h-4 w-4" />,
  [PlayerRole.AWP]: <Target className="h-4 w-4" />,
  [PlayerRole.Lurker]: <Shield className="h-4 w-4" />,
  [PlayerRole.Spacetaker]: <Users className="h-4 w-4" />,
  [PlayerRole.Support]: <CircleDot className="h-4 w-4" />,
  [PlayerRole.Anchor]: <Shield className="h-4 w-4" />,
  [PlayerRole.Rotator]: <CircleDot className="h-4 w-4" />
};

const roleColors: Record<PlayerRole, string> = {
  [PlayerRole.IGL]: 'from-purple-900 to-purple-700',
  [PlayerRole.AWP]: 'from-amber-900 to-amber-700',
  [PlayerRole.Lurker]: 'from-blue-900 to-blue-700',
  [PlayerRole.Spacetaker]: 'from-green-900 to-green-700',
  [PlayerRole.Support]: 'from-indigo-900 to-indigo-700',
  [PlayerRole.Anchor]: 'from-blue-950 to-blue-800',
  [PlayerRole.Rotator]: 'from-sky-900 to-sky-700'
};

export default function PlayerCard({ player, index }: PlayerCardProps) {
  const [, setLocation] = useLocation();
  
  // State for lazy-loaded images
  const [playerImage, setPlayerImage] = useState<string | null>(null);
  const [teamLogo, setTeamLogo] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(true);
  const [logoLoading, setLogoLoading] = useState(true);
  const [imageError, setImageError] = useState(false);
  const [logoError, setLogoError] = useState(false);
  
  // Lazy load player image
  useEffect(() => {
    // Reset state when player changes
    setPlayerImage(null);
    setImageError(false);
    setImageLoading(true);
    
    const fetchPlayerImage = async () => {
      try {
        const response = await fetch(`/api/hltv/player-image/${encodeURIComponent(player.name)}`);
        if (!response.ok) {
          setImageError(true);
          return;
        }
        const data = await response.json();
        if (data.success && data.image) {
          setPlayerImage(data.image);
        } else {
          setImageError(true);
        }
      } catch (error) {
        console.error('Failed to fetch player image:', error);
        setImageError(true);
      } finally {
        setImageLoading(false);
      }
    };
    
    fetchPlayerImage();
  }, [player.name]);
  
  // Lazy load team logo
  useEffect(() => {
    // Reset state when team changes
    setTeamLogo(null);
    setLogoError(false);
    setLogoLoading(true);
    
    const fetchTeamLogo = async () => {
      if (!player.team) {
        setLogoLoading(false);
        setLogoError(true);
        return;
      }
      try {
        const response = await fetch(`/api/hltv/team-logo/${encodeURIComponent(player.team)}`);
        if (!response.ok) {
          setLogoError(true);
          return;
        }
        const data = await response.json();
        if (data.success && data.logo) {
          setTeamLogo(data.logo);
        } else {
          setLogoError(true);
        }
      } catch (error) {
        console.error('Failed to fetch team logo:', error);
        setLogoError(true);
      } finally {
        setLogoLoading(false);
      }
    };
    
    fetchTeamLogo();
  }, [player.team]);
  
  // Determine primary role for styling - use T-side role for card color
  const primaryRole = player.tRole || player.ctRole || PlayerRole.Support;
  const roleGradient = roleColors[primaryRole] || 'from-blue-700 to-blue-500';
  
  // Collect all unique roles to display
  const rolesToDisplay = new Set<PlayerRole>();
  
  // If player is IGL, add it first
  if (player.isIGL) {
    rolesToDisplay.add(PlayerRole.IGL);
  }
  
  // Add T role
  if (player.tRole && player.tRole !== PlayerRole.IGL) {
    rolesToDisplay.add(player.tRole);
  }
  
  // Add CT role if different from T role
  if (player.ctRole && player.ctRole !== player.tRole && player.ctRole !== PlayerRole.IGL) {
    rolesToDisplay.add(player.ctRole);
  }

  // Get raw PIV value for display (0-7 range)
  const pivScore = player.authenticPIV || player.piv || 0;
  
  // Determine color based on PIV score (0-7 range)
  const getPivColor = (score: number) => {
    if (score >= 6) return 'text-green-400';
    if (score >= 5) return 'text-blue-400';
    if (score >= 4) return 'text-yellow-400';
    return 'text-orange-400';
  };
  
  // Create a delay for staggered animation
  const staggerDelay = index * 0.05;

  // Animation variants
  const cardVariants = {
    hidden: { opacity: 0, y: 30, scale: 0.95 },
    visible: { 
      opacity: 1, 
      y: 0, 
      scale: 1,
      transition: { 
        type: "spring", 
        stiffness: 150, 
        damping: 15,
        delay: staggerDelay,
        duration: 0.4,
        when: "beforeChildren",
        staggerChildren: 0.05
      } 
    },
    hover: { 
      y: -8, 
      scale: 1.03, 
      transition: { type: "spring", stiffness: 400, damping: 15 },
      boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 10px 10px -5px rgba(0, 0, 0, 0.1)",
    }
  };

  const headerVariants = {
    hidden: { opacity: 0, y: -20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { 
        type: "spring", 
        stiffness: 200, 
        damping: 20,
        delay: staggerDelay + 0.1
      } 
    },
    hover: { 
      scale: 1.02,
      transition: { duration: 0.2 } 
    }
  };

  const contentVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { 
        delay: staggerDelay + 0.2,
        when: "beforeChildren",
        staggerChildren: 0.05
      } 
    }
  };

  const itemVariants = {
    hidden: { y: 10, opacity: 0 },
    visible: { 
      y: 0, 
      opacity: 1,
      transition: { type: "spring", stiffness: 150, damping: 15 }
    }
  };

  const buttonVariants = {
    hidden: { opacity: 0, scale: 0.9 },
    visible: { 
      opacity: 1, 
      scale: 1,
      transition: { 
        delay: staggerDelay + 0.3,
        type: "spring", 
        stiffness: 150, 
        damping: 15 
      } 
    },
    hover: { 
      scale: 1.05, 
      backgroundColor: "rgba(37, 99, 235, 0.4)",
      transition: { duration: 0.2 } 
    },
    tap: { 
      scale: 0.95,
      transition: { duration: 0.1 } 
    }
  };

  const roleIconVariants = {
    hover: { 
      rotate: [0, -5, 5, 0],
      transition: { duration: 0.5, repeat: Infinity, repeatType: "reverse" as const }
    }
  };

  return (
    <motion.div 
      className="glassmorphism border-glow card-hover rounded-lg overflow-hidden"
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      whileHover="hover"
      layout
    >
      {/* Player Header with Role Gradient */}
      <motion.div 
        className={`bg-gradient-to-r ${roleGradient} p-4 relative overflow-hidden`}
        variants={headerVariants}
      >
        {/* Team Logo Background Watermark */}
        {teamLogo && !logoError && (
          <div 
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            style={{
              opacity: 0.12,
              maskImage: 'radial-gradient(ellipse 70% 80% at center, black 20%, transparent 70%)',
              WebkitMaskImage: 'radial-gradient(ellipse 70% 80% at center, black 20%, transparent 70%)',
            }}
          >
            <img 
              src={teamLogo} 
              alt=""
              className="h-24 w-24 object-contain"
              style={{ filter: 'brightness(1.5) contrast(0.9)' }}
            />
          </div>
        )}
        
        {/* Team Badge with Logo */}
        <motion.div 
          className="absolute top-3 right-3 bg-black/30 backdrop-blur-sm text-white text-xs font-medium py-1 px-2 rounded flex items-center gap-1.5"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: staggerDelay + 0.2, duration: 0.3 }}
          whileHover={{ scale: 1.1, backgroundColor: "rgba(0,0,0,0.4)" }}
          data-testid={`team-badge-${player.name}`}
        >
          {logoLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : teamLogo && !logoError ? (
            <img 
              src={teamLogo} 
              alt={`${player.team} logo`}
              className="h-5 w-5 object-contain"
              onError={() => setLogoError(true)}
            />
          ) : (
            <span>{player.team}</span>
          )}
          {teamLogo && !logoLoading && !logoError && (
            <span className="sr-only">{player.team}</span>
          )}
        </motion.div>
        
        {/* Player Avatar Circle with Image */}
        <div className="flex items-center">
          <motion.div 
            className="flex-shrink-0 h-12 w-12 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center text-xl font-bold text-white border border-white/20 overflow-hidden"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: staggerDelay + 0.15, type: "spring", stiffness: 200 }}
            whileHover={{ scale: 1.1 }}
            style={{ borderColor: "rgba(255, 255, 255, 0.2)" }}
            data-testid={`player-avatar-${player.name}`}
          >
            {imageLoading ? (
              <Loader2 className="h-5 w-5 animate-spin text-white/70" />
            ) : playerImage && !imageError ? (
              <img 
                src={playerImage} 
                alt={player.name}
                className="h-full w-full object-cover"
                onError={() => setImageError(true)}
              />
            ) : (
              <span>{player.name.charAt(0)}</span>
            )}
          </motion.div>
          <div className="ml-3">
            <motion.h3 
              className="text-lg font-bold text-white"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: staggerDelay + 0.2 }}
            >
              {player.name}
            </motion.h3>
            {/* Role Display - T-side and CT-side roles from PostgreSQL */}
            <motion.div 
              className="flex flex-wrap gap-1 mt-1"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: staggerDelay + 0.25 }}
            >
              {player.isIGL && (
                <motion.div
                  className="flex items-center bg-yellow-500/20 text-yellow-400 text-xs px-2 py-0.5 rounded-full border border-yellow-500/30"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: staggerDelay + 0.25 }}
                  whileHover={{ scale: 1.05 }}
                >
                  <Crown className="h-3 w-3 mr-1" />
                  <span>IGL</span>
                </motion.div>
              )}
              
              {player.tRole && (
                <motion.div
                  className="flex items-center bg-orange-500/20 text-orange-400 text-xs px-2 py-0.5 rounded-full border border-orange-500/30"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: staggerDelay + 0.3 }}
                  whileHover={{ scale: 1.05 }}
                >
                  <span className="text-orange-300">T:</span>
                  <span className="ml-1">{player.tRole}</span>
                </motion.div>
              )}
              
              {player.ctRole && (
                <motion.div
                  className="flex items-center bg-blue-500/20 text-blue-400 text-xs px-2 py-0.5 rounded-full border border-blue-500/30"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: staggerDelay + 0.35 }}
                  whileHover={{ scale: 1.05 }}
                >
                  <span className="text-blue-300">CT:</span>
                  <span className="ml-1">{player.ctRole}</span>
                </motion.div>
              )}
            </motion.div>
          </div>
        </div>
      </motion.div>
      
      {/* Stats Section */}
      <motion.div 
        className="p-4"
        variants={contentVariants}
      >
        {/* PIV Score with visual indicator */}
        <motion.div 
          className="mb-4"
          variants={itemVariants}
        >
          <div className="flex justify-between items-center mb-1">
            <div>
              <span className="text-sm text-blue-300">Player Impact Value</span>
            </div>
            <motion.span 
              className={`text-lg font-bold ${getPivColor(pivScore)}`}
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: staggerDelay + 0.3, type: "spring" }}
            >
              {pivScore.toFixed(2)}
            </motion.span>
          </div>
          <div className="h-2 w-full bg-gray-800 rounded-full overflow-hidden">
            <motion.div 
              className={`h-full bg-gradient-to-r from-blue-600 to-blue-400`}
              initial={{ width: 0 }}
              animate={{ width: `${Math.min((pivScore / 2.0) * 100, 100)}%` }}
              transition={{ 
                duration: 1.2, 
                delay: staggerDelay + 0.3, 
                ease: [0.34, 1.56, 0.64, 1] // Custom spring-like cubic bezier
              }}
            />
          </div>
        </motion.div>
        
        {/* Stats Grid */}
        <motion.div 
          className="grid grid-cols-2 gap-3 mb-4"
          variants={itemVariants}
        >
          <motion.div 
            className="bg-blue-900/20 border border-blue-500/20 rounded-lg p-2"
            whileHover={{ scale: 1.05, backgroundColor: "rgba(30, 64, 175, 0.3)" }}
            transition={{ type: "spring", stiffness: 300, damping: 15 }}
          >
            <div className="text-xs text-blue-300 mb-1 flex items-center">
              <Gauge className="h-3 w-3 mr-1" /> K/D Ratio
            </div>
            <div className={`text-base font-medium ${player.kd >= 1.0 ? 'text-green-400' : 'text-yellow-400'}`}>
              {player.kd.toFixed(2)}
            </div>
          </motion.div>
          
          <motion.div 
            className="bg-blue-900/20 border border-blue-500/20 rounded-lg p-2"
            whileHover={{ scale: 1.05, backgroundColor: "rgba(30, 64, 175, 0.3)" }}
            transition={{ type: "spring", stiffness: 300, damping: 15 }}
          >
            <div className="text-xs text-blue-300 mb-1 truncate">
              {player.primaryMetric.name}
            </div>
            <div className="text-base font-medium text-blue-200">
              {typeof player.primaryMetric.value === 'number' ? 
                player.primaryMetric.value.toFixed(2) : 
                player.primaryMetric.value}
            </div>
          </motion.div>
        </motion.div>
        
        {/* Side Stats */}
        <motion.div 
          className="grid grid-cols-2 gap-2 text-xs text-blue-300/80 mb-4"
          variants={itemVariants}
        >
          <motion.div 
            className="flex items-center justify-between px-2 py-1 border-b border-blue-500/10"
            whileHover={{ borderColor: "rgba(59, 130, 246, 0.3)" }}
          >
            <span>CT PIV</span>
            <span className="font-medium text-blue-200">
              {player.ctSidePIV ? player.ctSidePIV.toFixed(2) : '-'}
            </span>
          </motion.div>
          <motion.div 
            className="flex items-center justify-between px-2 py-1 border-b border-blue-500/10"
            whileHover={{ borderColor: "rgba(59, 130, 246, 0.3)" }}
          >
            <span>T PIV</span>
            <span className="font-medium text-blue-200">
              {player.tSidePIV ? player.tSidePIV.toFixed(2) : '-'}
            </span>
          </motion.div>
        </motion.div>
        
        {/* Action Button */}
        <motion.button 
          onClick={() => setLocation(`/players/${player.id}`)}
          className="w-full flex items-center justify-center bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 hover:text-blue-100 p-2 rounded-lg border border-blue-500/30 mt-2"
          variants={buttonVariants}
          whileTap="tap"
        >
          <span className="mr-1">View Details</span>
          <motion.div
            animate={{ x: [0, 5, 0] }}
            transition={{ 
              repeat: Infinity, 
              repeatType: "reverse", 
              duration: 1, 
              ease: "easeInOut",
              repeatDelay: 1
            }}
          >
            <ArrowRight className="h-4 w-4" />
          </motion.div>
        </motion.button>
      </motion.div>
    </motion.div>
  );
}
