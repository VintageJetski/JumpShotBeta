import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";

interface LazyPlayerImageProps {
  playerName: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  fallbackIcon?: React.ReactNode;
}

const sizeClasses = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-16 w-16"
};

const imgSizeClasses = {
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
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!playerName) {
      setLoading(false);
      setError(true);
      return;
    }

    setImage(null);
    setError(false);
    setLoading(true);

    const fetchImage = async () => {
      try {
        const response = await fetch(`/api/hltv/player-image/${encodeURIComponent(playerName)}`);
        if (!response.ok) {
          setError(true);
          return;
        }
        const data = await response.json();
        if (data.success && data.image) {
          setImage(data.image);
        } else {
          setError(true);
        }
      } catch (err) {
        console.error('Failed to fetch player image:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    };

    fetchImage();
  }, [playerName]);

  const initial = playerName?.charAt(0).toUpperCase() || "?";

  return (
    <div className={`flex-shrink-0 ${sizeClasses[size]} rounded-full bg-gray-700 flex items-center justify-center overflow-hidden ${className}`}>
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
      ) : image && !error ? (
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
