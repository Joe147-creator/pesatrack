import { isFirebaseConfigured } from './firebase-config.js';
import { getFirebaseApp } from './app.js';

const FIREBASE_VERSION = '11.10.0';
let authPromise;
let profileFirestorePromise;

async function getProfileFirestoreContext() {
  if (!profileFirestorePromise) {
    profileFirestorePromise = getFirebaseApp()
      .then(async (app) => {
        if (!app) {
          const error = new Error('Firebase is not configured.');
          error.code = 'pesatrack/firebase-not-configured';
          throw error;
        }

        const sdk = await import(
          `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`
        );
        return { db: sdk.getFirestore(app), sdk };
      })
      .catch((cause) => {
        profileFirestorePromise = undefined;
        if (typeof cause?.code === 'string' && cause.code.startsWith('pesatrack/')) {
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

  return profileFirestorePromise;
}

async function saveUserProfile(user, displayName = user.displayName) {
  const { db, sdk } = await getProfileFirestoreContext();
  const userRef = sdk.doc(db, 'users', user.uid);
  const name = typeof displayName === 'string' ? displayName.trim() : '';

  await sdk.runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(userRef);
    const existingProfile = snapshot.exists() ? snapshot.data() : {};
    const profile = {
      displayName: name || user.displayName || '',
      email: user.email || '',
      photoURL: user.photoURL || '',
      updatedAt: sdk.serverTimestamp()
    };

    if (!existingProfile.createdAt) {
      profile.createdAt = sdk.serverTimestamp();
    }

    transaction.set(userRef, profile, { merge: true });
  });
}

async function getAuthContext() {
  if (!isFirebaseConfigured()) {
    const error = new Error('Firebase is not configured. Add your project credentials first.');
    error.code = 'pesatrack/firebase-not-configured';
    throw error;
  }

  if (!authPromise) {
    authPromise = getFirebaseApp()
      .then(async (app) => {
        if (!app) {
          throw new Error('Firebase could not be initialized.');
        }

        const sdk = await import(
          `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`
        );
        return { auth: sdk.getAuth(app), sdk };
      })
      .catch((cause) => {
        authPromise = undefined;
        if (cause && cause.code) {
          throw cause;
        }

        const error = new Error(
          'Unable to load Firebase Authentication. Check your internet connection.'
        );
        error.code = 'pesatrack/firebase-sdk-unavailable';
        error.cause = cause;
        throw error;
      });
  }

  return authPromise;
}

export async function getAuthInstance() {
  const { auth } = await getAuthContext();
  return auth;
}

export async function observeAuthState(callback, onError) {
  if (typeof callback !== 'function') {
    throw new TypeError('An authentication state callback is required.');
  }

  let queue = Promise.resolve();
  let disposed = false;

  const reportError = (error) => {
    if (typeof onError === 'function') {
      onError(error);
    } else {
      console.error('Auth state observer error:', error);
    }
  };

  try {
    const { auth, sdk } = await getAuthContext();
    if (disposed) {
      return () => {};
    }

    const unsubscribe = sdk.onAuthStateChanged(
      auth,
      (user) => {
        queue = queue
          .then(() => callback(user))
          .catch((error) => {
            reportError(error);
          });
      },
      (error) => {
        reportError(error);
      }
    );

    return () => {
      disposed = true;
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  } catch (error) {
    reportError(error);
    return () => {};
  }
}

export async function registerWithEmail(email, password, displayName) {
  const { auth, sdk } = await getAuthContext();
  const credential = await sdk.createUserWithEmailAndPassword(auth, email, password);
  const name = typeof displayName === 'string' ? displayName.trim() : '';

  if (name) {
    try {
      await sdk.updateProfile(credential.user, { displayName: name });
    } catch (error) {
      console.warn(
        'The Firebase Auth display name could not be updated; saving the Firestore profile instead.',
        error?.code || 'unknown',
        error
      );
    }
  }

  try {
    await saveUserProfile(credential.user, name);
  } catch (cause) {
    const error = new Error(
      'Your account was created, but its profile could not be saved.',
      { cause }
    );
    error.code = 'pesatrack/profile-save-failed';
    throw error;
  }

  return credential.user;
}

export async function signInWithEmail(email, password) {
  const { auth, sdk } = await getAuthContext();
  const credential = await sdk.signInWithEmailAndPassword(auth, email, password);
  return credential.user;
}

export async function signInWithGoogle() {
  const { auth, sdk } = await getAuthContext();
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const credential = await sdk.signInWithPopup(auth, provider);
  await saveUserProfile(credential.user);
  return credential.user;
}

export async function signOut() {
  const { auth, sdk } = await getAuthContext();
  await sdk.signOut(auth);
}

export async function sendPasswordReset(email) {
  const { auth, sdk } = await getAuthContext();
  await sdk.sendPasswordResetEmail(auth, email);
}