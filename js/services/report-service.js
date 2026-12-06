import { listIncome, listExpenses } from './transaction-service.js';
import { formatPreferredMoney } from '../utils/display-preferences.js';

function parseIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) {
    return null;
  }
  const [, year, month, day] = match.map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

function localIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getPeriodBounds(periodType, period) {
  if (periodType === 'daily' || periodType === 'weekly') {
    const date = parseIsoDate(period);
    if (!date) {
      throw new TypeError('Choose a valid date for this report period.');
    }
    if (periodType === 'daily') {
      return { start: localIsoDate(date), end: localIsoDate(date), label: date.toLocaleDateString('en-TZ') };
    }
    const startDate = new Date(date);
    const weekdayOffset = (startDate.getDay() + 6) % 7;
    startDate.setDate(startDate.getDate() - weekdayOffset);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 6);
    return {
      start: localIsoDate(startDate),
      end: localIsoDate(endDate),
      label: `${localIsoDate(startDate)} – ${localIsoDate(endDate)}`
    };
  }

  if (periodType === 'monthly' && /^\d{4}-(0[1-9]|1[0-2])$/.test(period || '')) {
    const [year, month] = period.split('-').map(Number);
    return {
      start: `${period}-01`,
      end: localIsoDate(new Date(year, month, 0)),
      label: new Intl.DateTimeFormat('en-TZ', { month: 'long', year: 'numeric' })
        .format(new Date(year, month - 1, 1))
    };
  }

  if (periodType === 'yearly' && /^\d{4}$/.test(period || '')) {
    return { start: `${period}-01-01`, end: `${period}-12-31`, label: period };
  }

  throw new TypeError('Choose a valid daily, weekly, monthly, or yearly period.');
}

export function getPreviousPeriod(periodType, period) {
  if (periodType === 'daily' || periodType === 'weekly') {
    const date = parseIsoDate(period);
    if (!date) {
      throw new TypeError('Choose a valid date for this report period.');
    }
    date.setDate(date.getDate() - (periodType === 'weekly' ? 7 : 1));
    return localIsoDate(date);
  }
  if (periodType === 'monthly') {
    const [year, month] = period.split('-').map(Number);
    return localIsoDate(new Date(year, month - 2, 1)).slice(0, 7);
  }
  if (periodType === 'yearly' && /^\d{4}$/.test(period || '')) {
    return String(Number(period) - 1);
  }
  throw new TypeError('Choose a valid period before comparing reports.');
}

function safeAmount(record) {
  const amount = Number(record.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

export function buildReportData({ income = [], expenses = [], periodType, period, category = '' }) {
  const bounds = getPeriodBounds(periodType, period);
  const inPeriod = (record) => (
    typeof record.date === 'string'
    && record.date >= bounds.start
    && record.date <= bounds.end
    && (!category || record.category === category)
  );
  const selectedIncome = income.filter(inPeriod);
  const selectedExpenses = expenses.filter(inPeriod);
  const transactions = [
    ...selectedIncome.map((record) => ({ ...record, type: 'Income' })),
    ...selectedExpenses.map((record) => ({ ...record, type: 'Expense' }))
  ].sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')));
  const totalIncome = selectedIncome.reduce((sum, record) => sum + safeAmount(record), 0);
  const totalExpenses = selectedExpenses.reduce((sum, record) => sum + safeAmount(record), 0);
  const categories = new Map();
  selectedExpenses.forEach((record) => {
    const name = record.category || 'Other';
    categories.set(name, (categories.get(name) || 0) + safeAmount(record));
  });

  return {
    periodType,
    period,
    label: bounds.label,
    start: bounds.start,
    end: bounds.end,
    category,
    totalIncome,
    totalExpenses,
    net: totalIncome - totalExpenses,
    transactionCount: transactions.length,
    transactions,
    categoryBreakdown: [...categories.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .sort((left, right) => right.amount - left.amount)
  };
}

export async function getFinancialReport(userId, options) {
  const [income, expenses] = await Promise.all([
    listIncome(userId),
    listExpenses(userId)
  ]);
  return buildReportData({ income, expenses, ...options });
}

export async function getFinancialComparison(userId, options) {
  const previousPeriod = getPreviousPeriod(options.periodType, options.period);
  const [income, expenses] = await Promise.all([
    listIncome(userId),
    listExpenses(userId)
  ]);
  return {
    current: buildReportData({ income, expenses, ...options }),
    previous: buildReportData({
      income,
      expenses,
      ...options,
      period: previousPeriod
    })
  };
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildCsvReport(report) {
  const rows = [
    ['PesaTrack report', report.label],
    ['Category filter', report.category || 'All categories'],
    ['Total income', formatPreferredMoney(report.totalIncome)],
    ['Total expenses', formatPreferredMoney(report.totalExpenses)],
    ['Net', formatPreferredMoney(report.net)],
    [],
    ['Date', 'Type', 'Title', 'Source', 'Category', 'Payment method', 'Amount']
  ];
  report.transactions.forEach((record) => {
    rows.push([
      record.date,
      record.type,
      record.title,
      record.source || '',
      record.category,
      record.paymentMethod,
      record.amount
    ]);
  });
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}

function downloadFile(contents, mimeType, filename) {
  const blob = new Blob([contents], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

function safeFilename(value) {
  return String(value).replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '') || 'report';
}

export function downloadCsvReport(report) {
  downloadFile(
    buildCsvReport(report),
    'text/csv;charset=utf-8',
    `pesatrack-${safeFilename(report.period)}.csv`
  );
}

export async function downloadPdfReport(report) {
  let module;
  try {
    module = await import('https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm');
  } catch (cause) {
    const error = new Error('The PDF library could not be loaded. Check your connection and try again.');
    error.cause = cause;
    throw error;
  }
  const PdfDocument = module.jsPDF || module.default?.jsPDF || module.default;
  if (typeof PdfDocument !== 'function') {
    throw new Error('The PDF library did not provide a document constructor.');
  }

  const pdf = new PdfDocument({ unit: 'pt', format: 'a4' });
  const left = 44;
  const pageHeight = pdf.internal.pageSize.getHeight();
  let y = 52;
  pdf.setFontSize(18);
  pdf.text('PesaTrack financial report', left, y);
  y += 24;
  pdf.setFontSize(11);
  pdf.text(`Period: ${report.label}`, left, y);
  y += 16;
  pdf.text(`Category: ${report.category || 'All categories'}`, left, y);
  y += 22;
  pdf.setFontSize(12);
  pdf.text(`Income: ${formatPreferredMoney(report.totalIncome)}`, left, y);
  y += 17;
  pdf.text(`Expenses: ${formatPreferredMoney(report.totalExpenses)}`, left, y);
  y += 17;
  pdf.text(`Net: ${formatPreferredMoney(report.net)}`, left, y);
  y += 25;
  pdf.setFontSize(9);
  pdf.text('Date       Type       Description       Category       Amount', left, y);
  y += 14;

  report.transactions.forEach((record) => {
    if (y > pageHeight - 42) {
      pdf.addPage();
      y = 48;
    }
    const description = String(record.title || 'Untitled').slice(0, 34);
    const category = String(record.category || '').slice(0, 20);
    const line = `${record.date}   ${record.type}   ${description}   ${category}   ${formatPreferredMoney(record.amount)}`;
    pdf.text(line, left, y, { maxWidth: pdf.internal.pageSize.getWidth() - left * 2 });
    y += 14;
  });
  if (report.transactions.length === 0) {
    pdf.text('No records match this period.', left, y);
  }
  pdf.save(`pesatrack-${safeFilename(report.period)}.pdf`);
}

export function summarizeByPeriod(records, granularity) {
  const summaries = new Map();
  records.forEach((record) => {
    if (typeof record.date !== 'string' || record.date.length < 10) {
      return;
    }
    let key;
    if (granularity === 'daily') {
      key = record.date;
    } else if (granularity === 'weekly') {
      const date = parseIsoDate(record.date);
      if (!date) {
        return;
      }
      date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      key = localIsoDate(date);
    } else if (granularity === 'monthly') {
      key = record.date.slice(0, 7);
    } else if (granularity === 'yearly') {
      key = record.date.slice(0, 4);
    } else {
      throw new TypeError('Choose daily, weekly, monthly, or yearly grouping.');
    }
    const entry = summaries.get(key) || { period: key, income: 0, expenses: 0 };
    entry[record.type === 'income' ? 'income' : 'expenses'] += safeAmount(record);
    summaries.set(key, entry);
  });
  return [...summaries.values()].sort((left, right) => left.period.localeCompare(right.period));
}
