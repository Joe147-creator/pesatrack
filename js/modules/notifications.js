import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
  synchronizeFinancialNotifications
} from '../services/notification-service.js';
import { formatPreferredDate } from '../utils/display-preferences.js';
import { createElement, initializeAuthenticatedPage, showPageNotice } from './phase4-page.js';

let notifications = [];
let showUnreadOnly = false;
const list = document.querySelector('[data-notification-list]');

function createdDate(notification) {
  const timestamp = notification.createdAt;
  if (timestamp?.toDate) {
    return timestamp.toDate();
  }
  if (timestamp instanceof Date) {
    return timestamp;
  }
  return null;
}

function render() {
  const visible = notifications.filter((item) => !showUnreadOnly || item.isRead !== true);
  list.replaceChildren();
  visible.forEach((notification) => {
    const card = createElement('article', `card notification-card${notification.isRead === true ? '' : ' is-unread'}`);
    card.dataset.level = notification.level || 'Informational';
    const top = createElement('div', 'notification-card__top');
    const identity = createElement('div');
    identity.append(
      createElement('h2', 'notification-card__title', notification.title || 'Notification'),
      createElement('p', 'notification-card__date', `${notification.level || 'Informational'}${createdDate(notification) ? ` · ${formatPreferredDate(createdDate(notification))}` : ''}`)
    );
    top.append(identity, createElement('span', `badge${notification.isRead === true ? '' : ' badge--positive'}`, notification.isRead === true ? 'Read' : 'Unread'));
    const message = createElement('p', 'notification-card__message', notification.message || '');
    const actions = createElement('div', 'notification-card__actions');
    if (notification.isRead !== true) {
      const readButton = createElement('button', 'button button--secondary', 'Mark as read');
      readButton.type = 'button';
      readButton.dataset.action = 'read';
      actions.append(readButton);
    }
    const deleteButton = createElement('button', 'button button--quiet', 'Delete');
    deleteButton.type = 'button';
    deleteButton.dataset.action = 'delete';
    actions.append(deleteButton);
    card.append(top, message, actions);
    card.dataset.id = notification.id;
    list.append(card);
  });
  document.querySelector('[data-notification-empty]').hidden = visible.length > 0;
  document.querySelector('[data-mark-all-read]').disabled = !notifications.some((item) => item.isRead !== true);
}

document.querySelectorAll('[data-notification-filter]').forEach((button) => {
  button.addEventListener('click', () => {
    showUnreadOnly = button.dataset.notificationFilter === 'unread';
    document.querySelectorAll('[data-notification-filter]').forEach((filterButton) => {
      const active = filterButton === button;
      filterButton.setAttribute('aria-pressed', String(active));
      filterButton.classList.toggle('button--secondary', !active);
    });
    render();
  });
});

document.querySelector('[data-mark-all-read]').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const count = await markAllNotificationsRead(userId);
    showPageNotice(count ? `${count} notification${count === 1 ? '' : 's'} marked as read.` : 'There are no unread notifications.', 'success');
  } catch (error) {
    console.error('Unable to mark all notifications as read.', error);
    showPageNotice('Notifications could not be updated. Check your connection and try again.');
    button.disabled = false;
  }
});

list.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  const card = button?.closest('[data-id]');
  if (!button || !card) {
    return;
  }
  button.disabled = true;
  try {
    if (button.dataset.action === 'read') {
      await markNotificationRead(userId, card.dataset.id);
    } else {
      await deleteNotification(userId, card.dataset.id);
    }
  } catch (error) {
    console.error('Unable to update notification.', error);
    showPageNotice('The notification could not be updated. Check your connection and try again.');
    button.disabled = false;
  }
});

let userId = '';
initializeAuthenticatedPage(
  'notifications',
  async (user, addCleanup) => {
    userId = user.uid;
    try {
      await synchronizeFinancialNotifications(user.uid);
    } catch (error) {
      console.error('Unable to synchronize financial notifications.', error);
      showPageNotice('Existing notifications are available, but new alerts could not be checked.', 'warning');
    }
    addCleanup(await subscribeNotifications(user.uid, (items) => {
      notifications = items;
      render();
    }, (error) => {
      console.error('Unable to sync notifications.', error);
      showPageNotice('Notifications could not be refreshed.');
    }));
  },
  'Firebase is not configured. Notifications need a connected account.'
);
