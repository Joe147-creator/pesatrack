import { getFirestoreContext } from '../firebase/firestore.js';
import { getUserPreferences } from './preferences-service.js';
import { evaluateBudgetAlerts } from './phase3-budget-service.js';

function safeAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function todayString() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function notificationId(dedupeKey) {
  return encodeURIComponent(dedupeKey).slice(0, 200);
}

export async function subscribeNotifications(userId, onData, onError) {
  if (typeof onData !== 'function') {
    throw new TypeError('A notification update callback is required.');
  }
  const { db, sdk } = await getFirestoreContext(userId);
  return sdk.onSnapshot(
    sdk.collection(db, 'users', userId, 'notifications'),
    (snapshot) => {
      const notifications = snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((left, right) => {
          const leftDate = left.createdAt?.toMillis?.() || 0;
          const rightDate = right.createdAt?.toMillis?.() || 0;
          return rightDate - leftDate;
        });
      onData(notifications);
    },
    onError
  );
}

export async function createNotificationIfMissing(userId, notification) {
  if (!notification?.dedupeKey || !notification.title || !notification.message) {
    throw new TypeError('A notification needs a deduplication key, title, and message.');
  }
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = sdk.doc(
    db,
    'users',
    userId,
    'notifications',
    notificationId(notification.dedupeKey)
  );
  return sdk.runTransaction(db, async (transaction) => {
    const existing = await transaction.get(reference);
    if (existing.exists()) {
      return false;
    }
    transaction.set(reference, {
      title: notification.title,
      message: notification.message,
      level: notification.level || 'Informational',
      sourceType: notification.sourceType || 'system',
      sourceId: notification.sourceId || '',
      isRead: false,
      dedupeKey: notification.dedupeKey,
      createdAt: sdk.serverTimestamp()
    });
    return true;
  });
}

export async function markNotificationRead(userId, notificationIdValue) {
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.updateDoc(
    sdk.doc(db, 'users', userId, 'notifications', notificationIdValue),
    { isRead: true, readAt: sdk.serverTimestamp() }
  );
}

export async function markAllNotificationsRead(userId) {
  const { db, sdk } = await getFirestoreContext(userId);
  const snapshot = await sdk.getDocs(sdk.collection(db, 'users', userId, 'notifications'));
  const unread = snapshot.docs.filter((item) => item.data().isRead !== true);

  for (let offset = 0; offset < unread.length; offset += 450) {
    const batch = sdk.writeBatch(db);
    unread.slice(offset, offset + 450).forEach((item) => {
      batch.update(item.ref, { isRead: true, readAt: sdk.serverTimestamp() });
    });
    await batch.commit();
  }
  return unread.length;
}

export async function deleteNotification(userId, notificationIdValue) {
  const { db, sdk } = await getFirestoreContext(userId);
  await sdk.deleteDoc(sdk.doc(db, 'users', userId, 'notifications', notificationIdValue));
}

export async function synchronizeFinancialNotifications(userId) {
  const preferences = await getUserPreferences(userId);
  if (!preferences.notificationsEnabled) {
    return { created: 0, disabled: true };
  }

  const { db, sdk } = await getFirestoreContext(userId);
  const [budgetSnapshot, expenseSnapshot, recurringSnapshot] = await Promise.all([
    sdk.getDocs(sdk.collection(db, 'users', userId, 'budgets')),
    sdk.getDocs(sdk.collection(db, 'users', userId, 'expenses')),
    sdk.getDocs(sdk.collection(db, 'users', userId, 'recurring'))
  ]);
  const expenses = expenseSnapshot.docs.map((item) => item.data());
  const dueTodayOrEarlier = todayString();
  let created = 0;

  for (const budgetDocument of budgetSnapshot.docs) {
    const budget = { id: budgetDocument.id, ...budgetDocument.data() };
    const spent = expenses
      .filter((record) => record.date?.startsWith(budget.period))
      .filter((record) => budget.category === 'All categories' || record.category === budget.category)
      .reduce((sum, record) => sum + safeAmount(record.amount), 0);
    const alerts = evaluateBudgetAlerts(spent, safeAmount(budget.amount));
    if (alerts.length === 0) {
      continue;
    }
    const alert = alerts[alerts.length - 1];
    const level = alert.level === 'exceeded' || alert.level === 'critical'
      ? 'Critical'
      : alert.level === 'warning' ? 'Warning' : 'Informational';
    const wasCreated = await createNotificationIfMissing(userId, {
      dedupeKey: `budget:${budget.id}:${budget.period}:${alert.threshold}`,
      title: `${budget.category} budget ${alert.threshold}`,
      message: alert.level === 'exceeded'
        ? `${budget.category} spending has exceeded its budget for ${budget.period}.`
        : `${budget.category} spending has reached ${alert.threshold} of its budget for ${budget.period}.`,
      level,
      sourceType: 'budget',
      sourceId: budget.id
    });
    if (wasCreated) {
      created += 1;
    }
  }

  for (const scheduleDocument of recurringSnapshot.docs) {
    const schedule = { id: scheduleDocument.id, ...scheduleDocument.data() };
    if (schedule.active === false || !schedule.nextDueDate || schedule.nextDueDate > dueTodayOrEarlier) {
      continue;
    }
    const wasCreated = await createNotificationIfMissing(userId, {
      dedupeKey: `recurring:${schedule.id}:${schedule.nextDueDate}`,
      title: 'Recurring item due',
      message: `${schedule.title} is scheduled for ${schedule.nextDueDate}. Review it before recording the occurrence.`,
      level: 'Informational',
      sourceType: 'recurring',
      sourceId: schedule.id
    });
    if (wasCreated) {
      created += 1;
    }
  }

  return { created, disabled: false };
}
