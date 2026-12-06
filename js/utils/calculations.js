function validAmount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : 0;
}

export function calculateTotals(amounts) {
  if (!Array.isArray(amounts)) {
    return 0;
  }

  return amounts.reduce((total, amount) => total + validAmount(amount), 0);
}

export function calculateRemainingBudget(budget, spent) {
  return validAmount(budget) - validAmount(spent);
}

export function calculateBudgetUsagePercentage(spent, budget) {
  const safeBudget = validAmount(budget);

  if (safeBudget === 0) {
    return 0;
  }

  return (validAmount(spent) / safeBudget) * 100;
}

export function calculateSavingsRate(income, expenses) {
  const safeIncome = validAmount(income);

  if (safeIncome === 0) {
    return 0;
  }

  return ((safeIncome - validAmount(expenses)) / safeIncome) * 100;
}

export function calculateSavingsGoalProgress(saved, goal) {
  const safeGoal = validAmount(goal);

  if (safeGoal === 0) {
    return 0;
  }

  return Math.min((validAmount(saved) / safeGoal) * 100, 100);
}
