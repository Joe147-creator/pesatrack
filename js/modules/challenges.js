import {
  addChallengeContribution,
  createSavingsChallenge,
  deleteSavingsChallenge,
  subscribeSavingsChallenges,
  updateSavingsChallenge
} from '../services/challenge-service.js';
import { formatPreferredDate, formatPreferredMoney } from '../utils/display-preferences.js';
import {
  clearFormErrors,
  createElement,
  initializeAuthenticatedPage,
  renderFormErrors,
  showFormMessage,
  showPageNotice
} from './phase4-page.js';

let userId = '';
let challenges = [];
let editingId = '';
let contributionId = '';
const dialog = document.querySelector('[data-challenge-dialog]');
const form = document.querySelector('[data-challenge-form]');
const contributionDialog = document.querySelector('[data-challenge-contribution-dialog]');
const contributionForm = document.querySelector('[data-challenge-contribution-form]');
const list = document.querySelector('[data-challenge-list]');

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function render() {
  list.replaceChildren();
  challenges.forEach((challenge) => {
    const target = Number(challenge.targetAmount) > 0 ? Number(challenge.targetAmount) : 0;
    const current = Number(challenge.currentAmount) > 0 ? Number(challenge.currentAmount) : 0;
    const progress = target > 0 ? Math.min((current / target) * 100, 100) : 0;
    const card = createElement('article', 'card challenge-card');
    const header = createElement('div', 'challenge-card__top');
    const identity = createElement('div');
    identity.append(
      createElement('h2', 'challenge-card__title', challenge.title || 'Savings challenge'),
      createElement('p', 'challenge-card__meta', `${formatPreferredDate(challenge.startDate)} – ${formatPreferredDate(challenge.targetDate)}`)
    );
    header.append(identity, createElement('span', `badge${progress >= 100 ? ' badge--positive' : ''}`, progress >= 100 ? 'Complete' : 'In progress'));
    const amounts = createElement('div', 'budget-card__amounts');
    amounts.append(
      createElement('span', '', `${formatPreferredMoney(current)} saved`),
      createElement('span', '', `${formatPreferredMoney(target)} target`)
    );
    const progressBar = createElement('div', 'progress');
    progressBar.setAttribute('role', 'progressbar');
    progressBar.setAttribute('aria-label', `${challenge.title} progress`);
    progressBar.setAttribute('aria-valuemin', '0');
    progressBar.setAttribute('aria-valuemax', '100');
    progressBar.setAttribute('aria-valuenow', String(Math.round(progress)));
    const bar = createElement('div', 'progress__bar');
    bar.style.width = `${progress}%`;
    progressBar.append(bar);
    const milestoneRow = createElement('div', 'milestone-row');
    [25, 50, 75, 100].forEach((milestone) => {
      const reached = Array.isArray(challenge.milestonesReached)
        ? challenge.milestonesReached.includes(milestone)
        : progress >= milestone;
      milestoneRow.append(createElement('span', `milestone${reached ? ' is-reached' : ''}`, `${milestone}%${reached ? ' ✓' : ''}`));
    });
    const actions = createElement('div', 'challenge-card__actions');
    [
      { action: 'contribute', label: 'Add money' },
      { action: 'edit', label: 'Edit' },
      { action: 'delete', label: 'Delete' }
    ].forEach(({ action, label }) => {
      const button = createElement('button', action === 'delete' ? 'button button--quiet' : 'button button--secondary', label);
      button.type = 'button';
      button.dataset.action = action;
      button.dataset.id = challenge.id;
      actions.append(button);
    });
    card.append(header, amounts, progressBar, milestoneRow, actions);
    list.append(card);
  });
  document.querySelector('[data-challenge-empty]').hidden = challenges.length > 0;
}

function showChallengeDialog(challenge = null) {
  editingId = challenge?.id || '';
  form.reset();
  form.elements.namedItem('title').value = challenge?.title || '';
  form.elements.namedItem('targetAmount').value = challenge?.targetAmount || '';
  form.elements.namedItem('startDate').value = challenge?.startDate || localDate();
  form.elements.namedItem('targetDate').value = challenge?.targetDate || '';
  document.querySelector('[data-challenge-title]').textContent = editingId ? 'Edit savings challenge' : 'Create savings challenge';
  clearFormErrors(form);
  dialog.showModal();
}

document.querySelector('[data-open-challenge]').addEventListener('click', () => showChallengeDialog());
document.querySelectorAll('[data-close-challenge]').forEach((button) => button.addEventListener('click', () => dialog.close()));
document.querySelectorAll('[data-close-challenge-contribution]').forEach((button) => button.addEventListener('click', () => contributionDialog.close()));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const challenge = {
    title: String(data.get('title') || '').trim(),
    targetAmount: Number(data.get('targetAmount')),
    startDate: String(data.get('startDate') || ''),
    targetDate: String(data.get('targetDate') || '')
  };
  const errors = {};
  if (!challenge.title) errors.title = 'Enter a challenge name.';
  if (!Number.isFinite(challenge.targetAmount) || challenge.targetAmount <= 0) errors.targetAmount = 'Enter a target greater than zero.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(challenge.startDate)) errors.startDate = 'Choose a valid start date.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(challenge.targetDate) || challenge.targetDate < challenge.startDate) {
    errors.targetDate = 'Choose a target date on or after the start date.';
  }
  renderFormErrors(form, errors);
  if (Object.keys(errors).length) {
    showFormMessage(form, 'Please correct the highlighted fields.');
    return;
  }
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    if (editingId) {
      await updateSavingsChallenge(userId, editingId, challenge);
    } else {
      await createSavingsChallenge(userId, challenge);
    }
    dialog.close();
  } catch (error) {
    console.error('Unable to save savings challenge.', error);
    renderFormErrors(form, error.errors || {});
    showFormMessage(form, error.message || 'The challenge could not be saved.');
  } finally {
    submit.disabled = false;
  }
});

contributionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const amount = Number(new FormData(contributionForm).get('amount'));
  if (!Number.isFinite(amount) || amount <= 0) {
    showFormMessage(contributionForm, 'Enter a contribution greater than zero.');
    return;
  }
  const submit = contributionForm.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    const result = await addChallengeContribution(userId, contributionId, amount);
    contributionDialog.close();
    showPageNotice(result.milestones.length
      ? `Milestone reached: ${result.milestones.map((value) => `${value}%`).join(', ')}.`
      : result.complete ? 'Challenge target completed. Congratulations!' : 'Contribution added to your challenge.',
    'success');
  } catch (error) {
    console.error('Unable to add savings challenge contribution.', error);
    showFormMessage(contributionForm, error.message || 'The contribution could not be recorded.');
  } finally {
    submit.disabled = false;
  }
});

list.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) {
    return;
  }
  const challenge = challenges.find((item) => item.id === button.dataset.id);
  if (!challenge) {
    return;
  }
  if (button.dataset.action === 'edit') {
    showChallengeDialog(challenge);
    return;
  }
  if (button.dataset.action === 'contribute') {
    contributionId = challenge.id;
    contributionForm.reset();
    clearFormErrors(contributionForm);
    contributionDialog.showModal();
    return;
  }
  const shouldDelete = await confirm({
    title: 'Delete this challenge?',
    text: `Are you sure you want to delete "${challenge.title}"? This will remove its challenge progress.`,
    kind: 'danger',
    confirmText: 'Delete',
    cancelText: 'Cancel'
});
if (!shouldDelete) {
    return;
}
  button.disabled = true;
  try {
    await deleteSavingsChallenge(userId, challenge.id);
  } catch (error) {
    console.error('Unable to delete savings challenge.', error);
    showPageNotice('The challenge could not be deleted. Check your connection and try again.');
    button.disabled = false;
  }
});

initializeAuthenticatedPage(
  'challenges',
  async (user, addCleanup) => {
    userId = user.uid;
    addCleanup(await subscribeSavingsChallenges(user.uid, (items) => {
      challenges = items;
      render();
    }, (error) => {
      console.error('Unable to sync savings challenges.', error);
      showPageNotice('Savings challenges could not be refreshed.');
    }));
  },
  'Firebase is not configured. Savings challenges need a connected account.'
);
