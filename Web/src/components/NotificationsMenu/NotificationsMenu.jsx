import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { axiosClient } from '../../services/axiosClient';
import { useUserPreferences } from '../../services/userPreferences';
import './NotificationsMenu.css';

function formatNotificationDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatRelativeNotificationDate(value) {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return '';

  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (elapsedSeconds < 60) return 'только что';

  const units = [
    { name: 'year', seconds: 31536000 },
    { name: 'month', seconds: 2592000 },
    { name: 'week', seconds: 604800 },
    { name: 'day', seconds: 86400 },
    { name: 'hour', seconds: 3600 },
    { name: 'minute', seconds: 60 },
  ];
  const unit = units.find(({ seconds }) => elapsedSeconds >= seconds);
  const amount = Math.floor(elapsedSeconds / unit.seconds);

  return new Intl.RelativeTimeFormat('ru', { numeric: 'always' }).format(-amount, unit.name);
}

function NotificationsMenu({ user }) {
  const navigate = useNavigate();
  const preferences = useUserPreferences();
  const menuRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [notificationState, setNotificationState] = useState({ userId: null, items: [] });
  const [isLoading, setIsLoading] = useState(false);
  const [isMarkingRead, setIsMarkingRead] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const userId = user?.id;
  const notifications = notificationState.userId === userId
    ? notificationState.items.filter(
      (notification) => !notification.is_read && preferences.notifications[notification.type] !== false,
    )
    : [];
  const unreadCount = notifications.length;

  const loadNotifications = useCallback(async (signal, showLoading = true) => {
    if (userId == null) return;

    if (showLoading) setIsLoading(true);
    try {
      const response = await axiosClient.get('/users/notifications?unread_only=true', { signal });
      const items = response.data?.data;
      if (!Array.isArray(items)) {
        throw new Error('The notifications response did not contain a list.');
      }
      setNotificationState({ userId, items });
      setError('');
    } catch (requestError) {
      if (signal?.aborted) return;
      console.error('Unable to load notifications.', requestError);
      setError(
        requestError.response?.data?.message ||
          'Unable to load notifications. Please try again.',
      );
    } finally {
      if (!signal?.aborted && showLoading) setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (userId == null) return undefined;

    const controller = new AbortController();
    // The effect starts an asynchronous API sync; state is updated when its response arrives.
    // eslint-disable-next-line react/set-state-in-effect
    loadNotifications(controller.signal, false);
    const intervalId = window.setInterval(
      () => loadNotifications(controller.signal, false),
      45000,
    );

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [loadNotifications, userId]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function closeMenu(event) {
      if (
        (event.type === 'mousedown' && !menuRef.current?.contains(event.target)) ||
        (event.type === 'keydown' && event.key === 'Escape')
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', closeMenu);
    document.addEventListener('keydown', closeMenu);
    return () => {
      document.removeEventListener('mousedown', closeMenu);
      document.removeEventListener('keydown', closeMenu);
    };
  }, [isOpen]);

  async function markNotificationsRead(ids) {
    if (isMarkingRead) return false;
    setIsMarkingRead(true);
    setActionError('');
    try {
      const response = await axiosClient.patch('/users/notifications/read', {
        notification_ids: ids,
      });
      if (!response.data?.success) {
        throw new Error('The server did not confirm that notifications were marked as read.');
      }

      setNotificationState((current) => (
        current.userId !== userId
          ? current
          : {
            ...current,
            items: current.items.map((notification) => (
              ids.includes(Number(notification.id))
                ? { ...notification, is_read: true }
                : notification
            )),
          }
      ));
      return true;
    } catch (requestError) {
      console.error('Unable to mark notifications as read.', requestError);
      setActionError(
        requestError.response?.data?.message ||
          requestError.message ||
          'Unable to update notifications. Please try again.',
      );
      return false;
    } finally {
      setIsMarkingRead(false);
    }
  }

  async function handleNotificationClick(notification) {
    if (!notification.is_read) {
      const wasMarkedRead = await markNotificationsRead([Number(notification.id)]);
      if (!wasMarkedRead) return;
    }
    setIsOpen(false);
    navigate(`/posts/${notification.post_id}`);
  }

  return (
    <div className="notifications-menu" ref={menuRef}>
      <button
        className="header-icon-button notifications-trigger"
        type="button"
        aria-label={user
          ? `Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`
          : 'Sign in to view notifications'}
        aria-haspopup={user ? 'dialog' : undefined}
        aria-expanded={user ? isOpen : undefined}
        onClick={() => {
          if (!user) {
            navigate('/auth');
            return;
          }
          setIsOpen((open) => !open);
          if (!isOpen) loadNotifications(undefined, true);
        }}
      >
        <img src="/icons/bell-svgrepo-com.svg" alt="" />
        {unreadCount > 0 && (
          <span className="notifications-badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && user && (
        <section
          className="notifications-panel"
          role="dialog"
          aria-label="Notifications"
        >
          <header className="notifications-panel-header">
            <h2>Notifications</h2>
            {unreadCount > 0 && (
              <button
                className="notifications-mark-all"
                type="button"
                disabled={isMarkingRead}
                onClick={() => markNotificationsRead(notifications.map(({ id }) => Number(id)))}
              >
                {isMarkingRead ? 'Marking…' : 'Mark all as read'}
              </button>
            )}
          </header>
          {actionError && <p className="notifications-error" role="alert">{actionError}</p>}
          {error ? (
            <p className="notifications-state notifications-error" role="alert">{error}</p>
          ) : isLoading && notifications.length === 0 ? (
            <p className="notifications-state" role="status">Loading notifications…</p>
          ) : notifications.length === 0 ? (
            <p className="notifications-state">You are all caught up.</p>
          ) : (
            <ul className="notifications-list">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button
                    className={`notification-item${notification.is_read ? '' : ' is-unread'}`}
                    type="button"
                    disabled={isMarkingRead}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <span className={`notification-type-icon notification-type-${notification.type}`} aria-hidden="true">
                      {notification.type === 'like' || notification.type === 'dislike' ? (
                        <span className={`notification-vote-icon notification-vote-icon-${notification.type}`} />
                      ) : notification.type === 'milestone' ? (
                        '★'
                      ) : notification.type === 'comment' ? (
                        '↳'
                      ) : notification.type === 'subscription' ? (
                        '↗'
                      ) : (
                        '•'
                      )}
                    </span>
                    <span className="notification-copy">
                      <span className="notification-message">{notification.message}</span>
                      <strong className="notification-post-title">
                        {notification.post_title || 'Open post'}
                      </strong>
                      <time
                        dateTime={notification.created_at}
                        title={formatNotificationDate(notification.created_at)}
                      >
                        {formatRelativeNotificationDate(notification.created_at)}
                      </time>
                    </span>
                    {!notification.is_read && <span className="notification-unread-dot" aria-label="Unread" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export default NotificationsMenu;
