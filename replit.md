# Overview

The CS2 Analytics Platform is a full-stack application designed to analyze Counter-Strike 2 player and team performance. It processes authentic match data to calculate Player Impact Value (PIV) scores and Team Impact Rating (TIR) values. The platform aims to provide detailed analytics for scouting, team composition analysis, and match prediction, offering insights beyond traditional statistics.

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

## Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Styling**: Tailwind CSS with custom gradient themes, using shadcn/ui component library based on Radix UI primitives.
- **State Management**: TanStack Query for server state.
- **Routing**: Wouter for lightweight client-side routing.
- **Build Tool**: Vite.

## Backend Architecture
- **Runtime**: Node.js with Express.js.
- **Language**: TypeScript with ES modules.
- **Data Processing**: Live calculation from raw data, no stored metrics.
- **Data Sources**: Supabase ONLY - no CSV fallbacks, no CSV processing.
- **API Design**: RESTful endpoints with JSON responses.

## Core Analytics Features
- **Player Impact Value (PIV)**: Calculated using authentic match data, considering clutch performance, multi-kill contextualization, ADR, KAST, trade synergy, economic performance, and flash combat quality.
- **Team Impact Rating (TIR)**: Computed using an authentic team synergy matrix, optimal role composition, economic team efficiency, and anti-synergy penalties. Integrates mathematical frameworks for Role Distribution Effectiveness and Synergy Network Coefficient Calculations.
- **Role Detection**: Automatic player role assignment (IGL, AWP, Spacetaker, Lurker, Anchor, Support).
- **Positional Analysis**: Map-based player positioning insights from XYZ coordinates.

## Data Flow (AUTHORITATIVE)

**SIMPLE 6-STEP DATA PIPELINE - NO EXCEPTIONS**:

1. **ROSTER MANAGEMENT**: `/teams-players` frontend manages player roster → `managed_players` table
   - Contains: steam_id, player name, T/CT roles, IGL status, active status
   - When players added to /teams-players → they filter into PIV calculations and all features

2. **PIV WEIGHT CONFIGURATION**: `/piv-weightings` frontend provides dynamic PIV formulas and weights
   - Each player role has different formulas requiring different raw data from Supabase
   - Frontend sends component weights to backend PIV calculations

3. **RAW DATA SOURCE**: Supabase provides authentic tournament performance data
   - ONLY source for raw statistics - NO CSV fallbacks, NO CSV processing
   - Raw data joined with managed_players by steam_id

4. **PIV CALCULATION**: Backend calculates PIV values for each player
   - Uses managed_players roles + dynamic weights from frontend + Supabase raw data
   - PIV values displayed in PLAYERS feature

5. **TIR CALCULATION**: PIV values feed into Team Impact Rating calculations
   - Dynamic weights from `/tir-weightings` frontend
   - Enables TEAMS and Match Predictor features

6. **CLEAN API DISTRIBUTION**: Dedicated APIs serve PIV and TIR data to each feature
   - Complexity only in frontend sending variables dynamically to backend APIs

## Data Flow Principles (CRITICAL)

### **AUTHORITATIVE DATA SOURCES**
- **PLAYER IDENTITY**: `managed_players` table is the ONLY authoritative source for player names, roles (T/CT), and IGL status
- **PERFORMANCE DATA**: Supabase is the ONLY source for tournament statistics (ADR, kills, rounds, etc.)
- **CRITICAL RULE**: Player names must NEVER come from Supabase - always use managed_players names
- **DATA BRIDGE**: steamID is the only connection between managed_players and Supabase data

### **CORRECT DATA FLOW**
```
/teams-players frontend → managed_players table → steamID → Supabase stats → PIV calculations
```

### **WRONG DATA FLOW (NEVER DO THIS)**
```
managed_players steamID → Supabase → Use Supabase player name ❌
```

### **CORE PRINCIPLES**
- **SINGLE SOURCE OF TRUTH**: `managed_players` table is authoritative for all player roster data, names, and roles
- **NO SYNTHETIC DATA**: Zero placeholder names, zero synthetic values, zero fallback systems
- **NO CSV PROCESSING**: Supabase ONLY for stats - no CSV fallbacks, no CSV imports, no CSV dependencies  
- **DYNAMIC WEIGHTS**: All PIV/TIR weights come from frontend configuration, not hardcoded values
- **LIVE CALCULATIONS**: PIV and TIR values calculated on-demand, never stored in database
- **AUTHENTIC DATA ONLY**: All calculations use real tournament data from Supabase
- **CLEAN API SEPARATION**: Dedicated endpoints serve specific data to each feature

### **ACTUAL DATA FLOW IMPLEMENTATION (VERIFIED)**

**✅ `/teams-players` frontend dynamically updates `managed_players` table**:
- `GET /api/teams-players` reads from `managedPlayers` table
- `POST /api/teams-players` inserts into `managedPlayers` table  
- `PUT /api/teams-players/update-field` updates `managedPlayers` table

**✅ System uses steamIDs from `managed_players` to query Supabase**:
- `storage.getManagedPlayers()` reads from `managedPlayers` table
- `supabaseDataLoader.loadPlayerStats()` takes `rosterPlayers` parameter
- Uses steamIDs to query Supabase: `.or(steam_id.eq.${id})`

### **ROSTER-FIRST FILTERING SYSTEM (IMPLEMENTED)**
✅ **COMPLETE**: Comprehensive multi-event data management system successfully processes all managed_players using managed_players as the authoritative source for player names and roles, following the correct 6-step data pipeline.

**KEY ACHIEVEMENTS**:
- **Roster-first filtering implemented**: All Supabase queries constrained to managed_players steamIds only
- **SteamID precision issue RESOLVED**: Query-Level String Casting eliminates JavaScript Number precision loss
- **Role loading migrated**: Reads exclusively from managed_players table (tRole, ctRole, igl columns)
- **CSV dependencies removed**: No CSV/heuristic role inference or roleParser dependencies
- **Batch processing implemented**: Large OR queries split into manageable batches to prevent Supabase query limitations

### **STEAMID PRECISION FIX (COMPLETED)**
✅ **CRITICAL ISSUE RESOLVED**: JavaScript Number.MAX_SAFE_INTEGER precision loss with large steamIDs fixed using Query-Level String Casting.

**PROBLEM**: Large steamIDs like `76561197960690195` were corrupted to `76561197960690190` due to JavaScript numeric precision limits.

**SOLUTION**: Modified all Supabase queries to use `steam_id::text` casting:
- `select('steam_id, user_name')` → `select('steam_id::text, user_name')`
- Applied to ALL queries in supabaseDataLoader.ts and routes.ts
- Preserves exact steamID values as strings throughout the pipeline

**VERIFICATION**: 
- Before: `{"steam_id":76561197960690190}` (precision loss)
- After: `{"steam_id":"76561197960690195"}` (exact string)
- FalleN's data now flows correctly through the entire system

**CURRENT STATUS**:
Data integrity restored. Investigating why PIV/TIR calculations aren't reaching frontend features despite successful steamID resolution.

## CRITICAL PIV ISSUES (UNRESOLVED)

### Issue #1: Sample Size Problem - Weak Players Ranking High
**SYMPTOM**: Substitute/weak players (xelex=113.2, mir, jks) ranking higher than elite performers (donk, Zywoo, b1t, Monesy, Heavygod)

**ROOT CAUSE**: 
- RoleContextualScore and BasicScore calculations normalize metrics against static baselines WITHOUT considering sample size
- Players with few rounds played can achieve near-perfect normalized scores (close to 1.0)
- Example: A substitute playing 50 rounds with decent stats gets same treatment as a star playing 500 rounds with elite stats
- The formula doesn't regress small-sample players toward team/league averages

**LOCATIONS**: 
- `server/livePIVCalculator.ts`: `calculateRoleContextualScore()` method
- `server/livePIVCalculator.ts`: `computeBasicScoreFromAuthenticData()` method

**IMPACT**: High - Makes PIV rankings unreliable for player evaluation and scouting

---

### Issue #2: Event Filtering Bug - Player PIV Varies by Event Selection
**SYMPTOM**: mir's PIV changes between "All Events" vs "Katowice only" despite only playing Katowice

**ROOT CAUSE**:
- When user selects "All Events", `supabaseDataLoader.loadPlayerStats()` builds eventIds for ALL tournaments in database
- Player stats get aggregated across events they didn't play in
- Zero-filled rows from non-participating events + team average smoothing creates different calculations
- A player's PIV should ONLY be calculated from events they actually participated in

**LOCATIONS**:
- `server/supabaseDataLoader.ts`: `loadPlayerStats()` method
- Event filtering logic in Supabase query construction

**IMPACT**: Critical - PIV values are non-deterministic and illogical

---

### Issue #3: Opponent Strength Modifier (OSM) Stuck at 1.0
**SYMPTOM**: All players showing OSM=1.000 instead of match-specific values (expected: 0.985-1.004)

**ROOT CAUSE**:
- `calculateOpponentStrengthScore()` falls back to 1.0 when opponent matching fails
- Round data opponent names don't match fuzzy-matched team names for filtered events
- Without working OSM: players facing tough opponents get no reward, players facing weak opponents get no penalty

**LOCATIONS**:
- `server/livePIVCalculator.ts`: `calculateOpponentStrengthScore()` method
- `server/livePIVCalculator.ts`: `buildTeamOpponentsMap()` method

**IMPACT**: Medium - Elite competition performance not properly rewarded

---

### Issue #4: Synthetic ×100 Multiplier in Frontend Display
**SYMPTOM**: Frontend still multiplies backend PIV by 100 before display

**ROOT CAUSE**:
- Backend philosophy moved to "pure formula" (no synthetic multipliers)
- Frontend display code still contains legacy ×100 formatting
- This reintroduces synthetic multipliers that /piv-weightings config doesn't expect

**LOCATIONS**:
- `client/src/pages/PlayersPage.tsx`
- `client/src/components/TeamPIVBarChart.tsx`
- PIV widget components

**IMPACT**: Low - Display inconsistency, violates "no synthetic multipliers" principle

---

### Expected vs Actual Rankings
**EXPECTED HIGH PERFORMERS**: donk, Zywoo, b1t, Monesy, Heavygod (elite stats, high round counts)
**ACTUAL HIGH PERFORMERS**: xelex (substitute), mir (single event), jks (average performance)

**CONCLUSION**: The PIV formula currently rewards small-sample luck over sustained elite performance.

## Tactical Analysis Principles
- Major chokepoints (Banana, Apartments, Middle) are more critical than bomb sites for controlling round flow and rotations.
- Strategic value weightings: Major chokepoints 95%, Bomb sites 70%, Key angles 70%, Support positions 60%, Spawns 0%.
- Presence in zones without combat still provides tactical advantage.
- Display priority: Sort zones by contest intensity to highlight tactical decisions.

# External Dependencies

## Core Dependencies
- **`@supabase/supabase-js`**: **ONLY**: Supabase database client for tournament data access.
- `@neondatabase/serverless`: PostgreSQL database connectivity.
- `drizzle-orm`: Type-safe database ORM.
- `@tanstack/react-query`: Server state management and caching.
- `@radix-ui/*`: Accessible UI component primitives.
- `recharts`: Data visualization and charting library.

## Utility Libraries
- `wouter`: Lightweight React router.
- `clsx`: Conditional CSS class management.
- `zod`: Runtime type validation.
- `nanoid`: Unique ID generation.