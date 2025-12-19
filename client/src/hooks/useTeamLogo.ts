import { useQuery } from "@tanstack/react-query";

interface TeamLogoResult {
  success: boolean;
  teamName: string;
  logo: string | null;
}

export function useTeamLogo(teamName: string) {
  return useQuery<TeamLogoResult>({
    queryKey: ["team-logo", teamName.toLowerCase().trim()],
    queryFn: async () => {
      if (!teamName) {
        return { success: false, teamName: "", logo: null };
      }
      const response = await fetch(`/api/hltv/team-logo/${encodeURIComponent(teamName)}`);
      if (!response.ok) {
        throw new Error("Failed to fetch team logo");
      }
      return response.json();
    },
    enabled: !!teamName,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: false,
  });
}
