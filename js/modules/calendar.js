import { formatPreferredDate, formatPreferredMoney } from '../utils/display-preferences.js';
import { subscribeExpenses, subscribeIncome } from '../services/phase3-transaction-service.js';
import { subscribeRecurringSchedules } from '../services/recurring-service.js';
import { createElement, initializeAuthenticatedPage, showPageNotice } from './phase4-page.js';

const state = { income: [], expenses: [], schedules: [] };
let visibleMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedDate = localDate(new Date());

function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatMonth(date) {
  return new Intl.DateTimeFormat('en-TZ', { month: 'long', year: 'numeric' }).format(date);
}

function allRecords() {
  return [
    ...state.income.map((record) => ({ ...record, type: 'Income' })),
    ...state.expenses.map((record) => ({ ...record, type: 'Expense' }))
  ];
}

function recordsFor(date) {
  return allRecords().filter((record) => record.date === date)
    .sort((left, right) => String(left.title || '').localeCompare(String(right.title || '')));
}

function renderDay() {
  const records = recordsFor(selectedDate);
  const date = new Date(`${selectedDate}T00:00:00`);
  document.querySelector('[data-selected-day-label]').textContent = formatPreferredDate(date) || selectedDate;
  const income = records.filter((record) => record.type === 'Income')
    .reduce((sum, record) => sum + (Number(record.amount) > 0 ? Number(record.amount) : 0), 0);
  const expenses = records.filter((record) => record.type === 'Expense')
    .reduce((sum, record) => sum + (Number(record.amount) > 0 ? Number(record.amount) : 0), 0);
  document.querySelector('[data-day-totals]').textContent =
    `Income ${formatPreferredMoney(income)} · Expenses ${formatPreferredMoney(expenses)}`;
  const container = document.querySelector('[data-day-records]');
  container.replaceChildren();
  records.forEach((record) => {
    const item = createElement('article', 'calendar-record');
    const meta = createElement('div');
    meta.append(
      createElement('strong', '', record.title || 'Untitled'),
      createElement('div', 'calendar-record__meta', `${record.type} · ${record.category || record.source || '—'} · ${record.paymentMethod || '—'}`)
    );
    item.append(meta, createElement('strong', record.type === 'Income' ? 'text-positive' : '', formatPreferredMoney(record.amount)));
    container.append(item);
  });
  document.querySelector('[data-day-empty]').hidden = records.length > 0;
}

function renderCalendar() {
  const grid = document.querySelector('[data-calendar-grid]');
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - mondayOffset);
  document.querySelector('[data-calendar-label]').textContent = formatMonth(visibleMonth);
  grid.replaceChildren();

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    const isoDate = localDate(date);
    const records = recordsFor(isoDate);
    const dayButton = document.createElement('button');
    dayButton.type = 'button';
    dayButton.className = 'calendar-day';
    dayButton.dataset.date = isoDate;
    dayButton.setAttribute('role', 'gridcell');
    dayButton.setAttribute('aria-pressed', String(isoDate === selectedDate));
    dayButton.setAttribute('aria-label', `${formatPreferredDate(date)}${records.length ? `, ${records.length} transaction${records.length === 1 ? '' : 's'}` : ''}`);
    if (date.getMonth() !== month) {
      dayButton.classList.add('calendar-day--outside');
    }
    if (isoDate === localDate(new Date())) {
      dayButton.classList.add('calendar-day--today');
    }
    dayButton.append(createElement('span', 'calendar-day__number', String(date.getDate())));
    const dots = createElement('span', 'calendar-day__dots');
    if (records.some((record) => record.type === 'Income')) {
      dots.append(createElement('i', 'calendar-dot calendar-dot--income'));
    }
    if (records.some((record) => record.type === 'Expense')) {
      dots.append(createElement('i', 'calendar-dot calendar-dot--expense'));
    }
    dayButton.append(dots);
    grid.append(dayButton);
  }
  renderDay();
}

function renderUpcoming() {
  const today = localDate(new Date());
  const limit = new Date();
  limit.setDate(limit.getDate() + 30);
  const limitString = localDate(limit);
  const upcoming = state.schedules
    .filter((schedule) => schedule.active !== false
      && typeof schedule.nextDueDate === 'string'
      && schedule.nextDueDate >= today
      && schedule.nextDueDate <= limitString)
    .sort((left, right) => left.nextDueDate.localeCompare(right.nextDueDate));
  const container = document.querySelector('[data-upcoming-recurring]');
  container.replaceChildren();
  upcoming.forEach((schedule) => {
    const item = createElement('article', 'upcoming-item');
    const meta = createElement('div');
    meta.append(
      createElement('strong', '', schedule.title || 'Untitled'),
      createElement('div', 'upcoming-item__meta', `${schedule.type === 'income' ? 'Income' : 'Expense'} · ${schedule.frequency}`)
    );
    item.append(meta, createElement('span', '', `${formatPreferredDate(schedule.nextDueDate)} · ${formatPreferredMoney(schedule.amount)}`));
    container.append(item);
  });
  document.querySelector('[data-upcoming-empty]').hidden = upcoming.length > 0;
}

document.querySelector('[data-calendar-grid]').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-date]');
  if (!button) {
    return;
  }
  selectedDate = button.dataset.date;
  const clicked = new Date(`${selectedDate}T00:00:00`);
  visibleMonth = new Date(clicked.getFullYear(), clicked.getMonth(), 1);
  renderCalendar();
});
document.querySelector('[data-calendar-prev]').addEventListener('click', () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
  renderCalendar();
});
document.querySelector('[data-calendar-next]').addEventListener('click', () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
  renderCalendar();
});

renderCalendar();
initializeAuthenticatedPage(
  'calendar',
  async (user, addCleanup) => {
    const subscriptions = await Promise.all([
      subscribeIncome(user.uid, (items) => {
        state.income = items;
        renderCalendar();
      }, (error) => {
        console.error('Unable to sync calendar income.', error);
        showPageNotice('Income activity could not be refreshed.');
      }),
      subscribeExpenses(user.uid, (items) => {
        state.expenses = items;
        renderCalendar();
      }, (error) => {
        console.error('Unable to sync calendar expenses.', error);
        showPageNotice('Expense activity could not be refreshed.');
      }),
      subscribeRecurringSchedules(user.uid, (items) => {
        state.schedules = items;
        renderUpcoming();
      }, (error) => {
        console.error('Unable to sync upcoming recurring items.', error);
        showPageNotice('Upcoming recurring items could not be refreshed.');
      })
    ]);
    subscriptions.forEach(addCleanup);
  },
  'Firebase is not configured. Calendar activity needs a connected account.'
);
