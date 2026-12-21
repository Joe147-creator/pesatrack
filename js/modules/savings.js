import { isFirebaseConfigured } from '../firebase/firebase-config.js';
import { observeAuthState } from '../firebase/auth.js';
import { validateSavingsGoal } from '../utils/phase3-validation.js';
import { formatPreferredDate, formatPreferredMoney } from '../utils/display-preferences.js';
import {
  addSavingsMoney,
  createSavingsGoal,
  deleteSavingsGoal,
  subscribeSavingsGoals,
  updateSavingsGoal
} from '../services/savings-service.js';
import { initializePageShell } from './page-shell.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function showNotice(message, kind = 'error') {
  const notice = document.querySelector('[data-page-message]');
  notice.textContent = message;
  notice.dataset.kind = kind;
  notice.hidden = false;
}

function showFormErrors(form, errors) {
  form.querySelectorAll('[data-error-for]').forEach((item) => {
    item.textContent = '';
  });
  form.querySelectorAll('[aria-invalid="true"]').forEach((item) => {
    item.removeAttribute('aria-invalid');
  });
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

export function initializeSavingsPage() {
  const pageShell = initializePageShell('savings');
  const goals = [];
  const goalDialog = document.querySelector('[data-goal-dialog]');
  const goalForm = document.querySelector('[data-goal-form]');
  const goalMessage = goalForm.querySelector('[data-form-message]');
  const contributionDialog = document.querySelector('[data-contribution-dialog]');
  const contributionForm = document.querySelector('[data-contribution-form]');
  const contributionMessage = contributionForm.querySelector('[data-form-message]');
  const list = document.querySelector('[data-goal-list]');
  const empty = document.querySelector('[data-goal-empty]');
  let userId;
  let editingId = null;
  let contributingId = null;
  let unsubscribe;

  const render = () => {
    list.replaceChildren();
    const savedTotal = goals.reduce((sum, goal) => sum + (Number(goal.currentAmount) || 0), 0);
    const targetTotal = goals.reduce((sum, goal) => sum + (Number(goal.targetAmount) || 0), 0);
    const summary = document.querySelector('[data-goal-summary]');
    summary.replaceChildren(
      element('div', '', 'Savings progress'),
      element('strong', '', `${formatPreferredMoney(savedTotal)} saved`),
      element('p', '', `Across ${goals.length} goal${goals.length === 1 ? '' : 's'} · ${formatPreferredMoney(targetTotal)} target`)
    );

    goals.forEach((goal) => {
      const target = Number(goal.targetAmount) || 0;
      const saved = Number(goal.currentAmount) || 0;
      const percentage = target > 0 ? (saved / target) * 100 : 0;
      const card = element('article', 'card goal-card');
      const heading = element('div', 'section-heading');
      const titleWrap = element('div');
      titleWrap.append(
        element('h2', 'goal-card__title', goal.title || 'Savings goal'),
        element('p', 'goal-card__date', `Target date · ${formatPreferredDate(goal.targetDate) || 'Not set'}`)
      );
      heading.append(titleWrap, element(
        'span',
        `badge${percentage >= 100 ? ' badge--positive' : ''}`,
        percentage >= 100 ? 'Complete' : `${Math.round(percentage)}%`
      ));
      const amounts = element('div', 'goal-card__amounts');
      amounts.append(
        element('span', `${formatPreferredMoney(saved)} saved`),
        element('span', `of ${formatPreferredMoney(target)}`)
      );
      const progress = element('div', 'progress');
      progress.setAttribute('role', 'progressbar');
      progress.setAttribute('aria-label', `${goal.title} savings goal progress`);
      progress.setAttribute('aria-valuemin', '0');
      progress.setAttribute('aria-valuemax', '100');
      progress.setAttribute('aria-valuenow', String(Math.min(100, Math.round(percentage))));
      const bar = element('div', 'progress__bar');
      bar.style.width = `${Math.min(100, percentage)}%`;
      progress.append(bar);
      card.append(heading, amounts, progress);
      if (goal.notes) {
        card.append(element('p', 'goal-card__notes', goal.notes));
      }
      const actions = element('div', 'goal-card__actions');
      [
        ['contribute-goal', 'Add money', 'button'],
        ['edit-goal', 'Edit', 'button button--secondary'],
        ['delete-goal', 'Delete', 'button button--quiet']
      ].forEach(([action, label, className]) => {
        const button = element('button', className, label);
        button.type = 'button';
        button.dataset.action = action;
        button.dataset.goalId = goal.id;
        actions.append(button);
      });
      card.append(actions);
      list.append(card);
    });

    empty.hidden = goals.length > 0;
  };

  document.querySelector('[data-open-goal]').addEventListener('click', () => {
    editingId = null;
    goalForm.reset();
    showFormErrors(goalForm, {});
    goalMessage.hidden = true;
    document.querySelector('[data-goal-dialog-title]').textContent = 'New savings goal';
    goalDialog.showModal();
  });
  document.querySelectorAll('[data-close-goal]').forEach((button) => (
    button.addEventListener('click', () => goalDialog.close())
  ));
  document.querySelectorAll('[data-close-contribution]').forEach((button) => (
    button.addEventListener('click', () => contributionDialog.close())
  ));

  goalForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(goalForm);
    const goal = {
      title: String(data.get('title') || '').trim(),
      targetAmount: Number(data.get('targetAmount')),
      targetDate: data.get('targetDate'),
      notes: String(data.get('notes') || '').trim()
    };
    const validation = validateSavingsGoal(goal);
    showFormErrors(goalForm, validation.errors);
    if (!validation.valid) {
      goalMessage.textContent = 'Please correct the highlighted fields.';
      goalMessage.dataset.kind = 'error';
      goalMessage.hidden = false;
      return;
    }

    const submit = goalForm.querySelector('[type="submit"]');
    submit.disabled = true;
    submit.classList.add('button--loading');
    submit.textContent = 'Saving…';
    goalMessage.hidden = true;
    try {
      if (editingId) {
        await updateSavingsGoal(userId, editingId, goal);
      } else {
        await createSavingsGoal(userId, goal);
      }
      goalDialog.close();
      goalForm.reset();
    } catch (error) {
      console.error('Unable to save savings goal.', error);
      goalMessage.textContent = error.errors
        ? Object.values(error.errors).join(' ')
        : 'The goal could not be saved. Check your connection and try again.';
      goalMessage.dataset.kind = 'error';
      goalMessage.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });

  contributionForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const amount = Number(new FormData(contributionForm).get('amount'));
    if (!Number.isFinite(amount) || amount <= 0) {
      contributionMessage.textContent = 'Enter a contribution greater than zero.';
      contributionMessage.dataset.kind = 'error';
      contributionMessage.hidden = false;
      return;
    }
    const submit = contributionForm.querySelector('[type="submit"]');
    submit.disabled = true;
    contributionMessage.hidden = true;
    try {
      await addSavingsMoney(userId, contributingId, amount);
      contributionDialog.close();
      contributionForm.reset();
    } catch (error) {
      console.error('Unable to add savings contribution.', error);
      contributionMessage.textContent = 'The contribution could not be added. Check your connection and try again.';
      contributionMessage.dataset.kind = 'error';
      contributionMessage.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) {
      return;
    }
    const goal = goals.find((item) => item.id === button.dataset.goalId);
    if (!goal) {
      return;
    }

    if (button.dataset.action === 'contribute-goal') {
      contributingId = goal.id;
      contributionForm.reset();
      contributionMessage.hidden = true;
      document.querySelector('#contribution-dialog-title').textContent = `Add money · ${goal.title}`;
      contributionDialog.showModal();
    } else if (button.dataset.action === 'edit-goal') {
      editingId = goal.id;
      goalForm.elements.namedItem('title').value = goal.title || '';
      goalForm.elements.namedItem('targetAmount').value = goal.targetAmount;
      goalForm.elements.namedItem('targetDate').value = goal.targetDate || '';
      goalForm.elements.namedItem('notes').value = goal.notes || '';
      showFormErrors(goalForm, {});
      goalMessage.hidden = true;
      document.querySelector('[data-goal-dialog-title]').textContent = 'Edit savings goal';
      goalDialog.showModal();
    } else {
      const shouldDelete = await confirm({
    title: 'Delete this savings goal?',
    text: `Are you sure you want to delete "${goal.title}" savings goal? Contributions will no longer be tracked.`,
    kind: 'danger',
    confirmText: 'Delete',
    cancelText: 'Cancel'
});
if (!shouldDelete) {
    return;
}
      button.disabled = true;
      try {
        await deleteSavingsGoal(userId, goal.id);
      } catch (error) {
        console.error('Unable to delete savings goal.', error);
        showNotice('The goal could not be deleted. Check your connection and try again.');
        button.disabled = false;
      }
    }
  });

  if (!isFirebaseConfigured()) {
    document.querySelector('[data-firebase-notice]').hidden = false;
    document.querySelector('[data-firebase-notice]').textContent = 'Firebase is not configured. Savings goals cannot be loaded or saved yet.';
    document.querySelector('[data-open-goal]').disabled = true;
    document.querySelector('[data-goal-summary]').textContent = 'Savings totals will appear after Firebase is configured.';
    empty.hidden = true;
    return;
  }

  observeAuthState(async (user) => {
    if (!user) {
      window.location.replace('../login.html');
      return;
    }
    userId = user.uid;
    await pageShell.setUser(user);
    unsubscribe?.();
    try {
      unsubscribe = await subscribeSavingsGoals(userId, (items) => {
        goals.splice(0, goals.length, ...items);
        render();
      }, (error) => {
        console.error('Unable to sync savings goals.', error);
        showNotice('Unable to sync savings goals. Check your connection and Firestore access.');
      });
      document.querySelector('[data-open-goal]').disabled = false;
    } catch (error) {
      console.error('Unable to load savings goals.', error);
      showNotice('Unable to load savings goals. Check your connection and Firebase configuration.');
    }
  }).catch((error) => {
    console.error('Unable to verify the current user.', error);
    showNotice('Could not verify your account. Please sign in again.');
  });

  window.addEventListener('pagehide', () => unsubscribe?.(), { once: true });
}

initializeSavingsPage();
