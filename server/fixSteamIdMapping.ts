/**
 * Fix SteamId Mapping Script
 * Updates managed_players table with correct steamIds from Supabase data
 * Fixes "Unknown Player" issue by matching steamIds between data sources
 */

import { db } from './db';
import { managedPlayers } from '@shared/schema';
import { eq, and } from 'drizzle-orm';
import { SupabaseDataAdapter } from './supabaseDataAdapter';

interface PlayerMapping {
  name: string;
  team: string;
  currentSteamId: string;
  correctSteamId: string;
}

export async function fixSteamIdMapping(): Promise<void> {
  console.log('🔄 Starting steamId mapping fix...');
  
  try {
    // Load Supabase data (same as livePIVCalculator uses)
    const supabaseData = await SupabaseDataAdapter.loadAllData();
    console.log(`✅ Loaded ${supabaseData.players.length} players from Supabase`);
    
    // Get current managed players
    const managedPlayersData = await db.select().from(managedPlayers).where(eq(managedPlayers.isActive, true));
    console.log(`✅ Found ${managedPlayersData.length} active managed players`);
    
    // Create mapping between Supabase data and managed players
    const mappingsToFix: PlayerMapping[] = [];
    
    for (const supabasePlayer of supabaseData.players) {
      // Find matching managed player by name and team
      const managedPlayer = managedPlayersData.find(mp => 
        mp.name.toLowerCase().trim() === supabasePlayer.userName.toLowerCase().trim() &&
        mp.team.toLowerCase().trim() === supabasePlayer.teamName.toLowerCase().trim()
      );
      
      if (managedPlayer && managedPlayer.steamId !== supabasePlayer.steamId) {
        mappingsToFix.push({
          name: managedPlayer.name,
          team: managedPlayer.team,
          currentSteamId: managedPlayer.steamId,
          correctSteamId: supabasePlayer.steamId
        });
        
        console.log(`🔍 Found mismatch: ${managedPlayer.name} (${managedPlayer.team})`);
        console.log(`   Current: ${managedPlayer.steamId}`);
        console.log(`   Correct: ${supabasePlayer.steamId}`);
      }
    }
    
    if (mappingsToFix.length === 0) {
      console.log('✅ No steamId mismatches found - all players already correctly mapped');
      return;
    }
    
    console.log(`🎯 Found ${mappingsToFix.length} players with incorrect steamIds`);
    console.log('🔄 Updating managed_players table...');
    
    // Update each player's steamId
    let updatedCount = 0;
    for (const mapping of mappingsToFix) {
      try {
        const updateResult = await db
          .update(managedPlayers)
          .set({ 
            steamId: mapping.correctSteamId,
            updatedAt: new Date()
          })
          .where(
            and(
              eq(managedPlayers.name, mapping.name),
              eq(managedPlayers.team, mapping.team),
              eq(managedPlayers.isActive, true)
            )
          );
        
        updatedCount++;
        console.log(`✅ Updated ${mapping.name}: ${mapping.currentSteamId} → ${mapping.correctSteamId}`);
        
      } catch (error) {
        console.error(`❌ Failed to update ${mapping.name}:`, error);
      }
    }
    
    console.log(`🎉 SteamId mapping fix complete: ${updatedCount}/${mappingsToFix.length} players updated`);
    
    // Verify the fix by checking a few random mappings
    console.log('🔍 Verifying fix...');
    const sampleUpdated = mappingsToFix.slice(0, 3);
    for (const sample of sampleUpdated) {
      const updated = await db.select().from(managedPlayers)
        .where(
          and(
            eq(managedPlayers.name, sample.name),
            eq(managedPlayers.team, sample.team),
            eq(managedPlayers.isActive, true)
          )
        )
        .limit(1);
      
      if (updated[0]?.steamId === sample.correctSteamId) {
        console.log(`✅ Verified: ${sample.name} now has correct steamId ${sample.correctSteamId}`);
      } else {
        console.log(`❌ Verification failed: ${sample.name} steamId mismatch`);
      }
    }
    
  } catch (error) {
    console.error('❌ SteamId mapping fix failed:', error);
    throw error;
  }
}

// Export for use in other modules
export default fixSteamIdMapping;