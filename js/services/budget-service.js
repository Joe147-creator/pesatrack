import { getFirestoreContext } from '../firebase/firestore.js';
import { validateBudgetRecord } from '../utils/validation.js';

const ALERT_THRESHOLDS = Object.freeze([
  { percent: 50, label: '50%', level: 'notice' },
  { percent: 80, label: '80%', level: 'warning' },
  { percent: 100, label: '100%', level: 'critical' },
  { percent: Infinity, label: '>100%', level: 'exceeded' }
]);

export class BudgetValidationError extends Error {
  constructor(errors) {
    super('Please correct the budget before saving.');
    this.name = 'BudgetValidationError';
    this.errors = errors;
  }
}

function validateBudget(budget) {
  const result = validateBudgetRecord(budget);
  if (!result.valid) {
    throw new BudgetValidationError(result.errors);
  }
}

function serializeBudget(budget) {
  const serialized = {
    amount: Number(budget.amount),
    category: budget.category,
    period: budget.period
  };

  if (typeof budget.title === 'string' && budget.title.trim()) {
    serialized.title = budget.title.trim();
  }

  return serialized;
}

export function evaluateBudgetAlerts(spent, budget) {
  const safeSpent = Number(spent);
  const safeBudget = Number(budget);

  if (!Number.isFinite(safeSpent) || safeSpent < 0
    || !Number.isFinite(safeBudget) || safeBudget <= 0) {
    return [];
  }

  const usagePercent = (safeSpent / safeBudget) * 100;
  const alerts = ALERT_THRESHOLDS.filter((threshold) => (
    threshold.percent === Infinity
      ? usagePercent > 100
      : usagePercent >= threshold.percent
  )).map(({ label, level, percent }) => ({
    threshold: label,
    level,
    usagePercent,
    percent: percent === Infinity ? null : percent
  }));

  return alerts;
}

export async function createBudget(userId, budget) {
  validateBudget(budget);
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = await sdk.addDoc(
    sdk.collection(db, 'users', userId, 'budgets'),
    {
      ...serializeBudget(budget),
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    }
  );

  return reference.id;
}

export async function listBudgets(userId) {
  const { db, sdk } = await getFirestoreContext(userId);
  const snapshot = await sdk.getDocs(sdk.collection(db, 'users', userId, 'budgets'));

  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function getBudget(userId, budgetId) {
  const { db, sdk } = await getFirestoreContext(userId);
  const snapshot = await sdk.getDoc(sdk.doc(db, 'users', userId, 'budgets', budgetId));

  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function updateBudget(userId, budgetId, budget) {
  validateBudget(budget);
  const { db, sdk } = await getFirestoreContext(userId);

  await sdk.updateDoc(sdk.doc(db, 'users', userId, 'budgets', budgetId), {
    ...serializeBudget(budget),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function deleteBudget(userId, budgetId) {
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.deleteDoc(sdk.doc(db, 'users', userId, 'budgets', budgetId));
}
