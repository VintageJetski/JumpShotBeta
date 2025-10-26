import { PIVFormulaWeights } from '../livePIVCalculator.js';

/**
 * Loads saved PIV weights from shared/pivWeightings.ts file by parsing file content
 * This ensures all endpoints use the same custom weights saved by the PIV Weighting System
 * Avoids Node's ESM module cache by reading and parsing the file directly on every request
 * 
 * Returns both formula weights (ICF, SC, OSM, roleSpecificWeights) and component weights
 */
export async function loadSavedPIVWeights(): Promise<{
  formulaWeights: PIVFormulaWeights;
  componentWeights: Record<string, any>;
}> {
  const fs = await import('fs/promises');
  const path = await import('path');
  const filePath = path.join(process.cwd(), 'shared', 'pivWeightings.ts');
  
  try {
    const fileContent = await fs.readFile(filePath, 'utf-8');
    
    console.log('🔄 Loading saved PIV weights from file (avoiding module cache)...');
    
    // Extract pivFormulaWeights object values using regex
    const icfMatch = fileContent.match(/icfMultiplier:\s*([0-9.]+)/);
    const scMatch = fileContent.match(/scAdditive:\s*([0-9.-]+)/);
    const osmMatch = fileContent.match(/osmMultiplier:\s*([0-9.]+)/);
    
    const icfMultiplier = icfMatch ? parseFloat(icfMatch[1]) : 1.0;
    const scAdditive = scMatch ? parseFloat(scMatch[1]) : 0.0;
    const osmMultiplier = osmMatch ? parseFloat(osmMatch[1]) : 1.0;
    
    // Extract roleSpecific Weights object using regex
    const roleWeightsMatch = fileContent.match(/export let roleSpecificWeights: any = ({[\s\S]*?^});/m);
    let roleSpecificWeights = null;
    
    if (roleWeightsMatch && roleWeightsMatch[1]) {
      try {
        // Convert object literal to JSON
        let roleWeightsStr = roleWeightsMatch[1]
          .replace(/\/\/.*$/gm, '') // Remove comments
          .replace(/'/g, '"') // Replace single quotes
          .replace(/,(\s*[}\]])/g, '$1') // Remove trailing commas
          .replace(/(\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":'); // Quote keys
        
        roleSpecificWeights = JSON.parse(roleWeightsStr);
        console.log(`✅ Loaded ${Object.keys(roleSpecificWeights).length} role-specific weights`);
      } catch (parseError) {
        console.error('❌ Failed to parse roleSpecificWeights, using null:', parseError);
        roleSpecificWeights = null;
      }
    }
    
    const formulaWeights: PIVFormulaWeights = {
      rcsWeight: 0.5,
      basicScoreWeight: 0.5,
      icfMultiplier,
      scAdditive,
      osmMultiplier,
      roleSpecificWeights
    };
    
    console.log(`✅ Loaded formula weights: ICF=${formulaWeights.icfMultiplier}, SC=${formulaWeights.scAdditive}, OSM=${formulaWeights.osmMultiplier}`);
    
    // Extract completePivWeightings array using regex
    // This is the most complex part - we need to extract the entire array
    const arrayMatch = fileContent.match(/export const completePivWeightings.*?=\s*(\[[\s\S]*?\n\]);/);
    
    if (!arrayMatch || !arrayMatch[1]) {
      console.error('❌ Failed to find completePivWeightings array in file');
      throw new Error('Could not parse component weights from file');
    }
    
    // Convert TypeScript array to JSON
    let arrayLiteral = arrayMatch[1]
      .replace(/\/\/.*$/gm, '') // Remove single-line comments
      .replace(/\/\*[\s\S]*?\*\//g, '') // Remove multi-line comments
      .replace(/'/g, '"') // Replace single quotes with double quotes
      .replace(/,(\s*[}\]])/g, '$1') // Remove trailing commas
      .replace(/(\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":'); // Quote bare property keys
    
    let componentArray: any[];
    try {
      componentArray = JSON.parse(arrayLiteral);
      console.log(`✅ Successfully parsed ${componentArray.length} component weights from file (no cache)`);
    } catch (parseError) {
      console.error('❌ Failed to parse component weights array:', parseError);
      console.error('   Array literal sample:', arrayLiteral.substring(0, 500));
      throw new Error('Component weight parsing failed - cannot proceed with stale cache');
    }
    
    // Build component weights map
    const componentWeights: Record<string, any> = {};
    componentArray.forEach((comp: any) => {
      componentWeights[comp.id] = comp;
    });
    
    console.log(`✅ Total component weights loaded: ${Object.keys(componentWeights).length}`);
    
    return {
      formulaWeights,
      componentWeights
    };
  } catch (error) {
    console.error('❌ Error loading saved PIV weights:', error);
    throw new Error('Failed to load saved PIV weights from file: ' + (error as Error).message);
  }
}
