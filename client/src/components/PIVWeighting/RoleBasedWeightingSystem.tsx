import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown, ChevronRight, Target, Crosshair, Eye, Shield, Wrench, User } from 'lucide-react';
import { usePIVWeightings } from '@/hooks/usePIVWeightings';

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

const algorithmComponents = [
  {
    key: 'rcs' as const,
    name: 'RCS (Role-Contextual Score)',
    description: 'Core performance metrics weighted by role requirements'
  },
  {
    key: 'basicScore' as const,
    name: 'Basic Score',
    description: 'Fundamental performance indicators (ADR, KAST, Multi-kills)'
  },
  {
    key: 'icf' as const,
    name: 'ICF (Impact Context Factor)',
    description: 'Situational multipliers for round importance and context'
  },
  {
    key: 'sc' as const,
    name: 'SC (Situational Coefficient)',
    description: 'Additive bonuses for clutch performance and critical moments'
  },
  {
    key: 'osm' as const,
    name: 'OSM (Opponent Strength Modifier)',
    description: 'Adjustments based on opponent quality and map context'
  }
];

export function RoleBasedWeightingSystem() {
  const { state, updateFormulaWeights, applyPreset } = usePIVWeightings();
  const [expandedRoles, setExpandedRoles] = useState<Record<string, boolean>>({});
  const [expandedComponents, setExpandedComponents] = useState<Record<string, boolean>>({});

  const toggleRole = (role: string) => {
    setExpandedRoles(prev => ({ ...prev, [role]: !prev[role] }));
  };

  const toggleComponent = (roleComponent: string) => {
    setExpandedComponents(prev => ({ ...prev, [roleComponent]: !prev[roleComponent] }));
  };

  const roles = Object.keys(roleIcons) as Array<keyof typeof roleIcons>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center space-y-4">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
          Role-Based PIV Algorithm Configuration
        </h1>
        <p className="text-muted-foreground max-w-2xl mx-auto">
          Configure PIV calculations for each role individually. Each role has its own algorithmic 
          components that can be fine-tuned based on tactical requirements.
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
          <div className="mt-4 text-xs text-muted-foreground">
            <strong>Data Sources:</strong> Player stats from IEM Katowice 2025 CSV • 
            Round data from rounds CSV (future: dynamic database detection) • 
            Clutch situations from clutch CSV
          </div>
        </CardContent>
      </Card>

      {/* Role-Based Configuration */}
      <div className="space-y-4">
        {roles.map(role => {
          const Icon = roleIcons[role];
          const isRoleExpanded = expandedRoles[role];

          return (
            <Card key={role} className="bg-gradient-to-r from-slate-900/50 to-slate-800/30 border-slate-700">
              <Collapsible open={isRoleExpanded}>
                <CollapsibleTrigger asChild>
                  <CardHeader 
                    className="cursor-pointer hover:bg-slate-800/30 transition-colors"
                    onClick={() => toggleRole(role)}
                  >
                    <CardTitle className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Icon className="h-6 w-6 text-blue-400" />
                        <div>
                          <span className="text-xl">{role}</span>
                          <Badge variant="secondary" className="ml-3 text-xs">
                            {roleDescriptions[role]}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {algorithmComponents.length} Components
                        </Badge>
                        {isRoleExpanded ? 
                          <ChevronDown className="h-4 w-4" /> : 
                          <ChevronRight className="h-4 w-4" />
                        }
                      </div>
                    </CardTitle>
                  </CardHeader>
                </CollapsibleTrigger>
                
                <CollapsibleContent>
                  <CardContent className="pt-0">
                    <div className="space-y-4">
                      {algorithmComponents.map(component => {
                        const componentKey = `${role}-${component.key}`;
                        const isComponentExpanded = expandedComponents[componentKey];

                        return (
                          <Card key={componentKey} className="bg-slate-800/20 border-slate-600">
                            <Collapsible open={isComponentExpanded}>
                              <CollapsibleTrigger asChild>
                                <CardHeader 
                                  className="cursor-pointer hover:bg-slate-700/20 transition-colors py-3"
                                  onClick={() => toggleComponent(componentKey)}
                                >
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <h4 className="font-medium text-blue-300">{component.name}</h4>
                                      <p className="text-sm text-muted-foreground mt-1">
                                        {component.description}
                                      </p>
                                    </div>
                                    {isComponentExpanded ? 
                                      <ChevronDown className="h-4 w-4" /> : 
                                      <ChevronRight className="h-4 w-4" />
                                    }
                                  </div>
                                </CardHeader>
                              </CollapsibleTrigger>
                              
                              <CollapsibleContent>
                                <CardContent className="pt-0">
                                  <div className="text-center text-muted-foreground py-4">
                                    {component.name} configuration for {role} role
                                    <br />
                                    <span className="text-sm">
                                      Individual component configuration coming soon
                                    </span>
                                  </div>
                                </CardContent>
                              </CollapsibleContent>
                            </Collapsible>
                          </Card>
                        );
                      })}
                    </div>
                  </CardContent>
                </CollapsibleContent>
              </Collapsible>
            </Card>
          );
        })}
      </div>

      {/* Data Source Information */}
      <Card className="bg-gradient-to-r from-amber-500/5 to-orange-500/5 border-amber-500/20">
        <CardHeader>
          <CardTitle className="text-amber-400">Data Source Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <strong className="text-amber-300">Player Stats:</strong>
              <p className="text-muted-foreground mt-1">
                Currently: IEM Katowice 2025 CSV
                <br />
                Future: External database integration ready
              </p>
            </div>
            <div>
              <strong className="text-amber-300">Round Data:</strong>
              <p className="text-muted-foreground mt-1">
                Currently: rounds CSV
                <br />
                Future: Dynamic database detection
              </p>
            </div>
            <div>
              <strong className="text-amber-300">Clutch Data:</strong>
              <p className="text-muted-foreground mt-1">
                Currently: clutch CSV
                <br />
                Future: Real-time clutch analysis
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}