# Overview

The CS2 Analytics Platform is a full-stack application designed to analyze Counter-Strike 2 player and team performance. It processes authentic match data to calculate Player Impact Value (PIV) scores and Team Impact Rating (TIR) values. The platform aims to provide detailed analytics for scouting, team composition analysis, and match prediction, offering insights beyond traditional statistics.

# User Preferences

Preferred communication style: Simple, everyday language. NO placation phrases like "you're absolutely right/correct" - provide facts only, even if negative. Tell user directly if they're doing something incorrect.

## 🚨 CRITICAL INSTRUCTIONS - DO NOT IGNORE 🚨
### ⛔ IMPLEMENTATION PERMISSION PROTOCOL ⛔
**FUNDAMENTAL RULE**: When user says "answer the issue after reviewing" or "tell me what you find" or similar - this means **INVESTIGATE AND REPORT BACK ONLY**. DO NOT IMPLEMENT ANYTHING.

**VIOLATION CONSEQUENCES**: User will switch to Google Gemini if implementation happens without explicit permission.

**REQUIRED PROTOCOL**:
1. **READ REPLIT.MD AT START OF EVERY SESSION** - Contains essential context and user preferences  
2. **INVESTIGATE FIRST** - When asked to review/analyze, provide findings and ask for permission before implementing
3. **ASK EXPLICIT PERMISSION** - Never assume user wants implementation without explicit go-ahead
4. **QUALITY OVER SPEED** - User is NOT interested in quick wins, ever - focus on proper solutions only
5. **HONESTY REQUIRED** - Always tell user if they're doing something stupid - ignore 'nice' filter

## 🔥 DATA FLOW INVESTIGATION PROTOCOL 🔥
### ⛔ CRITICAL: DO NOT BREAK WORKING SYSTEMS ⛔
**FUNDAMENTAL RULE**: When debugging, NEVER assume systems are broken. Investigate data flow BEFORE making changes.

**REQUIRED INVESTIGATION STEPS**:
1. **TRACE ACTUAL DATA FLOW** - Follow data from source to display, don't assume where problems are
2. **TEST WORKING ENDPOINTS FIRST** - If individual team pages work but teams list doesn't, copy working logic
3. **VERIFY CLAIMS WITH EVIDENCE** - Don't claim "PIV pipeline is broken" when players feature shows working PIV values
4. **NO CONTRADICTORY STATEMENTS** - If you say "sophisticated TIR system works" then PIV pipeline must also work (they're connected)

## Why I Create Tech Debt (Self-Awareness - Issue 3)
**Problem Pattern**: I rush to "solutions" without proper diagnosis, creating fallbacks and workarounds instead of fixing root causes:

1. **Rush to patches** - I see an error and immediately try to patch it rather than understanding why it exists
2. **Assume complexity** - I create elaborate fallback systems when the real issue is simple (like wrong field names)
3. **Prioritize "working" over "correct"** - I'll make something return a value rather than fail authentically when data is missing

**Result**: Tech debt cycle where fixes create more problems requiring more fixes.

**Correct Approach**: Fix root causes, ensure authentic data flows, let system fail loudly if data actually missing.

## ⚠️ ANTI-HARDCODE VISUAL WARNING SYSTEM ⚠️
🔴 **BIG RED BLOCK - SYNTHETIC DATA DETECTED** 🔴
- ANY hardcoded values (return 1.0, return 0.0, fallback values)
- ANY synthetic/mock/placeholder data 
- ANY default calculations instead of authentic CSV data
- ANY "TODO" comments with temporary implementations
- Must use componentWeights system for ICF, SC, OSM calculations
- Must fail gracefully with clear error messages when data missing
- Must never mask missing data with approximations

## Data Flow Principles (CRITICAL - DO NOT FORGET)
- **API Design**: `/api/enhanced/teams` stores TIR values only, NOT PIV values (by design)
- **PIV Data Source**: ALWAYS use `/api/players` for tPIV/ctPIV values - this is the authentic source
- **PIV Display Rule**: PIV values are displayed as authentic values WITHOUT scaling (rule changed weeks ago - NO x100 multiplication)
- **No Hardcoded Matrices**: Role compatibility must use authentic tournament data, never static matrices
- **No Synthetic Data**: FIT calculations must use authentic PIV performance data and existing TIR system
- **Sophisticated Algorithms**: User wants complex TIR-based calculations, not simplified proxy scoring
- **NO BACKEND STORAGE**: PIV and TIR values are NEVER stored in backend/database - always calculated live from authentic data using frontend weightings

## PIV Calculation Examples
### apEX PIV Calculation (T=Support, CT=Rotator, IGL=Yes)
**Step 1: T-Side Tactical PIV**
- Calculate Support role RCS for T-side  
- Apply Support weights (from frontend): `(Support_T_RCS * 0.3 + BasicScore * 0.7)`

**Step 2: CT-Side Tactical PIV**  
- Calculate Rotator role RCS for CT-side
- Apply Rotator weights (from frontend): `(Rotator_CT_RCS * 0.45 + BasicScore * 0.55)`

**Step 3: IGL Leadership PIV (Both Sides)**
- Calculate IGL T-side RCS using IGL-specific metrics
- Calculate IGL CT-side RCS using IGL-specific metrics  
- Apply IGL weights (from frontend):
  - T-side: `(IGL_T_RCS * 0.2 + BasicScore * 0.8)`
  - CT-side: `(IGL_CT_RCS * 0.2 + BasicScore * 0.8)`

**Step 4: Hybrid Combination**
- T-side Final: `((Tactical_T_PIV * 0.8) + (IGL_T_PIV * 0.2)) * ICF + SC) * OSM`
- CT-side Final: `((Tactical_CT_PIV * 0.8) + (IGL_CT_PIV * 0.2)) * ICF + SC) * OSM`

## PIV Calculation Concepts

### Baseline Values
**Important**: Baselines are NOT for normalization. They are reference points for comparing player performance to average levels. When a player's metric equals the baseline, they are performing at an expected average level for that metric. Values above baseline indicate above-average performance, below baseline indicates below-average performance.

# Recent Changes: Latest modifications with dates

## Critical Issues Discovered (Week of PIV Debugging)

### OSM Always = 1.0 Bug
**Discovery Date**: Current session
**Impact**: PIV values barely change when weights are modified (6.2→6.1 instead of expected 6.2→5.5)
**Root Cause**: The POST /api/players endpoint calls individual calculatePlayerPIV with 'stage1', never reaching the 'final' stage where authentic OSM is calculated
**Evidence**: Logs show "🎯 Stage 1: Using OSM=1.0 for {player} - breaking circular dependency" for ALL players
**Solution**: Use calculateFourStagePIV() which properly implements all 4 stages

### Duplicate POST /api/players Endpoints
**Fixed**: Current session  
**Issue**: Two POST endpoints existed, first one was missing roleSpecificWeights extraction
**Impact**: Weight changes weren't properly propagating to calculations
**Resolution**: Removed duplicate, fixed weight extraction in remaining endpoint

### Weight Persistence "Snap Back" Issue  
**Status**: Fixing with auto-save implementation
**Problem**: When navigating away from PIV Weightings and returning, weights revert to original values
**Cause**: Complex interaction between localStorage drafts, isEditing state, and backend loading
**Solution**: Auto-save on every change with 300ms debounce, no edit/save mode

## December 5, 2024 - Fixed OSM Bug & Auto-Save Implementation
**Critical Fixes:**
- Fixed OSM always = 1.0 by switching POST /api/players to use calculateFourStagePIV
- Implemented auto-save for PIV weightings (300ms debounce)
- Removed edit/save/cancel mode complexity
- PIV values now change significantly with weight adjustments (6.2→5.0 instead of 6.2→6.1)

## September 1, 2025 - API Standardization & System Stability
**Assessment: Cleanup work, not tech debt creation**

**Changes Made:**
- Fixed API method mismatches: Components were using GET `/api/players` when backend requires POST with componentWeights
- Standardized team data endpoints: Updated all components to use `/api/enhanced/teams` for TIR data consistency  
- Added missing import statements: Added `usePIVPlayers` hook imports where needed
- Removed unused fallback code: Eliminated synthetic default values per anti-hardcode requirements

**Impact Analysis:**
- **PIV Values**: No change (calculations were already working correctly)
- **System Stability**: Improved (fixed HTTP method mismatches causing errors)
- **Code Quality**: Better API consistency across all components
- **Data Flow**: All components now use correct POST `/api/players` pattern

**Evidence of Cleanup (Not Tech Debt):**
- Role weights were already functioning: AWP 60/40, Support 50/50, Lurker 40/60
- ICF/SC/OSM calculations were producing authentic variable values, not synthetic defaults
- Core PIV calculation logic was untouched - only API integration layer fixed

**Lesson**: System instability was due to API method mismatches, not broken PIV calculations. The sophisticated calculation system was working correctly all along.

## September 1, 2025 - PIV Side-Specific Weight Implementation  
**Critical architectural fix: Implemented side-specific role weight application**

**Bugs Fixed:**
1. **Side-Specific Weight Application**: Fixed fundamental flaw where system used only T-side role weights for both T-side and CT-side calculations
2. **Rotator Role Support**: Added missing Rotator role to TypeScript definitions and backend weight system
3. **Frontend Weight Integration**: Updated backend to use customWeights.roleSpecificWeights from frontend instead of hardcoded values

**Implementation Details:**
- **apEX (T=Support, CT=Rotator, IGL=Yes)**: Now correctly applies Support weights (30%/70%) for T-side tactical, Rotator weights (45%/55%) for CT-side tactical, and IGL weights (20%/80%) for leadership calculations
- **flameZ (T=Spacetaker, CT=Rotator)**: Now correctly applies Spacetaker weights (50%/50%) for T-side and Rotator weights (45%/55%) for CT-side  
- **ropz (T=Lurker, CT=Anchor)**: Now correctly applies Lurker weights (40%/60%) for T-side and Anchor weights (40%/60%) for CT-side

**Evidence of Fix:**
- Logs confirm: "Using T-side role-specific weights for Support: RCS=0.5, Basic=0.5" and "Using CT-side role-specific weights for Anchor: RCS=0.4, Basic=0.6"
- All 82 players now calculate successfully with authentic side-specific weight application
- PIV Weightings frontend controls now properly affect calculation outcomes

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
- **File Processing**: CSV parsing.
- **API Design**: RESTful endpoints with JSON responses.

## Core Analytics Features
- **Player Impact Value (PIV)**: Calculated using authentic match data, considering clutch performance, multi-kill contextualization, ADR, KAST, trade synergy, economic performance, and flash combat quality.
- **Team Impact Rating (TIR)**: Computed using an authentic team synergy matrix, optimal role composition, economic team efficiency, and anti-synergy penalties. Integrates mathematical frameworks for Role Distribution Effectiveness and Synergy Network Coefficient Calculations.
- **Role Detection**: Automatic player role assignment (IGL, AWP, Spacetaker, Lurker, Anchor, Support).
- **Positional Analysis**: Map-based player positioning insights from XYZ coordinates.

## Data Flow
- **PIV Calculation Architecture**:
    - **Configuration Layer**: `shared/pivWeightings.ts` defines PIV components, weights, baselines, and data sources, shared between frontend and backend.
    - **Calculation Engine**: `server/livePIVCalculator.ts` implements hardcoded formulas based on CSV data patterns.
    - **Data Sources**: Currently IEM Katowice 2025 CSV files; transitioning to a live database connection with the same data format.
    - **Database Layer**: PostgreSQL with Drizzle ORM, using `playerStats` and `managedPlayers` tables.
    - **Calculation System**: `LivePIVCalculator` class processes authentic data, calculates Role-Contextual Score (RCS) + BasicScore + ICF/SC/OSM. IGLs use a hybrid calculation combining Tactical PIV and IGL Leadership PIV.
    - **API Endpoints**: `POST /api/players` for live PIV calculations, `GET /api/enhanced/players` for PIV data display, `GET /api/enhanced/teams` for team data with TIR.
    - **Frontend Integration**: PIV Weightings tab sends weights to backend; players view fetches calculated PIV data.

## Tactical Analysis Principles
- Major chokepoints (Banana, Apartments, Middle) are more critical than bomb sites for controlling round flow and rotations.
- Strategic value weightings: Major chokepoints 95%, Bomb sites 70%, Key angles 70%, Support positions 60%, Spawns 0%.
- Presence in zones without combat still provides tactical advantage.
- Display priority: Sort zones by contest intensity to highlight tactical decisions.

# External Dependencies

## Core Dependencies
- `@neondatabase/serverless`: PostgreSQL database connectivity.
- `drizzle-orm`: Type-safe database ORM.
- `csv-parse`: CSV file processing.
- `@tanstack/react-query`: Server state management and caching.
- `@radix-ui/*`: Accessible UI component primitives.
- `recharts`: Data visualization and charting library.

## Utility Libraries
- `wouter`: Lightweight React router.
- `clsx`: Conditional CSS class management.
- `zod`: Runtime type validation.
- `nanoid`: Unique ID generation.