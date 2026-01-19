import { Crosshair, Users, BarChart3 } from 'lucide-react';

export function PredictorIllustration() {
  return (
    <div className="relative flex items-center justify-center w-full h-full">
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="w-16 h-16 rounded-full bg-cyan-500/10 blur-xl animate-pulse" />
      </div>
      <Crosshair 
        className="w-12 h-12 text-cyan-400 drop-shadow-[0_0_8px_rgba(6,182,212,0.5)] animate-[pulse_3s_ease-in-out_infinite]" 
        strokeWidth={1.5}
      />
    </div>
  );
}

export function TeamManagementIllustration() {
  return (
    <div className="relative flex items-center justify-center w-full h-full">
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="w-16 h-16 rounded-full bg-purple-500/10 blur-xl animate-pulse" />
      </div>
      <Users 
        className="w-12 h-12 text-purple-400 drop-shadow-[0_0_8px_rgba(168,85,247,0.5)] animate-[pulse_3s_ease-in-out_infinite]" 
        strokeWidth={1.5}
      />
    </div>
  );
}

export function StatsIllustration() {
  return (
    <div className="relative flex items-center justify-center w-full h-full">
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="w-16 h-16 rounded-full bg-lime-500/10 blur-xl animate-pulse" />
      </div>
      <BarChart3 
        className="w-12 h-12 text-lime-400 drop-shadow-[0_0_8px_rgba(132,204,22,0.5)] animate-[pulse_3s_ease-in-out_infinite]" 
        strokeWidth={1.5}
      />
    </div>
  );
}
