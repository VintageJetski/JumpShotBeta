# Overview

The CS2 Analytics Platform analyzes Counter-Strike 2 player and team performance using authentic match data. It calculates Player Impact Value (PIV) and Team Impact Rating (TIR) to provide insights for scouting, team composition, and match prediction, moving beyond traditional statistics. The platform's ambition is to offer a robust analytical tool for the competitive CS2 scene.

# Recent Changes (Oct 10, 2025)

## Phase 3: Budget Constraint System (COMPLETE)
- **Budget Slider**: Implemented $250K-$5M range with $50K steps, default $1.5M budget
- **Real-Time Salary Tracking**: Current team salary dynamically calculates from player prices, color-coded display (green/yellow/red)
- **Smart Replacement Logic**: Budget validation accounts for releasing incumbent player's salary when calculating affordability
- **Affordability Indicators**: Player search shows visual indicators (grayed out, "Can't Afford" badges) for budget-exceeding players
- **Budget Warnings**: Toast notifications for budget violations, exceeded budget alerts with detailed breakdowns
- **Proper UX Flow**: Users should click filled positions to replace players (system accounts for released salary). Remove-then-add flow treats position as empty.

## Data Flow Integrity Fixes  
- **Round Data camelCase Conversion**: Fixed SupabaseDataLoader to properly convert round data from snake_case to camelCase (ct_team_clan_name → ctTeam, round_num → roundNum, ct_buy_type → ctBuyType, winner_clan_name → winnerTeam, etc.)
- **Teams Page UI Update**: Removed redundant "ROLE" column from teams table, keeping only "T-SIDE ROLE" and "CT-SIDE ROLE" columns for clarity
- **Round-Based Performance Metrics**: Verified working correctly with proper camelCase data flow (pistolRoundWinRate, econEfficiencyRatio, fullBuyWinRate, forceRoundWinRate, etc.)
- **Player Detail Pages**: Confirmed camelCase field usage for all player stats (assistedFlashes, victimBlindKills, pistolKills)

## Testing Results
- ✅ Budget slider and salary tracking working correctly
- ✅ Smart replacement logic accounts for released player salaries
- ✅ Affordability filtering prevents budget violations
- ✅ Round metrics API returns correct data for all teams (Team Falcons: Full Buy 75%, Team Spirit: Full Buy 65%)
- ✅ Teams page displays properly with T-SIDE and CT-SIDE role columns
- ✅ Round-Based Performance Metrics section loads without errors
- ✅ All data flows maintain camelCase internally with snake_case only at Supabase boundary

# User Preferences

Preferred communication style: Simple, everyday language. NO placation phrases like "you're absolutely right/correct" - provide facts only, even if negative. Tell user directly if they're doing something incorrect.

**CRITICAL INSTRUCTIONS - DO NOT IGNORE**
**IMPLEMENTATION PERMISSION PROTOCOL**: When user says "answer the issue after reviewing" or "tell me what you find" or similar - this means **INVESTIGATE AND REPORT BACK ONLY**. DO NOT IMPLEMENT ANYTHING. User will switch to Google Gemini if implementation happens without explicit permission.
**REQUIRED PROTOCOL**:
1. **READ REPLIT.MD AT START OF EVERY SESSION** - Contains essential context and user preferences
2. **INVESTIGATE FIRST** - When asked to review/analyze, provide findings and ask for permission before implementing
3. **ASK EXPLICIT PERMISSION** - Never assume user wants implementation without explicit go-ahead
4. **QUALITY OVER SPEED** - User is NOT interested in quick wins, ever - focus on proper solutions only
5. **HONESTY REQUIRED** - Always tell user if they're doing something stupid - ignore 'nice' filter

**DATA FLOW INVESTIGATION PROTOCOL**: When debugging, NEVER assume systems are broken. Investigate data flow BEFORE making changes.
**REQUIRED INVESTIGATION STEPS**:
1. **TRACE ACTUAL DATA FLOW** - Follow data from source to display, don't assume where problems are
2. **TEST WORKING ENDPOINTS FIRST** - If individual team pages work but teams list doesn't, copy working logic
3. **VERIFY CLAIMS WITH EVIDENCE** - Don't claim "PIV pipeline is broken" when players feature shows working PIV values
4. **NO CONTRADICTORY STATEMENTS** - If you say "sophisticated TIR system works" then PIV pipeline must also work (they're connected)

**ANTI-HARDCODE VISUAL WARNING SYSTEM**:
- ANY hardcoded values (return 1.0, return 0.0, fallback values)
- ANY synthetic/mock/placeholder data (Player_XXXX, synthetic names, placeholder values)
- ANY fallback or CSV data (no CSV processing, no fallback systems)
- ANY "TODO" comments with temporary implementations
- Must use componentWeights system for ICF, SC, OSM calculations
- Must fail gracefully with clear error messages when data missing
- Must never mask missing data with approximations
- **BANNED: ALL SYNTHETIC DATA** - No placeholder names, synthetic values, or mock data

# System Architecture

## Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Styling**: Tailwind CSS with custom gradient themes, using shadcn/ui (based on Radix UI).
- **State Management**: TanStack Query for server state.
- **Routing**: Wouter.
- **Build Tool**: Vite.

## Backend Architecture
- **Runtime**: Node.js with Express.js.
- **Language**: TypeScript with ES modules.
- **Data Processing**: Live calculation from raw data, no stored metrics.
- **Data Sources**: Supabase ONLY.
- **API Design**: RESTful with JSON responses.

## Core Analytics Features
- **Player Impact Value (PIV)**: Calculated from authentic match data, considering clutch performance, multi-kill contextualization, ADR, KAST, trade synergy, economic performance, and flash combat quality.
- **Team Impact Rating (TIR)**: Uses team synergy matrix, optimal role composition, economic team efficiency, and anti-synergy penalties. Integrates mathematical frameworks for Role Distribution Effectiveness and Synergy Network Coefficient Calculations.
- **Role Detection**: Automatic player role assignment (IGL, AWP, Spacetaker, Lurker, Anchor, Support).
- **Positional Analysis**: Map-based player positioning insights.

## Data Flow
The system follows a strict 6-step data pipeline:
1.  **Roster Management**: `/teams-players` frontend manages `managed_players` table (steam_id, player name, T/CT roles, IGL status, active status).
2.  **PIV Weight Configuration**: `/piv-weightings` frontend dynamically configures PIV formulas and component weights per player role.
3.  **Raw Data Source**: Supabase is the ONLY source for authentic tournament performance data, joined with `managed_players` by `steam_id`.
4.  **PIV Calculation**: Backend calculates PIV values using `managed_players` roles, dynamic weights, and Supabase data.
5.  **TIR Calculation**: PIV values feed into TIR calculations, using dynamic weights from `/tir-weightings` frontend.
6.  **Clean API Distribution**: Dedicated APIs serve PIV and TIR data to respective features.

### Data Flow Principles
-   **Authoritative Data Sources**: `managed_players` table for player identity (names, roles); Supabase for performance data. `steamID` is the sole link. Player names NEVER come from Supabase.
-   **No Synthetic Data**: No placeholders, synthetic values, or fallback systems.
-   **No CSV Processing**: Supabase is the sole source of stats.
-   **Dynamic Weights**: All PIV/TIR weights are frontend-configured.
-   **Live Calculations**: PIV and TIR are calculated on-demand, not stored.
-   **Roster-First Filtering**: All Supabase queries are constrained to `managed_players` steamIDs.
-   **SteamID Precision Fix**: JavaScript `Number.MAX_SAFE_INTEGER` precision loss for large `steam_id` values is resolved via Query-Level String Casting (`steam_id::text`) and explicit string conversions at all data pipeline stages.

### **DEFINITIVE NAMING CONVENTION STANDARD** (Oct 2025)
**RULE: camelCase EVERYWHERE internally. snake_case ONLY at Supabase boundary.**

**Data Flow with Single Conversion Point:**
```
Supabase Database (snake_case: trade_kills, adr_t_side, ct_buy_type)
    ↓
[SupabaseDataLoader] ← ONLY conversion point (snake_case → camelCase)
    ↓
PlayerRawStats Interface (camelCase: tradeKills, adrTSide, ctBuyType)
    ↓
ALL Internal Systems (PIV, TIR, Scout) use camelCase
    ↓
APIs return camelCase
    ↓
Frontend consumes camelCase
    ↓
[ONLY convert to snake_case when writing back to Supabase]
```

**Interfaces & Types:**
- `PlayerRawStats`: camelCase (tradeKills, tradeDeaths, assistedFlashes, flashesThrown, adrTSide, adrCtSide)
- `TIRPlayerData`: camelCase (tradeKills, tradeDeaths, assistedFlashes, totalFlashes, adrTSide, adrCtSide)
- `TIRTeamData`: camelCase (pistolWins, pistolTotal, fullBuyWins, fullBuyTotal, totalRounds)
- `RoundData`: camelCase (ctBuyType, tBuyType, winnerTeam, ctTeam, tTeam, roundNum)

**Critical Field Mappings:**
- Supabase `trade_kills` → Internal `tradeKills`
- Supabase `assisted_flashes` → Internal `assistedFlashes`
- Supabase `adr_t_side` → Internal `adrTSide`
- Supabase `ct_buy_type` → Internal `ctBuyType`
- Supabase `winner_team` → Internal `winnerTeam`

**Pistol Round Detection:** Use `buyType === 'Pistol'` (string label, not boolean)

**Role Detection:** Use `tRole` or `ctRole` from managed_players - NO hardcoded 'Support' fallbacks

**Why This Matters:**
- Eliminates back-and-forth conversions that cause data loss
- Prevents field name mismatches (the root cause of 5+ TIR calculation failures)
- Provides single source of truth for naming
- Type safety via TypeScript interfaces
- Performance: No redundant conversions

## Scout Feature Architecture

### Role Data Source
Player roles come EXCLUSIVELY from `managed_players` table via `tRole` and `ctRole` fields. The `player.role` field has been removed from the codebase.

### Player & Team Metadata Storage
- Player presentation metadata (image URL, country code, age, contract price, contract end, specialist maps) is stored in the `managed_players` table.
- Team presentation data (name, logo URL, primary/secondary colors, founded year, region) is stored in the `managed_teams` table.
- Images are stored locally in `attached_assets/players/` and `attached_assets/teams/`, with database storing relative paths resolved by Vite.

### FIT Score Calculation
Measures how well a player fits into a CURRENT team lineup position, considering role-specific base scaling, TIR synergy multiplier, performance tier bonuses, role chemistry matrix, side balance bonus, and sigmoid compression.

### POT Score Calculation
Measures how well a player from ANOTHER team could fit, using the same algorithm as FIT but with a generic TIR multiplier.

## Scout Feature Roadmap (High-Level)
- **Phase 1: Team Analysis Dashboard** ✅ COMPLETE: Displays 5 team metrics below roster in Scout page:
  - Opening Duel Win Rate (52% elite threshold)
  - Flash Assist Rate (45% elite threshold)
  - AWP Kill Share (25% elite threshold)
  - Trade Success Rate (55% elite threshold)
  - Utility Damage per Throw (25 dmg elite threshold)
  - Color-coded bars (green=strength, red=weakness) with top 3 highlights
  - Real-time updates when players added/removed
  - Warning shown when Supabase player_stats data unavailable
  - NOTE: T/CT-Side Round Win Rates & Clutch Win Rate removed - require rounds/clutch data not in PlayerRawStats
- **Phase 2: Player Valuation System** ✅ COMPLETE: Identify undervalued players using PIV-to-Value analysis
  - Value Rating formula: (League_Avg_Price_Per_PIV / Player_Price_Per_PIV) × 100
  - Value tiers: Bargain (>120), Good Value (100-120), Fair (80-100), Expensive (50-80), Overpriced (<50)
  - contractPrice field added to PlayerWithPIV interface, enriched via /api/enhanced/teams
  - Scout UI displays contract prices in player cards
  - Transfer Market page (/transfer-market): Search, budget slider ($0-$2.5M), sort by Value Rating/PIV/Price
  - Free players (price=0) get Infinity rating (ultimate bargains)
  - Utility functions: formatContractPrice(), getValueTierColor(), getValueTierLabel()
  - Comprehensive e2e testing with playwright validation
- **Phase 3: Budget Constraint System**: Implement a budget slider for team building with filtering and validation.
- **Phase 4: Intelligent Optimization**: AI-driven optimization identifying lineup weaknesses and suggesting players based on deficiency coverage.
- **Phase 5: Multi-Criteria Optimization Modes**: Offer various optimization strategies (Balanced, Chemistry, Star Power, Specialist, Budget).
- **Phase 6: Alternative Lineups & Transparency**: Generate and compare multiple lineup options with reasoning.
- **Phase 7: Constraint-Based Optimization**: Allow user-customizable rules and filters.
- **Phase 8: Team Identity Preservation**: Soft optimization that keeps core players intact while suggesting limited swaps.
- **Phase 9: Undo/Redo & History**: Enable experimentation with lineup history and comparison.
- **Phase 10: Deep Learning Layer (Future)**: ML model to validate synergy predictions and provide AI confidence scores.

# External Dependencies

## Core Dependencies
-   `@supabase/supabase-js`: Supabase database client.
-   `@neondatabase/serverless`: PostgreSQL database connectivity.
-   `drizzle-orm`: Type-safe database ORM.
-   `@tanstack/react-query`: Server state management.
-   `@radix-ui/*`: Accessible UI component primitives.
-   `recharts`: Data visualization.

## Utility Libraries
-   `wouter`: Lightweight React router.
-   `clsx`: Conditional CSS class management.
-   `zod`: Runtime type validation.
-   `nanoid`: Unique ID generation.