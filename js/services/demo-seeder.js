import { getFirestoreContext } from '../firebase/firestore.js';

const DEMO_DOCUMENT = 'tanzania-classroom-v1';

const DEMO_DATA = Object.freeze({
  label: 'PesaTrack Tanzanian classroom sample',
  isDemoData: true,
  currency: 'TZS',
  income: [
    { title: 'Monthly salary', source: 'Example employer', amount: 1250000, category: 'Salary', paymentMethod: 'Bank Transfer', date: '2026-01-01' },
    { title: 'Weekend tailoring', source: 'Example side business', amount: 180000, category: 'Business', paymentMethod: 'M-Pesa', date: '2026-01-08' },
    { title: 'Freelance design', source: 'Example client', amount: 250000, category: 'Freelance', paymentMethod: 'Tigo Pesa', date: '2026-01-17' }
  ],
  expenses: [
    { title: 'Market shopping', amount: 145000, category: 'Market & groceries', paymentMethod: 'Cash', date: '2026-01-03' },
    { title: 'Daladala fares', amount: 42000, category: 'Bodaboda & daladala', paymentMethod: 'Cash', date: '2026-01-05' },
    { title: 'LUKU tokens', amount: 65000, category: 'Electricity (LUKU)', paymentMethod: 'M-Pesa', date: '2026-01-10' },
    { title: 'School fees', amount: 210000, category: 'School fees', paymentMethod: 'Bank Transfer', date: '2026-01-19' }
  ],
  budgets: [
    { title: 'Monthly household plan', amount: 800000, category: 'All categories', period: '2026-01' },
    { title: 'Market & groceries', amount: 260000, category: 'Market & groceries', period: '2026-01' }
  ],
  savingsGoals: [
    { title: 'Emergency fund', targetAmount: 1000000, currentAmount: 300000, targetDate: '2026-12-31' }
  ]
});

export async function seedTanzanianDemoData(userId) {
  const { db, sdk } = await getFirestoreContext(userId);
  const reference = sdk.doc(db, 'users', userId, 'demoData', DEMO_DOCUMENT);

  return sdk.runTransaction(db, async (transaction) => {
    const existing = await transaction.get(reference);
    if (existing.exists()) {
      return { created: false, path: `users/${userId}/demoData/${DEMO_DOCUMENT}` };
    }
    transaction.set(reference, {
      ...DEMO_DATA,
      createdAt: sdk.serverTimestamp()
    });
    return { created: true, path: `users/${userId}/demoData/${DEMO_DOCUMENT}` };
  });
}
