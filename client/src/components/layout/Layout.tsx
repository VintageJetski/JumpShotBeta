import { useEffect } from "react";
import Sidebar from "./Sidebar";
import MobileNav from "./MobileNav";
import { Link, useLocation } from "wouter";
import logoImage from "@assets/freepik__background__55629_1759681985167.png";

interface LayoutProps {
  children: React.ReactNode;
}

const sectionLinks = [
  { 
    name: 'PREDICTOR', 
    path: '/match-predictor', 
    activeColor: 'text-cyan-400',
    routes: ['/match-predictor', '/match-preview', '/advanced-analytics']
  },
  { 
    name: 'TEAM MANAGEMENT', 
    path: '/team-analysis', 
    activeColor: 'text-purple-400',
    routes: ['/team-analysis', '/dashboard', '/scout', '/transfer-market', '/positional-analysis', '/live-view', '/heatmap', '/territory', '/tactical-insights']
  },
  { 
    name: 'STATS', 
    path: '/players', 
    activeColor: 'text-lime-400',
    routes: ['/players', '/teams', '/player-comparisons', '/statistical-analysis', '/data-visualization']
  },
];

export default function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  
  const isHomePage = location === '/';
  
  const isActiveSection = (routes: string[]) => {
    return routes.some(route => location.startsWith(route));
  };
  
  useEffect(() => {
    const contentArea = document.getElementById('content-area');
    if (contentArea) {
      contentArea.scrollTop = 0;
    }
  }, [location]);

  if (isHomePage) {
    return <>{children}</>;
  }

  return (
    <div className="flex flex-col h-screen">
      <header className="glassmorphism py-3 px-6 border-b border-white/5 shadow-lg sticky top-0 z-50">
        <div className="flex items-center justify-between max-w-[1800px] mx-auto">
          <Link href="/" className="flex items-center hover:opacity-80 transition-opacity cursor-pointer">
            <img src={logoImage} alt="JumpShot" className="h-8 w-auto" />
          </Link>
          
          <nav className="hidden md:flex items-center gap-6">
            {sectionLinks.map((link) => (
              <Link 
                key={link.path} 
                href={link.path}
                className={`text-xs font-bold tracking-wider transition-colors ${
                  isActiveSection(link.routes) 
                    ? link.activeColor 
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                {link.name}
              </Link>
            ))}
          </nav>
          
          <div className="w-20" />
        </div>
      </header>

      <main className="flex-grow flex flex-col md:flex-row overflow-hidden">
        <Sidebar />

        <div id="content-area" className="flex-grow overflow-y-auto p-4 md:p-6">
          <div className="page-transition">
            {children}
          </div>
        </div>
      </main>

      <MobileNav />
    </div>
  );
}
