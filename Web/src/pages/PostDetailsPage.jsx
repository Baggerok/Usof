import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { axiosClient } from '../services/axiosClient';
import { restoreCurrentUser } from '../services/authSlice';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../components/Header/Header';
import Comment from '../components/Comment/Comment';
import CommentForm from '../components/Comment/CommentForm';
import Post from '../components/Post/Post';
import './PostDetailsPage.css';

const COMMENTS_PAGE_SIZE = 100;

async function getPostComments(postId, signal) {
  const firstPage = await axiosClient.get(
    `/posts/${postId}/comments?page=1&limit=${COMMENTS_PAGE_SIZE}&sort=oldest`,
    { signal },
  );
  const firstData = firstPage.data?.data;
  if (!Array.isArray(firstData)) {
    throw new Error('The comments response did not contain a comment list.');
  }

  const reportedTotalPages = Number(firstPage.data.pagination?.totalPages ?? 1);
  if (!Number.isSafeInteger(reportedTotalPages) || reportedTotalPages < 0) {
    throw new Error('The comments response contained invalid pagination data.');
  }
  const totalPages = Math.max(reportedTotalPages, 1);

  const otherPages = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      axiosClient.get(
        `/posts/${postId}/comments?page=${index + 2}&limit=${COMMENTS_PAGE_SIZE}&sort=oldest`,
        { signal },
      ),
    ),
  );

  const allComments = [
    ...firstData,
    ...otherPages.flatMap((response) => {
      if (!Array.isArray(response.data?.data)) {
        throw new Error('A comments page did not contain a comment list.');
      }
      return response.data.data;
    }),
  ];

  return allComments;
}

function buildCommentTree(comments) {
  const nodes = new Map();
  comments.forEach((comment) => {
    nodes.set(String(comment.id), { ...comment, replies: [] });
  });

  const roots = [];
  nodes.forEach((comment) => {
    const parent = comment.parent_id == null
      ? null
      : nodes.get(String(comment.parent_id));
    if (parent) {
      parent.replies.push(comment);
    } else {
      if (comment.parent_id != null) {
        comment.isOrphanedReply = true;
      }
      roots.push(comment);
    }
  });

  return roots;
}

function countCommentTree(comments) {
  return comments.reduce(
    (total, comment) => (
      total +
      Number(comment.status === 'active') +
      countCommentTree(comment.replies ?? [])
    ),
    0,
  );
}

function PostDetailsPage() {
  const { postId } = useParams();
  const dispatch = useDispatch();
  const userStatus = useSelector((state) => state.auth.status);
  const user = useSelector((state) => state.auth.user);
  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [collapsedIds, setCollapsedIds] = useState(() => new Set());
  const [activeReplyId, setActiveReplyId] = useState(null);
  const [submittingCommentFor, setSubmittingCommentFor] = useState(null);
  const [commentFormErrors, setCommentFormErrors] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const currentPostId = post?.id;
  const commentTree = useMemo(() => buildCommentTree(comments), [comments]);
  const visibleCommentsCount = useMemo(() => countCommentTree(commentTree), [commentTree]);

  useEffect(() => {
    if (post?.title) {
      document.title = `${post.title} | USOF`;
    }
  }, [post?.title]);

  useEffect(() => {
    if (userStatus === 'idle') dispatch(restoreCurrentUser());
  }, [dispatch, userStatus]);

  useEffect(() => {
    if (userStatus !== 'authenticated' || user?.id == null || currentPostId == null) {
      return undefined;
    }

    const controller = new AbortController();
    async function loadUserPostFlags() {
      const [favoritesResult, subscriptionsResult] = await Promise.allSettled([
        axiosClient.get('/users/favorites', { signal: controller.signal }),
        axiosClient.get('/users/subscriptions', { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;

      if (favoritesResult.status === 'fulfilled') {
        const favorites = favoritesResult.value.data?.data;
        if (Array.isArray(favorites)) {
          setPost((currentPost) => ({
            ...currentPost,
            is_favorite: favorites.some(
              (favorite) => String(favorite.id) === String(currentPostId),
            ),
          }));
        }
      } else {
        console.error('Unable to load favorite status for post.', favoritesResult.reason);
      }

      if (subscriptionsResult.status === 'fulfilled') {
        const subscriptions = subscriptionsResult.value.data?.data;
        if (Array.isArray(subscriptions)) {
          setPost((currentPost) => ({
            ...currentPost,
            is_subscribed: subscriptions.some(
              (subscription) => String(subscription.id) === String(currentPostId),
            ),
          }));
        }
      } else {
        console.error('Unable to load subscription status for post.', subscriptionsResult.reason);
      }
    }

    loadUserPostFlags();
    return () => controller.abort();
  }, [currentPostId, user?.id, userStatus]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPostAndComments() {
      setIsLoading(true);
      setErrorMessage('');
      try {
        const [postResponse, commentsResult] = await Promise.all([
          axiosClient.get(`/posts/${postId}`, { signal: controller.signal }),
          getPostComments(postId, controller.signal),
        ]);

        if (!postResponse.data?.data) {
          throw new Error('The post response did not contain a post.');
        }
        setPost(postResponse.data.data);
        setComments(commentsResult);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Unable to load post and comments.', error);
        setErrorMessage(
          error.response?.data?.message || 'Unable to load this post. Please try again later.',
        );
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    loadPostAndComments();
    return () => controller.abort();
  }, [postId]);

  function toggleComment(commentId) {
    setCollapsedIds((currentIds) => {
      const nextIds = new Set(currentIds);
      if (nextIds.has(commentId)) {
        nextIds.delete(commentId);
      } else {
        nextIds.add(commentId);
      }
      return nextIds;
    });
  }

  function startReply(commentId) {
    setCommentFormErrors({});
    setActiveReplyId((currentId) => currentId === commentId ? null : commentId);
  }

  async function createComment(parentId, content) {
    const target = parentId == null ? 'root' : `reply:${parentId}`;
    if (submittingCommentFor !== null) return false;

    if (!user) {
      setCommentFormErrors((currentErrors) => ({
        ...currentErrors,
        [target]: 'Sign in to write a comment.',
      }));
      return false;
    }

    setSubmittingCommentFor(target);
    setCommentFormErrors((currentErrors) => ({ ...currentErrors, [target]: '' }));
    try {
      const endpoint = parentId == null
        ? `/posts/${postId}/comments`
        : `/posts/${postId}/comments/${parentId}`;
      const response = await axiosClient.post(endpoint, { content });
      const responseComment = response.data?.data;
      if (!responseComment || responseComment.id == null) {
        throw new Error('The create comment response did not contain a comment.');
      }

      const createdComment = {
        ...responseComment,
        author_id: responseComment.author_id ?? user.id,
        author_full_name: responseComment.author_full_name ?? user.full_name,
        author_login: responseComment.author_login ?? user.login,
        author_avatar: responseComment.author_avatar ?? user.profile_picture,
        post_id: responseComment.post_id ?? postId,
        parent_id: responseComment.parent_id ?? parentId,
        publish_date: responseComment.publish_date ?? new Date().toISOString(),
        edited_at: responseComment.edited_at ?? null,
        status: responseComment.status ?? 'active',
        rating: responseComment.rating ?? 0,
      };
      setComments((currentComments) => [...currentComments, createdComment]);
      setPost((currentPost) => ({
        ...currentPost,
        comments_count: Number(currentPost.comments_count ?? currentPost.comment_count ?? 0) + 1,
      }));
      if (parentId != null) setActiveReplyId(null);
      return true;
    } catch (error) {
      console.error('Unable to create comment.', error);
      setCommentFormErrors((currentErrors) => ({
        ...currentErrors,
        [target]: error.response?.data?.message
          || 'Unable to post your comment. Please try again.',
      }));
      return false;
    } finally {
      setSubmittingCommentFor(null);
    }
  }

  function updateComment(commentId, updatedComment) {
    const previousComment = comments.find(
      (comment) => String(comment.id) === String(commentId),
    );
    setComments((currentComments) => currentComments.map((comment) => (
      String(comment.id) === String(commentId)
        ? { ...comment, ...updatedComment }
        : comment
    )));
    if (previousComment && previousComment.status !== updatedComment.status) {
      const previousIsActive = previousComment.status === 'active';
      const nextIsActive = updatedComment.status === 'active';
      if (previousIsActive !== nextIsActive) {
        setPost((currentPost) => ({
          ...currentPost,
          comments_count: Math.max(
            0,
            Number(currentPost.comments_count ?? currentPost.comment_count ?? 0)
              + (nextIsActive ? 1 : -1),
          ),
        }));
      }
    }
  }

  function updatePostFlag(flag, value) {
    setPost((currentPost) => ({ ...currentPost, [flag]: value }));
  }

  return (
    <div className="post-details-page">
      <Header />
      <main className="post-details-content">
        <Link className="post-details-back" to="/posts">← Back to posts</Link>
        {isLoading ? (
          <p className="post-details-state">Loading post…</p>
        ) : errorMessage ? (
          <p className="post-details-state post-details-error" role="alert">
            {errorMessage}
          </p>
        ) : post ? (
          <>
            <Post
              post={post}
              isDetail
              onFavoriteChange={(_, value) => updatePostFlag('is_favorite', value)}
              onSubscriptionChange={(_, value) => updatePostFlag('is_subscribed', value)}
              onStatusChange={(_, value) => updatePostFlag('status', value)}
            />
            <section className="post-comments-section" aria-label="Comments">
              <h2 className="post-comments-heading">
                {visibleCommentsCount} {visibleCommentsCount === 1 ? 'comment' : 'comments'}
              </h2>
              <CommentForm
                placeholder="Join the conversation"
                submitLabel="Comment"
                onSubmit={(content) => createComment(null, content)}
                isBusy={submittingCommentFor !== null}
                isSubmitting={submittingCommentFor === 'root'}
                error={commentFormErrors.root || ''}
              />
              {commentTree.length ? (
                <ul className="comment-tree">
                  {commentTree.map((comment) => (
                    <Comment
                      key={comment.id}
                      comment={comment}
                      collapsedIds={collapsedIds}
                      onToggle={toggleComment}
                      isRoot
                      activeReplyId={activeReplyId}
                      onStartReply={startReply}
                      onCancelReply={() => setActiveReplyId(null)}
                      onSubmitReply={createComment}
                      onCommentUpdate={updateComment}
                      submittingCommentFor={submittingCommentFor}
                      commentFormErrors={commentFormErrors}
                    />
                  ))}
                </ul>
              ) : (
                <p className="post-details-state">No comments yet.</p>
              )}
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}

export default PostDetailsPage;
