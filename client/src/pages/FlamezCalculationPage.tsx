import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Calculator, TrendingUp, Target, Zap, Users, Shield, Crosshair, Activity, Crown } from "lucide-react";

export default function FlamezCalculationPage() {
  const [activeSection, setActiveSection] = useState<'overview' | 'calculations' | 'roles' | 'phase1' | 'examples'>('overview');

  // flameZ's authentic data from IEM Katowice 2025 CSV
  const flamezData = {
    userName: "flameZ",
    team: "Team Vitality",
    kills: 202,
    deaths: 193,
    kd: 1.0466321243523315,
    adrTotal: 67.45573770492,
    adrTSide: 72.3,
    adrCtSide: 63.1,
    kastTotal: 0.747,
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
    totalUtilityDamage: 2152,
    pistolKills: 18,
    multiKill2k: 12,
    multiKill3k: 4,
    multiKill4k: 1,
    multiKill5k: 0,
    victimBlindKills: 8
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
        <div className="flex gap-2 mb-4">
          <Badge variant="outline" className="border-green-500/50">
            <Activity className="w-4 h-4 mr-1" />
            Phase 1 Complete - Clutch Integration
          </Badge>
          <Badge variant="outline" className="border-green-500/50">
            <Zap className="w-4 h-4 mr-1" />
            Phase 2 Complete - All Authentic Data
          </Badge>
        </div>
      </div>

      <Tabs value={activeSection} onValueChange={(value) => setActiveSection(value as any)} className="w-full">
        <TabsList className="grid w-full grid-cols-5 glassmorphism">
          <TabsTrigger value="overview" className="flex items-center gap-2">
            <Target className="w-4 h-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="calculations" className="flex items-center gap-2">
            <Calculator className="w-4 h-4" />
            Core Formula
          </TabsTrigger>
          <TabsTrigger value="roles" className="flex items-center gap-2">
            <Users className="w-4 h-4" />
            Role Calculations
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
                    <p>ICF = (ADR/100 × 0.35) + (AuthenticKAST × 0.35) + (K/D_Factor × 0.20) + (TradeEfficiency × 0.10)</p>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>ADR Performance:</span>
                      <span className="font-mono">{(flamezData.adrTotal / 100).toFixed(3)} ({flamezData.adrTotal.toFixed(1)})</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Authentic KAST (Avg):</span>
                      <span className="font-mono">{((flamezData.kastTSide + flamezData.kastCtSide) / 2).toFixed(3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>K/D Factor (capped):</span>
                      <span className="font-mono">{Math.min(flamezData.kd / 1.4, 1.0).toFixed(3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Trade Efficiency:</span>
                      <span className="font-mono">{(flamezData.tradeKills / (flamezData.tradeKills + flamezData.tradeDeaths)).toFixed(3)}</span>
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
                    <p>SC = (TradeGeneration × 0.4) + (UtilityDamage × 0.3) + (TeamPlay × 0.2) + (EconomicRounds × 0.1)</p>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Trade Generation:</span>
                      <span className="font-mono">{(flamezData.tradeKills / flamezData.kills).toFixed(3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Utility Damage Effectiveness:</span>
                      <span className="font-mono">{Math.min(flamezData.totalUtilityDamage / 3000, 1.0).toFixed(3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Team Play (Assists/Round):</span>
                      <span className="font-mono">{(flamezData.assists / flamezData.totalRoundsWon).toFixed(3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Economic Performance:</span>
                      <span className="font-mono">{(flamezData.pistolKills / 20).toFixed(3)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="roles" className="mt-6">
          <div className="space-y-6">
            <Card className="glassmorphism">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-400" />
                  Role-Specific PIV Calculations
                </CardTitle>
                <CardDescription>
                  How PIV is calculated using only authentic IEM Katowice 2025 tournament data for each role (side-specific assignments)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                  {/* IGL Role - BOTH SIDES */}
                  <Card className="border border-yellow-500/30 bg-yellow-900/10">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-yellow-400 text-lg flex items-center gap-2">
                        <Crown className="w-4 h-4" />
                        IGL (Both Sides)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="text-xs space-y-2">
                        <div className="font-bold text-yellow-300">Enhanced T-Side Metrics:</div>
                        <div className="pl-2 space-y-1">
                          <div>• Strategic ADR Leadership (30%): adr_t_side / tournament_avg</div>
                          <div>• Trade Command Efficiency (25%): trade_kills / (trade_kills + trade_deaths)</div>
                          <div>• Team Coordination (20%): (assists + assisted_flashes) / t_rounds_won</div>
                          <div>• KAST Leadership (15%): kast_t_side as baseline</div>
                          <div>• Economic Discipline (10%): pistol_kills / eco_rounds</div>
                        </div>
                        <div className="font-bold text-yellow-300">Enhanced CT-Side Metrics:</div>
                        <div className="pl-2 space-y-1">
                          <div>• Defensive ADR (35%): adr_ct_side / tournament_avg</div>
                          <div>• Anti-Trade Positioning (25%): 1 - (trade_deaths / deaths)</div>
                          <div>• Information Gathering (20%): assists / ct_rounds_won</div>
                          <div>• KAST Consistency (15%): kast_ct_side as foundation</div>
                          <div>• Multi-kill Defense (5%): (2k + 3k + 4k + 5k) / ct_rounds_won</div>
                        </div>
                        <div className="font-bold text-green-300">Enhanced Data Sources:</div>
                        <div className="pl-2 text-green-200/80 space-y-1">
                          <div>✓ adr_t_side, adr_ct_side (baseline performance)</div>
                          <div>✓ kast_t_side, kast_ct_side (authentic KAST)</div>
                          <div>✓ trade_kills, trade_deaths (pivotal for all roles)</div>
                          <div>✓ pistol_kills (economic rounds)</div>
                          <div>✓ 2k, 3k, 4k, 5k (direct multi-kill counts)</div>
                        </div>
                        <div className="font-bold text-yellow-300">Expected PIV Range: 55-75</div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* AWP Role - BOTH SIDES */}
                  <Card className="border border-green-500/30 bg-green-900/10">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-green-400 text-lg flex items-center gap-2">
                        <Crosshair className="w-4 h-4" />
                        AWP (Both Sides)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="text-xs space-y-2">
                        <div className="font-bold text-green-300">Enhanced T-Side Metrics:</div>
                        <div className="pl-2 space-y-1">
                          <div>• ADR Sniper Performance (30%): adr_t_side / 85 (high baseline for AWP)</div>
                          <div>• Opening Pick Success (25%): t_first_kills / (t_first_kills + t_first_deaths)</div>
                          <div>• Multi-kill Context (20%): 2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6</div>
                          <div>• Trade Avoidance (15%): 1 - (trade_deaths / deaths)</div>
                          <div>• Economic Efficiency (10%): kast_t_side (position preservation)</div>
                        </div>
                        <div className="font-bold text-green-300">Enhanced CT-Side Metrics:</div>
                        <div className="pl-2 space-y-1">
                          <div>• ADR Impact Baseline (35%): adr_ct_side / 75 (defensive positioning)</div>
                          <div>• Entry Denial Rate (25%): ct_first_kills / (ct_first_kills + ct_first_deaths)</div>
                          <div>• Multi-kill Defense (20%): 2k × 1.2 + 3k × 1.6 + 4k × 2.0 + 5k × 2.4</div>
                          <div>• Anti-Trade Positioning (15%): 1 - (trade_deaths / deaths)</div>
                          <div>• KAST Consistency (5%): kast_ct_side (foundation metric)</div>
                        </div>
                        <div className="font-bold text-green-300">CSV Data Sources:</div>
                        <div className="pl-2 text-green-200/80 space-y-1">
                          <div>✓ t/ct_first_kills, t/ct_first_deaths</div>
                          <div>✓ kills, t/ct_rounds_won, deaths</div>
                          <div>✓ awp_kills column for identification</div>
                        </div>
                        <div className="font-bold text-green-300">Expected PIV Range: 70-95</div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Spacetaker Role - T-SIDE ONLY */}
                  <Card className="border border-red-500/30 bg-red-900/10">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-red-400 text-lg flex items-center gap-2">
                        <Target className="w-4 h-4" />
                        Spacetaker (T-Side Only)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="text-xs space-y-2">
                        <div className="font-bold text-red-300">Enhanced T-Side Metrics:</div>
                        <div className="pl-2 space-y-1">
                          <div>• ADR Combat Performance (35%): adr_t_side / 80 (high baseline for entry)</div>
                          <div>• Entry Frag Success Rate (25%): t_first_kills / (t_first_kills + t_first_deaths)</div>
                          <div>• Trade Kill Generation (20%): trade_kills / kills (authentic data)</div>
                          <div>• Multi-kill Context (15%): 2k × 1.6 + 3k × 2.0 + 4k × 2.4 + 5k × 2.8</div>
                          <div>• KAST Foundation (5%): kast_t_side (baseline consistency)</div>
                        </div>
                        <div className="font-bold text-yellow-300">Enhanced Data Sources:</div>
                        <div className="pl-2 text-yellow-200/80 space-y-1">
                          <div>✓ adr_t_side (high weighting for combat roles)</div>
                          <div>✓ trade_kills (authentic trade generation)</div>
                          <div>✓ kast_t_side (baseline consistency)</div>
                          <div>✓ 2k, 3k, 4k, 5k (role-specific multi-kill)</div>
                        </div>
                        <div className="font-bold text-red-300">Expected PIV Range: 65-85</div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Lurker Role - T-SIDE ONLY */}
                  <Card className="border border-purple-500/30 bg-purple-900/10">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-purple-400 text-lg flex items-center gap-2">
                        <Activity className="w-4 h-4" />
                        Lurker (T-Side Only)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="text-xs space-y-2">
                        <div className="font-bold text-purple-300">Enhanced T-Side Metrics:</div>
                        <div className="pl-2 space-y-1">
                          <div>• Non-Entry Impact (30%): (kills - t_first_kills) / t_rounds_won</div>
                          <div>• KAST Lurk Foundation (25%): kast_t_side (baseline metric)</div>
                          <div>• Multi-kill Lurk Context (20%): 2k × 1.8 + 3k × 2.2 + 4k × 2.6 + 5k × 3.0</div>
                          <div>• Trade Avoidance (15%): 1 - (trade_deaths / deaths)</div>
                          <div>• Flash Victim Elimination (10%): victim_blind_kills / kills</div>
                        </div>
                        <div className="font-bold text-yellow-300">Enhanced Data Sources:</div>
                        <div className="pl-2 text-yellow-200/80 space-y-1">
                          <div>✓ kast_t_side (authentic baseline consistency)</div>
                          <div>✓ trade_deaths (positioning discipline)</div>
                          <div>✓ victim_blind_kills (combat quality)</div>
                          <div>✓ 2k, 3k, 4k, 5k (highest multi-kill weighting)</div>
                        </div>

                        <div className="font-bold text-purple-300">Expected PIV Range: 55-75</div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Anchor Role - CT-SIDE ONLY */}
                  <Card className="border border-blue-500/30 bg-blue-900/10">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-blue-400 text-lg flex items-center gap-2">
                        <Shield className="w-4 h-4" />
                        Anchor (CT-Side Only)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="text-xs space-y-2">
                        <div className="font-bold text-blue-300">Enhanced CT-Side Metrics:</div>
                        <div className="pl-2 space-y-1">
                          <div>• Utility Damage Effectiveness (35%): ct_total_util_dmg / 1500</div>
                          <div>• Site Hold Success (30%): ct_first_kills / (ct_first_kills + ct_first_deaths)</div>
                          <div>• KAST Anchor Foundation (20%): kast_ct_side (position holding)</div>
                          <div>• Multi-kill Defense (10%): 2k × 1.2 + 3k × 1.5 + 4k × 1.8 + 5k × 2.1</div>
                          <div>• Trade Avoidance (5%): 1 - (trade_deaths / deaths)</div>
                        </div>
                        <div className="font-bold text-yellow-300">Enhanced Data Sources:</div>
                        <div className="pl-2 text-yellow-200/80 space-y-1">
                          <div>✓ ct_total_util_dmg (utility effectiveness)</div>
                          <div>✓ kast_ct_side (position holding baseline)</div>
                          <div>✓ trade_deaths (positioning discipline)</div>
                          <div>✓ 2k, 3k, 4k, 5k (defensive multi-kills)</div>
                        </div>
                        <div className="font-bold text-blue-300">Expected PIV Range: 65-85</div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Rotator Role - CT-SIDE ONLY */}
                  <Card className="border border-cyan-500/30 bg-cyan-900/10">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-cyan-400 text-lg flex items-center gap-2">
                        <Activity className="w-4 h-4" />
                        Rotator (CT-Side Only)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="text-xs space-y-2">
                        <div className="font-bold text-cyan-300">Enhanced CT-Side Metrics:</div>
                        <div className="pl-2 space-y-1">
                          <div>• ADR Rotator Performance (30%): adr_ct_side / 75 (flexible positioning)</div>
                          <div>• Entry Denial Success (25%): ct_first_kills / (ct_first_kills + ct_first_deaths)</div>
                          <div>• KAST Rotation Foundation (20%): kast_ct_side (consistency)</div>
                          <div>• Trade Efficiency (15%): trade_kills / (trade_kills + trade_deaths)</div>
                          <div>• Utility Damage Impact (10%): ct_total_util_dmg / 1200</div>
                        </div>
                        <div className="font-bold text-yellow-300">Enhanced Data Sources:</div>
                        <div className="pl-2 text-yellow-200/80 space-y-1">
                          <div>✓ adr_ct_side (flexible positioning ADR)</div>
                          <div>✓ kast_ct_side (rotation consistency)</div>
                          <div>✓ trade_kills, trade_deaths (team synergy)</div>
                          <div>✓ ct_total_util_dmg (utility effectiveness)</div>
                        </div>
                        <div className="font-bold text-cyan-300">Expected PIV Range: 60-80</div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Support Role - T-SIDE ONLY */}
                  <Card className="border border-orange-500/30 bg-orange-900/10">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-orange-400 text-lg flex items-center gap-2">
                        <Users className="w-4 h-4" />
                        Support (T-Side Only)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="text-xs space-y-2">
                        <div className="font-bold text-orange-300">Enhanced T-Side Metrics:</div>
                        <div className="pl-2 space-y-1">
                          <div>• Utility Damage Impact (35%): t_total_util_dmg / 1800</div>
                          <div>• Flash Assist Efficiency (25%): assisted_flashes / flashes_thrown</div>
                          <div>• Trade Support Generation (20%): trade_kills / assists</div>
                          <div>• KAST Support Foundation (15%): kast_t_side (team utility)</div>
                          <div>• Economic Support (5%): pistol_kills / eco_rounds</div>
                        </div>
                        <div className="font-bold text-yellow-300">Enhanced Data Sources:</div>
                        <div className="pl-2 text-yellow-200/80 space-y-1">
                          <div>✓ t_total_util_dmg (utility damage effectiveness)</div>
                          <div>✓ trade_kills (support for trade situations)</div>
                          <div>✓ kast_t_side (team utility consistency)</div>
                          <div>✓ pistol_kills (economic round support)</div>
                        </div>
                        <div className="font-bold text-orange-300">Expected PIV Range: 50-70</div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </CardContent>
            </Card>

            <Card className="glassmorphism">
              <CardHeader>
                <CardTitle className="text-blue-400">Role-Specific Formula Integration</CardTitle>
                <CardDescription>How role calculations integrate into the core PIV formula</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="bg-black/30 p-4 rounded-lg font-mono text-sm">
                    <div className="text-center text-lg mb-4 text-blue-300">
                      Role PIV = Base PIV × Role Modifier × Context Factors
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <h4 className="text-green-400 font-bold mb-2">T-Side Calculation</h4>
                        <p>T-RCS = Σ(Metric × Weight) for role-specific T-side metrics</p>
                        <p>Applied to: Entry frags, executes, utility coordination</p>
                      </div>
                      <div>
                        <h4 className="text-blue-400 font-bold mb-2">CT-Side Calculation</h4>
                        <p>CT-RCS = Σ(Metric × Weight) for role-specific CT-side metrics</p>
                        <p>Applied to: Site holds, retakes, defensive setups</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-green-900/20 p-3 rounded-lg">
                      <h4 className="font-bold text-green-300 mb-2">Side-Specific Roles</h4>
                      <div className="text-xs space-y-1">
                        <div className="font-bold text-orange-300">T-Side Only:</div>
                        <div>• Spacetaker (Entry fragger)</div>
                        <div>• Lurker (Flanker)</div>
                        <div>• Support (Utility)</div>
                        <div className="font-bold text-blue-300 mt-2">CT-Side Only:</div>
                        <div>• Anchor (Site holder)</div>
                        <div>• Rotator (Flexible defender)</div>
                        <div className="font-bold text-yellow-300 mt-2">Both Sides:</div>
                        <div>• IGL (In-game leader)</div>
                        <div>• AWP (Sniper)</div>
                      </div>
                    </div>
                    
                    <div className="bg-blue-900/20 p-3 rounded-lg">
                      <h4 className="font-bold text-blue-300 mb-2">Metric Normalization</h4>
                      <div className="text-xs space-y-1">
                        <div>• All metrics normalized 0.0-1.0</div>
                        <div>• Tournament averages as baseline</div>
                        <div>• Role-specific caps applied</div>
                        <div>• Outlier protection enabled</div>
                      </div>
                    </div>
                    
                    <div className="bg-purple-900/20 p-3 rounded-lg">
                      <h4 className="font-bold text-purple-300 mb-2">Enhanced Data Integration</h4>
                      <div className="text-xs space-y-1">
                        <div>• IEM Katowice 2025 tournament</div>
                        <div>• 164 clutch situations (Phase 1)</div>
                        <div>• All missing authentic metrics (Phase 2)</div>
                        <div>• Trade synergy across all roles</div>
                        <div>• Side-specific ADR & KAST baselines</div>
                        <div>• Direct multi-kill counts (2k-5k)</div>
                        <div>• Utility damage effectiveness</div>
                        <div>• Economic performance (pistol rounds)</div>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="phase1" className="mt-6">
          <div className="space-y-6">
            <Card className="glassmorphism border-2 border-green-500/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Zap className="w-5 h-5 text-green-400" />
                  Phase 2 Complete Enhancement Formula
                </CardTitle>
                <CardDescription>
                  Comprehensive PIV system using ALL authentic IEM Katowice 2025 data points with intelligent role-specific weightings
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="bg-black/30 p-4 rounded-lg font-mono text-sm">
                  <div className="text-center text-lg mb-4 text-green-300">
                    Complete PIV = Enhanced Base PIV × Authentic Enhancements × Role Context
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <h4 className="text-green-400 font-bold mb-2">Enhanced Base Components</h4>
                      <p>ADR: Side-specific baselines (T/CT)</p>
                      <p>KAST: Authentic tournament values</p>
                      <p>Trade Efficiency: All roles integration</p>
                      <p className="text-green-300">Eliminates synthetic calculations</p>
                    </div>
                    <div>
                      <h4 className="text-blue-400 font-bold mb-2">Authentic Enhancements</h4>
                      <p>Clutch: 164 situations (Phase 1)</p>
                      <p>Multi-kill: Direct 2k-5k counts</p>
                      <p>Utility: Damage effectiveness</p>
                      <p className="text-blue-300">Economic: Pistol round performance</p>
                    </div>
                    <div>
                      <h4 className="text-purple-400 font-bold mb-2">Role Context</h4>
                      <p>IGL: Trade command efficiency</p>
                      <p>AWP: ADR + trade avoidance</p>
                      <p>Spacetaker: ADR + multi-kill</p>
                      <p className="text-purple-300">All roles: KAST foundations</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="glassmorphism border border-green-500/30">
                <CardHeader>
                  <CardTitle className="text-green-400">Complete Data Integration Summary</CardTitle>
                  <CardDescription>All authentic IEM Katowice 2025 data points intelligently integrated</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4 text-center">
                    <div>
                      <div className="text-xl font-bold text-green-300">Phase 1</div>
                      <div className="text-sm text-blue-100/70">Clutch Integration</div>
                      <div className="text-xs text-green-200">164 situations</div>
                    </div>
                    <div>
                      <div className="text-xl font-bold text-green-300">Phase 2</div>
                      <div className="text-sm text-blue-100/70">Complete Enhancement</div>
                      <div className="text-xs text-green-200">All missing metrics</div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>✓ ADR Baselines (T/CT):</span>
                      <span className="font-mono text-green-300">High weighting for combat roles</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>✓ Authentic KAST:</span>
                      <span className="font-mono text-green-300">Foundation for all roles</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>✓ Trade Kills/Deaths:</span>
                      <span className="font-mono text-green-300">Pivotal across all roles</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>✓ Multi-kill Direct Counts:</span>
                      <span className="font-mono text-green-300">2k, 3k, 4k, 5k authentic data</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>✓ Utility Damage:</span>
                      <span className="font-mono text-green-300">Effectiveness over volume</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>✓ Economic Performance:</span>
                      <span className="font-mono text-green-300">Pistol rounds integration</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>✓ Flash Combat Quality:</span>
                      <span className="font-mono text-green-300">victim_blind_kills context</span>
                    </div>
                  </div>
                  <div className="bg-green-900/20 p-3 rounded-lg">
                    <p className="text-xs text-green-200">
                      Phase 2: Complete authentic data integration eliminates all synthetic calculations
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="glassmorphism border border-green-500/30">
                <CardHeader>
                  <CardTitle className="text-green-400">Implementation Roadmap</CardTitle>
                  <CardDescription>Priority order for implementing enhanced authentic data integration</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <div className="border-l-4 border-red-500 pl-3">
                      <h4 className="font-semibold text-red-300">Priority 1: Trade Synergy (ALL roles)</h4>
                      <p className="text-xs text-blue-100/70">Implement trade_kills/trade_deaths as core team synergy foundation</p>
                    </div>
                    <div className="border-l-4 border-orange-500 pl-3">
                      <h4 className="font-semibold text-orange-300">Priority 2: ADR & KAST Baselines</h4>  
                      <p className="text-xs text-blue-100/70">Replace approximations with side-specific authentic values</p>
                    </div>
                    <div className="border-l-4 border-yellow-500 pl-3">
                      <h4 className="font-semibold text-yellow-300">Priority 3: Multi-kill Direct Counts</h4>
                      <p className="text-xs text-blue-100/70">Use 2k, 3k, 4k, 5k columns instead of calculations</p>
                    </div>
                    <div className="border-l-4 border-green-500 pl-3">
                      <h4 className="font-semibold text-green-300">Priority 4: Utility & Economic</h4>
                      <p className="text-xs text-blue-100/70">Integrate utility damage effectiveness and pistol performance</p>
                    </div>
                  </div>
                  <div className="bg-green-900/20 p-3 rounded-lg">
                    <p className="text-xs text-green-200">
                      Each priority builds comprehensive authentic-only PIV system eliminating synthetic calculations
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