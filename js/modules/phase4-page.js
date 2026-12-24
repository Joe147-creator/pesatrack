import { isFirebaseConfigured } from '../firebase/firebase-config.js';
import { observeAuthState } from '../firebase/auth.js';
import { initializePageShell } from './page-shell.js';

export function showPageNotice(message, kind = 'error') {
  const notice = document.querySelector('[data-page-message]');
  if (!notice) {
    return;
  }
  notice.textContent = message;
  notice.dataset.kind = kind;
  notice.hidden = false;
}

export function showFirebaseUnavailable(message) {
  const notice = document.querySelector('[data-firebase-notice]');
  if (notice) {
    notice.textContent = message;
    notice.hidden = false;
  }
}

export function initializeAuthenticatedPage(activePage, onUser, missingConfigMessage) {
  const pageShell = initializePageShell(activePage);
  const cleanups = new Set();
  let activeUid = '';

  const addCleanup = (cleanup) => {
    if (typeof cleanup === 'function') {
      cleanups.add(cleanup);
    }
    return cleanup;
  };
  const clearCleanups = () => {
    cleanups.forEach((cleanup) => {
      try {
        cleanup();
      } catch (error) {
        console.error('Cleanup callback failed.', error);
      }
    });
    cleanups.clear();
  };

  if (!isFirebaseConfigured()) {
    showFirebaseUnavailable(missingConfigMessage);
    document.querySelectorAll(
      'form button[type="submit"], [data-open-recurring], [data-open-challenge], [data-mark-all-read], [data-seed-demo], [data-settings-sign-out]'
    ).forEach((control) => {
      control.disabled = true;
    });
    return { pageShell, addCleanup, configured: false };
  }

  observeAuthState(
    async (user) => {
      if (!user) {
        activeUid = '';
        clearCleanups();
        window.location.replace('../login.html');
        return;
      }
      if (user.uid === activeUid) {
        return;
      }

      clearCleanups();
      const pendingUid = user.uid;
      try {
        await pageShell.setUser(user);
        await onUser(user, addCleanup);
        activeUid = pendingUid;
      } catch (error) {
        activeUid = '';
        clearCleanups();
        console.error(`Unable to initialize the ${activePage} page.`, error);
        showPageNotice('Could not load this page. Check your connection and Firebase access.');
      }
    },
    (error) => {
      activeUid = '';
      console.error('Unable to verify the current user.', error);
      showPageNotice('Could not verify your account. Please sign in again.');
    }
  ).then((unsubscribe) => {
    if (typeof unsubscribe === 'function') {
      addCleanup(unsubscribe);
    }
  });

  window.addEventListener('pagehide', clearCleanups, { once: true });
  return { pageShell, addCleanup, configured: true };
}

export function createElement(tag, className = '', text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

export function addOptions(select, values, placeholder) {
  select.replaceChildren();
  if (placeholder !== undefined) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = placeholder;
    select.append(option);
  }
  values.forEach((value) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    select.append(option);
  });
}

export function showFormMessage(form, message, kind = 'error') {
  const notice = form.querySelector('[data-form-message]');
  if (!notice) {
    return;
  }
  notice.textContent = message;
  notice.dataset.kind = kind;
  notice.hidden = false;
}

export function clearFormErrors(form) {
  form.querySelectorAll('[data-error-for]').forEach((item) => {
    item.textContent = '';
  });
  form.querySelectorAll('[aria-invalid="true"]').forEach((item) => {
    item.removeAttribute('aria-invalid');
  });
  const notice = form.querySelector('[data-form-message]');
  if (notice) {
    notice.hidden = true;
    notice.textContent = '';
  }
}

export function renderFormErrors(form, errors = {}) {
  clearFormErrors(form);
  Object.entries(errors).forEach(([name, message]) => {
    const field = form.elements.namedItem(name);
    const error = form.querySelector(`[data-error-for="${name}"]`);
    if (field && 'setAttribute' in field) {
      field.setAttribute('aria-invalid', 'true');
    }
    if (error) {
      error.textContent = message;
    }
  });
}