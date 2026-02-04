import { Badge } from "@/components/ui/badge";
import { PlayerRole } from "@shared/types";

interface DualRoleBadgeProps {
  tRole?: PlayerRole;
  ctRole?: PlayerRole;
  className?: string;
  small?: boolean;
}

const roleColors: Record<PlayerRole, { bg: string, text: string }> = {
  [PlayerRole.IGL]: { bg: "bg-purple-500", text: "text-white" },
  [PlayerRole.AWP]: { bg: "bg-yellow-500", text: "text-black" },
  [PlayerRole.Lurker]: { bg: "bg-blue-500", text: "text-white" },
  [PlayerRole.Spacetaker]: { bg: "bg-green-500", text: "text-white" },
  [PlayerRole.Support]: { bg: "bg-indigo-500", text: "text-white" },
  [PlayerRole.Anchor]: { bg: "bg-blue-700", text: "text-white" },
  [PlayerRole.Rotator]: { bg: "bg-sky-500", text: "text-white" },
};

export default function DualRoleBadge({ tRole, ctRole, className = "", small = false }: DualRoleBadgeProps) {
  const sizeClasses = small ? "text-xs px-1.5 py-0" : "";
  
  if (!tRole && !ctRole) {
    return (
      <Badge className={`bg-gray-500 text-white ${sizeClasses} ${className}`}>
        Unknown
      </Badge>
    );
  }
  
  if (tRole === ctRole || (!tRole || !ctRole)) {
    const role = tRole || ctRole;
    const { bg, text } = role ? (roleColors[role] || { bg: "bg-gray-500", text: "text-white" }) : { bg: "bg-gray-500", text: "text-white" };
    return (
      <Badge className={`${bg} ${text} ${sizeClasses} ${className}`}>
        {role || 'Unknown'}
      </Badge>
    );
  }
  
  const tColors = roleColors[tRole] || { bg: "bg-gray-500", text: "text-white" };
  const ctColors = roleColors[ctRole] || { bg: "bg-gray-500", text: "text-white" };
  
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <Badge className={`${tColors.bg} ${tColors.text} ${sizeClasses}`} title="T-side role">
        {tRole}
      </Badge>
      <span className="text-gray-500 text-xs">/</span>
      <Badge className={`${ctColors.bg} ${ctColors.text} ${sizeClasses}`} title="CT-side role">
        {ctRole}
      </Badge>
    </span>
  );
}
