// Replace these placeholders with the values from your Firebase project.
// Keep this file free of private service-account credentials.
export const firebaseConfig = Object.freeze({
  apiKey: "AIzaSyAAE9NoH5k7J-XBSm2vBOQKyCoAFDiXnPQ",
  authDomain:"pesatrack-f071d.firebaseapp.com",
  projectId: "pesatrack-f071d",
  storageBucket: "pesatrack-f071d.firebasestorage.app",
  messagingSenderId: "994521702524",
  appId:  "1:994521702524:web:91bf4a6ed92d2da1afe9f9",
});

export function isFirebaseConfigured(config = firebaseConfig) {
  if (config === null || typeof config !== 'object') {
    return false;
  }

  const requiredValues = [
    config.apiKey,
    config.authDomain,
    config.projectId,
    config.messagingSenderId,
    config.appId
  ];

  return requiredValues.every((value) => (
    typeof value === 'string'
    && value.length > 0
    && !value.startsWith('YOUR_')
  ));
}
