import { formatDate, formatTzs } from './formatting.js';

const STORAGE_KEY = 'pesatrack-display-preferences';
const CURRENCIES = new Set(['TZS', 'USD', 'KES']);
const DATE_FORMATS = new Set(['tz', 'dmy', 'mdy', 'iso']);

export function getDisplayPreferences() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      currency: CURRENCIES.has(saved.currency) ? saved.currency : 'TZS',
      dateFormat: DATE_FORMATS.has(saved.dateFormat) ? saved.dateFormat : 'tz'
    };
  } catch (error) {
    console.warn('Display preferences could not be read.', error);
    return { currency: 'TZS', dateFormat: 'tz' };
  }
}

export function saveDisplayPreferences(preferences) {
  const current = getDisplayPreferences();
  const next = {
    currency: CURRENCIES.has(preferences.currency) ? preferences.currency : current.currency,
    dateFormat: DATE_FORMATS.has(preferences.dateFormat) ? preferences.dateFormat : current.dateFormat
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    console.warn('Display preferences could not be saved.', error);
  }
  return next;
}

export function formatPreferredMoney(amount) {
  const safeAmount = Number(amount);
  if (!Number.isFinite(safeAmount)) {
    return formatTzs(0);
  }
  const { currency } = getDisplayPreferences();
  if (currency === 'TZS') {
    return formatTzs(safeAmount);
  }
  return new Intl.NumberFormat('en-TZ', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2
  }).format(safeAmount);
}

export function formatPreferredDate(value) {
  const { dateFormat } = getDisplayPreferences();
  if (dateFormat === 'tz') {
    return formatDate(value);
  }

  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return '';
  }
  if (dateFormat === 'iso') {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  const locale = dateFormat === 'dmy' ? 'en-GB' : 'en-US';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(date);
}
