/**
 * PesaTrack Toast Notification Helper
 *
 * Provides sleek bottom-right toast notifications that can replace
 * `alert()` pop-ups. Four variants: success, error, info, warning.
 *
 * Usage (ES module):
 *   import { toast } from './toast.js';
 *   toast('Operation successful', 'success');
 *   toast('Something went wrong', 'error');
 *   toast('Changes saved', 'info');
 *   warn('Out of budget', 'warning');   // alias: toast.warn()
 *
 * The helper creates a single toast container (if needed) and toggles
 * visibility per call. Toasts auto-dismiss after 5 seconds.
 */

const Toast = (function () {
  let container = null;

  // Create the container if it doesn't already exist
  function getContainer() {
    if (container) return container;

    container = document.createElement('div');
    container.id = 'pesatrack-toast-container';
    Object.assign(container.style, {
      position: 'fixed',
      bottom: 'var(--space-4, 1rem)',
      right: 'var(--space-4, 1rem)',
      zIndex: '1000',
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-2, 0.5rem)',
    });

    document.body.appendChild(container);
    return container;
  }

  // Create a single toast element
  function createToast(message, kind) {
    const container = getContainer();

    const validKinds = ['success', 'error', 'info', 'warning'];
    const normalizedKind = validKinds.includes(kind) ? kind : 'info';

    const toast = document.createElement('div');
    toast.className = `pesatrack-toast pesatrack-toast--${normalizedKind}`;
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'polite');
    toast.textContent = message;

    // Apply styles inline for reliability
    Object.assign(toast.style, {
      padding: 'var(--space-3, 0.75rem) var(--space-4, 1rem)',
      borderRadius: 'var(--radius-md, 0.75rem)',
      fontSize: 'var(--font-size-sm, 0.875rem)',
      fontFamily: 'var(--font-family, Inter, system-ui, sans-serif)',
      color: 'var(--color-text, #172438)',
      background: 'var(--color-surface, #ffffff)',
      border: '1px solid var(--color-border, #dfe6ee)',
      boxShadow: 'var(--shadow-card, 0 12px 32px rgb(22 34 53 / 6%), 0 2px 6px rgb(22 34 53 / 3%))',
      minWidth: '250px',
      maxWidth: '350px',
      wordBreak: 'break-word',
      animation: 'pesatrack-toast-in 0.3s ease forwards,
                  pesatrack-toast-out 0.3s ease forwards 4.7s forwards',
      transition: 'opacity 0.3s ease',
    });

    // Set colors based on kind
    const colors = {
      success: {
        borderColor: 'var(--color-positive, #16835d)',
        background: 'var(--color-positive-soft, #e8f6ef)',
      },
      error: {
        borderColor: 'var(--color-negative, #c44646)',
        background: 'var(--color-negative-soft, #fff0ef)',
      },
      info: {
        borderColor: 'var(--color-primary, #176b55)',
        background: 'var(--color-surface-muted, #f4f7fa)',
      },
      warning: {
        borderColor: 'var(--color-warning, #a87518)',
        background: 'var(--color-warning-soft, #fff7e6)',
      },
    };

    const c = colors[normalizedKind] || colors.info;
    toast.style.borderColor = c.borderColor;
    toast.style.background = c.background;

    container.appendChild(toast);

    // Auto-dismiss after 5 seconds
    setTimeout(() => {
      toast.style.opacity = '0';
    }, 5000);

    // Remove from DOM after animation completes
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 500);

    return toast;
  }

  // Public API
  function toast(message, kind) {
    return createToast(message, kind);
  }

  // Convenience aliases
  toast.success = (message) => toast(message, 'success');
  toast.error = (message) => toast(message, 'error');
  toast.info = (message) => toast(message, 'info');
  toast.warning = toast.warn = (message) => toast(message, 'warning');

  return toast;
})();

export { Toast, toast };

/* ---------------------------------------------------------
   Global keyframe animations – injected once at runtime
   These are applied via a <style> tag to avoid requiring
   a separate CSS file for this tiny animation.
   --------------------------------------------------------- */
(function injectKeyframes() {
  const style = document.createElement('style');
  style.textContent = `
    @keyframes pesatrack-toast-in {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes pesatrack-toast-out {
      from { opacity: 1; transform: translateY(0); }
      to   { opacity: 0; transform: translateY(8px); }
    }
  `;
  document.head.appendChild(style);
})();
})();