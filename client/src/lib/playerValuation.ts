/**
 * Player Valuation System
 * Calculates Value Rating to identify underpriced players
 */

export interface PlayerValuation {
  price: number;
  piv: number;
  pricePerPIV: number;
  valueRating: number; // 0-100 scale: 100 = best value, 50 = fair, 0 = worst value
  valueTier: 'bargain' | 'good_value' | 'fair' | 'expensive' | 'overpriced';
}

/**
 * Calculate Quality-Adjusted Value Rating for a player
 * 
 * Formula: Value Rating = (60% Performance Score) + (40% Efficiency Score)
 * 
 * Performance Score (0-100): Based on absolute PIV
 *   - PIV × 50 (PIV 2.0 = 100, PIV 1.0 = 50, PIV 0.5 = 25)
 * 
 * Efficiency Score (0-100): Price efficiency relative to league average
 *   - Better than average = higher score
 *   - League average = 50
 *   - Worse than average = lower score
 * 
 * Value Tiers:
 * - Score 80-100 = Bargain (exceptional quality-adjusted value)
 * - Score 60-80 = Good Value
 * - Score 40-60 = Fair
 * - Score 25-40 = Expensive
 * - Score 0-25 = Overpriced
 */
export function calculatePlayerValuation(
  playerPrice: number,
  playerPIV: number,
  allPlayers: Array<{ price?: number; piv?: number; authenticPIV?: number }>
): PlayerValuation {
  // Filter players with both price and PIV data (use piv or authenticPIV)
  const playersWithData = allPlayers.filter(
    p => {
      const pivValue = p.piv || p.authenticPIV;
      return p.price && p.price > 0 && pivValue && pivValue > 0;
    }
  );

  // Calculate league average Price Per PIV
  const pricePerPIVValues = playersWithData.map(
    p => {
      const pivValue = p.piv || p.authenticPIV || 0;
      return p.price! / pivValue;
    }
  );
  
  const leagueAvgPricePerPIV = pricePerPIVValues.length > 0
    ? pricePerPIVValues.reduce((sum, val) => sum + val, 0) / pricePerPIVValues.length
    : 50000; // Fallback if no data

  // Calculate player's Price Per PIV
  const playerPricePerPIV = playerPrice > 0 && playerPIV > 0 
    ? playerPrice / playerPIV 
    : playerPrice === 0 ? 0 : Infinity;

  // Calculate Quality-Adjusted Value Rating
  let valueRating: number;
  
  if (playerPrice === 0 && playerPIV > 0) {
    // Free players with PIV = ultimate value (100)
    valueRating = 100;
  } else if (playerPricePerPIV === Infinity || playerPIV === 0) {
    // No PIV = no value
    valueRating = 0;
  } else {
    // 1. Performance Score (0-100): PIV × 50
    // PIV 2.0 = 100, PIV 1.0 = 50, PIV 0.5 = 25
    const performanceScore = Math.min(100, playerPIV * 50);
    
    // 2. Efficiency Score (0-100): Price efficiency relative to league average
    // Ratio = 1.0 (equal to avg) = 50
    // Ratio = 0.5 (half the avg, very efficient) = 100
    // Ratio = 1.5 (1.5x the avg, inefficient) = 0
    const efficiencyRatio = playerPricePerPIV / leagueAvgPricePerPIV;
    const efficiencyScore = Math.max(0, Math.min(100, 150 - efficiencyRatio * 100));
    
    // 3. Quality-Adjusted Value: 60% Performance + 40% Efficiency
    valueRating = (performanceScore * 0.6) + (efficiencyScore * 0.4);
    valueRating = Math.round(valueRating);
    
    // Debug logging for first few calculations (only in development)
    if (import.meta.env.DEV && playerPrice > 0 && Math.random() < 0.05) {
      console.log(`💎 Value Calc - Price: $${(playerPrice/1000).toFixed(0)}K, PIV: ${playerPIV.toFixed(2)}, Performance: ${performanceScore.toFixed(0)}, Efficiency: ${efficiencyScore.toFixed(0)}, Final: ${valueRating}`);
    }
  }

  // Determine value tier (updated for 0-100 scale)
  let valueTier: PlayerValuation['valueTier'];
  if (valueRating >= 80) {
    valueTier = 'bargain';
  } else if (valueRating >= 60) {
    valueTier = 'good_value';
  } else if (valueRating >= 40) {
    valueTier = 'fair';
  } else if (valueRating >= 25) {
    valueTier = 'expensive';
  } else {
    valueTier = 'overpriced';
  }

  return {
    price: playerPrice,
    piv: playerPIV,
    pricePerPIV: playerPricePerPIV,
    valueRating,
    valueTier
  };
}

/**
 * Format contract price for display
 */
export function formatContractPrice(price: number): string {
  if (price >= 1000000) {
    return `$${(price / 1000000).toFixed(1)}M`;
  } else if (price >= 1000) {
    return `$${(price / 1000).toFixed(0)}K`;
  }
  return `$${price}`;
}

/**
 * Get color for value tier
 */
export function getValueTierColor(tier: PlayerValuation['valueTier']): string {
  switch (tier) {
    case 'bargain':
      return 'text-green-400';
    case 'good_value':
      return 'text-blue-400';
    case 'fair':
      return 'text-gray-400';
    case 'expensive':
      return 'text-orange-400';
    case 'overpriced':
      return 'text-red-400';
  }
}

/**
 * Get label for value tier
 */
export function getValueTierLabel(tier: PlayerValuation['valueTier']): string {
  switch (tier) {
    case 'bargain':
      return 'Bargain';
    case 'good_value':
      return 'Good Value';
    case 'fair':
      return 'Fair Price';
    case 'expensive':
      return 'Expensive';
    case 'overpriced':
      return 'Overpriced';
  }
}
