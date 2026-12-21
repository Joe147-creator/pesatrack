/**
 * PesaTrack Confirmation Modal
 *
 * Replaces native window.confirm() with a sleek, accessible modal
 * that uses our design system tokens from variables.css.
 *
 * Usage (ES module):
 *   import { confirm } from './modal.js';
 *
 *   const result = await confirm({
 *     title: 'Delete this item?',
 *     text: 'This action cannot be undone.',
 *     kind: 'danger',        // 'primary' | 'danger' | 'warning'
 *     confirmText: 'Delete',
 *     cancelText: 'Cancel'
 *   });
 *
 *   if (result) {
 *     // User clicked Confirm
 *   } else {
 *     // User clicked Cancel or dismissed
 *   }
 */

const Modal = (function () {
  let container = null;

  function getContainer() {
    if (container) return container;

    container = document.createElement('div');
    container.id = 'pesatrack-confirm-modal';
    Object.assign(container.style, {
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      zIndex: '1050',
      width: '90%',
      maxWidth: '400px',
      background: 'var(--color-surface, #ffffff)',
      border: '1px solid var(--color-border, #dfe6ee)',
      borderRadius: 'var(--radius-lg, 1rem)',
      padding: 'var(--space-6, 1.25rem) var(--space-4, 1rem)',
      boxShadow: 'var(--shadow-card, 0 12px 32px rgb(22 34 53 / 6%), 0 2px 6px rgb(22 34 53 / 3%))',
      color: 'var(--color-text, #172438)',
      fontFamily: 'var(--font-family, Inter, system-ui, sans-serif)',
      display: 'none',
      flexDirection: 'column',
      gap: 'var(--space-4, 1rem)',
    });

    document.body.appendChild(container);
    return container;
  }

  function createModal({ title, text, kind = 'primary', confirmText = 'Delete', cancelText = 'Cancel' }) {
    const container = getContainer();

    // Set kind-specific styling
    const kindStyles = {
      primary: {
        confirmColor: 'var(--color-primary, #176b55)',
        confirmBg: 'var(--color-primary-soft, #e8f4ef)',
      },
      danger: {
        confirmColor: 'var(--color-negative, #c44646)',
        confirmBg: 'var(--color-negative-soft, #fff0ef)',
      },
      warning: {
        confirmColor: 'var(--color-warning, #a87518)',
        confirmBg: 'var(--color-warning-soft, #fff7e6)',
      },
    };

    const styles = kindStyles[kind] || kindStyles.primary;

    container.style.display = 'flex';

    container.innerHTML = `
      <div style="text-align: center; margin-bottom: var(--space-4);">
        <svg width="3rem" height="3rem" style="margin: 0 auto var(--space-2); fill: var(--color-text-muted)" viewBox="0 0 24 24">
          <path d="M10.5 3a7 7 0 1 1 14 0 7 7 0 0 1-14 0zM9 4a5 5 0 1 1 10 0 5 5 0 0 1-10 0z"/>
        </svg>
      </div>

      <h3 style="margin: var(--space-2) 0 0; font-size: var(--font-size-lg, 1.25rem); font-weight: 650; color: var(--color-text, #172438);">
        ${title}
      </h3>

      <p style="margin: var(--space-3) 0 0; font-size: var(--font-size-sm, 0.875rem); color: var(--color-text-muted, #63728a); line-height: 1.5;">
        ${text}
      </p>

      <div style="display: flex; gap: var(--space-3); justify-content: flex-end; width: 100%;">
        <button class="button button--secondary" style="flex: 0 0 auto; min-height: 2.75rem; padding: var(--space-2) var(--space-4);"
                data-confirm-cancel>
          ${cancelText}
        </button>
        <button class="button" style="flex: 0 0 auto; min-height: 2.75rem; padding: var(--space-2) var(--space-4);"
                data-confirm-confirm
                style="border-color: ${styles.confirmColor}; background: ${styles.confirmBg}; color: ${styles.confirmColor};">
          ${confirmText}
        </button>
      </div>
    `;

    return new Promise((resolve) => {
      // Attach event listeners
      const cancelBtn = container.querySelector('[data-confirm-cancel]');
      const confirmBtn = container.querySelector('[data-confirm-confirm]');

      function handleCancel() {
        container.style.display = 'none';
        resolve(false);
      }

      function handleConfirm() {
        container.style.display = 'none';
        resolve(true);
      }

      cancelBtn.replaceWith(cancelBtn.cloneNode(true)); // reattach
      confirmBtn.replaceWith(confirmBtn.cloneNode(true)); // reattach

      container.querySelector('[data-confirm-cancel]').addEventListener('click', handleCancel);
      container.querySelector('[data-confirm-confirm]').addEventListener('click', handleConfirm);

      // Close on overlay click (click outside modal)
      container.addEventListener('click', (e) => {
        if (e.target === container) {
          handleCancel();
        }
      });

      // Close on Escape key
      const escHandler = (e) => {
        if (e.key === 'Escape') {
          container.removeEventListener('keydown', escHandler);
          handleCancel();
        }
      };
      container.addEventListener('keydown', escHandler);
    });
  }

  return { confirm };
})();

export { Modal, confirm };

/* ---------------------------------------------------------
   Global overlay — injected once at runtime
   Covers the page when a modal is open, preventing interaction
   --------------------------------------------------------- */
(function injectOverlay() {
  const overlay = document.createElement('div');
  overlay.id = 'pesatrack-confirm-overlay';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    background: 'rgba(0, 0, 0, 0.4)',
    zIndex: '1049',
    display: 'none',
  });
  document.body.appendChild(overlay);
})();
})();