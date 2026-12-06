import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';

const FIREBASE_VERSION = '11.10.0';
let appPromise;

export async function getFirebaseApp() {
  if (!isFirebaseConfigured()) {
    return null;
  }

  if (!appPromise) {
    appPromise = import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`)
      .then(({ getApps, initializeApp }) => (
        getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig)
      ))
      .catch((cause) => {
        appPromise = undefined;
        const error = new Error(
          'Unable to load Firebase. Check your internet connection and Firebase setup.'
        );
        error.code = 'pesatrack/firebase-sdk-unavailable';
        error.cause = cause;
        throw error;
      });
  }

  return appPromise;
}
