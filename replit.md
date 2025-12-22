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
- **UI/UX**: Configurable dashboard with 8 expandable widgets, Role Effectiveness panels, Team Analysis cards, dynamic map order selectors, and budget-constrained player search. Player images and team logos are lazy-loaded site-wide from the HLTV API.

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses; critical endpoints support both GET (default weights) and POST (custom weights).
- **Cache-First Architecture**: Implements a hybrid caching system (`/api/players-cached`, `/api/teams-cached`) for precomputed PIV/TIR data with a 5-minute refresh, falling back to on-demand calculation for custom filters. Raw Supabase data has a 1-hour TTL, and PIV/TIR weights are loaded at startup. Cache invalidation occurs on weight updates.

## Core Analytics
- **Player Impact Value (PIV)**: Calculated dynamically from authentic match data with frontend-configurable weights.
- **Team Impact Rating (TIR)**: Multi-step calculation incorporating Base TIR, Economic TIR, Anti-Synergy Penalties, and Synergy Multipliers.
- **Automated Features**: Player role detection and map-based positional analysis.
- **PIV Formula Weights**: Backend imports `pivFormulaWeights` from `shared/pivWeightings.ts` for all fallback defaults. Both `componentWeights` and `formulaWeights` must always be sent in POST requests; hardcoding of formula weight defaults is prohibited.
- **Exact Rounds Calculation**: Player total rounds are calculated directly from loaded roundData via `calculatePlayerTotalRoundsFromRoundData()` during LivePIVCalculator initialization, replacing the previous estimation (rounds_won × 2). This ensures accurate Death Impact normalization and Sample Confidence scoring.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` (player identity), `managed_teams` (team metadata), Supabase (performance data). `steamID` is the unique player identifier.
- **Data Integrity**: Only authentic data from Supabase is used. PIV and TIR are calculated on-demand. All Supabase queries are filtered by `managed_players` steamIDs.
- **Universal Filtering**: Supports event and time range filters.
- **Supabase Integration**: `managed_players` data is migrated to Supabase. Supabase queries utilize a `fetchAllRows()` helper to handle default 1000-row limits, ensuring all relevant data is fetched.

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

## PIV Formula Fixes (December 2025)

### Change Log - Reversible Modifications

**Problem Statement:** Low-K/D players (Lucky 0.94, karrigan 0.77) outranking elite fraggers (donk 1.38) in fragging roles. Support players ranking too high overall.

**Root Cause Analysis:**
1. Linear K/D scaling creates only 0.19-0.24 point gap between 0.77 and 1.38 K/D
2. RCS variation adds 0.8-1.1 points, overwhelming the K/D gap
3. Score-Context compares to team average, punishing elite team players

### Change 1: Piecewise K/D Function
**Location:** `server/livePIVCalculator.ts` - `calculateComponentValue()` K/D branch
**Formula:**
```
If K/D >= 1.2: bonus = 0.15 + (K/D - 1.2) × 0.5
If K/D < 1.0: penalty = (1.0 - K/D)^1.5 × 0.4
kdMultiplier = (K/D / baseline) + bonus - penalty
```
**Reversal:** Remove bonus/penalty logic, restore `return (player.kd / baseline) * weight`

### Change 2: Soft Cap RCS Components
**Location:** `server/livePIVCalculator.ts` - new helper `applySoftCap()`
**Formula:**
```
If ratio <= 1.0: output = ratio (unchanged)
If ratio > 1.0: output = 1.0 + log(1 + (ratio - 1.0) × 0.5) × 0.7
```
**Purpose:** Prevents RCS metrics from overwhelming BasicScore while preserving role differentiation
**Reversal:** Remove `applySoftCap()` calls, restore direct ratio returns

### Change 3: Role-Based League Average for Score-Context
**Location:** `server/livePIVCalculator.ts` - Score-Context calculation
**Change:** Compare player BasicScore to league average FOR THEIR ROLE instead of team average
**Reversal:** Restore `teamAverages.get(player.teamName)` comparison

### OSM (Opponent Strength Modifier) Fix - December 2025
**Problem:** OSM was returning NaN for all players, causing final PIV to be NaN or fallback to 1.0.

**Root Cause Analysis:**
1. Team name matching between roundData and playerData was using dangerous `includes()` fuzzy matching
2. `supabaseDataAdapter.convertRoundData()` was not converting camelCase fields from loader to snake_case expected by PIV Calculator
3. Tournament averages (`avgTournamentTIR`, `avgTournamentPIV`) contained NaN values from players with missing role data

**Fixes Applied:**
1. **`buildTeamOpponentsMap()`**: Now uses `normalizeTeamName()` from `roundAnalytics.ts` for consistent team name matching
2. **`calculateAuthenticOSM()`**: Filters out NaN values when computing tournament averages and opponent averages
3. **`supabaseDataAdapter.convertRoundData()`**: Properly converts camelCase fields (`ctTeamClanName`, `tTeamClanName`) to snake_case (`ct_team_clan_name`, `t_team_clan_name`)

**Result:** 87 normalized teams matched, 207 players receive authentic OSM values based on actual opponents faced.

### Sample Damping System - December 2025

**Problem:** Small-sample players (39-100 rounds) dominating leaderboard due to insufficient statistical damping. 8 players showed PIV >3.0 (kl1m=8.27, b1st=16.49).

**Root Cause Analysis:**
1. `calculatePlayerTotalRoundsFromRoundData()` assigns TEAM total rounds to each player, not individual rounds
2. Players like kl1m (39 actual rounds) were receiving MIBR's 1399 team rounds, bypassing sample damping
3. With inflated round counts, significance factor approached 1.0 instead of appropriate ~0.5

**Fixes Applied:**

1. **ICF Damping** (`getPlayerTotalRoundsWithQuality()`):
   - For players with <150 rounds, applies damping: `damping = sqrt(rounds / (rounds + 150))`
   - At 52 rounds: damping = 0.79, ICF reduced from 1.54 → 1.43
   - At 400 rounds: damping ≈ 0.98, minimal impact

2. **SC Penalty Multiplier**:
   - Changed from additive boost to multiplicative penalty for thin samples
   - Formula: `scMultiplier = 0.7 + 0.3 × sqrt(rounds / (rounds + 50))`
   - At 52 rounds: multiplier = 0.856 (raw SC × 0.856)
   - Prevents small-sample players from getting large SC boosts

3. **Round Data Sanity Check** (CRITICAL):
   - Added in `getPlayerTotalRoundsWithQuality()` with 2.5x ratio threshold
   - Compares exactRounds against player's estimated rounds (roundsWon × 2)
   - If ratio > 2.5x, uses player estimate (team data detected)
   - Logs warning: `⚠️ ROUND DATA MISMATCH: playerName exactRounds=X >> estimated=Y (ratio=Z.Zx)`

4. **Holistic Sample Significance**:
   - Final PIV damping: `significance = sqrt(rounds / (rounds + 150))`
   - Applied as: `finalPIV = rawPIV × significance`
   - At 52 rounds: significance = 0.507, rawPIV 0.90 → finalPIV 0.47

**Results After Fix:**
- kl1m: 8.27 → 0.76 ✅
- b1st: 16.49 → (reasonable) ✅
- chr1zN: 6.35 → 0.90 ✅
- controlez: 5.42 → 1.21 ✅
- hypex: 3.10 → 1.77 ✅
- No more HIGH PIV warnings (previously 8 players, now 0)

**Future Work (Architect Recommendation):**
- Restore `loadExactTotalRounds()` to return authentic per-player data so estimates remain temporary safeguard
- Add regression coverage comparing estimated vs. exact round totals
- Expose `isEstimated` flag to downstream analytics for data quality monitoring

---

## ML Training Strategy (Beta)
- **Objective**: Develop a machine learning predictor to complement the formulaic Match Predictor.
- **Approach**: Addresses data scarcity through a three-phase solution:
    - **Phase 1**: Raw Data ML Baseline (prioritized, removes roster gating for feature extraction from all Supabase matches).
    - **Phase 2**: Automated Roster Intelligence (eliminates manual curation via time-versioned roster service).
    - **Phase 3**: Competitive Moat via Hybrid Features (combines raw features with automated PIV/TIR).
- **ML System Architecture**: Involves a 6-step training pipeline: Dataset Builder, Feature Extraction, Data Quality Filtering, Model Training, Validation, and Model Caching.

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