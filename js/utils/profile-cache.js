import { MAX_PROFILE_PHOTO_DATA_LENGTH } from './profile-photo.js';

const PROFILE_CACHE_PREFIX = 'pesatrack-profile-v1:';

function isSafePhotoSource(source) {
  if (typeof source !== 'string' || !source) {
    return false;
  }
  if (source.startsWith('data:image/jpeg;base64,')) {
    return source.length <= MAX_PROFILE_PHOTO_DATA_LENGTH;
  }
  try {
    return new URL(source).protocol === 'https:';
  } catch (error) {
    return false;
  }
}

function normalizeProfile(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }
  return {
    displayName: typeof value.displayName === 'string' && value.displayName.length <= 100
      ? value.displayName
      : '',
    email: typeof value.email === 'string' && value.email.length <= 320
      ? value.email
      : '',
    photoSource: isSafePhotoSource(value.photoSource) ? value.photoSource : '',
    photoOverride: value.photoOverride === true
  };
}

export function getProfileCacheKey(userId) {
  return `${PROFILE_CACHE_PREFIX}${encodeURIComponent(userId)}`;
}

export function readCachedUserProfile(userId) {
  if (typeof userId !== 'string' || !userId) {
    return null;
  }
  try {
    const cached = window.localStorage.getItem(getProfileCacheKey(userId));
    return cached ? normalizeProfile(JSON.parse(cached)) : null;
  } catch (error) {
    console.warn('Cached profile could not be read.', error);
    return null;
  }
}

export function cacheUserProfile(userId, profile) {
  if (typeof userId !== 'string' || !userId) {
    return false;
  }
  const normalized = normalizeProfile(profile);
  if (!normalized) {
    throw new TypeError('A valid profile is required for caching.');
  }
  try {
    window.localStorage.setItem(getProfileCacheKey(userId), JSON.stringify(normalized));
    return true;
  } catch (error) {
    console.warn('Updated profile could not be cached.', error);
    return false;
  }
}
