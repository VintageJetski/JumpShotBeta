# Data Migration Guide: Development to Production

## Why This Is Needed

When you publish your Replit app to production, **only the database schema (table structure) is migrated, not the actual data**. This means:

- ✅ Your tables (managed_teams, managed_players, etc.) exist in production
- ❌ Your tables are **empty** - none of your teams or players are there
- ❌ Features that depend on this data (like Value Gap Analyzer, Breakout Player Predictor) show "No data available"

This guide shows you how to copy your development data to production.

---

## Step-by-Step Migration Process

### Step 1: Export Data from Development

In your **development environment** (this Replit):

```bash
npx tsx scripts/export-dev-data.ts
```

This creates `dev-data-export.json` containing:
- All 28 teams
- All 117 players (with their prices, roles, and other attributes)

### Step 2: Download the Export File

1. In the Replit file browser, find `dev-data-export.json` (in the root folder)
2. Right-click → **Download**
3. Save it to your computer

### Step 3: Upload to Production

1. Open your **published/production** Replit deployment
2. Open the file browser
3. Upload `dev-data-export.json` to the root folder

### Step 4: Import Data to Production

In your **production environment**:

```bash
npx tsx scripts/import-production-data.ts
```

This will:
- Read the JSON file
- Insert all teams and players into your production database
- Skip duplicates if any data already exists
- Show you a summary of what was imported

### Step 5: Verify

Visit your production app and check:
- Dashboard widgets should now show data
- Value Gap Analyzer should display undervalued players
- Breakout Player Predictor should show candidates
- Teams and Players pages should be fully populated

---

## What Gets Migrated

**Teams (28 total):**
- Team name
- Region
- Logo URL
- Colors and metadata

**Players (117 total):**
- Player name and Steam ID
- Team affiliation
- Roles (T-side and CT-side)
- IGL status
- Player attributes (age, country, image)
- **Price** (critical for Value Gap Analyzer)
- Contract and specialist map data

---

## Safety Features

The import script:
- ✅ **Checks for duplicates** - won't create duplicate teams/players
- ✅ **Handles errors gracefully** - continues even if one record fails
- ✅ **Shows detailed logs** - you can see exactly what's happening
- ✅ **Non-destructive** - only adds new data, doesn't modify existing

---

## Troubleshooting

**"File not found" error:**
- Make sure `dev-data-export.json` is in the root folder (not in a subfolder)

**"Player already exists" messages:**
- This is normal! The script skips duplicates automatically

**Some data didn't import:**
- Check the logs for specific error messages
- The script continues even if individual records fail

**Widgets still show "No data available":**
- Make sure players have **prices** set (check the Players page)
- Try refreshing your browser with Ctrl+Shift+R (hard refresh)
- Check browser console for any API errors

---

## Re-running Migration

You can safely re-run the migration anytime:
- The import script skips duplicates
- Only new data will be inserted
- Export → Upload → Import whenever you add new teams/players

---

## Quick Reference Commands

```bash
# In Development: Export data
npx tsx scripts/export-dev-data.ts

# In Production: Import data  
npx tsx scripts/import-production-data.ts
```

---

That's it! Your production database will now have the same teams and players as development.
