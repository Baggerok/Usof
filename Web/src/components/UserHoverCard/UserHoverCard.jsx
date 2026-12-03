import { useEffect, useId, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { axiosClient } from '../../services/axiosClient';
import './UserHoverCard.css';

const DEFAULT_AVATAR = '/icons/user-svgrepo-com.svg';

function getAvatarUrl(value) {
  if (!value) return DEFAULT_AVATAR;
  if (/^https?:\/\//i.test(value)) return value;

  const path = value.replace(/^\/+/, '');
  const publicPath = path.startsWith('uploads/') ? path : `uploads/${path}`;
  return `${new URL(axiosClient.defaults.baseURL).origin}/${publicPath}`;
}

function formatJoinDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(date);
}

function UserHoverCard({
  userId,
  login,
  fullName,
  avatar,
  displayName = login || fullName || 'Unknown user',
  showAvatar = true,
}) {
  const currentUser = useSelector((state) => state.auth.user);
  const [isOpen, setIsOpen] = useState(false);
  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const profileAvailable = userId != null && login !== 'deleted';
  const avatarUrl = getAvatarUrl(profile?.profile_picture || avatar);
  const cardId = useId();

  useEffect(() => {
    if (!isOpen || !profileAvailable || !currentUser || profile) return undefined;

    const controller = new AbortController();
    async function loadProfile() {
      setIsLoading(true);
      setError('');
      try {
        const response = await axiosClient.get(`/users/${userId}/profile`, {
          signal: controller.signal,
        });
        const nextProfile = response.data?.data;
        if (!nextProfile || String(nextProfile.id) !== String(userId)) {
          throw new Error('The user profile response did not contain the requested profile.');
        }
        setProfile(nextProfile);
      } catch (requestError) {
        if (controller.signal.aborted) return;
        console.error('Unable to load user profile.', requestError);
        setError(
          requestError.response?.data?.message ||
            'Unable to load profile details. Please try again.',
        );
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    loadProfile();
    return () => controller.abort();
  }, [currentUser, isOpen, profile, profileAvailable, userId]);

  function handleBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsOpen(false);
    }
  }

  return (
    <span
      className="user-hover-card"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={() => setIsOpen(true)}
      onBlur={handleBlur}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setIsOpen(false);
      }}
    >
      {profileAvailable ? (
        <Link
          className="user-hover-card-trigger"
          to={`/users/${userId}`}
          aria-label={`View profile for ${login || fullName || 'user'}`}
          onClick={() => setIsOpen(false)}
        >
          {showAvatar && (
            <img
              className={`user-hover-card-avatar${avatar ? '' : ' is-placeholder'}`}
              src={avatarUrl}
              alt=""
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = DEFAULT_AVATAR;
                event.currentTarget.classList.add('is-placeholder');
              }}
            />
          )}
          <span>{displayName}</span>
        </Link>
      ) : (
        <button className="user-hover-card-trigger" type="button">
        {showAvatar && (
          <img
            className={`user-hover-card-avatar${avatar ? '' : ' is-placeholder'}`}
            src={avatarUrl}
            alt=""
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = DEFAULT_AVATAR;
              event.currentTarget.classList.add('is-placeholder');
            }}
          />
        )}
        <span>{displayName}</span>
        </button>
      )}

      {profileAvailable && isOpen && (
        <span
          className="user-hover-card-panel"
          id={cardId}
          role="dialog"
          aria-label={`${login} profile`}
        >
          <span className="user-hover-card-header">
            <img
              className={`user-hover-card-profile-avatar${profile?.profile_picture || avatar ? '' : ' is-placeholder'}`}
              src={avatarUrl}
              alt=""
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = DEFAULT_AVATAR;
                event.currentTarget.classList.add('is-placeholder');
              }}
            />
            <span className="user-hover-card-identity">
              <strong className="user-hover-card-login">{login}</strong>
              {profile?.full_name && profile.full_name !== 'deleted' && (
                <span className="user-hover-card-full-name">{profile.full_name}</span>
              )}
            </span>
          </span>
          {isLoading ? (
            <span className="user-hover-card-message" role="status">Loading profile…</span>
          ) : error ? (
            <span className="user-hover-card-message user-hover-card-error" role="alert">
              {error}
            </span>
          ) : !currentUser ? (
            <span className="user-hover-card-message">Sign in to view profile details.</span>
          ) : profile ? (
            <>
              <span className="user-hover-card-stats">
                <span><strong>{Number(profile.rating) || 0}</strong> rating</span>
                <span><strong>{Number(profile.posts_count) || 0}</strong> posts</span>
                <span><strong>{Number(profile.subscriptions_count) || 0}</strong> subscriptions</span>
              </span>
              <span className="user-hover-card-details">
                {profile.email && (
                  <span><strong>Email</strong>{profile.email}</span>
                )}
                {formatJoinDate(profile.created_at) && (
                  <span><strong>Joined</strong>{formatJoinDate(profile.created_at)}</span>
                )}
              </span>
              <Link
                className="user-hover-card-profile-link"
                to={`/users/${userId}`}
                onClick={() => setIsOpen(false)}
              >
                View profile
              </Link>
            </>
          ) : null}
        </span>
      )}
    </span>
  );
}

export default UserHoverCard;
