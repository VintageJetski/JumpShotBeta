# Overview

The CS2 Analytics Platform offers in-depth analysis of Counter-Strike 2 player and team performance using authentic match data. Its primary goal is to calculate Player Impact Value (PIV) and Team Impact Rating (TIR), providing unique insights for scouting, optimizing team compositions, and predicting match outcomes. The platform aims to be a leading analytical tool for the competitive CS2 ecosystem, offering advanced features like a robust match predictor and an advanced scouting system.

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
- **UI/UX**: Features include Role Effectiveness panels, Team Analysis cards, dynamic map order selectors, budget-constrained player search, and configurable dashboard with expandable widgets. All 8 dashboard widgets (Role Scarcity Index, Roster ROI, Momentum Tracker, Consistency Index, Competitive Positioning, Value Gap Analyzer, Breakout Player Predictor, Role Transition Viability) are expandable.

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses.
- **Dual-Mode Endpoints**: Critical endpoints support both GET (default weights) and POST (custom weights) for player and team data.
- **Dashboard Endpoints**: Utilize `ensureFreshPlayerCache()` to ensure consistent, fresh PIV data across all dashboard widgets.
- **Player Endpoints**: `/api/players` (GET/POST) returns player arrays with PIV data.

## Core Analytics
- **Player Impact Value (PIV)**: Calculated from authentic match data with dynamic, frontend-configurable weights.
- **Team Impact Rating (TIR)**: Multi-step calculation using Base TIR × Economic TIR × Anti-Synergy Penalties, incorporating Synergy Multipliers and Economic Efficiency.
- **Role Detection**: Automatic player role assignment.
- **Positional Analysis**: Map-based player positioning insights.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` for identity, `managed_teams` for team metadata, Supabase for performance. `steamID` is the unique identifier.
- **Schema Migration**: `managed_players` table uses `steamId` as unique identifier; player `name` no longer requires uniqueness.
- **No Synthetic Data**: Only authentic data from Supabase.
- **Live Calculations**: PIV and TIR are calculated on-demand.
- **Roster-First Filtering**: All Supabase queries filtered by `managed_players` steamIDs.
- **Supabase Database Schema**:
  - **Performance Tables**: `general_stats`, `kill_stats`, `utility_stats` (keyed by `event_id` and `steam_id`).
  - **Match Tables**: `events`, `matches`, `rounds` (rounds JOIN matches via `file_id` for `map_name`).
  - **Player/Team Tables**: `players`, `teams`.
  - **Aggregation**: Cross-event data aggregation in `supabaseDataLoader.ts`.
- **Cache-First Architecture**: Three-tier caching infrastructure:
  - **Data Cache** (`server/dataCache.ts`): Raw Supabase data (1-hour TTL).
  - **Weightings Cache** (`server/weightingsCache.ts`): PIV/TIR weights loaded at startup, version-tracked.
  - **Calculation Cache** (`server/calculationCache.ts`): Computed PIV/TIR results, cleared on weight changes.
  - **Performance Optimizations**: Roster version memoization prevents redundant `managed_players` queries. Cache keys include roster constraints.
  - **Cache Telemetry**: `/api/cache/stats` provides real-time monitoring.
- **Universal Data Filtering**: Event and Time Range filters supported. Map filtering removed due to database schema constraints.

### PIV Formula Weights Fix
- **Issue**: Inconsistent use of formula weights (e.g., `icfMultiplier=0.8`, `scAdditive=0.5`) across codebase, leading to incorrect defaults when not explicitly sent from frontend.
- **Fix**: Backend now imports `pivFormulaWeights` from `shared/pivWeightings.ts` for all fallback defaults. Both `componentWeights` AND `formulaWeights` must always be sent in POST requests.
- **Never hardcode formula weight defaults**; always import from `shared/pivWeightings.ts`.

## Scout Feature
- **Player Roles**: Derived from `managed_players`.
- **FIT/POT Score**: Measures player suitability.
- **Budget Constraint System**: Dynamic salary tracking for player search.
- **Team Analysis Dashboard**: Displays key team metrics.
- **Player Valuation**: Identifies undervalued players.
- **Intelligent Optimization**: Deficiency-driven recommendations.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Three independent metrics: Historical Consistency, Recent Form, and Matchup History.
- **Best-of Series Prediction**: Calculates BO3/BO5 scenarios and probabilities.
- **Map Pool Analysis**: Utilizes match data for team map preferences and win rates.
- **Deficiency Integration**: Leverages Scout's deficiency analyzer.
- **Odds View** (November 2025): Three-tab interface (Confidence, Prediction, Odds) displays predictions in decimal odds format for betting industry validation. Conversion formula: `decimal_odds = 100 / probability_percentage`. Both single match and series predictions supported.
- **ML Beta Feature**: Accessible at `/match-predictor/beta` (currently non-functional).

## Team Page Augmentation Work
- **Completed Work**: 
  - Team name normalization fix for round metrics via `normalizeTeamName()` function
  - Round data pagination fix (1,000 → 21,104 rounds loaded)
  - Team detail pages now show only Economy metrics (Full Buy/Force Buy/Eco Win Rates)
- **Pending Work**: Holistic Team Analysis, Universal Data Filtering, Raw Team Statistics Display, Dashboard Widget Integration, Map Pool Intelligence.

## Round Data System (November 2025)

### Current State
- **Working**: Economy metrics (Full Buy Win Rate, Force Buy Win Rate, Eco Win Rate)
  - Based on `ct_buy_type` and `t_buy_type` fields in Supabase rounds table
  - Displays on individual team pages (`/teams/:teamId`)
- **Broken**: Strategic, Momentum, and Maps metrics removed from UI
  - Missing database fields: `bombPlant`, `bombSite`, `firstAdvantage`, `ctLosingStreak`, `tLosingStreak`
  - These fields currently hardcoded as synthetic defaults in `supabaseDataLoader.ts` (lines 656-664)

### Critical Data Integrity Issue (RESOLVED November 2025)
- **Problem**: Round data loader limited to 1,000 rounds (out of 21,104 total) from platform launch until November 2025
- **Impact**: Every PIV calculation used incomplete data
  - ICF "Round Type Weight" component affected
  - All TIR calculations (which aggregate PIV) affected
  - All cached/exported PIV/TIR values from Supabase era are incorrect
- **Fix**: Implemented batch pagination in `supabaseDataLoader.ts` to load all 21,104 rounds in batches of 1,000
- **Performance Optimization (Phase 2 - COMPLETED November 18, 2025)**:
  - Implemented parallel batch loading (5 concurrent batches) in `supabaseDataLoader.ts`
  - Performance improvement: 65-83% reduction in load time (from 13-18s to 3-9s)
  - First load: ~8.8s, Cached load: ~3.1s
  - Added `/api/cache/clear` endpoint for manual cache clearing
  - Architect-verified: No race conditions, data integrity preserved
  - **Remaining bottleneck**: Supabase database queries themselves (client-side optimization complete)
  
**PIV Impact Analysis (Phase 2 - COMPLETED November 18, 2025)**:
- Verified all PIV calculations now use full 21,104 round dataset
- ICF component calculations properly weighted across all rounds
- Cache clearing mechanism in place for recomputation

### Next Steps (Phases 3-4)
**Phase 3: Database-Level Optimization (Recommended)**
- Add Supabase indexes on `rounds` table: (`event_id`, `file_id`)
- Add Supabase indexes on `matches` table: (`event_id`, `match_date`)
- Consider prewarming or persisting heavyweight round aggregates to reduce first-hit latency below 5s
- Add instrumentation to monitor batch failures and implement retry/fallback logic for Supabase throttling

**Phase 4: Data Source Resolution**
- **Option A**: Calculate derivable fields from existing data (`ctLosingStreak`/`tLosingStreak` from round winners)
- **Option B**: Extend Supabase schema to capture bomb events and first kills
- **Option C**: Integrate additional data source for tactical events
- **Decision Required**: Choose approach and implement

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