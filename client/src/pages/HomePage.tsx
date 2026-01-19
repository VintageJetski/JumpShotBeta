import { useState } from 'react';
import { useLocation } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  TrendingUp, 
  Users, 
  BarChart3,
  Percent,
  Image,
  Brain,
  Grid,
  Search,
  ShoppingCart,
  MapPin,
  Play,
  Flame,
  Map,
  Lightbulb,
  UserCircle,
  UsersRound,
  ArrowRightLeft,
  AreaChart,
  PieChart,
  Lock
} from 'lucide-react';
import logoImage from "@assets/freepik__background__55629_1759681985167.png";

const HIDE_ADMIN = import.meta.env.VITE_HIDE_ADMIN === 'true';

interface SectionCard {
  id: string;
  title: string;
  subtitle: string;
  accentColor: string;
  iconColor: string;
  features: { name: string; path: string; icon: React.ReactNode; comingSoon?: boolean }[];
  defaultPath: string;
}

const sections: SectionCard[] = [
  {
    id: 'predictor',
    title: 'PREDICTOR',
    subtitle: 'Match outcome prediction',
    accentColor: 'from-cyan-400 to-teal-400',
    iconColor: 'text-cyan-400',
    defaultPath: '/match-predictor',
    features: [
      { name: 'Match Predictor', path: '/match-predictor', icon: <Percent className="w-4 h-4" /> },
      { name: 'Match Preview', path: '/match-preview', icon: <Image className="w-4 h-4" /> },
      { name: 'Advanced Analytics', path: '/advanced-analytics', icon: <AreaChart className="w-4 h-4" /> },
      { name: 'Machine Learning', path: '/match-predictor/beta', icon: <Brain className="w-4 h-4" />, comingSoon: true },
    ]
  },
  {
    id: 'team-management',
    title: 'TEAM MANAGEMENT',
    subtitle: 'Roster optimization & scouting',
    accentColor: 'from-purple-400 to-violet-500',
    iconColor: 'text-purple-400',
    defaultPath: '/dashboard',
    features: [
      { name: 'Dashboard', path: '/dashboard', icon: <Grid className="w-4 h-4" /> },
      { name: 'Scout', path: '/scout', icon: <Search className="w-4 h-4" /> },
      { name: 'Transfer Market', path: '/transfer-market', icon: <ShoppingCart className="w-4 h-4" /> },
      { name: 'Positional Analysis', path: '/positional-analysis', icon: <MapPin className="w-4 h-4" /> },
      { name: 'Live Round Analytics', path: '/live-view', icon: <Play className="w-4 h-4" /> },
      { name: 'Movement Heatmaps', path: '/heatmap', icon: <Flame className="w-4 h-4" /> },
      { name: 'Territory Control', path: '/territory', icon: <Map className="w-4 h-4" /> },
      { name: 'Tactical Insights', path: '/tactical-insights', icon: <Lightbulb className="w-4 h-4" /> },
    ]
  },
  {
    id: 'stats',
    title: 'STATS',
    subtitle: 'Performance data & analysis',
    accentColor: 'from-lime-400 to-green-400',
    iconColor: 'text-lime-400',
    defaultPath: '/players',
    features: [
      { name: 'Players', path: '/players', icon: <UserCircle className="w-4 h-4" /> },
      { name: 'Teams', path: '/teams', icon: <UsersRound className="w-4 h-4" /> },
      { name: 'Player Comparisons', path: '/player-comparisons', icon: <ArrowRightLeft className="w-4 h-4" /> },
      { name: 'Advanced Analytics', path: '/advanced-analytics', icon: <AreaChart className="w-4 h-4" /> },
      { name: 'Statistical Analysis', path: '/statistical-analysis', icon: <PieChart className="w-4 h-4" /> },
      { name: 'Data Visualization', path: '/data-visualization', icon: <BarChart3 className="w-4 h-4" /> },
    ]
  }
];

const PredictorIcon = () => (
  <svg viewBox="0 0 120 120" className="w-32 h-32">
    <path 
      d="M20 80 Q40 40 60 60 Q80 80 100 30" 
      stroke="currentColor" 
      strokeWidth="4" 
      fill="none"
      strokeLinecap="round"
    />
    <path 
      d="M90 25 L100 30 L95 40" 
      stroke="currentColor" 
      strokeWidth="4" 
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="20" cy="80" r="4" fill="currentColor" />
  </svg>
);

const TeamManagementIcon = () => (
  <svg viewBox="0 0 120 120" className="w-32 h-32">
    <circle cx="30" cy="30" r="8" stroke="currentColor" strokeWidth="3" fill="none" />
    <circle cx="90" cy="30" r="8" stroke="currentColor" strokeWidth="3" fill="none" />
    <circle cx="30" cy="90" r="8" stroke="currentColor" strokeWidth="3" fill="none" />
    <circle cx="90" cy="90" r="8" stroke="currentColor" strokeWidth="3" fill="none" />
    <circle cx="60" cy="60" r="6" stroke="currentColor" strokeWidth="3" fill="none" />
    <line x1="38" y1="30" x2="82" y2="30" stroke="currentColor" strokeWidth="2" />
    <line x1="38" y1="90" x2="82" y2="90" stroke="currentColor" strokeWidth="2" />
    <line x1="30" y1="38" x2="30" y2="82" stroke="currentColor" strokeWidth="2" />
    <line x1="90" y1="38" x2="90" y2="82" stroke="currentColor" strokeWidth="2" />
    <line x1="36" y1="36" x2="54" y2="54" stroke="currentColor" strokeWidth="2" />
    <line x1="84" y1="36" x2="66" y2="54" stroke="currentColor" strokeWidth="2" />
    <line x1="36" y1="84" x2="54" y2="66" stroke="currentColor" strokeWidth="2" />
    <line x1="84" y1="84" x2="66" y2="66" stroke="currentColor" strokeWidth="2" />
  </svg>
);

const StatsIcon = () => (
  <svg viewBox="0 0 120 100" className="w-36 h-28">
    <rect x="10" y="60" width="18" height="35" fill="currentColor" rx="2" />
    <rect x="35" y="40" width="18" height="55" fill="currentColor" rx="2" />
    <rect x="60" y="50" width="18" height="45" fill="currentColor" rx="2" />
    <rect x="85" y="20" width="18" height="75" fill="currentColor" rx="2" />
  </svg>
);

export default function HomePage() {
  const [, navigate] = useLocation();
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);

  const handleCardClick = (section: SectionCard) => {
    navigate(section.defaultPath);
  };

  const handleFeatureClick = (e: React.MouseEvent, path: string, comingSoon?: boolean) => {
    e.stopPropagation();
    if (!comingSoon) {
      navigate(path);
    }
  };

  const getIcon = (id: string) => {
    switch (id) {
      case 'predictor':
        return <PredictorIcon />;
      case 'team-management':
        return <TeamManagementIcon />;
      case 'stats':
        return <StatsIcon />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0d0d] flex flex-col">
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-12 text-center"
        >
          <img src={logoImage} alt="JumpShot" className="h-16 mx-auto mb-4" />
          <p className="text-gray-500 text-sm tracking-widest uppercase">Select your destination</p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-6xl w-full">
          {sections.map((section, index) => (
            <motion.div
              key={section.id}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              onMouseEnter={() => setHoveredCard(section.id)}
              onMouseLeave={() => setHoveredCard(null)}
              onClick={() => handleCardClick(section)}
              className="relative cursor-pointer group"
            >
              <div className={`
                relative overflow-hidden rounded-2xl border border-white/10 bg-[#141414]
                transition-all duration-300 ease-out
                ${hoveredCard === section.id ? 'border-white/20 shadow-2xl scale-[1.02]' : ''}
              `}>
                <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${section.accentColor}`} />
                
                <div className="p-6 pb-4">
                  <img src={logoImage} alt="JumpShot" className="h-6 mb-4 opacity-60" />
                  <h2 className="text-2xl font-bold text-white tracking-tight">
                    JUMPSHOT <span className={`bg-gradient-to-r ${section.accentColor} bg-clip-text text-transparent`}>{section.title}</span>
                  </h2>
                  <p className="text-gray-500 text-sm mt-1">{section.subtitle}</p>
                </div>

                <div className={`flex items-center justify-center py-8 ${section.iconColor}`}>
                  {getIcon(section.id)}
                </div>

                <AnimatePresence>
                  {hoveredCard === section.id && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="border-t border-white/5 bg-black/30"
                    >
                      <div className="p-4">
                        <p className={`text-xs font-semibold uppercase tracking-wider mb-3 ${section.iconColor}`}>
                          Features
                        </p>
                        <div className="space-y-1 max-h-48 overflow-y-auto">
                          {section.features.map((feature) => (
                            <button
                              key={feature.path}
                              onClick={(e) => handleFeatureClick(e, feature.path, feature.comingSoon)}
                              disabled={feature.comingSoon}
                              className={`
                                w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm
                                transition-colors
                                ${feature.comingSoon 
                                  ? 'text-gray-600 cursor-not-allowed' 
                                  : 'text-gray-300 hover:bg-white/5 hover:text-white'}
                              `}
                            >
                              <span className={feature.comingSoon ? 'text-gray-600' : section.iconColor}>
                                {feature.icon}
                              </span>
                              <span>{feature.name}</span>
                              {feature.comingSoon && (
                                <span className="ml-auto text-[10px] uppercase tracking-wider text-gray-600 bg-gray-800 px-2 py-0.5 rounded">
                                  Soon
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="p-4 pt-0">
                  <div className={`
                    w-full py-3 rounded-xl text-center text-sm font-medium
                    transition-all duration-200
                    ${hoveredCard === section.id 
                      ? `bg-gradient-to-r ${section.accentColor} text-black` 
                      : 'bg-white/5 text-gray-400'}
                  `}>
                    {hoveredCard === section.id ? 'Enter' : 'Explore'}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {!HIDE_ADMIN && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="mt-16 text-center"
          >
            <button
              onClick={() => navigate('/admin')}
              className="inline-flex items-center gap-2 text-gray-600 hover:text-gray-400 text-xs uppercase tracking-widest transition-colors"
            >
              <Lock className="w-3 h-3" />
              Admin
            </button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
