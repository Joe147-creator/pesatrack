import { signOut } from '../firebase/auth.js';
import { isFirebaseConfigured } from '../firebase/firebase-config.js';
import { getUserSettingsAndProfile } from '../services/preferences-service.js';
import { initAdSlots } from './ad-loader.js';
import { saveDisplayPreferences } from '../utils/display-preferences.js';
import {
  cacheUserProfile,
  getProfileCacheKey,
  readCachedUserProfile
} from '../utils/profile-cache.js';

const themeKey = 'pesatrack_theme';
const sidebarKey = 'pesatrack_sidebar';
const profileChannelName = 'pesatrack-profile-updates';
const adsEnabled = false; // Flip to true only after ad-network approval + script load
let profileChannel = null;
let profileSyncInitialized = false;
let activeProfileUserId = '';
let activeProfileUser = null;
let setUserRequestId = 0;

const navigation = [
  { id: 'dashboard', label: 'Dashboard', href: 'dashboard.html', icon: '▦' },
  { id: 'income', label: 'Income', href: 'income.html', icon: '+' },
  { id: 'expenses', label: 'Expenses', href: 'expenses.html', icon: '−' },
  { id: 'transactions', label: 'Transactions', href: 'transactions.html', icon: '≡' },
  { id: 'analytics', label: 'Analytics', href: 'analytics.html', icon: '▤' },
  { id: 'calendar', label: 'Calendar', href: 'calendar.html', icon: '▦' },
  { id: 'recurring', label: 'Recurring', href: 'recurring.html', icon: '↻' },
  { id: 'budgets', label: 'Budgets', href: 'budgets.html', icon: '◷' },
  { id: 'savings', label: 'Savings', href: 'savings.html', icon: '◎' },
  { id: 'challenges', label: 'Challenges', href: 'challenges.html', icon: '◇' },
  { id: 'notifications', label: 'Notifications', href: 'notifications.html', icon: '♧' },
  { id: 'settings', label: 'Settings', href: 'settings.html', icon: '⚙' }
];

function renderShell(mount, activePage) {
  const hasStaticShell =
    Boolean(mount.querySelector('.sidebar')) && Boolean(mount.querySelector('.app-header'));

  if (!hasStaticShell) {
    const links = navigation.map(({ id, label, href, icon }) => (
      `<a class="sidebar__link" href="${href}"${id === activePage ? ' aria-current="page"' : ''}>`
        + `<span class="sidebar__link-icon" aria-hidden="true">${icon}</span>`
        + `<span class="sidebar__link-label">${label}</span></a>`
    )).join('');

    mount.classList.add('app-shell');
    mount.insertAdjacentHTML('afterbegin', `
      <aside class="sidebar" id="app-sidebar" aria-label="Main navigation">
        <a class="sidebar__brand" href="dashboard.html" aria-label="PesaTrack dashboard">
          <span class="sidebar__brand-mark" aria-hidden="true">P</span>
          <span class="sidebar__brand-name">PesaTrack</span>
        </a>
        <nav class="sidebar__nav">${links}</nav>
        <div class="sidebar__footer">
          <div class="sidebar__profile">
            <span class="user-avatar" aria-hidden="true">
              <img data-user-avatar-image alt="" hidden>
              <span data-user-avatar-fallback>P</span>
            </span>
            <span class="sidebar__profile-details">
              <span class="sidebar__profile-name" data-sidebar-user-name></span>
              <span class="sidebar__profile-email" data-sidebar-user-email></span>
            </span>
          </div>
          <button class="sidebar__link" type="button" data-sign-out>
            <span class="sidebar__link-icon" aria-hidden="true">↪</span>
            <span class="sidebar__link-label">Sign out</span>
          </button>
        </div>
      </aside>
      <button class="sidebar-backdrop" type="button" data-sidebar-backdrop aria-label="Close navigation"></button>
      <div class="app-main">
        <header class="app-header">
          <div class="cluster">
            <button class="icon-button icon-button--menu" type="button" data-sidebar-toggle aria-controls="app-sidebar" aria-expanded="false" aria-label="Open navigation">☰</button>
            <span class="app-header__user">
              <span class="user-avatar" aria-hidden="true">
                <img data-user-avatar-image alt="" hidden>
                <span data-user-avatar-fallback>P</span>
              </span>
              <span class="app-header__greeting" data-user-name></span>
            </span>
          </div>
          <div class="app-header__actions">
            <button class="icon-button" type="button" data-sidebar-collapse aria-label="Collapse navigation" title="Collapse navigation">⇤</button>
            <button class="button button--secondary" type="button" data-theme-toggle>Dark mode</button>
          </div>
        </header>
      </div>
    `);
  }

  const content =
    mount.querySelector('[data-page-content]') || document.querySelector('[data-page-content]');
  const main = mount.querySelector('.app-main') || document.querySelector('.app-main');
  if (content && main && content.parentElement !== main) {
    const oldParent = content.parentElement;
    main.append(content);
    // Remove an empty, redundant .app-main wrapper left behind after the move.
    // A leftover empty .app-main with min-height: 100dvh pushes page content
    // below the viewport, causing the "blink then vanish" symptom.
    if (
      oldParent &&
      oldParent !== main &&
      oldParent.classList.contains('app-main') &&
      oldParent.children.length === 0
    ) {
      oldParent.remove();
    }
  }
  if (content && !content.querySelector('.page-context')) {
    addPageContext(content, activePage);
  }
}

function addPageContext(content, activePage) {
  const heading = content.querySelector('.page-heading');
  if (!heading) {
    return;
  }

  const label = navigation.find(({ id }) => id === activePage)?.label || activePage;
  const context = document.createElement('div');
  context.className = `page-context${activePage === 'dashboard' ? ' page-context--dashboard' : ''}`;

  if (activePage === 'dashboard') {
    const indicator = document.createElement('span');
    indicator.className = 'page-context__indicator';
    indicator.textContent = 'Main dashboard';
    context.append(indicator);
  } else {
    const breadcrumb = document.createElement('nav');
    breadcrumb.className = 'page-context__breadcrumb';
    breadcrumb.setAttribute('aria-label', 'Breadcrumb');

    const dashboard = document.createElement('a');
    dashboard.href = 'dashboard.html';
    dashboard.textContent = 'Dashboard';
    const separator = document.createElement('span');
    separator.setAttribute('aria-hidden', 'true');
    separator.textContent = '/';
    const currentPage = document.createElement('span');
    currentPage.setAttribute('aria-current', 'page');
    currentPage.textContent = label;
    breadcrumb.append(dashboard, separator, currentPage);

    const backLink = document.createElement('a');
    backLink.className = 'button page-context__back';
    backLink.href = 'dashboard.html';
    backLink.textContent = '← Back to Dashboard';
    context.append(breadcrumb, backLink);
  }

  heading.before(context);
}

export function applyAdPlanGating(plan = 'free') {
  const slots = document.querySelectorAll('[data-ad-slot]');
  if (!slots.length) {
    return;
  }
  const active = adsEnabled && plan === 'free';
  slots.forEach((slot) => {
    slot.hidden = !active;
    slot.setAttribute('aria-hidden', String(!active));
    slot.dataset.adState = active ? 'reserved' : 'hidden';
  });
}

function readSavedTheme() {
  try {
    const saved = window.localStorage.getItem(themeKey);
    return saved === 'dark' || saved === 'light' ? saved : null;
  } catch (error) {
    console.warn('Theme preference could not be read.', error);
    return null;
  }
}

function readSavedSidebarState() {
  try {
    return window.localStorage.getItem(sidebarKey) === 'collapsed';
  } catch (error) {
    return false;
  }
}

function saveSidebarState(collapsed) {
  try {
    window.localStorage.setItem(sidebarKey, collapsed ? 'collapsed' : 'expanded');
  } catch (error) {
    console.warn('Sidebar state could not be saved.', error);
  }
}

function applyTheme(theme) {
  const selected = theme === 'dark' ? 'dark' : 'light';
  if (document.documentElement.dataset.theme !== selected) {
    document.documentElement.dataset.theme = selected;
  }

  const button = document.querySelector('[data-theme-toggle]');
  if (button) {
    const next = selected === 'dark' ? 'light' : 'dark';
    const label = `${next === 'dark' ? 'Dark' : 'Light'} mode`;
    const ariaLabel = `Switch to ${next} mode`;
    if (button.textContent !== label) {
      button.textContent = label;
    }
    if (button.getAttribute('aria-label') !== ariaLabel) {
      button.setAttribute('aria-label', ariaLabel);
    }
  }

  try {
    if (window.localStorage.getItem(themeKey) !== selected) {
      window.localStorage.setItem(themeKey, selected);
    }
  } catch (error) {
    console.warn('Theme preference could not be saved.', error);
  }
}

export function applyUserTheme(theme) {
  if (theme === 'dark' || theme === 'light') {
    applyTheme(theme);
    return;
  }
  const localTheme = readSavedTheme();
  if (localTheme) {
    applyTheme(localTheme);
  }
}

export function updateUserProfileDisplay(user, photoSource = undefined) {
  const displayName = user?.displayName || user?.email || 'Welcome';
  const fallback = displayName.trim().charAt(0).toUpperCase() || 'P';
  const photoURL = photoSource === undefined ? user?.photoURL || '' : photoSource || '';

  const headerName = document.querySelector('[data-user-name]');
  const sidebarName = document.querySelector('[data-sidebar-user-name]');
  const sidebarEmail = document.querySelector('[data-sidebar-user-email]');
  if (headerName) headerName.textContent = displayName;
  if (sidebarName) sidebarName.textContent = displayName;
  if (sidebarEmail) sidebarEmail.textContent = user?.email || '';

  document.querySelectorAll('[data-user-avatar-image]').forEach((image) => {
    const placeholder = image.parentElement?.querySelector('[data-user-avatar-fallback]');
    if (placeholder) {
      placeholder.textContent = fallback;
    }
    image.onerror = () => {
      if (image.getAttribute('src') !== photoURL) {
        return;
      }
      image.hidden = true;
      if (placeholder) placeholder.hidden = false;
    };
    image.onload = () => {
      if (image.getAttribute('src') !== photoURL) {
        return;
      }
      image.hidden = false;
      if (placeholder) placeholder.hidden = true;
    };

    if (photoURL) {
      image.src = photoURL;
    } else {
      image.removeAttribute('src');
      image.hidden = true;
      if (placeholder) placeholder.hidden = false;
    }
  });
}

function applyCachedProfile(profile) {
  if (!activeProfileUser) {
    return;
  }
  activeProfileUser = {
    ...activeProfileUser,
    displayName: profile.displayName || activeProfileUser.displayName,
    email: profile.email || activeProfileUser.email
  };
  const photoSource = profile.photoOverride
    ? profile.photoSource
    : activeProfileUser.photoURL || profile.photoSource || undefined;
  updateUserProfileDisplay(activeProfileUser, photoSource);
}

function initializeProfileSync() {
  if (profileSyncInitialized) {
    return;
  }
  profileSyncInitialized = true;
  if (typeof BroadcastChannel === 'function') {
    try {
      profileChannel = new BroadcastChannel(profileChannelName);
    } catch (error) {
      console.warn('Live profile updates are unavailable in this browser.', error);
    }
  }
  profileChannel?.addEventListener('message', ({ data }) => {
    if (!data || data.uid !== activeProfileUserId || typeof data.uid !== 'string') {
      return;
    }
    const profile = {
      displayName: typeof data.displayName === 'string' ? data.displayName : '',
      email: typeof data.email === 'string' ? data.email : '',
      photoSource: typeof data.photoSource === 'string' ? data.photoSource : '',
      photoOverride: data.photoOverride === true
    };
    cacheUserProfile(data.uid, profile);
    applyCachedProfile(profile);
  });
  window.addEventListener('storage', (event) => {
    if (!activeProfileUserId || event.key !== getProfileCacheKey(activeProfileUserId)) {
      return;
    }
    const cached = readCachedUserProfile(activeProfileUserId);
    if (cached) {
      applyCachedProfile(cached);
    }
  });
}

export function publishUserProfileUpdate(user, photoSource, photoOverride = false) {
  if (!user?.uid) {
    return;
  }
  const profile = {
    displayName: user.displayName || '',
    email: user.email || '',
    photoSource: typeof photoSource === 'string' ? photoSource : '',
    photoOverride: photoOverride === true
  };
  cacheUserProfile(user.uid, profile);
  updateUserProfileDisplay(user, photoSource);
  if (!profileChannel) {
    return;
  }
  try {
    profileChannel.postMessage({
      uid: user.uid,
      ...profile
    });
  } catch (error) {
    console.warn('Profile update broadcast failed.', error);
  }
}

export function initializePageShell(activePage) {
  const mount = document.querySelector('[data-app-shell]');
  if (!mount) {
    throw new Error('The application shell mount is missing.');
  }

  renderShell(mount, activePage);
  applyAdPlanGating('free');
  initAdSlots({ plan: 'free' });
  initializeProfileSync();

  const savedTheme = readSavedTheme() || document.documentElement.dataset.theme || 'light';
  applyTheme(savedTheme);

  const themeToggle = document.querySelector('[data-theme-toggle]');
  themeToggle?.addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  const sidebar = document.querySelector('.sidebar');
  const toggle = document.querySelector('[data-sidebar-toggle]');
  const backdrop = document.querySelector('[data-sidebar-backdrop]');
  const collapseButton = document.querySelector('[data-sidebar-collapse]');
  const signOutButton = document.querySelector('[data-sign-out]');

  if (readSavedSidebarState()) {
    document.body.classList.add('sidebar-collapsed');
  }

  if (signOutButton) {
    signOutButton.disabled = !isFirebaseConfigured();
  }

  const setDrawerOpen = (open) => {
    sidebar?.classList.toggle('is-open', open);
    backdrop?.classList.toggle('is-visible', open);
    toggle?.setAttribute('aria-expanded', String(open));
    toggle?.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  };

  const toggleCollapse = () => {
    const collapsed = document.body.classList.toggle('sidebar-collapsed');
    saveSidebarState(collapsed);
  };

  toggle?.addEventListener('click', () => {
    if (window.matchMedia('(max-width: 767px)').matches) {
      setDrawerOpen(!sidebar?.classList.contains('is-open'));
      return;
    }
    toggleCollapse();
  });

  backdrop?.addEventListener('click', () => setDrawerOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setDrawerOpen(false);
    }
  });
  collapseButton?.addEventListener('click', toggleCollapse);

  // Hover prefetch: start loading the next page when a sidebar link is hovered.
  // Keeps at most one <link rel="prefetch"> in the document (no duplicates).
  function prefetchPage(href) {
    if (!href) {
      return;
    }
    const existingLinks = Array.from(document.head.querySelectorAll('link[rel="prefetch"]'));
    if (existingLinks.some((link) => link.getAttribute('href') === href)) {
      return;
    }
    existingLinks.forEach((link) => link.remove());
    const prefetchLink = document.createElement('link');
    prefetchLink.rel = 'prefetch';
    prefetchLink.href = href;
    document.head.appendChild(prefetchLink);
  }

  document.querySelectorAll('.sidebar__link[href]').forEach((anchor) => {
    anchor.addEventListener('mouseenter', () => {
      prefetchPage(anchor.getAttribute('href'));
    });
  });

  signOutButton?.addEventListener('click', async () => {
    signOutButton.disabled = true;
    try {
      await signOut();
      window.location.replace('../login.html');
    } catch (error) {
      console.error('Unable to sign out.', error);
      const notice = document.querySelector('[data-page-message]');
      if (notice) {
        notice.hidden = false;
        notice.dataset.kind = 'error';
        notice.textContent = 'Could not sign out. Please try again.';
      }
      signOutButton.disabled = false;
    }
  });

  return {
    async setUser(user) {
      const requestId = ++setUserRequestId;
      activeProfileUserId = user.uid;
      activeProfileUser = {
        uid: user.uid,
        displayName: user.displayName || '',
        email: user.email || '',
        photoURL: user.photoURL || null
      };
      const cachedProfile = readCachedUserProfile(user.uid);
      if (cachedProfile) {
        applyCachedProfile(cachedProfile);
      } else {
        updateUserProfileDisplay(user);
      }
      try {
        const {
          preferences,
          displayName,
          profilePhotoData,
          photoURL,
          hasProfilePhotoOverride
        } = await getUserSettingsAndProfile(user.uid);
        if (requestId !== setUserRequestId || activeProfileUserId !== user.uid) {
          return preferences;
        }
        activeProfileUser = {
          uid: user.uid,
          displayName: displayName || user.displayName || '',
          email: user.email || '',
          photoURL: user.photoURL || null
        };
        const photoSource = hasProfilePhotoOverride
          ? profilePhotoData || photoURL
          : user.photoURL || '';
        cacheUserProfile(user.uid, {
          displayName: activeProfileUser.displayName,
          email: user.email || '',
          photoSource,
          photoOverride: hasProfilePhotoOverride
        });
        updateUserProfileDisplay(
          activeProfileUser,
          hasProfilePhotoOverride ? photoSource : undefined
        );
        saveDisplayPreferences(preferences);
        applyAdPlanGating(preferences?.plan || 'free');
        initAdSlots({ plan: preferences?.plan || 'free' });

        const currentTheme = readSavedTheme();
        const prefTheme = preferences?.theme;
        if (prefTheme === 'dark' || prefTheme === 'light') {
          if (currentTheme === 'dark' && prefTheme === 'light' && !preferences?.hasExplicitTheme) {
            applyTheme('dark');
          } else {
            applyTheme(prefTheme);
          }
        } else if (currentTheme) {
          applyTheme(currentTheme);
        }

        return preferences;
      } catch (error) {
        if (requestId !== setUserRequestId) {
          return null;
        }
        console.error('Unable to load account preferences.', error);
        const notice = document.querySelector('[data-page-message]');
        if (notice) {
          notice.hidden = false;
          notice.dataset.kind = 'warning';
          notice.textContent = 'Your account preferences could not be loaded. Current device defaults are in use.';
        }
        return null;
      }
    }
  };
}