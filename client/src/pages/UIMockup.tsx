import React, { useState } from 'react';
import { 
  Users, 
  Search, 
  Percent, 
  Grid, 
  Share2, 
  AreaChart, 
  ShieldCheck, 
  LayoutDashboard,
  Zap,
  History,
  Target,
  ChevronRight,
  ChevronDown
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const UIMockup = () => {
  const [role, setRole] = useState<'none' | 'coach' | 'bettor'>('none');

  const proFeatures = [
    { name: 'Scout', icon: <Search className="w-4 h-4" />, description: 'Talent discovery & FIT scores' },
    { name: 'Tactical Analysis', icon: <Target className="w-4 h-4" />, description: 'Zone control & positional data' },
    { name: 'Roster Impact', icon: <Zap className="w-4 h-4" />, description: 'Player delta contribution' },
    { name: 'Team Synergy', icon: <ShieldCheck className="w-4 h-4" />, description: 'TIR & Anti-synergy analysis' }
  ];

  const betFeatures = [
    { name: 'Match Predictor', icon: <Percent className="w-4 h-4" />, description: 'Win probabilities & odds' },
    { name: 'Prediction History', icon: <History className="w-4 h-4" />, description: 'Calibration & ROI tracking' },
    { name: 'Global Standings', icon: <AreaChart className="w-4 h-4" />, description: 'PIV/TIR leaderboards' },
    { name: 'Custom Dashboard', icon: <Grid className="w-4 h-4" />, description: 'Odds & form widgets' }
  ];

  const SidebarItem = ({ name, icon, description }: { name: string, icon: any, description: string }) => (
    <motion.div 
      initial={{ x: -20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      className="group flex items-center p-3 rounded-lg hover:bg-white/5 cursor-pointer transition-colors"
    >
      <div className="p-2 rounded-md bg-blue-500/10 text-blue-400 mr-3 group-hover:bg-blue-500/20">
        {icon}
      </div>
      <div>
        <div className="text-sm font-medium text-white">{name}</div>
        <div className="text-[10px] text-gray-500">{description}</div>
      </div>
    </motion.div>
  );

  return (
    <div className="min-h-[600px] w-full bg-[#0a0a0a] rounded-xl border border-white/5 overflow-hidden flex shadow-2xl relative">
      {/* Role Selection Overlay */}
      <AnimatePresence>
        {role === 'none' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md"
          >
            <div className="max-w-md w-full p-8 text-center">
              <h2 className="text-2xl font-bold text-white mb-2">Welcome to JumpShot</h2>
              <p className="text-gray-400 mb-8 text-sm">Select your primary focus to optimize your experience</p>
              
              <div className="grid grid-cols-2 gap-4">
                <button 
                  onClick={() => setRole('coach')}
                  className="p-6 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-blue-500/50 transition-all text-left group"
                >
                  <Users className="w-8 h-8 text-blue-500 mb-4" />
                  <div className="font-semibold text-white">Coach / Analyst</div>
                  <div className="text-xs text-gray-500 mt-1">Scouting, tactics & team optimization</div>
                </button>
                
                <button 
                  onClick={() => setRole('bettor')}
                  className="p-6 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-green-500/50 transition-all text-left group"
                >
                  <Percent className="w-8 h-8 text-green-500 mb-4" />
                  <div className="font-semibold text-white">Bettor / Fan</div>
                  <div className="text-xs text-gray-500 mt-1">Predictions, odds & value hunting</div>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mock Sidebar */}
      <div className="w-64 border-r border-white/5 bg-[#0f0f0f] p-4 flex flex-col">
        <div className="flex items-center px-2 mb-8">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-bold text-white mr-2">JS</div>
          <span className="font-bold text-white tracking-tight">JUMPSHOT</span>
        </div>

        <div className="flex-1 space-y-2">
          <div className="text-[10px] uppercase tracking-widest text-gray-600 font-bold px-3 mb-2">
            {role === 'coach' ? 'Pro Tools' : role === 'bettor' ? 'Market Tools' : 'Core'}
          </div>
          
          {(role === 'coach' ? proFeatures : role === 'bettor' ? betFeatures : []).map((f) => (
            <SidebarItem key={f.name} {...f} />
          ))}

          <div className="pt-4">
            <div className="text-[10px] uppercase tracking-widest text-gray-600 font-bold px-3 mb-2">Platform</div>
            <SidebarItem name="Teams" icon={<Users className="w-4 h-4" />} description="Database & Rosters" />
            <SidebarItem name="Players" icon={<Users className="w-4 h-4" />} description="PIV & Performance" />
          </div>
        </div>

        <button 
          onClick={() => setRole('none')}
          className="mt-auto p-3 rounded-lg border border-white/5 bg-white/5 text-xs text-gray-400 hover:text-white transition-colors flex items-center justify-center"
        >
          Change Mode
        </button>
      </div>

      {/* Mock Main Content */}
      <div className="flex-1 flex flex-col bg-[#0a0a0a]">
        <header className="h-16 border-b border-white/5 bg-[#0f0f0f]/50 backdrop-blur-sm px-8 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="text-gray-500 text-sm">Dashboard</span>
            <ChevronRight className="w-4 h-4 text-gray-700" />
            <span className="text-white text-sm font-medium">
              {role === 'coach' ? 'Scouting Hub' : role === 'bettor' ? 'Match Predictor' : 'Select Mode'}
            </span>
          </div>
          
          <div className="flex items-center space-x-4">
            <div className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              role === 'coach' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' : 
              role === 'bettor' ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 
              'bg-gray-500/10 text-gray-400 border border-gray-500/20'
            }`}>
              {role === 'coach' ? 'Pro Mode' : role === 'bettor' ? 'Bet Mode' : 'Guest'}
            </div>
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-gray-700 to-gray-900 border border-white/10"></div>
          </div>
        </header>

        <main className="flex-1 p-8 overflow-y-auto">
          {role === 'none' ? (
            <div className="h-full flex flex-col items-center justify-center text-center opacity-50">
              <LayoutDashboard className="w-12 h-12 text-gray-700 mb-4" />
              <div className="text-xl font-medium text-gray-400">Select a mode to preview the UI</div>
            </div>
          ) : (
            <motion.div 
              key={role}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8"
            >
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold text-white mb-2">
                    {role === 'coach' ? 'Pro Analytics' : 'Predictive Market'}
                  </h1>
                  <p className="text-gray-500 max-w-lg">
                    {role === 'coach' 
                      ? 'Detailed scouting, FIT scores, and tactical depth are surfaced. Complexity is embraced for professionals.' 
                      : 'Win probabilities, odds value, and prediction history are prioritized for actionable betting insights.'}
                  </p>
                </div>
                <div className="flex space-x-2">
                  <button className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-md hover:bg-blue-700 transition-colors">Action</button>
                  <button className="px-4 py-2 bg-white/5 text-white text-xs font-bold rounded-md border border-white/5 hover:bg-white/10 transition-colors">Filters</button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-6">
                <div className="col-span-2 space-y-6">
                  <div className="h-64 rounded-xl border border-white/5 bg-[#141414] p-6">
                    <div className="flex justify-between items-center mb-6">
                      <div className="text-sm font-bold text-white">Performance Index</div>
                      <div className="flex space-x-1">
                        {['1D', '1W', '1M', 'ALL'].map(t => (
                          <div key={t} className="px-2 py-1 text-[9px] font-bold text-gray-500 hover:text-white cursor-pointer">{t}</div>
                        ))}
                      </div>
                    </div>
                    <div className="h-32 flex items-end space-x-2">
                      {[40, 70, 45, 90, 65, 80, 50, 85, 95, 60, 75, 55].map((h, i) => (
                        <div key={i} className="flex-1 bg-blue-500/20 rounded-t-sm relative group cursor-pointer hover:bg-blue-500/40 transition-colors" style={{ height: `${h}%` }}>
                          <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-white text-black text-[8px] font-bold px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                            {h}%
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div className="p-6 rounded-xl border border-white/5 bg-[#141414]">
                      <div className="text-xs text-gray-500 font-bold mb-4 uppercase tracking-widest">Latest Activity</div>
                      <div className="space-y-4">
                        {[1, 2, 3].map(i => (
                          <div key={i} className="flex items-center justify-between">
                            <div className="flex items-center">
                              <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mr-3"></div>
                              <div className="text-[11px] text-gray-300">
                                {role === 'coach' ? 'New FIT score calculated for ZywOo' : 'Prediction calibrated for Major Finals'}
                              </div>
                            </div>
                            <div className="text-[10px] text-gray-600">{i}m ago</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="p-6 rounded-xl border border-white/5 bg-[#141414]">
                      <div className="text-xs text-gray-500 font-bold mb-4 uppercase tracking-widest">Analytics Pulse</div>
                      <div className="space-y-4">
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] text-gray-400">Data Freshness</span>
                          <span className="text-[11px] text-green-500 font-bold">LIVE</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] text-gray-400">Processing Speed</span>
                          <span className="text-[11px] text-white font-bold">0.8s</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] text-gray-400">Sample Size</span>
                          <span className="text-[11px] text-white font-bold">14.2k</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                   <div className="p-6 rounded-xl border border-white/5 bg-[#141414]">
                      <div className="text-xs text-gray-500 font-bold mb-4 uppercase tracking-widest">Contextual Sidebar</div>
                      <div className="space-y-2">
                        {['All Regions', 'S-Tier Events', 'LAN Matches'].map(f => (
                          <div key={f} className="flex items-center justify-between p-2 rounded bg-white/5 text-[10px] text-gray-300 hover:bg-white/10 cursor-pointer">
                            <span>{f}</span>
                            <ChevronDown className="w-3 h-3 text-gray-600" />
                          </div>
                        ))}
                      </div>
                   </div>

                   <div className="p-6 rounded-xl border border-blue-500/20 bg-blue-500/5">
                      <div className="flex items-center mb-3">
                        <Zap className="w-3 h-3 text-blue-400 mr-2" />
                        <span className="text-[10px] font-bold text-white uppercase tracking-widest">UX Logic</span>
                      </div>
                      <p className="text-[11px] text-blue-200/60 leading-relaxed">
                        {role === 'coach' 
                          ? 'We group "Tools" by role relevance. Technical documentation is moved to a secondary "Platform" tier to reduce noise.' 
                          : 'Bettors get "Market Tools" front and center. Odds and win rates take priority over tactical heatmaps.'}
                      </p>
                   </div>
                </div>
              </div>
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
};

export default UIMockup;