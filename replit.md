# Overview

The CS2 Analytics Platform provides in-depth analysis of Counter-Strike 2 player and team performance, calculating Player Impact Value (PIV) and Team Impact Rating (TIR) from authentic match data. It aims to offer unique insights for scouting, team optimization, and match prediction, aspiring to be a leading analytical tool in the competitive CS2 ecosystem with features like a robust match predictor and an advanced scouting system.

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

## Navigation System
- **Section-Based Navigation**: Features organized into 3 purpose-driven sections to reduce cognitive load:
  - **PREDICTOR**: Match Predictor, Match Preview, Advanced Analytics, ML (coming soon)
  - **TEAM MANAGEMENT**: Dashboard, Scout, Transfer Market, Positional Analysis, Live View, Heatmap, Territory, Tactical Insights
  - **STATS**: Players, Teams, Player Comparisons, Statistical Analysis, Data Visualization
- **HomePage** (`/`): Videogame-style section cards with hover animations revealing feature lists
- **Header**: Logo links to home, section links for quick navigation between sections
- **Dynamic Sidebar**: Populates based on active section from route detection
- **Admin Routes**: Handled separately with own sidebar when `VITE_HIDE_ADMIN=false`
- **Environment Variable**: `VITE_HIDE_ADMIN=true` hides admin section in production

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses; critical endpoints support both GET (default weights) and POST (custom weights).
- **Cache-First Architecture**: Manual-only cache refresh system for precomputed PIV/TIR data. Cache persists for 30 days and is refreshed via a "Refresh Data" button. Falls back to on-demand calculation for custom filters.

## Core Analytics
- **Player Impact Value (PIV)**: Dynamically calculated with frontend-configurable weights, including a piecewise K/D function, soft-capped RCS components, and role-based league average for Score-Context.
- **PIV Temporal Decay**: Blends 60% recent (last 3 months) + 40% all-time PIV to prioritize current form.
  - **Reference Date**: Uses most recent event date from matches table (not current date) to define "last 3 months"
  - **Threshold**: Players with <30 recent rounds use 100% all-time PIV; those with ≥30 get 60/40 blend
  - **Implementation**: `computeAllPlayers()` loads both datasets, calculates PIV separately, blends at cache level
  - **Dependency**: `refreshCache()` runs sequentially (players before teams) so TIR uses blended PIV values
- **Team Impact Rating (TIR)**: Multi-step calculation incorporating Base TIR, Economic TIR, Anti-Synergy Penalties, and Synergy Multipliers.
- **Automated Features**: Player role detection and map-based positional analysis.
- **OSM (Opponent Strength Modifier)**: Uses round-weighted opponent averaging with a parity-aware formula.
  - **Round-Weighted Calculation**: `avgOpponentTIR = Σ(opponentTIR × roundsVsOpponent) / totalRounds`
  - **Why Round-Weighting**: Prevents schedule manipulation where 2 rounds vs elite teams counted equally to 100+ rounds vs weak teams
  - **Implementation**: `buildTeamOpponentsMapWithRoundCounts()` tracks rounds per opponent, `calculateAuthenticOSM()` applies weighted averaging
  - **Result**: Teams facing elite opponents in more rounds get higher OSM (e.g., Vitality OSM=1.120 > Astralis OSM=1.097)
- **Sample Damping System**: Two-tier approach for small-sample reliability:
  - **ICF Damping**: `damping = 1 - exp(-rounds/k)` reduces ICF multiplier for low-round players
  - **SC Penalty Multiplier**: Reduces Score-Context contribution for small samples
  - **Holistic Significance Damping**: REMOVED (Feb 2026) - was causing double-punishment with temporal decay
    - **What It Was**: Final multiplier `significance = min(1, rounds/250)` applied to entire PIV
    - **Why Removed**: Combined with ICF damping + SC penalty + temporal decay, created triple-punishment for low-sample players (e.g., tO0RO: 12 rounds went from 1.5 raw PIV to 0.15 final)
    - **Current State**: ICF + SC provide sufficient sample-size protection without crushing values
    - **Example Impact**: dgt (57 rounds) went from 0.802 → 1.190 PIV after removal
- **Data Integrity**: Uses only authentic data from Supabase, filtered by `managed_players` steamIDs. PIV and TIR are calculated on-demand.
- **Universal Filtering**: Supports event and time range filters.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` (player identity), `managed_teams` (team metadata), Supabase (performance data). `steamID` is the unique player identifier.

## Top Performer Impact Feature
- **Purpose**: Display the impact of top performers on team success.
- **Impact Score Formula**: `(PIV delta × 10) + (TIR delta × 5)`.
- **API Endpoint**: `GET /api/roster-impact`.
- **Dashboard Integration**: "Top Performer Impact" widget.

## Scout Feature
- **Capabilities**: Derives player roles, calculates FIT/POT scores, includes budget-constrained player search, team analysis dashboard, identifies undervalued players, and offers deficiency-driven recommendations.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Uses Historical Consistency, Recent Form, and Matchup History.
- **Series Prediction**: Calculates probabilities for BO3/BO5 scenarios.
- **Map Pool Analysis**: Utilizes match data for team map preferences and win rates.
- **Odds View**: Displays predictions in decimal odds format.

## Match Preview Feature
- **Purpose**: Generate visually compelling, shareable marketing content for social media.
- **Capabilities**: Manual team selection with TIR-based sorting, multi-format image templates (Twitter 16:9, Instagram 1:1, Stories 9:16) with map-specific backgrounds, animated video previews using Remotion, formula-based win probability predictions, T-side/CT-side performance indicators, team statistics, decimal odds display, and optional watermark toggle.

## Odds API Infrastructure
- **Status**: Framework ready, awaiting API integration.
- **Endpoints**: `GET /api/odds/status`, `GET /api/odds/matchup/:team1/:team2`, `GET /api/hltv/upcoming-matches`.

## Prediction Logging & Calibration System
- **Purpose**: Log all predictions (formula and ML) with market odds for future validation and calibration analysis.
- **Database Table**: `prediction_logs` in Supabase with various fields including formula probabilities, ML probabilities, shaped probabilities, market odds, and verification status.
- **Confidence Shaping**: Uses tanh-based soft ceiling at 70% to compress extreme probabilities.
- **API Endpoints**: `POST /api/predictions/log`, `POST /api/predictions/:id/verify`, `GET /api/predictions/calibration`, `GET /api/predictions`, `GET /api/predictions/test-shaping`.
- **Frontend**: PredictionHistoryPage (`/match-predictor/history`) with calibration bucket visualization, accuracy tracking, and manual verification dialog.

## ML Training Strategy (DORMANT)
- **Status**: DORMANT. Formula predictor is primary. Infrastructure preserved.
- **Objective**: Develop a logistic regression ML predictor to complement the formulaic Match Predictor. Previous attempts faced issues with computational cost, lack of checkpointing, and data limitations.

## Territory Control Analysis Feature
- **Purpose**: Manual zone mapping and territorial control analysis using authentic Round 4 position data.
- **Current State**: Zone mappings are stored in localStorage and server-side cache. Analytics show round totals (cumulative kills, contest intensity, presence times).
- **Future Work**: Dynamic zone analytics responding to tick slider position, including current tick player positions, progressive kill display, dynamic contest intensity, and time-aware presence.

## Tactical Insights Feature
- **Purpose**: AI-driven tactical analysis from 2D replay with core CS2 game understanding.
- **Features**: Execute Detection Banner, Insight Cards with type badges, confidence, and impact levels, Role-Based Performance Summary, Zone Control Sidebar, Strategic Metrics, and a canvas-based Tactical Analysis Map with player positions, roles, and health indicators.

# Recent Changes

## January 23, 2026 - Steam ID Precision Loss Fix
- **Problem**: Only 214/302 managed players had PIV values. Players from teams like OG, degster, and others were missing.
- **Root Cause**: `loadPlayerFileIds()` in `supabaseDataLoader.ts` queried `player_match_summary.steam_id` without `::text` cast. JavaScript's BigInt precision loss corrupted 64-bit steam IDs (e.g., `76561197973757802` → `76561197973757810`), breaking the player → rounds matching via file_id.
- **Solution**: Added `::text` cast to both `steam_id` selects in `loadPlayerFileIds()` (lines 1285, 1378).
- **Result**: Player count increased from 214 to 300. All OG players and degster now have PIV values.
- **Key Learning**: ALL Supabase queries returning `steam_id` must use `::text` cast to prevent JavaScript precision loss.

## January 21, 2026 - OSM Round-Weighted Calculation Fix
- **Problem**: OSM used unweighted averaging of unique opponents, treating all opponents equally regardless of rounds played. This caused Astralis (who played 191 rounds vs Tyloo TIR=0.70) to have higher OSM than Vitality (who played 760 rounds vs MOUZ, 382 vs FaZe).
- **Solution**: Implemented round-weighted averaging where opponent TIR is multiplied by rounds played against them.
- **Key Changes**:
  1. Created `buildTeamOpponentsMapWithRoundCounts()` to return `Map<string, Map<string, number>>` (team → opponent → round count)
  2. Modified `calculateAuthenticOSM()` to compute weighted average: `avgOpponentTIR = Σ(opponentTIR × rounds) / totalRounds`
- **Result**: Vitality OSM=1.120 > Astralis OSM=1.097 (previously Astralis was incorrectly higher)
- **Debug Endpoints**: `/api/debug/osm-opponents`, `/api/debug/osm-trace`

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