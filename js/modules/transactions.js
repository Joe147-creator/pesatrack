import { PAYMENT_METHODS, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../utils/phase3-validation.js';
import { formatPreferredDate, formatPreferredMoney } from '../utils/display-preferences.js';
import { subscribeExpenses, subscribeIncome } from '../services/phase3-transaction-service.js';
import { addOptions, createElement, initializeAuthenticatedPage, showPageNotice } from './phase4-page.js';

const records = [];
const typeFilter = document.querySelector('#transaction-type');
const searchFilter = document.querySelector('#transaction-search');
const fromFilter = document.querySelector('#transaction-from');
const toFilter = document.querySelector('#transaction-to');
const categoryFilter = document.querySelector('#transaction-category');
const paymentFilter = document.querySelector('#transaction-payment');
const sortFilter = document.querySelector('#transaction-sort');
const pageSizeSelect = document.querySelector('[data-page-size]');
let page = 1;

function filteredRecords() {
  const search = searchFilter.value.trim().toLocaleLowerCase();
  const from = fromFilter.value;
  const to = toFilter.value;
  const category = categoryFilter.value;
  const payment = paymentFilter.value;
  const selectedType = typeFilter.value;
  const comparators = {
    'date-desc': (a, b) => String(b.date || '').localeCompare(String(a.date || '')),
    'date-asc': (a, b) => String(a.date || '').localeCompare(String(b.date || '')),
    'amount-desc': (a, b) => Number(b.amount) - Number(a.amount),
    'amount-asc': (a, b) => Number(a.amount) - Number(b.amount),
    'title-asc': (a, b) => String(a.title || '').localeCompare(String(b.title || ''))
  };
  return records.filter((record) => {
    const terms = `${record.title || ''} ${record.source || ''} ${record.category || ''} ${record.paymentMethod || ''}`
      .toLocaleLowerCase();
    return (!search || terms.includes(search))
      && (!from || record.date >= from)
      && (!to || record.date <= to)
      && (!category || record.category === category)
      && (!payment || record.paymentMethod === payment)
      && (!selectedType || record.type === selectedType);
  }).sort(comparators[sortFilter.value] || comparators['date-desc']);
}

function render() {
  const filtered = filteredRecords();
  const pageSize = Number(pageSizeSelect.value) || 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  page = Math.min(page, pageCount);
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const body = document.querySelector('[data-transactions-body]');
  body.replaceChildren();

  visible.forEach((record) => {
    const row = document.createElement('tr');
    row.append(
      createElement('td', '', formatPreferredDate(record.date) || '—'),
      createElement('td', '', record.title || 'Untitled')
    );
    const typeCell = createElement('td');
    const badge = createElement('span', `badge${record.type === 'Income' ? ' badge--positive' : ''}`, record.type);
    typeCell.append(badge);
    row.append(typeCell);
    row.append(
      createElement('td', '', record.type === 'Income' ? (record.source || '—') : (record.category || '—')),
      createElement('td', '', record.paymentMethod || '—'),
      createElement('td', `table__number${record.type === 'Income' ? ' text-positive' : ''}`, formatPreferredMoney(record.amount))
    );
    body.append(row);
  });

  document.querySelector('[data-transaction-count]').textContent =
    `${filtered.length} record${filtered.length === 1 ? '' : 's'}`;
  document.querySelector('[data-transactions-empty]').hidden = filtered.length > 0;
  document.querySelector('[data-page-indicator]').textContent = `Page ${page} of ${pageCount}`;
  document.querySelector('[data-page-prev]').disabled = page <= 1;
  document.querySelector('[data-page-next]').disabled = page >= pageCount;
}

function fillDistinctFilters() {
  const existingCategory = categoryFilter.value;
  const existingPayment = paymentFilter.value;
  const categories = [...new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES, ...records.map((item) => item.category).filter(Boolean)])].sort();
  const payments = [...new Set([...PAYMENT_METHODS, ...records.map((item) => item.paymentMethod).filter(Boolean)])].sort();
  addOptions(categoryFilter, categories, 'All categories');
  addOptions(paymentFilter, payments, 'All methods');
  categoryFilter.value = categories.includes(existingCategory) ? existingCategory : '';
  paymentFilter.value = payments.includes(existingPayment) ? existingPayment : '';
}

[searchFilter, fromFilter, toFilter].forEach((control) => control.addEventListener('input', () => {
  page = 1;
  render();
}));
[typeFilter, categoryFilter, paymentFilter, sortFilter].forEach((control) => control.addEventListener('change', () => {
  page = 1;
  render();
}));
pageSizeSelect.addEventListener('change', () => {
  page = 1;
  render();
});
document.querySelector('[data-page-prev]').addEventListener('click', () => {
  page = Math.max(1, page - 1);
  render();
});
document.querySelector('[data-page-next]').addEventListener('click', () => {
  page += 1;
  render();
});

addOptions(categoryFilter, [], 'All categories');
addOptions(paymentFilter, [], 'All methods');
initializeAuthenticatedPage(
  'transactions',
  async (user, addCleanup) => {
    const subscriptions = await Promise.all([
      subscribeIncome(user.uid, (income) => {
        records.splice(0, records.length, ...records.filter((item) => item.type !== 'Income'), ...income.map((item) => ({ ...item, type: 'Income' })));
        fillDistinctFilters();
        render();
      }, (error) => {
        console.error('Unable to sync income history.', error);
        showPageNotice('Income history could not be refreshed.');
      }),
      subscribeExpenses(user.uid, (expenses) => {
        records.splice(0, records.length, ...records.filter((item) => item.type !== 'Expense'), ...expenses.map((item) => ({ ...item, type: 'Expense' })));
        fillDistinctFilters();
        render();
      }, (error) => {
        console.error('Unable to sync expense history.', error);
        showPageNotice('Expense history could not be refreshed.');
      })
    ]);
    subscriptions.forEach(addCleanup);
  },
  'Firebase is not configured. Transaction history needs a connected account.'
);
