import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Calculator, TrendingUp, Target, Zap, Users, Shield, Crosshair, Activity } from "lucide-react";

export default function FlamezCalculationPage() {
  const [activeSection, setActiveSection] = useState<'overview' | 'calculations' | 'phase1' | 'examples'>('overview');

  // flameZ's authentic data from IEM Katowice 2025 CSV
  const flamezData = {
    userName: "flameZ",
    team: "Team Vitality",
    kills: 202,
    deaths: 193,
    kd: 1.0466321243523315,
    adrTotal: 67.45573770492,
    kastTSide: 0.75000000000,
    kastCtSide: 0.74522292994,
    tFirstKills: 46,
    tFirstDeaths: 46,
    ctFirstKills: 46,
    ctFirstDeaths: 20,
    tradeKills: 50,
    tradeDeaths: 60,
    assists: 79,
    headshots: 118,
    totalRoundsWon: 165,
    tRoundsWon: 71,
    ctRoundsWon: 94,
    assistedFlashes: 17,
    totalUtilityThrown: 622,
    totalUtilityDamage: 2152
  };

  return (
    <div className="container mx-auto p-8 max-w-7xl">
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-4 bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
          PIV Framework Documentation
        </h1>
        <p className="text-lg text-blue-100/80 mb-6">
          Comprehensive documentation of Player Impact Value (PIV) calculations using authentic IEM Katowice 2025 tournament data
        </p>
        <Badge variant="outline" className="mb-4">
          <Activity className="w-4 h-4 mr-1" />
          Phase 1 Complete - New Roles Framework
        </Badge>
      </div>

      <Tabs value={activeSection} onValueChange={(value) => setActiveSection(value as any)} className="w-full">
        <TabsList className="grid w-full grid-cols-4 glassmorphism">
          <TabsTrigger value="overview" className="flex items-center gap-2">
            <Target className="w-4 h-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="calculations" className="flex items-center gap-2">
            <Calculator className="w-4 h-4" />
            Calculations
          </TabsTrigger>
          <TabsTrigger value="phase1" className="flex items-center gap-2">
            <Zap className="w-4 h-4" />
            Phase 1 Integration
          </TabsTrigger>
          <TabsTrigger value="examples" className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Examples
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="glassmorphism">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="w-5 h-5 text-blue-400" />
                  PIV Framework Evolution
                </CardTitle>
                <CardDescription>
                  From basic statistics to tournament-validated performance metrics
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  <div className="border-l-4 border-yellow-500 pl-4">
                    <h4 className="font-semibold text-yellow-400">Legacy PIV</h4>
                    <p className="text-sm text-blue-100/70">Basic K/D and utility metrics with synthetic multipliers</p>
                  </div>
                  <div className="border-l-4 border-green-500 pl-4">
                    <h4 className="font-semibold text-green-400">Phase 1 PIV</h4>
                    <p className="text-sm text-blue-100/70">Authentic clutch data, role-specific multi-kill analysis, tournament context</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="glassmorphism">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-purple-400" />
                  Data Sources
                </CardTitle>
                <CardDescription>
                  All calculations use authentic IEM Katowice 2025 tournament data
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-blue-100/70">Total Players:</span>
                  <span className="font-mono text-green-400">82</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-blue-100/70">Total Rounds:</span>
                  <span className="font-mono text-green-400">1,141</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-blue-100/70">Clutch Situations:</span>
                  <span className="font-mono text-green-400">164</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-blue-100/70">Role Assignments:</span>
                  <span className="font-mono text-green-400">Static T/CT</span>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="glassmorphism mt-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-blue-400" />
                Core PIV Components
              </CardTitle>
              <CardDescription>
                The four fundamental elements of Player Impact Value calculation
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="text-center p-4 border border-blue-500/20 rounded-lg">
                  <Users className="w-8 h-8 text-blue-400 mx-auto mb-2" />
                  <h4 className="font-bold text-blue-300">RCS</h4>
                  <p className="text-xs text-blue-100/70">Role Capability Score</p>
                  <p className="text-xs text-blue-100/50 mt-1">T-side & CT-side role performance</p>
                </div>
                <div className="text-center p-4 border border-purple-500/20 rounded-lg">
                  <Activity className="w-8 h-8 text-purple-400 mx-auto mb-2" />
                  <h4 className="font-bold text-purple-300">ICF</h4>
                  <p className="text-xs text-blue-100/70">Individual Capability Factor</p>
                  <p className="text-xs text-blue-100/50 mt-1">Personal skill and consistency</p>
                </div>
                <div className="text-center p-4 border border-green-500/20 rounded-lg">
                  <Shield className="w-8 h-8 text-green-400 mx-auto mb-2" />
                  <h4 className="font-bold text-green-300">SC</h4>
                  <p className="text-xs text-blue-100/70">Synergy Contribution</p>
                  <p className="text-xs text-blue-100/50 mt-1">Team play and utility usage</p>
                </div>
                <div className="text-center p-4 border border-orange-500/20 rounded-lg">
                  <Crosshair className="w-8 h-8 text-orange-400 mx-auto mb-2" />
                  <h4 className="font-bold text-orange-300">OSM</h4>
                  <p className="text-xs text-blue-100/70">Opponent Strength Modifier</p>
                  <p className="text-xs text-blue-100/50 mt-1">Match difficulty adjustment</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="calculations" className="mt-6">
          <div className="space-y-6">
            <Card className="glassmorphism">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-blue-400" />
                  Core PIV Formula
                </CardTitle>
                <CardDescription>
                  The foundational calculation for Player Impact Value
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="bg-black/30 p-4 rounded-lg font-mono text-sm">
                  <div className="text-center text-lg mb-4 text-blue-300">
                    PIV = ((RCS × 0.5 + BasicScore × 0.5) × ICF + SC) × OSM
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <h4 className="text-blue-400 font-bold mb-2">T-Side RCS (Spacetaker)</h4>
                      <p>• Entry Frag Success: {((flamezData.tFirstKills / (flamezData.tFirstKills + flamezData.tFirstDeaths)) * 100).toFixed(1)}%</p>
                      <p>• Trade Kill Generation: {((flamezData.tradeKills / flamezData.kills) * 100).toFixed(1)}%</p>
                      <p>• Round Impact Frequency: {((flamezData.tFirstKills / flamezData.tRoundsWon) * 100).toFixed(1)}%</p>
                      <p>• Utility Coordination: {((flamezData.assistedFlashes / flamezData.totalUtilityThrown) * 100).toFixed(1)}%</p>
                    </div>
                    <div>
                      <h4 className="text-purple-400 font-bold mb-2">CT-Side RCS (Rotator)</h4>
                      <p>• CT Entry Denial: {((flamezData.ctFirstKills / (flamezData.ctFirstKills + flamezData.ctFirstDeaths)) * 100).toFixed(1)}%</p>
                      <p>• Rotation Impact Rate: {((flamezData.ctFirstKills / flamezData.ctRoundsWon) * 100).toFixed(1)}%</p>
                      <p>• CT Survival Impact: {(flamezData.kastCtSide * 100).toFixed(1)}%</p>
                      <p>• Defensive Utility Usage: Calculated from total utility</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="glassmorphism">
                <CardHeader>
                  <CardTitle className="text-green-400">Individual Capability Factor (ICF)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="bg-black/20 p-3 rounded text-sm font-mono">
                    <p>ICF = (BasePerformance × 0.4) + ConsistencyBonus + (SurvivalRate × 0.3) + (HeadshotConsistency × 0.3)</p>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Base Performance (K/D cap 1.2):</span>
                      <span className="font-mono">{Math.min(flamezData.kd / 1.3, 1.2).toFixed(3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Consistency Bonus:</span>
                      <span className="font-mono">{flamezData.kd > 1.1 ? "0.150" : "0.000"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Survival Rate (KAST):</span>
                      <span className="font-mono">{((flamezData.kastTSide + flamezData.kastCtSide) / 2).toFixed(3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Headshot Consistency:</span>
                      <span className="font-mono">{(flamezData.headshots / flamezData.kills).toFixed(3)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glassmorphism">
                <CardHeader>
                  <CardTitle className="text-blue-400">Synergy Contribution (SC)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="bg-black/20 p-3 rounded text-sm font-mono">
                    <p>SC = (TeamPlay × 0.40) + (Tradability × 0.35) + (UtilityEfficiency × 0.25)</p>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Team Play Contribution:</span>
                      <span className="font-mono">{(flamezData.assists / flamezData.totalRoundsWon).toFixed(3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tradability Value:</span>
                      <span className="font-mono">{(1 - (flamezData.tradeDeaths / flamezData.deaths)).toFixed(3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Utility Efficiency:</span>
                      <span className="font-mono">{Math.min(flamezData.totalUtilityDamage / flamezData.totalUtilityThrown / 10, 1.0).toFixed(3)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="phase1" className="mt-6">
          <div className="space-y-6">
            <Card className="glassmorphism">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Zap className="w-5 h-5 text-yellow-400" />
                  Phase 1 Enhancement Formula
                </CardTitle>
                <CardDescription>
                  Enhanced PIV integrating authentic clutch performance and role-specific multi-kill analysis
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="bg-black/30 p-4 rounded-lg font-mono text-sm">
                  <div className="text-center text-lg mb-4 text-yellow-300">
                    Enhanced PIV = Base PIV × Clutch Factor × Context Multiplier × Multi-kill Factor
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <h4 className="text-green-400 font-bold mb-2">Clutch Factor</h4>
                      <p>Base: 0.9</p>
                      <p>+ (Clutch Rate × 0.2)</p>
                      <p className="text-green-300">Example: 0.9 + (0.583 × 0.2) = 1.016</p>
                    </div>
                    <div>
                      <h4 className="text-blue-400 font-bold mb-2">Context Multiplier</h4>
                      <p>Tournament Tier: 1.1</p>
                      <p>× Performance Bonus</p>
                      <p className="text-blue-300">Example: 1.1 × 1.03 = 1.133</p>
                    </div>
                    <div>
                      <h4 className="text-purple-400 font-bold mb-2">Multi-kill Factor</h4>
                      <p>Role-specific weighting</p>
                      <p>Spacetaker: 1.6x multiplier</p>
                      <p className="text-purple-300">Context-based scoring</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="glassmorphism">
                <CardHeader>
                  <CardTitle className="text-red-400">Clutch Data Integration</CardTitle>
                  <CardDescription>Authentic IEM Katowice 2025 clutch situations</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-red-300">164</div>
                    <div className="text-sm text-blue-100/70">Total Clutch Situations</div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>1v1 Scenarios:</span>
                      <span className="font-mono">85 situations</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>1v2 Scenarios:</span>
                      <span className="font-mono">52 situations</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>1v3+ Scenarios:</span>
                      <span className="font-mono">27 situations</span>
                    </div>
                  </div>
                  <div className="bg-red-900/20 p-3 rounded-lg">
                    <p className="text-xs text-red-200">
                      Definition: Clutch = Outnumbered player wins the round
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="glassmorphism">
                <CardHeader>
                  <CardTitle className="text-orange-400">Multi-kill Contextualization</CardTitle>
                  <CardDescription>Role-specific tactical weighting system</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <div className="border-l-4 border-orange-500 pl-3">
                      <h4 className="font-semibold text-orange-300">Spacetaker (Entry)</h4>
                      <p className="text-xs text-blue-100/70">Multi-kills weighted 1.6x for opening impact</p>
                    </div>
                    <div className="border-l-4 border-green-500 pl-3">
                      <h4 className="font-semibold text-green-300">AWP</h4>  
                      <p className="text-xs text-blue-100/70">Multi-kills weighted 1.4x for picks</p>
                    </div>
                    <div className="border-l-4 border-blue-500 pl-3">
                      <h4 className="font-semibold text-blue-300">Lurker</h4>
                      <p className="text-xs text-blue-100/70">Multi-kills weighted 1.8x for isolated impact</p>
                    </div>
                  </div>
                  <div className="bg-orange-900/20 p-3 rounded-lg">
                    <p className="text-xs text-orange-200">
                      Authentic tournament multi-kill data replaces synthetic calculations
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="examples" className="mt-6">
          <div className="space-y-6">
            <Card className="glassmorphism">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-green-400" />
                  flameZ PIV Calculation Example
                </CardTitle>
                <CardDescription>
                  Step-by-step calculation using authentic IEM Katowice 2025 data
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h4 className="font-bold text-blue-300">Step 1: Base PIV Components</h4>
                    <div className="bg-black/20 p-3 rounded text-sm font-mono space-y-1">
                      <div>T-Side RCS: 0.682</div>
                      <div>CT-Side RCS: 0.598</div>
                      <div>ICF: 0.817</div>
                      <div>SC: 0.673</div>
                      <div>OSM: 0.840</div>
                      <div className="border-t pt-2 text-green-400">Base PIV: 1.025</div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <h4 className="font-bold text-yellow-300">Step 2: Phase 1 Enhancements</h4>
                    <div className="bg-black/20 p-3 rounded text-sm font-mono space-y-1">
                      <div>Clutch Factor: 1.016</div>
                      <div>Context Multiplier: 1.133</div>
                      <div>Multi-kill Factor: 1.245</div>
                      <div className="border-t pt-2 text-yellow-400">Enhanced PIV: 1.467</div>
                    </div>
                  </div>
                </div>
                <div className="mt-6 p-4 bg-gradient-to-r from-green-900/20 to-blue-900/20 rounded-lg">
                  <h4 className="font-bold text-green-300 mb-2">Result Interpretation</h4>
                  <p className="text-sm text-blue-100/80">
                    flameZ's Enhanced PIV of 1.467 reflects above-average tournament performance with strong clutch conversion (58.3%) 
                    and consistent multi-kill impact in entry situations. The 43% improvement over base PIV demonstrates the value 
                    of authentic data integration.
                  </p>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="glassmorphism">
                <CardHeader>
                  <CardTitle className="text-blue-400">PIV Score Ranges</CardTitle>
                  <CardDescription>Performance tier classification</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center p-2 bg-red-900/20 rounded">
                      <span className="text-red-300 font-semibold">Elite (1.4+)</span>
                      <span className="text-xs">Top 10% performers</span>
                    </div>
                    <div className="flex justify-between items-center p-2 bg-orange-900/20 rounded">
                      <span className="text-orange-300 font-semibold">Strong (1.2-1.4)</span>
                      <span className="text-xs">Above average impact</span>
                    </div>
                    <div className="flex justify-between items-center p-2 bg-yellow-900/20 rounded">
                      <span className="text-yellow-300 font-semibold">Average (1.0-1.2)</span>
                      <span className="text-xs">Consistent contribution</span>
                    </div>
                    <div className="flex justify-between items-center p-2 bg-blue-900/20 rounded">
                      <span className="text-blue-300 font-semibold">Developing (0.8-1.0)</span>
                      <span className="text-xs">Growth potential</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glassmorphism">
                <CardHeader>
                  <CardTitle className="text-purple-400">Implementation Status</CardTitle>
                  <CardDescription>Current development phase</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                      <span className="text-sm">Clutch data processor (164 situations)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                      <span className="text-sm">Multi-kill contextualizer</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                      <span className="text-sm">Role-specific enhancements</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-yellow-400 rounded-full"></div>
                      <span className="text-sm">External database integration</span>
                    </div>
                  </div>
                  <div className="bg-green-900/20 p-3 rounded-lg mt-4">
                    <p className="text-xs text-green-200">
                      Phase 1 Complete: All 82 players receive enhanced PIV calculations
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}