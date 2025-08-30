# Overview

The CS2 Analytics Platform is a full-stack application designed to analyze Counter-Strike 2 player and team performance using advanced metrics and positional data. It processes authentic match data from IEM Katowice 2025 to calculate Player Impact Value (PIV) scores and Team Impact Rating (TIR) values. The platform provides detailed analytics for scouting, team composition analysis, and match prediction, offering insights beyond traditional statistics.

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

### ❌ IMPLEMENTATION VIOLATIONS THAT MUST STOP:
- Implementing when asked to "review" or "analyze" 
- Rushing to solutions without permission
- Creating lacklustre implementations that don't match existing quality standards
- Adding features without explicit user approval

**This permission protocol is violated daily and must be permanently followed.**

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
- **PIV Display Rule**: PIV values must ALWAYS be multiplied by 100 for display (e.g., 0.91 → 91)
- **No Hardcoded Matrices**: Role compatibility must use authentic tournament data, never static matrices
- **No Synthetic Data**: FIT calculations must use authentic PIV performance data and existing TIR system
- **Sophisticated Algorithms**: User wants complex TIR-based calculations, not simplified proxy scoring
- **NO BACKEND STORAGE**: PIV and TIR values are NEVER stored in backend/database - always calculated live from authentic data using frontend weightings

## ICF/SC/OSM Authentic Data Sources (CONFIRMED)
### ICF (Impact Context Factor) Components:
- **round_type**: ✅ Available as `CT_buy_type` & `T_buy_type` in rounds CSV (Pistol/Full Buy/Semi-Buy/Full Eco/etc.)
- **score_differential**: ✅ Available as Player (RCS + BasicScore) vs team average performance differential
- **clutch_situation**: ✅ Available as `opponents_at_start` in clutch CSV (1v1, 1v2, 1v3, etc.)
- **site_control**: ❌ NOT AVAILABLE - must be removed from ICF formula

### SC (Situational Context) Components:
- **clutch_won**: ✅ Available as `clutch_outcome` = 1 in clutch CSV
- **clutch_lost**: ✅ Available as `clutch_outcome` = 0 in clutch CSV
- **eco_frags**: ❌ NOT AVAILABLE - kills vs opponents not on 'Full Buy' when team is on 'Full Buy' (requires individual kill event data)

### OSM (Opponent Strength Modifier) Components:
- **opponent_team_rating**: ✅ Available as opponent TIR values from team data
- **opponent_individual_rating**: ✅ Available as average opponent PIV values
- **map_name**: ✅ Available extracted from `demo_file_name` field (e.g., "ancient" from "3dmax-vs-big-m1-ancient.dem")

### Current PIV Implementation Status:
- ✅ **Support Role Optimization**: Removed Economic Support component, redistributed weights (Utility 35%, Flash Assist 30%, Trade Support 20%, KAST 15%)
- ✅ **Baseline Adjustments**: Utility baseline 1800→400, Flash Assist baseline 0.1→0.15 to prevent PIV inflation
- ✅ ICF/SC components updated in `shared/pivWeightings.ts` with correct authentic CSV field names
- ✅ System properly blocks PIV calculation when required data integration is missing
- ✅ **Component parameter transmission FIXED**: `completePivWeightings.reduce()` successfully loads components from shared definitions
- ✅ **Database flexibility**: Component loading system (`completePivWeightings.reduce()`) is designed to work with connected database having identical data types as current CSV structure
- ✅ **PIV Calculation Working**: All 82 players calculating successfully with role-specific formulas
- ✅ **PARTIAL AUTHENTIC DATA INTEGRATION**:
  - ✅ Round type data integrated using authentic `CT_buy_type`/`T_buy_type` from rounds CSV
  - ✅ Clutch situation data integrated using authentic `opponents_at_start` from clutch CSV
  - ✅ Clutch performance data integrated using authentic `clutch_outcome` from clutch CSV
  - ✅ Economic performance analysis using rounds data and buy type analysis
  - ✅ Team average calculations for score differential comparisons
  - ✅ Map context extraction from demo file names in rounds data
  - ⚠️ **OSM CIRCULAR DEPENDENCY**: Opponent strength components require TIR/PIV values, creating circular dependency (using OSM=1.0 temporarily)
- 📊 System loads: 82 player records (81 unique after sh1ro deduplication), 1373 clutch situations, 1554 rounds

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

## Data Storage Solutions
- **Primary Database**: PostgreSQL with Drizzle ORM, using Neon serverless PostgreSQL.
- **File Storage**: CSV files stored in `attached_assets` directory.
- **Session Management**: `connect-pg-simple` for PostgreSQL session store.

## Core Analytics Features
- **Player Impact Value (PIV)**: Calculation system based on authentic IEM Katowice 2025 data, including clutch performance, multi-kill contextualization, ADR, KAST, trade synergy, multi-kill counts, utility damage, economic performance, and flash combat quality.
- **Team Impact Rating (TIR)**: Computation using an authentic team synergy matrix, optimal role composition (Aggression-Heavy, Structured Control, Adaptive Hybrid), economic team efficiency, and anti-synergy penalties. Mathematical frameworks for Role Distribution Effectiveness and Synergy Network Coefficient Calculations are integrated.
- **Role Detection**: Automatic player role assignment (IGL, AWP, Spacetaker, Lurker, Anchor, Support).
- **Positional Analysis**: Map-based player positioning insights from XYZ coordinates.

## Data Flow

### PIV Calculation Architecture (PRODUCTION SYSTEM)
1. **Configuration Layer** (`shared/pivWeightings.ts`):
   - Defines all PIV components with weights, baselines, and csvDataSource patterns
   - Shared between frontend and backend for consistency
   - Frontend can edit weights and baselines (formulas are backend-hardcoded for now)
   - Support role: 4 components (Utility 35%, Flash Assist 30%, Trade Support 20%, KAST 15%)

2. **Calculation Engine** (`server/livePIVCalculator.ts`):
   - Reads component configurations from shared/pivWeightings.ts
   - Contains hardcoded formula implementations based on csvDataSource patterns
   - Pattern matching: e.g., "assisted_flashes, total_util_dmg" → calculates assisted_flashes/total_util_dmg
   - **Note**: Formulas are hardcoded but weights/baselines are dynamically controlled

3. **Data Sources**: 
   - **Current (Temporary)**: IEM Katowice 2025 CSV files for development/testing
   - **Soon**: Actual database connection (same data format maintained)
   - Player stats with authentic metrics (ADR, KAST, kills, etc.)
   - Clutch data with situational performance
   - Rounds data with economic context
   - Role assignments with team structures

4. **Database Layer**: PostgreSQL with Drizzle ORM
   - `playerStats` table with raw tournament data
   - `managedPlayers` table with role assignments
   - **Note**: Current CSV data will be replaced with live database connection

5. **PIV Calculation System**:
   - `LivePIVCalculator` class processes authentic data
   - Uses component weights from PIV Weightings frontend tab
   - Calculates Role-Contextual Score (RCS) + BasicScore + ICF/SC/OSM
   - **Critical**: calculatePlayerPIV() method is the established calculation path
   - **IGL HYBRID CALCULATION**: IGLs use special dual-calculation system:
     - **Tactical PIV**: Calculated using assigned tactical roles (e.g., Support T-Side, Rotator CT-Side)
     - **IGL Leadership PIV**: Calculated using pure IGL components (Team Coordination, Information Gathering, etc.)
     - **Final Formula**: `(Tactical PIV × 0.8) + (IGL Leadership PIV × 0.2)` for BOTH T-Side and CT-Side
     - **Weighting History**: Changed from 60% Tactical + 40% IGL to 80% Tactical + 20% IGL to buff IGL PIVs
     - **Implementation**: Located in `server/livePIVCalculator.ts` lines 1023-1025 (WEIGHTED AVERAGE comment)

6. **API Endpoints**:
   - `POST /api/players` - Live PIV calculations using frontend weights
   - `GET /api/enhanced/players` - PIV data for display
   - `GET /api/enhanced/teams` - Team data with TIR (TIR values only, NOT PIV)

7. **Frontend Integration**:
   - PIV Weightings tab sends component weights to backend via POST
   - Players view fetches calculated PIV data from established endpoints
   - **Display Rule**: PIV values multiplied by 100 for user interface (0.91 → 91)
   - Frontend expects specific PlayerWithPIV interface with required properties

### High-Level Processing Flow
1. **Data Ingestion**: Authentic tournament data loaded and parsed (currently CSV, soon database).
2. **PIV and TIR Weightings Source of Truth**: The PIV Weightings and TIR Weightings frontend features define all role formulas, component weights, and team synergy calculations. The backend dynamically reads from these features to calculate PIV and TIR values.
3. **Live Processing**: PIV and TIR calculations are performed on raw data during API calls using current weightings from PIV Weightings feature.
4. **API Exposure**: Processed data is exposed through RESTful endpoints.
5. **Client Rendering**: React frontend fetches and visualizes the analytics data.

## Tactical Analysis Principles
- Major chokepoints (Banana, Apartments, Middle) are MORE important than bomb sites as they control round flow and rotations
- Controlling chokepoints dictates rotations and site executes, making them the most critical areas
- Strategic value weightings: Major chokepoints 95%, Bomb sites 70%, Key angles 70%, Support positions 60%, Spawns 0%
- Key insight: Presence in zones without combat still provides tactical advantage (lurker control)
- Display priority: Sort zones by contest intensity (highest first) to highlight where real tactical decisions occur

## Documentation Pages

**FlamezCalculationPage & PlayerDetailPageEnhanced**: These are informational/documentation pages that display calculation details to users. They have NO impact on actual PIV/TIR calculations or data flow. They are purely for user understanding and should not be modified when updating formulas.

# External Dependencies

## Core Dependencies
- `@neondatabase/serverless`: PostgreSQL database connectivity.
- `drizzle-orm`: Type-safe database ORM.
- `csv-parse`: High-performance CSV file processing.
- `@tanstack/react-query`: Server state management and caching.
- `@radix-ui/*`: Accessible UI component primitives.
- `recharts`: Data visualization and charting library.

## Utility Libraries
- `wouter`: Lightweight React router.
- `clsx`: Conditional CSS class management.
- `zod`: Runtime type validation.
- `nanoid`: Unique ID generation.