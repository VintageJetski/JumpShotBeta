import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { 
  Settings, 
  Users, 
  TrendingUp, 
  DollarSign, 
  Shield, 
  Network,
  RefreshCw,
  Save,
  RotateCcw,
  Calculator,
  AlertTriangle,
  CheckCircle
} from 'lucide-react';

interface TIRWeightings {
  // Step 1: Base TIR Components
  individualPIVWeight: number;
  
  // Synergy Multiplier Components
  tradeNetworkWeight: number;
  utilityCoordinationWeight: number;
  roleBalanceWeight: number;
  closerIndexWeight: number;
  
  // Step 2: Economic Modifiers
  economicModifierEnabled: boolean;
  economicBaseMultiplier: number;
  economicEfficiencyMultiplier: number;
  pistolRoundWeight: number;
  buyRoundWeight: number;
  
  // Step 3: Anti-Synergy Penalties
  antiSynergyEnabled: boolean;
  noIGLPenalty: number;
  missingAWPPenalty: number;
  missingAnchorPenalty: number;
  missingSpacetakerPenalty: number;
  
  // Role Synergy Coefficients
  roleSynergyEnabled: boolean;
  spacetakerSupportSynergy: number;
  awpSpacetakerSynergy: number;
  anchorIGLSynergy: number;
  iglSupportSynergy: number;
  supportSpacetakerSynergy: number;
  
  // TIR Scale
  finalTIRScaleDivisor: number;
  tirScaleMultiplier: number;
}

export default function TIRWeightingSystemPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [localWeightings, setLocalWeightings] = useState<TIRWeightings | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // Fetch current TIR weightings
  const { data: currentWeightings, isLoading, isError, error } = useQuery({
    queryKey: ['/api/tir-weightings'],
    staleTime: 30000,
    retry: 1,
  });

  // Update weightings mutation
  const updateWeightingsMutation = useMutation({
    mutationFn: async (weightings: TIRWeightings) => {
      return apiRequest('PUT', '/api/tir-weightings', weightings);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/teams'] });
      queryClient.invalidateQueries({ queryKey: ['/api/enhanced/teams'] });
      toast({
        title: 'TIR Weightings Updated',
        description: 'Team Impact Ratings have been recalculated across the entire site',
      });
      setHasChanges(false);
    },
    onError: (error) => {
      toast({
        title: 'Update Failed',
        description: 'Failed to update TIR weightings. Please try again.',
        variant: 'destructive',
      });
      console.error('TIR weightings update error:', error);
    },
  });

  // Reset to defaults mutation
  const resetMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/tir-weightings/reset');
      return await response.json();
    },
    onSuccess: (data) => {
      setLocalWeightings(data as TIRWeightings);
      setHasChanges(false);
      queryClient.invalidateQueries({ queryKey: ['/api/teams'] });
      queryClient.invalidateQueries({ queryKey: ['/api/enhanced/teams'] });
      toast({
        title: 'TIR Weightings Reset',
        description: 'All weightings have been reset to default values',
      });
    },
  });

  // Initialize local state when data loads
  useEffect(() => {
    if (currentWeightings && !localWeightings) {
      setLocalWeightings(currentWeightings as TIRWeightings);
    }
  }, [currentWeightings, localWeightings]);

  // Update local weightings
  const updateLocalWeighting = (key: keyof TIRWeightings, value: number | boolean) => {
    if (!localWeightings) return;
    
    const updated = { ...localWeightings, [key]: value };
    setLocalWeightings(updated);
    setHasChanges(true);
  };

  // Calculate total synergy multiplier weight (should sum to 100%)
  const totalSynergyWeight = localWeightings ? 
    localWeightings.tradeNetworkWeight + 
    localWeightings.utilityCoordinationWeight + 
    localWeightings.roleBalanceWeight +
    localWeightings.closerIndexWeight : 0;

  const isValidWeighting = totalSynergyWeight === 100;

  if (isError) {
    return (
      <div className="container mx-auto p-8 max-w-6xl">
        <div className="flex flex-col items-center justify-center h-64">
          <AlertTriangle className="w-16 h-16 text-red-400 mb-4" />
          <h2 className="text-xl font-semibold mb-2 text-red-400">Failed to Load TIR Weightings</h2>
          <p className="text-gray-400 mb-4">Unable to fetch TIR weighting configuration.</p>
          <Button 
            onClick={() => window.location.reload()}
            className="bg-purple-600 hover:bg-purple-700"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (isLoading || !localWeightings) {
    return (
      <div className="container mx-auto p-8 max-w-6xl">
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="w-8 h-8 animate-spin text-purple-400" />
          <span className="ml-2 text-lg">Loading TIR Weighting System...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-8 max-w-6xl">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-4 bg-gradient-to-r from-purple-400 to-blue-500 bg-clip-text text-transparent">
          TIR Weighting System
        </h1>
        <p className="text-lg text-blue-100/80 mb-6">
          Dynamic Team Impact Rating formula editor - changes apply site-wide instantly
        </p>
        <div className="flex gap-4 items-center">
          <Badge variant={hasChanges ? "destructive" : "outline"} className="border-purple-500/50">
            <Settings className="w-4 h-4 mr-1" />
            {hasChanges ? 'Unsaved Changes' : 'Up to Date'}
          </Badge>
          <Badge variant={isValidWeighting ? "default" : "destructive"}>
            <Calculator className="w-4 h-4 mr-1" />
            Synergy Weight Total: {totalSynergyWeight}%
            {!isValidWeighting && <AlertTriangle className="w-4 h-4 ml-1" />}
          </Badge>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-4 mb-8">
        <Button 
          onClick={() => updateWeightingsMutation.mutate(localWeightings)}
          disabled={!hasChanges || !isValidWeighting || updateWeightingsMutation.isPending}
          className="bg-purple-600 hover:bg-purple-700"
        >
          <Save className="w-4 h-4 mr-2" />
          {updateWeightingsMutation.isPending ? 'Applying...' : 'Apply Changes'}
        </Button>
        <Button 
          variant="outline" 
          onClick={() => resetMutation.mutate()}
          disabled={resetMutation.isPending}
        >
          <RotateCcw className="w-4 h-4 mr-2" />
          Reset to Defaults
        </Button>
      </div>

      {/* Validation Warning */}
      {!isValidWeighting && (
        <Card className="mb-6 border-red-500/50 bg-red-900/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-400" />
              <span className="text-red-300 font-semibold">
                Synergy multiplier weights must total exactly 100% (currently {totalSynergyWeight}%)
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Step 1: Base TIR Components */}
        <Card className="glassmorphism border-2 border-purple-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="w-5 h-5 text-purple-400" />
              Step 1: Base TIR Components
            </CardTitle>
            <CardDescription>
              Individual components that form the foundation TIR calculation (must total 100%)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Individual PIV Weight */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label htmlFor="pivWeight">Individual PIV Aggregation</Label>
                <Badge variant="outline">{localWeightings.individualPIVWeight}%</Badge>
              </div>
              <Slider
                id="pivWeight"
                min={0}
                max={100}
                step={1}
                value={[localWeightings.individualPIVWeight]}
                onValueChange={([value]) => updateLocalWeighting('individualPIVWeight', value)}
                className="w-full"
              />
              <p className="text-xs text-blue-100/60">Sum of all 5 player PIV scores</p>
            </div>

            {/* Trade Network Weight */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label htmlFor="tradeWeight">Trade Network Synergy</Label>
                <Badge variant="outline">{localWeightings.tradeNetworkWeight}%</Badge>
              </div>
              <Slider
                id="tradeWeight"
                min={0}
                max={100}
                step={1}
                value={[localWeightings.tradeNetworkWeight]}
                onValueChange={([value]) => updateLocalWeighting('tradeNetworkWeight', value)}
                className="w-full"
              />
              <p className="text-xs text-blue-100/60">Team trade kill efficiency</p>
            </div>

            {/* Utility Coordination Weight */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label htmlFor="utilityWeight">Utility Coordination</Label>
                <Badge variant="outline">{localWeightings.utilityCoordinationWeight}%</Badge>
              </div>
              <Slider
                id="utilityWeight"
                min={0}
                max={100}
                step={1}
                value={[localWeightings.utilityCoordinationWeight]}
                onValueChange={([value]) => updateLocalWeighting('utilityCoordinationWeight', value)}
                className="w-full"
              />
              <p className="text-xs text-blue-100/60">Assisted flash coordination rate</p>
            </div>

            {/* Role Balance Weight */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label htmlFor="roleWeight">Role Balance</Label>
                <Badge variant="outline">{localWeightings.roleBalanceWeight}%</Badge>
              </div>
              <Slider
                id="roleWeight"
                min={0}
                max={100}
                step={1}
                value={[localWeightings.roleBalanceWeight]}
                onValueChange={([value]) => updateLocalWeighting('roleBalanceWeight', value)}
                className="w-full"
              />
              <p className="text-xs text-blue-100/60">Optimal role distribution quality</p>
            </div>

            {/* Closer Index Weight */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label htmlFor="closerWeight">Closer Index</Label>
                <Badge variant="outline">{localWeightings.closerIndexWeight}%</Badge>
              </div>
              <Slider
                id="closerWeight"
                min={0}
                max={100}
                step={1}
                value={[localWeightings.closerIndexWeight]}
                onValueChange={([value]) => updateLocalWeighting('closerIndexWeight', value)}
                className="w-full"
              />
              <p className="text-xs text-blue-100/60">1v1 clutch win rate (ability to close rounds)</p>
            </div>
          </CardContent>
        </Card>

        {/* Step 2: Economic Performance */}
        <Card className="glassmorphism border-2 border-yellow-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-yellow-400" />
              Step 2: Economic Performance
            </CardTitle>
            <CardDescription>
              Economic efficiency modifiers applied to Base TIR
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Enable/Disable Economic Modifier */}
            <div className="flex items-center justify-between">
              <Label htmlFor="economicEnabled">Enable Economic Modifier</Label>
              <Switch
                id="economicEnabled"
                checked={localWeightings.economicModifierEnabled}
                onCheckedChange={(checked) => updateLocalWeighting('economicModifierEnabled', checked)}
              />
            </div>

            {localWeightings.economicModifierEnabled && (
              <>
                <Separator />
                
                {/* Base Multiplier */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="economicBase">Base Multiplier</Label>
                    <Badge variant="outline">{localWeightings.economicBaseMultiplier.toFixed(2)}</Badge>
                  </div>
                  <Slider
                    id="economicBase"
                    min={0.5}
                    max={1.5}
                    step={0.01}
                    value={[localWeightings.economicBaseMultiplier]}
                    onValueChange={([value]) => updateLocalWeighting('economicBaseMultiplier', value)}
                    className="w-full"
                  />
                  <p className="text-xs text-blue-100/60">Base economic modifier (0.9 = standard)</p>
                </div>

                {/* Efficiency Multiplier */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="economicEfficiency">Efficiency Multiplier</Label>
                    <Badge variant="outline">{localWeightings.economicEfficiencyMultiplier.toFixed(2)}</Badge>
                  </div>
                  <Slider
                    id="economicEfficiency"
                    min={0}
                    max={0.5}
                    step={0.01}
                    value={[localWeightings.economicEfficiencyMultiplier]}
                    onValueChange={([value]) => updateLocalWeighting('economicEfficiencyMultiplier', value)}
                    className="w-full"
                  />
                  <p className="text-xs text-blue-100/60">Economic performance impact (0.2 = standard)</p>
                </div>

                {/* Pistol vs Buy Round Weights */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="pistolWeight">Pistol Weight</Label>
                      <Badge variant="outline">{localWeightings.pistolRoundWeight.toFixed(1)}</Badge>
                    </div>
                    <Slider
                      id="pistolWeight"
                      min={0}
                      max={1}
                      step={0.1}
                      value={[localWeightings.pistolRoundWeight]}
                      onValueChange={([value]) => updateLocalWeighting('pistolRoundWeight', value)}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="buyWeight">Buy Weight</Label>
                      <Badge variant="outline">{localWeightings.buyRoundWeight.toFixed(1)}</Badge>
                    </div>
                    <Slider
                      id="buyWeight"
                      min={0}
                      max={1}
                      step={0.1}
                      value={[localWeightings.buyRoundWeight]}
                      onValueChange={([value]) => updateLocalWeighting('buyRoundWeight', value)}
                      className="w-full"
                    />
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Step 3: Anti-Synergy Penalties */}
        <Card className="glassmorphism border-2 border-red-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-red-400" />
              Step 3: Anti-Synergy Penalties
            </CardTitle>
            <CardDescription>
              Penalties applied for missing critical roles
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Enable/Disable Anti-Synergy */}
            <div className="flex items-center justify-between">
              <Label htmlFor="antiSynergyEnabled">Enable Anti-Synergy Penalties</Label>
              <Switch
                id="antiSynergyEnabled"
                checked={localWeightings.antiSynergyEnabled}
                onCheckedChange={(checked) => updateLocalWeighting('antiSynergyEnabled', checked)}
              />
            </div>

            {localWeightings.antiSynergyEnabled && (
              <>
                <Separator />
                
                {/* No IGL Penalty */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="iglPenalty">No IGL Penalty</Label>
                    <Badge variant="destructive">×{localWeightings.noIGLPenalty.toFixed(2)}</Badge>
                  </div>
                  <Slider
                    id="iglPenalty"
                    min={0.5}
                    max={1}
                    step={0.01}
                    value={[localWeightings.noIGLPenalty]}
                    onValueChange={([value]) => updateLocalWeighting('noIGLPenalty', value)}
                    className="w-full"
                  />
                  <p className="text-xs text-blue-100/60">Severe coordination loss (0.75 = 25% penalty)</p>
                </div>

                {/* Missing AWP Penalty */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="awpPenalty">Missing AWP Penalty</Label>
                    <Badge variant="destructive">×{localWeightings.missingAWPPenalty.toFixed(2)}</Badge>
                  </div>
                  <Slider
                    id="awpPenalty"
                    min={0.8}
                    max={1}
                    step={0.01}
                    value={[localWeightings.missingAWPPenalty]}
                    onValueChange={([value]) => updateLocalWeighting('missingAWPPenalty', value)}
                    className="w-full"
                  />
                  <p className="text-xs text-blue-100/60">Opening pick disadvantage</p>
                </div>

                {/* Missing Anchor Penalty */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="anchorPenalty">Missing Anchor Penalty</Label>
                    <Badge variant="destructive">×{localWeightings.missingAnchorPenalty.toFixed(2)}</Badge>
                  </div>
                  <Slider
                    id="anchorPenalty"
                    min={0.8}
                    max={1}
                    step={0.01}
                    value={[localWeightings.missingAnchorPenalty]}
                    onValueChange={([value]) => updateLocalWeighting('missingAnchorPenalty', value)}
                    className="w-full"
                  />
                  <p className="text-xs text-blue-100/60">CT-side defensive weakness</p>
                </div>

                {/* Missing Spacetaker Penalty */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="spacetakerPenalty">Missing Spacetaker Penalty</Label>
                    <Badge variant="destructive">×{localWeightings.missingSpacetakerPenalty.toFixed(2)}</Badge>
                  </div>
                  <Slider
                    id="spacetakerPenalty"
                    min={0.7}
                    max={1}
                    step={0.01}
                    value={[localWeightings.missingSpacetakerPenalty]}
                    onValueChange={([value]) => updateLocalWeighting('missingSpacetakerPenalty', value)}
                    className="w-full"
                  />
                  <p className="text-xs text-blue-100/60">Critical aggression/opening loss</p>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Role Synergy & TIR Scale */}
        <Card className="glassmorphism border-2 border-green-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Network className="w-5 h-5 text-green-400" />
              Role Synergy & TIR Scale
            </CardTitle>
            <CardDescription>
              Role combination bonuses and final TIR scaling
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Enable Role Synergy */}
            <div className="flex items-center justify-between">
              <Label htmlFor="roleSynergyEnabled">Enable Role Synergy Bonuses</Label>
              <Switch
                id="roleSynergyEnabled"
                checked={localWeightings.roleSynergyEnabled}
                onCheckedChange={(checked) => updateLocalWeighting('roleSynergyEnabled', checked)}
              />
            </div>

            {localWeightings.roleSynergyEnabled && (
              <>
                <Separator />
                
                {/* High Synergy Role Combinations */}
                <div className="space-y-4">
                  <h4 className="font-semibold text-green-300">High Synergy Combinations</h4>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="iglSupport">IGL + Support</Label>
                      <Badge variant="outline">×{localWeightings.iglSupportSynergy.toFixed(2)}</Badge>
                    </div>
                    <Slider
                      id="iglSupport"
                      min={1}
                      max={1.5}
                      step={0.01}
                      value={[localWeightings.iglSupportSynergy]}
                      onValueChange={([value]) => updateLocalWeighting('iglSupportSynergy', value)}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="spacetakerSupport">Spacetaker + Support</Label>
                      <Badge variant="outline">×{localWeightings.spacetakerSupportSynergy.toFixed(2)}</Badge>
                    </div>
                    <Slider
                      id="spacetakerSupport"
                      min={1}
                      max={1.5}
                      step={0.01}
                      value={[localWeightings.spacetakerSupportSynergy]}
                      onValueChange={([value]) => updateLocalWeighting('spacetakerSupportSynergy', value)}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="awpSpacetaker">AWP + Spacetaker</Label>
                      <Badge variant="outline">×{localWeightings.awpSpacetakerSynergy.toFixed(2)}</Badge>
                    </div>
                    <Slider
                      id="awpSpacetaker"
                      min={1}
                      max={1.5}
                      step={0.01}
                      value={[localWeightings.awpSpacetakerSynergy]}
                      onValueChange={([value]) => updateLocalWeighting('awpSpacetakerSynergy', value)}
                      className="w-full"
                    />
                  </div>
                </div>
              </>
            )}

            <Separator />
            
            {/* TIR Scale Configuration */}
            <div className="space-y-4">
              <h4 className="font-semibold text-blue-300">TIR Scale (0-100)</h4>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="scaleDivisor">Scale Divisor</Label>
                  <Badge variant="outline">{localWeightings.finalTIRScaleDivisor.toFixed(1)}</Badge>
                </div>
                <Slider
                  id="scaleDivisor"
                  min={1}
                  max={15}
                  step={0.1}
                  value={[localWeightings.finalTIRScaleDivisor]}
                  onValueChange={([value]) => updateLocalWeighting('finalTIRScaleDivisor', value)}
                  className="w-full"
                />
                <p className="text-xs text-blue-100/60">Final TIR ÷ {localWeightings.finalTIRScaleDivisor} × 100</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Master Formula Display */}
      <Card className="mt-8 glassmorphism border-2 border-cyan-500/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-cyan-400" />
            Active TIR Master Formula
          </CardTitle>
          <CardDescription>
            Current formula configuration that applies to all team calculations
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="bg-black/30 p-4 rounded-lg font-mono text-sm space-y-2">
            <div className="text-cyan-200">
              <strong>Step 1:</strong> Base_TIR = PIV_Sum × (Trade×{localWeightings.tradeNetworkWeight}% + Utility×{localWeightings.utilityCoordinationWeight}% + Role×{localWeightings.roleBalanceWeight}% + Closer×{localWeightings.closerIndexWeight}%)
            </div>
            <div className="text-yellow-200">
              <strong>Step 2:</strong> Economic_TIR = Base_TIR × ({localWeightings.economicBaseMultiplier} + Economic_Efficiency × {localWeightings.economicEfficiencyMultiplier})
              {!localWeightings.economicModifierEnabled && <span className="text-red-400"> [DISABLED]</span>}
            </div>
            <div className="text-red-200">
              <strong>Step 3:</strong> Final_TIR = Economic_TIR × Anti_Synergy_Penalties
              {!localWeightings.antiSynergyEnabled && <span className="text-red-400"> [DISABLED]</span>}
            </div>
            <div className="text-green-200">
              <strong>Scale:</strong> Final_TIR_100 = (Final_TIR ÷ {localWeightings.finalTIRScaleDivisor}) × {localWeightings.tirScaleMultiplier}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}