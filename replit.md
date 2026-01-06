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

## Top Performer Impact Feature
- **Purpose**: Display the impact of top performers on their team's success, comparing elite players to league average.
- **Current Mode**: Shows top performers by team compared to league average PIV (0.85) and TIR.
- **Impact Score Formula**: `(PIV delta × 10) + (TIR delta × 5)` - measures player's contribution above league average.
- **API Endpoint**: `GET /api/roster-impact` returns top 5 impact performers with status indicator ('warming' or 'ready').
- **Dashboard Widget**: "Top Performer Impact" widget included in default dashboard.
- **Cache Handling**: Widget polls every 5s during cache warm-up, auto-refreshes when data becomes available.
- **Data Displayed**: Player name, team, PIV vs league average, TIR vs league average, calculated impact score.
- **Implementation Files**: `server/rosterImpactAnalyzer.ts`, `client/src/components/dashboard/widgets/RosterImpact.tsx`.

### Future Enhancement: True Transfer Tracker
To convert this into a real transfer impact tracker, we'd need:
1. **Historical roster data** - Track player X was on Team A before date Y, then moved to Team B
2. **PIV/TIR snapshots** - Store metrics from before and after each move to calculate actual transfer impact
3. **Data source**: Either HLTV API roster history or manual roster change logging in Supabase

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
- **Capabilities**: Manual team selection with TIR-based sorting, multi-format image templates (Twitter 16:9, Instagram 1:1, Stories 9:16) with map-specific backgrounds, animated video previews using Remotion (12-second at 30fps), formula-based win probability predictions with factor breakdown (TIR, Map Pool, H2H, Momentum, Deficiency), T-side/CT-side performance indicators, team statistics display, decimal odds display, and optional watermark toggle.
- **Technical Implementation**: Frontend (`MatchPreviewPage.tsx` with ShadCN UI), video (`MatchPreviewVideo.tsx` using Remotion), map images (`client/src/lib/mapImages.ts`), backend (`hltvService.ts` for image caching synced with `matchPredictor.ts`). Style variants include Dark, Vibrant, Minimal.
- **Map Images**: Stored in `public/maps/` directory. Mapping utility at `client/src/lib/mapImages.ts` converts map names (de_dust2, de_mirage, etc.) to image paths.

## Odds API Infrastructure
- **Status**: Framework ready, awaiting API integration
- **Endpoints**:
  - `GET /api/odds/status` - Check if market odds API is connected
  - `GET /api/odds/matchup/:team1/:team2` - Get odds for specific matchup
  - `GET /api/hltv/upcoming-matches` - List upcoming CS2 matches from HLTV
- **Implementation**: `server/hltvService.ts` has `getOddsForMatchup()` placeholder ready for API integration.

## Prediction Logging & Calibration System
- **Purpose**: Log all predictions (formula and ML) with market odds for future validation and calibration analysis.
- **Database Table**: `prediction_logs` in Supabase with 26 fields including formula probabilities, ML probabilities, shaped probabilities, market odds, and verification status.
- **Confidence Shaping**: Uses tanh-based soft ceiling at 70% to compress extreme probabilities based on the insight that directional accuracy is strong but probability calibration needs work.
- **API Endpoints**:
  - `POST /api/predictions/log` - Log new prediction with all probability fields
  - `POST /api/predictions/:id/verify` - Record actual match outcome
  - `GET /api/predictions/calibration` - Get calibration stats with buckets
  - `GET /api/predictions` - List predictions with filters (pending/verified)
  - `GET /api/predictions/test-shaping` - Test confidence shaping function
- **Frontend**: PredictionHistoryPage (`/match-predictor/history`) with calibration bucket visualization, accuracy tracking, and manual verification dialog.
- **Implementation Files**: `server/predictionLogger.ts`, `shared/schema.ts` (prediction_logs table), `client/src/pages/PredictionHistoryPage.tsx`.
- **Strategy**: Accumulate 100+ predictions before calibration tuning. Current 40-match sample too small for statistically significant adjustments.

## ML Training Strategy (DORMANT)
- **Status**: DORMANT - Infrastructure in place but not actively used. Formula predictor (77.5% accuracy) is the primary system.
- **Objective**: Develop a machine learning predictor to complement the formulaic Match Predictor.
- **Technical Issues**:
  - Training takes 30-60+ minutes (1000+ matches × 2 symmetric × 68 features)
  - Server restarts lose in-memory job state (no checkpoint/resume capability)
  - Last trained model: ROC-AUC 0.495 (random chance) with old 12-feature set
  - New 24-feature training (clutch rate, KAST, pistol WR, economic efficiency, H2H, consistency) never completed due to server restarts
- **Decision**: Keep ML infrastructure dormant rather than delete - may revisit with better architecture (background jobs, checkpointing, or external training)
- **ML System Architecture**: 6-step training pipeline: Dataset Builder, Feature Extraction, Data Quality Filtering, Model Training, Validation, and Model Caching. Training triggered only via POST `/api/ml/train` (no auto-training).
- **Implementation Files**: `server/mlTraining.ts`, `server/datasetBuilder.ts`, `server/trainingStatus.ts`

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