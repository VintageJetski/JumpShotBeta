import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Search, Users, GitMerge, ArrowRight, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import TeamChemistrySimulator from "@/components/scout/TeamChemistrySimulator";
import TransferMarketPage from "./TransferMarketPage";

// Define the tabs for the Scout page
enum ScoutTab {
  TeamSelector = "team-selector",
  PlayerSearch = "player-search",
  TransferMarket = "transfer-market"
}

export default function ScoutPage() {
  const [activeTab, setActiveTab] = useState<ScoutTab>(ScoutTab.TeamSelector);
  const [location, setLocation] = useLocation();
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);

  // Parse URL parameters when the component mounts or location changes
  useEffect(() => {
    // Extract the selectedPlayer parameter from the URL if it exists
    const params = new URLSearchParams(location.split('?')[1]);
    const playerParam = params.get('selectedPlayer');
    
    if (playerParam) {
      setSelectedPlayerId(playerParam);
      // Ensure we're on the team chemistry tab
      setActiveTab(ScoutTab.TeamSelector);
    }
  }, [location]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <div className="container mx-auto px-4 py-8">
        {/* Netflix-style header with gradient text */}
        <div className="mb-8 animate-in fade-in duration-700">
          <h1 className="text-5xl font-bold bg-gradient-to-r from-cyan-400 via-blue-500 to-blue-600 bg-clip-text text-transparent mb-2">
            Scout 2.0
          </h1>
          <p className="text-slate-400 text-lg">
            Build, optimize, and analyze CS2 team compositions
          </p>
        </div>

        <div className="flex justify-end mb-8 animate-in slide-in-from-top duration-500">
          <Tabs 
            value={activeTab} 
            onValueChange={(value) => setActiveTab(value as ScoutTab)}
            className="w-full md:w-auto"
          >
            <TabsList className="grid grid-cols-3 w-full md:w-[600px] bg-slate-800/50 border border-slate-700/50 backdrop-blur-sm">
              <TabsTrigger 
                value={ScoutTab.TeamSelector} 
                className="flex items-center gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-cyan-600 data-[state=active]:to-blue-600 data-[state=active]:text-white transition-all"
                data-testid="tab-team-chemistry"
              >
                <Users className="h-4 w-4" />
                <span>Team Chemistry</span>
              </TabsTrigger>
              <TabsTrigger 
                value={ScoutTab.PlayerSearch} 
                className="flex items-center gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-cyan-600 data-[state=active]:to-blue-600 data-[state=active]:text-white transition-all"
                data-testid="tab-player-search"
              >
                <Search className="h-4 w-4" />
                <span>Player Search</span>
              </TabsTrigger>
              <TabsTrigger 
                value={ScoutTab.TransferMarket} 
                className="flex items-center gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-cyan-600 data-[state=active]:to-blue-600 data-[state=active]:text-white transition-all"
                data-testid="tab-transfer-market"
              >
                <TrendingUp className="h-4 w-4" />
                <span>Transfer Market</span>
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value={ScoutTab.TeamSelector} className="mt-6">
              <TeamChemistrySimulator selectedPlayerId={selectedPlayerId} />
            </TabsContent>
            
            <TabsContent value={ScoutTab.PlayerSearch} className="mt-6">
              <Card className="mb-6 bg-gradient-to-br from-slate-900/90 to-slate-800/90 border-slate-700/50 backdrop-blur-sm hover:shadow-2xl hover:shadow-cyan-900/20 transition-all duration-300">
                <CardHeader>
                  <CardTitle className="text-2xl bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
                    Player Scout
                  </CardTitle>
                  <CardDescription className="text-slate-400">
                    Search for players that match specific role requirements and team synergy
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-col items-center justify-center p-8 text-center">
                    <div className="w-20 h-20 rounded-full bg-gradient-to-br from-cyan-500 to-blue-500 flex items-center justify-center mb-6 shadow-xl shadow-cyan-900/50">
                      <Search className="h-10 w-10 text-white" />
                    </div>
                    <h3 className="text-2xl font-bold mb-3 text-white">Find Players</h3>
                    <p className="text-slate-400 max-w-md mb-8 text-lg">
                      Our enhanced player search lets you filter by role, stats, and more.
                      Find the perfect player for your team based on performance metrics and team fit.
                    </p>
                    <Button 
                      onClick={() => setLocation('/scout/search-players')}
                      className="gap-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white shadow-lg shadow-cyan-900/50 transition-all hover:scale-105"
                      data-testid="button-goto-player-search"
                    >
                      Go to Player Search
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value={ScoutTab.TransferMarket} className="mt-6">
              <TransferMarketPage />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
