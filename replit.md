# Overview

The CS2 Analytics Platform offers in-depth analysis of Counter-Strike 2 player and team performance, leveraging authentic match data. Its primary goal is to calculate Player Impact Value (PIV) and Team Impact Rating (TIR) to provide unique insights for scouting, optimizing team compositions, and predicting match outcomes. The platform aims to be a leading analytical tool for the competitive CS2 ecosystem, moving beyond conventional statistics.

## Recent Changes (Oct 14, 2025)
- **Player Detail Page Enhancement**: Replaced basic "T-Side vs CT-Side Performance" bar chart with Role Effectiveness panel showing:
  - Side-specific role assignments (T-Role and CT-Role)
  - Letter grade effectiveness ratings (S/A/B/C/D/F based on PIV thresholds)
  - Precise PIV scores for each side
  - Clean two-column layout with progress indicators
- **Match Predictor Overhaul (Phase 4 Complete)**: Complete redesign using authentic Supabase data
  - **Phase 1 ✅**: Map pool analysis using `matches` table (game_number, map_name)
  - **Phase 2 ✅**: Head-to-head analysis with real match history
  - **Phase 3 ✅**: Enhanced prediction algorithm with real data sources
  - **Phase 4 ✅**: Frontend cleanup - removed ALL synthetic/hash-based data:
    - Removed hash-based functions (getTeamStrength, getRoleStrength, getMapStrength)
    - Removed client-side calculateWinProbability function
    - Removed synthetic contextualFactors sliders and entire "Contextual Factors" tab
    - Added real API integration with useMutation and auto-trigger
    - Updated UI to display authentic prediction data (probabilities, confidence, insights, factor breakdown)
    - "Run Map Analysis" button now triggers prediction and switches to Prediction tab
  - **Phase 5 (Pending)**: Map veto simulator with strategic recommendations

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

## Frontend
- **Framework**: React 18 with TypeScript.
- **Styling**: Tailwind CSS with shadcn/ui (Radix UI-based) for custom gradient themes.
- **State Management**: TanStack Query for server state.
- **Routing**: Wouter.
- **Build Tool**: Vite.

## Backend
- **Runtime**: Node.js with Express.js.
- **Language**: TypeScript with ES modules.
- **Data Processing**: Live calculation from raw data; no stored metrics.
- **Data Sources**: Exclusively Supabase.
- **API Design**: RESTful with JSON responses.

## Core Analytics
- **Player Impact Value (PIV)**: Calculated from authentic match data, incorporating clutch performance, multi-kill context, ADR, KAST, trade synergy, economic performance, and flash combat quality.
- **Team Impact Rating (TIR)**: Utilizes team synergy matrix, optimal role composition, economic team efficiency, and anti-synergy penalties. Includes mathematical frameworks for Role Distribution Effectiveness and Synergy Network Coefficient Calculations.
- **Role Detection**: Automatic player role assignment (e.g., IGL, AWP, Lurker).
- **Positional Analysis**: Map-based player positioning insights.

## Data Flow & Naming Conventions
- **Strict 6-Step Pipeline**: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and clean API distribution.
- **Authoritative Data Sources**: `managed_players` table for player identity (names, roles); Supabase for performance data. `steamID` is the sole link.
- **No Synthetic Data/CSV**: Only authentic data from Supabase is used.
- **Dynamic Weights**: All PIV/TIR weights are configured via the frontend.
- **Live Calculations**: PIV and TIR are calculated on-demand.
- **Roster-First Filtering**: All Supabase queries are filtered by `managed_players` steamIDs.
- **SteamID Precision Fix**: JavaScript `Number.MAX_SAFE_INTEGER` precision loss for large `steam_id` values is resolved via Query-Level String Casting (`steam_id::text`) and explicit string conversions.
- **Naming Standard**: `camelCase` internally for all data and API responses. `snake_case` is used **only** at the Supabase boundary for database interaction.
    - Supabase `snake_case` (e.g., `trade_kills`) is converted to internal `camelCase` (e.g., `tradeKills`) by `SupabaseDataLoader`.
- **PIV Consistency (Oct 14, 2025)**: Fixed architectural violation where `/api/enhanced/teams` and `/api/players` were returning different PIV values. Both endpoints now load component weights from `/api/piv-weightings` before calculation, use dynamic OSM weights (0.15 team/0.85 individual) from configuration instead of hardcoded 0.7/0.3, bypass stale cache when weights are provided, and return full precision values. Verified: m0NESY PIV=2.481310317866976 identical across all endpoints.

## Scout Feature
- **Role Data**: Player roles derived exclusively from `managed_players` table (`tRole`, `ctRole`).
- **Player & Team Metadata**: Player presentation data (image URL, contract price, etc.) in `managed_players`; team data (logo URL, colors) in `managed_teams`. Images stored locally with database storing relative paths.
- **FIT Score**: Measures a player's suitability for a CURRENT team lineup position, considering role-specific scaling, TIR synergy, performance tiers, role chemistry, and side balance.
- **POT Score**: Measures a player from ANOTHER team's potential fit using the same algorithm as FIT, with a generic TIR multiplier.
- **Budget Constraint System**: Implements a budget slider ($250K-$5M) with dynamic salary tracking, smart replacement logic, and affordability indicators for player search and team optimization. All player addition paths are budget-validated.
- **Team Analysis Dashboard**: Displays 5 key team metrics (Opening Duel Win Rate, Flash Assist Rate, AWP Kill Share, Trade Success Rate, Utility Damage per Throw) with color-coded indicators and real-time updates.
- **Player Valuation System**: Identifies undervalued players using a PIV-to-Value formula, displaying contract prices and value tiers (Bargain, Good Value, Fair, Expensive, Overpriced). Includes a Transfer Market page for searching and filtering.
- **Intelligent Optimization (Phase 4)**: Deficiency-driven team optimization system with:
  - **Deficiency Detection**: Analyzes 7 core metrics (Opening Duel Win Rate, Flash Assist Rate, AWP Kill Share, Trade Success Rate, T-side PIV, CT-side PIV, Clutch Win Rate) against benchmarks
  - **Role Effectiveness Scorers**: Dedicated calculators for all 7 roles (AWP, Spacetaker, Support, IGL, Lurker, Anchor, Rotator) using role-specific metrics
  - **Optimization Algorithm**: Scores candidates using 50% role effectiveness + 30% deficiency coverage + 20% chemistry fit
  - **DeficiencyPanel UI**: Real-time display of top 3 team weaknesses with severity indicators, progress bars, and benchmark comparisons
  - **Reasoning System**: Each optimization explains which deficiencies are being addressed and why the player was selected

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using authentic Supabase data with weighted components:
  - **Base Prediction (35%)**: TIR comparison (20%) + Average PIV (15%)
  - **Map-Specific Analysis (20%)**: Map win rate (10%) + Side-specific advantages (7%) + Pick preference (3%)
  - **Economic Analysis (15%)**: Economic efficiency ratio (8%) + Force buy success (4%) + Full buy win rate (3%)
  - **Momentum Factors (10%)**: Pistol round WR (4%) + Comeback factor (3%) + Closing factor (3%)
  - **Head-to-Head (10%)**: Previous matchups (6%) + Map-specific H2H (4%) - *Falls back to other factors if no H2H data*
  - **Deficiency Analysis (10%)**: Critical deficiency count (6%) + Exploitable weakness identification (4%)
- **Map Pool Analysis**: Uses Supabase `matches` table (`game_number`, `map_name`) to identify:
  - Team map preferences and win rates per map
  - Insta-bans (maps never played)
  - Pick rates and comfort picks
  - Side-specific performance (CT/T win rates) from `TeamRoundMetrics`
- **Head-to-Head History**: Analyzes previous matchups from `matches` table with recent form tracking
- **Economic Metrics**: Real data from `TeamRoundMetrics.econEfficiencyRatio`, force buy WR, recovery index
- **Deficiency Integration**: Leverages Scout's deficiency analyzer to identify exploitable team weaknesses
- **Map Veto Simulator**: Interactive ban/pick simulation with strategic recommendations based on map pool data
- **Best-of Series Prediction (Pending Implementation)**:
  - **Series Format Selector**: Dropdown for BO1, BO3, BO5 formats
  - **BO3 Logic**: User selects map order (Map 1, Map 2, Map 3) → Calculate scenarios:
    - Team A 2-0: P(Map1_A) × P(Map2_A)
    - Team A 2-1: [P(Map1_A) × P(Map2_B) × P(Map3_A)] + [P(Map1_B) × P(Map2_A) × P(Map3_A)]
    - Team B 2-1: [P(Map1_A) × P(Map2_B) × P(Map3_B)] + [P(Map1_B) × P(Map2_A) × P(Map3_B)]
    - Team B 2-0: P(Map1_B) × P(Map2_B)
  - **BO5 Logic**: Same concept with 3-0, 3-1, 3-2 outcomes across 5 maps
  - **Display**: Show most likely outcome with probability (e.g., "Team A 2-1: 47%")
  - **Map Dependencies**: If 1-1 after two maps, Map 3 becomes effective BO1 with distinct probabilities
- **Future Enhancement - Machine Learning Prediction Model**:
  - **Training Dataset**: Extract features from historical matches (TIR, PIV, map preferences, economic metrics, deficiencies) labeled with actual outcomes from Supabase `matches` table
  - **Model Options**: Gradient Boosting (XGBoost/LightGBM) for tabular data, Neural Network for non-linear relationships, or Ensemble combining formula-based + ML predictions
  - **Feature Engineering**: Use existing calculated features (TIR, PIV, deficiency scores, map WR) + momentum features (recent form, win streaks) + H2H history embeddings
  - **Implementation Path**: Phase 1 (Export training data), Phase 2 (Train model offline), Phase 3 (Deploy model inference), Phase 4 (Hybrid system: ML probability + formula-based insights)
  - **Requirements**: Historical match outcome data (match winners, final scores), ~500+ matches for meaningful training
  - **Timeline**: 2-3 week project requiring data preparation, model training, and integration

## Map Winner Calculation (Pending Implementation)
- **Current State**: No explicit `map_winner` column exists; can be computed from `rounds` table
- **Calculation Method**: 
  - Count rounds won by each team using `winner` column ('ct' or 't')
  - Track team sides using `ct_team_clan_name` and `t_team_clan_name` (teams swap at half)
  - First to 13 rounds wins (16 for OT, 19 for double OT, etc.)
- **Proposed Enhancement**: Add `winner_team` and `final_score` columns to `matches` table for:
  - Map pool analysis speed improvement
  - H2H accuracy enhancement
  - Map-specific prediction quality
  - Historical statistics queries
- **Benefits**: Enables map win %, map-specific H2H records, side preference analysis, comeback rate tracking

# External Dependencies

-   `@supabase/supabase-js`: Supabase database client.
-   `@neondatabase/serverless`: PostgreSQL database connectivity.
-   `drizzle-orm`: Type-safe database ORM.
-   `@tanstack/react-query`: Server state management.
-   `@radix-ui/*`: Accessible UI component primitives.
-   `recharts`: Data visualization.
-   `wouter`: Lightweight React router.
-   `clsx`: Conditional CSS class management.
-   `zod`: Runtime type validation.
-   `nanoid`: Unique ID generation.