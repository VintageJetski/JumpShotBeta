# Overview

The CS2 Analytics Platform provides in-depth analysis of Counter-Strike 2 player and team performance. It calculates Player Impact Value (PIV) and Team Impact Rating (TIR) from authentic match data, offering insights for scouting, team optimization, and match prediction. The platform aims to be a leading analytical tool in competitive CS2, featuring a robust match predictor and an advanced scouting system.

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
- **UI/UX**: Configurable dashboard with expandable widgets, role effectiveness panels, team analysis cards, dynamic map order selectors, and budget-constrained player search. Player images and team logos are lazy-loaded site-wide from the HLTV API.

## Navigation System
- **Structure**: Features are organized into three sections: PREDICTOR, TEAM MANAGEMENT, and STATS.
- **Components**: Includes a HomePage, Header for navigation, and a dynamic Sidebar. Admin routes are also supported.

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses; critical endpoints support both GET (default weights) and POST (custom weights).
- **Cache**: Manual-only cache refresh system for precomputed PIV/TIR data, with persistent storage in Supabase Storage for instant startup.

## Cache Persistence System
- **Purpose**: Eliminates ~75-second recomputation on server restart by persisting precomputed cache to Supabase Storage.
- **Storage**: Supabase Storage bucket `app-cache`, file `precomputed-cache.json` containing players, teams, and round metrics.
- **Startup Flow**: 5s delay → check persisted cache → instant load if available (<1s), else full recompute (~75s).
- **Cache Contents**: Precomputed PIV values for all players, TIR values for all teams, and round metrics (buy types, win rates, economy data).
- **Admin-Only Refresh**: Data refresh is restricted to the Admin Cache Management page (`/admin/cache`). No refresh button on public-facing pages.
- **Key Files**: `server/cachePersistence.ts` (save/load/clear), `server/precomputedCache.ts` (in-memory cache + persistence integration).
- **API Endpoints**:
  - `GET /api/precomputed-cache/stats` — Cache status, player/team counts, last refresh time, health info.
  - `POST /api/precomputed-cache/refresh` — Triggers full recomputation from Supabase data (clears data cache first).
  - `POST /api/precomputed-cache/force-init` — Forces re-initialization if cache failed to load.
  - `POST /api/precomputed-cache/clear-persisted` — Removes persisted cache from Supabase Storage (next restart will recompute).
- **Admin UI**: `AdminCachePage.tsx` at `/admin/cache` — displays cache stats (player/team counts, age, version, refresh history), provides Refresh Data and Clear Cache actions.

## Core Analytics
- **Player Impact Value (PIV)**: Dynamically calculated with frontend-configurable weights, including a piecewise K/D function, soft-capped RCS components, and role-based league average for Score-Context. It incorporates temporal decay blending recent and all-time PIV.
- **Team Impact Rating (TIR)**: Multi-step calculation incorporating Base TIR, Economic TIR, Anti-Synergy Penalties, and Synergy Multipliers.
- **Automated Features**: Player role detection and map-based positional analysis.
- **OSM (Opponent Strength Modifier)**: Uses round-weighted opponent averaging with a parity-aware formula.
- **Sample Damping System**: Two-tier approach for small-sample reliability including ICF Damping and SC Penalty Multiplier.
- **Data Integrity**: Uses only authentic data from Supabase, filtered by `managed_players` steamIDs. PIV and TIR are calculated on-demand.
- **Universal Filtering**: Supports event and time range filters.

## Steam ID Handling
- **Precision Issue**: JavaScript's `Number` type causes precision loss with 17-digit Steam IDs.
- **Solution**: `server/steamIdUtils.ts` provides `safeSteamId()` and `safeSteamIdArray()` functions for safe string/number/bigint/scientific-notation conversions. Supabase queries for bigint `steam_id` columns use `steam_id::text` to ensure string output. Steam IDs must remain strings throughout the pipeline.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players`, `managed_teams`, and Supabase for performance data. `steamID` is the unique player identifier.

## Top Performer Impact Feature
- **Functionality**: Displays impact of top performers using an Impact Score formula `(PIV delta × 10) + (TIR delta × 5)`.
- **Integration**: Available via `GET /api/roster-impact` and integrated into a dashboard widget.

## Scout Feature
- **Capabilities**: Derives player roles, calculates FIT/POT scores, budget-constrained player search, team analysis dashboard, identifies undervalued players, and offers deficiency-driven recommendations.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Uses Historical Consistency, Recent Form, and Matchup History.
- **Series Prediction**: Calculates probabilities for BO3/BO5 scenarios.
- **Map Pool Analysis**: Utilizes match data for team map preferences and win rates.
- **Odds View**: Displays predictions in decimal odds format.

## Match Preview Feature
- **Purpose**: Generates shareable marketing content for social media.
- **Capabilities**: Manual team selection, multi-format image templates (Twitter 16:9, Instagram 1:1, Stories 9:16) with map-specific backgrounds, animated video previews using Remotion, formula-based win probability, T-side/CT-side performance indicators, team statistics, decimal odds display, and optional watermark.

## Odds API Infrastructure
- **Status**: Framework ready, awaiting API integration.
- **Endpoints**: `GET /api/odds/status`, `GET /api/odds/matchup/:team1/:team2`, `GET /api/hltv/upcoming-matches`.

## Prediction Logging & Calibration System
- **Purpose**: Logs predictions with market odds for validation and calibration.
- **Database**: `prediction_logs` in Supabase.
- **Confidence Shaping**: Uses tanh-based soft ceiling at 70%.
- **Frontend**: PredictionHistoryPage (`/match-predictor/history`) with calibration visualization, accuracy tracking, and manual verification.

## ML Training Strategy
- **Status**: Dormant; formula predictor is primary. Infrastructure preserved for future logistic regression ML predictor development.

## Territory Control Analysis Feature
- **Functionality**: Manual zone mapping and territorial control analysis using Round 4 position data. Analytics show round totals (cumulative kills, contest intensity, presence times).

## Tactical Insights Feature
- **Functionality**: AI-driven tactical analysis from 2D replay. Features Execute Detection Banner, Insight Cards, Role-Based Performance Summary, Zone Control Sidebar, Strategic Metrics, and a canvas-based Tactical Analysis Map.

## Team Analysis Feature
- **Purpose**: Team-centric command center for coaches, located at `/team-analysis`.
- **Design System**: Stripe/Linear-inspired with glassmorphism (backdrop-blur, semi-transparent backgrounds), gradient accents, navy color scheme. UI primitives: GlassCard, InsightBanner, PerformanceBadge, StatCard.
- **Layout**: Team selector, team overview panel (TIR/PIV, player roster with gradient PIV progress bars, T/CT side comparison), Hero Insights section, and a 5-tab analysis interface.
- **Hero Insights Section**: 6 visually distinct Stripe-style gradient cards between overview and tabs:
    1. **Opening Duels** (violet, tall 2-row span) — Team opening kill rate, top 2 openers with player images
    2. **Force Buy Efficiency** (emerald) — Force round win rate vs benchmark, mini bar chart of all buy types
    3. **5v4 Closer** (amber) — Man-advantage conversion rate with progress bar
    4. **Post-Plant** (cyan) — Post-plant win rate with per-map A/B site breakdowns
    5. **Clutch Factor** (rose) — Clutch conversion rate, clutch specialist spotlight
    6. **Star Player** (blue) — Top PIV player with avatar glow, PIV/delta/best map stats grid
- **Tabs**:
    1. **Strengths & Weaknesses**: Side performance panel (T-Side/CT-Side win rates, 5v4/4v5 conversion), strength/weakness cards with drilldowns to specific rounds.
    2. **Economy**: Economy metrics cards: Full Buy Win Rate, Force Round Win Rate, Eco Round Win Rate, Pistol Round Win Rate.
    3. **Player Attribution**: Per-player opening duel performance, clutch performance breakdown, and PIV-based performance summaries.
    4. **Team Tendencies**: Buying behavior distribution, utility usage (smokes/flashes/molotovs/HE), utility damage, flash assists, opening kill rate, trade kill/death rates, and map breakdown (win rates, site preference, round end methods).
    5. **H2H**: Head-to-head matchup analysis against opponents with map breakdowns and recent match history.
- **API Endpoints**: `GET /api/team-analysis/:teamName`, `GET /api/team-analysis/tendencies/:teamName`, `GET /api/team-analysis/matches/:teamName`.

## Match Detail Feature
- **Purpose**: Auto-generated round-by-round breakdown of any match, accessed via `/matches/:fileId`. Supports deep-linking to specific rounds (`?round=X`).
- **Content**: Match header, player roster cards, interactive round timeline, expandable round detail cards (winner, win reason, equipment, bomb status, clutches), economy table, and economy progression chart (Recharts).
- **Data Flow**: Fetches match metadata, round data, player rosters, and clutch information from Supabase. Player resolution against `managed_players`.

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

# Key Supabase Tables (Referenced by Team Analysis & Match Detail)

- `managed_players`: Player identity (name, steam_id, roles, images).
- `managed_teams`: Team metadata.
- `matches`: Match metadata (file_id, map, date, teams, scores, event).
- `rounds`: Round-by-round data (equipment, buy types, winner, bomb, win reason).
- `player_match_summary`: Per-player per-match statistics.
- `clutches_data`: Clutch events.
- `kill_stats`: Per-player per-event kill statistics (first kills, first deaths).
- `teams`: Team name/ID mapping.
- `events`: Event name/ID mapping.