# PIV (Player Impact Value) Framework Documentation

## Core PIV Formula
```
PIV = ((RCS × 0.5 + BasicScore × 0.5) × ICF + SC) × OSM
```

## Components Breakdown

### 1. RCS (Role Core Score) - 50% Weight
Side-specific role performance metrics

**T-Side RCS (Spacetaker Example):**
- Entry Frag Success: 50.0%
- Trade Kill Generation: 24.8%
- Round Impact Frequency: 64.8%
- Utility Coordination: 2.7%

**CT-Side RCS (Rotator Example):**
- CT Entry Denial: 69.7%
- Rotation Impact Rate: 48.9%
- CT Survival Impact: 74.5%
- Defensive Utility Usage: Calculated from total utility

### 2. BasicScore - 50% Weight
Role-specific fundamental metrics (combined with RCS)

### 3. ICF (Individual Capability Factor)
```
ICF = (ADR/100 × 0.35) + (AuthenticKAST × 0.35) + (K/D_Factor × 0.20) + (TradeEfficiency × 0.10)
```

**Components:**
- ADR Performance: 0.675 (67.5)
- Authentic KAST (Avg): 0.748
- K/D Factor (capped): 0.748 
- Trade Efficiency: 0.455

### 4. SC (Synergy Contribution)
```
SC = (TradeGeneration × 0.4) + (UtilityDamage × 0.3) + (TeamPlay × 0.2) + (EconomicRounds × 0.1)
```

**Components:**
- Trade Generation: 0.248
- Utility Damage Effectiveness: 0.717
- Team Play (Assists/Round): 0.479
- Economic Performance: 0.900

### 5. OSM (Opponent Strength Modifier)
Match difficulty adjustment factor

## Role-Specific Calculations

### IGL (Both Sides)
**Enhanced T-Side Metrics:**
- Strategic ADR Leadership (30%): adr_t_side / tournament_avg
- Trade Command Efficiency (25%): trade_kills / (trade_kills + trade_deaths)
- Team Coordination (20%): (assists + assisted_flashes) / t_rounds_won
- KAST Leadership (15%): kast_t_side as baseline
- Economic Discipline (10%): pistol_kills / eco_rounds

**Enhanced CT-Side Metrics:**
- Defensive ADR (35%): adr_ct_side / tournament_avg
- Anti-Trade Positioning (25%): 1 - (trade_deaths / deaths)
- Information Gathering (20%): assists / ct_rounds_won
- KAST Consistency (15%): kast_ct_side as foundation
- Multi-kill Defense (5%): (2k + 3k + 4k + 5k) / ct_rounds_won

**Expected PIV Range: 55-75**

### AWP (Both Sides)
**Enhanced T-Side Metrics:**
- ADR Sniper Performance (30%): adr_t_side / 85 (high baseline for AWP)
- Opening Pick Success (25%): t_first_kills / (t_first_kills + t_first_deaths)
- Multi-kill Context (20%): 2k × 1.4 + 3k × 1.8 + 4k × 2.2 + 5k × 2.6
- Trade Avoidance (15%): 1 - (trade_deaths / deaths)
- Economic Efficiency (10%): kast_t_side (position preservation)

**Enhanced CT-Side Metrics:**
- ADR Impact Baseline (35%): adr_ct_side / 75 (defensive positioning)
- Entry Denial Rate (25%): ct_first_kills / (ct_first_kills + ct_first_deaths)
- Multi-kill Defense (20%): 2k × 1.2 + 3k × 1.6 + 4k × 2.0 + 5k × 2.4
- Anti-Trade Positioning (15%): 1 - (trade_deaths / deaths)
- KAST Consistency (5%): kast_ct_side (foundation metric)

**Expected PIV Range: 70-95**

### Spacetaker (T-Side Only)
**Enhanced T-Side Metrics:**
- ADR Combat Performance (35%): adr_t_side / 80 (high baseline for entry)
- Entry Frag Success Rate (25%): t_first_kills / (t_first_kills + t_first_deaths)
- Trade Kill Generation (20%): trade_kills / kills (authentic data)
- Multi-kill Context (15%): 2k × 1.6 + 3k × 2.0 + 4k × 2.4 + 5k × 2.8
- KAST Foundation (5%): kast_t_side (baseline consistency)

**Expected PIV Range: 65-85**

### Lurker (T-Side Only)
**Enhanced T-Side Metrics:**
- Non-Entry Impact (30%): (kills - t_first_kills) / t_rounds_won
- KAST Lurk Foundation (25%): kast_t_side (baseline metric)
- Multi-kill Lurk Context (20%): 2k × 1.8 + 3k × 2.2 + 4k × 2.6 + 5k × 3.0
- Trade Avoidance (15%): 1 - (trade_deaths / deaths)
- Flash Victim Elimination (10%): victim_blind_kills / kills

**Expected PIV Range: 55-75**

### Anchor (CT-Side Only)
**Enhanced CT-Side Metrics:**
- Utility Damage Effectiveness (35%): ct_total_util_dmg / 1500
- Site Hold Success (30%): ct_first_kills / (ct_first_kills + ct_first_deaths)
- KAST Anchor Foundation (20%): kast_ct_side (position holding)
- Multi-kill Defense (10%): 2k × 1.2 + 3k × 1.5 + 4k × 1.8 + 5k × 2.1
- Trade Avoidance (5%): 1 - (trade_deaths / deaths)

**Expected PIV Range: 65-85**

### Rotator (CT-Side Only)
**Enhanced CT-Side Metrics:**
- ADR Rotator Performance (30%): adr_ct_side / 75 (flexible positioning)
- Entry Denial Success (25%): ct_first_kills / (ct_first_kills + ct_first_deaths)
- KAST Rotation Foundation (20%): kast_ct_side (consistency)
- Trade Efficiency (15%): trade_kills / (trade_kills + trade_deaths)
- Utility Damage Impact (10%): ct_total_util_dmg / 1200

**Expected PIV Range: 60-80**

### Support (T-Side Only)
**Enhanced T-Side Metrics:**
- Utility Damage Impact (35%): t_total_util_dmg / 1800
- Flash Assist Efficiency (25%): assisted_flashes / flashes_thrown
- Trade Support Generation (20%): trade_kills / assists
- KAST Support Foundation (15%): kast_t_side (team utility)
- Economic Support (5%): pistol_kills / eco_rounds

**Expected PIV Range: 50-70**

## Data Sources (IEM Katowice 2025)
- **Total Players:** 82
- **Total Rounds:** 1,141
- **Clutch Situations:** 164
- **Role Assignments:** Static T/CT

## Enhanced Data Integration
All metrics use authentic IEM Katowice 2025 tournament data:
- adr_t_side, adr_ct_side (baseline performance)
- kast_t_side, kast_ct_side (authentic KAST)
- trade_kills, trade_deaths (pivotal for all roles)
- t_first_kills, ct_first_kills, t_first_deaths, ct_first_deaths
- 2k, 3k, 4k, 5k (direct multi-kill counts)
- pistol_kills (economic rounds)
- total_util_dmg (utility effectiveness)
- assisted_flashes (team utility)
- victim_blind_kills (combat quality)

## Role-Specific Formula Integration
```
Role PIV = Base PIV × Role Modifier × Context Factors
```

**Side-Specific Calculations:**
- **T-RCS** = Σ(Metric × Weight) for role-specific T-side metrics
- **CT-RCS** = Σ(Metric × Weight) for role-specific CT-side metrics

**Metric Normalization:**
- All metrics normalized 0.0-1.0
- Tournament averages as baseline
- Role-specific caps applied
- Outlier protection enabled

## Phase 1 Integration Status
✓ Phase 1 Complete - Clutch Integration
✓ Phase 2 Complete - All Authentic Data
- IEM Katowice 2025 tournament data (Phase 2)
- 164 clutch situations (Phase 1)
- All missing authentic metrics (Phase 2)
- Trade synergy across all roles
- Side-specific ADR & KAST baselines
- Direct multi-kill counts (2k-5k)
- Utility damage effectiveness
- Economic performance (pistol rounds)