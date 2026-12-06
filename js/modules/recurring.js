import {
  createRecurringSchedule,
  deleteRecurringSchedule,
  postRecurringOccurrence,
  setRecurringActive,
  subscribeRecurringSchedules,
  updateRecurringSchedule
} from '../services/recurring-service.js';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, validateFinancialRecord } from '../utils/phase3-validation.js';
import { formatPreferredDate, formatPreferredMoney } from '../utils/display-preferences.js';
import {
  addOptions,
  clearFormErrors,
  createElement,
  initializeAuthenticatedPage,
  renderFormErrors,
  showFormMessage,
  showPageNotice
} from './phase4-page.js';

let userId = '';
let editingId = '';
let schedules = [];
const dialog = document.querySelector('[data-recurring-dialog]');
const form = document.querySelector('[data-recurring-form]');
const list = document.querySelector('[data-recurring-list]');
const typeSelect = form.elements.namedItem('type');
const categorySelect = form.elements.namedItem('category');
const sourceWrap = document.querySelector('[data-source-wrap]');

function todayString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function configureType() {
  const income = typeSelect.value === 'income';
  sourceWrap.hidden = !income;
  const categories = income ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const previous = categorySelect.value;
  addOptions(categorySelect, categories, 'Choose category');
  if (categories.includes(previous)) {
    categorySelect.value = previous;
  }
}

function readForm() {
  const data = new FormData(form);
  return {
    title: String(data.get('title') || '').trim(),
    type: String(data.get('type') || ''),
    frequency: String(data.get('frequency') || ''),
    amount: Number(data.get('amount')),
    nextDueDate: String(data.get('date') || ''),
    category: String(data.get('category') || ''),
    paymentMethod: String(data.get('paymentMethod') || ''),
    source: String(data.get('source') || '').trim()
  };
}

function render() {
  list.replaceChildren();
  schedules.forEach((schedule) => {
    const card = createElement('article', 'card recurring-card');
    const header = createElement('div', 'recurring-card__top');
    const identity = createElement('div');
    identity.append(
      createElement('h2', 'recurring-card__title', schedule.title || 'Untitled'),
      createElement('p', 'recurring-card__meta', `${schedule.type === 'income' ? 'Income' : 'Expense'} · ${schedule.frequency} · ${schedule.active === false ? 'Paused' : 'Active'}`)
    );
    const badge = createElement('span', `badge${schedule.active === false ? '' : ' badge--positive'}`, schedule.active === false ? 'Paused' : 'Active');
    header.append(identity, badge);
    const nextDue = createElement('div', 'recurring-card__meta', `Next due · ${formatPreferredDate(schedule.nextDueDate)} · ${formatPreferredMoney(schedule.amount)} · ${schedule.paymentMethod}`);
    const actions = createElement('div', 'recurring-card__actions');
    const due = schedule.nextDueDate <= todayString();
    [
      { action: 'post', label: due ? 'Record due item' : 'Not due yet', disabled: !due },
      { action: 'edit', label: 'Edit' },
      { action: 'toggle', label: schedule.active === false ? 'Resume' : 'Pause' },
      { action: 'delete', label: 'Delete' }
    ].forEach(({ action, label, disabled = false }) => {
      const button = createElement('button', action === 'delete' ? 'button button--quiet' : 'button button--secondary', label);
      button.type = 'button';
      button.dataset.action = action;
      button.dataset.id = schedule.id;
      button.disabled = disabled || (action === 'post' && schedule.active === false);
      actions.append(button);
    });
    card.append(header, nextDue, actions);
    list.append(card);
  });
  document.querySelector('[data-recurring-empty]').hidden = schedules.length > 0;
}

function openCreate() {
  editingId = '';
  form.reset();
  form.elements.namedItem('type').value = 'expenses';
  form.elements.namedItem('frequency').value = 'monthly';
  form.elements.namedItem('date').value = todayString();
  document.querySelector('[data-recurring-title]').textContent = 'New recurring item';
  configureType();
  clearFormErrors(form);
  dialog.showModal();
}

function openEdit(schedule) {
  editingId = schedule.id;
  form.elements.namedItem('type').value = schedule.type;
  form.elements.namedItem('frequency').value = schedule.frequency;
  form.elements.namedItem('title').value = schedule.title || '';
  form.elements.namedItem('amount').value = schedule.amount;
  form.elements.namedItem('date').value = schedule.nextDueDate || '';
  form.elements.namedItem('paymentMethod').value = schedule.paymentMethod || '';
  form.elements.namedItem('source').value = schedule.source || '';
  configureType();
  categorySelect.value = schedule.category || '';
  document.querySelector('[data-recurring-title]').textContent = 'Edit recurring item';
  clearFormErrors(form);
  dialog.showModal();
}

typeSelect.addEventListener('change', configureType);
addOptions(form.elements.namedItem('paymentMethod'), PAYMENT_METHODS, 'Choose payment method');
configureType();
document.querySelector('[data-open-recurring]').addEventListener('click', openCreate);
document.querySelectorAll('[data-close-recurring]').forEach((button) => button.addEventListener('click', () => dialog.close()));
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const schedule = readForm();
  const validation = validateFinancialRecord({
    title: schedule.title,
    amount: schedule.amount,
    category: schedule.category,
    paymentMethod: schedule.paymentMethod,
    date: schedule.nextDueDate,
    source: schedule.source
  }, schedule.type === 'income' ? 'income' : 'expense');
  const errors = { ...validation.errors };
  if (!['daily', 'weekly', 'monthly', 'yearly'].includes(schedule.frequency)) {
    errors.frequency = 'Choose a valid frequency.';
  }
  renderFormErrors(form, errors);
  if (Object.keys(errors).length) {
    showFormMessage(form, 'Please correct the highlighted fields.');
    return;
  }
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    if (editingId) {
      await updateRecurringSchedule(userId, editingId, schedule);
    } else {
      await createRecurringSchedule(userId, schedule);
    }
    dialog.close();
  } catch (error) {
    console.error('Unable to save recurring schedule.', error);
    renderFormErrors(form, error.errors || {});
    showFormMessage(form, error.message || 'The recurring item could not be saved.');
  } finally {
    submit.disabled = false;
  }
});

list.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) {
    return;
  }
  const schedule = schedules.find((item) => item.id === button.dataset.id);
  if (!schedule) {
    return;
  }
  if (button.dataset.action === 'edit') {
    openEdit(schedule);
    return;
  }
  if (button.dataset.action === 'delete'
    && !window.confirm(`Delete the recurring schedule "${schedule.title}"? Existing transactions will remain.`)) {
    return;
  }
  button.disabled = true;
  try {
    if (button.dataset.action === 'post') {
      const result = await postRecurringOccurrence(userId, schedule.id);
      if (result.status === 'posted') {
        showPageNotice(`Recorded ${schedule.title} for ${formatPreferredDate(result.postedDate)}.`, 'success');
      } else if (result.status === 'already-posted') {
        showPageNotice('This occurrence was already recorded. The next due date has been advanced.', 'warning');
      } else if (result.status === 'not-due') {
        showPageNotice(`This item is not due until ${formatPreferredDate(result.nextDueDate)}.`, 'warning');
      } else {
        showPageNotice('This recurring schedule is paused.', 'warning');
      }
    } else if (button.dataset.action === 'toggle') {
      await setRecurringActive(userId, schedule.id, schedule.active === false);
    } else if (button.dataset.action === 'delete') {
      await deleteRecurringSchedule(userId, schedule.id);
    }
  } catch (error) {
    console.error('Unable to update recurring item.', error);
    showPageNotice(error.message || 'The recurring item could not be updated.');
    button.disabled = false;
  }
});

initializeAuthenticatedPage(
  'recurring',
  async (user, addCleanup) => {
    userId = user.uid;
    addCleanup(await subscribeRecurringSchedules(user.uid, (items) => {
      schedules = items;
      render();
    }, (error) => {
      console.error('Unable to sync recurring schedules.', error);
      showPageNotice('Recurring schedules could not be refreshed.');
    }));
  },
  'Firebase is not configured. Recurring schedules need a connected account.'
);
