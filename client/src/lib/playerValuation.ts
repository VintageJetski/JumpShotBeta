/**
 * Player Valuation System
 * Calculates Value Rating to identify underpriced players
 */

export interface PlayerValuation {
  contractPrice: number;
  piv: number;
  pricePerPIV: number;
  valueRating: number; // >100 = undervalued, =100 = fair, <100 = overvalued
  valueTier: 'bargain' | 'good_value' | 'fair' | 'expensive' | 'overpriced';
}

/**
 * Calculate Value Rating for a player
 * 
 * Formula: Value_Rating = (League_Avg_Price_Per_PIV / Player_Price_Per_PIV) × 100
 * 
 * - Score > 120 = Bargain (exceptional value)
 * - Score 100-120 = Good Value
 * - Score 80-100 = Fair
 * - Score 50-80 = Expensive
 * - Score < 50 = Overpriced
 */
export function calculatePlayerValuation(
  playerPrice: number,
  playerPIV: number,
  allPlayers: Array<{ contractPrice?: number; authenticPIV?: number }>
): PlayerValuation {
  // Filter players with both price and PIV data
  const playersWithData = allPlayers.filter(
    p => p.contractPrice && p.contractPrice > 0 && p.authenticPIV && p.authenticPIV > 0
  );

  // Calculate league average Price Per PIV
  const pricePerPIVValues = playersWithData.map(
    p => p.contractPrice! / p.authenticPIV!
  );
  
  const leagueAvgPricePerPIV = pricePerPIVValues.length > 0
    ? pricePerPIVValues.reduce((sum, val) => sum + val, 0) / pricePerPIVValues.length
    : 50000; // Fallback if no data

  // Calculate player's Price Per PIV
  // Free players (price=0) are treated as maximum value (Infinity rating)
  const playerPricePerPIV = playerPrice > 0 && playerPIV > 0 
    ? playerPrice / playerPIV 
    : playerPrice === 0 ? 0 : Infinity;

  // Calculate Value Rating
  // Free players get Infinity rating (ultimate bargain)
  let valueRating: number;
  if (playerPricePerPIV === 0) {
    valueRating = Infinity;  // Free players = ultimate bargain
  } else if (playerPricePerPIV === Infinity || playerPIV === 0) {
    valueRating = 0;  // No PIV = no value
  } else {
    valueRating = (leagueAvgPricePerPIV / playerPricePerPIV) * 100;
  }

  // Determine value tier
  let valueTier: PlayerValuation['valueTier'];
  if (valueRating >= 120) {
    valueTier = 'bargain';
  } else if (valueRating >= 100) {
    valueTier = 'good_value';
  } else if (valueRating >= 80) {
    valueTier = 'fair';
  } else if (valueRating >= 50) {
    valueTier = 'expensive';
  } else {
    valueTier = 'overpriced';
  }

  return {
    contractPrice: playerPrice,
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
