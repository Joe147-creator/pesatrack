import { isFirebaseConfigured } from '../firebase/firebase-config.js';
import { observeAuthState } from '../firebase/auth.js';
import { calculateTotals, calculateBudgetUsagePercentage } from '../utils/calculations.js';
import { formatPreferredDate, formatPreferredMoney } from '../utils/display-preferences.js';
import {
  subscribeBudgets,
  evaluateBudgetAlerts
} from '../services/phase3-budget-service.js';
import {
  subscribeExpenses,
  subscribeIncome
} from '../services/phase3-transaction-service.js';
import { subscribeSavingsGoals } from '../services/savings-service.js';
import { analyzeFinancialRecords } from './insights.js';
import { calculateHealthScore } from './health-score.js';
import { initializePageShell } from './page-shell.js';

const chartUrl = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.9/auto/+esm';
const charts = new Map();
const state = {
  income: [],
  expenses: [],
  budgets: [],
  savingsGoals: []
};
let chartModulePromise;
let chartRenderToken = 0;

function localMonth(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function amountOf(record) {
  const amount = Number(record?.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function showNotice(message, kind = 'error') {
  const notice = document.querySelector('[data-page-message]');
  notice.textContent = message;
  notice.dataset.kind = kind;
  notice.hidden = false;
}

function clearNotice() {
  const notice = document.querySelector('[data-page-message]');
  notice.textContent = '';
  notice.hidden = true;
}

function monthName(month) {
  const [year, value] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('en-TZ', { month: 'long', year: 'numeric' })
    .format(new Date(year, value - 1, 1));
}

function initializeMonthFilter() {
  const select = document.querySelector('#month-filter');
  const now = new Date();
  for (let offset = 11; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const month = localMonth(date);
    const option = document.createElement('option');
    option.value = month;
    option.textContent = monthName(month);
    select.append(option);
  }
  select.value = localMonth(now);
  return select;
}

function recordsInMonth(records, month) {
  return records.filter((record) => typeof record.date === 'string' && record.date.startsWith(month));
}

function totalsByMonth(records, months) {
  return months.map((month) => calculateTotals(
    recordsInMonth(records, month).map((record) => amountOf(record))
  ));
}

function previousMonths(month, count) {
  const [year, value] = month.split('-').map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(year, value - count + index + 1, 1);
    return localMonth(date);
  });
}

function updateSummary(month) {
  const monthlyIncome = recordsInMonth(state.income, month);
  const monthlyExpenses = recordsInMonth(state.expenses, month);
  const monthBudgets = state.budgets.filter((budget) => budget.period === month);
  const globalBudgets = monthBudgets.filter((budget) => budget.category === 'All categories');
  const budgetTotal = calculateTotals(
    (globalBudgets.length > 0 ? globalBudgets : monthBudgets)
      .map((budget) => amountOf(budget))
  );
  const totalIncome = calculateTotals(state.income.map(amountOf));
  const totalExpenses = calculateTotals(state.expenses.map(amountOf));
  const totalSavings = calculateTotals(state.savingsGoals.map((goal) => amountOf({
    amount: goal.currentAmount
  })));
  const totalMonthlyIncome = calculateTotals(monthlyIncome.map(amountOf));
  const totalMonthlyExpenses = calculateTotals(monthlyExpenses.map(amountOf));
  const values = {
    balance: totalIncome - totalExpenses,
    income: totalMonthlyIncome,
    expenses: totalMonthlyExpenses,
    savings: totalSavings,
    budget: budgetTotal,
    remaining: budgetTotal - totalMonthlyExpenses
  };

  Object.entries(values).forEach(([key, value]) => {
    const target = document.querySelector(`[data-summary="${key}"]`);
    target.textContent = formatPreferredMoney(value);
    target.classList.toggle('text-negative', value < 0);
    if (key === 'balance' || key === 'remaining') {
      target.classList.toggle('text-positive', value >= 0);
    }
  });
  document.querySelectorAll('[data-summary-period]').forEach((item) => {
    item.textContent = monthName(month);
  });
}

function renderRecentTransactions() {
  const tbody = document.querySelector('[data-recent-transactions]');
  const empty = document.querySelector('[data-recent-empty]');
  const recent = [
    ...state.income.map((record) => ({ ...record, type: 'Income' })),
    ...state.expenses.map((record) => ({ ...record, type: 'Expense' }))
  ].sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')))
    .slice(0, 6);

  tbody.replaceChildren();
  recent.forEach((record) => {
    const row = document.createElement('tr');
    [formatPreferredDate(record.date), record.title || 'Untitled'].forEach((value) => {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    });
    const type = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge${record.type === 'Income' ? ' badge--positive' : ''}`;
    badge.textContent = record.type;
    type.append(badge);
    row.append(type);
    const amount = document.createElement('td');
    amount.className = `table__number${record.type === 'Income' ? ' text-positive' : ''}`;
    amount.textContent = formatPreferredMoney(record.amount);
    row.append(amount);
    tbody.append(row);
  });
  empty.hidden = recent.length > 0;
}

function renderBudgetProgress(month) {
  const container = document.querySelector('[data-dashboard-budgets]');
  const budgets = state.budgets.filter((budget) => budget.period === month);
  container.replaceChildren();

  if (budgets.length === 0) {
    container.append(createEmptyState('No budgets for this month yet.'));
    return;
  }

  budgets.forEach((budget) => {
    const spent = state.expenses
      .filter((record) => record.date?.startsWith(month))
      .filter((record) => budget.category === 'All categories' || record.category === budget.category)
      .reduce((sum, record) => sum + amountOf(record), 0);
    const limit = amountOf(budget);
    const usage = calculateBudgetUsagePercentage(spent, limit);
    const alerts = evaluateBudgetAlerts(spent, limit);
    const alert = alerts.length ? alerts[alerts.length - 1] : null;
    const item = document.createElement('div');
    item.className = 'budget-list__item';
    const header = document.createElement('div');
    header.className = 'section-heading';
    const label = document.createElement('strong');
    label.textContent = budget.title || budget.category;
    const amount = document.createElement('span');
    amount.className = 'field__hint';
    amount.textContent = `${formatPreferredMoney(spent)} / ${formatPreferredMoney(limit)}`;
    header.append(label, amount);
    const progress = document.createElement('div');
    progress.className = 'progress';
    const bar = document.createElement('div');
    bar.className = `progress__bar${alert?.level === 'critical' || alert?.level === 'exceeded'
      ? ' progress__bar--negative'
      : alert?.level === 'warning' ? ' progress__bar--warning' : ''}`;
    bar.style.width = `${Math.min(usage, 100)}%`;
    progress.append(bar);
    item.append(header, progress);
    if (alert) {
      const message = document.createElement('p');
      message.className = 'budget-card__alert';
      message.dataset.level = alert.level;
      message.textContent = alert.level === 'exceeded'
        ? `Over budget by ${formatPreferredMoney(spent - limit)}`
        : `${alert.threshold} used`;
      item.append(message);
    }
    container.append(item);
  });
}

function createEmptyState(text) {
  const empty = document.createElement('p');
  empty.className = 'empty-state';
  empty.textContent = text;
  return empty;
}

function renderInsights(month) {
  const list = document.querySelector('[data-insights]');
  const insights = analyzeFinancialRecords({ ...state, month });
  list.replaceChildren();
  insights.forEach((insight) => {
    const item = document.createElement('li');
    item.className = 'insight-item';
    item.dataset.level = insight.level;
    const level = document.createElement('span');
    level.className = 'insight-item__level';
    level.textContent = insight.level;
    const text = document.createElement('span');
    text.textContent = insight.message;
    item.append(level, text);
    list.append(item);
  });
}

function renderHealthScore(month) {
  const monthlyIncome = recordsInMonth(state.income, month);
  const monthlyExpenses = recordsInMonth(state.expenses, month);
  const monthlyBudgets = state.budgets.filter((budget) => budget.period === month);
  const globalBudgets = monthlyBudgets.filter((budget) => budget.category === 'All categories');
  const score = calculateHealthScore({
    income: monthlyIncome,
    expenses: state.expenses,
    budgets: globalBudgets.length > 0 ? globalBudgets : monthlyBudgets,
    savingsGoals: state.savingsGoals,
    month,
    monthlyExpenses
  });
  document.querySelector('[data-health-score]').textContent = String(score.score);
  const list = document.querySelector('[data-health-components]');
  list.replaceChildren();
  score.components.forEach((component) => {
    const item = document.createElement('li');
    item.className = 'health-component';
    const name = document.createElement('span');
    name.textContent = component.name;
    const value = document.createElement('strong');
    value.textContent = component.hasData ? `${component.score}/100` : 'Not enough data';
    item.append(name, value);
    list.append(item);
  });
}

async function getChartConstructor() {
  if (!chartModulePromise) {
    chartModulePromise = import(chartUrl).then((module) => {
      const Chart = module.Chart || module.default;
      if (typeof Chart !== 'function') {
        throw new Error('Chart.js did not expose a Chart constructor.');
      }
      return Chart;
    }).catch((error) => {
      chartModulePromise = undefined;
      throw error;
    });
  }
  return chartModulePromise;
}

function updateEmptyState(name, hasData) {
  const canvas = document.querySelector(`[data-chart="${name}"]`);
  const empty = document.querySelector(`[data-chart-empty="${name}"]`);
  canvas.hidden = !hasData;
  empty.hidden = hasData;
}

async function renderCharts(month) {
  const renderToken = ++chartRenderToken;
  const monthIncome = calculateTotals(recordsInMonth(state.income, month).map(amountOf));
  const monthExpenses = recordsInMonth(state.expenses, month);
  const categoryTotals = new Map();
  monthExpenses.forEach((record) => {
    categoryTotals.set(record.category || 'Other', (categoryTotals.get(record.category || 'Other') || 0) + amountOf(record));
  });
  const months = previousMonths(month, 6);
  const incomeTrend = totalsByMonth(state.income, months);
  const expenseTrend = totalsByMonth(state.expenses, months);
  const hasComparison = monthIncome > 0 || calculateTotals(monthExpenses.map(amountOf)) > 0;
  const hasCategories = categoryTotals.size > 0;
  const hasTrends = incomeTrend.some((amount) => amount > 0) || expenseTrend.some((amount) => amount > 0);

  let Chart;
  if (hasComparison || hasCategories || hasTrends) {
    try {
      Chart = await getChartConstructor();
    } catch (error) {
      console.error('Unable to load Chart.js.', error);
      showNotice('Charts could not be loaded. Your live financial summaries are still available.', 'warning');
      return;
    }
    if (renderToken !== chartRenderToken) {
      return;
    }
  }

  updateEmptyState('comparison', hasComparison);
  updateEmptyState('categories', hasCategories);
  updateEmptyState('trends', hasTrends);
  charts.forEach((chart) => chart.destroy());
  charts.clear();
  if (!hasComparison && !hasCategories && !hasTrends) {
    return;
  }

  const textColor = getComputedStyle(document.documentElement)
    .getPropertyValue('--color-text-muted').trim() || '#69758a';
  const borderColor = getComputedStyle(document.documentElement)
    .getPropertyValue('--color-border').trim() || '#e2e7ef';
  const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: { ticks: { color: textColor }, grid: { color: borderColor } },
      y: {
        beginAtZero: true,
        ticks: { color: textColor, callback: (value) => formatPreferredMoney(value) },
        grid: { color: borderColor }
      }
    },
    plugins: {
      legend: { labels: { color: textColor, usePointStyle: true } },
      tooltip: {
        callbacks: {
          label: (context) => `${context.dataset.label || context.label}: ${formatPreferredMoney(context.parsed.y ?? context.raw)}`
        }
      }
    }
  };

  if (hasComparison) {
    charts.set('comparison', new Chart(document.querySelector('[data-chart="comparison"]'), {
      type: 'bar',
      data: {
        labels: ['Income', 'Expenses'],
        datasets: [{
          label: monthName(month),
          data: [monthIncome, calculateTotals(monthExpenses.map(amountOf))],
          backgroundColor: ['#16835d', '#c69a43'],
          borderRadius: 6
        }]
      },
      options: commonOptions
    }));
  }

  if (hasCategories) {
    charts.set('categories', new Chart(document.querySelector('[data-chart="categories"]'), {
      type: 'doughnut',
      data: {
        labels: [...categoryTotals.keys()],
        datasets: [{
          data: [...categoryTotals.values()],
          backgroundColor: ['#176b55', '#c69a43', '#4a9cff', '#a87518', '#5b7cba', '#16835d', '#9c6ade', '#d97565']
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: textColor, usePointStyle: true } },
          tooltip: {
            callbacks: {
              label: (context) => `${context.label}: ${formatPreferredMoney(context.raw)}`
            }
          }
        }
      }
    }));
  }

  if (hasTrends) {
    charts.set('trends', new Chart(document.querySelector('[data-chart="trends"]'), {
      type: 'line',
      data: {
        labels: months.map((item) => monthName(item)),
        datasets: [
          {
            label: 'Income',
            data: incomeTrend,
            borderColor: '#16835d',
            backgroundColor: 'rgb(22 131 93 / 14%)',
            fill: true,
            tension: 0.3
          },
          {
            label: 'Expenses',
            data: expenseTrend,
            borderColor: '#c69a43',
            backgroundColor: 'rgb(198 154 67 / 12%)',
            fill: true,
            tension: 0.3
          }
        ]
      },
      options: commonOptions
    }));
  }
}

function renderDashboard(month) {
  updateSummary(month);
  renderRecentTransactions();
  renderBudgetProgress(month);
  renderInsights(month);
  renderHealthScore(month);
  renderCharts(month).catch((error) => {
    console.error('Unable to render dashboard charts.', error);
    showNotice('A chart could not be displayed. Refresh the page to try again.', 'warning');
  });
}

export function initializeDashboard() {
  const pageShell = initializePageShell('dashboard');
  const monthFilter = initializeMonthFilter();
  const unsubscribe = [];
  const ready = new Set();
  let userId;
  let dashboardReady = false;

  monthFilter.addEventListener('change', () => {
    if (dashboardReady) {
      renderDashboard(monthFilter.value);
    }
  });
  document.querySelector('[data-theme-toggle]').addEventListener('click', () => {
    if (dashboardReady) {
      renderCharts(monthFilter.value).catch((error) => {
        console.error('Unable to update chart theme.', error);
        showNotice('A chart could not be updated for the selected theme.', 'warning');
      });
    }
  });

  if (!isFirebaseConfigured()) {
    document.querySelector('[data-firebase-notice]').hidden = false;
    document.querySelector('[data-firebase-notice]').textContent = 'Firebase is not configured. Sign in and add your project credentials to load your live dashboard.';
    ['comparison', 'categories', 'trends'].forEach((name) => {
      updateEmptyState(name, false);
      document.querySelector(`[data-chart-empty="${name}"]`).textContent =
        'Live chart data will appear after Firebase is configured.';
    });
    return;
  }

  const collectionCallbacks = {
    income: subscribeIncome,
    expenses: subscribeExpenses,
    budgets: subscribeBudgets,
    savingsGoals: subscribeSavingsGoals
  };

  observeAuthState(async (user) => {
    if (!user) {
      window.location.replace('../login.html');
      return;
    }
    if (userId === user.uid && unsubscribe.length > 0) {
      return;
    }
    unsubscribe.forEach((stop) => stop());
    unsubscribe.length = 0;
    ready.clear();
    dashboardReady = false;
    userId = user.uid;
    await pageShell.setUser(user);
    const name = user.displayName || user.email || 'Your';
    document.querySelector('[data-welcome]').textContent = `Welcome back, ${name}`;

    try {
      for (const [key, subscribe] of Object.entries(collectionCallbacks)) {
        const stop = await subscribe(user.uid, (items) => {
          state[key] = items;
          ready.add(key);
          if (ready.size === Object.keys(collectionCallbacks).length) {
            dashboardReady = true;
            clearNotice();
            renderDashboard(monthFilter.value);
          }
        }, (error) => {
          console.error(`Unable to sync dashboard ${key}.`, error);
          showNotice('Some financial records could not be refreshed. Check your connection and Firestore access.');
        });
        unsubscribe.push(stop);
      }
    } catch (error) {
      console.error('Unable to load dashboard data.', error);
      showNotice('Dashboard data could not be loaded. Check your connection and Firebase configuration.');
    }
  }).catch((error) => {
    console.error('Unable to verify the current user.', error);
    showNotice('Could not verify your account. Please sign in again.');
  });

  window.addEventListener('pagehide', () => {
    unsubscribe.forEach((stop) => stop());
    charts.forEach((chart) => chart.destroy());
  }, { once: true });
}

initializeDashboard();
