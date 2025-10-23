/**
 * TIR Weightings System - Dynamic Team Impact Rating Configuration
 * 
 * This file serves as the source of truth for all TIR calculations across the entire application.
 * Any changes to these weightings will immediately affect all team calculations site-wide.
 * 
 * Architecture mirrors PIV Weightings system for consistency.
 */

import { z } from 'zod';

// Base TIR Component Weights Schema
export const TIRComponentWeightsSchema = z.object({
  // Step 1: Base TIR Calculation Weights (should sum to 100%)
  individualPIVWeight: z.number().min(0).max(100).default(45), // Sum of all player PIV scores
  
  // Synergy Multiplier Component Weights (should sum to 100%)
  tradeNetworkWeight: z.number().min(0).max(100).default(30),  // Trade kill efficiency
  utilityCoordinationWeight: z.number().min(0).max(100).default(25), // Assisted flashes coordination
  roleBalanceWeight: z.number().min(0).max(100).default(25),   // Role composition balance
  closerIndexWeight: z.number().min(0).max(100).default(20),   // 1v1 clutch win rate (ability to close rounds)
  
  // Step 2: Economic Performance Modifier Configuration
  economicModifierEnabled: z.boolean().default(true),
  economicBaseMultiplier: z.number().min(0.5).max(1.5).default(0.9), // Base: TIR × (0.9 + ...)
  economicEfficiencyMultiplier: z.number().min(0).max(0.5).default(0.2), // Economic × 0.2
  
  // Pistol Round Performance Weight
  pistolRoundWeight: z.number().min(0).max(1).default(0.6), // 60% pistol performance
  buyRoundWeight: z.number().min(0).max(1).default(0.4),    // 40% full buy performance
  
  // Step 3: Anti-Synergy Penalty Multipliers
  antiSynergyEnabled: z.boolean().default(true),
  noIGLPenalty: z.number().min(0.5).max(1).default(0.75),      // Missing IGL: ×0.75 (severe)
  missingAWPPenalty: z.number().min(0.8).max(1).default(0.92), // Missing AWP: ×0.92
  missingAnchorPenalty: z.number().min(0.8).max(1).default(0.88), // Missing Anchor: ×0.88
  missingSpacetakerPenalty: z.number().min(0.7).max(1).default(0.82), // Missing Spacetaker: ×0.82 (critical)
  
  // Role Synergy Coefficients
  roleSynergyEnabled: z.boolean().default(true),
  spacetakerSupportSynergy: z.number().min(1).max(1.5).default(1.25), // High synergy pair
  awpSpacetakerSynergy: z.number().min(1).max(1.5).default(1.20),
  anchorIGLSynergy: z.number().min(1).max(1.5).default(1.15),
  iglSupportSynergy: z.number().min(1).max(1.5).default(1.30), // Highest coordination
  supportSpacetakerSynergy: z.number().min(1).max(1.5).default(1.25),
  
  // TIR Scale Configuration
  finalTIRScaleDivisor: z.number().min(1).max(15).default(8.5), // (Final_TIR / 8.5) × 100
  tirScaleMultiplier: z.number().min(50).max(150).default(100), // × 100 for 0-100 scale
});

export type TIRComponentWeights = z.infer<typeof TIRComponentWeightsSchema>;

// Default TIR Weightings - Source of Truth
export const DEFAULT_TIR_WEIGHTINGS: TIRComponentWeights = {
  // Step 1: Base TIR Components
  individualPIVWeight: 45,
  
  // Synergy Multiplier Components (Total: 100%)
  tradeNetworkWeight: 30,
  utilityCoordinationWeight: 25,
  roleBalanceWeight: 25,
  closerIndexWeight: 20,
  
  // Step 2: Economic Modifiers
  economicModifierEnabled: true,
  economicBaseMultiplier: 0.9,
  economicEfficiencyMultiplier: 0.2,
  pistolRoundWeight: 0.6,
  buyRoundWeight: 0.4,
  
  // Step 3: Anti-Synergy Penalties
  antiSynergyEnabled: true,
  noIGLPenalty: 0.75,
  missingAWPPenalty: 0.92,
  missingAnchorPenalty: 0.88,
  missingSpacetakerPenalty: 0.82,
  
  // Role Synergy Coefficients
  roleSynergyEnabled: true,
  spacetakerSupportSynergy: 1.25,
  awpSpacetakerSynergy: 1.20,
  anchorIGLSynergy: 1.15,
  iglSupportSynergy: 1.30,
  supportSpacetakerSynergy: 1.25,
  
  // TIR Scale - Divides final TIR value before scaling to 0-100 range
  finalTIRScaleDivisor: 8.5,  // Correct divisor for proper TIR scaling
  tirScaleMultiplier: 100,
};

// Current TIR Weightings - This gets updated by the frontend
let currentTIRWeightings: TIRComponentWeights | null = null;

// Getter for current TIR weightings
export function getCurrentTIRWeightings(): TIRComponentWeights {
  if (!currentTIRWeightings) {
    // Initialize with defaults on first access
    currentTIRWeightings = { ...DEFAULT_TIR_WEIGHTINGS };
    console.log('🔄 Initialized TIR weightings with defaults');
  }
  return { ...currentTIRWeightings };
}

// Setter for updating TIR weightings (used by frontend)
export function updateTIRWeightings(newWeightings: TIRComponentWeights): void {
  const validated = TIRComponentWeightsSchema.parse(newWeightings);
  currentTIRWeightings = { ...validated };
  console.log('🎯 TIR Weightings updated:', {
    pivWeight: validated.individualPIVWeight,
    tradeWeight: validated.tradeNetworkWeight,
    utilWeight: validated.utilityCoordinationWeight,
    roleWeight: validated.roleBalanceWeight,
    economicEnabled: validated.economicModifierEnabled,
    antiSynergyEnabled: validated.antiSynergyEnabled,
    scaleDivisor: validated.finalTIRScaleDivisor
  });
}

// Reset to defaults
export function resetTIRWeightingsToDefault(): void {
  currentTIRWeightings = { ...DEFAULT_TIR_WEIGHTINGS };
  console.log('🔄 TIR Weightings reset to defaults');
}

// Validation helpers
export function validateTIRComponentWeights(weights: Partial<TIRComponentWeights>): TIRComponentWeights {
  return TIRComponentWeightsSchema.parse({ ...currentTIRWeightings, ...weights });
}

// Calculate total synergy multiplier component weight (should equal 100%)
export function getTotalSynergyWeight(weights: TIRComponentWeights): number {
  return weights.tradeNetworkWeight + 
         weights.utilityCoordinationWeight + 
         weights.roleBalanceWeight +
         weights.closerIndexWeight;
}

// Legacy function name for backward compatibility
export function getTotalBaseWeight(weights: TIRComponentWeights): number {
  return getTotalSynergyWeight(weights);
}