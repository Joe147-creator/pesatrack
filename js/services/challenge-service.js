import { getFirestoreContext } from '../firebase/firestore.js';
import { validateSavingsGoal } from '../utils/phase3-validation.js';

const MILESTONES = Object.freeze([25, 50, 75, 100]);

function isValidDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) {
    return false;
  }
  const [, year, month, day] = match.map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year
    && date.getMonth() === month - 1
    && date.getDate() === day;
}

function validateChallenge(challenge) {
  const result = validateSavingsGoal({
    title: challenge?.title,
    targetAmount: challenge?.targetAmount,
    targetDate: challenge?.targetDate
  });
  if (!result.valid) {
    const error = new Error('Please correct the challenge details.');
    error.errors = result.errors;
    throw error;
  }
  if (!isValidDate(challenge.startDate)
    || challenge.startDate > challenge.targetDate) {
    const error = new Error('Choose a valid challenge start date before its target date.');
    error.errors = { startDate: 'Choose a valid start date.' };
    throw error;
  }
}

export async function createSavingsChallenge(userId, challenge) {
  validateChallenge(challenge);
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = await sdk.addDoc(
    sdk.collection(db, 'users', userId, 'challenges'),
    {
      title: challenge.title.trim(),
      targetAmount: Number(challenge.targetAmount),
      currentAmount: 0,
      startDate: challenge.startDate,
      targetDate: challenge.targetDate,
      milestonesReached: [],
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    }
  );
  return reference.id;
}

export async function subscribeSavingsChallenges(userId, onData, onError) {
  if (typeof onData !== 'function') {
    throw new TypeError('A savings challenge callback is required.');
  }
  const { db, sdk } = await getFirestoreContext(userId);
  return sdk.onSnapshot(
    sdk.collection(db, 'users', userId, 'challenges'),
    (snapshot) => onData(snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .sort((left, right) => String(left.targetDate || '').localeCompare(String(right.targetDate || '')))),
    onError
  );
}

export async function addChallengeContribution(userId, challengeId, amount) {
  const safeAmount = Number(amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new RangeError('Challenge contribution must be greater than zero.');
  }

  const { db, sdk } = await getFirestoreContext(userId);
  const reference = sdk.doc(db, 'users', userId, 'challenges', challengeId);
  return sdk.runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) {
      throw new Error('Savings challenge was not found.');
    }
    const challenge = snapshot.data();
    const previous = Number(challenge.currentAmount) || 0;
    const currentAmount = previous + safeAmount;
    const targetAmount = Number(challenge.targetAmount);
    const oldPercent = targetAmount > 0 ? (previous / targetAmount) * 100 : 0;
    const newPercent = targetAmount > 0 ? (currentAmount / targetAmount) * 100 : 0;
    const reached = Array.isArray(challenge.milestonesReached)
      ? challenge.milestonesReached
      : [];
    const milestones = MILESTONES.filter((milestone) => (
      oldPercent < milestone && newPercent >= milestone && !reached.includes(milestone)
    ));

    transaction.update(reference, {
      currentAmount,
      milestonesReached: [...new Set([...reached, ...milestones])],
      updatedAt: sdk.serverTimestamp()
    });
    return { currentAmount, milestones, complete: currentAmount >= targetAmount };
  });
}

export async function updateSavingsChallenge(userId, challengeId, challenge) {
  validateChallenge(challenge);
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.updateDoc(sdk.doc(db, 'users', userId, 'challenges', challengeId), {
    title: challenge.title.trim(),
    targetAmount: Number(challenge.targetAmount),
    startDate: challenge.startDate,
    targetDate: challenge.targetDate,
    updatedAt: sdk.serverTimestamp()
  });
}

export async function deleteSavingsChallenge(userId, challengeId) {
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.deleteDoc(sdk.doc(db, 'users', userId, 'challenges', challengeId));
}
