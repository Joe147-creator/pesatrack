/**
 * PesaTrack Confirmation Modal
 * Replaces native window.confirm() with an accessible in-app modal.
 */

function getOverlay() {
  let overlay = document.getElementById('pesatrack-confirm-overlay');
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.id = 'pesatrack-confirm-overlay';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    background: 'rgba(0, 0, 0, 0.4)',
    zIndex: '1049',
    display: 'none',
  });
  document.body.appendChild(overlay);
  return overlay;
}

function getContainer() {
  let container = document.getElementById('pesatrack-confirm-modal');
  if (container) return container;
  container = document.createElement('div');
  container.id = 'pesatrack-confirm-modal';
  Object.assign(container.style, {
    position: 'fixed',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    zIndex: '1050',
    width: 'min(90vw, 400px)',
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

export function confirm({
  title = 'Are you sure?',
  text = '',
  kind = 'primary',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
} = {}) {
  const overlay = getOverlay();
  const container = getContainer();
  const kindStyles = {
    primary: { fg: 'var(--color-primary, #176b55)', bg: 'var(--color-primary-soft, #e8f4ef)' },
    danger: { fg: 'var(--color-negative, #c44646)', bg: 'var(--color-negative-soft, #fff0ef)' },
    warning: { fg: 'var(--color-warning, #a87518)', bg: 'var(--color-warning-soft, #fff7e6)' },
  };
  const styles = kindStyles[kind] || kindStyles.primary;

  container.innerHTML = `
    <div style="text-align:center;margin-bottom:var(--space-2,0.5rem);">
      <svg width="48" height="48" style="margin:0 auto;fill:var(--color-text-muted,#63728a)" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 14h-2v-2h2v2zm0-4h-2V7h2v5z"/>
      </svg>
    </div>
    <h3 style="margin:0;font-size:var(--font-size-lg,1.25rem);font-weight:650;color:var(--color-text,#172438);">${title}</h3>
    <p style="margin:0;font-size:var(--font-size-sm,0.875rem);color:var(--color-text-muted,#63728a);line-height:1.5;">${text}</p>
    <div style="display:flex;gap:var(--space-3,0.75rem);justify-content:flex-end;width:100%;margin-top:var(--space-2,0.5rem);">
      <button type="button" class="button button--secondary" data-confirm-cancel style="min-height:2.75rem;">${cancelText}</button>
      <button type="button" class="button" data-confirm-confirm style="min-height:2.75rem;border-color:${styles.fg};background:${styles.bg};color:${styles.fg};">${confirmText}</button>
    </div>
  `;

  overlay.style.display = 'block';
  container.style.display = 'flex';

  return new Promise((resolve) => {
    const cleanup = (result) => {
      overlay.style.display = 'none';
      container.style.display = 'none';
      container.onclick = null;
      overlay.onclick = null;
      document.removeEventListener('keydown', onKey);
      resolve(result);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') cleanup(false);
    };
    container.querySelector('[data-confirm-cancel]').addEventListener('click', () => cleanup(false), { once: true });
    container.querySelector('[data-confirm-confirm]').addEventListener('click', () => cleanup(true), { once: true });
    overlay.onclick = () => cleanup(false);
    document.addEventListener('keydown', onKey);
    container.querySelector('[data-confirm-confirm]')?.focus?.();
  });
}
