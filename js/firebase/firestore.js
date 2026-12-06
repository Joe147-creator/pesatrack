import { isFirebaseConfigured } from './firebase-config.js';
import { getAuthInstance } from './auth.js';
import { getFirebaseApp } from './app.js';

const FIREBASE_VERSION = '11.10.0';
let firestorePromise;

async function getFirestoreSdk() {
  if (!isFirebaseConfigured()) {
    const error = new Error('Firebase is not configured. Add your project credentials first.');
    error.code = 'pesatrack/firebase-not-configured';
    throw error;
  }

  if (!firestorePromise) {
    firestorePromise = getFirebaseApp()
      .then(async (app) => {
        if (!app) {
          throw new Error('Firebase could not be initialized.');
        }

        const sdk = await import(
          `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`
        );
        return { db: sdk.getFirestore(app), sdk };
      })
      .catch((cause) => {
        firestorePromise = undefined;
        if (cause && cause.code) {
          throw cause;
        }

        const error = new Error(
          'Unable to load Cloud Firestore. Check your internet connection.'
        );
        error.code = 'pesatrack/firebase-sdk-unavailable';
        error.cause = cause;
        throw error;
      });
  }

  return firestorePromise;
}

export async function getFirestoreContext(userId) {
  if (typeof userId !== 'string' || userId.trim().length === 0) {
    throw new TypeError('A user ID is required for this Firestore operation.');
  }

  const auth = await getAuthInstance();
  const user = auth.currentUser;

  if (!user) {
    const error = new Error('Sign in before accessing financial records.');
    error.code = 'pesatrack/auth-required';
    throw error;
  }

  if (user.uid !== userId) {
    const error = new Error('You can only access your own financial records.');
    error.code = 'pesatrack/owner-mismatch';
    throw error;
  }

  const { db, sdk } = await getFirestoreSdk();
  return { db, sdk, user };
}
