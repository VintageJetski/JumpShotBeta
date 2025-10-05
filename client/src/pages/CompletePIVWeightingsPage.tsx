import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { 
  Settings, 
  RotateCcw, 
  Save, 
  TrendingUp, 
  Target, 
  Shield, 
  User, 
  Lightbulb, 
  Crown,
  Calculator,
  Network,
  Zap,
  Layers,
  Award
} from "lucide-react";

interface PivWeighting {
  id: string;
  component: string; // RCS, BasicScore, ICF, SC, OSM
  role?: string; // Role-specific for RCS, null for global components
  metricName: string;
  weight: number;
  baseline?: number;
  cap?: number;
  description?: string;
  lastModified?: Date;
}

interface PivFormulaConfig {
  id: number;
  rcsWeight: number;
  basicScoreWeight: number;
  icfMultiplier: number;
  scAdditive: number;
  osmMultiplier: number;
  lastModified?: Date;
}

const componentIcons = {
  RCS: Network,
  BasicScore: Calculator,
  ICF: Zap,
  SC: Award,
  OSM: Layers,
};

const componentColors = {
  RCS: "bg-blue-500",
  BasicScore: "bg-green-500",
  ICF: "bg-purple-500",
  SC: "bg-orange-500",
  OSM: "bg-red-500",
};

const roleIcons = {
  Support: Lightbulb,
  AWP: Target,
  Spacetaker: TrendingUp,
  Lurker: User,
  Anchor: Shield,
  IGL: Crown,
};

export default function CompletePIVWeightingsPage() {
  const { toast } = useToast();
  const [editingWeightings, setEditingWeightings] = useState<Record<string, PivWeighting>>({});
  const [editingFormula, setEditingFormula] = useState<PivFormulaConfig | null>(null);

  const { data: weightings, isLoading } = useQuery<PivWeighting[]>({
    queryKey: ["/api/piv-weightings"],
    select: (data: any) => Object.values(data?.componentWeights || {}),
  });

  const { data: formulaConfig, isLoading: formulaLoading } = useQuery<PivFormulaConfig>({
    queryKey: ["/api/piv-formula-config"],
  });

  const updateWeightingMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<PivWeighting> }) => {
      return apiRequest(`/api/piv-weightings/${id}`, {
        method: "PATCH",
        body: updates,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/piv-weightings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/enhanced/players"] });
      toast({
        title: "PIV Component Updated",
        description: "Changes will affect all player calculations",
      });
    },
    onError: () => {
      toast({
        title: "Update Failed",
        description: "Could not update PIV component",
        variant: "destructive",
      });
    },
  });

  const updateFormulaMutation = useMutation({
    mutationFn: async (updates: Partial<PivFormulaConfig>) => {
      return apiRequest("/api/piv-formula-config", {
        method: "PATCH",
        body: updates,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/piv-formula-config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/enhanced/players"] });
      setEditingFormula(null);
      toast({
        title: "PIV Formula Updated",
        description: "Core formula weights have been updated",
      });
    },
    onError: () => {
      toast({
        title: "Update Failed",
        description: "Could not update PIV formula",
        variant: "destructive",
      });
    },
  });

  const resetWeightingsMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("/api/piv-weightings/reset", {
        method: "POST",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/piv-weightings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/piv-formula-config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/enhanced/players"] });
      setEditingWeightings({});
      setEditingFormula(null);
      toast({
        title: "System Reset",
        description: "All PIV weightings reset to defaults",
      });
    },
    onError: () => {
      toast({
        title: "Reset Failed",
        description: "Could not reset PIV weightings",
        variant: "destructive",
      });
    },
  });

  const handleWeightingChange = (id: string, field: keyof PivWeighting, value: string | number) => {
    setEditingWeightings(prev => ({
      ...prev,
      [id]: {
        ...(prev[id] || weightings?.find(w => w.id === id)!),
        [field]: typeof value === "string" ? parseFloat(value) || 0 : value,
      }
    }));
  };

  const handleFormulaChange = (field: keyof PivFormulaConfig, value: string | number) => {
    setEditingFormula(prev => ({
      ...(prev || formulaConfig!),
      [field]: typeof value === "string" ? parseFloat(value) || 0 : value,
    }));
  };

  const saveWeighting = (id: string) => {
    const weighting = editingWeightings[id];
    if (!weighting) return;

    updateWeightingMutation.mutate({
      id,
      updates: {
        weight: weighting.weight,
        baseline: weighting.baseline,
        cap: weighting.cap,
      }
    });

    setEditingWeightings(prev => {
      const newState = { ...prev };
      delete newState[id];
      return newState;
    });
  };

  const saveFormula = () => {
    if (!editingFormula) return;
    updateFormulaMutation.mutate(editingFormula);
  };

  const groupWeightingsByComponent = (weightings: PivWeighting[]) => {
    return weightings.reduce((acc, weighting) => {
      if (!acc[weighting.component]) {
        acc[weighting.component] = [];
      }
      acc[weighting.component].push(weighting);
      return acc;
    }, {} as Record<string, PivWeighting[]>);
  };

  const groupRCSByRole = (rcsWeightings: PivWeighting[]) => {
    return rcsWeightings.reduce((acc, weighting) => {
      const role = weighting.role || 'Global';
      if (!acc[role]) {
        acc[role] = [];
      }
      acc[role].push(weighting);
      return acc;
    }, {} as Record<string, PivWeighting[]>);
  };

  const getCurrentValue = (id: string, field: keyof PivWeighting) => {
    const editing = editingWeightings[id];
    const original = weightings?.find(w => w.id === id);
    return editing ? editing[field] : original?.[field];
  };

  const getFormulaValue = (field: keyof PivFormulaConfig) => {
    return editingFormula ? editingFormula[field] : formulaConfig?.[field];
  };

  if (isLoading || formulaLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center">Loading PIV weighting system...</div>
      </div>
    );
  }

  const groupedWeightings = weightings ? groupWeightingsByComponent(weightings) : {};

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            PIV Weighting System
          </h1>
          <p className="text-gray-400 mt-2">
            Complete PIV Formula: <code className="bg-gray-800 px-2 py-1 rounded text-blue-300">
              ((RCS × {getFormulaValue('rcsWeight')} + BasicScore × {getFormulaValue('basicScoreWeight')}) × ICF + SC) × OSM
            </code>
          </p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            onClick={() => resetWeightingsMutation.mutate()}
            disabled={resetWeightingsMutation.isPending}
          >
            <RotateCcw className="w-4 h-4 mr-2" />
            Reset All
          </Button>
        </div>
      </div>

      <Tabs defaultValue="formula" className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="formula">Core Formula</TabsTrigger>
          <TabsTrigger value="rcs">RCS Components</TabsTrigger>
          <TabsTrigger value="basic">Basic Score</TabsTrigger>
          <TabsTrigger value="icf">ICF Factors</TabsTrigger>
          <TabsTrigger value="sc">Situational Context</TabsTrigger>
          <TabsTrigger value="osm">Opponent Strength</TabsTrigger>
        </TabsList>

        {/* Core Formula Configuration */}
        <TabsContent value="formula">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="w-5 h-5" />
                PIV Core Formula Weights
              </CardTitle>
              <p className="text-sm text-gray-400">
                Configure the primary weightings that control how RCS and BasicScore combine
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {formulaConfig && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="space-y-2">
                    <Label>RCS Weight</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      max="1"
                      value={getFormulaValue('rcsWeight')}
                      onChange={(e) => handleFormulaChange('rcsWeight', e.target.value)}
                    />
                    <p className="text-xs text-gray-500">Role-specific performance weight</p>
                  </div>
                  <div className="space-y-2">
                    <Label>BasicScore Weight</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      max="1"
                      value={getFormulaValue('basicScoreWeight')}
                      onChange={(e) => handleFormulaChange('basicScoreWeight', e.target.value)}
                    />
                    <p className="text-xs text-gray-500">Fundamental stats weight</p>
                  </div>
                  <div className="space-y-2">
                    <Label>ICF Multiplier</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0.5"
                      max="2.0"
                      value={getFormulaValue('icfMultiplier')}
                      onChange={(e) => handleFormulaChange('icfMultiplier', e.target.value)}
                    />
                    <p className="text-xs text-gray-500">Context impact multiplier</p>
                  </div>
                  <div className="space-y-2">
                    <Label>SC Additive</Label>
                    <Input
                      type="number"
                      step="0.05"
                      min="0"
                      max="0.5"
                      value={getFormulaValue('scAdditive')}
                      onChange={(e) => handleFormulaChange('scAdditive', e.target.value)}
                    />
                    <p className="text-xs text-gray-500">Situational bonus points</p>
                  </div>
                  <div className="space-y-2">
                    <Label>OSM Multiplier</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0.5"
                      max="2.0"
                      value={getFormulaValue('osmMultiplier')}
                      onChange={(e) => handleFormulaChange('osmMultiplier', e.target.value)}
                    />
                    <p className="text-xs text-gray-500">Opponent strength modifier</p>
                  </div>
                </div>
              )}
              {editingFormula && (
                <div className="flex gap-2 pt-4">
                  <Button onClick={saveFormula} disabled={updateFormulaMutation.isPending}>
                    <Save className="w-4 h-4 mr-2" />
                    Save Formula
                  </Button>
                  <Button variant="outline" onClick={() => setEditingFormula(null)}>
                    Cancel
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* RCS Components Tab */}
        <TabsContent value="rcs">
          <div className="space-y-4">
            {groupedWeightings.RCS && Object.entries(groupRCSByRole(groupedWeightings.RCS)).map(([role, roleWeightings]) => {
              const IconComponent = roleIcons[role as keyof typeof roleIcons] || User;
              return (
                <Card key={role}>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <IconComponent className="w-5 h-5" />
                      {role} RCS Components
                    </CardTitle>
                    <p className="text-sm text-gray-400">
                      Role-specific performance metrics that form the RCS calculation
                    </p>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-4">
                      {roleWeightings.map((weighting) => (
                        <div key={weighting.id} className="grid grid-cols-1 md:grid-cols-5 gap-4 p-4 border rounded-lg">
                          <div>
                            <Label className="font-medium">{weighting.metricName}</Label>
                            <p className="text-xs text-gray-500 mt-1">{weighting.description}</p>
                          </div>
                          <div className="space-y-2">
                            <Label>Weight</Label>
                            <Input
                              type="number"
                              step="0.05"
                              min="0"
                              max="1"
                              value={getCurrentValue(weighting.id, 'weight')}
                              onChange={(e) => handleWeightingChange(weighting.id, 'weight', e.target.value)}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Baseline</Label>
                            <Input
                              type="number"
                              step="0.1"
                              value={getCurrentValue(weighting.id, 'baseline')}
                              onChange={(e) => handleWeightingChange(weighting.id, 'baseline', e.target.value)}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Formula</Label>
                            <div className="text-xs text-gray-400 font-mono bg-gray-800/50 p-2 rounded">
                              {weighting.description}
                            </div>
                          </div>
                          <div className="flex items-end">
                            {editingWeightings[weighting.id] && (
                              <div className="flex gap-2">
                                <Button size="sm" onClick={() => saveWeighting(weighting.id)}>
                                  <Save className="w-4 h-4" />
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="outline" 
                                  onClick={() => {
                                    setEditingWeightings(prev => {
                                      const newState = { ...prev };
                                      delete newState[weighting.id];
                                      return newState;
                                    });
                                  }}
                                >
                                  Cancel
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Basic Score Components Tab */}
        <TabsContent value="basic">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="w-5 h-5" />
                Basic Score Components
              </CardTitle>
              <p className="text-sm text-gray-400">
                Fundamental performance metrics: ADR, KAST, K/D, Deaths (40% of PIV core)
              </p>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                {groupedWeightings.BasicScore?.map((weighting) => (
                  <div key={weighting.id} className="grid grid-cols-1 md:grid-cols-5 gap-4 p-4 border rounded-lg">
                    <div>
                      <Label className="font-medium">{weighting.metricName}</Label>
                      <p className="text-xs text-gray-500 mt-1">{weighting.description}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Weight</Label>
                      <Input
                        type="number"
                        step="0.05"
                        min="0"
                        max="1"
                        value={getCurrentValue(weighting.id, 'weight')}
                        onChange={(e) => handleWeightingChange(weighting.id, 'weight', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Baseline</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={getCurrentValue(weighting.id, 'baseline')}
                        onChange={(e) => handleWeightingChange(weighting.id, 'baseline', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Formula</Label>
                      <div className="text-xs text-gray-400 font-mono bg-gray-800/50 p-2 rounded">
                        {weighting.description}
                      </div>
                    </div>
                    <div className="flex items-end">
                      {editingWeightings[weighting.id] && (
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => saveWeighting(weighting.id)}>
                            <Save className="w-4 h-4" />
                          </Button>
                          <Button 
                            size="sm" 
                            variant="outline" 
                            onClick={() => {
                              setEditingWeightings(prev => {
                                const newState = { ...prev };
                                delete newState[weighting.id];
                                return newState;
                              });
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ICF, SC, OSM tabs follow similar pattern */}
        <TabsContent value="icf">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="w-5 h-5" />
                Impact Context Factor (ICF)
              </CardTitle>
              <p className="text-sm text-gray-400">
                Situational multipliers based on round context, clutch situations, and impact timing
              </p>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                {groupedWeightings.ICF?.map((weighting) => (
                  <div key={weighting.id} className="grid grid-cols-1 md:grid-cols-5 gap-4 p-4 border rounded-lg">
                    <div>
                      <Label className="font-medium">{weighting.metricName}</Label>
                      <p className="text-xs text-gray-500 mt-1">{weighting.description}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Weight</Label>
                      <Input
                        type="number"
                        step="0.05"
                        min="0"
                        max="1"
                        value={getCurrentValue(weighting.id, 'weight')}
                        onChange={(e) => handleWeightingChange(weighting.id, 'weight', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Baseline</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={getCurrentValue(weighting.id, 'baseline')}
                        onChange={(e) => handleWeightingChange(weighting.id, 'baseline', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Formula</Label>
                      <div className="text-xs text-gray-400 font-mono bg-gray-800/50 p-2 rounded">
                        {weighting.description}
                      </div>
                    </div>
                    <div className="flex items-end">
                      {editingWeightings[weighting.id] && (
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => saveWeighting(weighting.id)}>
                            <Save className="w-4 h-4" />
                          </Button>
                          <Button 
                            size="sm" 
                            variant="outline" 
                            onClick={() => {
                              setEditingWeightings(prev => {
                                const newState = { ...prev };
                                delete newState[weighting.id];
                                return newState;
                              });
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sc">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Award className="w-5 h-5" />
                Situational Context (SC)
              </CardTitle>
              <p className="text-sm text-gray-400">
                Additive bonus points for exceptional performance in critical situations
              </p>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                {groupedWeightings.SC?.map((weighting) => (
                  <div key={weighting.id} className="grid grid-cols-1 md:grid-cols-5 gap-4 p-4 border rounded-lg">
                    <div>
                      <Label className="font-medium">{weighting.metricName}</Label>
                      <p className="text-xs text-gray-500 mt-1">{weighting.description}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Weight</Label>
                      <Input
                        type="number"
                        step="0.05"
                        min="0"
                        max="2"
                        value={getCurrentValue(weighting.id, 'weight')}
                        onChange={(e) => handleWeightingChange(weighting.id, 'weight', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Baseline</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={getCurrentValue(weighting.id, 'baseline')}
                        onChange={(e) => handleWeightingChange(weighting.id, 'baseline', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Formula</Label>
                      <div className="text-xs text-gray-400 font-mono bg-gray-800/50 p-2 rounded">
                        {weighting.description}
                      </div>
                    </div>
                    <div className="flex items-end">
                      {editingWeightings[weighting.id] && (
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => saveWeighting(weighting.id)}>
                            <Save className="w-4 h-4" />
                          </Button>
                          <Button 
                            size="sm" 
                            variant="outline" 
                            onClick={() => {
                              setEditingWeightings(prev => {
                                const newState = { ...prev };
                                delete newState[weighting.id];
                                return newState;
                              });
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="osm">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Layers className="w-5 h-5" />
                Opponent Strength Modifier (OSM)
              </CardTitle>
              <p className="text-sm text-gray-400">
                Dynamic scaling based on opponent skill level and competitive context
              </p>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                {groupedWeightings.OSM?.map((weighting) => (
                  <div key={weighting.id} className="grid grid-cols-1 md:grid-cols-5 gap-4 p-4 border rounded-lg">
                    <div>
                      <Label className="font-medium">{weighting.metricName}</Label>
                      <p className="text-xs text-gray-500 mt-1">{weighting.description}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Weight</Label>
                      <Input
                        type="number"
                        step="0.05"
                        min="0"
                        max="1"
                        value={getCurrentValue(weighting.id, 'weight')}
                        onChange={(e) => handleWeightingChange(weighting.id, 'weight', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Baseline</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={getCurrentValue(weighting.id, 'baseline')}
                        onChange={(e) => handleWeightingChange(weighting.id, 'baseline', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Formula</Label>
                      <div className="text-xs text-gray-400 font-mono bg-gray-800/50 p-2 rounded">
                        {weighting.description}
                      </div>
                    </div>
                    <div className="flex items-end">
                      {editingWeightings[weighting.id] && (
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => saveWeighting(weighting.id)}>
                            <Save className="w-4 h-4" />
                          </Button>
                          <Button 
                            size="sm" 
                            variant="outline" 
                            onClick={() => {
                              setEditingWeightings(prev => {
                                const newState = { ...prev };
                                delete newState[weighting.id];
                                return newState;
                              });
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}