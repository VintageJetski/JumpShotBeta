# Overview

The CS2 Analytics Platform provides in-depth analysis of Counter-Strike 2 player and team performance using authentic match data. Its core purpose is to calculate Player Impact Value (PIV) and Team Impact Rating (TIR), offering unique insights for scouting, optimizing team compositions, and predicting match outcomes. The platform aims to become a leading analytical tool in the competitive CS2 ecosystem, featuring a robust match predictor and an advanced scouting system to identify undervalued talent and optimize team performance.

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
- **UI/UX**: Configurable dashboard with 8 expandable widgets for detailed analysis (e.g., Role Scarcity Index, Roster ROI, Momentum Tracker), Role Effectiveness panels, Team Analysis cards, dynamic map order selectors, and budget-constrained player search.

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses; critical endpoints support both GET (default weights) and POST (custom weights).

## Core Analytics
- **Player Impact Value (PIV)**: Calculated dynamically from authentic match data with frontend-configurable weights.
- **Team Impact Rating (TIR)**: Multi-step calculation incorporating Base TIR, Economic TIR, Anti-Synergy Penalties, and Synergy Multipliers.
- **Automated Features**: Player role detection and map-based positional analysis.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` (player identity), `managed_teams` (team metadata), Supabase (performance data). `steamID` is the unique player identifier.
- **Data Integrity**: Only authentic data from Supabase is used. PIV and TIR are calculated on-demand. All Supabase queries are filtered by `managed_players` steamIDs.
- **Cache-First Architecture**: Raw Supabase data (1-hour TTL), PIV/TIR weights loaded at startup, and computed PIV/TIR results (cleared on weight changes). Includes roster version memoization and cache keys with roster constraints. Telemetry available at `/api/cache/stats`.
- **Universal Filtering**: Supports event and time range filters.
- **PIV Formula Weights**: Backend imports `pivFormulaWeights` from `shared/pivWeightings.ts` for all fallback defaults. Both `componentWeights` and `formulaWeights` must always be sent in POST requests; hardcoding of formula weight defaults is prohibited.

## Scout Feature
- **Capabilities**: Derives player roles, calculates FIT/POT scores, includes a budget-constrained player search, provides a team analysis dashboard, identifies undervalued players, and offers deficiency-driven recommendations.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Uses Historical Consistency, Recent Form, and Matchup History.
- **Series Prediction**: Calculates probabilities for BO3/BO5 scenarios.
- **Map Pool Analysis**: Utilizes match data for team map preferences and win rates.
- **Odds View**: Displays predictions in decimal odds format via a three-tab interface (Confidence, Prediction, Odds) using the formula `decimal_odds = 100 / probability_percentage`.

## Match Preview Feature
- **Purpose**: Generate visually compelling, shareable marketing content for social media (Twitter/X, Instagram, Stories).
- **Capabilities**: Manual team selection, multi-format image templates (Twitter 16:9, Instagram Square 1:1, Stories 9:16), animated video previews using Remotion (12-second duration at 30fps), formula-based win probability predictions, team statistics display (TIR, player PIV values, role composition), decimal odds display, factor breakdown showing directional advantages, and H2H section with recent match results.
- **Technical Implementation**: Frontend (`MatchPreviewPage.tsx` with ShadCN UI), video (`MatchPreviewVideo.tsx` using Remotion), backend (`hltvService.ts` for team/player image caching synced with `matchPredictor.ts`). Style variants include Dark, Vibrant, Minimal with theme-aware animations and CS2 gameplay backgrounds.

## ML Training Strategy (Beta)
- **Objective**: Develop a machine learning predictor to complement the formulaic Match Predictor.
- **Data Scarcity Problem**: Roster gating significantly limits available training data.
- **Three-Phase Solution**:
    - **Phase 1 (Current Priority)**: Raw Data ML Baseline. Focuses on removing roster gating from the dataset builder to use all Supabase matches, extracting features from universally available stats, and using a simplified 12-feature model.
    - **Phase 2 (Mid-Term)**: Automated Roster Intelligence. Aims to eliminate manual curation by building a time-versioned roster service and auto-inferring player roles.
    - **Phase 3 (Long-Term)**: Competitive Moat via Hybrid Features. Combines raw features with automated PIV/TIR and unique platform features.
- **ML System Architecture**: Involves a 6-step training pipeline: Dataset Builder, Feature Extraction, Data Quality Filtering, Model Training, Validation, and Model Caching.

# Recent Changes

## December 2025 - Player Images and Team Logos Site-Wide Integration
- **Added lazy-loading player images and team logos** across the site using existing HLTV API

### Players Page (PlayerCard component)
- Player avatars: Fetches from `/api/hltv/player-image/:playerName`, loading spinner, fallback to player's first initial
- Team badges: Fetches from `/api/hltv/team-logo/:teamName`, loading spinner, fallback to team name text
- Proper error handling with `response.ok` checks and React state-based error tracking
- State resets when player/team props change to avoid stale data

### Player Detail Page (PlayerDetailPageEnhanced.tsx)
- Large player avatar (64x64): Shows player image or role icon fallback
- Team badge with logo: Shows team logo inline with team name
- All hooks declared before early returns to comply with React hooks rules
- Uses same lazy-loading pattern as PlayerCard for consistency

### Teams Page (TeamsPage.tsx)
- TeamLogoCell component: Lazy-loads team logos in the table
- Loading spinner, logo image, or team initial fallback
- Integrated into DataTable column definition

- **APIs used**: Existing HLTV service endpoints from Match Preview feature (`hltvService.ts`)

## December 2025 - Supabase managed_players Migration
- **Migrated managed_players data from local PostgreSQL to Supabase** for improved performance and data freshness
- **Read-only migration**: All reads now come from Supabase's managed_players table (311 total players, 302 active)
- **Key changes**:
  - `supabaseDataLoader.ts`: Added `loadManagedPlayers()` and `loadActiveManagedPlayers()` methods with SteamID::text casting
  - `dataCache.ts`: Added managed players cache with 5-minute TTL; refactored `getRosterVersion()` to use cached Supabase data
  - `routes.ts`: Migrated all 13 managedPlayers queries to Supabase
  - `livePIVCalculator.ts`: Updated `loadRoleAssignments()` to use Supabase
- **Design decisions**:
  - SteamIDs cast to text (`steam_id::text`) to prevent JavaScript BigInt precision loss
  - Shorter cache TTL (5 minutes) for fresher roster data
  - Sequential IDs generated in-memory (no id column in Supabase table)
  - Country data changed from abbreviations to full names

## December 2025 - Players Page Pagination
- **Added pagination to Players page Card view** (25 players per page) to improve load times
- **Pagination controls**: First/Previous/Next/Last buttons with disabled states at boundaries
- **Display info**: Shows "Showing X - Y of Z players" and "Page N of M"
- **Table view**: Also updated to 25 players per page for consistency
- **Performance**: 300 players with performance data displayed across 12 pages

## December 2025 - Supabase Pagination Fix (Debugging Journey)

### The Problem
- Players page showed only 134 players instead of expected 300+
- Key players (donk, broky, jimpphat) were missing despite being in managed_players AND having performance data in Supabase

### Failed Investigation Attempts

1. **RLS (Row Level Security) Theory**
   - Initially suspected RLS was blocking data access
   - Tested with anon key vs service key - service key worked, but this was a red herring
   - RLS wasn't the root cause of missing players

2. **SteamID Precision Loss Theory**
   - Discovered JavaScript's `parseInt()` corrupts large SteamIDs (76561198386265483 → 76561198386265490)
   - This was a real issue but already mitigated with `::text` casting in queries
   - Not the cause of 134 → 300 discrepancy

3. **Roster Filtering Theory**
   - Checked if managed_players was filtering incorrectly
   - Verified 302 active players existed - roster was correct

4. **CSV Fallback Theory**
   - Investigated if missing players were falling back to CSV data
   - Confirmed: NO CSV fallback exists in current system

### Root Cause Discovery
- Server logs showed: `📊 Query returned 1000 general_stats records`
- **Supabase has a default limit of 1000 rows per query**
- The general_stats table has 1896 rows, but only first 1000 were fetched
- Players whose records fell after row 1000 were silently dropped (including donk, broky, jimpphat)

### The Fix
- Added `fetchAllRows()` pagination helper in `supabaseDataLoader.ts`:
  - Fetches data in 1000-row batches using `.range(offset, offset + pageSize - 1)`
  - Continues fetching until `data.length < pageSize`
  - Runs all three stat table queries in parallel via `Promise.all()` for efficiency
  - Automatically handles any table size

### Results
- Before: 1000 general_stats rows → 134 unique players
- After: 1896 general_stats rows → 300 unique players
- All missing players (donk, broky, jimpphat) now included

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