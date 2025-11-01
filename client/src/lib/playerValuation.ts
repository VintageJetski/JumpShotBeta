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
 * Calculate Value Rating for a player
 * 
 * Formula: Value_Rating = min(100, (League_Avg_Price_Per_PIV / Player_Price_Per_PIV) × 50)
 * 
 * Normalized to 0-100 scale:
 * - Score 80-100 = Bargain (exceptional value)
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
  // Free players (price=0) are treated as maximum value (Infinity rating)
  const playerPricePerPIV = playerPrice > 0 && playerPIV > 0 
    ? playerPrice / playerPIV 
    : playerPrice === 0 ? 0 : Infinity;

  // Calculate Value Rating (normalized to 0-100)
  // Free players get 100 rating (ultimate bargain)
  let valueRating: number;
  if (playerPricePerPIV === 0) {
    valueRating = 100;  // Free players = ultimate bargain (100/100)
  } else if (playerPricePerPIV === Infinity || playerPIV === 0) {
    valueRating = 0;  // No PIV = no value
  } else {
    const rawRating = (leagueAvgPricePerPIV / playerPricePerPIV) * 100;
    // Normalize to 0-100 scale: cap at 200 then divide by 2
    valueRating = Math.min(100, rawRating / 2);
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
