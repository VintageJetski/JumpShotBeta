import { Loader2 } from "lucide-react";
import { usePlayerImage } from "@/hooks/usePlayerImage";

interface LazyPlayerImageProps {
  playerName: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  fallbackIcon?: React.ReactNode;
}

const sizeClasses = {
  xs: "h-5 w-5",
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-16 w-16"
};

const imgSizeClasses = {
  xs: "h-4 w-4",
  sm: "h-6 w-6",
  md: "h-8 w-8",
  lg: "h-14 w-14"
};

export default function LazyPlayerImage({ 
  playerName, 
  size = "md", 
  className = "",
  fallbackIcon
}: LazyPlayerImageProps) {
  const { data, isLoading, isError } = usePlayerImage(playerName);
  
  const image = data?.success ? data.image : null;
  const initial = playerName?.charAt(0).toUpperCase() || "?";

  return (
    <div className={`flex-shrink-0 ${sizeClasses[size]} rounded-full bg-gray-700 flex items-center justify-center overflow-hidden ${className}`}>
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
      ) : image && !isError ? (
        <img 
          src={image} 
          alt={playerName} 
          className={`${imgSizeClasses[size]} object-cover rounded-full`}
          data-testid={`player-image-${playerName.replace(/\s+/g, '-').toLowerCase()}`}
        />
      ) : fallbackIcon ? (
        fallbackIcon
      ) : (
        <span className="text-sm font-bold text-gray-300">{initial}</span>
      )}
    </div>
  );
}
