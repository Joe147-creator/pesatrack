import { getAuthInstance } from '../firebase/auth.js';
import { getFirestoreContext } from '../firebase/firestore.js';
import { MAX_PROFILE_PHOTO_DATA_LENGTH } from '../utils/profile-photo.js';
import { validatePassword } from '../utils/validation.js';

const FIREBASE_VERSION = '11.10.0';

async function getAccountContext() {
  const user = (await getAuthInstance()).currentUser;
  if (!user) {
    const error = new Error('Sign in before updating your account.');
    error.code = 'pesatrack/auth-required';
    throw error;
  }
  const sdk = await import(
    `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`
  );
  return { user, sdk };
}

function validateProfilePhotoData(photoData) {
  if (
    typeof photoData !== 'string'
    || !photoData.startsWith('data:image/jpeg;base64,')
    || photoData.length > MAX_PROFILE_PHOTO_DATA_LENGTH
  ) {
    throw new TypeError('Choose a valid, compressed profile image.');
  }
}

async function mergeAccountProfile(user, fields) {
  const { db, sdk } = await getFirestoreContext(user.uid);
  const profileRef = sdk.doc(db, 'users', user.uid);

  await sdk.runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(profileRef);
    const profile = {
      ...fields,
      updatedAt: sdk.serverTimestamp()
    };
    if (!snapshot.exists() || !snapshot.data().createdAt) {
      profile.createdAt = sdk.serverTimestamp();
    }
    transaction.set(profileRef, profile, { merge: true });
  });
}

export async function updateAccountProfile({ displayName, photoURL, profilePhotoData }) {
  const name = typeof displayName === 'string' ? displayName.trim() : '';
  const image = typeof photoURL === 'string' ? photoURL.trim() : '';
  if (!name || name.length > 100) {
    throw new TypeError('Enter a profile name between 1 and 100 characters.');
  }
  if (photoURL !== undefined && image) {
    let url;
    try {
      url = new URL(image);
    } catch (error) {
      throw new TypeError('Enter a valid HTTPS photo URL.', { cause: error });
    }
    if (url.protocol !== 'https:') {
      throw new TypeError('Profile photo URLs must use HTTPS.');
    }
  }

  const { user, sdk } = await getAccountContext();
  if (profilePhotoData !== undefined && profilePhotoData !== null) {
    validateProfilePhotoData(profilePhotoData);
  }

  const authProfile = { displayName: name };
  if (photoURL !== undefined) {
    authProfile.photoURL = image || null;
  }
  await sdk.updateProfile(user, authProfile);

  const profile = { displayName: name };
  if (photoURL !== undefined) {
    profile.photoURL = image || null;
  }
  if (profilePhotoData !== undefined) {
    profile.profilePhotoData = profilePhotoData;
  }
  await mergeAccountProfile(user, profile);
  return user;
}

export async function changeAccountPassword(currentPassword, newPassword) {
  const { user, sdk } = await getAccountContext();
  if (!user.email) {
    throw new Error('This account does not support email/password updates.');
  }
  const validation = validatePassword(newPassword);
  if (!validation.valid) {
    const error = new TypeError(validation.errors.password);
    error.errors = validation.errors;
    throw error;
  }
  if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
    throw new TypeError('Enter your current password.');
  }
  const credential = sdk.EmailAuthProvider.credential(user.email, currentPassword);
  await sdk.reauthenticateWithCredential(user, credential);
  await sdk.updatePassword(user, newPassword);
}
