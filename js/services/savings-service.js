import { getFirestoreContext } from '../firebase/firestore.js';
import { validateSavingsGoal } from '../utils/phase3-validation.js';

export class SavingsGoalValidationError extends Error {
  constructor(errors) {
    super('Please correct the savings goal before saving.');
    this.name = 'SavingsGoalValidationError';
    this.errors = errors;
  }
}

function validateGoal(goal) {
  const result = validateSavingsGoal(goal);
  if (!result.valid) {
    throw new SavingsGoalValidationError(result.errors);
  }
}

function serializeGoal(goal) {
  return {
    title: goal.title.trim(),
    targetAmount: Number(goal.targetAmount),
    targetDate: goal.targetDate instanceof Date
      ? `${goal.targetDate.getFullYear()}-${String(goal.targetDate.getMonth() + 1).padStart(2, '0')}-${String(goal.targetDate.getDate()).padStart(2, '0')}`
      : goal.targetDate,
    notes: typeof goal.notes === 'string' ? goal.notes.trim() : ''
  };
}

export async function createSavingsGoal(userId, goal) {
  validateGoal(goal);
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = await sdk.addDoc(
    sdk.collection(db, 'users', userId, 'savingsGoals'),
    {
      ...serializeGoal(goal),
      currentAmount: 0,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    }
  );

  return reference.id;
}

export async function listSavingsGoals(userId) {
  const { db, sdk } = await getFirestoreContext(userId);
  const snapshot = await sdk.getDocs(sdk.collection(db, 'users', userId, 'savingsGoals'));

  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((left, right) => String(left.targetDate || '').localeCompare(String(right.targetDate || '')));
}

export async function subscribeSavingsGoals(userId, onData, onError) {
  if (typeof onData !== 'function') {
    throw new TypeError('A savings goal update callback is required.');
  }

  const { db, sdk } = await getFirestoreContext(userId);
  return sdk.onSnapshot(
    sdk.collection(db, 'users', userId, 'savingsGoals'),
    (snapshot) => {
      const goals = snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((left, right) => String(left.targetDate || '').localeCompare(String(right.targetDate || '')));
      onData(goals);
    },
    onError
  );
}

export async function getSavingsGoal(userId, goalId) {
  const { db, sdk } = await getFirestoreContext(userId);
  const snapshot = await sdk.getDoc(sdk.doc(db, 'users', userId, 'savingsGoals', goalId));

  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function updateSavingsGoal(userId, goalId, goal) {
  validateGoal(goal);
  const { db, sdk } = await getFirestoreContext(userId);

  await sdk.updateDoc(sdk.doc(db, 'users', userId, 'savingsGoals', goalId), {
    ...serializeGoal(goal),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function addSavingsMoney(userId, goalId, amount) {
  const safeAmount = Number(amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new RangeError('Savings contribution must be greater than zero.');
  }

  const { db, sdk } = await getFirestoreContext(userId);
  const reference = sdk.doc(db, 'users', userId, 'savingsGoals', goalId);

  await sdk.runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) {
      throw new Error('Savings goal was not found.');
    }

    const currentAmount = Number(snapshot.data().currentAmount) || 0;
    transaction.update(reference, {
      currentAmount: currentAmount + safeAmount,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function deleteSavingsGoal(userId, goalId) {
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.deleteDoc(sdk.doc(db, 'users', userId, 'savingsGoals', goalId));
}
