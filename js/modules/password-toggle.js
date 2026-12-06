function setPasswordVisibility(input, button, visible) {
  input.type = visible ? 'text' : 'password';
  button.setAttribute('aria-pressed', String(visible));
  button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  button.querySelector('[data-eye-icon]').hidden = visible;
  button.querySelector('[data-eye-off-icon]').hidden = !visible;
}

export function initializePasswordToggles(root = document) {
  root.querySelectorAll('.password-toggle-btn').forEach((button) => {
    const wrapper = button.closest('.password-field');
    const input = wrapper?.querySelector('input[type="password"], input[type="text"]');
    if (!input || button.dataset.passwordToggleInitialized) {
      return;
    }

    button.dataset.passwordToggleInitialized = 'true';
    button.addEventListener('click', () => {
      setPasswordVisibility(input, button, input.type === 'password');
    });
    input.form?.addEventListener('reset', () => {
      setPasswordVisibility(input, button, false);
    });
  });
}
