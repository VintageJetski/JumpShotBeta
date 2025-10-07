# Overview

The CS2 Analytics Platform is a full-stack application for analyzing Counter-Strike 2 player and team performance using authentic match data. It calculates Player Impact Value (PIV) and Team Impact Rating (TIR) to offer insights for scouting, team composition, and match prediction, moving beyond traditional statistics. The platform's ambition is to provide a robust analytical tool for the competitive CS2 scene.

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
- **Styling**: Tailwind CSS with custom gradient themes, using shadcn/ui (based on Radix UI).
- **State Management**: TanStack Query for server state.
- **Routing**: Wouter.
- **Build Tool**: Vite.

## Backend Architecture
- **Runtime**: Node.js with Express.js.
- **Language**: TypeScript with ES modules.
- **Data Processing**: Live calculation from raw data, no stored metrics.
- **Data Sources**: Supabase ONLY.
- **API Design**: RESTful with JSON responses.

## Core Analytics Features
- **Player Impact Value (PIV)**: Calculated from authentic match data, considering clutch performance, multi-kill contextualization, ADR, KAST, trade synergy, economic performance, and flash combat quality.
- **Team Impact Rating (TIR)**: Uses team synergy matrix, optimal role composition, economic team efficiency, and anti-synergy penalties. Integrates mathematical frameworks for Role Distribution Effectiveness and Synergy Network Coefficient Calculations.
- **Role Detection**: Automatic player role assignment (IGL, AWP, Spacetaker, Lurker, Anchor, Support).
- **Positional Analysis**: Map-based player positioning insights.

## Data Flow
The system follows a strict 6-step data pipeline:
1.  **Roster Management**: `/teams-players` frontend manages `managed_players` table (steam_id, player name, T/CT roles, IGL status, active status).
2.  **PIV Weight Configuration**: `/piv-weightings` frontend dynamically configures PIV formulas and component weights per player role.
3.  **Raw Data Source**: Supabase is the ONLY source for authentic tournament performance data, joined with `managed_players` by `steam_id`. No CSV fallbacks.
4.  **PIV Calculation**: Backend calculates PIV values using `managed_players` roles, dynamic weights, and Supabase data.
5.  **TIR Calculation**: PIV values feed into TIR calculations, using dynamic weights from `/tir-weightings` frontend.
6.  **Clean API Distribution**: Dedicated APIs serve PIV and TIR data to respective features.

### Data Flow Principles
-   **Authoritative Data Sources**: `managed_players` table for player identity (names, roles); Supabase for performance data. `steamID` is the sole link. Player names NEVER come from Supabase.
-   **No Synthetic Data**: No placeholders, synthetic values, or fallback systems.
-   **No CSV Processing**: Supabase is the sole source of stats.
-   **Dynamic Weights**: All PIV/TIR weights are frontend-configured.
-   **Live Calculations**: PIV and TIR are calculated on-demand, not stored.
-   **Roster-First Filtering**: All Supabase queries are constrained to `managed_players` steamIDs.
-   **SteamID Precision Fix**: JavaScript `Number.MAX_SAFE_INTEGER` precision loss for large `steam_id` values is resolved via Query-Level String Casting (`steam_id::text`).

## Critical PIV Issues
### Resolved
-   **Synthetic ×100 Multiplier** (FIXED): Backend and frontend now display pure formula values in authentic 0-7 range without synthetic multipliers.
-   **Field Name Mapping Verification** (October 5, 2025): Investigated potential rounds data loss. Confirmed all field mappings (ADR, KAST, rounds, utility, etc.) correctly convert from PlayerRawStats (camelCase) to AuthenticPlayerData (snake_case) via SupabaseDataAdapter. Data flows correctly: Supabase (194 records) → Aggregation → Adapter → PIV Calculator (82 players). No bugs found.
-   **OSM Variation Fixed** (October 5, 2025): Opponent Strength Modifier now shows authentic varying values (0.968, 1.024, 1.028, etc.) instead of being stuck at 1.0.
-   **BigInt Scientific Notation Issue** (October 6, 2025): CRITICAL FIX - JavaScript BigInt precision loss causing Supabase query failures.
    
    **Root Cause**: Steam IDs are 17-digit numbers stored as `text` in PostgreSQL. When Drizzle ORM reads these from `managed_players` table, JavaScript can convert them to numbers. Numbers with 17+ digits exceed `Number.MAX_SAFE_INTEGER` (9,007,199,254,740,991) and get converted to scientific notation (e.g., `76561197960690195` becomes `7.65612E+16`). When these scientific notation strings are passed to Supabase queries expecting bigint values, the query fails with "invalid input syntax for type bigint: 7.65612E+16".
    
    **Technical Details**:
    - Drizzle schema correctly defines steamId as `text("steam_id")` in `managed_players` table
    - JavaScript still coerces large text numbers to Number type during ORM operations
    - Scientific notation strings (7.65612E+16) are invalid for Supabase bigint columns
    - Issue occurs at multiple pipeline stages where steamIds are read/transformed
    
    **Comprehensive Fix Strategy** (3-Layer Defense):
    1. **Layer 1 - Initial Read** (`server/routes.ts` line 196): Convert steamId to string when reading from `managed_players` and transforming to RosterPlayer format:
       ```typescript
       steam_id: String(player.steamId) // CRITICAL: Prevent scientific notation
       ```
    
    2. **Layer 2 - Array Processing** (`server/supabaseDataLoader.ts` lines 77-79): Convert steamId to string when processing rosterPlayers array:
       ```typescript
       const steamIdString = String(player.steam_id);
       rosterMap.set(steamIdString, player);
       rosterSteamIds.push(steamIdString);
       ```
    
    3. **Layer 3 - All Usage Points** (`server/routes.ts`): Apply String() conversion to ALL player.steamId references (lines 90, 238, 900, 1013, 1844, 2246, 2283, 2296, 2328):
       ```typescript
       steamId: String(player.steamId) // Convert to string
       steam_id: String(player.steamId) // Convert to string
       String(player.steamId) // In function calls
       ```
    
    **Additional Safeguards Already in Place**:
    - Supabase queries use `::text` casting on steamId columns
    - `supabaseDataAdapter.ts` uses String() conversion when processing results
    - All steamId fields are typed as `string` in TypeScript interfaces
    
    **Symptoms Before Fix**:
    - Production deployment showed "invalid input syntax for type bigint" errors
    - Players missing from results due to failed Supabase queries
    - PIV values changing unexpectedly as previously-missing data was restored
    
    **Verification**: After fix, development logs show successful loading of 82 players with no BigInt conversion errors. Production deployment will verify full resolution.

-   **Shared PIV Calculator Singleton Eliminated** (October 7, 2025): ARCHITECTURAL FIX - Removed stale shared singleton pattern causing incomplete rosters in Scout feature.
    
    **Root Cause**: Scout feature used `/api/enhanced/players` and `/api/enhanced/teams` endpoints which relied on a shared `livePIVCalculator` singleton initialized at server startup. This singleton was hydrated with only 18 players, causing Scout to show incomplete team rosters (1-2 players per team). Meanwhile, Players feature used POST `/api/players` which created fresh calculator instances with all 82 active players.
    
    **Technical Details**:
    - Shared singleton was initialized once at server startup (line 180-230 in routes.ts)
    - No refresh mechanism - stale data persisted throughout server lifetime
    - Different endpoints using different data sources created inconsistent behavior
    - Violated "Live Calculations" principle from Data Flow section
    
    **Architecture Change** (Fresh Instance Pattern):
    1. **Removed singleton initialization** from server startup - eliminated singleton hydration logic
    2. **Removed singleton imports** - eliminated `livePIVCalculator` import and `globalLivePIVCalculator` variable
    3. **Updated GET `/api/enhanced/players`** (line 1959-2027): Now creates fresh `LivePIVCalculator` instance per request with full roster from `managed_players`
    4. **Updated GET `/api/enhanced/teams`** (line 2030-2098): Now creates fresh `LivePIVCalculator` instance per request, matching proven pattern from POST `/api/players`
    
    **Note**: Some legacy endpoints (GET `/api/players`, GET `/api/teams/:name`, GET `/api/scout/team-fit`) still reference the old singleton and will need updating. These are not actively used by Scout feature which now uses the enhanced endpoints.
    
    **Benefits**:
    - All endpoints now use identical data loading pattern
    - Fresh roster data on every request - no stale data
    - Consistent behavior across Players and Scout features
    - Aligns with "live calculation" architectural principle
    - Supports event filtering on all endpoints
    
    **Verification**: Scout feature now displays complete team rosters (all 82 players distributed correctly across teams). Team Chemistry Simulator shows full 5-player lineups with accurate FIT scores.

### Unresolved
-   **Sample Size Problem**: Weak players ranking high due to normalization without considering sample size, leading to unreliable PIV rankings.
-   **Event Filtering Bug**: PIV varies illogically with event selection because player stats are aggregated across events they didn't participate in.

## Tactical Analysis Principles
-   Major chokepoints (e.g., Banana, Apartments, Middle) are prioritized for tactical value (95%) over bomb sites (70%), key angles (70%), support positions (60%), and spawns (0%).
-   Presence in zones without combat contributes to tactical advantage.
-   Display sorts zones by contest intensity.

# External Dependencies

## Core Dependencies
-   `@supabase/supabase-js`: Supabase database client.
-   `@neondatabase/serverless`: PostgreSQL database connectivity.
-   `drizzle-orm`: Type-safe database ORM.
-   `@tanstack/react-query`: Server state management.
-   `@radix-ui/*`: Accessible UI component primitives.
-   `recharts`: Data visualization.

## Utility Libraries
-   `wouter`: Lightweight React router.
-   `clsx`: Conditional CSS class management.
-   `zod`: Runtime type validation.
-   `nanoid`: Unique ID generation.