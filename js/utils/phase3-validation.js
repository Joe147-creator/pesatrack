import {
  EXPENSE_CATEGORIES as BASE_EXPENSE_CATEGORIES,
  INCOME_CATEGORIES as BASE_INCOME_CATEGORIES,
  PAYMENT_METHODS as BASE_PAYMENT_METHODS,
  validateEmail,
  validatePassword
} from './validation.js';

export const INCOME_CATEGORIES = Object.freeze([
  ...BASE_INCOME_CATEGORIES,
  'Remittance',
  'Pension',
  'Rental income'
]);

export const EXPENSE_CATEGORIES = Object.freeze([
  ...BASE_EXPENSE_CATEGORIES.slice(0, 1),
  'Market & groceries',
  BASE_EXPENSE_CATEGORIES[1],
  'Bodaboda & daladala',
  BASE_EXPENSE_CATEGORIES[2],
  'Rent',
  BASE_EXPENSE_CATEGORIES[3],
  'Electricity (LUKU)',
  'Water',
  'Airtime & data',
  'Mobile money fees',
  BASE_EXPENSE_CATEGORIES[4],
  'School fees',
  ...BASE_EXPENSE_CATEGORIES.slice(5)
]);

export const PAYMENT_METHODS = Object.freeze([
  'Cash',
  'M-Pesa',
  'Tigo Pesa',
  'Airtel Money',
  'HaloPesa',
  'Bank Transfer',
  ...BASE_PAYMENT_METHODS.filter((method) => ![
    'Cash',
    'Bank transfer'
  ].includes(method))
]);

function isValidCalendarDate(value) {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime());
  }
  if (typeof value !== 'string') {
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

export function validateFinancialRecord(record, type = 'expense') {
  const errors = {};
  const value = record && typeof record === 'object' ? record : {};
  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const amount = typeof value.amount === 'number' ? value.amount : Number(value.amount);

  if (typeof value.title !== 'string' || value.title.trim() === '') {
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
  if (type === 'income' && (typeof value.source !== 'string' || value.source.trim() === '')) {
    errors.source = 'Enter an income source.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateBudgetRecord(record) {
  const errors = {};
  const value = record && typeof record === 'object' ? record : {};
  const amount = typeof value.amount === 'number' ? value.amount : Number(value.amount);

  if (typeof value.title === 'string' && value.title.trim() === '') {
    errors.title = 'Budget title cannot be empty.';
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Enter a budget amount greater than zero.';
  }
  if (value.category !== 'All categories' && !EXPENSE_CATEGORIES.includes(value.category)) {
    errors.category = 'Choose a valid expense category.';
  }
  if (typeof value.period !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value.period)) {
    errors.period = 'Choose a valid budget month (YYYY-MM).';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateSavingsGoal(goal) {
  const errors = {};
  const value = goal && typeof goal === 'object' ? goal : {};
  const targetAmount = typeof value.targetAmount === 'number'
    ? value.targetAmount
    : Number(value.targetAmount);

  if (typeof value.title !== 'string' || value.title.trim() === '') {
    errors.title = 'Enter a savings goal name.';
  }
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    errors.targetAmount = 'Enter a target greater than zero.';
  }
  if (!isValidCalendarDate(value.targetDate)) {
    errors.targetDate = 'Choose a valid target date.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export { validateEmail, validatePassword };
