# Overview

The CS2 Analytics Platform offers in-depth analysis of Counter-Strike 2 player and team performance by calculating Player Impact Value (PIV) and Team Impact Rating (TIR) from authentic match data. It provides unique insights for scouting, team optimization, and match prediction, aiming to become a leading analytical tool in the competitive CS2 ecosystem with features such as a robust match predictor and an advanced scouting system.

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
- **Section-Based Navigation**: Features organized into 3 purpose-driven sections (PREDICTOR, TEAM MANAGEMENT, STATS) to reduce cognitive load.
- **HomePage**: Videogame-style section cards with hover animations.
- **Header**: Logo links to home, section links for quick navigation.
- **Dynamic Sidebar**: Populates based on active section from route detection.
- **Admin Routes**: Handled separately and can be hidden via `VITE_HIDE_ADMIN` environment variable.

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses; critical endpoints support both GET (default weights) and POST (custom weights).
- **Cache-First Architecture**: Manual-only cache refresh system for precomputed PIV/TIR data. Cache persists for 30 days and falls back to on-demand calculation for custom filters.

## Core Analytics
- **Player Impact Value (PIV)**: Dynamically calculated with frontend-configurable weights, including a piecewise K/D function, soft-capped RCS components, and role-based league average for Score-Context.
  - **Temporal Decay**: Blends 60% recent (last 3 months, referenced to most recent event date) + 40% all-time PIV. Players with <30 recent rounds use 100% all-time PIV.
- **Team Impact Rating (TIR)**: Multi-step calculation incorporating Base TIR, Economic TIR, Anti-Synergy Penalties, and Synergy Multipliers.
- **Automated Features**: Player role detection and map-based positional analysis.
- **OSM (Opponent Strength Modifier)**: Uses round-weighted opponent averaging with a parity-aware formula to accurately reflect strength of schedule.
- **Sample Damping System**: Two-tier approach for small-sample reliability including ICF Damping and SC Penalty Multiplier. Holistic Significance Damping was removed to prevent triple-punishment for low-sample players.
- **Data Integrity**: Uses only authentic data from Supabase, filtered by `managed_players` steamIDs. PIV and TIR are calculated on-demand.
- **Universal Filtering**: Supports event and time range filters.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` (player identity), `managed_teams` (team metadata), Supabase (performance data). `steamID` is the unique player identifier.

## Top Performer Impact Feature
- **Purpose**: Displays the impact of top performers on team success using an Impact Score formula: `(PIV delta × 10) + (TIR delta × 5)`.
- **Integration**: Available via `GET /api/roster-impact` and integrated into a dashboard widget.

## Scout Feature
- **Capabilities**: Derives player roles, calculates FIT/POT scores, includes budget-constrained player search, team analysis dashboard, identifies undervalued players, and offers deficiency-driven recommendations.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Uses Historical Consistency, Recent Form, and Matchup History.
- **Series Prediction**: Calculates probabilities for BO3/BO5 scenarios.
- **Map Pool Analysis**: Utilizes match data for team map preferences and win rates.
- **Odds View**: Displays predictions in decimal odds format.

## Match Preview Feature
- **Purpose**: Generates visually compelling, shareable marketing content for social media.
- **Capabilities**: Manual team selection with TIR-based sorting, multi-format image templates (Twitter 16:9, Instagram 1:1, Stories 9:16) with map-specific backgrounds, animated video previews using Remotion, formula-based win probability predictions, T-side/CT-side performance indicators, team statistics, decimal odds display, and optional watermark toggle.

## Odds API Infrastructure
- **Status**: Framework ready, awaiting API integration.
- **Endpoints**: `GET /api/odds/status`, `GET /api/odds/matchup/:team1/:team2`, `GET /api/hltv/upcoming-matches`.

## Prediction Logging & Calibration System
- **Purpose**: Logs all predictions (formula and ML) with market odds for future validation and calibration analysis.
- **Database Table**: `prediction_logs` in Supabase.
- **Confidence Shaping**: Uses tanh-based soft ceiling at 70% to compress extreme probabilities.
- **API Endpoints**: For logging, verification, calibration, and testing shaping.
- **Frontend**: PredictionHistoryPage (`/match-predictor/history`) with calibration bucket visualization, accuracy tracking, and manual verification.

## ML Training Strategy
- **Status**: Dormant; formula predictor is primary. Infrastructure preserved for future development of a logistic regression ML predictor.

## Territory Control Analysis Feature
- **Purpose**: Manual zone mapping and territorial control analysis using authentic Round 4 position data.
- **Functionality**: Zone mappings stored locally and server-side cache. Analytics show round totals (cumulative kills, contest intensity, presence times).

## Tactical Insights Feature
- **Purpose**: AI-driven tactical analysis from 2D replay with core CS2 game understanding.
- **Features**: Execute Detection Banner, Insight Cards (type, confidence, impact), Role-Based Performance Summary, Zone Control Sidebar, Strategic Metrics, and a canvas-based Tactical Analysis Map.

## Team Analysis Feature
- **Purpose**: Team-centric command center for coaches to review daily performance, located at `/team-analysis` in the TEAM MANAGEMENT section.
- **Sections**:
  1. **Team Overview Panel**: Team selector, TIR/PIV display, clickable player roster cards (click to filter, purple highlight on selected, dimmed unselected), T/CT side performance comparison.
  2. **Strengths & Weaknesses Engine**: Auto-detected from round metrics (e.g., pistol/eco/force/full-buy win rates, side performance, bomb plant, post-plant, retake, clutch rates), compared to league benchmarks with drilldown to specific rounds. W/L toggle buttons on drilldowns. Clutch Conversion Rate benchmark: 10%.
  3. **Player Attribution**: Per-player clutch breakdowns and performance summaries with PIV.
  4. **Team Tendencies**: Three sub-sections analysing the team's own patterns:
     - **Buying Behaviour**: Buy type distribution (CT/T side) with frequency bars and win rates, after-loss force/save patterns.
     - **Utility & Trades**: Team utility per round, breakdown by type (smokes/flashes/molotovs/HE), util damage (CT/T split), flash assists, opening kill rate, trade kill/death rates with per-player breakdown.
     - **Map Breakdown**: Expandable cards per map showing matches played, win rates (overall/CT/T), site preference (A/B), round end method distribution, buy type win rates per map.
- **Drilldown System**: Scenario-specific drilldowns (clutch1v1Rounds, clutch1v2Rounds, etc.) with rich context rows showing W/L badge, round number, map name (extracted from demo filenames), opponent team, CT/T colored badge, scenario badge, and player name. Player filter affects drilldown data. Each drilldown row links to the match detail page via hover-visible external link icon, deep-linking to the specific round (`?round=X` query param).
- **Match Selector**: Dropdown positioned next to team logo in the overview header. Multi-select with checkboxes showing date/opponent/map/score per match. Quick filters: "All Matches" (default) and "Last 3 Months". Filters Team Tendencies tab data via `?fileIds=` query param. Hidden for teams with zero matches.
- **API Endpoints**: `GET /api/team-analysis/:teamName` for comprehensive analysis; `GET /api/team-analysis/tendencies/:teamName` for team tendency data (buying, utility, trades, map breakdown) — supports `?fileIds=id1,id2,...` for match filtering; `GET /api/team-analysis/matches/:teamName` for match list with fileId, date, opponent, map, score, eventName.
- **Design**: Tabbed layout with progressive disclosure, dark theme consistent with existing UI.

## Match Detail Feature
- **Purpose**: Auto-generated match detail pages providing round-by-round breakdown of any match in the database.
- **Route**: `/matches/:fileId` — linked from team analysis drilldown rows.
- **API**: `GET /api/match-detail/:fileId` — fetches match metadata, round data, player rosters, and clutch information from Supabase.
- **Content**: Match header (teams, score, map, date, event, game number), player roster cards with roles and images, interactive round timeline (clickable round tiles with color-coded CT/T wins, bomb plant/clutch indicators), expandable round detail cards (equipment values, buy types, bomb site, clutch outcomes), round-by-round economy table with half-time separator, overtime toggle, and economy progression chart.
- **Data Sources**: `matches`, `rounds`, `player_match_summary`, `clutches_data`, `teams`, `events` tables from Supabase. Players resolved via `managed_players` for names/roles/images.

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