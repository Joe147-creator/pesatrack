import { isFirebaseConfigured } from '../firebase/firebase-config.js';
import {
  observeAuthState,
  registerWithEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle
} from '../firebase/auth.js';
import { validateEmail, validatePassword } from '../utils/validation.js';
import { initializePasswordToggles } from './password-toggle.js';

const dashboardUrl = 'pages/dashboard.html';
const page = document.body.dataset.page;
const themeStorageKey = 'pesatrack_theme';
let authOperationInProgress = false;
let registrationNeedsManualContinue = false;

function setTheme(theme, dontSave = false) {
  const selectedTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = selectedTheme;

  const button = document.querySelector('[data-theme-toggle]');
  if (button) {
    const nextTheme = selectedTheme === 'dark' ? 'light' : 'dark';
    const compact = window.matchMedia('(max-width: 480px)').matches;
    const label = compact
      ? (nextTheme === 'dark' ? 'Dark' : 'Light')
      : `${nextTheme === 'dark' ? 'Dark' : 'Light'} mode`;
    button.textContent = label;
    button.setAttribute('aria-label', `Switch to ${nextTheme} mode`);
    button.title = `Switch to ${nextTheme} mode`;
  }

  if (!dontSave) {
    try {
      window.localStorage.setItem(themeStorageKey, selectedTheme);
    } catch (error) {
      console.warn('Theme preference could not be saved in this browser.', error);
    }
  }
}

function initializeTheme() {
  // Synchronously set theme from localStorage immediately to prevent white flash
  let savedTheme = 'light';
  try {
    savedTheme = window.localStorage.getItem(themeStorageKey) || 'light';
  } catch (error) {
    console.warn('Theme preference could not be read in this browser.', error);
  }
  setTheme(savedTheme, /* dontSave = */ true); // Already reading, don't save again

  // Toggle and persist the theme choice after user interaction
  // Mirrors the same contract as page-shell.js applyTheme()
  const themeToggle = document.querySelector('[data-theme-toggle]');
  if (themeToggle) {
    const toggleTheme = () => {
      const currentTheme = document.documentElement.dataset.theme;
      const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
      setTheme(nextTheme);
    };
    themeToggle.addEventListener('click', toggleTheme);
    window.addEventListener('resize', () => {
      const currentTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
      setTheme(currentTheme, true);
    });
  }
}

function showMessage(element, message, kind = 'error') {
  if (!element) {
    return;
  }

  element.textContent = message;
  element.dataset.kind = kind;
  element.hidden = false;
}

function clearMessage(element) {
  if (!element) {
    return;
  }

  element.textContent = '';
  element.hidden = true;
}

function logAuthError(context, error) {
  let current = error;
  for (let depth = 0; current && depth < 5; depth += 1, current = current.cause) {
    if (typeof current.code === 'string') {
      console.error(`${context} [${current.code}]`, error);
      return;
    }
  }

  console.error(`${context} [unknown]`, error);
}

function clearFieldErrors(form) {
  form.querySelectorAll('[data-error-for]').forEach((element) => {
    element.textContent = '';
  });
  form.querySelectorAll('[aria-invalid="true"]').forEach((element) => {
    element.removeAttribute('aria-invalid');
  });
}

function showFieldErrors(form, errors) {
  Object.entries(errors).forEach(([name, message]) => {
    const field = form.elements.namedItem(name);
    const errorElement = form.querySelector(`[data-error-for="${name}"]`);
    if (field && 'setAttribute' in field) {
      field.setAttribute('aria-invalid', 'true');
    }
    if (errorElement) {
      errorElement.textContent = message;
    }
  });
}

function setSubmitting(form, isSubmitting) {
  const button = form.querySelector('[type="submit"]');
  if (!button) {
    return;
  }

  if (isSubmitting) {
    button.dataset.originalText = button.textContent;
    button.textContent = 'Please wait…';
  } else {
    button.textContent = button.dataset.originalText || 'Continue';
  }

  button.disabled = isSubmitting || !isFirebaseConfigured();
}

function friendlyAuthMessage(error) {
  const messages = {
    'auth/cancelled-popup-request': 'A Google sign-in request is already in progress. Please try again in a moment.',
    'auth/email-already-in-use': 'An account already exists for this email. Try signing in.',
    'auth/invalid-api-key': 'Firebase rejected this app configuration. Check that the web app credentials match your Firebase project.',
    'auth/api-key-not-valid': 'Firebase rejected this app configuration. Check that the web app credentials match your Firebase project.',
    'auth/invalid-credential': 'The email or password is incorrect.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/network-request-failed': 'A network error interrupted sign-in. Check your connection and try again.',
    'auth/operation-not-allowed': 'Google sign-in is not enabled for this Firebase project yet.',
    'auth/popup-blocked': 'Your browser blocked the Google sign-in pop-up. Allow pop-ups for this site and try again.',
    'auth/popup-closed-by-user': 'The Google sign-in window was closed before sign-in finished.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'auth/unauthorized-domain': 'This site is not authorized for Google sign-in yet. Add its domain to Firebase Authentication authorized domains.',
    'auth/user-disabled': 'This account has been disabled. Contact support.',
    'auth/user-not-found': 'No account was found for this email.',
    'auth/wrong-password': 'The email or password is incorrect.',
    'permission-denied': 'Google sign-in worked, but your profile could not be saved. Check your Firestore rules and try again.',
    'pesatrack/firebase-not-configured': 'Firebase is not configured yet. Add your project credentials to get started.',
    'pesatrack/firebase-sdk-unavailable': 'Firebase could not be reached. Check your connection and try again.'
  };

  if (error?.code === 'auth/timeout' || error?.code === 'unavailable') {
    return 'A network error interrupted sign-in. Check your connection and try again.';
  }

  return messages[error?.code] || 'Something went wrong. Please try again.';
}

function initializeFirebaseNotice() {
  const notice = document.querySelector('[data-firebase-notice]');
  const form = document.querySelector('[data-auth-form]');

  if (isFirebaseConfigured()) {
    if (notice) {
      notice.hidden = true;
    }
    return;
  }

  showMessage(
    notice,
    'Firebase is not configured yet. Add your project credentials in js/firebase/firebase-config.js before using account features.',
    'warning'
  );

  if (form) {
    const submit = form.querySelector('[type="submit"]');
    if (submit) {
      submit.disabled = true;
    }
  }
}

function initializeAuthRedirects() {
  if (!isFirebaseConfigured()) {
    return;
  }

  observeAuthState((user) => {
    if (
      user
      && !authOperationInProgress
      && !registrationNeedsManualContinue
      && ['login', 'register', 'forgot-password'].includes(page)
    ) {
      window.location.replace(dashboardUrl);
    }
  }).catch((error) => {
    logAuthError('Unable to observe Firebase authentication state.', error);
    const notice = document.querySelector('[data-firebase-notice]');
    showMessage(notice, friendlyAuthMessage(error), 'warning');
  });
}

function validateForm(form) {
  const formData = new FormData(form);
  const emailResult = validateEmail(formData.get('email'));
  const errors = { ...emailResult.errors };
  const password = formData.get('password');

  if (page === 'register') {
    const passwordResult = validatePassword(password);
    Object.assign(errors, passwordResult.errors);
  } else if (page === 'login' && (typeof password !== 'string' || password.length === 0)) {
    errors.password = 'Enter your password.';
  }

  if (page === 'register') {
    const displayName = String(formData.get('displayName') || '').trim();
    if (!displayName) {
      errors.displayName = 'Enter your name.';
    }

    if (formData.get('confirmPassword') !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
  }

  return { formData, errors };
}

async function submitForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const message = form.querySelector('[data-form-message]');
  clearMessage(message);
  clearFieldErrors(form);

  const { formData, errors } = validateForm(form);
  if (Object.keys(errors).length > 0) {
    showFieldErrors(form, errors);
    showMessage(message, 'Please check the highlighted fields.');
    return;
  }

  if (!isFirebaseConfigured()) {
    showMessage(message, 'Firebase is not configured yet.');
    return;
  }

  setSubmitting(form, true);
  authOperationInProgress = true;

  try {
    const email = String(formData.get('email')).trim();
    if (page === 'register') {
      await registerWithEmail(
        email,
        String(formData.get('password')),
        String(formData.get('displayName')).trim()
      );
      window.location.assign(dashboardUrl);
    } else if (page === 'login') {
      await signInWithEmail(email, String(formData.get('password')));
      window.location.assign(dashboardUrl);
    } else {
      await sendPasswordReset(email);
      showMessage(
        message,
        'If an account exists for that email, a password reset link has been sent.',
        'success'
      );
      form.reset();
    }
  } catch (error) {
    logAuthError('Authentication action failed.', error);
    if (page === 'register' && error?.code === 'pesatrack/profile-save-failed') {
      registrationNeedsManualContinue = true;
      showMessage(
        message,
        'Your account was created, but its profile could not be saved. You can continue to your dashboard and try again later.',
        'warning'
      );
      const dashboardLink = document.createElement('a');
      dashboardLink.href = dashboardUrl;
      dashboardLink.textContent = 'Continue to dashboard';
      message.append(document.createElement('br'), dashboardLink);
      return;
    }
    showMessage(
      message,
      error?.code ? friendlyAuthMessage(error) : error.message || 'Something went wrong. Please try again.'
    );
  } finally {
    setSubmitting(form, false);
    authOperationInProgress = false;
    if (registrationNeedsManualContinue) {
      form.querySelector('[type="submit"]').disabled = true;
    }
  }
}

function initializeGoogleSignIn() {
  document.querySelectorAll('[data-google-sign-in]').forEach((button) => {
    button.addEventListener('click', async () => {
      const message = document.querySelector('[data-form-message]');
      clearMessage(message);
      authOperationInProgress = true;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');

      try {
        await signInWithGoogle();
        window.location.assign(dashboardUrl);
      } catch (error) {
        logAuthError('Google sign-in failed.', error);
        showMessage(message, friendlyAuthMessage(error));
      } finally {
        authOperationInProgress = false;
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  });
}

initializeTheme();
initializeFirebaseNotice();
initializeAuthRedirects();
initializePasswordToggles();
initializeGoogleSignIn();
document.querySelector('[data-auth-form]')?.addEventListener('submit', submitForm);