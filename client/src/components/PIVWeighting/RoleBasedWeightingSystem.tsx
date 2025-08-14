import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Target, Crosshair, Eye, Shield, Wrench, Crown, Calculator, ChevronDown, ChevronRight } from 'lucide-react';
import { usePIVWeightings } from '@/hooks/usePIVWeightings';
import { RoleSpecificWeightingSystem } from './RoleSpecificWeightingSystem';

const roleIcons = {
  AWP: Crosshair,
  Spacetaker: Target,
  Lurker: Eye,
  Anchor: Shield,
  Support: Wrench,
  IGL: Crown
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
    resetToDefaults,
    exportConfiguration,
    importConfiguration
  } = usePIVWeightings();

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const roles = Object.keys(roleIcons) as Array<keyof typeof roleIcons>;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
          PIV Weightings Configuration
        </h1>
        <p className="text-sm text-muted-foreground max-w-xl mx-auto">
          Configure PIV calculations for each role with collapsible sections for efficient editing.
        </p>
      </div>

      {/* Global RCS vs BasicScore Weighting */}
      <RoleSpecificWeightingSystem />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Role-Based Configuration */}
        <div className="lg:col-span-2">
          <Tabs defaultValue="IGL" className="w-full">
            <TabsList className="grid w-full grid-cols-6">
              {roles.map(role => {
                const Icon = roleIcons[role];
                return (
                  <TabsTrigger key={role} value={role} className="flex items-center gap-1 text-xs">
                    <Icon className="h-3 w-3" />
                    <span className="hidden sm:inline">{role}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {roles.map(role => (
              <TabsContent key={role} value={role}>
                <Card className="border-l-4 border-blue-500">
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                      {(() => {
                        const Icon = roleIcons[role];
                        return <Icon className="h-4 w-4 text-blue-500" />;
                      })()}
                      <CardTitle className="text-base">{role} Configuration</CardTitle>
                    </div>
                    <p className="text-xs text-muted-foreground">{roleDescriptions[role]}</p>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {/* RCS Formula Section - Side-specific logic */}
                    {(role === 'IGL' || role === 'AWP') ? (
                      // IGL and AWP have both T-Side and CT-Side
                      <div className="grid grid-cols-2 gap-2">
                        {/* T-Side RCS */}
                        <Collapsible 
                          open={expandedSections[`${role}-t-rcs`]} 
                          onOpenChange={(open) => setExpandedSections(prev => ({...prev, [`${role}-t-rcs`]: open}))}
                        >
                          <CollapsibleTrigger asChild>
                            <Button variant="outline" size="sm" className="w-full justify-between text-xs h-6">
                              T-Side RCS
                              {expandedSections[`${role}-t-rcs`] ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                            </Button>
                          </CollapsibleTrigger>
                          <CollapsibleContent className="space-y-1 mt-1 p-1 border rounded bg-slate-50 dark:bg-slate-800">
                            {state.components?.filter(c => c.role === role && c.type === 'RCS' && c.id.includes('t-side')).map((component) => (
                              <div key={component.id} className="p-1 border rounded text-xs">
                                <div className="font-medium text-xs mb-1">{component.metricName}</div>
                                <div className="grid grid-cols-2 gap-1">
                                  <div>
                                    <Label className="text-xs">Weight</Label>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      value={component.weight}
                                      onChange={(e) => updateComponentWeight(component.id, { weight: parseFloat(e.target.value) || 0 })}
                                      className="h-4 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <Label className="text-xs">Baseline</Label>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      value={component.baseline}
                                      onChange={(e) => updateComponentWeight(component.id, { baseline: parseFloat(e.target.value) || 0 })}
                                      className="h-4 text-xs"
                                    />
                                  </div>
                                </div>
                              </div>
                            )) || <div className="text-xs text-muted-foreground">No T-side components found</div>}
                          </CollapsibleContent>
                        </Collapsible>

                        {/* CT-Side RCS */}
                        <Collapsible 
                          open={expandedSections[`${role}-ct-rcs`]} 
                          onOpenChange={(open) => setExpandedSections(prev => ({...prev, [`${role}-ct-rcs`]: open}))}
                        >
                          <CollapsibleTrigger asChild>
                            <Button variant="outline" size="sm" className="w-full justify-between text-xs h-6">
                              CT-Side RCS
                              {expandedSections[`${role}-ct-rcs`] ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                            </Button>
                          </CollapsibleTrigger>
                          <CollapsibleContent className="space-y-1 mt-1 p-1 border rounded bg-slate-50 dark:bg-slate-800">
                            {state.components?.filter(c => c.role === role && c.type === 'RCS' && c.id.includes('ct-side')).map((component) => (
                              <div key={component.id} className="p-1 border rounded text-xs">
                                <div className="font-medium text-xs mb-1">{component.metricName}</div>
                                <div className="grid grid-cols-2 gap-1">
                                  <div>
                                    <Label className="text-xs">Weight</Label>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      value={component.weight}
                                      onChange={(e) => updateComponentWeight(component.id, { weight: parseFloat(e.target.value) || 0 })}
                                      className="h-4 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <Label className="text-xs">Baseline</Label>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      value={component.baseline}
                                      onChange={(e) => updateComponentWeight(component.id, { baseline: parseFloat(e.target.value) || 0 })}
                                      className="h-4 text-xs"
                                    />
                                  </div>
                                </div>
                              </div>
                            )) || <div className="text-xs text-muted-foreground">No CT-side components found</div>}
                          </CollapsibleContent>
                        </Collapsible>
                      </div>
                    ) : (
                      // Other roles have single-side RCS
                      <Collapsible 
                        open={expandedSections[`${role}-rcs`]} 
                        onOpenChange={(open) => setExpandedSections(prev => ({...prev, [`${role}-rcs`]: open}))}
                      >
                        <CollapsibleTrigger asChild>
                          <Button variant="outline" size="sm" className="w-full justify-between text-xs h-6">
                            {role === 'Spacetaker' || role === 'Lurker' ? 'T-Side' : 'CT-Side'} RCS Formula
                            {expandedSections[`${role}-rcs`] ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                          </Button>
                        </CollapsibleTrigger>
                        <CollapsibleContent className="space-y-1 mt-1 p-1 border rounded bg-slate-50 dark:bg-slate-800">
                          {state.components?.filter(c => c.role === role && c.type === 'RCS').map((component) => (
                            <div key={component.id} className="p-1 border rounded text-xs">
                              <div className="font-medium text-xs mb-1">{component.metricName}</div>
                              <div className="grid grid-cols-2 gap-1">
                                <div>
                                  <Label className="text-xs">Weight</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={component.weight}
                                    onChange={(e) => updateComponentWeight(component.id, { weight: parseFloat(e.target.value) || 0 })}
                                    className="h-4 text-xs"
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs">Baseline</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={component.baseline}
                                    onChange={(e) => updateComponentWeight(component.id, { baseline: parseFloat(e.target.value) || 0 })}
                                    className="h-4 text-xs"
                                  />
                                </div>
                              </div>
                            </div>
                          )) || <div className="text-xs text-muted-foreground">No RCS components found</div>}
                        </CollapsibleContent>
                      </Collapsible>
                    )}

                    {/* Other Formula Components */}
                    {['BasicScore', 'ICF', 'SC', 'OSM'].map((componentType) => {
                      const components = state.components?.filter(c => c.role === role && c.type === componentType) || [];
                      if (!components.length) return null;
                      
                      return (
                        <Collapsible 
                          key={componentType}
                          open={expandedSections[`${role}-${componentType}`]} 
                          onOpenChange={(open) => setExpandedSections(prev => ({...prev, [`${role}-${componentType}`]: open}))}
                        >
                          <CollapsibleTrigger asChild>
                            <Button variant="outline" size="sm" className="w-full justify-between text-xs h-6">
                              {componentType} Formula
                              {expandedSections[`${role}-${componentType}`] ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                            </Button>
                          </CollapsibleTrigger>
                          <CollapsibleContent className="space-y-1 mt-1 p-1 border rounded bg-slate-50 dark:bg-slate-800">
                            {components.map((component) => (
                              <div key={component.id} className="p-1 border rounded text-xs">
                                <div className="font-medium text-xs mb-1">{component.metricName}</div>
                                <div className="grid grid-cols-2 gap-1">
                                  <div>
                                    <Label className="text-xs">Weight</Label>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      value={component.weight}
                                      onChange={(e) => updateComponentWeight(component.id, { weight: parseFloat(e.target.value) || 0 })}
                                      className="h-4 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <Label className="text-xs">Baseline</Label>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      value={component.baseline}
                                      onChange={(e) => updateComponentWeight(component.id, { baseline: parseFloat(e.target.value) || 0 })}
                                      className="h-4 text-xs"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </CollapsibleContent>
                        </Collapsible>
                      );
                    })}
                  </CardContent>
                </Card>
              </TabsContent>
            ))}
          </Tabs>
        </div>

        {/* Preview Panel */}
        <div className="lg:col-span-1">
          <Card className="sticky top-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1">
                <Calculator className="h-3 w-3" />
                Live Preview
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {isLoading ? (
                  <div className="text-xs text-muted-foreground">Loading...</div>
                ) : (
                  previewPlayers?.slice(0, 3).map(player => (
                    <div key={player.id} className="p-2 border rounded text-xs">
                      <div className="font-medium">{player.name}</div>
                      <div className="text-muted-foreground">PIV: {((player.piv || 0) * 100).toFixed(1)}</div>
                    </div>
                  )) || <div className="text-xs text-muted-foreground">No preview available</div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardContent className="p-2">
          <div className="flex gap-2">
            <Button size="sm" onClick={() => resetToDefaults()} className="text-xs">Reset</Button>
            <Button size="sm" variant="outline" onClick={() => exportConfiguration()} className="text-xs">Export</Button>
            <Button size="sm" variant="outline" onClick={() => importConfiguration()} className="text-xs">Import</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}