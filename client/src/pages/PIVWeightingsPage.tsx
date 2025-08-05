import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Settings, Save, RotateCcw, Info } from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { PivWeighting, InsertPivWeighting } from "@shared/pivWeightings";

export default function PIVWeightingsPage() {
  const { toast } = useToast();
  const [editingWeights, setEditingWeights] = useState<Record<string, Partial<PivWeighting>>>({});
  
  const { data: weightings, isLoading } = useQuery<PivWeighting[]>({
    queryKey: ['/api/piv-weightings'],
  });

  const updateWeightingMutation = useMutation({
    mutationFn: async (data: { id: string; updates: Partial<PivWeighting> }) => {
      const response = await fetch(`/api/piv-weightings/${data.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data.updates),
      });
      if (!response.ok) throw new Error('Failed to update weighting');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/piv-weightings'] });
      setEditingWeights({});
      toast({ title: "Weightings updated successfully" });
    },
    onError: (error) => {
      toast({ 
        title: "Update failed", 
        description: error.message, 
        variant: "destructive" 
      });
    },
  });

  const resetToDefaultsMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/piv-weightings/reset', {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Failed to reset weightings');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/piv-weightings'] });
      setEditingWeights({});
      toast({ title: "Reset to default weightings" });
    },
  });

  const handleWeightChange = (id: string, field: string, value: string) => {
    setEditingWeights(prev => ({
      ...prev,
      [id]: {
        ...prev[id],
        [field]: value,
      }
    }));
  };

  const saveWeighting = (id: string) => {
    const updates = editingWeights[id];
    if (!updates) return;
    
    updateWeightingMutation.mutate({ id, updates });
  };

  const groupedWeightings = weightings?.reduce((acc, weighting) => {
    if (!acc[weighting.role]) acc[weighting.role] = [];
    acc[weighting.role].push(weighting);
    return acc;
  }, {} as Record<string, PivWeighting[]>) || {};

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center gap-2 mb-6">
          <Settings className="h-6 w-6" />
          <h1 className="text-3xl font-bold">PIV Weightings Management</h1>
        </div>
        <div className="text-center py-8">Loading weightings...</div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Settings className="h-6 w-6" />
          <h1 className="text-3xl font-bold">PIV Weightings Management</h1>
        </div>
        <Button 
          variant="outline" 
          onClick={() => resetToDefaultsMutation.mutate()}
          disabled={resetToDefaultsMutation.isPending}
          className="flex items-center gap-2"
        >
          <RotateCcw className="h-4 w-4" />
          Reset to Defaults
        </Button>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Info className="h-5 w-5" />
            <CardTitle>PIV Calculation Control</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Manage PIV calculation weights for each role. Changes apply immediately to live calculations.
            Weights must sum to 1.0 per role. Baselines are event-wide normalization values.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <strong>Weight:</strong> Percentage contribution to final PIV (0.0-1.0)
            </div>
            <div>
              <strong>Baseline:</strong> Event normalization value (e.g., 5000 for utility damage)
            </div>
            <div>
              <strong>Cap:</strong> Maximum allowed value for the metric (prevents inflation)
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="Support" className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          {Object.keys(groupedWeightings).map(role => (
            <TabsTrigger key={role} value={role}>
              {role}
            </TabsTrigger>
          ))}
        </TabsList>

        {Object.entries(groupedWeightings).map(([role, roleWeightings]) => (
          <TabsContent key={role} value={role}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {role} Role Weightings
                  <Badge variant="secondary">
                    Total: {roleWeightings.reduce((sum, w) => sum + parseFloat(w.weight), 0).toFixed(3)}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Metric</TableHead>
                      <TableHead>Weight</TableHead>
                      <TableHead>Baseline</TableHead>
                      <TableHead>Cap</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {roleWeightings.map((weighting) => {
                      const isEditing = editingWeights[weighting.id];
                      return (
                        <TableRow key={weighting.id}>
                          <TableCell className="font-medium">
                            {weighting.metricName}
                          </TableCell>
                          <TableCell>
                            {isEditing ? (
                              <Input
                                type="number"
                                step="0.001"
                                min="0"
                                max="1"
                                value={isEditing.weight || weighting.weight}
                                onChange={(e) => handleWeightChange(weighting.id, 'weight', e.target.value)}
                                className="w-20"
                              />
                            ) : (
                              <Badge variant="outline">{weighting.weight}</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            {isEditing ? (
                              <Input
                                type="number"
                                value={isEditing.baseline || weighting.baseline || ''}
                                onChange={(e) => handleWeightChange(weighting.id, 'baseline', e.target.value)}
                                className="w-24"
                                placeholder="Auto"
                              />
                            ) : (
                              weighting.baseline || 'Auto'
                            )}
                          </TableCell>
                          <TableCell>
                            {isEditing ? (
                              <Input
                                type="number"
                                step="0.001"
                                value={isEditing.cap || weighting.cap || ''}
                                onChange={(e) => handleWeightChange(weighting.id, 'cap', e.target.value)}
                                className="w-20"
                                placeholder="None"
                              />
                            ) : (
                              weighting.cap || 'None'
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {weighting.description}
                          </TableCell>
                          <TableCell>
                            {isEditing ? (
                              <div className="flex gap-2">
                                <Button 
                                  size="sm" 
                                  onClick={() => saveWeighting(weighting.id)}
                                  disabled={updateWeightingMutation.isPending}
                                >
                                  <Save className="h-3 w-3" />
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  onClick={() => {
                                    const newEditing = { ...editingWeights };
                                    delete newEditing[weighting.id];
                                    setEditingWeights(newEditing);
                                  }}
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button 
                                size="sm" 
                                variant="outline"
                                onClick={() => handleWeightChange(weighting.id, 'weight', weighting.weight)}
                              >
                                Edit
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}