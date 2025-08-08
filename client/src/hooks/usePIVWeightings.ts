// PIV Weightings Management Hook - Frontend state management for weighting system

import { useState, useEffect, useCallback } from 'react';
import { 
  WeightingSystemState, 
  PIVFormulaWeights, 
  PIVComponent, 
  PIVPresetConfig,
  DEFAULT_PRESETS,
  PIVCalculationBreakdown
} from '@shared/pivWeightingTypes';
import { ENHANCED_PIV_COMPONENTS } from '@shared/pivWeightingCalculations';
import { useToast } from '@/hooks/use-toast';

const STORAGE_KEY = 'piv-weighting-system';

// Initial state with default values
const createInitialState = (): WeightingSystemState => {
  return {
    formulaWeights: {
      rcsWeight: 0.5, // Legacy - use roleSpecificWeights instead
      basicScoreWeight: 0.5, // Legacy - use roleSpecificWeights instead
      icfMultiplier: 1.0,
      scAdditive: 0.0,
      osmMultiplier: 1.0,
      // Role-specific RCS vs BasicScore weighting
      roleSpecificWeights: {
        AWP: { rcsWeight: 0.6, basicScoreWeight: 0.4 },
        Spacetaker: { rcsWeight: 0.5, basicScoreWeight: 0.5 },
        Lurker: { rcsWeight: 0.4, basicScoreWeight: 0.6 },
        Support: { rcsWeight: 0.3, basicScoreWeight: 0.7 },
        Anchor: { rcsWeight: 0.4, basicScoreWeight: 0.6 },
        IGL: { rcsWeight: 0.2, basicScoreWeight: 0.8 }
      }
    },
    componentWeights: ENHANCED_PIV_COMPONENTS.reduce((acc, comp) => {
      acc[comp.id] = comp;
      return acc;
    }, {} as Record<string, PIVComponent>),
    activePreset: 'balanced',
    presets: DEFAULT_PRESETS,
    lastModified: new Date().toISOString()
  };
};

export function usePIVWeightings() {
  const [state, setState] = useState<WeightingSystemState>(createInitialState);
  const [previewPlayers, setPreviewPlayers] = useState<PIVCalculationBreakdown[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  // Load state from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const parsedState = JSON.parse(stored);
        setState({
          ...createInitialState(),
          ...parsedState,
          // Ensure we have all components even if new ones were added
          componentWeights: {
            ...createInitialState().componentWeights,
            ...parsedState.componentWeights
          }
        });
      } catch (error) {
        console.error('Error loading PIV weightings from localStorage:', error);
        toast({
          title: "Error Loading Settings",
          description: "Using default PIV weightings",
          variant: "destructive"
        });
      }
    }
  }, [toast]);

  // Save state to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  // Update formula weights
  const updateFormulaWeights = useCallback((weights: Partial<PIVFormulaWeights>) => {
    setState(prev => ({
      ...prev,
      formulaWeights: { ...prev.formulaWeights, ...weights },
      lastModified: new Date().toISOString(),
      activePreset: null // Clear active preset when manually editing
    }));
  }, []);

  // Update individual component weight
  const updateComponentWeight = useCallback((componentId: string, updates: Partial<PIVComponent>) => {
    setState(prev => {
      const component = prev.componentWeights[componentId];
      if (!component) return prev;

      // Auto-balance weights within the same component group when weight is updated
      if (updates.weight !== undefined) {
        const sameComponentIds = Object.keys(prev.componentWeights).filter(id => 
          prev.componentWeights[id].component === component.component
        );
        
        if (sameComponentIds.length > 1) {
          // Calculate remaining weight to distribute among other components  
          const newWeight = updates.weight;
          const remainingWeight = Math.max(0, 1.0 - newWeight);
          const otherIds = sameComponentIds.filter(id => id !== componentId);
          const currentOtherTotal = otherIds.reduce((sum, id) => sum + prev.componentWeights[id].weight, 0);
          
          // Proportionally redistribute weights among other components
          const updatedWeights = { ...prev.componentWeights };
          updatedWeights[componentId] = { ...component, ...updates };
          
          if (currentOtherTotal > 0 && remainingWeight >= 0) {
            otherIds.forEach(id => {
              const proportion = prev.componentWeights[id].weight / currentOtherTotal;
              updatedWeights[id] = {
                ...prev.componentWeights[id],
                weight: Math.max(0.01, proportion * remainingWeight) // Minimum 0.01 to prevent zeros
              };
            });
          } else if (remainingWeight >= 0) {
            // If no existing weights, distribute equally
            const equalWeight = remainingWeight / otherIds.length;
            otherIds.forEach(id => {
              updatedWeights[id] = {
                ...prev.componentWeights[id],
                weight: Math.max(0.01, equalWeight)
              };
            });
          }
          
          return {
            ...prev,
            componentWeights: updatedWeights,
            lastModified: new Date().toISOString(),
            activePreset: null
          };
        }
      }

      // Regular update for baseline or single-component weights
      return {
        ...prev,
        componentWeights: {
          ...prev.componentWeights,
          [componentId]: { ...component, ...updates }
        },
        lastModified: new Date().toISOString(),
        activePreset: null
      };
    });
  }, []);

  // Apply preset configuration
  const applyPreset = useCallback((presetId: string) => {
    const preset = state.presets.find(p => p.id === presetId);
    if (!preset) {
      toast({
        title: "Preset Not Found",
        description: `Preset "${presetId}" could not be found`,
        variant: "destructive"
      });
      return;
    }

    setState(prev => {
      const newComponentWeights = { ...prev.componentWeights };
      
      // Apply component overrides from preset
      Object.entries(preset.componentOverrides).forEach(([componentId, overrides]) => {
        if (newComponentWeights[componentId]) {
          newComponentWeights[componentId] = {
            ...newComponentWeights[componentId],
            ...overrides
          };
        }
      });

      return {
        ...prev,
        formulaWeights: preset.formulaWeights,
        componentWeights: newComponentWeights,
        activePreset: presetId,
        lastModified: new Date().toISOString()
      };
    });

    toast({
      title: "Preset Applied",
      description: `"${preset.name}" configuration loaded successfully`,
    });
  }, [state.presets, toast]);

  // Save current configuration as new preset
  const saveAsPreset = useCallback((name: string, description: string) => {
    const newPreset: PIVPresetConfig = {
      id: `custom-${Date.now()}`,
      name,
      description,
      formulaWeights: state.formulaWeights,
      componentOverrides: {},
      author: 'User',
      dateCreated: new Date().toISOString()
    };

    // Calculate component overrides compared to defaults
    const defaultComponents = createInitialState().componentWeights;
    Object.entries(state.componentWeights).forEach(([id, component]) => {
      const defaultComponent = defaultComponents[id];
      if (defaultComponent && (
        component.weight !== defaultComponent.weight || 
        component.baseline !== defaultComponent.baseline
      )) {
        newPreset.componentOverrides[id] = {
          weight: component.weight,
          baseline: component.baseline
        };
      }
    });

    setState(prev => ({
      ...prev,
      presets: [...prev.presets, newPreset],
      activePreset: newPreset.id,
      lastModified: new Date().toISOString()
    }));

    toast({
      title: "Preset Saved",
      description: `"${name}" configuration saved successfully`,
    });
  }, [state, toast]);

  // Delete custom preset
  const deletePreset = useCallback((presetId: string) => {
    const preset = state.presets.find(p => p.id === presetId);
    if (!preset) return;

    if (!presetId.startsWith('custom-')) {
      toast({
        title: "Cannot Delete",
        description: "Default presets cannot be deleted",
        variant: "destructive"
      });
      return;
    }

    setState(prev => ({
      ...prev,
      presets: prev.presets.filter(p => p.id !== presetId),
      activePreset: prev.activePreset === presetId ? null : prev.activePreset,
      lastModified: new Date().toISOString()
    }));

    toast({
      title: "Preset Deleted", 
      description: `"${preset.name}" has been removed`,
    });
  }, [state.presets, toast]);

  // Reset to defaults
  const resetToDefaults = useCallback(() => {
    setState(createInitialState());
    toast({
      title: "Reset Complete",
      description: "PIV weightings restored to default values",
    });
  }, [toast]);

  // Get preview calculation for specific players
  const getPreviewCalculation = useCallback(async (playerNames?: string[]) => {
    setIsLoading(true);
    try {
      // Call backend with current weightings to get preview calculations
      const response = await fetch('/api/players/piv-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          formulaWeights: state.formulaWeights,
          componentWeights: Object.values(state.componentWeights),
          playerNames: playerNames || [] // If empty, backend selects sample players
        })
      });

      if (!response.ok) {
        throw new Error('Failed to fetch PIV preview');
      }

      const breakdown: PIVCalculationBreakdown[] = await response.json();
      setPreviewPlayers(breakdown);
      return breakdown;
    } catch (error) {
      console.error('Error getting PIV preview:', error);
      toast({
        title: "Preview Error",
        description: "Failed to calculate PIV preview",
        variant: "destructive"
      });
      return [];
    } finally {
      setIsLoading(false);
    }
  }, [state, toast]);

  // Export configuration
  const exportConfiguration = useCallback(() => {
    const exportData = {
      ...state,
      exportDate: new Date().toISOString(),
      version: '1.0'
    };
    
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `piv-weightings-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [state]);

  // Import configuration
  const importConfiguration = useCallback((jsonString: string) => {
    try {
      const importedData = JSON.parse(jsonString);
      
      // Validate structure
      if (!importedData.formulaWeights || !importedData.componentWeights) {
        throw new Error('Invalid configuration format');
      }

      setState({
        ...createInitialState(),
        ...importedData,
        lastModified: new Date().toISOString()
      });

      toast({
        title: "Import Successful",
        description: "PIV weightings configuration imported",
      });
    } catch (error) {
      console.error('Error importing configuration:', error);
      toast({
        title: "Import Failed",
        description: "Invalid configuration file",
        variant: "destructive"
      });
    }
  }, [toast]);

  return {
    // State
    state,
    previewPlayers,
    isLoading,
    
    // Actions
    updateFormulaWeights,
    updateComponentWeight,
    applyPreset,
    saveAsPreset,
    deletePreset,
    resetToDefaults,
    getPreviewCalculation,
    exportConfiguration,
    importConfiguration,

    // Computed values
    hasUnsavedChanges: state.activePreset === null,
    totalComponents: Object.keys(state.componentWeights).length
  };
}