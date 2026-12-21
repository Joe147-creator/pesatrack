// PesaTrack Tier Constants
// Keep all features unlocked for now; pro flags are reserved for future premium upgrades.

export const PLAN = {
  FREE: 'free',
  PRO: 'pro',
};

export const TIER = {
  [PLAN.FREE]: {
    // All features are currently unlocked for FREE tier
    maxBudgets: -1, // -1 means unlimited
    maxGoals: -1,   // -1 means unlimited
    exportCsv: true,
    advancedAnalytics: true,
  },
  [PLAN.PRO]: {
    // Pro features reserved for future premium upgrade
    maxBudgets: -1,   // -1 means unlimited (same as free for now)
    maxGoals: -1,     // -1 means unlimited (same as free for now)
    exportCsv: true,  // Same as free for now
    advancedAnalytics: true, // Same as free for now
  },
};

// Safe defaults when reading existing user docs from Firestore
export const USER_PLAN_DEFAULTS = {
  plan: PLAN.FREE,
  planStatus: 'active',
  billingProvider: null,
};