# 🚨 CRITICAL DATABASE SAFETY RULE 🚨

**NEVER ALTER, MODIFY, DELETE OR ADD TO THE SUPABASE DATABASE**
- READ-ONLY ACCESS ONLY - SELECT statements exclusively
- NO INSERT, UPDATE, DELETE, CREATE, DROP operations  
- NO schema modifications
- NO data modifications
- We are ONLY using Supabase to ingest raw data

# Overview

The CS2 Analytics Platform is a full-stack application designed to analyze Counter-Strike 2 player and team performance. It processes authentic match data to calculate Player Impact Value (PIV) scores and Team Impact Rating (TIR) values. The platform aims to provide detailed analytics for scouting, team composition analysis, and match prediction, offering insights beyond traditional statistics.

## Environment Definitions

**PRODUCTION**: Published site at https://jumpshotbeta.replit.app/ - Live application accessible to users
**STAGING**: Development environment in Replit interface (*.riker.replit.dev) - Active development workspace

Both environments use the same codebase but may have different data loading behaviors, caching, or configuration states.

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
- ANY synthetic/mock/placeholder data
- ANY default calculations instead of authentic CSV data
- ANY "TODO" comments with temporary implementations
- Must use componentWeights system for ICF, SC, OSM calculations
- Must fail gracefully with clear error messages when data missing
- Must never mask missing data with approximations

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
- **Data Sources**: **Supabase Integration**: Primary data source via `@supabase/supabase-js` client with automatic CSV fallback.
- **Fallback System**: Seamless transition to CSV parsing when Supabase connection fails, ensuring zero data loss.
- **API Design**: RESTful endpoints with JSON responses.

## Core Analytics Features
- **Player Impact Value (PIV)**: Calculated using authentic match data, considering clutch performance, multi-kill contextualization, ADR, KAST, trade synergy, economic performance, and flash combat quality.
- **Team Impact Rating (TIR)**: Computed using an authentic team synergy matrix, optimal role composition, economic team efficiency, and anti-synergy penalties. Integrates mathematical frameworks for Role Distribution Effectiveness and Synergy Network Coefficient Calculations.
- **Role Detection**: Automatic player role assignment (IGL, AWP, Spacetaker, Lurker, Anchor, Support).
- **Positional Analysis**: Map-based player positioning insights from XYZ coordinates.

## Data Flow
- **PIV Calculation Architecture**:
    - **Configuration Layer**: `shared/pivWeightings.ts` defines PIV components, weights, baselines, and data sources, shared between frontend and backend.
    - **Calculation Engine**: `server/livePIVCalculator.ts` implements hardcoded formulas based on authentic tournament data patterns.
    - **Data Sources**: **SUPABASE-FIRST ARCHITECTURE**: All data loading now attempts Supabase database connection first, with automatic CSV fallback for reliability. IEM Katowice 2025 tournament data available via both sources.
    - **Supabase Integration**: `server/supabaseDataLoader.ts` handles normalized database queries (players, general_stats, kill_stats, utility_stats, rounds tables) with CSV fallback.
    - **Database Layer**: PostgreSQL with Drizzle ORM, using `playerStats` and `managedPlayers` tables for local development.
    - **Calculation System**: `LivePIVCalculator` class processes authentic data, calculates Role-Contextual Score (RCS) + BasicScore + ICF/SC/OSM. IGLs use a hybrid calculation combining Tactical PIV and IGL Leadership PIV.
    - **API Endpoints**: `POST /api/players` for live PIV calculations, `GET /api/enhanced/players` for PIV data display, `GET /api/enhanced/teams` for team data with TIR.
    - **Frontend Integration**: PIV Weightings tab sends weights to backend; players view fetches calculated PIV data.

## Data Flow Principles (CRITICAL)
- **API Design**: `/api/enhanced/teams` stores TIR values only, NOT PIV values.
- **PIV Data Source**: ALWAYS use `/api/players` for tPIV/ctPIV values - this is the authentic source.
- **PIV Display Rule**: PIV values are displayed as authentic values WITHOUT scaling (NO x100 multiplication).
- **No Hardcoded Matrices**: Role compatibility must use authentic tournament data, never static matrices.
- **No Synthetic Data**: FIT calculations must use authentic PIV performance data and existing TIR system.
- **Sophisticated Algorithms**: User wants complex TIR-based calculations, not simplified proxy scoring.
- **NO BACKEND STORAGE**: PIV and TIR values are NEVER stored in backend/database - always calculated live from authentic data using frontend weightings.

## Tactical Analysis Principles
- Major chokepoints (Banana, Apartments, Middle) are more critical than bomb sites for controlling round flow and rotations.
- Strategic value weightings: Major chokepoints 95%, Bomb sites 70%, Key angles 70%, Support positions 60%, Spawns 0%.
- Presence in zones without combat still provides tactical advantage.
- Display priority: Sort zones by contest intensity to highlight tactical decisions.

# ✅ CRITICAL PIV CALCULATOR FIXES IMPLEMENTED - SEPTEMBER 20, 2025

**MAJOR ARCHITECTURAL ISSUES RESOLVED**:

## ✅ **Issue #1: PIV Calculator Disconnection - FIXED**
- **Problem**: `livePIVCalculator.ts` used hardcoded CSV file loading, bypassing Supabase entirely
- **Solution**: Implemented SupabaseDataAdapter Layer to connect PIV calculator to Supabase data pipeline
- **Result**: PIV calculations now use event-filtered Supabase data instead of hardcoded CSV paths
- **Architecture**: Frontend → POST /api/players → SupabaseDataLoader → SupabaseDataAdapter → LivePIVCalculator

## ✅ **Issue #2: Eco Rounds Calculation - FIXED** 
- **Problem**: Eco rounds calculation was giving ALL players the same count (completely eroding PIV authenticity)
- **Root Cause**: `calculateEcoRounds()` incremented `eco_rounds` for every player whenever ANY round was eco
- **Solution**: Implemented per-player, side-aware calculation:
  - Only CT players get eco_rounds++ when `CT_buy_type === 'Full Eco'`
  - Only T players get eco_rounds++ when `T_buy_type === 'Full Eco'`
  - Uses `player.teamName` matching `round.CT_team_clan_name`/`round.T_team_clan_name`
- **Result**: Authentic per-player eco round counts based on actual team assignments

## ✅ **Issue #3: Multi-kill Data Mapping - FIXED**
- **Problem**: Multi-kill data (2k/3k/4k/5k) was hardcoded to 0, corrupting PIV formulas
- **Root Cause**: Kill stats aggregation missing multi-kill fields, final mapping used zeros with TODO comments
- **Solution**: 
  - Added multi-kill aggregation in `supabaseDataLoader.ts` kill stats processing
  - Updated final mapping to use real `kills?.["2k"]`, `kills?.["3k"]`, etc. from Supabase data
- **Result**: Authentic multi-kill data from Supabase `kill_stats` table now feeds PIV calculations

## 🔄 **Pending Issue: Clutch Data Event Filtering**
- **Status**: Requires user action - clutch data lacks `event_id` column in Supabase
- **Impact**: Clutch-dependent PIV components use mixed-event data (not event-specific)
- **Required**: User will add `event_id` to clutch data table for complete event filtering

**STATUS**: CRITICAL ARCHITECTURAL DISCONNECT RESOLVED - PIV calculations now use authentic Supabase data pipeline

# ✅ DATA LOADING ARCHITECTURE - RESOLVED SEPTEMBER 2025

## Current System Status (September 18, 2025)

**PRODUCTION & STAGING STATUS**: ✅ WORKING PERFECTLY
- 79 players loaded successfully from Supabase
- 53 PIV components functioning  
- Full PIV calculations: "🎯 4-STAGE CALCULATION COMPLETE: 79 players with authentic OSM"
- Frontend flow: "✅ Players loaded: 79 players"

**VERIFIED DATA FLOW**:
- ✅ **Supabase Primary**: Player stats loaded via `supabaseDataLoader.loadPlayerStats()`
- ✅ **CSV Fallback**: Automatic fallback to CSV if Supabase connection fails
- ✅ **Role Assignment**: All player roles loaded from `managed_players` database table
- ✅ **Live PIV Calculation**: Real-time calculation using Supabase data + database roles

**PRODUCTION ISSUE RESOLVED (September 15, 2025)**:
- **Root cause**: Case sensitivity issue with player name "chopper" vs "Chopper" in production database
- **Solution implemented**: Enhanced role assignment system in `managed_players` table:
  1. Case-insensitive name matching in database queries
  2. Graceful fallback for missing role assignments (defaults to Support)
  3. Improved data validation in role loading process
- **Result**: Production now handles edge cases gracefully and matches staging performance

**ACTUAL DATA SOURCE VERIFICATION**:
Based on logs analysis, the system correctly uses:
- **Player Stats**: Supabase database (primary) → CSV (fallback only if Supabase fails)
- **Role Data**: PostgreSQL `managed_players` table (NO CSV fallback for roles)
- **Round Data**: Supabase database (primary) → CSV (fallback)
- **Clutch Data**: Supabase database (primary) → CSV (fallback)

**CACHE BEHAVIOR & NEW DATA VISIBILITY**:
The frontend uses aggressive caching to prevent unnecessary API calls:
```typescript
staleTime: Infinity, // Never auto-refresh
refetchOnWindowFocus: false,
refetchInterval: false
```
**Impact**: When new data is added to Supabase, it won't appear until cache is manually invalidated.

**Current Cache Invalidation Triggers**:
- PIV weightings are updated in the app
- Players are added/modified through app forms  
- Field updates via app interface

**To See New Supabase Data**:
1. **Manual Browser Refresh**: Hard refresh (Ctrl+F5) clears cache
2. **Cache Invalidation**: Call `queryClient.invalidateQueries({ queryKey: ['/api/players-with-piv'] })`
3. **Add Refresh Button**: Implement manual refresh functionality for users

# External Dependencies

## Core Dependencies
- **`@supabase/supabase-js`**: **PRIMARY**: Supabase database client for tournament data access.
- `@neondatabase/serverless`: PostgreSQL database connectivity (for local dev database).
- `drizzle-orm`: Type-safe database ORM.
- `csv-parse`: CSV file processing (fallback data source).
- `@tanstack/react-query`: Server state management and caching.
- `@radix-ui/*`: Accessible UI component primitives.
- `recharts`: Data visualization and charting library.

## Utility Libraries
- `wouter`: Lightweight React router.
- `clsx`: Conditional CSS class management.
- `zod`: Runtime type validation.
- `nanoid`: Unique ID generation.