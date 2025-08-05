import { z } from 'zod';
import { createInsertSchema } from 'drizzle-zod';
import { pgTable, text, decimal, timestamp, varchar } from 'drizzle-orm/pg-core';

/**
 * PIV Role Weightings Configuration
 * Allows dynamic adjustment of PIV calculation weights per role
 * Similar to how we manage player roles in /teams-players
 */

export const pivWeightings = pgTable('piv_weightings', {
  id: varchar('id', { length: 50 }).primaryKey(),
  role: varchar('role', { length: 50 }).notNull(),
  metricName: varchar('metric_name', { length: 100 }).notNull(),
  weight: decimal('weight', { precision: 5, scale: 3 }).notNull(),
  baseline: decimal('baseline', { precision: 10, scale: 2 }),
  cap: decimal('cap', { precision: 5, scale: 3 }),
  description: text('description'),
  lastModified: timestamp('last_modified').defaultNow(),
});

export const insertPivWeightingSchema = createInsertSchema(pivWeightings).omit({ 
  lastModified: true 
});

export type InsertPivWeighting = z.infer<typeof insertPivWeightingSchema>;
export type PivWeighting = typeof pivWeightings.$inferSelect;

/**
 * Default PIV weightings for all roles
 * These will be inserted into the database on first load
 */
export const defaultPivWeightings: InsertPivWeighting[] = [
  // Support Role - Rebalanced to fix overweighting
  { id: 'support_fragging', role: 'Support', metricName: 'Base Fragging', weight: '0.30', baseline: '1.2', cap: '0.8', description: 'K/D ratio normalized against baseline' },
  { id: 'support_utility', role: 'Support', metricName: 'Utility Impact', weight: '0.15', baseline: '6000', cap: '0.3', description: 'Total utility damage with high baseline' },
  { id: 'support_team', role: 'Support', metricName: 'Team Support', weight: '0.25', baseline: '20', cap: '0.4', description: 'Flash assists and trade support' },
  { id: 'support_clutch', role: 'Support', metricName: 'Clutch Performance', weight: '0.15', baseline: '25', cap: '0.3', description: 'Pistol round performance' },
  { id: 'support_consistency', role: 'Support', metricName: 'Consistency', weight: '0.15', baseline: null, cap: null, description: 'KAST foundation' },

  // AWP Role
  { id: 'awp_adr', role: 'AWP', metricName: 'ADR Performance', weight: '0.40', baseline: '85', cap: null, description: 'High baseline for AWP role' },
  { id: 'awp_opening', role: 'AWP', metricName: 'Opening Pick Success', weight: '0.25', baseline: null, cap: null, description: 'First kill/death ratio' },
  { id: 'awp_multi', role: 'AWP', metricName: 'Multi-kill Context', weight: '0.20', baseline: null, cap: '0.3', description: 'Multi-kill percentage capped at 30%' },
  { id: 'awp_trade', role: 'AWP', metricName: 'Trade Avoidance', weight: '0.15', baseline: null, cap: null, description: 'Survival after elimination' },

  // Spacetaker Role
  { id: 'spacetaker_adr', role: 'Spacetaker', metricName: 'ADR Combat', weight: '0.35', baseline: '80', cap: null, description: 'T-side ADR performance' },
  { id: 'spacetaker_entry', role: 'Spacetaker', metricName: 'Entry Frag Success', weight: '0.25', baseline: null, cap: null, description: 'T-side first kill success' },
  { id: 'spacetaker_trade', role: 'Spacetaker', metricName: 'Trade Generation', weight: '0.20', baseline: null, cap: null, description: 'Trade kills as % of total kills' },
  { id: 'spacetaker_multi', role: 'Spacetaker', metricName: 'Multi-kill Context', weight: '0.15', baseline: null, cap: '0.4', description: 'Multi-kill percentage capped at 40%' },
  { id: 'spacetaker_kast', role: 'Spacetaker', metricName: 'KAST Foundation', weight: '0.05', baseline: null, cap: null, description: 'T-side KAST performance' },

  // Lurker Role
  { id: 'lurker_nonentry', role: 'Lurker', metricName: 'Non-Entry Impact', weight: '0.30', baseline: '2', cap: '1.0', description: 'Non-entry kills per round, capped at 2' },
  { id: 'lurker_kast', role: 'Lurker', metricName: 'KAST Foundation', weight: '0.25', baseline: null, cap: null, description: 'T-side KAST performance' },
  { id: 'lurker_multi', role: 'Lurker', metricName: 'Multi-kill Context', weight: '0.20', baseline: null, cap: '0.5', description: 'Multi-kill percentage capped at 50%' },
  { id: 'lurker_trade', role: 'Lurker', metricName: 'Trade Avoidance', weight: '0.15', baseline: null, cap: null, description: 'Survival after elimination' },
  { id: 'lurker_flash', role: 'Lurker', metricName: 'Flash Victim Elimination', weight: '0.10', baseline: null, cap: null, description: 'Blind kills percentage' },

  // Anchor Role
  { id: 'anchor_utility', role: 'Anchor', metricName: 'Utility Effectiveness', weight: '0.35', baseline: '1500', cap: null, description: 'Total utility damage effectiveness' },
  { id: 'anchor_hold', role: 'Anchor', metricName: 'Site Hold Success', weight: '0.30', baseline: null, cap: null, description: 'CT-side first kill success' },
  { id: 'anchor_kast', role: 'Anchor', metricName: 'KAST Foundation', weight: '0.20', baseline: null, cap: null, description: 'CT-side KAST performance' },
  { id: 'anchor_multi', role: 'Anchor', metricName: 'Multi-kill Defense', weight: '0.10', baseline: null, cap: null, description: 'Weighted multi-kill defense' },
  { id: 'anchor_trade', role: 'Anchor', metricName: 'Trade Avoidance', weight: '0.05', baseline: null, cap: null, description: 'Survival after elimination' },

  // IGL Role
  { id: 'igl_adr', role: 'IGL', metricName: 'Strategic ADR Leadership', weight: '0.30', baseline: '75', cap: null, description: 'ADR baseline for IGL role' },
  { id: 'igl_trade', role: 'IGL', metricName: 'Trade Command Efficiency', weight: '0.25', baseline: null, cap: null, description: 'Trade kill efficiency' },
  { id: 'igl_coordination', role: 'IGL', metricName: 'Team Coordination', weight: '0.20', baseline: null, cap: null, description: 'Assists and flash assists per round' },
  { id: 'igl_kast', role: 'IGL', metricName: 'KAST Leadership', weight: '0.15', baseline: null, cap: null, description: 'Side-specific KAST performance' },
  { id: 'igl_economic', role: 'IGL', metricName: 'Economic Discipline', weight: '0.10', baseline: '20', cap: null, description: 'Pistol round performance' },
];