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
import { PIV_FORMULA_EXPLANATION } from '@shared/pivWeightingCalculations';

const roleIcons = {
  AWP: Crosshair,
  Spacetaker: Target,
  Lurker: Eye,
  Anchor: Shield,
  Support: Wrench,
  IGL: User
} as const;

const roleDescriptions = {
  AWP: 'Primary sniper role focusing on opening picks and long-range duels',
  Spacetaker: 'Entry fragger creating space and initiating site takes',
  Lurker: 'Information gatherer and flanking specialist',
  Anchor: 'Site defender and rotation specialist',
  Support: 'Utility specialist and trade fragger',
  IGL: 'In-game leader with tactical calling responsibilities'
} as const;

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
    importConfiguration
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
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center space-y-4">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
          Role-Based PIV Algorithm Configuration
        </h1>
        <p className="text-muted-foreground max-w-2xl mx-auto">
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

      {/* PIV Formula Overview */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="w-5 h-5" />
            PIV Formula Breakdown
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
            {Object.entries(PIV_FORMULA_EXPLANATION.components).map(([key, description]) => (
              <div key={key} className="text-center">
                <div className={`w-12 h-12 rounded-full ${getComponentTypeColor(key)} mx-auto mb-2 flex items-center justify-center text-white font-bold`}>
                  {key}
                </div>
                <p className="text-sm font-medium">{key}</p>
                <p className="text-xs text-muted-foreground">{description}</p>
              </div>
            ))}
          </div>

          {/* Formula Weight Controls */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div>
              <Label>RCS Weight</Label>
              <div className="flex items-center space-x-2">
                <Slider
                  value={[state.formulaWeights.rcsWeight]}
                  onValueChange={([value]) => updateFormulaWeights({ rcsWeight: value })}
                  min={0}
                  max={1}
                  step={0.05}
                  className="flex-1"
                />
                <span className="w-12 text-sm">{state.formulaWeights.rcsWeight.toFixed(2)}</span>
              </div>
            </div>

            <div>
              <Label>BasicScore Weight</Label>
              <div className="flex items-center space-x-2">
                <Slider
                  value={[state.formulaWeights.basicScoreWeight]}
                  onValueChange={([value]) => updateFormulaWeights({ basicScoreWeight: value })}
                  min={0}
                  max={1}
                  step={0.05}
                  className="flex-1"
                />
                <span className="w-12 text-sm">{state.formulaWeights.basicScoreWeight.toFixed(2)}</span>
              </div>
            </div>

            <div>
              <Label>ICF Multiplier</Label>
              <div className="flex items-center space-x-2">
                <Slider
                  value={[state.formulaWeights.icfMultiplier]}
                  onValueChange={([value]) => updateFormulaWeights({ icfMultiplier: value })}
                  min={0.5}
                  max={2}
                  step={0.1}
                  className="flex-1"
                />
                <span className="w-12 text-sm">{state.formulaWeights.icfMultiplier.toFixed(1)}</span>
              </div>
            </div>

            <div>
              <Label>SC Additive</Label>
              <div className="flex items-center space-x-2">
                <Slider
                  value={[state.formulaWeights.scAdditive]}
                  onValueChange={([value]) => updateFormulaWeights({ scAdditive: value })}
                  min={-0.5}
                  max={0.5}
                  step={0.05}
                  className="flex-1"
                />
                <span className="w-12 text-sm">{state.formulaWeights.scAdditive.toFixed(2)}</span>
              </div>
            </div>

            <div>
              <Label>OSM Multiplier</Label>
              <div className="flex items-center space-x-2">
                <Slider
                  value={[state.formulaWeights.osmMultiplier]}
                  onValueChange={([value]) => updateFormulaWeights({ osmMultiplier: value })}
                  min={0.5}
                  max={2}
                  step={0.1}
                  className="flex-1"
                />
                <span className="w-12 text-sm">{state.formulaWeights.osmMultiplier.toFixed(1)}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Role-Based Configuration */}
        <div className="lg:col-span-2">
          <Tabs defaultValue="AWP" className="w-full">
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
                    <div className="space-y-6">
                      {/* RCS Components for this role */}
                      <div>
                        <h4 className="font-medium text-blue-300 mb-4">RCS (Role-Contextual Score)</h4>
                        {Object.values(state.componentWeights)
                          .filter(comp => comp.role === role && comp.component === 'RCS')
                          .map(component => (
                            <div key={component.id} className="border rounded-lg p-4 mb-3">
                              <div className="flex items-start justify-between mb-3">
                                <div>
                                  <h5 className="font-medium">{component.metricName}</h5>
                                  <p className="text-sm text-muted-foreground">{component.description}</p>
                                  <div className="text-xs text-muted-foreground mt-2">
                                    <strong>Data:</strong> {component.csvDataSource}
                                  </div>
                                </div>
                              </div>
                              
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <Label>Weight</Label>
                                  <div className="flex items-center space-x-2">
                                    <Slider
                                      value={[component.weight]}
                                      onValueChange={([value]) => 
                                        updateComponentWeight(component.id, { weight: value })
                                      }
                                      min={0}
                                      max={1}
                                      step={0.05}
                                      className="flex-1"
                                    />
                                    <span className="w-12 text-sm">{component.weight.toFixed(2)}</span>
                                  </div>
                                </div>
                                
                                <div>
                                  <Label>Baseline</Label>
                                  <Input
                                    type="number"
                                    value={component.baseline}
                                    onChange={(e) => 
                                      updateComponentWeight(component.id, { baseline: parseFloat(e.target.value) || 0 })
                                    }
                                    step={0.1}
                                    className="text-sm"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>

                      {/* BasicScore Components */}
                      <div>
                        <h4 className="font-medium text-green-300 mb-4">Basic Score</h4>
                        {Object.values(state.componentWeights)
                          .filter(comp => comp.role === role && comp.component === 'BasicScore')
                          .map(component => (
                            <div key={component.id} className="border rounded-lg p-4 mb-3">
                              <div className="flex items-start justify-between mb-3">
                                <div>
                                  <h5 className="font-medium">{component.metricName}</h5>
                                  <p className="text-sm text-muted-foreground">{component.description}</p>
                                  <div className="text-xs text-muted-foreground mt-2">
                                    <strong>Data Source:</strong> {component.csvDataSource}
                                    <br />
                                    <strong>Formula:</strong> {component.calculationFormula}
                                  </div>
                                </div>
                              </div>
                              
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <Label>Weight</Label>
                                  <div className="flex items-center space-x-2">
                                    <Slider
                                      value={[component.weight]}
                                      onValueChange={([value]) => 
                                        updateComponentWeight(component.id, { weight: value })
                                      }
                                      min={0}
                                      max={1}
                                      step={0.05}
                                      className="flex-1"
                                    />
                                    <span className="w-12 text-sm">{component.weight.toFixed(2)}</span>
                                  </div>
                                </div>
                                
                                <div>
                                  <Label>Data Source</Label>
                                  <Select value={component.csvDataSource || ''} onValueChange={(value) => 
                                    updateComponentWeight(component.id, { csvDataSource: value })
                                  }>
                                    <SelectTrigger className="text-sm">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="player_stats CSV: adr, kast">player_stats CSV: adr, kast</SelectItem>
                                      <SelectItem value="rounds CSV: performance_data">rounds CSV: performance_data</SelectItem>
                                      <SelectItem value="clutch CSV: clutch_performance">clutch CSV: clutch_performance</SelectItem>
                                      <SelectItem value="database: player_metrics">database: player_metrics (future)</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                            </div>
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
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => getPreviewCalculation()}
                  disabled={isLoading}
                >
                  Refresh
                </Button>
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
                  {previewPlayers.slice(0, 5).map((player, idx) => (
                    <div key={idx} className="bg-slate-800/20 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium">{player.playerName}</span>
                        <Badge variant="secondary">{player.role}</Badge>
                      </div>
                      <div className="text-lg font-bold text-blue-400">
                        PIV: {player.finalPIV?.toFixed(3) || '0.000'}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        RCS: {player.rcs?.toFixed(2)} | Basic: {player.basicScore?.toFixed(2)} | 
                        ICF: {player.icf?.toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}