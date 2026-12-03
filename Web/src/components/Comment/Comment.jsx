import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { axiosClient } from '../../services/axiosClient';
import UserHoverCard from '../UserHoverCard/UserHoverCard';
import CommentForm from './CommentForm';
import './Comment.css';

const DEFAULT_AVATAR = '/icons/user-svgrepo-com.svg';

function formatCommentDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getAvatarUrl(value) {
  if (!value) return DEFAULT_AVATAR;
  if (/^https?:\/\//i.test(value)) return value;

  const path = value.replace(/^\/+/, '');
  const publicPath = path.startsWith('uploads/') ? path : `uploads/${path}`;
  return `${new URL(axiosClient.defaults.baseURL).origin}/${publicPath}`;
}

function Comment({
  comment,
  collapsedIds,
  onToggle,
  isRoot = false,
  activeReplyId,
  onStartReply,
  onCancelReply,
  onSubmitReply,
  onCommentUpdate,
  submittingCommentFor,
  commentFormErrors,
}) {
  const user = useSelector((state) => state.auth.user);
  const isCollapsed = collapsedIds.has(String(comment.id));
  const publishDate = formatCommentDate(comment.publish_date);
  const avatarUrl = getAvatarUrl(comment.author_avatar);
  const replies = comment.replies ?? [];
  const commentId = String(comment.id);
  const replyTarget = `reply:${commentId}`;
  const hasRepliesOrReplyForm = replies.length > 0 || activeReplyId === commentId;
  const isAuthor = user?.id != null && String(user.id) === String(comment.author_id);
  const canManageStatus = isAuthor || user?.role === 'admin';
  const [rating, setRating] = useState(() => Number(comment.rating) || 0);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(comment.content);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [vote, setVote] = useState(comment.user_vote ?? null);
  const [voteKnown, setVoteKnown] = useState(
    Object.prototype.hasOwnProperty.call(comment, 'user_vote'),
  );
  const [isLoadingVote, setIsLoadingVote] = useState(false);
  const [isVoting, setIsVoting] = useState(false);
  const [actionError, setActionError] = useState('');

  async function saveCommentEdit() {
    const content = editContent.trim();
    if (!content || isUpdating) return;

    setIsUpdating(true);
    setActionError('');
    try {
      const response = await axiosClient.patch(`/comments/${comment.id}`, { content });
      const updatedComment = response.data?.data;
      if (!updatedComment || typeof updatedComment.content !== 'string' || !updatedComment.edited_at) {
        throw new Error('The update response did not contain the edited comment.');
      }
      onCommentUpdate(comment.id, updatedComment);
      setEditContent(updatedComment.content);
      setIsEditing(false);
    } catch (error) {
      console.error('Unable to edit comment.', error);
      setActionError(
        error.response?.data?.message || error.message || 'Unable to edit this comment.',
      );
    } finally {
      setIsUpdating(false);
    }
  }

  async function toggleCommentStatus() {
    if (isUpdating) return;
    const status = comment.status === 'inactive' ? 'active' : 'inactive';

    setIsUpdating(true);
    setActionError('');
    try {
      const response = await axiosClient.patch(`/comments/${comment.id}`, { status });
      const updatedComment = response.data?.data;
      if (!updatedComment || updatedComment.status !== status) {
        throw new Error('The update response did not contain the new comment status.');
      }
      onCommentUpdate(comment.id, updatedComment);
      if (status === 'inactive') onCancelReply(commentId);
    } catch (error) {
      console.error('Unable to update comment status.', error);
      setActionError(
        error.response?.data?.message || error.message || 'Unable to update comment status.',
      );
    } finally {
      setIsUpdating(false);
    }
  }

  async function deleteComment() {
    if (isDeleting || !window.confirm('Delete this comment? Its replies will remain visible.')) {
      return;
    }

    setIsDeleting(true);
    setActionError('');
    try {
      const response = await axiosClient.delete(`/comments/${comment.id}`);
      const deletedComment = response.data?.data;
      if (
        !deletedComment ||
        deletedComment.status !== 'deleted' ||
        deletedComment.content !== '[deleted]'
      ) {
        throw new Error('The delete response did not contain the deleted comment.');
      }
      onCommentUpdate(comment.id, { ...comment, ...deletedComment });
    } catch (error) {
      console.error('Unable to delete comment.', error);
      setActionError(
        error.response?.data?.message || error.message || 'Unable to delete this comment. Please try again.',
      );
    } finally {
      setIsDeleting(false);
    }
  }

  useEffect(() => {
    if (user?.id == null || voteKnown) return undefined;

    const controller = new AbortController();
    async function loadUserVote() {
      setIsLoadingVote(true);
      try {
        const response = await axiosClient.get(`/comments/${comment.id}/like`, {
          signal: controller.signal,
        });
        const likes = response.data?.data;
        if (!Array.isArray(likes)) {
          throw new Error('The comment likes response did not contain a list.');
        }
        const userVote = likes.find(
          (like) => String(like.user_id) === String(user.id),
        )?.type ?? null;
        setVote(userVote);
        setVoteKnown(true);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Unable to load comment vote.', error);
        setActionError(
          error.response?.data?.message || 'Unable to load your vote for this comment.',
        );
      } finally {
        if (!controller.signal.aborted) setIsLoadingVote(false);
      }
    }

    loadUserVote();
    return () => controller.abort();
  }, [comment.id, user?.id, voteKnown]);

  async function handleVote(nextVote) {
    if (isVoting || isLoadingVote) return;
    if (!user) {
      setActionError('Sign in to vote on comments.');
      return;
    }

    setIsVoting(true);
    setActionError('');
    try {
      let currentVote = vote;
      if (!voteKnown) {
        const response = await axiosClient.get(`/comments/${comment.id}/like`);
        const likes = response.data?.data;
        if (!Array.isArray(likes)) {
          throw new Error('The comment likes response did not contain a list.');
        }
        currentVote = likes.find(
          (like) => String(like.user_id) === String(user.id),
        )?.type ?? null;
        setVote(currentVote);
        setVoteKnown(true);
      }

      const nextType = nextVote === 1 ? 'like' : 'dislike';
      if (currentVote === nextType) {
        await axiosClient.delete(`/comments/${comment.id}/like`);
        setRating((currentRating) => currentRating - nextVote);
        setVote(null);
      } else {
        await axiosClient.post(`/comments/${comment.id}/like`, { type: nextType });
        const previousValue = currentVote === 'like' ? 1 : currentVote === 'dislike' ? -1 : 0;
        setRating((currentRating) => currentRating + nextVote - previousValue);
        setVote(nextType);
      }
      setVoteKnown(true);
    } catch (error) {
      console.error('Unable to update comment vote.', error);
      setActionError(
        error.response?.data?.message || 'Unable to update your vote. Please try again.',
      );
    } finally {
      setIsVoting(false);
    }
  }

  return (
    <li
      className={`comment-node${isRoot ? ' comment-node-root' : ''}${hasRepliesOrReplyForm ? ' comment-node-branch' : ''}`}
    >
      <article className="comment-card">
        <header className="comment-meta">
          <span
            className={`comment-avatar-shell${comment.author_avatar ? '' : ' comment-avatar-shell-placeholder'}`}
            aria-hidden="true"
          >
            <img
              className={`comment-avatar${comment.author_avatar ? '' : ' comment-avatar-placeholder'}`}
              src={avatarUrl}
              alt=""
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = DEFAULT_AVATAR;
                event.currentTarget.className = 'comment-avatar comment-avatar-placeholder';
                event.currentTarget.parentElement.classList.add('comment-avatar-shell-placeholder');
              }}
            />
          </span>
          <div className="comment-meta-details">
            <UserHoverCard
              userId={comment.author_id}
              login={comment.author_login}
              fullName={comment.author_full_name}
              avatar={comment.author_avatar}
              displayName={comment.author_full_name || comment.author_login || 'Unknown user'}
              showAvatar={false}
            />
          {publishDate && (
            <>
              <span aria-hidden="true">·</span>
              <time dateTime={comment.publish_date}>{publishDate}</time>
            </>
          )}
          {comment.isOrphanedReply && (
            <span className="comment-context">reply to hidden comment</span>
          )}
          {comment.edited_at && comment.status !== 'deleted' && (
            <span className="comment-edited">(edited)</span>
          )}
          {comment.status === 'inactive' && (
            <span className="comment-status">hidden</span>
          )}
          </div>
        </header>
        {isEditing ? (
          <div className="comment-edit">
            <textarea
              className="comment-edit-textarea"
              aria-label="Edit comment"
              value={editContent}
              onChange={(event) => setEditContent(event.target.value)}
              rows={3}
              disabled={isUpdating}
            />
            <div className="comment-edit-actions">
              <button
                className="comment-action-button"
                type="button"
                disabled={isUpdating}
                onClick={() => {
                  setEditContent(comment.content);
                  setIsEditing(false);
                }}
              >
                Cancel
              </button>
              <button
                className="comment-action-button"
                type="button"
                disabled={isUpdating || !editContent.trim() || editContent.trim() === comment.content}
                onClick={saveCommentEdit}
              >
                {isUpdating ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        ) : (
          <p className="comment-content">{comment.content}</p>
        )}
        <div className="comment-actions">
          <button
            className={`comment-vote-button${vote === 'like' ? ' is-active' : ''}`}
            type="button"
            aria-label="Upvote comment"
            aria-pressed={vote === 'like'}
            disabled={comment.status === 'deleted' || isVoting || isLoadingVote}
            onClick={() => handleVote(1)}
          >
            <span className="comment-vote-icon comment-vote-icon-up" aria-hidden="true" />
          </button>
          <span className="comment-rating">{rating}</span>
          <button
            className={`comment-vote-button${vote === 'dislike' ? ' is-active is-downvote' : ''}`}
            type="button"
            aria-label="Downvote comment"
            aria-pressed={vote === 'dislike'}
            disabled={comment.status === 'deleted' || isVoting || isLoadingVote}
            onClick={() => handleVote(-1)}
          >
            <span className="comment-vote-icon comment-vote-icon-down" aria-hidden="true" />
          </button>
          <button
            className="comment-action-button"
            type="button"
            aria-expanded={activeReplyId === commentId}
            disabled={comment.status === 'inactive'}
            onClick={() => onStartReply(commentId)}
          >
            Reply
          </button>
          {isAuthor && comment.status !== 'deleted' && (
            <button
              className="comment-action-button"
              type="button"
              disabled={isUpdating || isDeleting}
              onClick={() => {
                setEditContent(comment.content);
                setIsEditing(true);
              }}
            >
              Edit
            </button>
          )}
          {canManageStatus && comment.status !== 'deleted' && (
            <>
              <button
                className="comment-action-button"
                type="button"
                disabled={isUpdating || isDeleting}
                onClick={toggleCommentStatus}
              >
                {comment.status === 'inactive' ? 'Restore' : 'Hide'}
              </button>
              <button
                className="comment-action-button comment-delete-button"
                type="button"
                disabled={isUpdating || isDeleting}
                onClick={deleteComment}
              >
                {isDeleting ? 'Deleting…' : 'Delete'}
              </button>
            </>
          )}
        </div>
        {replies.length > 0 && (
          <button
            className="comment-collapse-button"
            type="button"
            aria-label={isCollapsed
              ? `Show ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`
              : 'Hide replies'}
            aria-expanded={!isCollapsed}
            onClick={() => onToggle(commentId)}
          >
            {isCollapsed ? '+' : '−'}
          </button>
        )}
        {actionError && (
          <p className="comment-action-error" role="alert">{actionError}</p>
        )}
        {activeReplyId === commentId && comment.status !== 'inactive' && (
          <CommentForm
            placeholder={`Reply to ${comment.author_full_name || comment.author_login || 'this comment'}`}
            submitLabel="Reply"
            onSubmit={(content) => onSubmitReply(comment.id, content)}
            onCancel={() => onCancelReply(commentId)}
            isBusy={submittingCommentFor !== null}
            isSubmitting={submittingCommentFor === replyTarget}
            error={commentFormErrors[replyTarget] || ''}
          />
        )}
      </article>
      {!isCollapsed && replies.length > 0 && (
        <ul className="comment-replies">
          {replies.map((reply) => (
            <Comment
              key={reply.id}
              comment={reply}
              collapsedIds={collapsedIds}
              onToggle={onToggle}
              activeReplyId={activeReplyId}
              onStartReply={onStartReply}
              onCancelReply={onCancelReply}
              onSubmitReply={onSubmitReply}
              onCommentUpdate={onCommentUpdate}
              submittingCommentFor={submittingCommentFor}
              commentFormErrors={commentFormErrors}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export default Comment;
