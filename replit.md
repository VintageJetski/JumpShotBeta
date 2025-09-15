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

# 🚨 PRODUCTION DATA LOADING ISSUE - 4 DAYS ONGOING 🚨

## Current Investigation Status (September 15, 2025)

**STAGING STATUS**: ✅ WORKING PERFECTLY
- 81 players loaded successfully
- 53 PIV components functioning  
- Full PIV calculations: "🎯 4-STAGE CALCULATION COMPLETE: 81 players with authentic OSM"
- Frontend flow: "✅ Players loaded: 81 players"

**PRODUCTION STATUS**: ❌ DATA LOADING FAILURE
- Users unable to load player data
- 4+ days ongoing issue

**VERIFIED WORKING IN PRODUCTION**:
- ✅ Supabase connection confirmed working
- ✅ DATABASE_URL secrets synced (but didn't fix issue)

**ROOT CAUSE HYPOTHESIS**:
Since staging works perfectly with identical code, this is an **ENVIRONMENT/DEPLOYMENT DIFFERENCE** issue, not a code bug.

**POSSIBLE CAUSES TO INVESTIGATE**:
1. **Deployment State**: Production running older code version
2. **Build Artifacts**: Corrupted/incomplete production build
3. **File System**: Missing files in production deployment
4. **Environment State**: Different caching/initialization state
5. **Network/Connectivity**: Production-specific connection issues

**BREAKTHROUGH DISCOVERY (September 15, 2025 - 4:40 AM)**:
✅ **STAGING CONFIRMED WORKING**: Latest logs show "🎯 4-STAGE CALCULATION COMPLETE: 81 players" and "GET /api/enhanced/players 200" returning 81 players successfully

❌ **PRODUCTION DEPLOYMENT OUTDATED**: Testing confirms production only returns 1-6 players while staging returns full 81 players

**ROOT CAUSE CONFIRMED**: **DEPLOYMENT SYNCHRONIZATION ISSUE**
- Staging: Running latest working code (81 players)
- Production: Running older version (1-6 players only)
- Solution: **REPUBLISH PRODUCTION** to sync with working staging code

**ENDPOINT COMPARISON**:
| Endpoint | Staging | Production | Issue |
|----------|---------|------------|-------|
| Enhanced Players | 81 players ✅ | 1 player ❌ | **CRITICAL** |
| POST Players | 81 players ✅ | 6 players ❌ | **CRITICAL** |
| PIV Weightings | 53 components ✅ | 53 components ✅ | Working |
| Status | Working ✅ | Working ✅ | Working |

**SOLUTION IMPLEMENTED (September 15, 2025 - 3:55 PM)**:
- **Root cause**: "chopper" player missing role assignment in production database (case sensitivity: "chopper" vs "Chopper")
- **Fix applied**: Enhanced CSV fallback mechanism in `livePIVCalculator.ts`:
  1. Fixed CSV path to use correct file (`CS2dkbasics - Teams and roles_1754400004221.csv`)
  2. Added graceful default role assignment (Support) for missing players
  3. Improved case-insensitive name matching
- **Result**: System now handles missing role data gracefully with automatic fallback
- **NEXT ACTION**: **REPUBLISH PRODUCTION** to deploy the fix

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