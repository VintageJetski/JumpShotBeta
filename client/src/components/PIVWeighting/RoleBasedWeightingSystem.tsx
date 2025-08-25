import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Target, Crosshair, Eye, Shield, Wrench, User, Calculator } from 'lucide-react';
import { usePIVWeightings } from '@/hooks/usePIVWeightings';
// PIV Formula explanation
const PIV_FORMULA_EXPLANATION = "PIV = ((RCS × 0.5 + BasicScore × 0.5) × ICF + SC) × OSM";
import { PIVComponent } from '@shared/pivWeightingTypes';
import { RoleSpecificWeightingSystem } from './RoleSpecificWeightingSystem';

const roleIcons = {
  IGL: User,
  Spacetaker: Target,
  Lurker: Eye,
  Anchor: Shield,
  Support: Wrench,
  AWP: Crosshair
} as const;

const roleDescriptions = {
  IGL: 'In-game leader with tactical calling responsibilities',
  Spacetaker: 'Entry fragger creating space and initiating site takes',
  Lurker: 'Information gatherer and flanking specialist',
  Anchor: 'Site defender and rotation specialist',
  Support: 'Utility specialist and trade fragger',
  AWP: 'Primary sniper role focusing on opening picks and long-range duels'
} as const;

// Component Editor for individual metrics
interface ComponentEditorProps {
  component: PIVComponent;
  onUpdate: (id: string, updates: Partial<PIVComponent>) => void;
}

function ComponentEditor({ component, onUpdate }: ComponentEditorProps) {
  const getBaselineExplanation = (component: PIVComponent) => {
    // Define what each baseline represents based on the metric
    const baselineExplanations: Record<string, string> = {
      // RCS Baselines
      'awp-rcs-opening': 'Average opening duel success rate (0.55 = 55% success)',
      'spacetaker-rcs-entry': 'Average entry kill success rate (0.45 = 45% success)', 
      'lurker-rcs-nonentry': 'Average non-entry impact rate (0.3 = 30% impact)',
      'anchor-rcs-utility': 'Average utility damage per round (200 = 200 damage)',
      'support-rcs-trade': 'Average trade kill success rate (0.3 = 30% success)',
      
      // BasicScore Baselines
      'basic-adr': 'Average damage per round across all players (72 ADR)',
      'basic-kast': 'Average KAST percentage across all players (0.72 = 72%)',
      'basic-multi': 'Average multi-kill rate (0.15 = 15% of rounds)',
      
      // ICF Baselines
      'icf-clutch': 'Average clutch success rate (0.25 = 25% success)',
      'icf-impact': 'Average high-impact round rate (0.2 = 20% of rounds)',
      
      // SC Baselines
      'sc-economic': 'Average eco round performance (0.3 = 30% success)',
      'sc-map': 'Average map-specific performance (0.5 = neutral)',
      
      // OSM Baselines
      'osm-opponent': 'Average performance vs all opponents (1.0 = neutral)'
    };
    
    return baselineExplanations[component.id] || `Average performance benchmark for ${component.metricName}`;
  };

  const getFormulaExplanation = (component: PIVComponent) => {
    // Provide actual calculation formulas
    const formulas: Record<string, string> = {
      // AWP RCS
      'awp-rcs-opening': '(t_first_kills + ct_first_kills) / (t_first_kills + ct_first_kills + t_first_deaths + ct_first_deaths)',
      
      // Spacetaker RCS  
      'spacetaker-rcs-entry': 'entry_kills / (entry_kills + entry_deaths)',
      
      // Lurker RCS
      'lurker-rcs-nonentry': '(kills - entry_kills) / total_rounds',
      
      // Anchor RCS
      'anchor-rcs-utility': 'he_damage + flash_assists + smoke_assists',
      
      // Support RCS
      'support-rcs-trade': 'trade_kills / (teammate_deaths_nearby)',
      
      // BasicScore
      'basic-adr': 'total_damage / rounds_played',
      'basic-kast': '(kills + assists + survived + traded) / rounds_played',
      'basic-multi': '(2k + 3k + 4k + 5k) / rounds_played',
      
      // ICF
      'icf-clutch': 'clutch_wins / clutch_attempts',
      'icf-impact': 'high_impact_rounds / total_rounds',
      
      // SC
      'sc-economic': 'eco_round_wins / eco_round_attempts',
      'sc-map': 'map_specific_rating / average_rating',
      
      // OSM
      'osm-opponent': 'performance_vs_opponent / average_performance'
    };
    
    return formulas[component.id] || component.calculationFormula || 'Formula not specified';
  };

  return (
    <div className="border border-slate-600 rounded p-2 mb-1 bg-slate-900/20">
      <div className="space-y-2">
        {/* Compact Header with Formula */}
        <div className="flex justify-between items-start">
          <div className="flex-1 min-w-0">
            <h5 className="font-medium text-sm truncate">{component.metricName}</h5>
            <div className="font-mono text-xs text-green-200 truncate">{getFormulaExplanation(component)}</div>
          </div>
          <Badge variant="outline" className="ml-2 text-xs shrink-0">{component.component}</Badge>
        </div>



        {/* Controls */}
        <div className="grid grid-cols-3 gap-1 text-xs">
          <div>
            <Label className="text-xs">Weight</Label>
            <div className="flex items-center space-x-1">
              <Slider
                value={[component.weight]}
                onValueChange={([value]) => onUpdate(component.id, { weight: value })}
                min={0}
                max={1}
                step={0.05}
                className="flex-1"
              />
              <span className="w-8 text-xs font-mono">{component.weight.toFixed(2)}</span>
            </div>
          </div>
          
          <div>
            <Label className="text-xs">Baseline</Label>
            <Input
              type="number"
              value={component.baseline}
              onChange={(e) => onUpdate(component.id, { baseline: parseFloat(e.target.value) || 0 })}
              step={0.01}
              className="text-xs h-6"
            />
          </div>
          
          <div>
            <Label className="text-xs">Formula</Label>
            <Input
              value={component.calculationFormula || ''}
              onChange={(e) => onUpdate(component.id, { calculationFormula: e.target.value })}
              placeholder="formula"
              className="text-xs h-6 font-mono"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function RoleBasedWeightingSystem() {
  const {
    state,
    previewPlayers,
    isLoading,
    updateFormulaWeights,
    updateComponentWeight,
    applyPreset,
    saveAsPreset,
    resetToDefaults,
    getPreviewCalculation,
    exportConfiguration,
    importConfiguration,
    saveAsGlobalDefaults
  } = usePIVWeightings();

  const roles = Object.keys(roleIcons) as Array<keyof typeof roleIcons>;

  const getComponentTypeColor = (type: string) => {
    switch (type) {
      case 'RCS': return 'bg-blue-500';
      case 'BasicScore': return 'bg-green-500';
      case 'ICF': return 'bg-purple-500';
      case 'SC': return 'bg-orange-500';
      case 'OSM': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
          Role-Based PIV Algorithm Configuration
        </h1>
        <p className="text-muted-foreground max-w-2xl mx-auto text-sm">
          Configure PIV calculations for each role individually with live preview updates.
        </p>
      </div>

      {/* Preset Controls */}
      <Card className="bg-gradient-to-r from-blue-500/5 to-purple-500/5 border-blue-500/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Target className="h-5 w-5" />
            Configuration Presets
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {state.presets.map((preset) => (
              <Button
                key={preset.id}
                variant="outline"
                size="sm"
                onClick={() => applyPreset(preset.id)}
                className="hover:bg-blue-500/10"
              >
                {preset.name}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>



      {/* Role-Specific RCS vs BasicScore Weighting */}
      <RoleSpecificWeightingSystem />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        {/* Role-Based Configuration */}
        <div className="lg:col-span-3">
          <Tabs defaultValue="IGL" className="w-full">
            <TabsList className="grid w-full grid-cols-6">
              {roles.map(role => {
                const Icon = roleIcons[role];
                return (
                  <TabsTrigger key={role} value={role} className="flex items-center gap-1">
                    <Icon className="h-3 w-3" />
                    <span className="hidden sm:inline">{role}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {roles.map(role => (
              <TabsContent key={role} value={role}>
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      {(() => {
                        const Icon = roleIcons[role];
                        return <Icon className="h-5 w-5" />;
                      })()}
                      {role} Configuration
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {roleDescriptions[role]}
                    </p>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-8">
                      {/* RCS Components */}
                      <div>
                        <h4 className="font-medium text-blue-300 mb-4 flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold text-xs">RCS</div>
                          Role-Contextual Score
                        </h4>
                        <div className="text-xs text-muted-foreground mb-3 p-2 bg-slate-800/30 rounded flex items-center gap-4">
                          <div>
                            <strong>Formula Weight:</strong> {state.formulaWeights.rcsWeight.toFixed(2)}
                          </div>
                          <Slider
                            value={[state.formulaWeights.rcsWeight]}
                            onValueChange={([value]) => {
                              // Auto-balance: adjust BasicScore weight to maintain sum = 1.0
                              const newBasicWeight = Math.max(0, Math.min(1, 1 - value));
                              updateFormulaWeights({ 
                                rcsWeight: value,
                                basicScoreWeight: newBasicWeight
                              });
                            }}
                            min={0}
                            max={1}
                            step={0.05}
                            className="w-24"
                          />
                          <span className="text-amber-200 text-xs">
                            (Auto-balanced with BasicScore: {(1 - state.formulaWeights.rcsWeight).toFixed(2)})
                          </span>
                        </div>
                        {/* Side-specific labels for AWP only */}
                        {role === 'AWP' ? (
                          <div>
                            {/* AWP T-side Components */}
                            <div className="mb-4">
                              <h5 className="text-sm font-semibold text-orange-400 mb-2 flex items-center gap-2">
                                <span className="px-2 py-1 bg-orange-500/20 rounded text-xs">T-SIDE</span>
                                Terrorist Side Formulas
                              </h5>
                              {Object.values(state.componentWeights)
                                .filter(comp => comp.role === role && comp.component === 'RCS')
                                .filter(comp => 
                                  comp.metricName.includes('ADR Sniper Performance') ||
                                  comp.metricName.includes('Opening Pick Success') ||
                                  comp.metricName.includes('Multi-kill Context') ||
                                  comp.metricName.includes('Trade Avoidance') ||
                                  comp.metricName.includes('Economic Efficiency')
                                )
                                .map(component => (
                                  <ComponentEditor 
                                    key={component.id} 
                                    component={component} 
                                    onUpdate={updateComponentWeight}
                                  />
                                ))}
                            </div>
                            
                            {/* AWP CT-side Components */}
                            <div className="mb-4">
                              <h5 className="text-sm font-semibold text-blue-400 mb-2 flex items-center gap-2">
                                <span className="px-2 py-1 bg-blue-500/20 rounded text-xs">CT-SIDE</span>
                                Counter-Terrorist Side Formulas
                              </h5>
                              {Object.values(state.componentWeights)
                                .filter(comp => comp.role === role && comp.component === 'RCS')
                                .filter(comp => 
                                  comp.metricName.includes('ADR Impact Baseline') ||
                                  comp.metricName.includes('Entry Denial Rate') ||
                                  comp.metricName.includes('Multi-kill Defense') ||
                                  comp.metricName.includes('Anti-Trade Positioning') ||
                                  comp.metricName.includes('KAST Consistency')
                                )
                                .map(component => (
                                  <ComponentEditor 
                                    key={component.id} 
                                    component={component} 
                                    onUpdate={updateComponentWeight}
                                  />
                                ))}
                            </div>
                          </div>
                        ) : role === 'IGL' ? (
                          <div>
                            {/* IGL T-side Components */}
                            <div className="mb-4">
                              <h5 className="text-sm font-semibold text-orange-400 mb-2 flex items-center gap-2">
                                <span className="px-2 py-1 bg-orange-500/20 rounded text-xs">T-SIDE</span>
                                Terrorist Side Formulas
                              </h5>
                              {Object.values(state.componentWeights)
                                .filter(comp => comp.role === role && comp.component === 'RCS')
                                .filter(comp => 
                                  comp.metricName.includes('Strategic ADR Leadership') ||
                                  comp.metricName.includes('Trade Command Efficiency') ||
                                  comp.metricName.includes('Team Coordination') ||
                                  comp.metricName.includes('KAST Leadership') ||
                                  comp.metricName.includes('Economic Discipline')
                                )
                                .map(component => (
                                  <ComponentEditor 
                                    key={component.id} 
                                    component={component} 
                                    onUpdate={updateComponentWeight}
                                  />
                                ))}
                            </div>
                            
                            {/* IGL CT-side Components */}
                            <div className="mb-4">
                              <h5 className="text-sm font-semibold text-blue-400 mb-2 flex items-center gap-2">
                                <span className="px-2 py-1 bg-blue-500/20 rounded text-xs">CT-SIDE</span>
                                Counter-Terrorist Side Formulas
                              </h5>
                              {Object.values(state.componentWeights)
                                .filter(comp => comp.role === role && comp.component === 'RCS')
                                .filter(comp => 
                                  comp.metricName.includes('Defensive ADR') ||
                                  comp.metricName.includes('Anti-Trade Positioning') ||
                                  comp.metricName.includes('Information Gathering') ||
                                  comp.metricName.includes('KAST Consistency') ||
                                  comp.metricName.includes('Multi-kill Defense')
                                )
                                .map(component => (
                                  <ComponentEditor 
                                    key={component.id} 
                                    component={component} 
                                    onUpdate={updateComponentWeight}
                                  />
                                ))}
                            </div>
                          </div>
                        ) : (
                          // Regular roles (non-side-specific)
                          Object.values(state.componentWeights)
                            .filter(comp => comp.role === role && comp.component === 'RCS')
                            .map(component => (
                              <ComponentEditor 
                                key={component.id} 
                                component={component} 
                                onUpdate={updateComponentWeight}
                              />
                            ))
                        )}
                      </div>

                      {/* BasicScore Components - Apply to ALL roles */}
                      <div>
                        <h4 className="font-medium text-green-300 mb-4 flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center text-white font-bold text-xs">BS</div>
                          Basic Score (Fundamentals)
                        </h4>
                        <div className="text-xs text-muted-foreground mb-3 p-2 bg-slate-800/30 rounded flex items-center gap-4">
                          <div>
                            <strong>Formula Weight:</strong> {state.formulaWeights.basicScoreWeight.toFixed(2)}
                          </div>
                          <Slider
                            value={[state.formulaWeights.basicScoreWeight]}
                            onValueChange={([value]) => {
                              // Auto-balance: adjust RCS weight to maintain sum = 1.0
                              const newRcsWeight = Math.max(0, Math.min(1, 1 - value));
                              updateFormulaWeights({ 
                                basicScoreWeight: value,
                                rcsWeight: newRcsWeight
                              });
                            }}
                            min={0}
                            max={1}
                            step={0.05}
                            className="w-24"
                          />
                          <span className="text-amber-200 text-xs">
                            (Auto-balanced with RCS: {(1 - state.formulaWeights.basicScoreWeight).toFixed(2)})
                          </span>
                        </div>
                        {Object.values(state.componentWeights)
                          .filter(comp => comp.component === 'BasicScore')
                          .map(component => (
                            <ComponentEditor 
                              key={component.id} 
                              component={component} 
                              onUpdate={updateComponentWeight}
                            />
                          ))}
                      </div>

                      {/* ICF Components - Apply to ALL roles */}
                      <div>
                        <h4 className="font-medium text-purple-300 mb-4 flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-purple-500 flex items-center justify-center text-white font-bold text-xs">ICF</div>
                          Impact Context Factor
                        </h4>
                        <div className="text-xs text-muted-foreground mb-3 p-2 bg-slate-800/30 rounded">
                          <strong>Formula Multiplier:</strong> {state.formulaWeights.icfMultiplier.toFixed(1)} | 
                          <Slider
                            value={[state.formulaWeights.icfMultiplier]}
                            onValueChange={([value]) => updateFormulaWeights({ icfMultiplier: value })}
                            min={0.5}
                            max={2.0}
                            step={0.1}
                            className="inline-block w-20 mx-2"
                          />
                        </div>
                        {Object.values(state.componentWeights)
                          .filter(comp => comp.component === 'ICF')
                          .map(component => (
                            <ComponentEditor 
                              key={component.id} 
                              component={component} 
                              onUpdate={updateComponentWeight}
                            />
                          ))}
                      </div>

                      {/* SC Components - Apply to ALL roles */}
                      <div>
                        <h4 className="font-medium text-orange-300 mb-4 flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center text-white font-bold text-xs">SC</div>
                          Situational Context
                        </h4>
                        <div className="text-xs text-muted-foreground mb-3 p-2 bg-slate-800/30 rounded">
                          <strong>Formula Additive:</strong> {state.formulaWeights.scAdditive.toFixed(2)} | 
                          <Slider
                            value={[state.formulaWeights.scAdditive]}
                            onValueChange={([value]) => updateFormulaWeights({ scAdditive: value })}
                            min={-0.5}
                            max={0.5}
                            step={0.05}
                            className="inline-block w-20 mx-2"
                          />
                        </div>
                        {Object.values(state.componentWeights)
                          .filter(comp => comp.component === 'SC')
                          .map(component => (
                            <ComponentEditor 
                              key={component.id} 
                              component={component} 
                              onUpdate={updateComponentWeight}
                            />
                          ))}
                      </div>

                      {/* OSM Components - Apply to ALL roles */}
                      <div>
                        <h4 className="font-medium text-red-300 mb-4 flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-red-500 flex items-center justify-center text-white font-bold text-xs">OSM</div>
                          Opponent Strength Modifier
                        </h4>
                        <div className="text-xs text-muted-foreground mb-3 p-2 bg-slate-800/30 rounded">
                          <strong>Formula Multiplier:</strong> {state.formulaWeights.osmMultiplier.toFixed(1)} | 
                          <Slider
                            value={[state.formulaWeights.osmMultiplier]}
                            onValueChange={([value]) => updateFormulaWeights({ osmMultiplier: value })}
                            min={0.5}
                            max={2.0}
                            step={0.1}
                            className="inline-block w-20 mx-2"
                          />
                        </div>
                        {Object.values(state.componentWeights)
                          .filter(comp => comp.component === 'OSM')
                          .map(component => (
                            <ComponentEditor 
                              key={component.id} 
                              component={component} 
                              onUpdate={updateComponentWeight}
                            />
                          ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            ))}
          </Tabs>
        </div>

        {/* Live Preview */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                Live PIV Preview
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => getPreviewCalculation()}
                    disabled={isLoading}
                  >
                    Refresh
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => saveAsGlobalDefaults()}
                    disabled={isLoading}
                  >
                    Save as Global Defaults
                  </Button>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-4">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
                  <p className="text-sm text-muted-foreground mt-2">Calculating PIV...</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {previewPlayers && previewPlayers.length > 0 ? (
                    previewPlayers.slice(0, 5).map((player, idx) => (
                      <div key={idx} className="bg-slate-800/20 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium">{player.playerName}</span>
                          <Badge variant="secondary">PIV</Badge>
                        </div>
                        <div className="text-lg font-bold text-blue-400">
                          PIV: {player.finalPIV?.toFixed(3) || '0.000'}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          RCS: {player.components?.rcs?.value?.toFixed(2) || '0.00'} | 
                          Basic: {player.components?.basicScore?.value?.toFixed(2) || '0.00'} | 
                          ICF: {player.components?.icf?.value?.toFixed(2) || '0.00'}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-4 text-muted-foreground">
                      <p>Click "Refresh" to load PIV calculations</p>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}