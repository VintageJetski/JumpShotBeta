import { useQuery } from "@tanstack/react-query";

interface PlayerImageResult {
  success: boolean;
  playerName: string;
  image: string | null;
}

export function usePlayerImage(playerName: string) {
  return useQuery<PlayerImageResult>({
    queryKey: ["player-image", playerName.toLowerCase().trim()],
    queryFn: async () => {
      if (!playerName) {
        return { success: false, playerName: "", image: null };
      }
      const response = await fetch(`/api/hltv/player-image/${encodeURIComponent(playerName)}`);
      if (!response.ok) {
        throw new Error("Failed to fetch player image");
      }
      return response.json();
    },
    enabled: !!playerName,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: false,
  });
}
