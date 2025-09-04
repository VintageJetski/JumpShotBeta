import React, { useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { usePIVWeightings } from '@/hooks/usePIVWeightings';

const ROLE_DESCRIPTIONS = {
  AWP: 'Sniper role - High RCS weight emphasizes precise picks and first kill success',
  Spacetaker: 'Entry fragger - Balanced weight for aggressive play and fundamentals',
  Lurker: 'Flanking specialist - Higher BasicScore weight for consistent impact',
  Support: 'Team enabler - High BasicScore weight for utility and fundamentals',
  Anchor: 'Site defender - Balanced weight for holding and fragging',
  IGL: 'Team leader - Very high BasicScore weight for fundamentals and calls'
} as const;

const ROLE_ICONS = {
  AWP: '🎯',
  Spacetaker: '⚡',
  Lurker: '👤',
  Support: '🛡️',
  Anchor: '🏰',
  IGL: '👑'
} as const;

type Role = keyof typeof ROLE_DESCRIPTIONS;

export function RoleSpecificWeightingSystem() {
  const { state, updateFormulaWeights, isEditing } = usePIVWeightings();
  const { formulaWeights } = state;

  const handleRoleWeightChange = useCallback((role: Role, type: 'rcsWeight' | 'basicScoreWeight', value: number) => {
    if (!formulaWeights.roleSpecificWeights) return;

    const currentRoleWeights = formulaWeights.roleSpecificWeights[role];
    const newValue = value / 100; // Convert from 0-100 to 0-1
    
    // Prevent feedback loop: only update if value actually changed
    const currentValue = currentRoleWeights[type];
    if (Math.abs(currentValue - newValue) < 0.01) return;
    
    const otherType = type === 'rcsWeight' ? 'basicScoreWeight' : 'rcsWeight';
    const otherValue = 1.0 - newValue; // Auto-balance to sum to 1.0

    const newWeights = {
      ...formulaWeights,
      roleSpecificWeights: {
        ...formulaWeights.roleSpecificWeights,
        [role]: {
          rcsWeight: type === 'rcsWeight' ? newValue : otherValue,
          basicScoreWeight: type === 'basicScoreWeight' ? newValue : otherValue
        }
      }
    };
    
    updateFormulaWeights(newWeights);
  }, [formulaWeights, updateFormulaWeights]);

  if (!formulaWeights.roleSpecificWeights) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Role-Specific Weighting</CardTitle>
          <CardDescription>
            Role-specific weights not configured. Using legacy global weights.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">
          Role-Specific RCS vs BasicScore Weighting
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {(Object.keys(ROLE_DESCRIPTIONS) as Role[]).map((role) => {
          const roleWeights = formulaWeights.roleSpecificWeights![role];
          const rcsPercentage = Math.round(roleWeights.rcsWeight * 100);
          const basicPercentage = Math.round(roleWeights.basicScoreWeight * 100);
          

          return (
            <div key={role} className="border border-slate-600 rounded p-2 mb-2">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <h4 className="font-medium text-sm">{role}</h4>
                  <Badge variant="outline" className="text-xs">RCS: {rcsPercentage}%</Badge>
                  <Badge variant="secondary" className="text-xs">Basic: {basicPercentage}%</Badge>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-purple-700">RCS Weight</label>
                  <div className="flex items-center space-x-2">
                    <Slider
                      value={[rcsPercentage]}
                      onValueChange={([value]) => handleRoleWeightChange(role, 'rcsWeight', value)}
                      max={100}
                      min={0}
                      step={5}
                      className="flex-1"
                      disabled={!isEditing}
                    />
                    <span className="w-10 text-xs">{rcsPercentage}%</span>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-blue-700">BasicScore Weight</label>
                  <div className="flex items-center space-x-2">
                    <Slider
                      value={[basicPercentage]}
                      onValueChange={([value]) => handleRoleWeightChange(role, 'basicScoreWeight', value)}
                      max={100}
                      min={0}
                      step={5}
                      className="flex-1"
                      disabled={!isEditing}
                    />
                    <span className="w-10 text-xs">{basicPercentage}%</span>
                  </div>
                </div>
              </div>

              {role !== 'IGL' && <Separator />}
            </div>
          );
        })}

        <div className="mt-3 p-2 bg-slate-800/30 rounded text-xs text-muted-foreground">
          Auto-balanced: RCS and BasicScore weights sum to 100% per role
        </div>
      </CardContent>
    </Card>
  );
}