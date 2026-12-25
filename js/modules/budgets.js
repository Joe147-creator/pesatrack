import { isFirebaseConfigured } from '../firebase/firebase-config.js';
import { observeAuthState } from '../firebase/auth.js';
import { EXPENSE_CATEGORIES, validateBudgetRecord } from '../utils/phase3-validation.js';
import { formatPreferredMoney } from '../utils/display-preferences.js';
import {
  createBudget,
  deleteBudget,
  evaluateBudgetAlerts,
  subscribeBudgets,
  updateBudget
} from '../services/phase3-budget-service.js';
import { subscribeExpenses } from '../services/phase3-transaction-service.js';
import { initializePageShell } from './page-shell.js';
import { confirm } from '../modal.js';

function localMonth(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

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

export function initializeBudgetsPage() {
  const pageShell = initializePageShell('budgets');
  const budgetRecords = [];
  const expenses = [];
  const periodFilter = document.querySelector('#budget-period-filter');
  const dialog = document.querySelector('[data-budget-dialog]');
  const form = document.querySelector('[data-budget-form]');
  const formMessage = form.querySelector('[data-form-message]');
  const list = document.querySelector('[data-budget-list]');
  const empty = document.querySelector('[data-budget-empty]');
  const categorySelect = form.elements.namedItem('category');
  let userId;
  let editingId = null;
  let unsubscriptions = [];

  periodFilter.value = localMonth();
  form.elements.namedItem('period').value = periodFilter.value;
  EXPENSE_CATEGORIES.forEach((category) => {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    categorySelect.append(option);
  });

  const render = () => {
    const month = periodFilter.value;
    const filteredBudgets = budgetRecords.filter((budget) => budget.period === month);
    list.replaceChildren();

    filteredBudgets.forEach((budget) => {
      const spent = expenses
        .filter((record) => record.date?.startsWith(month))
        .filter((record) => budget.category === 'All categories' || record.category === budget.category)
        .reduce((sum, record) => sum + (Number(record.amount) || 0), 0);
      const limit = Number(budget.amount);
      const usage = limit > 0 ? (spent / limit) * 100 : 0;
      const alerts = evaluateBudgetAlerts(spent, limit);
      const currentAlert = alerts.length > 0 ? alerts[alerts.length - 1] : null;
      const card = element('article', 'card budget-card');
      const heading = element('div', 'section-heading');
      const identity = element('div');
      identity.append(
        element('h2', 'budget-card__title', budget.title || budget.category),
        element('p', 'budget-card__subtitle', `${budget.category} · ${budget.period}`)
      );
      const badge = element(
        'span',
        `badge${currentAlert?.level === 'critical' || currentAlert?.level === 'exceeded'
          ? ' badge--negative'
          : currentAlert?.level === 'warning' ? ' badge--warning' : ' badge--positive'}`,
        currentAlert ? `${currentAlert.threshold} reached` : 'On track'
      );
      heading.append(identity, badge);
      const amounts = element('div', 'budget-card__amounts');
      amounts.append(
        element('span', `Spent ${formatPreferredMoney(spent)}`),
        element('span', `Limit ${formatPreferredMoney(limit)}`)
      );
      const progress = element('div', 'progress');
      progress.setAttribute('role', 'progressbar');
      progress.setAttribute('aria-label', `${budget.category} budget usage`);
      progress.setAttribute('aria-valuemin', '0');
      progress.setAttribute('aria-valuemax', '100');
      progress.setAttribute('aria-valuenow', String(Math.round(usage)));
      const bar = element('div', `progress__bar${
        currentAlert?.level === 'critical' || currentAlert?.level === 'exceeded'
          ? ' progress__bar--negative'
          : currentAlert?.level === 'warning' ? ' progress__bar--warning' : ''
      }`);
      bar.style.width = `${Math.min(usage, 100)}%`;
      progress.append(bar);
      const footer = element('div', 'budget-card__footer');
      footer.append(
        element('span', 'field__hint', `${Math.round(usage)}% used · ${formatPreferredMoney(limit - spent)} remaining`)
      );
      const actions = element('div', 'cluster');
      [
        ['edit-budget', 'Edit'],
        ['delete-budget', 'Delete']
      ].forEach(([action, label]) => {
        const button = element('button', 'button button--secondary', label);
        button.type = 'button';
        button.dataset.action = action;
        button.dataset.budgetId = budget.id;
        actions.append(button);
      });
      footer.append(actions);
      card.append(heading, amounts, progress, footer);
      if (currentAlert) {
        const text = currentAlert.level === 'exceeded'
          ? `Over budget by ${formatPreferredMoney(spent - limit)}.`
          : `${currentAlert.threshold} of this budget has been used.`;
        const alert = element('p', 'budget-card__alert', text);
        alert.dataset.level = currentAlert.level;
        card.append(alert);
      }
      list.append(card);
    });

    empty.hidden = filteredBudgets.length > 0;
  };

  periodFilter.addEventListener('change', render);
  document.querySelector('[data-open-budget]').addEventListener('click', () => {
    editingId = null;
    form.reset();
    form.elements.namedItem('period').value = periodFilter.value;
    showFormErrors(form, {});
    formMessage.hidden = true;
    document.querySelector('[data-budget-dialog-title]').textContent = 'New budget';
    dialog.showModal();
  });
  document.querySelectorAll('[data-close-budget]').forEach((button) => (
    button.addEventListener('click', () => {
      dialog.close();
      editingId = null;
      form.reset();
      showFormErrors(form, {});
      formMessage.hidden = true;
      document.querySelector('[data-budget-dialog-title]').textContent = 'New budget';
    })
  ));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const budget = {
      title: String(data.get('title') || '').trim(),
      amount: Number(data.get('amount')),
      category: data.get('category'),
      period: data.get('period')
    };
    const validation = validateBudgetRecord(budget);
    showFormErrors(form, validation.errors);
    if (!validation.valid) {
      formMessage.textContent = 'Please correct the highlighted fields.';
      formMessage.dataset.kind = 'error';
      formMessage.hidden = false;
      return;
    }

    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    submit.classList.add('button--loading');
    submit.textContent = 'Saving…';
    formMessage.hidden = true;
    try {
      if (editingId) {
        await updateBudget(userId, editingId, budget);
      } else {
        await createBudget(userId, budget);
      }
      editingId = null;
      document.querySelector('[data-budget-dialog-title]').textContent = 'New budget';
      dialog.close();
      form.reset();
      formMessage.hidden = true;
    } catch (error) {
      console.error('Unable to save budget.', error);
      formMessage.textContent = error.errors
        ? Object.values(error.errors).join(' ')
        : 'The budget could not be saved. Check your connection and try again.';
      formMessage.dataset.kind = 'error';
      formMessage.hidden = false;
    } finally {
      submit.disabled = false;
      submit.classList.remove('button--loading');
      submit.textContent = 'Save budget';
    }
  });

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) {
      return;
    }
    const budget = budgetRecords.find((item) => item.id === button.dataset.budgetId);
    if (!budget) {
      return;
    }

    if (button.dataset.action === 'edit-budget') {
      editingId = budget.id;
      form.elements.namedItem('title').value = budget.title || '';
      form.elements.namedItem('amount').value = budget.amount;
      categorySelect.value = budget.category;
      form.elements.namedItem('period').value = budget.period;
      showFormErrors(form, {});
      formMessage.hidden = true;
      document.querySelector('[data-budget-dialog-title]').textContent = 'Edit budget';
      dialog.showModal();
      return;
    }

    const shouldDelete = await confirm({
    title: 'Delete this budget?',
    text: `Are you sure you want to delete the ${budget.category} budget for ${budget.period}?`,
    kind: 'danger',
    confirmText: 'Delete',
    cancelText: 'Cancel'
});
if (!shouldDelete) {
    return;
}
    button.disabled = true;
    try {
      await deleteBudget(userId, budget.id);
    } catch (error) {
      console.error('Unable to delete budget.', error);
      showNotice('The budget could not be deleted. Check your connection and try again.');
      button.disabled = false;
    }
  });

  if (!isFirebaseConfigured()) {
    document.querySelector('[data-firebase-notice]').hidden = false;
    document.querySelector('[data-firebase-notice]').textContent = 'Firebase is not configured. Budgets cannot be loaded or saved yet.';
    document.querySelector('[data-open-budget]').disabled = true;
    return;
  }

  observeAuthState(async (user) => {
    if (!user) {
      window.location.replace('../login.html');
      return;
    }
    userId = user.uid;
    await pageShell.setUser(user);
    unsubscriptions.forEach((unsubscribe) => unsubscribe());
    unsubscriptions = [];
    try {
      unsubscriptions.push(await subscribeBudgets(userId, (items) => {
        budgetRecords.splice(0, budgetRecords.length, ...items);
        render();
      }, (error) => {
        console.error('Unable to sync budgets.', error);
        showNotice('Unable to sync budgets. Check your connection and Firestore access.');
      }));
      unsubscriptions.push(await subscribeExpenses(userId, (items) => {
        expenses.splice(0, expenses.length, ...items);
        render();
      }, (error) => {
        console.error('Unable to sync expenses for budget progress.', error);
        showNotice('Budget limits loaded, but expense progress could not be refreshed.');
      }));
      document.querySelector('[data-open-budget]').disabled = false;
    } catch (error) {
      console.error('Unable to load budgets.', error);
      showNotice('Unable to load budgets. Check your connection and Firebase configuration.');
    }
  }).catch((error) => {
    console.error('Unable to verify the current user.', error);
    showNotice('Could not verify your account. Please sign in again.');
  });

  window.addEventListener('pagehide', () => {
    unsubscriptions.forEach((unsubscribe) => unsubscribe());
  }, { once: true });
}

initializeBudgetsPage();
