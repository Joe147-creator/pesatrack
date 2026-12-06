import { getFirestoreContext } from '../firebase/firestore.js';

export const DEFAULT_PREFERENCES = Object.freeze({
  currency: 'TZS',
  dateFormat: 'tz',
  theme: 'light',
  notificationsEnabled: true
});

const CURRENCIES = new Set(['TZS', 'USD', 'KES']);
const DATE_FORMATS = new Set(['tz', 'dmy', 'mdy', 'iso']);
const THEMES = new Set(['light', 'dark']);

function normalizePreferences(value = {}) {
  return {
    currency: CURRENCIES.has(value.currency) ? value.currency : DEFAULT_PREFERENCES.currency,
    dateFormat: DATE_FORMATS.has(value.dateFormat) ? value.dateFormat : DEFAULT_PREFERENCES.dateFormat,
    theme: THEMES.has(value.theme) ? value.theme : DEFAULT_PREFERENCES.theme,
    notificationsEnabled: typeof value.notificationsEnabled === 'boolean'
      ? value.notificationsEnabled
      : DEFAULT_PREFERENCES.notificationsEnabled
  };
}

export async function getUserSettingsAndProfile(userId) {
  const { db, sdk } = await getFirestoreContext(userId);
  const snapshot = await sdk.getDoc(sdk.doc(db, 'users', userId));
  const profile = snapshot.exists() ? snapshot.data() : {};
  const hasProfilePhotoOverride = Object.prototype.hasOwnProperty.call(profile, 'profilePhotoData')
    || Object.prototype.hasOwnProperty.call(profile, 'photoURL');

  return {
    preferences: normalizePreferences(profile.settings),
    displayName: typeof profile.displayName === 'string' ? profile.displayName : '',
    profilePhotoData: typeof profile.profilePhotoData === 'string'
      ? profile.profilePhotoData
      : '',
    photoURL: typeof profile.photoURL === 'string' ? profile.photoURL : '',
    hasProfilePhotoOverride
  };
}

export async function getUserPreferences(userId) {
  const { preferences } = await getUserSettingsAndProfile(userId);
  return preferences;
}

export async function saveUserPreferences(userId, preferences) {
  const { db, sdk } = await getFirestoreContext(userId);
  const normalized = normalizePreferences(preferences);
  await sdk.setDoc(
    sdk.doc(db, 'users', userId),
    {
      settings: normalized,
      updatedAt: sdk.serverTimestamp()
    },
    { merge: true }
  );
  return normalized;
}
