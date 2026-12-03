import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { axiosClient } from '../../services/axiosClient';
import UserHoverCard from '../UserHoverCard/UserHoverCard';
import './Post.css';

function formatPublishDate(value) {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getVoteValue(voteType) {
  if (voteType === 'like') return 1;
  if (voteType === 'dislike') return -1;
  return 0;
}

function getPostImageUrl(value) {
  if (typeof value !== 'string') return '';

  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const normalized = trimmed.replace(/^\/+/, '');
  const publicPath = normalized.startsWith('uploads/') ? normalized : `uploads/${normalized}`;
  return `${new URL(axiosClient.defaults.baseURL).origin}/${publicPath}`;
}

function Post({
  post,
  onCategorySelect,
  onFavoriteChange,
  onSubscriptionChange,
  onStatusChange,
  isDetail = false,
}) {
  const user = useSelector((state) => state.auth.user);
  const navigate = useNavigate();
  const optionsRef = useRef(null);
  const [vote, setVote] = useState(() => getVoteValue(post.user_vote));
  const [score, setScore] = useState(() => Number(post.rating) || 0);
  const [status, setStatus] = useState(post.status || 'active');
  const [isVoting, setIsVoting] = useState(false);
  const [isSubscriptionUpdating, setIsSubscriptionUpdating] = useState(false);
  const [isFavoriteUpdating, setIsFavoriteUpdating] = useState(false);
  const [isStatusUpdating, setIsStatusUpdating] = useState(false);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const publishDate = formatPublishDate(post.publish_date);
  const categories = Array.isArray(post.categories) ? post.categories : [];
  const commentsCount = post.comments_count ?? post.comment_count;
  const postImages = Array.isArray(post.images)
    ? post.images
        .map((image) => ({
          ...image,
          image_url: image?.image_url ?? image?.url ?? '',
        }))
        .filter((image) => typeof image?.image_url === 'string' && image.image_url.trim())
    : [];
  const isAuthor = user?.id != null && String(user.id) === String(post.author_id);
  const canEditPost = isAuthor;
  const canRestorePost = isAuthor && user?.role !== 'admin';
  const canManagePost = isAuthor || user?.role === 'admin';
  const isStatusActionVisible = canManagePost && (status === 'active' || canRestorePost);
  const detailActionCount = 2 + Number(canEditPost) + Number(isStatusActionVisible);

  useEffect(() => {
    if (!isOptionsOpen) return undefined;

    function closeOptions(event) {
      if (
        (event.type === 'mousedown' && !optionsRef.current?.contains(event.target)) ||
        (event.type === 'keydown' && event.key === 'Escape')
      ) {
        setIsOptionsOpen(false);
      }
    }

    document.addEventListener('mousedown', closeOptions);
    document.addEventListener('keydown', closeOptions);
    return () => {
      document.removeEventListener('mousedown', closeOptions);
      document.removeEventListener('keydown', closeOptions);
    };
  }, [isOptionsOpen]);

  async function handleVote(nextVote) {
    if (isVoting) return;
    if (!user) {
      setActionError('Sign in to vote on posts.');
      return;
    }

    const nextValue = vote === nextVote ? 0 : nextVote;
    setIsVoting(true);
    setActionError('');

    try {
      if (nextValue === 0) {
        await axiosClient.delete(`/posts/${post.id}/like`);
      } else {
        await axiosClient.post(`/posts/${post.id}/like`, {
          type: nextValue === 1 ? 'like' : 'dislike',
        });
      }

      setScore((currentScore) => currentScore + nextValue - vote);
      setVote(nextValue);
    } catch (error) {
      console.error('Unable to update post vote.', error);
      setActionError(
        error.response?.data?.message || 'Unable to update your vote. Please try again.',
      );
    } finally {
      setIsVoting(false);
    }
  }

  async function handleTogglePostStatus() {
    if (isStatusUpdating) return;
    if (user?.role === 'admin' && status !== 'active') return;
    const nextStatus = status === 'active' ? 'inactive' : 'active';
    setIsStatusUpdating(true);
    setActionError('');
    try {
      const response = await axiosClient.patch(`/posts/${post.id}`, {
        status: nextStatus,
      });
      const updatedStatus = response.data?.data?.status;
      if (updatedStatus !== 'active' && updatedStatus !== 'inactive') {
        throw new Error('The post response did not contain a valid status.');
      }
      setStatus(updatedStatus);
      onStatusChange?.(post.id, updatedStatus);
    } catch (error) {
      console.error('Unable to update post status.', error);
      setActionError(
        error.response?.data?.message ||
          error.message ||
          'Unable to update post status. Please try again.',
      );
    } finally {
      setIsStatusUpdating(false);
    }
  }

  async function handleToggleSubscription() {
    if (isSubscriptionUpdating) return;
    if (!user) {
      setActionError('Sign in to subscribe to posts.');
      return;
    }

    setIsSubscriptionUpdating(true);
    setActionError('');
    try {
      const response = await axiosClient.post(`/posts/${post.id}/subscribe`);
      if (response.data?.action !== 'added' && response.data?.action !== 'removed') {
        throw new Error('The subscription response did not include an action.');
      }
      onSubscriptionChange?.(post.id, response.data.action === 'added');
    } catch (error) {
      console.error('Unable to update post subscription.', error);
      setActionError(
        error.response?.data?.message ||
          error.message ||
          'Unable to update your subscription. Please try again.',
      );
    } finally {
      setIsSubscriptionUpdating(false);
    }
  }

  async function handleToggleFavorite() {
    if (isFavoriteUpdating) return;
    if (!user) {
      setActionError('Sign in to manage favorite posts.');
      return;
    }

    setIsFavoriteUpdating(true);
    setActionError('');
    try {
      const response = post.is_favorite
        ? await axiosClient.delete(`/posts/${post.id}/favorite`)
        : await axiosClient.post(`/posts/${post.id}/favorite`);
      const action = response.data?.action;
      if (action !== 'added' && action !== 'removed') {
        throw new Error('The favorites response did not include an action.');
      }
      const nextIsSaved = action === 'added';
      onFavoriteChange?.(post.id, nextIsSaved);
    } catch (error) {
      console.error('Unable to update favorite post.', error);
      setActionError(
        error.response?.data?.message ||
          error.message ||
          'Unable to update favorites. Please try again.',
      );
    } finally {
      setIsFavoriteUpdating(false);
    }
  }

  function openPost(event) {
    if (event.target.closest('button, a, input, select, textarea, form, [role="button"]')) {
      return;
    }
    navigate(`/posts/${post.id}`);
  }

  function handlePostKeyDown(event) {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      navigate(`/posts/${post.id}`);
    }
  }

  return (
    <div className={isDetail ? 'post-detail-layout' : 'post-card-layout'}>
      <article
        className={`post-card${isDetail ? ' post-card-detail' : ' post-card-clickable'}`}
        id={`post-${post.id}`}
        onClick={isDetail ? undefined : openPost}
        onKeyDown={isDetail ? undefined : handlePostKeyDown}
        tabIndex={isDetail ? undefined : 0}
        role={isDetail ? undefined : 'link'}
        aria-label={isDetail ? undefined : `Open post: ${post.title || 'Untitled post'}`}
      >
      {isDetail && <h1 className="post-detail-heading">{post.title || 'Untitled post'}</h1>}
      <div className="post-voting" aria-label={`Post score: ${score}`}>
        <button
          className={`post-vote-button${vote === 1 ? ' is-active' : ''}`}
          type="button"
          aria-label="Upvote post"
          aria-pressed={vote === 1}
          disabled={isVoting}
          onClick={() => handleVote(1)}
        >
          <span className="post-vote-icon post-vote-icon-up" aria-hidden="true" />
        </button>
        <span className="post-score">{score}</span>
        <button
          className={`post-vote-button${vote === -1 ? ' is-active is-downvote' : ''}`}
          type="button"
          aria-label="Downvote post"
          aria-pressed={vote === -1}
          disabled={isVoting}
          onClick={() => handleVote(-1)}
        >
          <span className="post-vote-icon post-vote-icon-down" aria-hidden="true" />
        </button>
      </div>

      <div className="post-main">
        <div className="post-meta">
          <UserHoverCard
            userId={post.author_id}
            login={post.author_login}
            fullName={post.author_full_name}
            avatar={post.author_avatar}
          />
          {publishDate && (
            <>
              <span className="post-meta-separator" aria-hidden="true">·</span>
              <time dateTime={post.publish_date}>{publishDate}</time>
            </>
          )}
          {status !== 'active' && (
            <span className="post-status">{status}</span>
          )}
        </div>

        {!isDetail && <h2 className="post-title">{post.title || 'Untitled post'}</h2>}
        {post.content && <p className="post-content">{post.content}</p>}
        {postImages.length > 0 && (
          <div className="post-media-gallery" aria-label="Post images">
            {postImages.map((image) => {
              const imageUrl = getPostImageUrl(image.image_url);
              if (!imageUrl) return null;

              return (
                <img
                  key={image.id ?? `${image.image_url}-${image.post_id}`}
                  className="post-media-image"
                  src={imageUrl}
                  alt=""
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.style.display = 'none';
                  }}
                />
              );
            })}
          </div>
        )}

        <div className="post-footer">
          <div className="post-categories" aria-label="Post categories">
            {categories.map((category) => (
              <button
                className="post-category"
                key={category.id ?? category.title}
                type="button"
                onClick={() => {
                  if (category.id != null) {
                    onCategorySelect?.(String(category.id));
                  }
                }}
              >
                {category.title}
              </button>
            ))}
          </div>

          <div className="post-actions">
            {!isDetail && (
              <button
                className="post-action-button"
                type="button"
                onClick={() => navigate(`/posts/${post.id}`)}
              >
                <img
                  className="post-comment-icon"
                  src="/icons/comment-svgrepo-com.svg"
                  alt=""
                  aria-hidden="true"
                />
                <span>
                  {commentsCount == null
                    ? 'Comments'
                    : `${commentsCount} ${commentsCount === 1 ? 'comment' : 'comments'}`}
                </span>
              </button>
            )}

            {!isDetail && (
              <div className="post-options" ref={optionsRef}>
                <button
                  className="post-action-button post-options-trigger"
                  type="button"
                  aria-label="Post options"
                  aria-expanded={isOptionsOpen}
                  onClick={() => setIsOptionsOpen((open) => !open)}
                >
                  <span aria-hidden="true">•••</span>
                </button>
                {isOptionsOpen && (
                  <div className="post-options-menu">
                    <button type="button" disabled={isSubscriptionUpdating} onClick={handleToggleSubscription}>
                      {post.is_subscribed ? 'Unsubscribe from post' : 'Subscribe to post'}
                    </button>
                    <button type="button" disabled={isFavoriteUpdating} onClick={handleToggleFavorite}>
                      {post.is_favorite ? 'Remove from saved' : 'Save post'}
                    </button>
                    {canEditPost && !isDetail && (
                      <button type="button" onClick={() => navigate(`/posts/${post.id}/edit`)}>
                        Edit post
                      </button>
                    )}
                    {canManagePost && (
                      <button
                        type="button"
                        disabled={isStatusUpdating}
                        onClick={handleTogglePostStatus}
                      >
                        {status === 'active' ? 'Close post' : 'Open post'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        {actionError && (
          <p className="post-action-error" role="alert">
            {actionError}
          </p>
        )}
      </div>
      </article>
      {isDetail && (
        <aside
          className={`post-detail-actions post-detail-actions-count-${detailActionCount}`}
          aria-label="Post actions"
        >
          <button
            className={`post-action-button post-detail-action post-subscribe-action${post.is_subscribed ? ' is-selected' : ''}`}
            type="button"
            aria-pressed={Boolean(post.is_subscribed)}
            disabled={isSubscriptionUpdating}
            onClick={handleToggleSubscription}
          >
            {isSubscriptionUpdating
              ? 'Updating…'
              : post.is_subscribed
                ? 'Subscribed'
                : 'Subscribe'}
          </button>
          <button
            className={`post-action-button post-detail-action post-favorite-action${post.is_favorite ? ' is-selected' : ''}`}
            type="button"
            aria-label={post.is_favorite ? 'Remove post from saved' : 'Save post'}
            aria-pressed={Boolean(post.is_favorite)}
            disabled={isFavoriteUpdating}
            onClick={handleToggleFavorite}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6.75 3.75h10.5a1.5 1.5 0 0 1 1.5 1.5v15l-6.75-4.5-6.75 4.5v-15a1.5 1.5 0 0 1 1.5-1.5Z" />
            </svg>
            {isFavoriteUpdating ? 'Updating…' : post.is_favorite ? 'Saved' : 'Save'}
          </button>
          {canEditPost && (
            <button
              className="post-action-button post-detail-action"
              type="button"
              onClick={() => navigate(`/posts/${post.id}/edit`)}
            >
              Edit post
            </button>
          )}
          {isStatusActionVisible && (
            <button
              className={`post-action-button post-detail-action post-status-action${status === 'active' ? ' is-close-action' : ''}`}
              type="button"
              disabled={isStatusUpdating}
              onClick={handleTogglePostStatus}
            >
              {isStatusUpdating
                ? 'Updating…'
                : status === 'active'
                  ? 'Close post'
                  : 'Open post'}
            </button>
          )}
        </aside>
      )}
    </div>
  );
}

export default Post;
