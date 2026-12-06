import { calculateBudgetUsagePercentage } from '../utils/calculations.js';
import { formatPreferredMoney } from '../utils/display-preferences.js';

function amountOf(record) {
  const amount = Number(record?.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

export function analyzeFinancialRecords({
  income = [],
  expenses = [],
  budgets = [],
  savingsGoals = [],
  month
} = {}) {
  const selectedIncome = income.filter((record) => !month || record.date?.startsWith(month));
  const selectedExpenses = expenses.filter((record) => !month || record.date?.startsWith(month));
  const selectedBudgets = budgets.filter((budget) => !month || budget.period === month);
  const totalIncome = selectedIncome.reduce((sum, record) => sum + amountOf(record), 0);
  const totalExpenses = selectedExpenses.reduce((sum, record) => sum + amountOf(record), 0);
  const insights = [];

  if (selectedIncome.length === 0 && selectedExpenses.length === 0) {
    insights.push({
      level: 'Informational',
      message: 'No income or expenses are recorded for this period yet.'
    });
    return insights;
  }

  if (totalExpenses > totalIncome && totalIncome > 0) {
    insights.push({
      level: 'Critical',
      message: `Spending is ${formatPreferredMoney(totalExpenses - totalIncome)} higher than recorded income this month.`
    });
  } else if (totalIncome === 0 && totalExpenses > 0) {
    insights.push({
      level: 'Warning',
      message: `You have ${formatPreferredMoney(totalExpenses)} in expenses but no income recorded this month.`
    });
  } else if (totalIncome > 0 && totalExpenses <= totalIncome * 0.8) {
    insights.push({
      level: 'Positive',
      message: `You have kept ${formatPreferredMoney(totalIncome - totalExpenses)} of this month's recorded income.`
    });
  }

  selectedBudgets.forEach((budget) => {
    const spent = selectedExpenses
      .filter((record) => (
        budget.category === 'All categories' || record.category === budget.category
      ))
      .reduce((sum, record) => sum + amountOf(record), 0);
    const usage = calculateBudgetUsagePercentage(spent, Number(budget.amount));

    if (usage > 100) {
      insights.push({
        level: 'Critical',
        message: `${budget.category} is over budget by ${formatPreferredMoney(spent - Number(budget.amount))}.`
      });
    } else if (usage >= 80) {
      insights.push({
        level: 'Warning',
        message: `${budget.category} has used ${Math.round(usage)}% of its budget.`
      });
    } else if (usage >= 50) {
      insights.push({
        level: 'Informational',
        message: `${budget.category} has reached ${Math.round(usage)}% of its budget.`
      });
    }
  });

  const totalSavings = savingsGoals.reduce((sum, goal) => sum + amountOf({ amount: goal.currentAmount }), 0);
  const totalGoalTargets = savingsGoals.reduce((sum, goal) => sum + amountOf({ amount: goal.targetAmount }), 0);
  if (totalGoalTargets > 0 && totalSavings >= totalGoalTargets) {
    insights.push({
      level: 'Positive',
      message: 'You have reached the combined target for your savings goals.'
    });
  } else if (totalGoalTargets > 0 && totalSavings / totalGoalTargets >= 0.5) {
    insights.push({
      level: 'Positive',
      message: 'You are at least halfway to your combined savings targets.'
    });
  }

  if (insights.length === 0) {
    insights.push({
      level: 'Informational',
      message: 'Your records are up to date. Keep tracking to reveal useful patterns.'
    });
  }

  const levelOrder = { Critical: 0, Warning: 1, Informational: 2, Positive: 3 };
  return insights.sort((left, right) => levelOrder[left.level] - levelOrder[right.level]);
}
