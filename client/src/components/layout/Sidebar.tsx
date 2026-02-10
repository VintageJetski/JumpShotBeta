import { Link, useLocation } from "wouter";
import { 
  Users, 
  UsersRound, 
  FileText, 
  ArrowRightLeft,
  Percent,
  Image,
  Search,
  PieChart,
  Sigma,
  Layers,
  ChevronDown,
  ChevronRight,
  AreaChart,
  Network,
  Grid,
  MapPin,
  Play,
  Flame,
  Map,
  Lightbulb,
  ShoppingCart,
  Brain,
  BarChart3,
  Lock,
  Database
} from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const HIDE_ADMIN = import.meta.env.VITE_HIDE_ADMIN === 'true';

interface Feature {
  name: string;
  path: string;
  icon: React.ReactNode;
  comingSoon?: boolean;
}

interface Section {
  id: string;
  name: string;
  accentColor: string;
  iconColor: string;
  routes: string[];
  features: Feature[];
}

const sections: Section[] = [
  {
    id: 'predictor',
    name: 'PREDICTOR',
    accentColor: 'from-cyan-400 to-teal-400',
    iconColor: 'text-cyan-400',
    routes: ['/match-predictor', '/match-predictor/beta', '/match-predictor/history', '/match-preview', '/advanced-analytics'],
    features: [
      { name: 'Match Predictor', path: '/match-predictor', icon: <Percent className="w-4 h-4" /> },
      { name: 'Match Preview', path: '/match-preview', icon: <Image className="w-4 h-4" /> },
      { name: 'Advanced Analytics', path: '/advanced-analytics', icon: <AreaChart className="w-4 h-4" /> },
      { name: 'Machine Learning', path: '/match-predictor/beta', icon: <Brain className="w-4 h-4" />, comingSoon: true },
    ]
  },
  {
    id: 'team-management',
    name: 'TEAM MANAGEMENT',
    accentColor: 'from-purple-400 to-violet-500',
    iconColor: 'text-purple-400',
    routes: ['/dashboard', '/team-analysis', '/scout', '/scout/search-players', '/transfer-market', '/positional-analysis', '/live-view', '/heatmap', '/territory', '/tactical-insights'],
    features: [
      { name: 'Team Analysis', path: '/team-analysis', icon: <BarChart3 className="w-4 h-4" /> },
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
    name: 'STATS',
    accentColor: 'from-lime-400 to-green-400',
    iconColor: 'text-lime-400',
    routes: ['/players', '/teams', '/player-comparisons', '/statistical-analysis', '/data-visualization'],
    features: [
      { name: 'Players', path: '/players', icon: <Users className="w-4 h-4" /> },
      { name: 'Teams', path: '/teams', icon: <UsersRound className="w-4 h-4" /> },
      { name: 'Player Comparisons', path: '/player-comparisons', icon: <ArrowRightLeft className="w-4 h-4" /> },
      { name: 'Advanced Analytics', path: '/advanced-analytics', icon: <AreaChart className="w-4 h-4" /> },
      { name: 'Statistical Analysis', path: '/statistical-analysis', icon: <PieChart className="w-4 h-4" /> },
      { name: 'Data Visualization', path: '/data-visualization', icon: <BarChart3 className="w-4 h-4" /> },
    ]
  }
];

const adminFeatures: Feature[] = [
  { name: 'Cache Management', path: '/admin/cache', icon: <Database className="w-4 h-4" /> },
  { name: 'PIV Weighting System', path: '/piv-weightings', icon: <Sigma className="w-4 h-4" /> },
  { name: 'TIR Weighting System', path: '/tir-weightings', icon: <Network className="w-4 h-4" /> },
  { name: 'Documentation', path: '/documentation', icon: <FileText className="w-4 h-4" /> },
  { name: 'UI Mockup', path: '/ui-mockup', icon: <Layers className="w-4 h-4" /> },
  { name: 'PIV Framework Analysis', path: '/flamez-calculation', icon: <Sigma className="w-4 h-4" /> },
  { name: 'TIR Team Analysis', path: '/tir-documentation', icon: <Network className="w-4 h-4" /> },
];

const adminRoutes = ['/admin', '/piv-weightings', '/tir-weightings', '/documentation', '/ui-mockup', '/flamez-calculation', '/tir-documentation'];

export default function Sidebar() {
  const [location] = useLocation();
  const [adminExpanded, setAdminExpanded] = useState(false);

  const isAdminRoute = adminRoutes.some(route => location.startsWith(route));

  const getCurrentSection = (): Section | null => {
    for (const section of sections) {
      if (section.routes.some(route => location.startsWith(route))) {
        return section;
      }
    }
    if (location.startsWith('/players/') || location.startsWith('/teams/')) {
      return sections.find(s => s.id === 'stats') || null;
    }
    return null;
  };

  const currentSection = getCurrentSection();
  const isActive = (path: string) => location === path || location.startsWith(path + '/');

  const menuItemVariants = {
    hover: { x: 4, transition: { duration: 0.15 } }
  };

  const MenuItem = ({ feature, iconColor }: { feature: Feature; iconColor: string }) => (
    <motion.div whileHover="hover" variants={menuItemVariants}>
      <Link 
        href={feature.path}
        className={`
          w-full flex items-center gap-3 px-4 py-2.5 rounded-lg font-medium text-sm
          transition-all duration-200
          ${feature.comingSoon 
            ? 'text-gray-600 cursor-not-allowed opacity-50' 
            : isActive(feature.path) 
              ? 'bg-white/10 text-white shadow-lg' 
              : 'text-gray-300 hover:text-white hover:bg-white/5'}
        `}
        onClick={(e) => feature.comingSoon && e.preventDefault()}
      >
        <span className={isActive(feature.path) ? iconColor : 'text-gray-500'}>
          {feature.icon}
        </span>
        <span className="truncate">{feature.name}</span>
        {feature.comingSoon && (
          <span className="ml-auto text-[9px] uppercase tracking-wider text-gray-600 bg-gray-800 px-1.5 py-0.5 rounded">
            Soon
          </span>
        )}
        {isActive(feature.path) && !feature.comingSoon && (
          <div className={`ml-auto w-1 h-5 rounded-full bg-gradient-to-b ${currentSection?.accentColor || 'from-blue-400 to-blue-600'}`} />
        )}
      </Link>
    </motion.div>
  );

  if (!currentSection && !isAdminRoute) {
    return null;
  }

  if (isAdminRoute && !HIDE_ADMIN) {
    return (
      <aside className="hidden md:block w-64 bg-[#0f0f0f] border-r border-white/5 h-full overflow-y-auto">
        <nav className="h-full flex flex-col p-4">
          <div className="mb-4 px-2">
            <div className="text-xs font-bold uppercase tracking-widest text-gray-400">
              ADMIN
            </div>
          </div>
          
          <div className="flex-1 space-y-1">
            {adminFeatures.map((feature) => (
              <Link
                key={feature.path}
                href={feature.path}
                className={`
                  flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium
                  transition-colors
                  ${isActive(feature.path) 
                    ? 'text-white bg-white/10' 
                    : 'text-gray-400 hover:text-white hover:bg-white/5'}
                `}
              >
                <span className={isActive(feature.path) ? 'text-gray-300' : 'text-gray-600'}>
                  {feature.icon}
                </span>
                <span>{feature.name}</span>
              </Link>
            ))}
          </div>
        </nav>
      </aside>
    );
  }

  if (!currentSection) {
    return null;
  }

  return (
    <aside className="hidden md:block w-64 bg-[#0f0f0f] border-r border-white/5 h-full overflow-y-auto">
      <nav className="h-full flex flex-col p-4">
        <div className="mb-4 px-2">
          <div className={`text-xs font-bold uppercase tracking-widest bg-gradient-to-r ${currentSection.accentColor} bg-clip-text text-transparent`}>
            {currentSection.name}
          </div>
        </div>
        
        <div className="flex-1 space-y-1">
          {currentSection.features.map((feature) => (
            <MenuItem 
              key={feature.path} 
              feature={feature} 
              iconColor={currentSection.iconColor}
            />
          ))}
        </div>

        {!HIDE_ADMIN && (
          <div className="mt-4 pt-4 border-t border-white/5">
            <Collapsible open={adminExpanded} onOpenChange={setAdminExpanded}>
              <CollapsibleTrigger asChild>
                <button className="w-full flex items-center gap-2 px-2 py-2 text-gray-600 hover:text-gray-400 text-xs uppercase tracking-widest transition-colors">
                  <Lock className="w-3 h-3" />
                  <span>Admin</span>
                  {adminExpanded ? <ChevronDown className="w-3 h-3 ml-auto" /> : <ChevronRight className="w-3 h-3 ml-auto" />}
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-2 space-y-1">
                {adminFeatures.map((feature) => (
                  <Link
                    key={feature.path}
                    href={feature.path}
                    className={`
                      flex items-center gap-2 px-4 py-2 rounded-md text-xs
                      transition-colors
                      ${isActive(feature.path) 
                        ? 'text-gray-300 bg-white/5' 
                        : 'text-gray-600 hover:text-gray-400 hover:bg-white/5'}
                    `}
                  >
                    <span className="text-gray-600">{feature.icon}</span>
                    <span>{feature.name}</span>
                  </Link>
                ))}
              </CollapsibleContent>
            </Collapsible>
          </div>
        )}
      </nav>
    </aside>
  );
}
