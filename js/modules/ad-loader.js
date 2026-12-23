// js/modules/ad-loader.js
export const ADS_CONFIG = {
  enabled: false, // Flip to true only after AdSense approval
  clientId: '', // e.g., 'ca-pub-XXXXXXXXXXXXXXXX'
  slots: {
    banner: '', // AdSense Display ad unit slot ID
    native: '', // AdSense In-article / In-feed ad unit slot ID
  },
};

const BLOCKED_PATHS = ['/login.html', '/signup.html', '/reset-password.html'];

function isBlockedRoute() {
  const path = window.location.pathname.toLowerCase();
  return BLOCKED_PATHS.some((route) => path.endsWith(route));
}

function hasBlockingUi() {
  if (document.querySelector('dialog[open]')) return true;
  const hasData = Boolean(
    document.querySelector('.goal-grid .card, .stat-card, table tbody tr')
  );
  const visibleEmpty = Array.from(document.querySelectorAll('.empty-state')).some(
    (el) => !el.hidden
  );
  return !hasData && visibleEmpty;
}

function loadAdSenseOnce(clientId) {
  if (!clientId || document.querySelector('script[data-adsense-script]')) return;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  script.dataset.adsenseScript = 'true';
  document.head.appendChild(script);
}

export function initAdSlots({ plan = 'free' } = {}) {
  const slots = Array.from(document.querySelectorAll('[data-ad-slot]'));
  if (!slots.length) return;

  const allowed =
    ADS_CONFIG.enabled &&
    plan === 'free' &&
    !isBlockedRoute() &&
    !hasBlockingUi();

  if (!allowed) {
    slots.forEach((slot) => {
      slot.hidden = true;
      slot.setAttribute('aria-hidden', 'true');
      slot.dataset.adState = 'hidden';
    });
    return;
  }

  loadAdSenseOnce(ADS_CONFIG.clientId);

  slots.forEach((slot) => {
    const type = slot.dataset.adSlot === 'native' ? 'native' : 'banner';
    const slotId = slot.dataset.adUnitId || ADS_CONFIG.slots[type];
    const mount = slot.querySelector('[data-ad-mount]') || slot;

    slot.hidden = false;
    slot.removeAttribute('aria-hidden');

    if (!ADS_CONFIG.clientId || !slotId) {
      slot.dataset.adState = 'pending-config';
      return;
    }

    if (mount.querySelector('ins.adsbygoogle')) return;

    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.dataset.adClient = ADS_CONFIG.clientId;
    ins.dataset.adSlot = slotId;

    if (type === 'banner') {
      ins.dataset.adFormat = 'horizontal';
      ins.dataset.fullWidthResponsive = 'false';
    } else {
      ins.dataset.adFormat = 'fluid';
      ins.dataset.adLayout = 'in-article';
    }

    mount.replaceChildren(ins);
    slot.dataset.adState = 'mounted';
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  });
}
