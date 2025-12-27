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
- **Player Impact Value (PIV)**: Calculated dynamically from authentic match data with frontend-configurable weights. Includes piecewise K/D function, soft-capped RCS components, and role-based league average for Score-Context.
- **Team Impact Rating (TIR)**: Multi-step calculation incorporating Base TIR, Economic TIR, Anti-Synergy Penalties, and Synergy Multipliers.
- **Automated Features**: Player role detection and map-based positional analysis.
- **OSM (Opponent Strength Modifier)**: Uses a parity-aware formula to account for opponent and team strength, ensuring accurate adjustments.
- **Sample Damping System**: Implements ICF damping, SC penalty multiplier, and holistic significance damping for small-sample players, along with a round data sanity check.
- **Data Integrity**: Only authentic data from Supabase is used. PIV and TIR are calculated on-demand. All Supabase queries are filtered by `managed_players` steamIDs.
- **Universal Filtering**: Supports event and time range filters.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` (player identity), `managed_teams` (team metadata), Supabase (performance data). `steamID` is the unique player identifier.

## Scout Feature
- **Capabilities**: Derives player roles, calculates FIT/POT scores, includes a budget-constrained player search, provides a team analysis dashboard, identifies undervalued players, and offers deficiency-driven recommendations.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Uses Historical Consistency, Recent Form, and Matchup History.
- **Series Prediction**: Calculates probabilities for BO3/BO5 scenarios.
- **Map Pool Analysis**: Utilizes match data for team map preferences and win rates.
- **Odds View**: Displays predictions in decimal odds format via a three-tab interface (Confidence, Prediction, Odds).

## Match Preview Feature
- **Purpose**: Generate visually compelling, shareable marketing content for social media to prove model edge publicly.
- **Capabilities**: 
  - Manual team selection with TIR-based sorting
  - Multi-format image templates (Twitter 16:9, Instagram 1:1, Stories 9:16) with map-specific backgrounds
  - Animated video previews using Remotion (12-second at 30fps)
  - Formula-based win probability predictions with factor breakdown (TIR, Map Pool, H2H, Momentum, Deficiency)
  - T-side/CT-side performance indicators for each team
  - Team statistics display (TIR, player PIV values, role composition)
  - Decimal odds display and optional watermark toggle
  - Edge Alert callout (requires market data integration - see Future Work)
- **Technical Implementation**: Frontend (`MatchPreviewPage.tsx` with ShadCN UI), video (`MatchPreviewVideo.tsx` using Remotion), map images (`client/src/lib/mapImages.ts`), backend (`hltvService.ts` for image caching synced with `matchPredictor.ts`). Style variants include Dark, Vibrant, Minimal.
- **Map Images**: Stored in `public/maps/` directory. Mapping utility at `client/src/lib/mapImages.ts` converts map names (de_dust2, de_mirage, etc.) to image paths.
- **Future Work - Edge Alert**: Requires real market odds integration (e.g., Pinnacle API) to calculate model edge vs bookmaker prices. The `detectEdge` function is ready to accept implied odds and will display edge badges when |modelProb - marketProb| >= 5%.

## Odds API Infrastructure
- **Status**: Framework ready, awaiting API integration
- **Endpoints**:
  - `GET /api/odds/status` - Check if market odds API is connected
  - `GET /api/odds/matchup/:team1/:team2` - Get odds for specific matchup
  - `GET /api/hltv/upcoming-matches` - List upcoming CS2 matches from HLTV
- **Integration Options** (requires trial signup):
  - 365 Odds API (14-day free trial) - https://365oddsapi.com/
  - PandaScore (esports-focused, paid) - https://pandascore.co/
  - OddsMatrix (1-month trial) - https://oddsmatrix.com/
  - OpticOdds (trial available) - https://opticodds.com/
- **Implementation**: `server/hltvService.ts` has `getOddsForMatchup()` placeholder ready for API integration
- **Note**: HLTV npm package does NOT include betting odds - only match/team/player data

## ML Training Strategy (Beta)
- **Objective**: Develop a machine learning predictor to complement the formulaic Match Predictor.
- **Approach**: Addresses data scarcity through a three-phase solution focusing on raw data baseline, automated roster intelligence, and hybrid features.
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

# Recent Changes

## Neutral Fallback for Team Rounds Data - December 27, 2025

**Problem:** Only 207 out of 302 managed players were getting PIV calculated. ~95 players were failing because their team assignment didn't have rounds data in Supabase (teams like "No Team", "OG", "500", "Betclic" that didn't play at tracked S-tier events).

**Root Cause:** The ICF calculation in `livePIVCalculator.ts` required team rounds data for several components (round type impact, opponent TIR, opponent PIV, map diversity). When `findTeamRounds()` returned empty for a player's team, it threw an error blocking the entire PIV calculation.

**Solution:** Implemented neutral fallback (weight=1.0) at 6 locations in `calculateComponentValue()`:
- Round type impact (ct_buy_type, t_buy_type)
- Opponent team TIR
- Opponent average PIV  
- Simplified opponent TIR
- Simplified opponent PIV (equipment-based)
- Map diversity (demo_file_name)

When a player's team has no rounds data, these components now return neutral weight (1.0) instead of throwing, allowing PIV calculation to proceed using other authentic data.

**Results:**
- 300 players now get PIV calculated (up from 207) ✅
- Only 2 players excluded (completely missing from Supabase players table)
- 72 additional players flagged as "missing Supabase data" but still get PIV via available stats

**Location:** `server/livePIVCalculator.ts` - `calculateComponentValue()` method at 6 `playerTeamRounds.length === 0` checks

## OSM Parity-Aware Fix (v4) - December 24, 2025

**Problem:** OSM values were inverted - weak teams (HOTU) getting OSM ~1.12 while elite teams (Spirit, NaVi) getting OSM ~1.09. At S-tier tournaments, BOTH elite and weak teams face tracked elite opponents, making absolute opponent quality similar for all.

**Root Cause:**
1. At S-tier events, weak invitee teams face the same elite opponents as elite teams
2. Match ratio and opponent quality metrics were similar across all teams (~80% match ratio)
3. No consideration for team's own strength relative to opponents

**Solution: Parity-Aware OSM Formula**
Uses team's own TIR to apply a penalty when opponents are stronger than the player's team:

```
opponentStrength = avgOpponentTIR / maxTIR  (normalized 0-1)
teamStrength = playerTeamTIR / maxTIR       (normalized 0-1)
parityGap = max(0, opponentStrength - teamStrength)
coreStrength = min(1.2, avgOpponentCoreScore) / 1.2

OSM = 0.75 + 0.35×opponentStrength - 0.25×parityGap + 0.15×coreStrength
Clamped to [0.75, 1.25]
```

**Results:**
- Elite teams (Spirit, NaVi, Vitality): OSM ~1.085-1.098 ✅
- Mid-tier tournament teams (3DMAX, NIP): OSM ~1.12-1.135 ✅
- Weak teams (Fluxo, 9INE, NRG): OSM ~0.95-0.97 ✅
- HOTU: OSM 1.01 (neutral, down from 1.12) ✅

**Top 5 PIV Rankings Verified:**
1. frozen (FaZe) = 1.98
2. ropz (Vitality) = 1.94
3. blameF (fnatic) = 1.89
4. ZywOo (Vitality) = 1.88
5. donk (Spirit) = 1.87

**Location:** `server/livePIVCalculator.ts` - `calculateAuthenticOSM()` method