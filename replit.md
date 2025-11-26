# Overview

The CS2 Analytics Platform provides in-depth analysis of Counter-Strike 2 player and team performance using authentic match data. Its core purpose is to calculate Player Impact Value (PIV) and Team Impact Rating (TIR), offering unique insights for scouting, optimizing team compositions, and predicting match outcomes. The platform aims to become a leading analytical tool in the competitive CS2 ecosystem, featuring a robust match predictor and an advanced scouting system to identify undervalued talent and optimize team performance.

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
- **UI/UX**: Features include Role Effectiveness panels, Team Analysis cards, dynamic map order selectors, budget-constrained player search, and a configurable dashboard with 8 expandable widgets for detailed analysis (e.g., Role Scarcity Index, Roster ROI, Momentum Tracker, etc.).

## Backend
- **Runtime**: Node.js with Express.js and TypeScript (ES modules).
- **Data Processing**: Live calculation from raw Supabase data; no stored metrics.
- **API Design**: RESTful with JSON responses; critical endpoints support both GET (default weights) and POST (custom weights). Dashboard endpoints use `ensureFreshPlayerCache()` for consistent PIV data.

## Core Analytics
- **Player Impact Value (PIV)**: Calculated dynamically from authentic match data with frontend-configurable weights.
- **Team Impact Rating (TIR)**: Multi-step calculation incorporating Base TIR, Economic TIR, Anti-Synergy Penalties, and Synergy Multipliers.
- **Automated Features**: Player role detection and map-based positional analysis.

## Data Flow & Naming Conventions
- **Pipeline**: Strict 6-step process: Roster management, PIV weight configuration, raw data from Supabase, PIV calculation, TIR calculation, and API distribution.
- **Authoritative Data**: `managed_players` (player identity), `managed_teams` (team metadata), Supabase (performance data). `steamID` is the unique player identifier.
- **Data Integrity**: Only authentic data from Supabase is used. PIV and TIR are calculated on-demand. All Supabase queries are filtered by `managed_players` steamIDs.
- **Supabase Database Schema**: Key performance data in `general_stats`, `kill_stats`, `utility_stats`. Match data in `events`, `matches`, `rounds`. Player/Team data in `players`, `teams`. Aggregation handled by `supabaseDataLoader.ts`.
- **Cache-First Architecture**:
    - **Data Cache**: Raw Supabase data (1-hour TTL).
    - **Weightings Cache**: PIV/TIR weights loaded at startup.
    - **Calculation Cache**: Computed PIV/TIR results, cleared on weight changes.
    - Includes roster version memoization and cache keys with roster constraints. Telemetry available at `/api/cache/stats`.
- **Universal Filtering**: Supports event and time range filters.
- **PIV Formula Weights**: Backend imports `pivFormulaWeights` from `shared/pivWeightings.ts` for all fallback defaults. Both `componentWeights` and `formulaWeights` must always be sent in POST requests; hardcoding of formula weight defaults is prohibited.

## Scout Feature
- **Capabilities**: Derives player roles from `managed_players`, calculates FIT/POT scores, includes a budget-constrained player search, provides a team analysis dashboard, identifies undervalued players, and offers deficiency-driven recommendations.

## Match Predictor Feature
- **Prediction Algorithm**: Multi-factor analysis using weighted components: Base Prediction (TIR, PIV), Map-Specific Analysis, Economic Analysis, Momentum Factors, Head-to-Head, and Deficiency Analysis.
- **Confidence Rating System**: Uses Historical Consistency, Recent Form, and Matchup History.
- **Series Prediction**: Calculates probabilities for BO3/BO5 scenarios.
- **Map Pool Analysis**: Utilizes match data for team map preferences and win rates.
- **Deficiency Integration**: Leverages insights from the Scout's deficiency analyzer.
- **Odds View**: Displays predictions in decimal odds format via a three-tab interface (Confidence, Prediction, Odds) using the formula `decimal_odds = 100 / probability_percentage`.

## Match Preview Feature (NEW - Nov 2024)
- **Purpose**: Generate visually compelling, shareable marketing content for social media (Twitter/X, Instagram, Stories).
- **Capabilities**:
    - Manual team selection from managed teams with HLTV logo integration
    - Multi-format image templates: Twitter 16:9 (1200x675), Instagram Square 1:1 (1080x1080), Stories 9:16 (1080x1920)
    - Animated video previews using Remotion: 3-second clips at 30fps with spring animations
    - Formula-based win probability predictions (no ML)
    - Team statistics display: TIR, player PIV values, role composition
- **Technical Implementation**:
    - Frontend: `MatchPreviewPage.tsx` with ShadCN UI components
    - Video: `MatchPreviewVideo.tsx` using Remotion with defensive defaults for null/sparse data
    - Backend: `hltvService.ts` for team/player image caching
    - Style variants: Dark (default), Vibrant, Minimal with theme-aware animations
- **Future Enhancements**: Server-side video rendering with MP4 export (requires job queue system)

## ML Training Strategy (Beta)
- **Objective**: Develop a machine learning predictor to complement the formulaic Match Predictor.
- **Data Scarcity Problem**: Roster gating significantly limits available training data (only 4 matches usable out of 609 due to `managed_players` constraint).
- **Three-Phase Solution**:
    - **Phase 1 (Current Priority - Short-Term)**: Raw Data ML Baseline. Focuses on removing roster gating from the dataset builder to use all Supabase matches. Extracts features from universally available stats (map win rates, K/D, ADR, etc.), with PIV/TIR as optional fields with null-safe fallbacks. Uses a simplified 12-feature model to prevent overfitting.
    - **Phase 2 (Mid-Term)**: Automated Roster Intelligence. Aims to eliminate manual curation by building a time-versioned roster service and auto-inferring player roles from statistical signatures.
    - **Phase 3 (Long-Term)**: Competitive Moat via Hybrid Features. Combines raw features with automated PIV/TIR and unique platform features (PIV deltas, role synergy scores, OSM contributions) to achieve superior prediction accuracy.
- **ML System Architecture**: Involves a 6-step training pipeline: Dataset Builder, Feature Extraction, Data Quality Filtering, Model Training (logistic regression with hyperparameter tuning), Validation, and Model Caching. Includes diagnostic logging for data issues.

### Recent Progress & Known Issues (Nov 2024)

**Completed Work:**
- ✅ **Model Save Error Fixed**: Removed legacy `saveModel()` function that was shadowing the imported cache function, resolving "Cannot read properties of undefined" errors
- ✅ **Database Persistence Implemented**: Created PostgreSQL `ml_training_jobs` table with full job lifecycle tracking (job_id, status, progress, timestamps, results)
- ✅ **100-Match Validation Successful**: End-to-end training completed in 12 minutes with 71.4% accuracy (78.97% cross-validation), 138 training samples, proving the pipeline works
- ✅ **Dataset Expansion Validated**: Confirmed ~1000 matches available in Supabase (larger than expected ~609)

**Critical Performance Bottleneck Identified:**
- **Issue**: Training is extremely slow (~6-8+ hours estimated for 1000 matches)
- **Root Cause**: Every unmanaged team (FaZe, MOUZ, Natus Vincere, Team Spirit, etc.) requires ~20 seconds of full 4-stage PIV calculations per match
- **Impact**: With mostly unmanaged teams in dataset, each match takes ~40+ seconds just for player calculations
- **Math**: 1000 matches × 40s = 11+ hours baseline

**Architectural Limitation - Job Persistence:**
- **Issue**: Background Node.js training jobs (`setImmediate` async) don't survive server restarts
- **Current State**: Database persistence records job history but doesn't enable checkpoint-based resumption
- **Impact**: Long-running training jobs (1+ hour) get killed by server restarts, losing all progress
- **Mitigation**: Reduce dataset to 100-200 matches (~15-40 min runtime) for reliability

**Performance Optimization Strategy (In Progress):**
1. ✅ Fix data cache to store round data after loading
2. 🔄 Preload round data once at dataset builder level (eliminates repeated 21K round loads)
3. ⏳ Bulk-load all fallback players upfront (eliminates per-match PIV queries)
4. ⏳ Add memoization for map history and H2H queries
5. **Target**: Reduce 1000-match training from 6-8 hours to 10-15 minutes

**Recommended Approach:**
- **Short-term**: Train on 200 matches (~400 training examples, 30-40 min runtime)
- **Long-term**: Complete performance optimizations to enable full dataset training
- **Production**: Implement proper job queue system for checkpoint-based resumable training

## Team Page Augmentation
- **Current Status**: Team name normalization and round data pagination fixes implemented. Team detail pages display economy metrics.
- **Pending**: Holistic Team Analysis, Universal Data Filtering, Raw Team Statistics Display, Dashboard Widget Integration, Map Pool Intelligence.

## Round Data System
- **Current State**: Economy metrics are functional. Strategic, Momentum, and Maps metrics are currently inactive due to missing database fields which were previously hardcoded.
- **Data Integrity Fix**: Batch pagination implemented in `supabaseDataLoader.ts` to load all 21,104 rounds, resolving previous PIV calculation inaccuracies due to incomplete data. Parallel batch loading has optimized performance significantly.
- **Next Steps**: Database-level optimization (indexing), and data source resolution for missing tactical event fields.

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