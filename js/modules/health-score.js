function clamp(value, minimum = 0, maximum = 100) {
  return Math.min(maximum, Math.max(minimum, value));
}

function amountOf(record) {
  const amount = Number(record?.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

export function calculateHealthScore({
  income = [],
  expenses = [],
  budgets = [],
  savingsGoals = [],
  month,
  monthlyExpenses
} = {}) {
  const periodIncome = month
    ? income.filter((record) => record.date?.startsWith(month))
    : income;
  const periodExpenses = monthlyExpenses || (month
    ? expenses.filter((record) => record.date?.startsWith(month))
    : expenses);
  const periodBudgets = month
    ? budgets.filter((budget) => budget.period === month)
    : budgets;
  const totalIncome = periodIncome.reduce((sum, record) => sum + amountOf(record), 0);
  const totalExpenses = periodExpenses.reduce((sum, record) => sum + amountOf(record), 0);
  const totalBudget = periodBudgets.reduce((sum, budget) => sum + amountOf(budget), 0);
  const budgetUsage = totalBudget > 0 ? totalExpenses / totalBudget : null;
  const budgetAdherence = budgetUsage === null
    ? 50
    : budgetUsage <= 0.5
      ? 100
      : budgetUsage <= 0.8
        ? 100 - ((budgetUsage - 0.5) / 0.3) * 25
        : budgetUsage <= 1
          ? 75 - ((budgetUsage - 0.8) / 0.2) * 35
          : clamp(40 - ((budgetUsage - 1) / 0.5) * 40);

  const savingsRate = totalIncome > 0
    ? ((totalIncome - totalExpenses) / totalIncome) * 100
    : null;
  const savingsScore = savingsRate === null ? 50 : clamp((savingsRate / 20) * 100);

  const monthlyTotals = new Map();
  expenses.forEach((record) => {
    const month = typeof record.date === 'string' ? record.date.slice(0, 7) : '';
    if (month) {
      monthlyTotals.set(month, (monthlyTotals.get(month) || 0) + amountOf(record));
    }
  });
  const spendingMonths = [...monthlyTotals.values()];
  let spendingConsistency = 50;
  if (spendingMonths.length >= 2) {
    const mean = spendingMonths.reduce((sum, value) => sum + value, 0) / spendingMonths.length;
    if (mean === 0) {
      spendingConsistency = 100;
    } else {
      const variance = spendingMonths.reduce(
        (sum, value) => sum + ((value - mean) ** 2),
        0
      ) / spendingMonths.length;
      const coefficientOfVariation = Math.sqrt(variance) / mean;
      spendingConsistency = clamp(100 - coefficientOfVariation * 100);
    }
  }

  const goalProgresses = savingsGoals
    .filter((goal) => Number.isFinite(Number(goal.targetAmount)) && Number(goal.targetAmount) > 0)
    .map((goal) => clamp((amountOf({ amount: goal.currentAmount }) / Number(goal.targetAmount)) * 100));
  const goalProgress = goalProgresses.length > 0
    ? goalProgresses.reduce((sum, value) => sum + value, 0) / goalProgresses.length
    : 50;

  const components = [
    { name: 'Budget adherence', score: Math.round(budgetAdherence), hasData: totalBudget > 0 },
    { name: 'Savings rate', score: Math.round(savingsScore), hasData: totalIncome > 0 },
    { name: 'Spending consistency', score: Math.round(spendingConsistency), hasData: spendingMonths.length >= 2 },
    { name: 'Savings goal progress', score: Math.round(goalProgress), hasData: goalProgresses.length > 0 }
  ];

  return {
    score: Math.round(components.reduce((sum, component) => sum + component.score, 0) / components.length),
    label: 'Internal tracker metric',
    components
  };
}
