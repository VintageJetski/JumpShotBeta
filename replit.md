# Overview

The CS2 Analytics Platform is a full-stack application designed to analyze Counter-Strike 2 player and team performance using advanced metrics and positional data. It processes authentic match data from IEM Katowice 2025 to calculate Player Impact Value (PIV) scores and Team Impact Rating (TIR) values. The platform provides detailed analytics for scouting, team composition analysis, and match prediction, offering insights beyond traditional statistics.

# User Preferences

Preferred communication style: Simple, everyday language.

## Critical Instructions
- Always tell user if they're doing something stupid - ignore 'nice' filter
- NEVER implement changes without explicit user consent - ask questions first
- User will switch to Google Gemini if implementation happens without permission

## Recent Changes (August 11, 2025)
- **MAJOR PIV FORMULA CORRECTION**: Fixed fundamental algorithm structure to match PIV Framework documentation
  - **Corrected Formula:** `T-Side PIV = T-RCS + (ICF × SC × OSM × BasicScore)`, `CT-Side PIV = CT-RCS + (ICF × SC × OSM × BasicScore)`, `Overall PIV = (T-Side + CT-Side) / 2`
  - **Removed BaselineScore Hallucination:** Eliminated synthetic component that was never part of the specification
  - **Implemented Correct ICF Formula:** `ICF = (ADR/100 × 0.35) + (AuthenticKAST × 0.35) + (K/D_Factor × 0.20) + (TradeEfficiency × 0.10)`
- **FIXED ROLE-SPECIFIC CALCULATIONS**: Now uses exact formulas from PIV Framework documentation
  - **Spacetaker (T-Side Only):** ADR Combat (35%) + Entry Frag Success (25%) + Trade Generation (20%) + Multi-kill Context (15%) + KAST Foundation (5%)
  - **Lurker (T-Side Only):** Non-Entry Impact (30%) + KAST Foundation (25%) + Multi-kill Context (20%) + Trade Avoidance (15%) + Flash Victim Elimination (10%)
  - **Anchor (CT-Side Only):** Utility Damage (35%) + Site Hold Success (35%) + KAST Consistency (20%) + Multi-kill Defense (10%)
  - **Support (Both Sides):** Utility Damage (35%) + Flash Assists (25%) + Trade Support (20%) + KAST Foundation (20%)
  - **AWP & IGL:** Maintained existing correct formulas with side-specific calculations
- **TRUE SIDE-SPECIFIC PIV**: T-Side and CT-Side are now calculated completely separately then combined
- **CONNECTED PIV WEIGHTING TO MAIN PLAYERS PAGE**: `/api/players` now uses live PIV calculations with current weighting settings
- **ELIMINATED SYNTHETIC DATA**: Main players page now shows authentic calculations instead of fake/cached data
- **LIVE WEIGHT SYSTEM**: Changes in PIV Weighting immediately affect all displayed PIV scores throughout the app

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
1. **Data Ingestion**: Authentic IEM Katowice 2025 CSV files are loaded and parsed.
2. **Live Processing**: PIV and TIR calculations are performed on raw data during API calls.
3. **API Exposure**: Processed data is exposed through RESTful endpoints.
4. **Client Rendering**: React frontend fetches and visualizes the analytics data.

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