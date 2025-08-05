# Overview

The CS2 Analytics Platform is a comprehensive full-stack application designed to analyze Counter-Strike 2 player and team performance using advanced metrics and positional data. The system processes authentic match data from IEM Katowice 2025 to calculate Player Impact Value (PIV) scores and Team Impact Rating (TIR) values, providing detailed analytics for scouting, team composition analysis, and match prediction.

# System Architecture

## Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Styling**: Tailwind CSS with custom gradient themes
- **UI Components**: Radix UI primitives with shadcn/ui component library
- **State Management**: TanStack Query for server state and local React state
- **Routing**: Wouter for lightweight client-side routing
- **Build Tool**: Vite with custom configuration for development and production

## Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ES modules
- **Data Processing**: In-memory storage with hybrid caching system
- **File Processing**: CSV parsing using csv-parse library
- **API Design**: RESTful endpoints with JSON responses

## Data Storage Solutions
- **Primary Database**: PostgreSQL with Drizzle ORM
- **Database Provider**: Neon serverless PostgreSQL
- **Caching Layer**: In-memory storage with Map-based caching
- **File Storage**: CSV files stored in attached_assets directory
- **Session Management**: connect-pg-simple for PostgreSQL session store

# Key Components

## Data Processing Pipeline
1. **CSV Parsers**: Multiple specialized parsers for different data types
   - Player statistics parser (newDataParser.ts)
   - Role assignments parser (roleParser.ts) 
   - XYZ positional data parser (xyzDataParser.ts)
   - Round-level data parser for match analytics

2. **Analytics Engines**:
   - Player Impact Value (PIV) calculation system
   - Team Impact Rating (TIR) computation
   - Role-specific metrics evaluation
   - Positional analysis from XYZ coordinates

3. **Storage Layer**: Hybrid storage system combining database persistence with in-memory caching for performance

## Frontend Components
- **Dashboard**: Main analytics interface with data visualization
- **Player Analysis**: Individual player performance breakdowns
- **Team Analysis**: Team composition and synergy evaluation
- **Match Predictor**: AI-powered match outcome prediction
- **Positional Analysis**: Map-based player positioning insights
- **Scout Tools**: Player discovery and comparison utilities

## Core Analytics Features
- **Role Detection**: Automatic player role assignment (IGL, AWP, Spacetaker, Lurker, Anchor, Support)
- **Performance Metrics**: Advanced statistics beyond traditional K/D ratios
- **Synergy Calculation**: Team chemistry and role complementarity analysis
- **Map Analytics**: Positional heat maps and territory control metrics

# Data Flow

1. **Data Ingestion**: CSV files are loaded and parsed on server startup
2. **Role Assignment**: Players are assigned roles based on performance patterns and explicit role definitions
3. **Metric Calculation**: PIV scores are computed using role-specific weightings and performance metrics
4. **Team Analysis**: TIR values are calculated by aggregating player PIVs with synergy bonuses
5. **API Exposure**: Processed data is exposed through RESTful endpoints
6. **Client Rendering**: React frontend fetches and visualizes the analytics data
7. **Real-time Updates**: Data refreshes automatically with configurable intervals

# External Dependencies

## Core Dependencies
- **@neondatabase/serverless**: PostgreSQL database connectivity
- **drizzle-orm**: Type-safe database ORM with PostgreSQL support
- **csv-parse**: High-performance CSV file processing
- **@tanstack/react-query**: Server state management and caching
- **@radix-ui/***: Accessible UI component primitives
- **recharts**: Data visualization and charting library

## Development Tools
- **tsx**: TypeScript execution for development
- **vite**: Fast build tool with HMR support
- **tailwindcss**: Utility-first CSS framework
- **@replit/vite-plugin-shadcn-theme-json**: Theme configuration integration

## Utility Libraries
- **wouter**: Lightweight React router
- **clsx**: Conditional CSS class management
- **zod**: Runtime type validation
- **nanoid**: Unique ID generation

# Deployment Strategy

## Development Environment
- **Server**: Express.js with Vite middleware for HMR
- **Database**: Neon PostgreSQL with automatic migrations
- **File System**: Direct CSV file access from attached_assets directory
- **Hot Reload**: Vite dev server with proxy configuration

## Production Environment
- **Build Process**: Vite builds client assets, esbuild bundles server code
- **Server**: Express.js serving static assets and API endpoints
- **Database**: Neon serverless PostgreSQL with connection pooling
- **Health Monitoring**: /health endpoint for deployment verification

## Configuration Management
- **Environment Variables**: DATABASE_URL for database connection
- **Build Scripts**: Separate development and production configurations
- **Static Assets**: Client built to dist/public directory
- **API Routes**: Centralized route registration in routes.ts

# Changelog

Changelog:
- July 07, 2025. Initial setup
- July 09, 2025. Implemented manual zone mapping interface with drag-and-drop positioning and resizing functionality for CS2 Inferno tactical analysis
- July 10, 2025. Implemented refined strategic value weighting system based on CS2 tactical importance. Enhanced contest intensity calculations to include non-combat presence for tactical advantage detection. Added contest intensity + presence-based sorting to surface most tactically interesting zones. Removed spawn zones entirely from strategic calculations (0% value as they offer no mid-round tactical value).
- July 20, 2025. Fixed critical zone mapping corruption issue by completely removing all hardcoded zone coordinates that were overwriting manual localStorage zones. System now uses only manually mapped zones without any fallback coordinates, preserving user's precise positioning work.
- August 04, 2025. **Phase 1 New Roles Framework Implementation Complete**: Created clutchDataProcessor.ts to process authentic clutch performance from 164 tournament situations. Implemented multiKillContextualizer.ts for role-specific multi-kill analysis. Enhanced PIV calculations with authentic clutch factors and context multipliers. Integrated real tournament data into AWP, Lurker, and Anchor role calculations. Eliminated synthetic clutch and multi-kill calculations in favor of IEM Katowice 2025 tournament data.
- August 04, 2025. **Phase 2 Complete Authentic Data Integration**: Enhanced FlamezCalculationPage.tsx with comprehensive documentation of all missing authentic data points. Integrated ADR baselines (adr_t_side/adr_ct_side) as high-weighted performance metrics for combat roles. Implemented authentic KAST values (kast_t_side/kast_ct_side) as foundation metrics across all roles. Enhanced trade synergy calculations using trade_kills/trade_deaths as pivotal metrics for team coordination. Added direct multi-kill counts (2k, 3k, 4k, 5k) with role-specific tactical weightings. Integrated utility damage effectiveness (total_util_dmg) and economic performance (pistol_kills). Added flash combat quality (victim_blind_kills) for combat context. Created implementation roadmap prioritizing trade synergy as core team foundation. Eliminated all remaining synthetic calculations in favor of authentic IEM Katowice 2025 tournament data.
- August 05, 2025. **Phase 3 Complete TIR Documentation Framework**: Created comprehensive TIRDocumentationPage.tsx with complete Team Impact Rating (TIR) system documentation. Implemented authentic team synergy matrix using trade network efficiency, utility coordination, and role complementarity. Documented optimal role composition framework with 5-role balance (IGL+AWP+Spacetaker+Support+Anchor). Created side-specific team metrics for T-side execution vs CT-side coordination. Integrated economic team performance using pistol rounds and full-buy efficiency. Documented map control synergy through territory control and rotation efficiency. Added team synergy multipliers, role balance calculations, and anti-synergy detection. Created complete implementation roadmap for TIR system with authentic data integration priorities.
- August 05, 2025. **Phase 3 Refinement - Compositional Coherence Analysis**: Replaced flawed "Optimal Role Composition Framework" with "Compositional Coherence Analysis" after user clarified that roles are static per Teams and Roles CSV data. Updated TIR documentation to reflect three team archetypes: Aggression-Heavy (FaZe/MOUZ), Structured Control (Vitality/Navi), and Adaptive Hybrid (Team Spirit/MongolZ). Emphasized deterministic framework using fixed role assignments enabling precise synergy coefficient calculations with authentic tournament data. Added static role assignment examples (Rain: Spacetaker→Anchor, EliGE: Lurker→Rotator) demonstrating measurable role transition synergy networks.
- August 05, 2025. **Phase 3 Complete Mathematical Frameworks**: Added comprehensive "Role Distribution Effectiveness Framework" and "Synergy Network Coefficient Calculations" sections to TIR documentation. Implemented complete mathematical formulas for measuring team compositional efficiency: RDE = Σ(role_performance × archetype_weight × side_transition_efficiency) / team_size. Documented precise synergy coefficient calculations with Trade Network Synergy, Utility Coordination Synergy, and Side Transition Synergy formulas. Added implementation data points specifying required CSV fields (trade_kills, trade_deaths, assisted_flashes, etc.) and calculation order for code implementation. All mathematical frameworks use authentic IEM Katowice 2025 tournament data with no synthetic fallbacks.
- August 05, 2025. **Phase 3 Final - Complete TIR Documentation**: Added Economic Performance & Anti-Synergy Modifiers section completing all TIR calculation gaps. Implemented Economic Team Efficiency formula using pistol round performance (rounds 1 & 13) and full-buy win rates from CT_buy_type/T_buy_type fields. Added mathematical anti-synergy penalties with No IGL penalty (×0.75), Missing Spacetaker penalty (×0.82) for critical aggression loss, and other role imbalance modifiers. Created complete TIR Master Formula with 0-100 scale conversion: Final_TIR_100 = (Final_TIR / 8.5) × 100. TIR documentation now 100% complete and implementation-ready with all authentic data requirements specified. System holistically achieves core objectives: scout perfect players (PIV), create balanced teams (TIR compositional coherence), and predict match outcomes (quantitative team strength comparison).
- August 05, 2025. **Frontend Integration Complete**: Fixed critical PIV display issues to properly show authentic 0-100 scale values. Removed Statistical Outliers section as requested. Updated TypeScript interfaces to support enhanced data structure. Connected frontend to enhanced APIs with proper authentic PIV calculations. Added "Authentic" indicators for players using real tournament data. Corrected PIV scaling logic - authentic PIV displays as-is (0-100), legacy PIV scaled ×100 for display consistency. All documentation frameworks now fully integrated into working codebase with proper data flow from authentic algorithms to user interface.
- August 05, 2025. **Clean Architecture Implementation Complete**: Successfully removed all calculated PIV columns from database schema to enforce raw-data-only storage. Implemented cleanDataLoader.ts for processing authentic IEM Katowice 2025 tournament data (82 players). Fixed critical CSV field mapping errors (steam_id, flahes_thrown, total_util_thrown). Established working clean architecture: /api/enhanced/players endpoint returns live PIV calculations from raw data. Database now stores only tournament statistics with live metric computation on API calls. Clean data flow achieved: Raw Data → Live Processing → Display (no stored calculations).

# User Preferences

Preferred communication style: Simple, everyday language.

## Technical Requirements & Features
- **Team Logos**: Fetch from external sources (fallback: manual upload capability)
- **Player Photos**: Basic placeholder system (manual updates later)
- **Pricing System**: Synthetic but live-editable values for demo purposes
- **Tournament Schedules**: Pull from HLTV.org API (fallback: manual update interface)
- **Database Migration**: Prepare for complete CSV replacement with PostgreSQL database
- **Implementation Priority**: Algorithms first (Phase 1), then UI refinement (Phase 2-4)

## Tactical Analysis Principles
- Major chokepoints (Banana, Apartments, Middle) are MORE important than bomb sites as they control round flow and rotations
- Controlling chokepoints dictates rotations and site executes, making them the most critical areas
- Strategic value weightings: Major chokepoints 95%, Bomb sites 70%, Key angles 70%, Support positions 60%, Spawns 0%
- Key insight: Presence in zones without combat still provides tactical advantage (lurker control)
- Display priority: Sort zones by contest intensity (highest first) to highlight where real tactical decisions occur

## Efficiency Requirements
- Use direct, targeted edits instead of exploratory file searches
- Make single-purpose tool calls when possible
- Avoid unnecessary file exploration when function location is known
- Prioritize minimal token usage and focused actions