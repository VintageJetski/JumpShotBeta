# Overview

The CS2 Analytics Platform provides in-depth analysis of Counter-Strike 2 player and team performance using authentic match data. Its core purpose is to calculate Player Impact Value (PIV) and Team Impact Rating (TIR), offering unique insights for scouting, optimizing team compositions, and predicting match outcomes. The platform aims to be a leading analytical tool for the competitive CS2 ecosystem, offering insights beyond conventional statistics, including a robust match predictor and an advanced scouting system.

# Recent Changes

## November 4, 2025: Teams Page PIV Calculation Fix

**Issue**: Teams page (/teams) was displaying incorrect PIV values that differed from Players, Scout, and Match Predictor features.

**Root Cause**: The Teams page was using a simple GET request to `/api/enhanced/teams` without sending current PIV component weights. This caused it to fall back to file-based weights from `shared/pivWeightings.ts`, which could be outdated or different from the unified weights used by other features.

**Fix**: Updated `client/src/pages/TeamsPage.tsx` to follow the same pattern as Scout feature:
1. Fetch current PIV weights from `/api/piv-weightings`
2. Send those weights via POST to `/api/enhanced/teams`
3. This ensures all features (Players, Teams, Scout, Match Predictor) use the exact same PIV calculation with identical weights

**Why It Happened**: Likely a regression where someone simplified the Teams page query to a GET request, breaking the unified PIV calculation approach.

**Prevention**: All features that display PIV values MUST use the POST pattern with current weights. GET requests without weights will use potentially outdated file-based fallbacks.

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

## Frontend
- **Framework**: React 18 with TypeScript, Tailwind CSS, shadcn/ui, and Wouter for routing.
- **State Management**: TanStack Query for server state.
- **UI/UX**: Features include Role Effectiveness panels, Team Analysis cards, dynamic map order selectors, budget-constrained player search, and configurable dashboard with expandable widgets.
- **Dashboard Widgets**: All 8 widgets (Role Scarcity Index, Roster ROI, Momentum Tracker, Consistency Index, Competitive Positioning, Value Gap Analyzer, Breakout Player Predictor, Role Transition Viability) are expandable with fullscreen modal views via ExpandableWidget wrapper.

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses.
- **Dual-Mode Endpoints**: Critical endpoints support both GET (default weights) and POST (custom weights) for player and team data.
- **Dashboard Endpoints**: Utilize ensureFreshPlayerCache() helper to ensure consistent, fresh PIV data across all dashboard widgets, respecting cache TTL and event filters. Helper automatically refreshes cache using current component weights from database when stale or event filter changes.

## Core Analytics
- **Player Impact Value (PIV)**: Calculated from authentic match data, considering various performance metrics. Weights are dynamic and frontend-configurable.
- **Team Impact Rating (TIR)**: Multi-step calculation using Base TIR × Economic TIR × Anti-Synergy Penalties, incorporating Synergy Multipliers (Trade Network Efficiency, Utility Coordination, Role Balance, Closer Index) and Economic Efficiency.
- **Role Detection**: Automatic player role assignment.
- **Positional Analysis**: Map-based player positioning insights.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` for identity, `managed_teams` for team metadata, Supabase for performance. `steamID` is the sole link.
- **No Synthetic Data**: Only authentic data from Supabase.
- **Live Calculations**: PIV and TIR are calculated on-demand.
- **Roster-First Filtering**: All Supabase queries filtered by `managed_players` steamIDs.
- **Cache-First Architecture**: A comprehensive cache-sharing system ensures consistent PIV values across all features for a given event filter, maintaining automatic cache health and supporting automatic repopulation when stale or mismatched.
- **Default Event Filter**: Initial data load and all features default to "All Events" when no specific event filter is provided. This aggregates performance data across all tournaments in the dataset.

## Scout Feature
- **Player Roles**: Derived from `managed_players`.
- **FIT/POT Score**: Measures player suitability based on role, TIR synergy, and chemistry.
- **Budget Constraint System**: Dynamic salary tracking and affordability indicators for player search.
- **Team Analysis Dashboard**: Displays key team metrics with visual indicators.
- **Player Valuation**: Identifies undervalued players using a PIV-to-Value formula.
- **Intelligent Optimization**: Deficiency-driven recommendations for player acquisition based on role effectiveness, deficiency coverage, and chemistry fit.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using authentic Supabase data with weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Three independent metrics: Historical Consistency, Recent Form, and Matchup History, ensuring reliable team ID resolution and match history loading.
- **Best-of Series Prediction**: Calculates BO3/BO5 scenarios and probabilities.
- **Map Pool Analysis**: Utilizes match data for team map preferences, win rates, and side performance.
- **Deficiency Integration**: Leverages Scout's deficiency analyzer with scenario-specific clutch baselines.
- **ML Beta Feature (EXPERIMENTAL - NON-FUNCTIONAL)**: Accessible at `/match-predictor/beta`. **STATUS: BROKEN - PRODUCES NONSENSICAL OUTPUTS**

## ML Beta: Complete Status Documentation

### What Was Built

**1. ML Training System (`server/mlTraining.ts`)**
- Background job system for async model training
- Feature extraction from match history data (24 features per team)
- Logistic regression model using `ml-logistic-regression` library
- Z-score normalization for feature scaling
- Model persistence to `ml_models/match_predictor.json`
- Training status tracking via job IDs

**2. Feature Set (`server/mlFeatures.ts`)**
Extracts 24 features per team from match data:
- Team statistics: TIR, average PIV
- Map-specific: win rates, round differentials  
- Economic: equipment value, save round performance
- Momentum: recent form indicators
- Head-to-head: historical matchup data
- Features normalized using z-scores calculated from training data only

**3. Prediction Endpoints**
- `/api/ml/predict` - ML model predictions
- `/api/ml/train` - Initiates training job
- `/api/ml/training-status/:jobId` - Polls training progress

**4. Frontend Integration (`client/src/pages/BetaPredictorPage.tsx`)**
- Team selection dropdowns
- Map selection
- Training controls with progress tracking
- Side-by-side comparison: ML vs Formula predictions
- Model confidence indicators

### Critical Problems (ALL UNRESOLVED)

**Problem 1: ML Model Produces Absurd Predictions**
- **Symptom**: Predictions like 2.0% vs 98.0% for evenly matched teams (Vitality vs Natus Vincere)
- **Expected**: Predictions between 30-70% for balanced matchups
- **Indicates**: Model is completely untrained, broken, or learning incorrect patterns
- **Status**: UNRESOLVED - Model is non-functional

**Problem 2: Training Progress Stuck at 10%**
- **Symptom**: Training job reports 10% immediately, never updates
- **Investigation**: Background job starts, no errors in logs, status polling works
- **Likely cause**: Training loop never completes or progress calculation broken
- **Status**: UNRESOLVED

**Problem 3: Formula Predictor Returns NaN**
- **Symptom**: Formula predictions display as "NaN%" in UI despite API returning valid data
- **Investigation attempts**:
  1. Added NaN detection in all calculation components
  2. Component-level fallback logic (zeros for missing data)
  3. Map name normalization (de_ prefix alignment)
  4. Comprehensive error logging
- **Root cause**: API calls were failing silently - no error handling in frontend mutation
- **Current status**: API calls now work (returns 55.1% vs 44.9%), but NaN still appears in UI display layer
- **Status**: PARTIALLY FIXED - API works but UI display broken

**Problem 4: Feature Quality Unknown**
- No validation that extracted features correlate with match outcomes
- No baseline metrics to compare against random guessing
- Extreme predictions (2% vs 98%) suggest features are producing invalid values
- **Status**: UNVALIDATED

**Problem 5: Map Name Format Inconsistency**
- **Issue**: Frontend sends "dust2", ML expects "de_dust2"
- **Fix**: Normalize to de_ prefix format in frontend
- **Status**: FIXED

### Technical Assessment

The ML system has **fundamental architectural failures**:

1. **Training may not actually run** - 10% stuck progress suggests training loop never completes
2. **Model producing nonsense** - 2% vs 98% indicates:
   - Model never trained and uses random weights, OR
   - Feature extraction produces extreme/invalid values, OR
   - Normalization completely broken, OR
   - Model learned incorrect patterns from bad data
3. **No validation pipeline** - Zero testing against historical match outcomes
4. **No debugging visibility** - Can't see feature values or training loop execution
5. **Complexity too high** - 24 features makes debugging nearly impossible

### Files Modified

Core ML files:
- `server/mlTraining.ts` - Training system with job tracking
- `server/mlFeatures.ts` - Feature extraction with z-score normalization
- `server/datasetBuilder.ts` - Training data aggregation
- `server/routes.ts` - ML prediction endpoints

Related fixes attempted:
- `server/matchPredictor.ts` - Formula predictor with NaN detection (didn't help)
- `client/src/pages/BetaPredictorPage.tsx` - Frontend with error logging

### Recommended Actions (If Continuing)

1. **Start over with simple model** - Use 5 features instead of 24 to debug
2. **Debug training loop** - Add extensive logging inside actual training process
3. **Validate features manually** - Print feature values for known matches to verify sanity
4. **Test against known outcomes** - Use historical matches with known results
5. **Fix formula predictor first** - Verify non-ML prediction works independently
6. **Consider abandoning ML** - Formula-based approach may be more reliable for this domain

### Deployment Note
Published apps must use **Reserved VM Deployment** (not Autoscale) to support background ML training jobs. Development environment works with all deployment types.

# External Dependencies

-   `@supabase/supabase-js`: Supabase database client.
-   `@neondatabase/serverless`: PostgreSQL database connectivity.
-   `drizzle-orm`: Type-safe database ORM.
-   `@tanstack/react-query`: Server state management.
-   `@radix-ui/*`: Accessible UI component primitives.
-   `recharts`: Data visualization.
-   `wouter`: Lightweight React router.
-   `clsx`: Conditional CSS class management.
-   `zod`: Runtime type validation.
-   `nanoid`: Unique ID generation.