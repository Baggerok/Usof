import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { axiosClient } from '../../services/axiosClient';
import { clearCurrentUser } from '../../services/authSlice';
import {
  NOTIFICATION_PREFERENCE_OPTIONS,
  POST_SORT_PREFERENCES,
  updateUserPreferences,
  useUserPreferences,
} from '../../services/userPreferences';
import NotificationsMenu from '../NotificationsMenu/NotificationsMenu';
import './Header.css';

const DEFAULT_PROFILE_PICTURE = '/icons/user-svgrepo-com.svg';

function Header({
  showSearch = true,
  searchValue = '',
  onSearchChange,
}) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);
  const profileMenuRef = useRef(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('appearance');
  const [localSearchValue, setLocalSearchValue] = useState(searchValue);
  const preferences = useUserPreferences();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const profilePicture = user?.profile_picture;
  const profilePictureUrl = profilePicture
    ? /^https?:\/\//i.test(profilePicture)
      ? profilePicture
      : `${new URL(axiosClient.defaults.baseURL).origin}/${profilePicture.replace(/^\/+/, '')}`
    : DEFAULT_PROFILE_PICTURE;

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
  }, [preferences.theme]);

  useEffect(() => {
    setLocalSearchValue(searchValue);
  }, [searchValue]);

  useEffect(() => {
    if (!isProfileMenuOpen && !isSettingsOpen) return undefined;

    function closeProfileMenu(event) {
      if (event.type === 'keydown' && event.key === 'Escape') {
        setIsProfileMenuOpen(false);
        setIsSettingsOpen(false);
      } else if (
        event.type === 'mousedown' &&
        !profileMenuRef.current?.contains(event.target)
      ) {
        if (!isSettingsOpen) {
          setIsProfileMenuOpen(false);
        }
      }
    }

    document.addEventListener('mousedown', closeProfileMenu);
    document.addEventListener('keydown', closeProfileMenu);
    return () => {
      document.removeEventListener('mousedown', closeProfileMenu);
      document.removeEventListener('keydown', closeProfileMenu);
    };
  }, [isProfileMenuOpen, isSettingsOpen]);

  function openSettings() {
    setIsProfileMenuOpen(false);
    setSettingsTab('appearance');
    setIsSettingsOpen(true);
  }

  function updateTheme(theme) {
    updateUserPreferences({ theme });
  }

  function updateDefaultSort(defaultSort) {
    updateUserPreferences({ defaultSort });
  }

  function updateNotification(type, enabled) {
    updateUserPreferences({ notifications: { [type]: enabled } });
  }

  async function handleLogout() {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    setLogoutError('');
    try {
      await axiosClient.post('/auth/logout');
      dispatch(clearCurrentUser());
      setIsProfileMenuOpen(false);
      navigate('/auth');
    } catch (error) {
      console.error('Unable to log out.', error);
      setLogoutError(
        error.response?.data?.message || 'Unable to log out. Please try again.',
      );
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <header className="site-header">
      <div
        className={`site-header-inner${showSearch ? '' : ' site-header-inner-no-search'}`}
      >
        <Link className="site-brand" to="/posts" aria-label="USOF home">
          <span className="site-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path
                d="M5 7.5A3.5 3.5 0 0 1 8.5 4h15A3.5 3.5 0 0 1 27 7.5v10a3.5 3.5 0 0 1-3.5 3.5H15l-6.5 5v-5A3.5 3.5 0 0 1 5 17.5v-10Z"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                d="M11 11h10M11 15h7"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="site-brand-name">USOF</span>
        </Link>

        {showSearch && (
          <form
            className="site-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              const nextValue = event.currentTarget.search.value.trim();
              if (onSearchChange) {
                onSearchChange(nextValue);
              }
              if (!nextValue) {
                navigate('/posts');
                return;
              }
              navigate(`/posts?search=${encodeURIComponent(nextValue)}`);
            }}
          >
            <img
              className="site-search-icon"
              src="/icons/search-alt-svgrepo-com.svg"
              alt=""
            />
            <input
              type="search"
              name="search"
              placeholder="Search posts"
              aria-label="Search post titles and descriptions"
              autoComplete="off"
              value={localSearchValue}
              onChange={(event) => {
                setLocalSearchValue(event.target.value);
                onSearchChange?.(event.target.value);
              }}
            />
          </form>
        )}

        <div className="site-header-actions">
          <NotificationsMenu user={user} />
          {user && (
            <div className="header-user-info">
              <strong>{user.login || user.full_name}</strong>
              {user.role && <span>{user.role}</span>}
            </div>
          )}
          <div className="header-profile-menu-container" ref={profileMenuRef}>
            <button
              className="header-profile-button"
              type="button"
              aria-label="User profile menu"
              aria-haspopup="menu"
              aria-expanded={isProfileMenuOpen}
              onMouseEnter={() => {
                if (user) setIsProfileMenuOpen(true);
              }}
              onClick={() => {
                setLogoutError('');
                if (user) {
                  setIsProfileMenuOpen(false);
                  navigate(`/users/${user.id}`);
                  return;
                }
                setIsProfileMenuOpen((open) => !open);
              }}
            >
              <img
                className={profilePicture ? 'profile-picture' : 'profile-placeholder'}
                src={profilePictureUrl}
                alt=""
                title={user?.full_name || user?.login || 'User profile'}
                onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = DEFAULT_PROFILE_PICTURE;
                  event.currentTarget.className = 'profile-placeholder';
                }}
              />
            </button>
            {isProfileMenuOpen && (
              <div
                className="header-profile-menu"
                role="menu"
                onMouseEnter={() => setIsProfileMenuOpen(true)}
                onMouseLeave={() => setIsProfileMenuOpen(false)}
              >
                {user && (
                  <>
                    <Link
                      className="header-profile-menu-item"
                      role="menuitem"
                      to={`/users/${user.id}`}
                      onClick={() => setIsProfileMenuOpen(false)}
                    >
                      Profile
                    </Link>
                    {user?.role === 'admin' && (
                      <Link
                        className="header-profile-menu-item"
                        role="menuitem"
                        to="/admin"
                        onClick={() => setIsProfileMenuOpen(false)}
                      >
                        Admin panel
                      </Link>
                    )}
                    <button
                      className="header-profile-menu-item"
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        openSettings();
                      }}
                    >
                      Settings
                    </button>
                    <div className="header-profile-menu-divider" />
                    <button
                      className="header-profile-menu-item header-profile-menu-logout"
                      type="button"
                      role="menuitem"
                      disabled={isLoggingOut}
                      onClick={handleLogout}
                    >
                      {isLoggingOut ? 'Logging out…' : 'Log out'}
                    </button>
                  </>
                )}
                {!user && (
                  <Link
                    className="header-profile-menu-item header-profile-menu-register"
                    to="/auth?mode=register"
                    role="menuitem"
                    onClick={() => setIsProfileMenuOpen(false)}
                  >
                    Sign up
                  </Link>
                )}
                {logoutError && (
                  <p className="header-profile-menu-error" role="alert">
                    {logoutError}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {isSettingsOpen && (
        <div
          className="header-settings-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsSettingsOpen(false);
          }}
        >
          <section
            className="header-settings-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="header-settings-title"
          >
            <header className="header-settings-header">
              <h2 id="header-settings-title">Settings</h2>
              <button
                className="header-settings-close"
                type="button"
                aria-label="Close settings"
                onClick={() => setIsSettingsOpen(false)}
              >
                ×
              </button>
            </header>
            <div className="header-settings-tabs" role="tablist" aria-label="Settings sections">
              <button
                id="settings-appearance-tab"
                className={settingsTab === 'appearance' ? 'is-active' : ''}
                type="button"
                role="tab"
                aria-selected={settingsTab === 'appearance'}
                aria-controls="settings-appearance-panel"
                onClick={() => setSettingsTab('appearance')}
              >
                Appearance
              </button>
              <button
                id="settings-notifications-tab"
                className={settingsTab === 'notifications' ? 'is-active' : ''}
                type="button"
                role="tab"
                aria-selected={settingsTab === 'notifications'}
                aria-controls="settings-notifications-panel"
                onClick={() => setSettingsTab('notifications')}
              >
                Notifications
              </button>
              <button
                id="settings-feed-tab"
                className={settingsTab === 'feed' ? 'is-active' : ''}
                type="button"
                role="tab"
                aria-selected={settingsTab === 'feed'}
                aria-controls="settings-feed-panel"
                onClick={() => setSettingsTab('feed')}
              >
                Feed
              </button>
            </div>
            {settingsTab === 'appearance' && (
              <div
                id="settings-appearance-panel"
                className="header-settings-panel"
                role="tabpanel"
                aria-labelledby="settings-appearance-tab"
              >
                <h3>Color theme</h3>
                <p className="header-settings-help">Choose the color theme for the interface.</p>
                <div className="header-settings-theme-options" role="group" aria-label="Color theme">
                  <button
                    className={preferences.theme === 'light' ? 'is-selected' : ''}
                    type="button"
                    aria-pressed={preferences.theme === 'light'}
                    onClick={() => updateTheme('light')}
                  >
                    Light
                  </button>
                  <button
                    className={preferences.theme === 'dark' ? 'is-selected' : ''}
                    type="button"
                    aria-pressed={preferences.theme === 'dark'}
                    onClick={() => updateTheme('dark')}
                  >
                    Dark
                  </button>
                </div>
              </div>
            )}
            {settingsTab === 'notifications' && (
              <div
                id="settings-notifications-panel"
                className="header-settings-panel"
                role="tabpanel"
                aria-labelledby="settings-notifications-tab"
              >
                <h3>Notification types</h3>
                <p className="header-settings-help">
                  Choose which notifications appear in the header and unread counter.
                </p>
                <div className="header-settings-toggles">
                  {NOTIFICATION_PREFERENCE_OPTIONS.map(({ type, label }) => (
                    <label className="header-settings-toggle" key={type}>
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={preferences.notifications[type]}
                        onChange={(event) => updateNotification(type, event.target.checked)}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
            {settingsTab === 'feed' && (
              <div
                id="settings-feed-panel"
                className="header-settings-panel"
                role="tabpanel"
                aria-labelledby="settings-feed-tab"
              >
                <h3>Default post sorting</h3>
                <p className="header-settings-help">Choose how posts are sorted when you open the feed.</p>
                <label className="header-settings-select-label" htmlFor="settings-default-sort">
                  Sort posts by
                  <select
                    id="settings-default-sort"
                    value={preferences.defaultSort}
                    onChange={(event) => updateDefaultSort(event.target.value)}
                  >
                    {POST_SORT_PREFERENCES.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </section>
        </div>
      )}
    </header>
  );
}

export default Header;
