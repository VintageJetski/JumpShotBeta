# Admin Data Import Guide

## Purpose
Sync development database records (teams and players) to production database when publishing your app.

## Problem Solved
Replit only syncs database schema when publishing - not the actual data. When you add teams/players via the Teams & Players frontend in development, those records don't transfer to production. This tool allows you to manually sync that data.

## How to Use

### Step 1: Export Development Data
Run the export script in your development environment:
```bash
npm run export-dev-data
```

This creates `dev-data-export.json` with all managed teams and players.

### Step 2: Copy JSON Content
Open `dev-data-export.json` and copy the entire contents.

### Step 3: Navigate to Admin Page
In your **production** app, go to:
```
https://your-app.replit.app/admin/import-data
```

### Step 4: Import Data
1. Enter the admin password (default: `import2024`)
   - **IMPORTANT**: Set custom password via `ADMIN_IMPORT_PASSWORD` environment variable in production
2. Paste the JSON content into the textarea
3. Click "Import Data"
4. Wait for success message showing how many records were inserted/skipped

## Features

### Transaction-Based Import
- All records imported atomically (all or nothing)
- If any error occurs, entire import rolls back
- Database never left in inconsistent state

### Duplicate Detection
- Teams checked by name
- Players checked by steamId
- Existing records skipped automatically
- Safe to run multiple times

### Validation
- Validates JSON structure before processing
- Checks required fields for each record
- Sanitizes optional fields to prevent errors
- Skips invalid records with warnings

### Error Handling
- Clear, user-friendly error messages
- No database internals leaked
- Specific errors for each failure type

## Security Notes

1. **Change Default Password**: Set `ADMIN_IMPORT_PASSWORD` environment variable in production
2. **No Rate Limiting**: Keep password secure - endpoint is password-only protected
3. **Production Only**: This is for syncing dev → production, not for regular data entry

## Troubleshooting

### "Unauthorized: Invalid password"
- Check password matches `ADMIN_IMPORT_PASSWORD` or default "import2024"

### "Invalid payload: teams array required"
- JSON must contain `{"teams": [...], "players": [...]}`
- Verify you copied the entire export file

### "Import failed: Failed to import player X"
- Player's team might not exist
- Check team names match exactly
- Verify required fields (steamId, name, team, tRole, ctRole)

### Records showing as "skipped"
- Normal - means records already exist in production
- Duplicate detection prevents overwriting existing data

## When to Use

Use this admin import when:
- Publishing app for first time
- Added new teams/players in development
- Production database missing recent additions
- Need to sync roster changes to production

Do NOT use for:
- Regular player/team management (use Teams & Players page)
- Bulk updates to existing records (not supported)
- Changing existing player prices/roles (must do manually)
