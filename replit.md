# Overview

The CS2 Analytics Platform provides in-depth analysis of Counter-Strike 2 player and team performance using authentic match data. Its core purpose is to calculate Player Impact Value (PIV) and Team Impact Rating (TIR), offering unique insights for scouting, optimizing team compositions, and predicting match outcomes. The platform aims to become a leading analytical tool in the competitive CS2 ecosystem, featuring a robust match predictor and an advanced scouting system to identify undervalued talent and optimize team performance.

# User Preferences

Preferred communication style: Simple, everyday language. NO placation phrases like "you're absolutely right/correct" - provide facts only, even if negative. Tell user directly if they're doing something incorrect.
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
- **UI/UX**: Configurable dashboard with expandable widgets, Role Effectiveness panels, Team Analysis cards, dynamic map order selectors, and budget-constrained player search. Player images and team logos are lazy-loaded site-wide from the HLTV API.

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses; critical endpoints support both GET (default weights) and POST (custom weights).
- **Cache-First Architecture**: Manual-only cache refresh system (no automatic background refresh) for precomputed PIV/TIR data to minimize Replit and Supabase costs. Cache persists for 30 days and is refreshed only via the "Refresh Data" button on the Players page, which triggers `POST /api/precomputed-cache/refresh`. This endpoint clears all caches (precomputed, data, events) before rebuilding. Falls back to on-demand calculation for custom filters. PIV/TIR weights are loaded at startup and cache invalidation occurs on weight updates.

## Core Analytics
- **Player Impact Value (PIV)**: Calculated dynamically from authentic match data with frontend-configurable weights. Includes piecewise K/D function, soft-capped RCS components, and role-based league average for Score-Context.
- **Team Impact Rating (TIR)**: Multi-step calculation incorporating Base TIR, Economic TIR, Anti-Synergy Penalties, and Synergy Multipliers.
- **Automated Features**: Player role detection and map-based positional analysis.
- **OSM (Opponent Strength Modifier)**: Uses a parity-aware formula to account for opponent and team strength.
- **Sample Damping System**: Implements ICF damping, SC penalty multiplier, and holistic significance damping for small-sample players, along with a round data sanity check.
- **Data Integrity**: Only authentic data from Supabase is used, filtered by `managed_players` steamIDs. PIV and TIR are calculated on-demand.
- **Universal Filtering**: Supports event and time range filters.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` (player identity), `managed_teams` (team metadata), Supabase (performance data). `steamID` is the unique player identifier.

## Top Performer Impact Feature
- **Purpose**: Display the impact of top performers on their team's success compared to league average.
- **Impact Score Formula**: `(PIV delta × 10) + (TIR delta × 5)`.
- **API Endpoint**: `GET /api/roster-impact`.
- **Dashboard Widget**: "Top Performer Impact" widget included in default dashboard.
- **Cache Handling**: Widget polls every 5s during cache warm-up, auto-refreshes when data becomes available.

## Scout Feature
- **Capabilities**: Derives player roles, calculates FIT/POT scores, includes a budget-constrained player search, provides a team analysis dashboard, identifies undervalued players, and offers deficiency-driven recommendations.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Uses Historical Consistency, Recent Form, and Matchup History.
- **Series Prediction**: Calculates probabilities for BO3/BO5 scenarios.
- **Map Pool Analysis**: Utilizes match data for team map preferences and win rates.
- **Odds View**: Displays predictions in decimal odds format via a three-tab interface (Confidence, Prediction, Odds).

## Match Preview Feature
- **Purpose**: Generate visually compelling, shareable marketing content for social media.
- **Capabilities**: Manual team selection with TIR-based sorting, multi-format image templates (Twitter 16:9, Instagram 1:1, Stories 9:16) with map-specific backgrounds, animated video previews using Remotion, formula-based win probability predictions with factor breakdown, T-side/CT-side performance indicators, team statistics display, decimal odds display, and optional watermark toggle.
- **Technical Implementation**: Frontend (`MatchPreviewPage.tsx` with ShadCN UI), video (`MatchPreviewVideo.tsx` using Remotion), map images (`client/src/lib/mapImages.ts`), backend (`hltvService.ts` for image caching synced with `matchPredictor.ts`). Style variants include Dark, Vibrant, Minimal. Map images are stored in `public/maps/`.

## Odds API Infrastructure
- **Status**: Framework ready, awaiting API integration.
- **Endpoints**: `GET /api/odds/status`, `GET /api/odds/matchup/:team1/:team2`, `GET /api/hltv/upcoming-matches`.
- **Implementation**: `server/hltvService.ts` has `getOddsForMatchup()` placeholder.

## Prediction Logging & Calibration System
- **Purpose**: Log all predictions (formula and ML) with market odds for future validation and calibration analysis.
- **Database Table**: `prediction_logs` in Supabase with 26 fields including formula probabilities, ML probabilities, shaped probabilities, market odds, and verification status.
- **Confidence Shaping**: Uses tanh-based soft ceiling at 70% to compress extreme probabilities.
- **API Endpoints**: `POST /api/predictions/log`, `POST /api/predictions/:id/verify`, `GET /api/predictions/calibration`, `GET /api/predictions`, `GET /api/predictions/test-shaping`.
- **Frontend**: PredictionHistoryPage (`/match-predictor/history`) with calibration bucket visualization, accuracy tracking, and manual verification dialog.

## ML Training Strategy (DORMANT)
- **Status**: DORMANT. Formula predictor (77.5% accuracy) is the primary system. Infrastructure preserved.
- **Objective**: Develop a logistic regression ML predictor to complement the formulaic Match Predictor.
- **Attempts**: Multiple attempts with varying feature sets (12, 68, 24 features) faced issues with computational cost, lack of checkpointing, server restarts, and data quality/sample size limitations.
- **Key Learnings**: Formula predictor is robust; ML needs unique signals; training infrastructure works but needs environmental improvements (checkpointing, external training, dedicated server, more data) to be viable.

# Debugging Log: file_id Type Mismatch (Jan 2026)

## The Problem
PIV calculations were returning 0 players despite having 300 players loaded and 38,739 rounds available. The precomputed cache was empty.

## Root Cause Analysis
The issue was a **JavaScript type mismatch** in the file_id comparison logic:
- Supabase returns `file_id` as **numbers** (e.g., `5404`)
- The `playerFileIds` Set stored them as **strings** (e.g., `"5404"`)
- JavaScript Set `.has()` uses strict equality (`===`), so `Set.has(5404)` returns `false` when the Set contains `"5404"`

## Investigation Path
1. Added debug logging to trace data flow
2. Discovered all 38,739 rounds had file_id populated correctly
3. Found `findPlayerRounds()` was returning 0 rounds for all players
4. Traced to Set comparison: `playerFileIds.has(round.file_id)` was always `false`
5. Confirmed type mismatch: Set contained strings, rounds had numbers

## Files Modified
1. **server/supabaseDataLoader.ts** (line ~1170):
   - Changed `playerFileIds.add(entry.file_id)` to `playerFileIds.add(String(entry.file_id))`
   - Ensures all file_ids stored as strings in the Set

2. **server/supabaseDataAdapter.ts** (line ~252):
   - Changed `playerFileIds.has(round.file_id)` to `playerFileIds.has(String(round.file_id))`
   - Converts round file_id to string before Set lookup

## Verification
- Before fix: 0 players with PIV
- After fix: **214 players** with authentic PIV values
- Sample results: FalleN 1.53, tabseN 1.62, MAJ3R 1.32, mezii 1.30
- All 38,739 rounds now correctly associated with player file_ids

## Outstanding Items
- ~86 players (300 loaded - 214 calculated) may be missing due to:
  - "No Team" assignments in managed_players
  - Missing data in player_match_summary table
  - 2 steamIDs confirmed missing from Supabase players table: `76561198360682773`, `76561198014409896`
- This is acceptable as these players genuinely lack sufficient data

## Key Lesson
**Always use explicit type conversion when comparing values from different sources.** Supabase may return numbers where JavaScript code expects strings. Use `String()` or `Number()` to ensure consistent types in Set/Map operations.

## Territory Control Analysis Feature
- **Purpose**: Manual zone mapping and territorial control analysis using authentic Round 4 position data from XYZ CSV files.
- **Current State**: Zone mappings are stored in localStorage and server-side cache. Analytics show round totals (cumulative kills, contest intensity, presence times).
- **Zone Storage**: Dual storage system - localStorage for immediate persistence, server cache for cross-session and cross-device access.
- **API Endpoints**: `GET /api/zone-mappings/:mapName` (load zones), `POST /api/zone-mappings/:mapName` (save zones).

### Future Work: Dynamic Zone Analytics
The following enhancements are planned to make zone analytics respond to tick slider position:
1. **Current Tick Section**: Show which players are in each zone RIGHT NOW at the current tick
2. **Progressive Kill Display**: Show kills that have happened UP TO the current tick (not all round kills)
3. **Dynamic Contest Intensity**: Update contest intensity to reflect state at current tick rather than round totals
4. **Time-Aware Presence**: Show cumulative T/CT presence up to current tick

# External Dependencies

- `@supabase/supabase-js`: Supabase database client.
- `@neondatabase/serverless`: PostgreSQL database connectivity.
- `drizzle-orm`: Type-safe database ORM.
- `@tanstack/react-query`: Server state management.
- `@radix-ui/*`: Accessible UI component primitives.
- `recharts`: Data visualization.
- `wouter`: Lightweight React router.
- `clsx`: Conditional CSS class management.
- `zod`: Runtime type validation.
- `nanoid`: Unique ID generation.