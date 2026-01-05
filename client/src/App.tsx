import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { CoreDataProvider } from "@/contexts/CoreDataContext";
import NotFound from "@/pages/not-found";
import PlayersPage from "@/pages/PlayersPage";
import TeamsPage from "@/pages/TeamsPage";
import PlayerDetailPage from "@/pages/PlayerDetailPage";
import PlayerDetailPageEnhanced from "@/pages/PlayerDetailPageEnhanced";
import TeamDetailPage from "@/pages/TeamDetailPage";
import PIVWeightingSystemPage from "@/pages/PIVWeightingSystemPage";
import FlamezCalculationPage from "@/pages/FlamezCalculationPage";
import TIRDocumentationPage from "@/pages/TIRDocumentationPage";
import TIRWeightingSystemPage from "@/pages/TIRWeightingSystemPage";
import DocumentationPage from "@/pages/DocumentationPage";
import PlayerComparisonsPage from "@/pages/PlayerComparisonsPage";
import MatchPredictorPage from "@/pages/MatchPredictorPage";
import BetaPredictorPage from "@/pages/BetaPredictorPage";
import PredictionHistoryPage from "@/pages/PredictionHistoryPage";
import MatchInfographicPage from "@/pages/MatchInfographicPage";
import MatchPreviewPage from "@/pages/MatchPreviewPage";
import ScoutPage from "@/pages/ScoutPage";
import SearchPlayersPage from "@/pages/SearchPlayersPage";
import TransferMarketPage from "@/pages/TransferMarketPage";
import StatisticalAnalysisPage from "@/pages/StatisticalAnalysisPage";
import DataVisualizationPage from "@/pages/DataVisualizationPage";
import AdvancedAnalyticsPage from "@/pages/AdvancedAnalyticsPage";
import DashboardPage from "@/pages/DashboardPage";

import PositionalAnalysisPage from "@/pages/PositionalAnalysisPage";
import LiveViewPage from "@/pages/LiveViewPage";
import HeatmapPage from "@/pages/HeatmapPage";
import TerritoryPage from "@/pages/TerritoryPage";
import TacticalInsightsPage from "@/pages/TacticalInsightsPage";
import Layout from "@/components/layout/Layout";
import TeamsPlayersPage from "@/pages/TeamsPlayersPage";
import AdminImportPage from "@/pages/AdminImportPage";

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={PlayersPage} />
        <Route path="/players" component={PlayersPage} />
        <Route path="/teams-players" component={TeamsPlayersPage} />
        <Route path="/teams" component={TeamsPage} />
        <Route path="/piv-weightings" component={PIVWeightingSystemPage} />
        <Route path="/tir-weightings" component={TIRWeightingSystemPage} />
        <Route path="/flamez-calculation" component={FlamezCalculationPage} />
        <Route path="/tir-documentation" component={TIRDocumentationPage} />
        <Route path="/documentation" component={DocumentationPage} />
        <Route path="/player-comparisons" component={PlayerComparisonsPage} />
        <Route path="/match-predictor" component={MatchPredictorPage} />
        <Route path="/match-predictor/beta" component={BetaPredictorPage} />
        <Route path="/match-predictor/history" component={PredictionHistoryPage} />
        <Route path="/match-infographic" component={MatchInfographicPage} />
        <Route path="/match-preview" component={MatchPreviewPage} />
        <Route path="/scout" component={ScoutPage} />
        <Route path="/scout/search-players" component={SearchPlayersPage} />
        <Route path="/transfer-market" component={TransferMarketPage} />
        <Route path="/statistical-analysis" component={StatisticalAnalysisPage} />
        <Route path="/data-visualization" component={DataVisualizationPage} />
        <Route path="/positional-analysis" component={PositionalAnalysisPage} />
        <Route path="/live-view" component={LiveViewPage} />
        <Route path="/heatmap" component={HeatmapPage} />
        <Route path="/territory" component={TerritoryPage} />
        <Route path="/tactical-insights" component={TacticalInsightsPage} />
        <Route path="/advanced-analytics" component={AdvancedAnalyticsPage} />
        <Route path="/dashboard" component={DashboardPage} />

        <Route path="/players/:id" component={PlayerDetailPageEnhanced} />
        <Route path="/teams/:name" component={TeamDetailPage} />
        <Route path="/admin/import-data" component={AdminImportPage} />
        <Route path="/admin" component={() => <div className="p-8"><h1 className="text-2xl font-bold">Admin Dashboard</h1><p>System statistics and management tools would go here.</p></div>} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <CoreDataProvider>
        <Router />
        <Toaster />
      </CoreDataProvider>
    </QueryClientProvider>
  );
}

export default App;
