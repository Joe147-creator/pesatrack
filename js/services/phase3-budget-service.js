import { getFirestoreContext } from '../firebase/firestore.js';
import { validateBudgetRecord } from '../utils/phase3-validation.js';
import { evaluateBudgetAlerts } from './budget-service.js';

export class Phase3BudgetValidationError extends Error {
  constructor(errors) {
    super('Please correct the budget before saving.');
    this.name = 'Phase3BudgetValidationError';
    this.errors = errors;
  }
}

function validateBudget(budget) {
  const result = validateBudgetRecord(budget);
  if (!result.valid) {
    throw new Phase3BudgetValidationError(result.errors);
  }
}

function serializeBudget(budget) {
  return {
    title: typeof budget.title === 'string' ? budget.title.trim() : '',
    amount: Number(budget.amount),
    category: budget.category,
    period: budget.period
  };
}

export { evaluateBudgetAlerts };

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

export async function subscribeBudgets(userId, onData, onError) {
  if (typeof onData !== 'function') {
    throw new TypeError('A budget update callback is required.');
  }
  const { db, sdk } = await getFirestoreContext(userId);
  return sdk.onSnapshot(
    sdk.collection(db, 'users', userId, 'budgets'),
    (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
    onError
  );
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
