// PIV Weighting System Page - Comprehensive weighting management interface

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { usePIVWeightings } from '@/hooks/usePIVWeightings';
import { Settings, Download, Upload, RotateCcw, Save, Eye, Calculator, Zap, Shield, Target, Users } from 'lucide-react';
import { PIV_FORMULA_EXPLANATION } from '@shared/pivWeightingCalculations';

export default function PIVWeightingSystemPage() {
  const {
    state,
    previewPlayers,
    isLoading,
    updateFormulaWeights,
    updateComponentWeight,
    applyPreset,
    saveAsPreset,
    deletePreset,
    resetToDefaults,
    getPreviewCalculation,
    exportConfiguration,
    importConfiguration,
    hasUnsavedChanges
  } = usePIVWeightings();

  const [selectedComponent, setSelectedComponent] = useState<string>('');
  const [presetName, setPresetName] = useState('');
  const [presetDescription, setPresetDescription] = useState('');
  const [showPresetDialog, setShowPresetDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [importText, setImportText] = useState('');

  // Auto-refresh preview when weights change
  useEffect(() => {
    const timer = setTimeout(() => {
      getPreviewCalculation(['s1mple', 'ZywOo', 'sh1ro', 'NiKo', 'device']); // Sample top players
    }, 500);
    return () => clearTimeout(timer);
  }, [state, getPreviewCalculation]);

  const componentsByRole = Object.values(state.componentWeights).reduce((acc, comp) => {
    if (comp.component === 'RCS' && comp.role) {
      if (!acc[comp.role]) acc[comp.role] = [];
      acc[comp.role].push(comp);
    }
    return acc;
  }, {} as Record<string, any[]>);

  const componentsByType = Object.values(state.componentWeights).reduce((acc, comp) => {
    if (!acc[comp.component]) acc[comp.component] = [];
    acc[comp.component].push(comp);
    return acc;
  }, {} as Record<string, any[]>);

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'AWP': return <Target className="w-4 h-4" />;
      case 'Spacetaker': return <Zap className="w-4 h-4" />;
      case 'Anchor': return <Shield className="w-4 h-4" />;
      case 'Support': return <Users className="w-4 h-4" />;
      case 'Lurker': return <Eye className="w-4 h-4" />;
      default: return <Calculator className="w-4 h-4" />;
    }
  };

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
    <div className="container mx-auto p-6 max-w-7xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-4xl font-bold mb-2">PIV Weighting System</h1>
          <p className="text-muted-foreground">
            Complete control over Player Impact Value calculations with live preview
          </p>
          {hasUnsavedChanges && (
            <Badge variant="secondary" className="mt-2">
              <Settings className="w-3 h-3 mr-1" />
              Unsaved Changes
            </Badge>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => getPreviewCalculation()}
            disabled={isLoading}
          >
            <Eye className="w-4 h-4 mr-2" />
            Refresh Preview
          </Button>
          
          <Select value={state.activePreset || ''} onValueChange={applyPreset}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Select Preset" />
            </SelectTrigger>
            <SelectContent>
              {state.presets.map(preset => (
                <SelectItem key={preset.id} value={preset.id}>
                  {preset.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Dialog open={showPresetDialog} onOpenChange={setShowPresetDialog}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <Save className="w-4 h-4 mr-2" />
                Save Preset
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Save Current Configuration</DialogTitle>
                <DialogDescription>
                  Save your current PIV weightings as a reusable preset
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="preset-name">Preset Name</Label>
                  <Input
                    id="preset-name"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="e.g., My Custom Config"
                  />
                </div>
                <div>
                  <Label htmlFor="preset-desc">Description</Label>
                  <Input
                    id="preset-desc"
                    value={presetDescription}
                    onChange={(e) => setPresetDescription(e.target.value)}
                    placeholder="Brief description of this configuration"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowPresetDialog(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    if (presetName.trim()) {
                      saveAsPreset(presetName, presetDescription);
                      setPresetName('');
                      setPresetDescription('');
                      setShowPresetDialog(false);
                    }
                  }}
                  disabled={!presetName.trim()}
                >
                  Save Preset
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button variant="outline" onClick={exportConfiguration}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>

          <Dialog open={showImportDialog} onOpenChange={setShowImportDialog}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <Upload className="w-4 h-4 mr-2" />
                Import
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Import Configuration</DialogTitle>
                <DialogDescription>
                  Paste your exported PIV weighting configuration JSON
                </DialogDescription>
              </DialogHeader>
              <textarea
                className="w-full h-64 p-3 border rounded-md font-mono text-sm"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Paste your configuration JSON here..."
              />
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowImportDialog(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    if (importText.trim()) {
                      importConfiguration(importText);
                      setImportText('');
                      setShowImportDialog(false);
                    }
                  }}
                  disabled={!importText.trim()}
                >
                  Import Configuration
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button variant="destructive" onClick={resetToDefaults}>
            <RotateCcw className="w-4 h-4 mr-2" />
            Reset
          </Button>
        </div>
      </div>

      {/* PIV Formula Overview */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="w-5 h-5" />
            PIV Formula Breakdown
          </CardTitle>
          <CardDescription>
            {PIV_FORMULA_EXPLANATION.formula}
          </CardDescription>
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
        {/* Component Configuration */}
        <div className="lg:col-span-2">
          <Tabs defaultValue="rcs" className="w-full">
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="rcs">RCS</TabsTrigger>
              <TabsTrigger value="basic">BasicScore</TabsTrigger>
              <TabsTrigger value="icf">ICF</TabsTrigger>
              <TabsTrigger value="sc">SC</TabsTrigger>
              <TabsTrigger value="osm">OSM</TabsTrigger>
            </TabsList>

            {/* RCS Components by Role */}
            <TabsContent value="rcs">
              <div className="space-y-6">
                {Object.entries(componentsByRole).map(([role, components]) => (
                  <Card key={role}>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        {getRoleIcon(role)}
                        {role} Role Components
                      </CardTitle>
                      <CardDescription>
                        Role-specific performance metrics for {role} players
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {components.map(component => (
                        <div key={component.id} className="border rounded-lg p-4">
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <h4 className="font-medium">{component.metricName}</h4>
                              <p className="text-sm text-muted-foreground">{component.description}</p>
                              <p className="text-xs text-muted-foreground mt-1">
                                Data: {component.csvDataSource} | Formula: {component.calculationFormula}
                              </p>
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
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            {/* Other component tabs */}
            {['basic', 'icf', 'sc', 'osm'].map(tabKey => (
              <TabsContent key={tabKey} value={tabKey}>
                <Card>
                  <CardHeader>
                    <CardTitle className="capitalize">{tabKey} Components</CardTitle>
                    <CardDescription>
                      {PIV_FORMULA_EXPLANATION.components[tabKey.toUpperCase() as keyof typeof PIV_FORMULA_EXPLANATION.components]}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {componentsByType[tabKey.charAt(0).toUpperCase() + tabKey.slice(1) === 'Basic' ? 'BasicScore' : tabKey.charAt(0).toUpperCase() + tabKey.slice(1).toUpperCase()]?.map(component => (
                      <div key={component.id} className="border rounded-lg p-4">
                        <div className="flex items-start justify-between mb-3">
                          <div>
                            <h4 className="font-medium">{component.metricName}</h4>
                            <p className="text-sm text-muted-foreground">{component.description}</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              Data: {component.csvDataSource} | Formula: {component.calculationFormula}
                            </p>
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
                                max={2}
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
                  </CardContent>
                </Card>
              </TabsContent>
            ))}
          </Tabs>
        </div>

        {/* Live Preview Panel */}
        <div>
          <Card className="sticky top-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye className="w-5 h-5" />
                Live PIV Preview
              </CardTitle>
              <CardDescription>
                See how your changes affect top players
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-16 bg-muted animate-pulse rounded" />
                  ))}
                </div>
              ) : (
                <ScrollArea className="h-96">
                  <div className="space-y-3">
                    {previewPlayers.map(player => (
                      <div key={player.playerId} className="border rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium text-sm">{player.playerName}</span>
                          <Badge variant="secondary">
                            {player.finalPIV.toFixed(3)}
                          </Badge>
                        </div>
                        
                        <div className="space-y-1">
                          {Object.entries(player.components).map(([key, data]) => (
                            <div key={key} className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground uppercase">{key}</span>
                              <span>{data.value.toFixed(3)}</span>
                            </div>
                          ))}
                        </div>
                        
                        <div className="mt-2 pt-2 border-t">
                          <p className="text-xs font-mono text-muted-foreground">
                            {player.formula}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
              
              <Alert className="mt-4">
                <AlertDescription className="text-xs">
                  Values update automatically as you adjust weightings. This preview shows how the current configuration affects live PIV calculations.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}