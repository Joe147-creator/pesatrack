const wholeTzsFormatter = new Intl.NumberFormat('en-TZ', {
  maximumFractionDigits: 0
});

export function formatTzs(amount) {
  const safeAmount = Number(amount);

  if (!Number.isFinite(safeAmount)) {
    return 'TSh 0';
  }

  return `TSh ${wholeTzsFormatter.format(safeAmount)}`;
}

export function formatDate(value, options = {}) {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const formatter = new Intl.DateTimeFormat('en-TZ', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options
  });

  return formatter.format(date);
}

export function parseSafeNumber(value, fallback = 0) {
  const safeFallback = Number.isFinite(Number(fallback)) ? Number(fallback) : 0;

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : safeFallback;
  }

  if (typeof value !== 'string') {
    return safeFallback;
  }

  const normalized = value
    .trim()
    .replace(/^TSh\s*/i, '')
    .replace(/,/g, '');

  if (normalized.length === 0) {
    return safeFallback;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : safeFallback;
}
