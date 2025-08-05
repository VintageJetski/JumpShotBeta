import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { EnhancedTeamData } from "@/types/enhanced";
import { 
  Users, 
  TrendingUp, 
  Zap, 
  Award,
  AlertTriangle,
  CheckCircle,
  Star
} from "lucide-react";

interface EnhancedTeamCardProps {
  team: EnhancedTeamData;
  onClick?: () => void;
}

const getTIRRank = (tir: number) => {
  if (tir >= 82) return { label: "Elite", color: "text-yellow-400", bg: "bg-yellow-400/20", icon: Award };
  if (tir >= 65) return { label: "Tier-1", color: "text-green-400", bg: "bg-green-400/20", icon: Star };
  if (tir >= 47) return { label: "Tier-2", color: "text-blue-400", bg: "bg-blue-400/20", icon: TrendingUp };
  return { label: "Regional", color: "text-gray-400", bg: "bg-gray-400/20", icon: Users };
};

const getArchetypeColor = (archetype: string) => {
  const colors = {
    'Aggression-Heavy': 'text-red-400 bg-red-400/10',
    'Structured-Control': 'text-blue-400 bg-blue-400/10', 
    'Adaptive-Hybrid': 'text-purple-400 bg-purple-400/10',
    'Unknown': 'text-gray-400 bg-gray-400/10'
  };
  return colors[archetype as keyof typeof colors] || colors.Unknown;
};

export default function EnhancedTeamCard({ team, onClick }: EnhancedTeamCardProps) {
  const tirRank = getTIRRank(team.tirScale100);
  const TIRIcon = tirRank.icon;
  const archetypeColor = getArchetypeColor(team.archetypeAnalysis.archetype);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3 }}
      whileHover={{ scale: 1.02 }}
      className="h-full"
    >
      <Card 
        className="h-full bg-gray-900/50 border-gray-700/50 hover:border-gray-600 transition-all cursor-pointer group"
        onClick={onClick}
      >
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-xl font-bold text-white group-hover:text-blue-400 transition-colors">
                {team.name}
              </CardTitle>
              <div className="flex items-center gap-2 mt-1">
                <Badge className={`text-xs ${archetypeColor}`}>
                  {team.archetypeAnalysis.archetype}
                </Badge>
              </div>
            </div>
            <div className={`p-2 rounded-full ${tirRank.bg}`}>
              <TIRIcon className={`h-5 w-5 ${tirRank.color}`} />
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {/* TIR Score */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-300">Authentic TIR</span>
              <div className="text-right">
                <span className="text-2xl font-bold text-white">
                  {Math.round(team.tirScale100)}
                </span>
                <span className="text-sm text-gray-400">/100</span>
              </div>
            </div>
            <div className="w-full bg-gray-700 rounded-full h-3">
              <div 
                className="bg-gradient-to-r from-blue-500 to-purple-500 h-3 rounded-full transition-all duration-300"
                style={{ width: `${team.tirScale100}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>{tirRank.label}</span>
              <span>Raw TIR: {team.authenticTIR.toFixed(2)}</span>
            </div>
          </div>

          {/* Team Metrics */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="text-center p-2 bg-gray-800/50 rounded">
              <div className="text-xs text-gray-400">Avg PIV</div>
              <div className="text-sm font-semibold text-white">
                {team.avgPIV.toFixed(1)}
              </div>
            </div>
            <div className="text-center p-2 bg-gray-800/50 rounded">
              <div className="text-xs text-gray-400">Synergy</div>
              <div className="text-sm font-semibold text-green-400">
                {(team.archetypeAnalysis.synergyScore * 100).toFixed(0)}%
              </div>
            </div>
          </div>

          {/* Top Player */}
          <div className="mb-4 p-3 bg-gray-800/30 rounded">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-gray-400">Star Player</div>
                <div className="text-sm font-medium text-white">{team.topPlayer.name}</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-yellow-400">
                  {team.topPlayer.piv.toFixed(1)} PIV
                </div>
              </div>
            </div>
          </div>

          {/* Role Distribution */}
          <div className="mb-4">
            <div className="text-xs text-gray-400 mb-2">Role Balance</div>
            <div className="flex flex-wrap gap-1">
              {Object.entries(team.archetypeAnalysis.roleDistribution).map(([role, count]) => 
                count > 0 && (
                  <Badge key={role} variant="outline" className="text-xs border-gray-600">
                    {role}: {count}
                  </Badge>
                )
              )}
            </div>
          </div>

          {/* Missing Roles Warning */}
          {team.archetypeAnalysis.missingCriticalRoles.length > 0 && (
            <div className="flex items-center gap-2 p-2 bg-yellow-400/10 border border-yellow-400/20 rounded">
              <AlertTriangle className="h-4 w-4 text-yellow-400" />
              <div className="text-xs text-yellow-300">
                Missing: {team.archetypeAnalysis.missingCriticalRoles.join(', ')}
              </div>
            </div>
          )}

          {/* Economic Performance */}
          <div className="pt-3 border-t border-gray-700">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-xs text-gray-400">Eco Eff</div>
                <div className="text-sm font-medium text-white">
                  {Math.round(team.economicMetrics.economicEfficiency)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-400">Pistol</div>
                <div className="text-sm font-medium text-white">
                  {Math.round(team.economicMetrics.pistolRoundPerformance)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-400">Full Buy</div>
                <div className="text-sm font-medium text-white">
                  {Math.round(team.economicMetrics.fullBuyEffectiveness)}%
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}