import { getFirestoreContext } from '../firebase/firestore.js';
import { validateFinancialRecord } from '../utils/validation.js';

const TRANSACTION_TYPES = new Set(['income', 'expenses']);

export class RecordValidationError extends Error {
  constructor(errors) {
    super('Please correct the financial record before saving.');
    this.name = 'RecordValidationError';
    this.errors = errors;
  }
}

function assertType(type) {
  if (!TRANSACTION_TYPES.has(type)) {
    throw new TypeError('Transaction type must be "income" or "expenses".');
  }
}

function validateRecord(record, type) {
  const result = validateFinancialRecord(record, type === 'income' ? 'income' : 'expense');
  if (!result.valid) {
    throw new RecordValidationError(result.errors);
  }
}

function serializeRecord(record) {
  const date = record.date instanceof Date
    ? `${record.date.getFullYear()}-${String(record.date.getMonth() + 1).padStart(2, '0')}-${String(record.date.getDate()).padStart(2, '0')}`
    : record.date;

  return {
    title: record.title.trim(),
    amount: Number(record.amount),
    category: record.category,
    paymentMethod: record.paymentMethod,
    date
  };
}

export async function createTransaction(userId, type, record) {
  assertType(type);
  validateRecord(record, type);
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = await sdk.addDoc(
    sdk.collection(db, 'users', userId, type),
    {
      ...serializeRecord(record),
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    }
  );

  return reference.id;
}

export async function listTransactions(userId, type) {
  assertType(type);
  const { db, sdk } = await getFirestoreContext(userId);
  const snapshot = await sdk.getDocs(sdk.collection(db, 'users', userId, type));

  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')));
}

export async function getTransaction(userId, type, transactionId) {
  assertType(type);
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = sdk.doc(db, 'users', userId, type, transactionId);
  const snapshot = await sdk.getDoc(reference);

  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function updateTransaction(userId, type, transactionId, record) {
  assertType(type);
  validateRecord(record, type);
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = sdk.doc(db, 'users', userId, type, transactionId);

  await sdk.updateDoc(reference, {
    ...serializeRecord(record),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function deleteTransaction(userId, type, transactionId) {
  assertType(type);
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.deleteDoc(sdk.doc(db, 'users', userId, type, transactionId));
}

export const createIncome = (userId, record) => createTransaction(userId, 'income', record);
export const listIncome = (userId) => listTransactions(userId, 'income');
export const getIncome = (userId, incomeId) => getTransaction(userId, 'income', incomeId);
export const updateIncome = (userId, incomeId, record) => (
  updateTransaction(userId, 'income', incomeId, record)
);
export const deleteIncome = (userId, incomeId) => deleteTransaction(userId, 'income', incomeId);

export const createExpense = (userId, record) => createTransaction(userId, 'expenses', record);
export const listExpenses = (userId) => listTransactions(userId, 'expenses');
export const getExpense = (userId, expenseId) => getTransaction(userId, 'expenses', expenseId);
export const updateExpense = (userId, expenseId, record) => (
  updateTransaction(userId, 'expenses', expenseId, record)
);
export const deleteExpense = (userId, expenseId) => deleteTransaction(userId, 'expenses', expenseId);
