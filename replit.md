# Overview

The CS2 Analytics Platform provides in-depth analysis of Counter-Strike 2 player and team performance using authentic match data. Its core purpose is to calculate Player Impact Value (PIV) and Team Impact Rating (TIR), offering unique insights for scouting, optimizing team compositions, and predicting match outcomes. The platform aims to be a leading analytical tool for the competitive CS2 ecosystem, offering insights beyond conventional statistics. Key features include a robust match predictor (including best-of series prediction and deficiency analysis), and an advanced scouting system for player valuation and team optimization.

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
- **UI/UX**: Features like Role Effectiveness panel (letter grades, PIV scores), Team Analysis card (deficiencies/strengths), dynamic map order selectors, and budget-constrained player search.

## Backend
- **Runtime**: Node.js with Express.js.
- **Language**: TypeScript with ES modules.
- **Data Processing**: Live calculation from raw data; no stored metrics.
- **Data Sources**: Exclusively Supabase.
- **API Design**: RESTful with JSON responses.
- **Dual-Mode Endpoints**: Critical endpoints support both GET (default weights) and POST (custom weights):
    - `GET /api/enhanced/teams` - Returns teams with DEFAULT PIV weights (used by Teams page, Match Predictor, Dashboard)
    - `POST /api/enhanced/teams` - Accepts custom PIV weights in request body (used by Transfer Market for consistency with PLAYERS page)
    - `POST /api/players` - Accepts custom PIV weights for player calculations (used by PLAYERS page, Transfer Market)

## Core Analytics
- **Player Impact Value (PIV)**: Calculated from authentic match data, considering clutch, multi-kills, ADR, KAST, trade synergy, economic performance, and flash combat. Weights are dynamic and frontend-configurable.
- **Team Impact Rating (TIR)**: Multi-step calculation using Base TIR × Economic TIR × Anti-Synergy Penalties:
    - **Synergy Multiplier**: Trade Network Efficiency (30%), Utility Coordination (25%), Role Balance (25%), Closer Index (20%)
    - **Closer Index**: Team-level 1v1 clutch win rate measuring ability to close rounds (defaults to 0.5 when no data)
    - **Economic Efficiency**: Pistol performance, economic discipline, full buy efficiency
    - **Anti-Synergy Penalties**: Missing critical roles (IGL, AWP, Anchor, Spacetaker)
- **Role Detection**: Automatic player role assignment (e.g., IGL, AWP).
- **Positional Analysis**: Map-based player positioning insights.

## Data Flow & Naming Conventions
- **Strict 6-Step Pipeline**: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` for identity, `managed_teams` for team metadata, Supabase for performance. `steamID` is the sole link.
- **No Synthetic Data**: Only authentic data from Supabase is used.
- **Live Calculations**: PIV and TIR are calculated on-demand.
- **Roster-First Filtering**: All Supabase queries filtered by `managed_players` steamIDs.
- **SteamID Precision**: Resolved by Query-Level String Casting (`steam_id::text`, `opponent_steamid::text`).
- **Naming Standard**: `camelCase` internally for data/API; `snake_case` only at Supabase boundary.
- **1v1 Clutch Data**: Supabase `clutches_data` table includes `1v1_situation` boolean flag and `opponent_steamid` field (100% populated for 1v1 situations). System builds `opponent1v1Map` during clutch ingestion to track defender perspective, ensuring complete 1v1 performance metrics for both participants.
- **Clean Match Data**: `matches` table contains `winner_team_id`/`defeated_team_id` (numeric foreign keys to teams table), `winner_score`/`defeated_score` (round counts), and `game_number` (m1, m2, m3). System resolves team names to IDs via teams table lookup, filters matches using authoritative team IDs (`winner_team_id.eq` or `defeated_team_id.eq`), and determines winners by comparing match winner_team_id against target team ID. Fallback to match_name parsing when team ID lookup fails. This eliminates round aggregation, string parsing flaws, and position-based misclassification for match results.
- **Cache-First Architecture for PIV Consistency**: All features displaying PIV values share a single source of truth via `playersCache` (60-minute TTL):
    - **Primary Cache Source**: POST /api/players calculates PIV with custom weights from PIV Weighting System and stores results in `playersCache`
    - **Cache Consumers**: GET endpoints (enhanced/teams, enhanced/players) check cache first before recalculating
    - **Consistency Guarantee**: All features (Teams page, Team Detail, Match Predictor, Dashboard, Players page, Transfer Market) display identical PIV values from shared cache
    - **Weight Propagation**: PIV weight changes from frontend immediately reflected across all features without server restart
    - **Fallback Behavior**: If cache is stale/missing, endpoints trigger fresh calculation and repopulate cache
    - **Design Principle**: Never recalculate what's already cached - reuse existing correct data rather than duplicate computation

## Scout Feature
- **Player Roles**: Derived from `managed_players` (`tRole`, `ctRole`).
- **FIT/POT Score**: Measures player suitability for current/potential team lineups, considering role-specific scaling, TIR synergy, and chemistry.
- **Budget Constraint System**: Dynamic salary tracking, smart replacement logic, and affordability indicators for player search within a budget range ($250K-$5M).
- **Team Analysis Dashboard**: Displays 5 key team metrics (e.g., Opening Duel Win Rate, Flash Assist Rate) with visual indicators.
- **Player Valuation**: Identifies undervalued players using a PIV-to-Value formula, displaying contract prices and value tiers.
- **Intelligent Optimization**: Deficiency-driven system detecting weaknesses across 7 core metrics, using role effectiveness scorers, and an optimization algorithm (role effectiveness, deficiency coverage, chemistry fit) to recommend players.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using authentic Supabase data with weighted components:
    - **Base Prediction (35%)**: TIR comparison + Average PIV.
    - **Map-Specific Analysis (20%)**: Map win rate, side advantages, pick preference.
    - **Economic Analysis (15%)**: Economic efficiency, force buy success, full buy win rate.
    - **Momentum Factors (10%)**: Pistol round WR, comeback/closing factors.
    - **Head-to-Head (10%)**: Previous matchups (falls back if no data).
    - **Deficiency Analysis (10%)**: Critical deficiency count, exploitable weaknesses.
- **Confidence Rating System**: Three genuinely independent metrics to assess prediction reliability:
    - **Historical Consistency**: Performance variance (coefficient of variation) across ALL team matches - lower variance = more predictable team
    - **Recent Form**: Win rate from last 10 matches vs ANY opponent (not H2H specific) - measures current team momentum
    - **Matchup History**: Head-to-head win rate between the two specific teams - measures direct competitive history
    - **Team ID Resolution**: Uses alias mapping and wildcard matching (`teams.team_clan_name ILIKE '%normalized_name%'`) to reliably resolve team IDs before querying match history, ensuring consistent data retrieval for teams like "FaZe Clan", "Team Spirit", "Team Vitality"
    - **Match History Loading**: Queries `matches` table using team IDs (`winner_team_id.eq(teamId) OR defeated_team_id.eq(teamId)`) instead of brittle match_name string parsing, preventing empty match history fallbacks
    - **No Synthetic Fallbacks**: Returns empty arrays when no data found - frontend calculations default to 0.5 only when genuinely no match history exists
- **Best-of Series Prediction**: Calculates BO3/BO5 scenarios and probabilities based on individual map predictions.
- **Map Pool Analysis**: Uses `matches` table for team map preferences, win rates, insta-bans, and side performance.
- **Economic Metrics**: Real data from `TeamRoundMetrics`.
- **Deficiency Integration**: Leverages Scout's deficiency analyzer for exploitable weaknesses with scenario-specific clutch baselines:
    - **1v1 Clutch**: 50% baseline (players below flagged as deficient)
    - **1v2 Clutch**: 20% baseline
    - **1v3 Clutch**: 10% baseline
    - **Overall Clutch**: 5% baseline
    - Data sourced from `LivePIVCalculator.getPlayerClutchStats()` with full scenario breakdown including both clutcher and opponent perspectives
    - **1v1 Opponent Perspective**: System tracks both players in 1v1 situations via `opponent_steamid` field, counting wins/losses from defender viewpoint to ensure comprehensive 1v1 performance assessment
- **Cache Architecture**: All features consume shared `playersCache` (60-minute TTL) for consistent PIV values:
    - **Cache Population**: POST /api/players calculates PIV with custom weights and stores results in playersCache
    - **Cache Consumers**: GET /api/enhanced/teams, GET /api/enhanced/players, and Match Predictor endpoints all read from playersCache
    - **Event Filter Support**: Cache is keyed by event filter (e.g., "All Events", "IEM Katowice 2025") - changing filters triggers automatic recalculation
    - **Automatic Warmup**: GET endpoints automatically repopulate cache when stale/empty/filter-mismatched using `prewarmPlayersCache(eventFilter)` function
    - **Fallback Behavior**: If cache is stale/missing/wrong-filter, endpoints trigger fresh calculation and repopulate cache transparently
    - **TIR Calculation**: Calculated on-demand from cached player data (not cached separately)
    - **Consistency Guarantee**: All features display identical PIV values from shared cache source for the same event filter
    - **Zero Manual Intervention**: System automatically maintains cache health without requiring user action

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