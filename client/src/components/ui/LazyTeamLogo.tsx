import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";

interface LazyTeamLogoProps {
  teamName: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  showName?: boolean;
}

const sizeClasses = {
  sm: "h-6 w-6",
  md: "h-8 w-8",
  lg: "h-10 w-10"
};

const imgSizeClasses = {
  sm: "h-5 w-5",
  md: "h-6 w-6",
  lg: "h-8 w-8"
};

export default function LazyTeamLogo({ 
  teamName, 
  size = "md", 
  className = "",
  showName = false
}: LazyTeamLogoProps) {
  const [logo, setLogo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!teamName) {
      setLoading(false);
      setError(true);
      return;
    }

    setLogo(null);
    setError(false);
    setLoading(true);

    const fetchLogo = async () => {
      try {
        const response = await fetch(`/api/hltv/team-logo/${encodeURIComponent(teamName)}`);
        if (!response.ok) {
          setError(true);
          return;
        }
        const data = await response.json();
        if (data.success && data.logo) {
          setLogo(data.logo);
        } else {
          setError(true);
        }
      } catch (err) {
        console.error('Failed to fetch team logo:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    };

    fetchLogo();
  }, [teamName]);

  const initial = teamName?.charAt(0).toUpperCase() || "?";

  const logoElement = (
    <div className={`flex-shrink-0 ${sizeClasses[size]} rounded-full bg-gray-700 flex items-center justify-center overflow-hidden ${className}`}>
      {loading ? (
        <Loader2 className="h-3 w-3 animate-spin text-gray-400" />
      ) : logo && !error ? (
        <img 
          src={logo} 
          alt={teamName} 
          className={`${imgSizeClasses[size]} object-contain`}
          data-testid={`team-logo-${teamName.replace(/\s+/g, '-').toLowerCase()}`}
        />
      ) : (
        <span className="text-xs font-bold text-gray-300">{initial}</span>
      )}
    </div>
  );

  if (showName) {
    return (
      <div className="flex items-center gap-2">
        {logoElement}
        <span className="text-sm text-slate-300">{teamName}</span>
      </div>
    );
  }

  return logoElement;
}
