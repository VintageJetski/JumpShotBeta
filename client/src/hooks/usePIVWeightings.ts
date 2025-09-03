// PIV Weightings Management Hook - Frontend state management for weighting system

import { useState, useEffect, useCallback, useRef } from 'react';
import { 
  WeightingSystemState, 
  PIVFormulaWeights, 
  PIVComponent, 
  PIVPresetConfig,
  DEFAULT_PRESETS,
  PIVCalculationBreakdown
} from '@shared/pivWeightingTypes';
import { completePivWeightings } from '@shared/pivWeightings';
import { useToast } from '@/hooks/use-toast';
import { queryClient } from '@/lib/queryClient';

const STORAGE_KEY = 'piv-weighting-system';

// Temporary minimal initial state - will be replaced by saved data
const createMinimalInitialState = (): WeightingSystemState => {
  return {
    formulaWeights: {
      rcsWeight: 0.5,
      basicScoreWeight: 0.5,
      icfMultiplier: 1.0,
      scAdditive: 0.0,
      osmMultiplier: 1.0,
      roleSpecificWeights: {
        AWP: { rcsWeight: 0.5, basicScoreWeight: 0.5 },
        Spacetaker: { rcsWeight: 0.5, basicScoreWeight: 0.5 },
        Lurker: { rcsWeight: 0.5, basicScoreWeight: 0.5 },
        Support: { rcsWeight: 0.5, basicScoreWeight: 0.5 },
        Anchor: { rcsWeight: 0.5, basicScoreWeight: 0.5 },
        Rotator: { rcsWeight: 0.5, basicScoreWeight: 0.5 },
        IGL: { rcsWeight: 0.5, basicScoreWeight: 0.5 }
      }
    },
    componentWeights: completePivWeightings.reduce((acc, comp) => {
      acc[comp.id] = comp;
      return acc;
    }, {} as Record<string, PIVComponent>),
    activePreset: null,
    presets: DEFAULT_PRESETS,
    lastModified: new Date().toISOString()
  };
};

export function usePIVWeightings() {
  const [state, setState] = useState<WeightingSystemState>(createMinimalInitialState);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [hasAuthenticData, setHasAuthenticData] = useState(false);
  const [draftWeights, setDraftWeights] = useState<PIVFormulaWeights | null>(null);
  const [previewPlayers, setPreviewPlayers] = useState<PIVCalculationBreakdown[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const { toast } = useToast();
  
  // Ref to always get latest draftWeights - fixes React closure bug
  const draftWeightsRef = useRef<PIVFormulaWeights | null>(null);
  draftWeightsRef.current = draftWeights;

  // Load saved weightings from backend on mount
  useEffect(() => {
    if (isEditing || draftWeights) {
      console.log('🛡️ Prevented weight reload - user has unsaved changes');
      return; // Don't reload while user is editing or has draft changes
    }
    
    const loadSavedWeightings = async () => {
      try {
        const response = await fetch('/api/piv-weightings');
        if (response.ok) {
          const savedData = await response.json();
          setState({
            formulaWeights: savedData.formulaWeights,
            componentWeights: savedData.componentWeights,
            activePreset: 'balanced',
            presets: DEFAULT_PRESETS,
            lastModified: new Date().toISOString()
          });
          setDraftWeights(null);     // Clear any draft state
          setIsEditing(false);       // Reset edit mode
          setIsDataLoaded(true);
          setHasAuthenticData(true);
          console.log('✅ Loaded authentic saved PIV weightings from backend');
        } else {
          console.error('❌ No saved PIV weightings found - using minimal state');
          setIsDataLoaded(true);
          setHasAuthenticData(false);
        }
      } catch (error) {
        console.error('Error loading saved weightings:', error);
        setIsDataLoaded(true);
        setHasAuthenticData(false);
      }
    };
    
    loadSavedWeightings();
  }, [isEditing, draftWeights]); // Add dependencies to prevent wiping changes

  // Update formula weights
  const updateFormulaWeights = useCallback((weights: Partial<PIVFormulaWeights>) => {
    console.log('🔧 updateFormulaWeights called with:', weights.roleSpecificWeights?.AWP);
    console.log('   State exists:', !!state);
    console.log('   isEditing:', isEditing);
    console.log('   draftWeights exists:', !!draftWeights);
    
    if (!state) {
      console.log('   ❌ No state, returning early');
      return;
    }
    
    // Only create draftWeights if it doesn't exist yet (prevents overwriting)
    if (!draftWeights) {
      console.log('   🎬 Creating initial draftWeights from state');
      setDraftWeights(state.formulaWeights);
    }
    
    // Set editing mode if not already set
    if (!isEditing) {
      console.log('   🎬 Setting isEditing=true');
      setIsEditing(true);
    }
    
    console.log('   📝 Updating draftWeights with new weights...');
    setDraftWeights(prev => {
      const currentDraft = prev || state.formulaWeights;
      console.log('   📋 Previous draftWeights AWP:', currentDraft?.roleSpecificWeights?.AWP);
      const newDraft = { ...currentDraft, ...weights };
      console.log('   ✅ New draftWeights AWP:', newDraft.roleSpecificWeights?.AWP);
      return newDraft;
    });
  }, [isEditing, draftWeights, state?.formulaWeights, state]);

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

    // Calculate component overrides compared to base components
    const defaultComponents = completePivWeightings.reduce((acc, comp) => {
      acc[comp.id] = comp;
      return acc;
    }, {} as Record<string, PIVComponent>);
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

  // Reset to minimal state (no hardcoded defaults)
  const resetToDefaults = useCallback(() => {
    setState(createMinimalInitialState());
    toast({
      title: "Reset Complete",
      description: "PIV weightings reset to balanced baseline",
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
        ...createMinimalInitialState(),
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

  // Save current configuration as global defaults
  const saveAsGlobalDefaults = useCallback(async () => {
    setIsLoading(true);
    
    console.log('🔥 SAVE DEBUG:');
    console.log('   draftWeights exists:', !!draftWeights);
    console.log('   draftWeights AWP (direct):', draftWeights?.roleSpecificWeights?.AWP);
    console.log('   draftWeightsRef.current exists:', !!draftWeightsRef.current);
    console.log('   draftWeightsRef.current AWP:', draftWeightsRef.current?.roleSpecificWeights?.AWP);
    console.log('   state.formulaWeights exists:', !!state.formulaWeights);
    console.log('   state.formulaWeights AWP:', state.formulaWeights?.roleSpecificWeights?.AWP);
    
    // Use ref to get absolutely latest draftWeights - fixes React closure bug
    const latestDraftWeights = draftWeightsRef.current;
    const formulaWeightsToSave = latestDraftWeights || state.formulaWeights;
    
    console.log('   Using formulaWeights:', formulaWeightsToSave === latestDraftWeights ? 'draftWeights' : 'state.formulaWeights');
    console.log('   formulaWeightsToSave AWP:', formulaWeightsToSave?.roleSpecificWeights?.AWP);
    
    if (formulaWeightsToSave && formulaWeightsToSave.roleSpecificWeights) {
      console.log('   AWP weights being sent:', formulaWeightsToSave.roleSpecificWeights.AWP);
    } else {
      console.log('   ❌ NO roleSpecificWeights in formulaWeights!');
    }
    
    try {
      console.log('🚀 About to send PUT request to /api/piv-weightings');
      const response = await fetch('/api/piv-weightings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          componentWeights: state.componentWeights,
          formulaWeights: formulaWeightsToSave
        })
      });
      
      console.log('📡 PUT response status:', response.status, response.ok);
      
      if (!response.ok) {
        throw new Error('Failed to save');
      }
      
      // Commit draft to live state
      if (draftWeights) {
        setState(prev => ({
          ...prev,
          formulaWeights: draftWeights,
          lastModified: new Date().toISOString(),
          activePreset: null
        }));
      }
      setDraftWeights(null);
      setIsEditing(false);
      
      // Invalidate Players page cache to show updated PIV calculations
      queryClient.invalidateQueries({ 
        predicate: (query) => query.queryKey[0] === "/api/players-with-piv"
      });
      
      toast({
        title: "Global Defaults Saved",
        description: "PIV weightings saved as new defaults for all users",
      });
    } catch (error) {
      console.error('Error saving global defaults:', error);
      toast({
        title: "Save Failed",
        description: "Could not save PIV weightings as global defaults",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  }, [state.componentWeights, state.formulaWeights, draftWeights, toast, queryClient]);

  // Return draft weights when editing, live weights otherwise  
  const currentWeights = isEditing && draftWeights ? draftWeights : state.formulaWeights;
  const currentState = { ...state, formulaWeights: currentWeights };

  return {
    // State
    state: currentState,
    previewPlayers,
    isLoading,
    isEditing,
    isDataLoaded,
    hasAuthenticData,
    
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
    saveAsGlobalDefaults,
    cancelEdit: () => {
      setDraftWeights(null);
      setIsEditing(false);
    },

    // Computed values
    hasUnsavedChanges: state.activePreset === null || isEditing,
    totalComponents: Object.keys(state.componentWeights).length
  };
}