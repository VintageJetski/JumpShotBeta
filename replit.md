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

### Unresolved
-   **Sample Size Problem**: Weak players ranking high due to normalization without considering sample size, leading to unreliable PIV rankings.
-   **Event Filtering Bug**: PIV varies illogically with event selection because player stats are aggregated across events they didn't participate in.
-   **Opponent Strength Modifier (OSM) Stuck at 1.0**: Root cause investigation (2025-10-05):
    - **4-Stage PIV System Works**: Stages 1-4 execute correctly with proper data flow (84 players, 1000 clutches, 1000 rounds)
    - **Stage 2 (Team TIR)**: Successfully calculates team TIR by averaging player PIV values per team
    - **Stage 3 (OSM) Bug Identified**: Three connected issues:
        1. **Field Name Mismatch** (FIXED): Supabase loader returns `ctTeam`/`tTeam` but adapter expected `CT_team_clan_name`/`T_team_clan_name` - added fallback checks
        2. **Team ID Lookup Failure** (ACTIVE): All 1000 rounds show "Unknown CT Team"/"Unknown T Team" because `teamsMap.get(round.ct_team_id)` lookups fail
        3. **Result**: buildTeamOpponentsMap returns only "Unknown" teams → all players get default OSM=1.0
    - **Next Step**: Diagnose team ID lookup failure (NULL values, type mismatch, or missing team records in Supabase)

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