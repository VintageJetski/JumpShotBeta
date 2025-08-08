import React from 'react';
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
  const { state, updateFormulaWeights } = usePIVWeightings();
  const { formulaWeights } = state;

  const handleRoleWeightChange = (role: Role, type: 'rcsWeight' | 'basicScoreWeight', value: number) => {
    if (!formulaWeights.roleSpecificWeights) return;

    const currentRoleWeights = formulaWeights.roleSpecificWeights[role];
    const newValue = value / 100; // Convert from 0-100 to 0-1
    const otherType = type === 'rcsWeight' ? 'basicScoreWeight' : 'rcsWeight';
    const otherValue = 1.0 - newValue; // Auto-balance to sum to 1.0

    updateFormulaWeights({
      ...formulaWeights,
      roleSpecificWeights: {
        ...formulaWeights.roleSpecificWeights,
        [role]: {
          rcsWeight: type === 'rcsWeight' ? newValue : otherValue,
          basicScoreWeight: type === 'basicScoreWeight' ? newValue : otherValue
        }
      }
    });
  };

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
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          👥 Role-Specific RCS vs BasicScore Weighting
        </CardTitle>
        <CardDescription>
          Configure how RCS (Role Contextual Score) and BasicScore are weighted per role.
          Higher RCS weight emphasizes role-specific performance, higher BasicScore weight emphasizes fundamentals.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {(Object.keys(ROLE_DESCRIPTIONS) as Role[]).map((role) => {
          const roleWeights = formulaWeights.roleSpecificWeights![role];
          const rcsPercentage = Math.round(roleWeights.rcsWeight * 100);
          const basicPercentage = Math.round(roleWeights.basicScoreWeight * 100);

          return (
            <div key={role} className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{ROLE_ICONS[role]}</span>
                  <div>
                    <h4 className="font-semibold text-lg">{role}</h4>
                    <p className="text-sm text-muted-foreground">
                      {ROLE_DESCRIPTIONS[role]}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Badge variant="secondary">
                    RCS: {rcsPercentage}%
                  </Badge>
                  <Badge variant="outline">
                    Basic: {basicPercentage}%
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-medium text-purple-700">
                      RCS Weight
                    </label>
                    <span className="text-sm text-muted-foreground">
                      {rcsPercentage}%
                    </span>
                  </div>
                  <Slider
                    value={[rcsPercentage]}
                    onValueChange={([value]) => handleRoleWeightChange(role, 'rcsWeight', value)}
                    max={100}
                    min={0}
                    step={5}
                    className="flex-1"
                  />
                  <p className="text-xs text-muted-foreground">
                    Role-specific performance metrics
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-medium text-blue-700">
                      BasicScore Weight
                    </label>
                    <span className="text-sm text-muted-foreground">
                      {basicPercentage}%
                    </span>
                  </div>
                  <Slider
                    value={[basicPercentage]}
                    onValueChange={([value]) => handleRoleWeightChange(role, 'basicScoreWeight', value)}
                    max={100}
                    min={0}
                    step={5}
                    className="flex-1"
                  />
                  <p className="text-xs text-muted-foreground">
                    Fundamental metrics (K/D, ADR, KAST)
                  </p>
                </div>
              </div>

              {role !== 'IGL' && <Separator />}
            </div>
          );
        })}

        <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
          <h5 className="font-medium text-blue-900 mb-2">💡 Weight Balance System</h5>
          <p className="text-sm text-blue-800">
            RCS and BasicScore weights automatically balance to sum to 100% per role. 
            Adjusting one weight automatically adjusts the other to maintain the total.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}