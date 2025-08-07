import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { WeightingSystemState } from '@/hooks/usePIVWeightings';

interface RoleComponentEditorProps {
  role: string;
  component: 'rcs' | 'basicScore' | 'icf' | 'sc' | 'osm';
  state: WeightingSystemState;
  onUpdateFormula: (updates: any) => void;
  onUpdateComponent: (id: string, updates: any) => void;
}

// Role-specific component configurations
const roleComponentConfig = {
  AWP: {
    rcs: {
      metrics: ['ADR Weight', 'Opening Pick Success', 'Multi-kill Context', 'Trade Support'],
      dataSources: ['player_stats CSV: adr, opening_kills', 'rounds CSV: first_kill_data'],
      formula: 'ADR_normalized × adr_weight + opening_success × opening_weight + multi_context × multi_weight + trade_effectiveness × trade_weight'
    },
    basicScore: {
      metrics: ['ADR Impact', 'KAST Consistency', 'Multi-kill Bonus'],
      dataSources: ['player_stats CSV: adr, kast, multi_kills'],
      formula: 'ADR_impact × 0.4 + KAST × 0.4 + multi_bonus × 0.2'
    },
    icf: {
      metrics: ['Round Importance', 'Clutch Multiplier', 'Site Control Impact'],
      dataSources: ['rounds CSV: round_type, score_diff', 'clutch CSV: clutch_situations'],
      formula: 'base_performance × (round_importance + clutch_mult + site_control)'
    },
    sc: {
      metrics: ['Clutch Performance Bonus', 'High-Impact Round Bonus'],
      dataSources: ['clutch CSV: clutch_wins, clutch_attempts'],
      formula: 'clutch_performance_bonus + high_impact_bonus'
    },
    osm: {
      metrics: ['Opponent Rating Modifier', 'Map Context Modifier'],
      dataSources: ['rounds CSV: opponent_team, map_name'],
      formula: 'base_score × (opponent_modifier × map_modifier)'
    }
  },
  Spacetaker: {
    rcs: {
      metrics: ['Entry Kill Success', 'ADR Impact', 'Trade Death Recovery', 'Multi-kill Context'],
      dataSources: ['player_stats CSV: entry_kills, adr', 'rounds CSV: first_kill_data'],
      formula: 'entry_success × entry_weight + ADR_norm × adr_weight + trade_recovery × trade_weight + multi_context × multi_weight'
    },
    basicScore: {
      metrics: ['Entry Frag Rate', 'ADR Impact', 'Multi-kill Consistency'],
      dataSources: ['player_stats CSV: entry_kills, adr, multi_kills'],
      formula: 'entry_rate × 0.5 + ADR_impact × 0.3 + multi_consistency × 0.2'
    },
    icf: {
      metrics: ['Round Importance', 'Site Take Context', 'Economic Impact'],
      dataSources: ['rounds CSV: round_type, site_control', 'economic data'],
      formula: 'base_performance × (round_importance + site_context + economic_impact)'
    },
    sc: {
      metrics: ['Multi-kill Bonus', 'Entry Trade Bonus'],
      dataSources: ['player_stats CSV: multi_kills', 'rounds CSV: trade_data'],
      formula: 'multi_kill_bonus + entry_trade_bonus'
    },
    osm: {
      metrics: ['Opponent Rating Modifier', 'Site Difficulty Modifier'],
      dataSources: ['rounds CSV: opponent_team, site_contested'],
      formula: 'base_score × (opponent_modifier × site_difficulty)'
    }
  },
  Lurker: {
    rcs: {
      metrics: ['Information Value', 'KAST Consistency', 'Multi-kill Context', 'Trade Effectiveness'],
      dataSources: ['rounds CSV: info_gathering', 'player_stats CSV: kast, multi_kills'],
      formula: 'info_value × info_weight + KAST × kast_weight + multi_context × multi_weight + trade_eff × trade_weight'
    },
    basicScore: {
      metrics: ['Non-Entry Frags', 'KAST Rating', 'Survival Rate'],
      dataSources: ['player_stats CSV: non_entry_kills, kast, survival_rate'],
      formula: 'non_entry_frags × 0.4 + KAST × 0.3 + survival × 0.3'
    },
    icf: {
      metrics: ['Round Importance', 'Flanking Context', 'Information Impact'],
      dataSources: ['rounds CSV: round_type, flank_success', 'info_impact_data'],
      formula: 'base_performance × (round_importance + flank_context + info_impact)'
    },
    sc: {
      metrics: ['Clutch Bonus', 'Information Bonus'],
      dataSources: ['clutch CSV', 'rounds CSV: info_provided'],
      formula: 'clutch_bonus + information_bonus'
    },
    osm: {
      metrics: ['Opponent Rating Modifier', 'Map Control Modifier'],
      dataSources: ['rounds CSV: opponent_team, map_control'],
      formula: 'base_score × (opponent_modifier × map_control_modifier)'
    }
  },
  Anchor: {
    rcs: {
      metrics: ['Utility Usage', 'Site Hold Success', 'KAST Consistency', 'Multi-kill Defense'],
      dataSources: ['player_stats CSV: utility_damage, site_holds, kast'],
      formula: 'utility_eff × util_weight + hold_success × hold_weight + KAST × kast_weight + multi_defense × multi_weight'
    },
    basicScore: {
      metrics: ['Site Defense Rating', 'Utility Impact', 'Trade Support'],
      dataSources: ['player_stats CSV: site_defense, utility_damage, trade_kills'],
      formula: 'defense_rating × 0.4 + utility_impact × 0.3 + trade_support × 0.3'
    },
    icf: {
      metrics: ['Round Importance', 'Site Defense Context', 'Rotation Impact'],
      dataSources: ['rounds CSV: round_type, site_attacked', 'rotation_data'],
      formula: 'base_performance × (round_importance + defense_context + rotation_impact)'
    },
    sc: {
      metrics: ['Multi-kill Defense Bonus', 'Clutch Hold Bonus'],
      dataSources: ['player_stats CSV: multi_kills', 'clutch CSV: defensive_clutches'],
      formula: 'multi_defense_bonus + clutch_hold_bonus'
    },
    osm: {
      metrics: ['Opponent Rating Modifier', 'Site Pressure Modifier'],
      dataSources: ['rounds CSV: opponent_team, site_pressure'],
      formula: 'base_score × (opponent_modifier × pressure_modifier)'
    }
  },
  Support: {
    rcs: {
      metrics: ['Utility Impact', 'Trade Effectiveness', 'Team Support', 'KAST Consistency'],
      dataSources: ['player_stats CSV: utility_damage, trade_kills, kast'],
      formula: 'utility_impact × util_weight + trade_eff × trade_weight + team_support × team_weight + KAST × kast_weight'
    },
    basicScore: {
      metrics: ['Support Rating', 'Utility Value', 'Team Play Impact'],
      dataSources: ['player_stats CSV: support_rating, utility_value, team_impact'],
      formula: 'support_rating × 0.4 + utility_value × 0.3 + team_impact × 0.3'
    },
    icf: {
      metrics: ['Round Importance', 'Support Context', 'Utility Timing'],
      dataSources: ['rounds CSV: round_type, utility_timing', 'support_context_data'],
      formula: 'base_performance × (round_importance + support_context + utility_timing)'
    },
    sc: {
      metrics: ['Team Play Bonus', 'Utility Clutch Bonus'],
      dataSources: ['team_play_data', 'utility_clutch_data'],
      formula: 'team_play_bonus + utility_clutch_bonus'
    },
    osm: {
      metrics: ['Opponent Rating Modifier', 'Team Synergy Modifier'],
      dataSources: ['rounds CSV: opponent_team', 'team_synergy_data'],
      formula: 'base_score × (opponent_modifier × synergy_modifier)'
    }
  },
  IGL: {
    rcs: {
      metrics: ['Calling Impact', 'Strategic Value', 'KAST Consistency', 'Leadership Bonus'],
      dataSources: ['rounds CSV: tactical_calls', 'player_stats CSV: kast', 'leadership_data'],
      formula: 'calling_impact × call_weight + strategic_value × strat_weight + KAST × kast_weight + leadership × lead_weight'
    },
    basicScore: {
      metrics: ['Leadership Rating', 'Tactical Impact', 'Individual Performance'],
      dataSources: ['leadership_rating', 'tactical_impact_data', 'player_stats CSV'],
      formula: 'leadership × 0.4 + tactical_impact × 0.3 + individual_perf × 0.3'
    },
    icf: {
      metrics: ['Round Importance', 'Tactical Context', 'Call Quality'],
      dataSources: ['rounds CSV: round_type, tactical_calls', 'call_quality_data'],
      formula: 'base_performance × (round_importance + tactical_context + call_quality)'
    },
    sc: {
      metrics: ['Leadership Bonus', 'Clutch Calling Bonus'],
      dataSources: ['leadership_bonus_data', 'clutch_calling_data'],
      formula: 'leadership_bonus + clutch_calling_bonus'
    },
    osm: {
      metrics: ['Opponent Rating Modifier', 'Tactical Complexity Modifier'],
      dataSources: ['rounds CSV: opponent_team', 'tactical_complexity_data'],
      formula: 'base_score × (opponent_modifier × complexity_modifier)'
    }
  }
} as const;

export function RoleComponentEditor({ role, component, state, onUpdateFormula, onUpdateComponent }: RoleComponentEditorProps) {
  const config = roleComponentConfig[role as keyof typeof roleComponentConfig]?.[component];
  
  if (!config) {
    return (
      <div className="text-center py-4 text-muted-foreground">
        Configuration not available for {role} - {component}
      </div>
    );
  }

  const getComponentValues = () => {
    switch (component) {
      case 'rcs':
        return {
          weight: state.formulaWeights.rcsWeight,
          baseline: 1.0
        };
      case 'basicScore':
        return {
          weight: state.formulaWeights.basicScoreWeight,
          baseline: 1.0
        };
      case 'icf':
        return {
          weight: state.formulaWeights.icfMultiplier,
          baseline: 1.0
        };
      case 'sc':
        return {
          weight: state.formulaWeights.scAdditive,
          baseline: 0.0
        };
      case 'osm':
        return {
          weight: state.formulaWeights.osmMultiplier,
          baseline: 1.0
        };
      default:
        return { weight: 0.5, baseline: 1.0 };
    }
  };

  const handleWeightChange = (value: number[]) => {
    const newValue = value[0];
    
    switch (component) {
      case 'rcs':
        onUpdateFormula({ rcsWeight: newValue });
        break;
      case 'basicScore':
        onUpdateFormula({ basicScoreWeight: newValue });
        break;
      case 'icf':
        onUpdateFormula({ icfMultiplier: newValue });
        break;
      case 'sc':
        onUpdateFormula({ scAdditive: newValue });
        break;
      case 'osm':
        onUpdateFormula({ osmMultiplier: newValue });
        break;
    }
  };

  const values = getComponentValues();
  const isMultiplier = component === 'icf' || component === 'osm';
  const isAdditive = component === 'sc';

  // Get role-specific components from state
  const roleComponents = Object.values(state.componentWeights).filter(comp => 
    comp.role === role && comp.component === component.toUpperCase()
  );

  return (
    <div className="space-y-6">
      {/* Main Formula Weight Control */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Label className="font-medium">
            {role} {component.toUpperCase()} Weight
          </Label>
          <Badge variant="secondary" className="text-xs">
            Current: {values.weight.toFixed(3)}
          </Badge>
        </div>
        
        <div className="space-y-2">
          <Slider
            value={[values.weight]}
            onValueChange={handleWeightChange}
            min={isAdditive ? -0.5 : 0}
            max={isMultiplier ? 2.0 : 1.0}
            step={0.001}
            className="flex-1"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{isAdditive ? '-0.5' : '0'}</span>
            <span>Baseline: {values.baseline}</span>
            <span>{isMultiplier ? '2.0' : '1.0'}</span>
          </div>
        </div>

        <Input
          type="number"
          value={values.weight}
          onChange={(e) => handleWeightChange([parseFloat(e.target.value) || 0])}
          className="w-32"
          step={0.001}
          min={isAdditive ? -0.5 : 0}
          max={isMultiplier ? 2.0 : 1.0}
        />
      </div>

      {/* Individual Component Controls */}
      <div className="space-y-4">
        <h5 className="font-medium text-blue-300">Individual Component Weights</h5>
        {roleComponents.map(comp => (
          <Card key={comp.id} className="bg-slate-900/20 border-slate-600">
            <CardContent className="pt-4">
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h6 className="font-medium">{comp.metricName}</h6>
                    <p className="text-sm text-muted-foreground">{comp.description}</p>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {comp.weight.toFixed(3)}
                  </Badge>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs">Weight</Label>
                    <div className="flex items-center space-x-2">
                      <Slider
                        value={[comp.weight]}
                        onValueChange={([value]) => 
                          onUpdateComponent(comp.id, { weight: value })
                        }
                        min={0}
                        max={1}
                        step={0.05}
                        className="flex-1"
                      />
                      <span className="w-12 text-xs">{comp.weight.toFixed(2)}</span>
                    </div>
                  </div>
                  
                  <div>
                    <Label className="text-xs">Baseline</Label>
                    <Input
                      type="number"
                      value={comp.baseline}
                      onChange={(e) => 
                        onUpdateComponent(comp.id, { baseline: parseFloat(e.target.value) || 0 })
                      }
                      step={0.1}
                      className="text-xs h-8"
                    />
                  </div>
                </div>
                
                <div className="text-xs text-muted-foreground">
                  <strong>Data:</strong> {comp.csvDataSource} | 
                  <strong> Formula:</strong> {comp.calculationFormula}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}