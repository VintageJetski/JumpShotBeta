# Overview

The CS2 Analytics Platform provides in-depth analysis of Counter-Strike 2 player and team performance using authentic match data. Its core purpose is to calculate Player Impact Value (PIV) and Team Impact Rating (TIR), offering unique insights for scouting, optimizing team compositions, and predicting match outcomes. The platform aims to be a leading analytical tool for the competitive CS2 ecosystem, offering insights beyond conventional statistics, including a robust match predictor and an advanced scouting system.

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
- **Framework**: React 18 with TypeScript, Tailwind CSS, shadcn/ui, and Wouter for routing.
- **State Management**: TanStack Query for server state.
- **UI/UX**: Features include Role Effectiveness panels, Team Analysis cards, dynamic map order selectors, budget-constrained player search, and configurable dashboard with expandable widgets.
- **Dashboard Widgets**: All 8 widgets (Role Scarcity Index, Roster ROI, Momentum Tracker, Consistency Index, Competitive Positioning, Value Gap Analyzer, Breakout Player Predictor, Role Transition Viability) are expandable with fullscreen modal views via ExpandableWidget wrapper.

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses.
- **Dual-Mode Endpoints**: Critical endpoints support both GET (default weights) and POST (custom weights) for player and team data.
- **Dashboard Endpoints**: Utilize `ensureFreshPlayerCache()` helper to ensure consistent, fresh PIV data across all dashboard widgets, respecting cache TTL and event filters. Helper automatically refreshes cache using current component weights from database when stale or event filter changes.
- **Available Player Endpoints**: `/api/players` (GET/POST) returns player arrays with PIV data. NOTE: `/api/enhanced/players` does not exist - was deleted to avoid confusion. Use `/api/players` for player data and `/api/enhanced/teams` for team data with embedded player info.

## Core Analytics
- **Player Impact Value (PIV)**: Calculated from authentic match data, considering various performance metrics. Weights are dynamic and frontend-configurable.
- **Team Impact Rating (TIR)**: Multi-step calculation using Base TIR × Economic TIR × Anti-Synergy Penalties, incorporating Synergy Multipliers (Trade Network Efficiency, Utility Coordination, Role Balance, Closer Index) and Economic Efficiency.
- **Role Detection**: Automatic player role assignment.
- **Positional Analysis**: Map-based player positioning insights.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` for identity, `managed_teams` for team metadata, Supabase for performance. `steamID` is the unique identifier and sole link between systems.
- **Schema Migration (November 2025)**: Updated `managed_players` table to use `steamId` as unique identifier instead of player `name`. This allows multiple players without steamIds (nullable) while ensuring steamId uniqueness when present. Player names no longer require uniqueness.
- **No Synthetic Data**: Only authentic data from Supabase.
- **Live Calculations**: PIV and TIR are calculated on-demand.
- **Roster-First Filtering**: All Supabase queries filtered by `managed_players` steamIDs.
- **Supabase Database Schema**:
  - **Performance Tables**: `general_stats` (ADR, KAST, assists, deaths, rounds, trades), `kill_stats` (kills, headshots, first kills/deaths, 2k/3k/4k/5k), `utility_stats` (utility thrown, util damage) - all keyed by `event_id` and `steam_id`
  - **Match Tables**: `events` (event_id, event_name), `matches` (file_id PK, event_id FK, map_name, match_date, winner/defeated team_id, scores), `rounds` (file_id FK, event_id FK, round_num, team names, equipment values, buy types) - rounds JOIN matches via file_id to get map_name
  - **Player/Team Tables**: `players` (steam_id, user_name), `teams` (id, team_name)
  - **Aggregation Logic**: Cross-event data aggregation happens in `supabaseDataLoader.ts` - queries all three stats tables per event, then sums metrics across events per player using Map structures
- **Cache-First Architecture**: Three-tier high-performance caching infrastructure eliminates loading bottlenecks while maintaining dynamic PIV/TIR updates:
  - **Data Cache** (`server/dataCache.ts`): Raw Supabase data (player stats, clutch data, rounds) with 1-hour TTL. Cache keys: `${eventFilter}_${timeRange}` with roster version and optional roster constraint hash for team-scoped requests, ensuring proper cache isolation. **Roster version memoization** (2s TTL) prevents redundant managed_players queries within request windows.
  - **Weightings Cache** (`server/weightingsCache.ts`): PIV/TIR weights loaded at startup, version-tracked with MD5 hashes. ESM-safe cache reloading via timestamped dynamic imports. Automatic invalidation on weight updates.
  - **Calculation Cache** (`server/calculationCache.ts`): Computed PIV/TIR results keyed by weight versions. Automatically cleared when weights change.
  - **Performance Optimizations**: Roster version computed once per request and passed through all cache operations to avoid repeated managed_players DB queries. Cache keys include roster constraints to prevent team A data from being returned to team B requests.
  - **Cache Telemetry** (`/api/cache/stats`): Real-time monitoring endpoint providing comprehensive metrics including hit/miss rates, memory usage estimates, and roster version memoization stats. Performance testing shows 89.58% overall cache hit rate with minimal memory overhead (0.20MB).
- **Default Event Filter**: Initial data load and all features default to "All Events" when no specific event filter is provided. This aggregates performance data across all tournaments in the dataset.
- **Universal Data Filtering (November 2025)**: Event and Time Range filters only. Map filtering was removed due to database schema constraints - stats tables (`general_stats`, `kill_stats`, `utility_stats`) aggregate at event level (keyed by `event_id`), not match level, making map-specific filtering incompatible. Event filtering queries the `events` table; time filtering queries `matches` table with date constraints to get matching `event_id` values.

### CRITICAL PIV FORMULA WEIGHTS FIX (November 2025)
**ROOT CAUSE**: Inconsistent use of formula weights across codebase
- **Issue**: Backend endpoints had hardcoded fallback defaults instead of using authoritative file values from shared/pivWeightings.ts (icfMultiplier=0.8, scAdditive=0.5)
- **Impact**: PIV calculations used correct weights (0.8, 0.5) when frontend sent them, but wrong defaults (1.0, 0.0) when frontend didn't
- **Fix Applied**:
  1. **Backend** (server/livePIVCalculator.ts): Updated calculateICF() and calculateSC() to use correct defaults (0.8, 0.5) instead of hardcoded values
  2. **Backend** (server/routes.ts): All endpoints now import pivFormulaWeights from shared/pivWeightings.ts for fallback defaults (lines 1252-1253, 1269-1270, 2466-2467)
  3. **Frontend** (client/src/lib/queryClient.ts): Cache clear system ensures stale data is removed (version-gated via localStorage)
  4. **Prevention**: Both componentWeights AND formulaWeights must always be sent in POST requests; server fallbacks now use correct file values
- **Verification**: Server logs confirm icfMultiplier=0.8, scAdditive=0.5 used consistently. Example: donk's PIV=2.124 with correct weights (ICF=1.785, SC=0.301)
- **NEVER**: Hardcode formula weight defaults - always import from shared/pivWeightings.ts as single source of truth

## Scout Feature
- **Player Roles**: Derived from `managed_players`.
- **FIT/POT Score**: Measures player suitability based on role, TIR synergy, and chemistry.
- **Budget Constraint System**: Dynamic salary tracking and affordability indicators for player search.
- **Team Analysis Dashboard**: Displays key team metrics with visual indicators.
- **Player Valuation**: Identifies undervalued players using a PIV-to-Value formula.
- **Intelligent Optimization**: Deficiency-driven recommendations for player acquisition based on role effectiveness, deficiency coverage, and chemistry fit.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using authentic Supabase data with weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Three independent metrics: Historical Consistency, Recent Form, and Matchup History, ensuring reliable team ID resolution and match history loading.
- **Best-of Series Prediction**: Calculates BO3/BO5 scenarios and probabilities.
- **Map Pool Analysis**: Utilizes match data for team map preferences, win rates, and side performance.
- **Deficiency Integration**: Leverages Scout's deficiency analyzer with scenario-specific clutch baselines.
- **ML Beta Feature (EXPERIMENTAL - NON-FUNCTIONAL)**: Accessible at `/match-predictor/beta`. This feature is currently broken and produces nonsensical outputs.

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