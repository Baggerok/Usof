import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'usof-preferences';
const THEME_STORAGE_KEY = 'usof-theme';
const SORT_OPTIONS = ['rating:DESC', 'date:DESC', 'comments:DESC', 'date:ASC', 'rating:ASC'];
const NOTIFICATION_TYPES = [
  'comment',
  'update',
  'like',
  'dislike',
  'subscription',
  'status',
  'milestone',
];

const DEFAULT_PREFERENCES = {
  theme: 'light',
  defaultSort: 'date:DESC',
  defaultSortRevision: 0,
  notifications: Object.fromEntries(NOTIFICATION_TYPES.map((type) => [type, true])),
};

function readPreferences(rawPreferences = window.localStorage.getItem(STORAGE_KEY)) {
  let stored = {};
  if (rawPreferences) {
    try {
      const parsed = JSON.parse(rawPreferences);
      stored = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch (error) {
      console.error('Unable to parse saved preferences.', error);
    }
  }

  const legacyTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
  const theme = stored.theme === 'dark' || stored.theme === 'light'
    ? stored.theme
    : legacyTheme === 'dark' ? 'dark' : 'light';
  const defaultSort = SORT_OPTIONS.includes(stored.defaultSort)
    ? stored.defaultSort
    : DEFAULT_PREFERENCES.defaultSort;
  const defaultSortRevision = Number.isSafeInteger(stored.defaultSortRevision)
    && stored.defaultSortRevision >= 0
    ? stored.defaultSortRevision
    : DEFAULT_PREFERENCES.defaultSortRevision;
  const notifications = Object.fromEntries(
    NOTIFICATION_TYPES.map((type) => [
      type,
      typeof stored.notifications?.[type] === 'boolean'
        ? stored.notifications[type]
        : true,
    ]),
  );

  return { theme, defaultSort, defaultSortRevision, notifications };
}

let preferencesSnapshot = readPreferences();
const listeners = new Set();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function handleStorage(event) {
  if (event.key !== STORAGE_KEY && event.key !== THEME_STORAGE_KEY) return;
  preferencesSnapshot = readPreferences(
    event.key === STORAGE_KEY ? event.newValue : window.localStorage.getItem(STORAGE_KEY),
  );
  notifyListeners();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', handleStorage);
}

export function updateUserPreferences(updates) {
  const defaultSortRevision = preferencesSnapshot.defaultSortRevision
    + Number(
      Object.hasOwn(updates, 'defaultSort')
      && updates.defaultSort !== preferencesSnapshot.defaultSort,
    );
  const next = {
    ...preferencesSnapshot,
    ...updates,
    defaultSortRevision,
    notifications: {
      ...preferencesSnapshot.notifications,
      ...updates.notifications,
    },
  };
  const nextSnapshot = readPreferences(JSON.stringify(next));
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSnapshot));
  window.localStorage.setItem(THEME_STORAGE_KEY, nextSnapshot.theme);
  preferencesSnapshot = nextSnapshot;
  notifyListeners();
}

export function useUserPreferences() {
  return useSyncExternalStore(subscribe, () => preferencesSnapshot, () => DEFAULT_PREFERENCES);
}

export const POST_SORT_PREFERENCES = [
  { value: 'rating:DESC', label: 'Most rated', sort: 'rating', order: 'DESC' },
  { value: 'date:DESC', label: 'Newest', sort: 'date', order: 'DESC' },
  { value: 'comments:DESC', label: 'Most commented', sort: 'comments', order: 'DESC' },
  { value: 'date:ASC', label: 'Oldest', sort: 'date', order: 'ASC' },
  { value: 'rating:ASC', label: 'Lowest rated', sort: 'rating', order: 'ASC' },
];

export const NOTIFICATION_PREFERENCE_OPTIONS = [
  { type: 'like', label: 'Likes' },
  { type: 'dislike', label: 'Dislikes' },
  { type: 'comment', label: 'Comments' },
  { type: 'subscription', label: 'Subscriptions' },
  { type: 'update', label: 'Post updates' },
  { type: 'status', label: 'Post status changes' },
  { type: 'milestone', label: 'Post milestones' },
];
