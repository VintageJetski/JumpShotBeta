import { storage } from './storage';
import { RoundData, TeamRoundMetrics } from '@shared/schema';
import { processRoundData } from './roundAnalytics';

/**
 * Loads round data from CSV and processes it into team metrics
 * This function should be called during app initialization
 */
export async function initializeRoundData(): Promise<void> {
  try {
    console.log('Loading and processing round data...');
    
    // Process round data using the centralized function
    const processedMetrics = await processRoundData();
    
    // Store the processed metrics map in storage
    await storage.setProcessedRoundMetrics(processedMetrics);
    
    console.log(`Stored processed metrics for ${processedMetrics.size} teams`);
    console.log('Round data processing complete');
  } catch (error) {
    console.error('Error loading round data:', error);
  }
}