import { signOut } from '../firebase/auth.js';
import { initializePasswordToggles } from './password-toggle.js';
import { applyUserTheme, publishUserProfileUpdate } from './page-shell.js';
import { initializeProfilePhotoPicker } from './profile-photo-picker.js';
import { getUserSettingsAndProfile, saveUserPreferences } from '../services/preferences-service.js';
import {
  updateAccountProfile,
  changeAccountPassword
} from '../services/account-service.js';
import { seedTanzanianDemoData } from '../services/demo-seeder.js';
import { saveDisplayPreferences } from '../utils/display-preferences.js';
import { readCachedUserProfile } from '../utils/profile-cache.js';
import {
  initializeAuthenticatedPage,
  renderFormErrors,
  showFormMessage,
  showPageNotice
} from './phase4-page.js';

const profileForm = document.querySelector('[data-profile-form]');
const preferencesForm = document.querySelector('[data-preferences-form]');
const passwordForm = document.querySelector('[data-password-form]');
const profilePhotoPicker = initializeProfilePhotoPicker(profileForm);
const displayNameInput = profileForm.elements.namedItem('displayName');
let userId = '';
let currentUser = null;
let preferencesLoaded = false;
let savedProfileDisplayName = '';
let savedProfilePhotoData = '';
let savedProfilePhotoURL = '';
let savedProfilePhotoOverride = false;

initializePasswordToggles();

function renderProfile(user) {
  const displayName = savedProfileDisplayName || user.displayName || '';
  displayNameInput.value = displayName;
  document.querySelector('[data-profile-email]').textContent = user.email || '';
  profilePhotoPicker.setCurrentPhoto(
    getProfilePhotoSource(user),
    displayName || user.email
  );
}

function getProfilePhotoSource(user) {
  if (savedProfilePhotoData) {
    return savedProfilePhotoData;
  }
  if (savedProfilePhotoURL) {
    return savedProfilePhotoURL;
  }
  return savedProfilePhotoOverride ? null : user?.photoURL || null;
}

function profileNameErrors() {
  const name = displayNameInput.value.trim();
  if (!name) {
    return { displayName: 'Enter a profile name.' };
  }
  if (name.length > 100) {
    return { displayName: 'Use 100 characters or fewer.' };
  }
  return {};
}

function updateProfileNameError() {
  const errors = profileNameErrors();
  const error = profileForm.querySelector('[data-error-for="displayName"]');
  if (errors.displayName) {
    displayNameInput.setAttribute('aria-invalid', 'true');
    error.textContent = errors.displayName;
  } else {
    displayNameInput.removeAttribute('aria-invalid');
    error.textContent = '';
  }
  return errors;
}

function profileSaveErrorMessage(error) {
  if (error instanceof TypeError) {
    return error.message;
  }
  if (error?.code === 'permission-denied' || error?.code === 'pesatrack/owner-mismatch') {
    return 'Your profile could not be saved because account access was denied.';
  }
  if (
    error?.code === 'unavailable'
    || error?.code === 'auth/network-request-failed'
    || error?.code === 'pesatrack/firebase-sdk-unavailable'
  ) {
    return 'A connection problem prevented saving. Check your connection and try again.';
  }
  if (error?.code === 'unauthenticated' || error?.code === 'pesatrack/auth-required') {
    return 'Your session has expired. Sign in again before saving your profile.';
  }
  return 'Your profile could not be saved. Please try again.';
}

displayNameInput.addEventListener('blur', () => {
  updateProfileNameError();
});
displayNameInput.addEventListener('input', () => {
  if (displayNameInput.getAttribute('aria-invalid') === 'true') {
    updateProfileNameError();
  }
});

async function loadPreferences() {
  const {
    preferences,
    displayName,
    profilePhotoData,
    photoURL,
    hasProfilePhotoOverride
  } = await getUserSettingsAndProfile(userId);
  preferencesForm.elements.namedItem('currency').value = preferences.currency;
  preferencesForm.elements.namedItem('dateFormat').value = preferences.dateFormat;
  preferencesForm.elements.namedItem('theme').value = preferences.theme;
  preferencesForm.elements.namedItem('notificationsEnabled').checked = preferences.notificationsEnabled;
  savedProfileDisplayName = displayName;
  savedProfilePhotoData = profilePhotoData;
  savedProfilePhotoURL = photoURL;
  savedProfilePhotoOverride = hasProfilePhotoOverride;
  currentUser = {
    ...currentUser,
    displayName: displayName || currentUser.displayName || ''
  };
  renderProfile(currentUser);
  preferencesLoaded = true;
}

profileForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const displayName = displayNameInput.value.trim();
  const errors = profileNameErrors();
  renderFormErrors(profileForm, errors);
  if (Object.keys(errors).length) {
    showFormMessage(profileForm, 'Please correct the highlighted fields.');
    return;
  }
  const submit = profileForm.querySelector('[type="submit"]');
  const removeButton = profileForm.querySelector('[data-profile-photo-remove]');
  const controls = Array.from(
    profileForm.querySelectorAll('input, button:not([data-profile-photo-remove])')
  ).map((control) => ({ control, disabled: control.disabled }));
  controls.forEach(({ control }) => {
    control.disabled = true;
  });
  if (removeButton) {
    removeButton.disabled = true;
  }
  const submitLabel = submit.textContent;
  submit.textContent = 'Saving…';
  profileForm.setAttribute('aria-busy', 'true');
  showFormMessage(profileForm, 'Saving your profile…', 'info');
  let profileSaved = false;
  try {
    const selection = await profilePhotoPicker.getSelection();
    const profileUpdate = { displayName };
    if (selection.remove) {
      profileUpdate.photoURL = '';
      profileUpdate.profilePhotoData = null;
    } else if (selection.photoData) {
      profileUpdate.profilePhotoData = selection.photoData;
    }
    const updatedUser = await updateAccountProfile(profileUpdate);
    currentUser = {
      uid: updatedUser.uid,
      displayName,
      email: updatedUser.email || '',
      photoURL: selection.remove ? null : updatedUser.photoURL || null
    };
    savedProfileDisplayName = displayName;
    if (selection.remove) {
      savedProfilePhotoData = '';
      savedProfilePhotoURL = '';
      savedProfilePhotoOverride = true;
    } else if (selection.photoData) {
      savedProfilePhotoData = selection.photoData;
      savedProfilePhotoOverride = true;
    }
    const photoSource = getProfilePhotoSource(currentUser);
    profilePhotoPicker.resetSelection(photoSource, displayName || currentUser.email);
    renderProfile(currentUser);
    publishUserProfileUpdate(currentUser, photoSource, savedProfilePhotoOverride);
    profileSaved = true;
    showFormMessage(profileForm, 'Profile saved.', 'success');
  } catch (error) {
    console.error('Unable to update profile.', error?.code || 'unknown', error);
    showFormMessage(profileForm, profileSaveErrorMessage(error));
  } finally {
    controls.forEach(({ control, disabled }) => {
      control.disabled = disabled;
    });
    if (!profileSaved) {
      profilePhotoPicker.refreshRemoveButton();
    }
    submit.textContent = submitLabel;
    profileForm.setAttribute('aria-busy', 'false');
  }
});

preferencesForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!preferencesLoaded) {
    showFormMessage(preferencesForm, 'Account preferences have not loaded. Please try again.');
    return;
  }
  const data = new FormData(preferencesForm);
  const preferences = {
    currency: String(data.get('currency') || 'TZS'),
    dateFormat: String(data.get('dateFormat') || 'tz'),
    theme: String(data.get('theme') || 'light'),
    notificationsEnabled: data.get('notificationsEnabled') === 'on'
  };
  const submit = preferencesForm.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    const saved = await saveUserPreferences(userId, preferences);
    saveDisplayPreferences(saved);
    applyUserTheme(saved.theme);
    showFormMessage(preferencesForm, 'Preferences saved.', 'success');
  } catch (error) {
    console.error('Unable to save preferences.', error);
    showFormMessage(preferencesForm, 'Preferences could not be saved. Check your connection and try again.');
  } finally {
    submit.disabled = false;
  }
});

passwordForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(passwordForm);
  const currentPassword = String(data.get('currentPassword') || '');
  const newPassword = String(data.get('newPassword') || '');
  if (!currentPassword || newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
    showFormMessage(passwordForm, 'Enter your current password and a new password with at least 8 characters, including a letter and a number.');
    return;
  }
  const submit = passwordForm.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    await changeAccountPassword(currentPassword, newPassword);
    passwordForm.reset();
    showFormMessage(passwordForm, 'Password updated.', 'success');
  } catch (error) {
    console.error('Unable to update password.', error);
    const message = error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential'
      ? 'The current password is incorrect.'
      : error.message || 'The password could not be updated.';
    showFormMessage(passwordForm, message);
  } finally {
    submit.disabled = false;
  }
});

document.querySelector('[data-seed-demo]').addEventListener('click', async (event) => {
  const shouldSeed = await confirm({
    title: 'Seed demo data?',
    text: 'Add the separate PesaTrack classroom demo dataset under demoData? It will not be included in your real transactions or reports.',
    kind: 'primary',
    confirmText: 'Seed',
    cancelText: 'Cancel'
});
if (!shouldSeed) {
    return;
}
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const result = await seedTanzanianDemoData(userId);
    showPageNotice(
      result.created ? `Separate demo dataset added at ${result.path}.` : 'The separate demo dataset already exists; no data was changed.',
      result.created ? 'success' : 'warning'
    );
  } catch (error) {
    console.error('Unable to seed the separate demo dataset.', error);
    showPageNotice(error.message || 'The demo dataset could not be added.');
  } finally {
    button.disabled = false;
  }
});

document.querySelector('[data-settings-sign-out]').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await signOut();
    window.location.replace('../login.html');
  } catch (error) {
    console.error('Unable to sign out from settings.', error);
    showPageNotice('Could not sign out. Please try again.');
    button.disabled = false;
  }
});

initializeAuthenticatedPage(
  'settings',
  async (user) => {
    userId = user.uid;
    currentUser = {
      uid: user.uid,
      displayName: user.displayName || '',
      email: user.email || '',
      photoURL: user.photoURL || null
    };
    preferencesLoaded = false;
    const cachedProfile = readCachedUserProfile(user.uid);
    if (cachedProfile) {
      savedProfileDisplayName = cachedProfile.displayName;
      savedProfilePhotoData = cachedProfile.photoSource.startsWith('data:image/jpeg;base64,')
        ? cachedProfile.photoSource
        : '';
      savedProfilePhotoURL = cachedProfile.photoSource.startsWith('https://')
        ? cachedProfile.photoSource
        : '';
      savedProfilePhotoOverride = cachedProfile.photoOverride;
      currentUser = {
        ...currentUser,
        displayName: cachedProfile.displayName || user.displayName || ''
      };
    }
    renderProfile(currentUser);
    await loadPreferences();
    if (!user.email) {
      passwordForm.querySelector('[type="submit"]').disabled = true;
      passwordForm.querySelector('.field__hint').textContent = 'Password changes are unavailable for this sign-in provider.';
    }
  },
  'Firebase is not configured. Account settings need a connected account.'
);
