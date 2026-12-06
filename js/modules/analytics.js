import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../utils/phase3-validation.js';
import { formatPreferredMoney } from '../utils/display-preferences.js';
import {
  downloadCsvReport,
  downloadPdfReport,
  getFinancialComparison,
  summarizeByPeriod
} from '../services/report-service.js';
import { createElement, initializeAuthenticatedPage, showPageNotice } from './phase4-page.js';

const chartUrl = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.9/auto/+esm';
const charts = new Map();
const chartCanvases = new Map(
  [...document.querySelectorAll('[data-analytics-chart]')]
    .map((canvas) => [canvas.dataset.analyticsChart, canvas])
);
const periodType = document.querySelector('#period-type');
const periodValue = document.querySelector('#period-value');
const categoryFilter = document.querySelector('#category-filter');
let userId = '';
let chartModulePromise;
let currentReport;
let currentComparison;
let renderToken = 0;

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function periodFor(type, date = new Date()) {
  if (type === 'daily' || type === 'weekly') {
    return localDate(date);
  }
  if (type === 'yearly') {
    return String(date.getFullYear());
  }
  return localDate(date).slice(0, 7);
}

function configurePeriodInput() {
  periodValue.type = periodType.value === 'daily' || periodType.value === 'weekly'
    ? 'date'
    : periodType.value === 'yearly' ? 'number' : 'month';
  if (periodValue.type === 'number') {
    periodValue.min = '1900';
    periodValue.max = String(new Date().getFullYear() + 20);
    periodValue.step = '1';
  } else {
    periodValue.removeAttribute('min');
    periodValue.removeAttribute('max');
    periodValue.removeAttribute('step');
  }
  periodValue.value = periodFor(periodType.value);
}

function setCanvasState(name, hasData) {
  const canvas = chartCanvases.get(name);
  const empty = document.querySelector(`[data-analytics-empty="${name}"]`);
  canvas.hidden = !hasData;
  empty.hidden = hasData;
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

function chartColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    text: styles.getPropertyValue('--color-text-muted').trim() || '#64748b',
    grid: styles.getPropertyValue('--color-border').trim() || '#e2e8f0',
    green: styles.getPropertyValue('--color-positive').trim() || '#168354',
    gold: styles.getPropertyValue('--color-gold').trim() || '#b9892b',
    navy: styles.getPropertyValue('--color-primary').trim() || '#285aa5'
  };
}

async function renderCharts(comparison, token) {
  const Chart = await getChartConstructor();
  if (token !== renderToken) {
    return;
  }
  charts.forEach((chart) => chart.destroy());
  charts.clear();
  const colors = chartColors();

  const hasComparison = comparison.current.transactionCount > 0
    || comparison.previous.transactionCount > 0;
  setCanvasState('compare', hasComparison);
  if (hasComparison) {
    charts.set('compare', new Chart(chartCanvases.get('compare'), {
      type: 'bar',
      data: {
        labels: ['Income', 'Expenses'],
        datasets: [
          {
            label: `Current · ${comparison.current.label}`,
            data: [comparison.current.totalIncome, comparison.current.totalExpenses],
            backgroundColor: colors.green
          },
          {
            label: `Previous · ${comparison.previous.label}`,
            data: [comparison.previous.totalIncome, comparison.previous.totalExpenses],
            backgroundColor: colors.gold
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: colors.text }, grid: { color: colors.grid } },
          y: {
            beginAtZero: true,
            ticks: { color: colors.text, callback: (value) => formatPreferredMoney(value) },
            grid: { color: colors.grid }
          }
        },
        plugins: {
          legend: { labels: { color: colors.text } },
          tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${formatPreferredMoney(context.parsed.y)}` } }
        }
      }
    }));
  }

  const categories = comparison.current.categoryBreakdown;
  setCanvasState('categories', categories.length > 0);
  if (categories.length) {
    const palette = [colors.green, colors.gold, colors.navy, '#a95850', '#5a7b86', '#8667a3', '#d08042'];
    charts.set('categories', new Chart(chartCanvases.get('categories'), {
      type: 'doughnut',
      data: {
        labels: categories.map((item) => item.name),
        datasets: [{
          data: categories.map((item) => item.amount),
          backgroundColor: categories.map((_, index) => palette[index % palette.length])
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: colors.text } },
          tooltip: { callbacks: { label: (context) => `${context.label}: ${formatPreferredMoney(context.raw)}` } }
        }
      }
    }));
  }

  const records = comparison.current.transactions.map((record) => ({
    ...record,
    type: record.type === 'Income' ? 'income' : 'expenses'
  }));
  const trend = summarizeByPeriod(records, periodType.value);
  setCanvasState('trend', trend.length > 0);
  if (trend.length) {
    charts.set('trend', new Chart(chartCanvases.get('trend'), {
      type: 'line',
      data: {
        labels: trend.map((item) => item.period),
        datasets: [
          { label: 'Income', data: trend.map((item) => item.income), borderColor: colors.green, backgroundColor: colors.green, tension: 0.25 },
          { label: 'Expenses', data: trend.map((item) => item.expenses), borderColor: colors.gold, backgroundColor: colors.gold, tension: 0.25 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: colors.text }, grid: { color: colors.grid } },
          y: {
            beginAtZero: true,
            ticks: { color: colors.text, callback: (value) => formatPreferredMoney(value) },
            grid: { color: colors.grid }
          }
        },
        plugins: {
          legend: { labels: { color: colors.text } },
          tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${formatPreferredMoney(context.parsed.y)}` } }
        }
      }
    }));
  }
}

function renderReport(comparison) {
  currentReport = comparison.current;
  const current = comparison.current;
  document.querySelector('[data-report-total="income"]').textContent = formatPreferredMoney(current.totalIncome);
  document.querySelector('[data-report-total="expenses"]').textContent = formatPreferredMoney(current.totalExpenses);
  const net = document.querySelector('[data-report-total="net"]');
  net.textContent = formatPreferredMoney(current.net);
  net.classList.toggle('text-positive', current.net >= 0);
  net.classList.toggle('text-negative', current.net < 0);
  document.querySelector('[data-report-total="count"]').textContent = String(current.transactionCount);
  document.querySelector('[data-comparison-period]').textContent = `Comparing ${current.label} with ${comparison.previous.label}`;
  document.querySelector('[data-report-label]').textContent = current.label;

  const body = document.querySelector('[data-category-rows]');
  body.replaceChildren();
  current.categoryBreakdown.forEach((item) => {
    const row = document.createElement('tr');
    const name = createElement('td', '', item.name);
    const amount = createElement('td', 'table__number', formatPreferredMoney(item.amount));
    const share = current.totalExpenses > 0
      ? `${((item.amount / current.totalExpenses) * 100).toFixed(1)}%`
      : '0%';
    row.append(name, amount, createElement('td', 'table__number', share));
    body.append(row);
  });
  document.querySelector('[data-category-empty]').hidden = current.categoryBreakdown.length > 0;
}

async function refreshReport() {
  if (!userId || !periodValue.value) {
    return;
  }
  const token = ++renderToken;
  const category = categoryFilter.value;
  try {
    const comparison = await getFinancialComparison(userId, {
      periodType: periodType.value,
      period: periodValue.value,
      category
    });
    if (token !== renderToken) {
      return;
    }
    currentComparison = comparison;
    renderReport(comparison);
    await renderCharts(comparison, token);
  } catch (error) {
    console.error('Unable to generate financial analytics.', error);
    showPageNotice(error.message || 'The report could not be generated. Check your connection and try again.');
  }
}

function populateCategories() {
  const categories = [...new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES])].sort();
  categories.forEach((category) => {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    categoryFilter.append(option);
  });
}

periodType.addEventListener('change', () => {
  configurePeriodInput();
  refreshReport();
});
periodValue.addEventListener('change', refreshReport);
categoryFilter.addEventListener('change', refreshReport);
document.querySelector('[data-export-csv]').addEventListener('click', () => {
  if (currentReport) {
    downloadCsvReport(currentReport);
  }
});
document.querySelector('[data-export-pdf]').addEventListener('click', async (event) => {
  if (!currentReport) {
    return;
  }
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await downloadPdfReport(currentReport);
  } catch (error) {
    console.error('Unable to download the PDF report.', error);
    showPageNotice(error.message || 'The PDF report could not be downloaded.');
  } finally {
    button.disabled = false;
  }
});

configurePeriodInput();
populateCategories();
initializeAuthenticatedPage(
  'analytics',
  async (user) => {
    userId = user.uid;
    await refreshReport();
  },
  'Firebase is not configured. Analytics and report downloads need a connected account.'
);

document.querySelector('[data-theme-toggle]').addEventListener('click', () => {
  if (!currentComparison) {
    return;
  }
  const token = ++renderToken;
  renderCharts(currentComparison, token).catch((error) => {
    console.error('Unable to update analytics charts for the selected theme.', error);
    showPageNotice('Charts could not be updated for the selected theme.', 'warning');
  });
});
