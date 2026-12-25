import { isFirebaseConfigured } from '../firebase/firebase-config.js';
import { observeAuthState } from '../firebase/auth.js';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  validateFinancialRecord
} from '../utils/phase3-validation.js';
import { calculateTotals } from '../utils/calculations.js';
import { formatPreferredDate, formatPreferredMoney } from '../utils/display-preferences.js';
import {
  createExpense,
  createIncome,
  deleteExpense,
  deleteIncome,
  subscribeExpenses,
  subscribeIncome,
  updateExpense,
  updateIncome
} from '../services/phase3-transaction-service.js';
import { initializePageShell } from './page-shell.js';
import { confirm } from '../modal.js';

function option(value, label = value) {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = label;
  return element;
}

function showNotice(message, kind = 'error') {
  const notice = document.querySelector('[data-page-message]');
  notice.textContent = message;
  notice.dataset.kind = kind;
  notice.hidden = false;
}

function renderFieldErrors(form, errors) {
  form.querySelectorAll('[data-error-for]').forEach((item) => {
    item.textContent = '';
  });
  form.querySelectorAll('[aria-invalid="true"]').forEach((item) => {
    item.removeAttribute('aria-invalid');
  });

  Object.entries(errors).forEach(([name, text]) => {
    const field = form.elements.namedItem(name);
    const error = form.querySelector(`[data-error-for="${name}"]`);
    if (field && 'setAttribute' in field) {
      field.setAttribute('aria-invalid', 'true');
    }
    if (error) {
      error.textContent = text;
    }
  });
}

function getSource(record) {
  return record.source || record.category || '';
}

function renderTable(records, type, userId) {
  const body = document.querySelector('[data-records-body]');
  const empty = document.querySelector('[data-records-empty]');
  const total = document.querySelector('[data-record-total]');
  const isIncome = type === 'income';
  const search = document.querySelector('#filter-search').value.trim().toLocaleLowerCase();
  const from = document.querySelector('#filter-from').value;
  const to = document.querySelector('#filter-to').value;
  const source = document.querySelector('#filter-source')?.value || '';
  const category = document.querySelector('#filter-category').value;
  const payment = document.querySelector('#filter-payment').value;
  const sort = document.querySelector('#sort-records').value;

  const filtered = records.filter((record) => {
    const searchable = `${record.title || ''} ${record.source || ''} ${record.category || ''}`
      .toLocaleLowerCase();
    return (!search || searchable.includes(search))
      && (!from || record.date >= from)
      && (!to || record.date <= to)
      && (!source || getSource(record) === source)
      && (!category || record.category === category)
      && (!payment || record.paymentMethod === payment);
  });

  const comparators = {
    'date-desc': (a, b) => String(b.date || '').localeCompare(String(a.date || '')),
    'date-asc': (a, b) => String(a.date || '').localeCompare(String(b.date || '')),
    'amount-desc': (a, b) => Number(b.amount) - Number(a.amount),
    'amount-asc': (a, b) => Number(a.amount) - Number(b.amount),
    'title-asc': (a, b) => String(a.title || '').localeCompare(String(b.title || ''))
  };
  filtered.sort(comparators[sort] || comparators['date-desc']);
  body.replaceChildren();

  filtered.forEach((record) => {
    const row = document.createElement('tr');
    const values = [
      formatPreferredDate(record.date),
      record.title || 'Untitled',
      ...(isIncome ? [getSource(record)] : []),
      record.category || '—',
      record.paymentMethod || '—'
    ];

    values.forEach((value) => {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    });

    const amountCell = document.createElement('td');
    amountCell.className = 'table__number text-positive';
    amountCell.textContent = formatPreferredMoney(record.amount);
    row.append(amountCell);

    const actions = document.createElement('td');
    actions.className = 'table__actions';
    [
      { action: 'edit', label: 'Edit', className: 'button button--secondary' },
      { action: 'delete', label: 'Delete', className: 'button button--quiet' }
    ].forEach(({ action, label, className }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.dataset.action = action;
      button.dataset.recordId = record.id;
      button.textContent = label;
      actions.append(button);
    });
    row.append(actions);
    body.append(row);
  });

  empty.hidden = filtered.length > 0;
  total.textContent = `${filtered.length} record${filtered.length === 1 ? '' : 's'} · ${formatPreferredMoney(
    calculateTotals(filtered.map((record) => Number(record.amount)))
  )}`;

  const sources = [...new Set(records.map(getSource).filter(Boolean))].sort();
  const sourceSelect = document.querySelector('#filter-source');
  if (sourceSelect) {
    const selected = sourceSelect.value;
    sourceSelect.replaceChildren(option('', 'All sources'), ...sources.map((item) => option(item)));
    sourceSelect.value = sources.includes(selected) ? selected : '';
  }
}

function fillSelect(select, values, placeholder) {
  select.replaceChildren(option('', placeholder), ...values.map((value) => option(value)));
}

function todayAsInputDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

export function initializeRecordsPage(type) {
  const isIncome = type === 'income';
  const categories = isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const pageShell = initializePageShell(type);
  const dialog = document.querySelector('[data-record-dialog]');
  const form = document.querySelector('[data-record-form]');
  const formMessage = form.querySelector('[data-form-message]');
  const categorySelect = form.elements.namedItem('category');
  const paymentSelect = form.elements.namedItem('paymentMethod');
  const sourceField = form.querySelector('[name="source"]');
  const records = [];
  let userId;
  let editingId = null;
  let unsubscribe;

  fillSelect(categorySelect, categories, 'Choose category');
  fillSelect(paymentSelect, PAYMENT_METHODS, 'Choose payment method');
  fillSelect(document.querySelector('#filter-category'), categories, 'All categories');
  fillSelect(document.querySelector('#filter-payment'), PAYMENT_METHODS, 'All methods');

  if (!isFirebaseConfigured()) {
    document.querySelector('[data-firebase-notice]').hidden = false;
    document.querySelector('[data-firebase-notice]').textContent = 'Firebase is not configured. Your records cannot be loaded or saved yet.';
    document.querySelector('[data-records-empty]').textContent = 'Records will appear after Firebase is configured.';
    document.querySelector('[data-records-empty]').hidden = false;
    document.querySelector('[data-open-record]').disabled = true;
    return;
  }

  document.querySelector('[data-open-record]').addEventListener('click', () => {
    editingId = null;
    form.reset();
    renderFieldErrors(form, {});
    formMessage.hidden = true;
    form.querySelector('[name="date"]').value = todayAsInputDate();
    if (sourceField) {
      sourceField.value = '';
    }
    document.querySelector('[data-dialog-title]').textContent = `Add ${type === 'income' ? 'income' : 'expense'}`;
    dialog.showModal();
  });
  document.querySelectorAll('[data-close-dialog]').forEach((button) => (
    button.addEventListener('click', () => dialog.close())
  ));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const record = {
      title: String(data.get('title') || '').trim(),
      amount: Number(data.get('amount')),
      category: data.get('category'),
      paymentMethod: data.get('paymentMethod'),
      date: data.get('date')
    };
    if (isIncome) {
      record.source = String(data.get('source') || '').trim();
    }

    const validation = validateFinancialRecord(record, isIncome ? 'income' : 'expense');
    if (isIncome && !record.source) {
      validation.errors.source = 'Enter an income source.';
      validation.valid = false;
    }
    renderFieldErrors(form, validation.errors);
    if (!validation.valid) {
      formMessage.textContent = 'Please correct the highlighted fields.';
      formMessage.dataset.kind = 'error';
      formMessage.hidden = false;
      return;
    }

    const submit = form.querySelector('[type="submit"]');
    const defaultSubmitText = isIncome ? 'Save income' : 'Save expense';
    submit.disabled = true;
    submit.classList.add('button--loading');
    submit.textContent = 'Saving…';
    formMessage.hidden = true;
    try {
      if (editingId) {
        await (isIncome ? updateIncome(userId, editingId, record) : updateExpense(userId, editingId, record));
      } else {
        await (isIncome ? createIncome(userId, record) : createExpense(userId, record));
      }
      dialog.close();
      form.reset();
      editingId = null;
      document.querySelector('[data-dialog-title]').textContent = `Add ${isIncome ? 'income' : 'expense'}`;
    } catch (error) {
      console.error(`Unable to save ${type} record.`, error);
      formMessage.textContent = error?.errors
        ? Object.values(error.errors).join(' ')
        : (error?.message || 'The record could not be saved. Check your connection and try again.');
      formMessage.dataset.kind = 'error';
      formMessage.hidden = false;
    } finally {
      submit.disabled = false;
      submit.classList.remove('button--loading');
      submit.textContent = defaultSubmitText;
    }
  });

  document.querySelector('[data-records-body]').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) {
      return;
    }

    const record = records.find((item) => item.id === button.dataset.recordId);
    if (!record) {
      return;
    }

    if (button.dataset.action === 'edit') {
      editingId = record.id;
      form.reset();
      form.elements.namedItem('title').value = record.title || '';
      form.elements.namedItem('amount').value = record.amount;
      form.elements.namedItem('category').value = record.category || '';
      form.elements.namedItem('paymentMethod').value = record.paymentMethod || '';
      form.elements.namedItem('date').value = record.date || '';
      if (sourceField) {
        sourceField.value = record.source || '';
      }
      renderFieldErrors(form, {});
      formMessage.hidden = true;
      document.querySelector('[data-dialog-title]').textContent = `Edit ${type === 'income' ? 'income' : 'expense'}`;
      dialog.showModal();
      return;
    }

    const shouldDelete = await confirm({
    title: 'Delete this record?',
    text: `Are you sure you want to delete "${record.title}"? This cannot be undone.`,
    kind: 'danger',
    confirmText: 'Delete',
    cancelText: 'Cancel'
});
if (!shouldDelete) {
    return;
}
    button.disabled = true;
    try {
      await (isIncome ? deleteIncome(userId, record.id) : deleteExpense(userId, record.id));
    } catch (error) {
      console.error(`Unable to delete ${type} record.`, error);
      showNotice('The record could not be deleted. Check your connection and try again.');
      button.disabled = false;
    }
  });

  document.querySelectorAll('#filter-search, #filter-from, #filter-to, #filter-source, #filter-category, #filter-payment, #sort-records')
    .forEach((control) => control?.addEventListener('input', () => renderTable(records, type, userId)));
  document.querySelectorAll('#filter-category, #filter-payment, #filter-source, #sort-records')
    .forEach((control) => control?.addEventListener('change', () => renderTable(records, type, userId)));

  observeAuthState(async (user) => {
    if (!user) {
      window.location.replace('../login.html');
      return;
    }
    if (userId === user.uid && unsubscribe) {
      return;
    }
    unsubscribe?.();
    userId = user.uid;
    await pageShell.setUser(user);
    try {
      unsubscribe = await (isIncome ? subscribeIncome : subscribeExpenses)(
        userId,
        (freshRecords) => {
          records.splice(0, records.length, ...freshRecords);
          renderTable(records, type, userId);
        },
        (error) => {
          console.error(`Unable to sync ${type} records.`, error);
          showNotice('Unable to sync records. Check your connection and Firestore access.');
        }
      );
    } catch (error) {
      console.error(`Unable to load ${type} records.`, error);
      showNotice('Unable to load records. Check your connection and Firebase configuration.');
    }
  }).catch((error) => {
    console.error('Unable to verify the current user.', error);
    showNotice('Could not verify your account. Please sign in again.');
  });

  window.addEventListener('pagehide', () => unsubscribe?.(), { once: true });
}
