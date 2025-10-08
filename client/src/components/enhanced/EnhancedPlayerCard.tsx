import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { EnhancedPlayerData } from "@/types/enhanced";
import { PlayerRole } from "@shared/schema";
import { 
  Target, 
  TrendingUp, 
  Shield, 
  Users, 
  Zap, 
  Activity,
  CheckCircle,
  AlertCircle
} from "lucide-react";

interface EnhancedPlayerCardProps {
  player: EnhancedPlayerData;
  onClick?: () => void;
}

const roleIcons = {
  [PlayerRole.IGL]: Users,
  [PlayerRole.AWP]: Target,
  [PlayerRole.Spacetaker]: TrendingUp,
  [PlayerRole.Lurker]: Shield,
  [PlayerRole.Anchor]: Shield,
  [PlayerRole.Support]: Activity,
  [PlayerRole.Rotator]: Zap
};

const getRoleColor = (role: PlayerRole) => {
  const colors = {
    [PlayerRole.IGL]: "bg-purple-500",
    [PlayerRole.AWP]: "bg-red-500", 
    [PlayerRole.Spacetaker]: "bg-orange-500",
    [PlayerRole.Lurker]: "bg-green-500",
    [PlayerRole.Anchor]: "bg-blue-500",
    [PlayerRole.Support]: "bg-yellow-500",
    [PlayerRole.Rotator]: "bg-pink-500"
  };
  return colors[role] || "bg-gray-500";
};

const getTIRLevel = (tir: number) => {
  if (tir >= 82) return { label: "Elite", color: "text-yellow-400", bg: "bg-yellow-400/10" };
  if (tir >= 65) return { label: "Tier-1", color: "text-green-400", bg: "bg-green-400/10" };
  if (tir >= 47) return { label: "Tier-2", color: "text-blue-400", bg: "bg-blue-400/10" };
  return { label: "Regional", color: "text-gray-400", bg: "bg-gray-400/10" };
};

export default function EnhancedPlayerCard({ player, onClick }: EnhancedPlayerCardProps) {
  const displayRole = player.role || player.tRole || player.ctRole || PlayerRole.Support;
  const RoleIcon = roleIcons[displayRole] || Users;
  const tirLevel = getTIRLevel(player.tirContribution);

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
        <CardContent className="p-6">
          {/* Header with name and team */}
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-white group-hover:text-blue-400 transition-colors">
                {player.name}
              </h3>
              <p className="text-sm text-gray-400">{player.team}</p>
            </div>
            <div className="flex items-center gap-2">
              {player.authenticMetricsAvailable && (
                <CheckCircle className="h-4 w-4 text-green-400" title="Authentic metrics available" />
              )}
              {!player.authenticMetricsAvailable && (
                <AlertCircle className="h-4 w-4 text-yellow-400" title="Fallback calculations" />
              )}
            </div>
          </div>

          {/* Role badge */}
          <div className="flex items-center gap-2 mb-4">
            <div className={`p-2 rounded-full ${getRoleColor(displayRole)}`}>
              <RoleIcon className="h-4 w-4 text-white" />
            </div>
            <div>
              <Badge variant="secondary" className="bg-gray-800 text-gray-300">
                {displayRole}
              </Badge>
              {player.secondaryRole && (
                <Badge variant="outline" className="ml-1 text-xs border-gray-600">
                  +{player.secondaryRole}
                </Badge>
              )}
            </div>
          </div>

          {/* PIV Score */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-300">Authentic PIV</span>
              <span className="text-xl font-bold text-white">
                {player.authenticPIV.toFixed(1)}
              </span>
            </div>
            <div className="w-full bg-gray-700 rounded-full h-2">
              <div 
                className="bg-gradient-to-r from-blue-500 to-purple-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, (player.authenticPIV / 100) * 100)}%` }}
              />
            </div>
          </div>

          {/* Side-specific PIV */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="text-center p-2 bg-gray-800/50 rounded">
              <div className="text-xs text-gray-400">T-Side PIV</div>
              <div className="text-sm font-semibold text-orange-400">
                {player.tSidePIV?.toFixed(1) || player.authenticPIV.toFixed(1)}
              </div>
            </div>
            <div className="text-center p-2 bg-gray-800/50 rounded">
              <div className="text-xs text-gray-400">CT-Side PIV</div>
              <div className="text-sm font-semibold text-blue-400">
                {player.ctSidePIV?.toFixed(1) || player.authenticPIV.toFixed(1)}
              </div>
            </div>
          </div>

          {/* TIR Contribution */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-gray-400">TIR Contribution</span>
              <span className={`text-xs px-2 py-1 rounded ${tirLevel.bg} ${tirLevel.color}`}>
                {tirLevel.label}
              </span>
            </div>
            <div className="text-sm font-medium text-gray-300">
              {player.tirContribution.toFixed(1)}
            </div>
          </div>

          {/* Primary metric */}
          {player.primaryMetric && (
            <div className="pt-3 border-t border-gray-700">
              <div className="text-xs text-gray-400 mb-1">{player.primaryMetric.name}</div>
              <div className="text-sm font-medium text-white">
                {typeof player.primaryMetric.value === 'number' 
                  ? player.primaryMetric.value.toFixed(2)
                  : player.primaryMetric.value
                }
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}