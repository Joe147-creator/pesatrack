import { getFirestoreContext } from '../firebase/firestore.js';
import { validateFinancialRecord } from '../utils/phase3-validation.js';

const FREQUENCIES = new Set(['daily', 'weekly', 'monthly', 'yearly']);
const TRANSACTION_TYPES = new Set(['income', 'expenses']);

function dateParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) {
    return null;
  }
  const [, year, month, day] = match.map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return { year, month, day };
}

function validDate(value) {
  return dateParts(value) !== null;
}

export function nextRecurringDate(value, frequency) {
  const parts = dateParts(value);
  if (!parts || !FREQUENCIES.has(frequency)) {
    throw new TypeError('A valid date and recurrence frequency are required.');
  }

  const date = new Date(parts.year, parts.month - 1, parts.day);
  if (frequency === 'daily') {
    date.setDate(date.getDate() + 1);
  } else if (frequency === 'weekly') {
    date.setDate(date.getDate() + 7);
  } else {
    const monthOffset = frequency === 'yearly' ? 12 : 1;
    const targetMonth = date.getMonth() + monthOffset;
    const lastDay = new Date(date.getFullYear(), targetMonth + 1, 0).getDate();
    date.setDate(1);
    date.setMonth(targetMonth);
    date.setDate(Math.min(parts.day, lastDay));
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function validateSchedule(schedule) {
  if (!TRANSACTION_TYPES.has(schedule?.type)) {
    throw new TypeError('Choose income or expenses for this recurring item.');
  }
  if (!FREQUENCIES.has(schedule?.frequency)) {
    throw new TypeError('Choose a valid recurrence frequency.');
  }
  if (!validDate(schedule.nextDueDate)) {
    throw new TypeError('Choose a valid next due date.');
  }
  const transaction = {
    title: schedule.title,
    amount: schedule.amount,
    category: schedule.category,
    paymentMethod: schedule.paymentMethod,
    date: schedule.nextDueDate,
    source: schedule.source
  };
  const result = validateFinancialRecord(
    transaction,
    schedule.type === 'income' ? 'income' : 'expense'
  );
  if (!result.valid) {
    const error = new Error('Please correct the recurring item before saving.');
    error.errors = result.errors;
    throw error;
  }
}

function serializeSchedule(schedule) {
  return {
    type: schedule.type,
    title: schedule.title.trim(),
    source: schedule.type === 'income' ? schedule.source.trim() : '',
    amount: Number(schedule.amount),
    category: schedule.category,
    paymentMethod: schedule.paymentMethod,
    frequency: schedule.frequency,
    nextDueDate: schedule.nextDueDate,
    active: schedule.active !== false
  };
}

export async function createRecurringSchedule(userId, schedule) {
  validateSchedule(schedule);
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = await sdk.addDoc(
    sdk.collection(db, 'users', userId, 'recurring'),
    {
      ...serializeSchedule(schedule),
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    }
  );
  return reference.id;
}

export async function subscribeRecurringSchedules(userId, onData, onError) {
  if (typeof onData !== 'function') {
    throw new TypeError('A recurring schedule callback is required.');
  }
  const { db, sdk } = await getFirestoreContext(userId);
  return sdk.onSnapshot(
    sdk.collection(db, 'users', userId, 'recurring'),
    (snapshot) => {
      const schedules = snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((left, right) => String(left.nextDueDate || '').localeCompare(String(right.nextDueDate || '')));
      onData(schedules);
    },
    onError
  );
}

export async function updateRecurringSchedule(userId, scheduleId, schedule) {
  validateSchedule(schedule);
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.updateDoc(sdk.doc(db, 'users', userId, 'recurring', scheduleId), {
    ...serializeSchedule(schedule),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function setRecurringActive(userId, scheduleId, active) {
  if (typeof active !== 'boolean') {
    throw new TypeError('Recurring schedule active state must be boolean.');
  }
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.updateDoc(sdk.doc(db, 'users', userId, 'recurring', scheduleId), {
    active,
    updatedAt: sdk.serverTimestamp()
  });
}

export async function deleteRecurringSchedule(userId, scheduleId) {
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.deleteDoc(sdk.doc(db, 'users', userId, 'recurring', scheduleId));
}

export async function postRecurringOccurrence(userId, scheduleId) {
  const { db, sdk } = await getFirestoreContext(userId);
  const scheduleRef = sdk.doc(db, 'users', userId, 'recurring', scheduleId);
  const today = new Date();
  const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return sdk.runTransaction(db, async (transaction) => {
    const scheduleSnapshot = await transaction.get(scheduleRef);
    if (!scheduleSnapshot.exists()) {
      throw new Error('Recurring schedule was not found.');
    }

    const schedule = scheduleSnapshot.data();
    if (!TRANSACTION_TYPES.has(schedule.type)
      || !FREQUENCIES.has(schedule.frequency)
      || !validDate(schedule.nextDueDate)) {
      throw new Error('This recurring schedule is invalid and cannot be posted.');
    }
    if (schedule.active === false) {
      return { status: 'inactive' };
    }
    if (schedule.nextDueDate > todayString) {
      return { status: 'not-due', nextDueDate: schedule.nextDueDate };
    }

    const transactionId = `recurring_${scheduleId}_${schedule.nextDueDate}`;
    const recordRef = sdk.doc(db, 'users', userId, schedule.type, transactionId);
    const existingRecord = await transaction.get(recordRef);
    const nextDueDate = nextRecurringDate(schedule.nextDueDate, schedule.frequency);

    if (existingRecord.exists()) {
      transaction.update(scheduleRef, {
        nextDueDate,
        updatedAt: sdk.serverTimestamp()
      });
      return { status: 'already-posted', nextDueDate };
    }

    transaction.set(recordRef, {
      title: schedule.title,
      source: schedule.source || '',
      amount: Number(schedule.amount),
      category: schedule.category,
      paymentMethod: schedule.paymentMethod,
      date: schedule.nextDueDate,
      recurringId: scheduleId,
      recurringOccurrenceDate: schedule.nextDueDate,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
    transaction.update(scheduleRef, {
      nextDueDate,
      updatedAt: sdk.serverTimestamp()
    });
    return {
      status: 'posted',
      transactionId,
      postedDate: schedule.nextDueDate,
      nextDueDate
    };
  });
}
