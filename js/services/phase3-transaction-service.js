import { getFirestoreContext } from '../firebase/firestore.js';
import { validateFinancialRecord } from '../utils/phase3-validation.js';

const TYPES = new Set(['income', 'expenses']);

export class Phase3RecordValidationError extends Error {
  constructor(errors) {
    super('Please correct the financial record before saving.');
    this.name = 'Phase3RecordValidationError';
    this.errors = errors;
  }
}

function assertType(type) {
  if (!TYPES.has(type)) {
    throw new TypeError('Transaction type must be "income" or "expenses".');
  }
}

function validateRecord(record, type) {
  const result = validateFinancialRecord(record, type === 'income' ? 'income' : 'expense');
  if (!result.valid) {
    throw new Phase3RecordValidationError(result.errors);
  }
}

function serializeRecord(record, type) {
  const date = record.date instanceof Date
    ? `${record.date.getFullYear()}-${String(record.date.getMonth() + 1).padStart(2, '0')}-${String(record.date.getDate()).padStart(2, '0')}`
    : record.date;
  const data = {
    title: record.title.trim(),
    amount: Number(record.amount),
    category: record.category,
    paymentMethod: record.paymentMethod,
    date
  };
  if (type === 'income') {
    data.source = record.source.trim();
  }
  return data;
}

export async function createTransaction(userId, type, record) {
  assertType(type);
  validateRecord(record, type);
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = await sdk.addDoc(
    sdk.collection(db, 'users', userId, type),
    {
      ...serializeRecord(record, type),
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    }
  );
  return reference.id;
}

export async function subscribeTransactions(userId, type, onData, onError) {
  assertType(type);
  if (typeof onData !== 'function') {
    throw new TypeError('A transaction update callback is required.');
  }
  const { db, sdk } = await getFirestoreContext(userId);
  return sdk.onSnapshot(
    sdk.collection(db, 'users', userId, type),
    (snapshot) => {
      const records = snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')));
      onData(records);
    },
    onError
  );
}

export async function updateTransaction(userId, type, transactionId, record) {
  assertType(type);
  validateRecord(record, type);
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.updateDoc(sdk.doc(db, 'users', userId, type, transactionId), {
    ...serializeRecord(record, type),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function deleteTransaction(userId, type, transactionId) {
  assertType(type);
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.deleteDoc(sdk.doc(db, 'users', userId, type, transactionId));
}

export const createIncome = (userId, record) => createTransaction(userId, 'income', record);
export const subscribeIncome = (userId, onData, onError) => (
  subscribeTransactions(userId, 'income', onData, onError)
);
export const updateIncome = (userId, recordId, record) => (
  updateTransaction(userId, 'income', recordId, record)
);
export const deleteIncome = (userId, recordId) => deleteTransaction(userId, 'income', recordId);

export const createExpense = (userId, record) => createTransaction(userId, 'expenses', record);
export const subscribeExpenses = (userId, onData, onError) => (
  subscribeTransactions(userId, 'expenses', onData, onError)
);
export const updateExpense = (userId, recordId, record) => (
  updateTransaction(userId, 'expenses', recordId, record)
);
export const deleteExpense = (userId, recordId) => deleteTransaction(userId, 'expenses', recordId);
