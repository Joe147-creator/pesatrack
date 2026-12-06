export const INCOME_CATEGORIES = Object.freeze([
  'Salary',
  'Business',
  'Freelance',
  'Investment',
  'Gift',
  'Other'
]);

export const EXPENSE_CATEGORIES = Object.freeze([
  'Food',
  'Transport',
  'Housing',
  'Utilities',
  'Health',
  'Education',
  'Shopping',
  'Entertainment',
  'Personal care',
  'Debt payment',
  'Other'
]);

export const PAYMENT_METHODS = Object.freeze([
  'Cash',
  'Mobile money',
  'Bank transfer',
  'Card',
  'Other'
]);

function isValidCalendarDate(value) {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime());
  }

  if (typeof value !== 'string' || value.trim() === '') {
    return false;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));

  return date.getFullYear() === Number(year)
    && date.getMonth() === Number(month) - 1
    && date.getDate() === Number(day);
}

export function validateEmail(email) {
  const value = typeof email === 'string' ? email.trim() : '';
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  return {
    valid,
    errors: valid ? {} : { email: 'Enter a valid email address.' }
  };
}

export function validatePassword(password) {
  const valid = typeof password === 'string'
    && password.length >= 8
    && /[A-Za-z]/.test(password)
    && /\d/.test(password);

  return {
    valid,
    errors: valid
      ? {}
      : { password: 'Use at least 8 characters, including a letter and a number.' }
  };
}

export function validateFinancialRecord(record, type = 'expense') {
  const errors = {};
  const value = record && typeof record === 'object' ? record : {};
  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  const amount = typeof value.amount === 'number' ? value.amount : Number(value.amount);

  if (!title) {
    errors.title = 'Enter a title.';
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Enter an amount greater than zero.';
  }

  if (!categories.includes(value.category)) {
    errors.category = `Choose a valid ${type} category.`;
  }

  if (!PAYMENT_METHODS.includes(value.paymentMethod)) {
    errors.paymentMethod = 'Choose a valid payment method.';
  }

  if (!isValidCalendarDate(value.date)) {
    errors.date = 'Enter a valid date.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateBudgetRecord(record) {
  const errors = {};
  const value = record && typeof record === 'object' ? record : {};
  const amount = typeof value.amount === 'number' ? value.amount : Number(value.amount);

  if (typeof value.title === 'string' && value.title.trim().length === 0) {
    errors.title = 'Budget title cannot be empty.';
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Enter a budget amount greater than zero.';
  }

  if (!EXPENSE_CATEGORIES.includes(value.category)) {
    errors.category = 'Choose a valid expense category.';
  }

  if (typeof value.period !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value.period)) {
    errors.period = 'Choose a valid budget month (YYYY-MM).';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
