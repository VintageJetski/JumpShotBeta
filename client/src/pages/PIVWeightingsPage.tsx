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
import { Settings, RotateCcw, Save, TrendingUp, Target, Shield, User, Lightbulb, Crown } from "lucide-react";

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

export default function PIVWeightingsPage() {
  const { toast } = useToast();
  const [editingWeightings, setEditingWeightings] = useState<Record<string, PivWeighting>>({});
  const [editingFormula, setEditingFormula] = useState<PivFormulaConfig | null>(null);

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
          <TabsContent key={role} value={role} className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-full ${roleColors[role as keyof typeof roleColors]} text-white`}>
                    {(() => {
                      const Icon = roleIcons[role as keyof typeof roleIcons];
                      return <Icon className="h-5 w-5" />;
                    })()}
                  </div>
                  <div>
                    <CardTitle>{role} Role Weightings</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Adjust the calculation weights for {role} players
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {groupedWeightings[role]?.map((weighting) => {
                  const isEditing = editingWeightings[weighting.id];
                  const currentWeighting = isEditing || weighting;

                  return (
                    <div key={weighting.id} className="space-y-4 p-4 border rounded-lg">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-semibold">{weighting.metricName}</h4>
                          <p className="text-sm text-muted-foreground">
                            {weighting.description}
                          </p>
                        </div>
                        <Badge variant={isEditing ? "destructive" : "secondary"}>
                          {isEditing ? "Modified" : "Saved"}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor={`weight-${weighting.id}`}>Weight</Label>
                          <Input
                            id={`weight-${weighting.id}`}
                            type="number"
                            step="0.01"
                            min="0"
                            max="1"
                            value={currentWeighting.weight}
                            onChange={(e) => handleWeightingChange(weighting.id, 'weight', e.target.value)}
                          />
                        </div>
                        
                        <div className="space-y-2">
                          <Label htmlFor={`baseline-${weighting.id}`}>Baseline</Label>
                          <Input
                            id={`baseline-${weighting.id}`}
                            type="number"
                            step="0.01"
                            min="0"
                            value={currentWeighting.baseline || 0}
                            onChange={(e) => handleWeightingChange(weighting.id, 'baseline', e.target.value)}
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor={`cap-${weighting.id}`}>Cap</Label>
                          <Input
                            id={`cap-${weighting.id}`}
                            type="number"
                            step="0.01"
                            min="0"
                            max="2"
                            value={currentWeighting.cap || 0}
                            onChange={(e) => handleWeightingChange(weighting.id, 'cap', e.target.value)}
                          />
                        </div>
                      </div>

                      {isEditing && (
                        <div className="flex gap-2 pt-2">
                          <Button 
                            size="sm" 
                            onClick={() => saveWeighting(weighting.id)}
                            disabled={updateWeightingMutation.isPending}
                          >
                            <Save className="h-4 w-4 mr-2" />
                            Save Changes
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
                  );
                })}
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>

      {/* Info Panel */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Configuration Guide
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <h4 className="font-semibold">Weight</h4>
              <p className="text-sm text-muted-foreground">
                How much this metric contributes to the overall PIV score (0.0 to 1.0)
              </p>
            </div>
            <div>
              <h4 className="font-semibold">Baseline</h4>
              <p className="text-sm text-muted-foreground">
                The expected performance level for normalization
              </p>
            </div>
            <div>
              <h4 className="font-semibold">Cap</h4>
              <p className="text-sm text-muted-foreground">
                Maximum contribution this metric can make to the final score
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}