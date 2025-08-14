import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Settings, RotateCcw, Save, TrendingUp, Target, Shield, User, Lightbulb, Crown, ChevronDown, ChevronRight } from "lucide-react";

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

const roleIcons = {
  Support: Lightbulb,
  AWP: Target,
  Spacetaker: TrendingUp,
  Lurker: User,
  Anchor: Shield,
  IGL: Crown,
};

const roleColors = {
  Support: "bg-blue-500",
  AWP: "bg-red-500", 
  Spacetaker: "bg-orange-500",
  Lurker: "bg-purple-500",
  Anchor: "bg-green-500",
  IGL: "bg-yellow-500",
};

// Compact weighting control component
function CompactWeightingControl({ weighting }: { weighting: PivWeighting }) {
  const [editingWeightings, setEditingWeightings] = useState<Record<string, PivWeighting>>({});
  
  const updateWeightingMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<PivWeighting> }) => {
      return apiRequest(`/api/piv-weightings/${id}`, {
        method: "PATCH",
        body: updates,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/piv-weightings"] });
      setEditingWeightings(prev => {
        const newState = { ...prev };
        delete newState[weighting.id];
        return newState;
      });
    },
  });

  const handleWeightingChange = (id: string, field: keyof PivWeighting, value: string) => {
    const numValue = parseFloat(value) || 0;
    setEditingWeightings(prev => ({
      ...prev,
      [id]: {
        ...weighting,
        ...prev[id],
        [field]: numValue,
      },
    }));
  };

  const saveWeighting = (id: string) => {
    const editedWeighting = editingWeightings[id];
    if (editedWeighting) {
      updateWeightingMutation.mutate({
        id,
        updates: {
          weight: editedWeighting.weight,
          baseline: editedWeighting.baseline,
          cap: editedWeighting.cap,
        },
      });
    }
  };

  const isEditing = editingWeightings[weighting.id];
  const currentWeighting = isEditing || weighting;

  return (
    <div className="space-y-2 p-2 border rounded text-xs">
      <div className="flex items-center justify-between">
        <span className="font-medium text-xs">{weighting.metricName}</span>
        <Badge variant={isEditing ? "destructive" : "secondary"} className="text-xs h-4">
          {isEditing ? "Modified" : "Saved"}
        </Badge>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <Label className="text-xs">Weight</Label>
          <Input
            type="number"
            step="0.01"
            min="0"
            max="1"
            value={currentWeighting.weight}
            onChange={(e) => handleWeightingChange(weighting.id, 'weight', e.target.value)}
            className="h-6 text-xs"
          />
        </div>
        <div>
          <Label className="text-xs">Baseline</Label>
          <Input
            type="number"
            step="0.01"
            min="0"
            value={currentWeighting.baseline || 0}
            onChange={(e) => handleWeightingChange(weighting.id, 'baseline', e.target.value)}
            className="h-6 text-xs"
          />
        </div>
        <div>
          <Label className="text-xs">Cap</Label>
          <Input
            type="number"
            step="0.01"
            min="0"
            max="2"
            value={currentWeighting.cap || 0}
            onChange={(e) => handleWeightingChange(weighting.id, 'cap', e.target.value)}
            className="h-6 text-xs"
          />
        </div>
      </div>
      {isEditing && (
        <div className="flex gap-1 pt-1">
          <Button 
            size="sm" 
            onClick={() => saveWeighting(weighting.id)}
            disabled={updateWeightingMutation.isPending}
            className="h-6 text-xs px-2"
          >
            <Save className="h-3 w-3 mr-1" />
            Save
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
            className="h-6 text-xs px-2"
          >
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}

export default function PIVWeightingsPage() {
  const { toast } = useToast();
  const [editingWeightings, setEditingWeightings] = useState<Record<string, PivWeighting>>({});
  const [editingFormula, setEditingFormula] = useState<PivFormulaConfig | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [expandedFormulas, setExpandedFormulas] = useState<Record<string, boolean>>({});

  const { data: weightings, isLoading } = useQuery<PivWeighting[]>({
    queryKey: ["/api/piv-weightings"],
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
      toast({
        title: "Success",
        description: "PIV weighting updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update PIV weighting",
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
      setEditingWeightings({});
      toast({
        title: "Success",
        description: "PIV weightings reset to defaults",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to reset PIV weightings",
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

    // Remove from editing state
    setEditingWeightings(prev => {
      const newState = { ...prev };
      delete newState[id];
      return newState;
    });
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading PIV weightings...</p>
        </div>
      </div>
    );
  }

  const groupedWeightings = weightings?.reduce((acc, weighting) => {
    if (!acc[weighting.role]) {
      acc[weighting.role] = [];
    }
    acc[weighting.role].push(weighting);
    return acc;
  }, {} as Record<string, PivWeighting[]>) || {};

  const roles = Object.keys(groupedWeightings);

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">PIV Weighting Management</h1>
          <p className="text-muted-foreground">
            Configure Player Impact Value calculation weights for each role
          </p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            onClick={() => resetWeightingsMutation.mutate()}
            disabled={resetWeightingsMutation.isPending}
          >
            <RotateCcw className="h-4 w-4 mr-2" />
            Reset to Defaults
          </Button>
        </div>
      </div>

      {/* Role Tabs */}
      <Tabs defaultValue={roles[0]} className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          {roles.map((role) => {
            const Icon = roleIcons[role as keyof typeof roleIcons];
            return (
              <TabsTrigger key={role} value={role} className="flex items-center gap-2">
                <Icon className="h-4 w-4" />
                {role}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {roles.map((role) => (
          <TabsContent key={role} value={role} className="space-y-3">
            <Card className="border-l-4" style={{borderLeftColor: roleColors[role as keyof typeof roleColors].replace('bg-', '#')}}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-1.5 rounded ${roleColors[role as keyof typeof roleColors]} text-white`}>
                      {(() => {
                        const Icon = roleIcons[role as keyof typeof roleIcons];
                        return <Icon className="h-4 w-4" />;
                      })()}
                    </div>
                    <CardTitle className="text-lg">{role} Role Configuration</CardTitle>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* RCS Formula Sections */}
                <div className="grid grid-cols-2 gap-4">
                  {/* T-Side RCS */}
                  <Collapsible 
                    open={expandedFormulas[`${role}-t-rcs`]} 
                    onOpenChange={(open) => setExpandedFormulas(prev => ({...prev, [`${role}-t-rcs`]: open}))}
                  >
                    <CollapsibleTrigger asChild>
                      <Button variant="outline" size="sm" className="w-full justify-between">
                        T-Side RCS Formula
                        {expandedFormulas[`${role}-t-rcs`] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="space-y-2 mt-2 p-3 border rounded-md bg-slate-50">
                      {groupedWeightings[role]?.filter(w => w.component === 'RCS' && w.metricName.includes('T-Side')).map((weighting) => (
                        <CompactWeightingControl key={weighting.id} weighting={weighting} />
                      ))}
                    </CollapsibleContent>
                  </Collapsible>

                  {/* CT-Side RCS */}
                  <Collapsible 
                    open={expandedFormulas[`${role}-ct-rcs`]} 
                    onOpenChange={(open) => setExpandedFormulas(prev => ({...prev, [`${role}-ct-rcs`]: open}))}
                  >
                    <CollapsibleTrigger asChild>
                      <Button variant="outline" size="sm" className="w-full justify-between">
                        CT-Side RCS Formula
                        {expandedFormulas[`${role}-ct-rcs`] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="space-y-2 mt-2 p-3 border rounded-md bg-slate-50">
                      {groupedWeightings[role]?.filter(w => w.component === 'RCS' && w.metricName.includes('CT-Side')).map((weighting) => (
                        <CompactWeightingControl key={weighting.id} weighting={weighting} />
                      ))}
                    </CollapsibleContent>
                  </Collapsible>
                </div>

                {/* Other Formula Sections */}
                {['BasicScore', 'ICF', 'SC', 'OSM'].map((component) => {
                  const componentWeightings = groupedWeightings[role]?.filter(w => w.component === component);
                  if (!componentWeightings?.length) return null;
                  
                  return (
                    <Collapsible 
                      key={component}
                      open={expandedFormulas[`${role}-${component}`]} 
                      onOpenChange={(open) => setExpandedFormulas(prev => ({...prev, [`${role}-${component}`]: open}))}
                    >
                      <CollapsibleTrigger asChild>
                        <Button variant="outline" size="sm" className="w-full justify-between">
                          {component} Formula
                          {expandedFormulas[`${role}-${component}`] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="space-y-2 mt-2 p-3 border rounded-md bg-slate-50">
                        {componentWeightings.map((weighting) => (
                          <CompactWeightingControl key={weighting.id} weighting={weighting} />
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

      {/* Compact Formula Weighting Control */}
      <Card className="bg-slate-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Settings className="h-4 w-4" />
            Role-Specific RCS vs BasicScore Weighting
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {formulaConfig && (
            <div className="grid grid-cols-5 gap-2 text-sm">
              <div className="space-y-1">
                <Label className="text-xs">RCS Weight</Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="1"
                  value={editingFormula?.rcsWeight ?? formulaConfig.rcsWeight}
                  onChange={(e) => handleFormulaChange('rcsWeight', e.target.value)}
                  className="h-8"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">BasicScore</Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="1"
                  value={editingFormula?.basicScoreWeight ?? formulaConfig.basicScoreWeight}
                  onChange={(e) => handleFormulaChange('basicScoreWeight', e.target.value)}
                  className="h-8"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">ICF</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={editingFormula?.icfMultiplier ?? formulaConfig.icfMultiplier}
                  onChange={(e) => handleFormulaChange('icfMultiplier', e.target.value)}
                  className="h-8"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">SC</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={editingFormula?.scAdditive ?? formulaConfig.scAdditive}
                  onChange={(e) => handleFormulaChange('scAdditive', e.target.value)}
                  className="h-8"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">OSM</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={editingFormula?.osmMultiplier ?? formulaConfig.osmMultiplier}
                  onChange={(e) => handleFormulaChange('osmMultiplier', e.target.value)}
                  className="h-8"
                />
              </div>
            </div>
          )}
          {editingFormula && (
            <div className="flex gap-2 pt-1">
              <Button size="sm" onClick={saveFormula} disabled={updateFormulaMutation.isPending}>
                <Save className="h-3 w-3 mr-1" />
                Apply Changes
              </Button>
              <Button size="sm" variant="outline" onClick={() => setEditingFormula(null)}>
                Cancel
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}