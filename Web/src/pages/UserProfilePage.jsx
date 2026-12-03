import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../components/Header/Header';
import Pagination from '../components/Pagination/Pagination';
import Post from '../components/Post/Post';
import { axiosClient } from '../services/axiosClient';
import { restoreCurrentUser } from '../services/authSlice';
import './UserProfilePage.css';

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

function UserProfilePage() {
  const { userId } = useParams();
  const dispatch = useDispatch();
  const userStatus = useSelector((state) => state.auth.status);
  const currentUser = useSelector((state) => state.auth.user);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('posts');
  const [posts, setPosts] = useState([]);
  const favoriteIdsRef = useRef(new Set());
  const subscribedIdsRef = useRef(new Set());
  const [flagsUserId, setFlagsUserId] = useState(null);
  const [totalPosts, setTotalPosts] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [feedRevision, setFeedRevision] = useState(0);
  const [isLoadingPosts, setIsLoadingPosts] = useState(false);
  const [postsError, setPostsError] = useState('');
  const isOwnProfile = profile != null && String(profile.id) === String(currentUser?.id);
  const profileAvatar = getAvatarUrl(profile?.profile_picture);
  const profileId = profile?.id;

  useEffect(() => {
    if (userStatus === 'idle') dispatch(restoreCurrentUser());
  }, [dispatch, userStatus]);

  useEffect(() => {
    if (
      profileId == null ||
      String(profileId) !== String(currentUser?.id)
    ) return;

    // Keep the profile in sync if account details change in another view.
    // eslint-disable-next-line react/set-state-in-effect
    setProfile((current) => current && ({
      ...current,
      login: currentUser.login,
      full_name: currentUser.full_name,
      email: currentUser.email,
      profile_picture: currentUser.profile_picture,
    }));
  }, [
    currentUser?.email,
    currentUser?.full_name,
    currentUser?.id,
    currentUser?.login,
    currentUser?.profile_picture,
    profileId,
  ]);

  useEffect(() => {
    // Clear the previous route's profile and feed when the profile ID changes.
    // eslint-disable-next-line react/set-state-in-effect
    setProfile(null);
    setPosts([]);
    setTotalPosts(0);
    setPage(1);
    setActiveTab('posts');

    if (userStatus === 'idle' || userStatus === 'loading') return undefined;
    if (userStatus !== 'authenticated') {
      setProfileError('Sign in to view user profiles.');
      setIsProfileLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    async function loadProfile() {
      setIsProfileLoading(true);
      setProfileError('');
      try {
        const response = await axiosClient.get(`/users/${userId}/profile`, {
          signal: controller.signal,
        });
        const nextProfile = response.data?.data;
        if (!nextProfile || String(nextProfile.id) !== String(userId)) {
          throw new Error('The profile response did not contain the requested user.');
        }
        setProfile(nextProfile);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Unable to load user profile page.', error);
        setProfileError(
          error.response?.data?.message || error.message || 'Unable to load this profile.',
        );
      } finally {
        if (!controller.signal.aborted) setIsProfileLoading(false);
      }
    }

    loadProfile();
    return () => controller.abort();
  }, [userId, userStatus]);

  useEffect(() => {
    if (userStatus !== 'authenticated' || currentUser?.id == null) return undefined;

    const controller = new AbortController();
    async function loadPostFlags() {
      favoriteIdsRef.current = new Set();
      subscribedIdsRef.current = new Set();
      const [favoritesResult, subscriptionsResult] = await Promise.allSettled([
        axiosClient.get('/users/favorites', { signal: controller.signal }),
        axiosClient.get('/users/subscriptions', { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;

      if (favoritesResult.status === 'fulfilled' && Array.isArray(favoritesResult.value.data?.data)) {
        favoriteIdsRef.current = new Set(
          favoritesResult.value.data.data.map((post) => String(post.id)),
        );
      } else if (favoritesResult.status === 'rejected') {
        console.error('Unable to load favorites for profile posts.', favoritesResult.reason);
      }

      if (subscriptionsResult.status === 'fulfilled' && Array.isArray(subscriptionsResult.value.data?.data)) {
        subscribedIdsRef.current = new Set(
          subscriptionsResult.value.data.data.map((post) => String(post.id)),
        );
      } else if (subscriptionsResult.status === 'rejected') {
        console.error('Unable to load subscriptions for profile posts.', subscriptionsResult.reason);
      }
      setFlagsUserId(String(currentUser.id));
    }

    loadPostFlags();
    return () => controller.abort();
  }, [currentUser?.id, userStatus]);

  useEffect(() => {
    if (
      !profile ||
      userStatus !== 'authenticated' ||
      flagsUserId !== String(currentUser?.id)
    ) return undefined;
    if (['subscriptions', 'favorites'].includes(activeTab) && !isOwnProfile) {
      return undefined;
    }

    const controller = new AbortController();
    async function loadPosts() {
      setIsLoadingPosts(true);
      setPostsError('');

      try {
        let response;
        if (activeTab === 'comments') {
          response = await axiosClient.get(
            `/users/${profile.id}/comments?page=${page}&limit=${pageSize}`,
            { signal: controller.signal },
          );
        } else {
          const params = new URLSearchParams({
            page: String(page),
            limit: String(pageSize),
            sort: 'date',
            order: 'DESC',
            status: 'active',
          });
          if (activeTab === 'subscriptions') {
            params.set('subscribed', 'true');
          } else if (activeTab === 'favorites') {
            params.set('favorited', 'true');
          } else {
            params.set('author_id', String(profile.id));
          }
          response = await axiosClient.get(`/posts?${params.toString()}`, {
            signal: controller.signal,
          });
        }

        if (!Array.isArray(response.data?.data)) {
          throw new Error('The feed response did not contain a list.');
        }

        const items = activeTab === 'comments'
          ? response.data.data
          : response.data.data.map((post) => ({
            ...post,
            is_favorite: activeTab === 'favorites' ||
              favoriteIdsRef.current.has(String(post.id)),
            is_subscribed: activeTab === 'subscriptions' ||
              subscribedIdsRef.current.has(String(post.id)),
          }));
        setPosts(items);
        setTotalPosts(Number(response.data.pagination?.total ?? response.data.count ?? 0));
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Unable to load profile posts.', error);
        setPostsError(error.response?.data?.message || error.message || 'Unable to load posts.');
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingPosts(false);
        }
      }
    }

    loadPosts();
    return () => controller.abort();
  }, [activeTab, currentUser?.id, feedRevision, flagsUserId, isOwnProfile, page, pageSize, profile, userStatus]);

  function removePostFromFeed(postId) {
    setPosts((current) => current.filter((post) => String(post.id) !== String(postId)));
    const nextTotal = Math.max(0, totalPosts - 1);
    setTotalPosts(nextTotal);
    const nextPage = Math.max(1, Math.min(page, Math.ceil(nextTotal / pageSize) || 1));
    if (nextPage !== page) {
      setPosts([]);
      setPage(nextPage);
    } else {
      setFeedRevision((current) => current + 1);
    }
  }

  function updatePostFlag(postId, flag, value) {
    const ids = flag === 'is_favorite' ? favoriteIdsRef.current : subscribedIdsRef.current;
    if (value) ids.add(String(postId));
    else ids.delete(String(postId));
    if (
      !value &&
      ((flag === 'is_subscribed' && activeTab === 'subscriptions') ||
        (flag === 'is_favorite' && activeTab === 'favorites'))
    ) {
      removePostFromFeed(postId);
      return;
    }
    setPosts((current) => current.map((post) => (
      String(post.id) === String(postId) ? { ...post, [flag]: value } : post
    )));
  }

  function updatePostStatus(postId, status) {
    if (status !== 'active') {
      removePostFromFeed(postId);
      return;
    }
    setPosts((current) => current.map((post) => (
      String(post.id) === String(postId) ? { ...post, status } : post
    )));
  }

  function selectTab(tab) {
    setPosts([]);
    setTotalPosts(0);
    setPage(1);
    setActiveTab(tab);
  }

  function changePage(nextPage) {
    setPosts([]);
    setPage(nextPage);
  }

  const shownCount = totalPosts;
  const feedLabel = {
    posts: 'User posts',
    comments: 'User comments',
    subscriptions: 'Subscribed posts',
    favorites: 'Favorite posts',
  }[activeTab];
  const displayName = profile?.full_name && profile.full_name !== 'deleted'
    ? profile.full_name
    : profile?.login;
  const joinDate = formatJoinDate(profile?.created_at);

  return (
    <div className="user-profile-page">
      <Header />
      <main className="user-profile-content">
        <Link className="user-profile-back" to="/posts">← Back to posts</Link>

        {isProfileLoading ? (
          <p className="user-profile-state" role="status">Loading profile…</p>
        ) : profileError ? (
          <section className="user-profile-error" role="alert">
            <p>{profileError}</p>
            {userStatus !== 'authenticated' && <Link to="/auth">Sign in</Link>}
          </section>
        ) : profile && (
          <>
            <section className="user-profile-card" aria-label={`${profile.login} profile`}>
              <img
                className={`user-profile-avatar${profile.profile_picture ? '' : ' is-placeholder'}`}
                src={profileAvatar}
                alt=""
                onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = DEFAULT_AVATAR;
                  event.currentTarget.classList.add('is-placeholder');
                }}
              />
              <div className="user-profile-identity">
                <h1>{profile.login}</h1>
                {displayName && displayName !== profile.login && (
                  <p className="user-profile-full-name">{displayName}</p>
                )}
                {isOwnProfile && (
                  <Link className="user-profile-edit-link" to={`/users/${profile.id}/edit`}>
                    Edit profile
                  </Link>
                )}
              </div>
              {(joinDate || profile.email) && (
                <div className="user-profile-account-details">
                  <span className="user-profile-account-heading">Account details</span>
                  {joinDate && (
                  <div>
                    <span>Member since</span>
                    <strong>{joinDate}</strong>
                  </div>
                  )}
                  {profile.email && (
                  <div>
                    <span>Email</span>
                    <strong>{profile.email}</strong>
                  </div>
                  )}
                </div>
              )}
              <div className="user-profile-stats">
                <div><strong>{Number(profile.rating) || 0}</strong><span>Rating</span></div>
                <div><strong>{Number(profile.posts_count) || 0}</strong><span>Posts</span></div>
                <div><strong>{Number(profile.subscriptions_count) || 0}</strong><span>Subscriptions</span></div>
              </div>
            </section>

            <nav className="user-profile-tabs" aria-label="Profile feeds">
              <button
                className={activeTab === 'posts' ? 'is-active' : ''}
                type="button"
                aria-pressed={activeTab === 'posts'}
                onClick={() => selectTab('posts')}
              >
                Posts
              </button>
              <button
                className={activeTab === 'comments' ? 'is-active' : ''}
                type="button"
                aria-pressed={activeTab === 'comments'}
                onClick={() => selectTab('comments')}
              >
                Comments
              </button>
              {isOwnProfile && (
                <button
                  className={activeTab === 'subscriptions' ? 'is-active' : ''}
                  type="button"
                  aria-pressed={activeTab === 'subscriptions'}
                  onClick={() => selectTab('subscriptions')}
                >
                  Subscriptions
                </button>
              )}
              {isOwnProfile && (
                <button
                  className={activeTab === 'favorites' ? 'is-active' : ''}
                  type="button"
                  aria-pressed={activeTab === 'favorites'}
                  onClick={() => selectTab('favorites')}
                >
                  Favorites
                </button>
              )}
            </nav>

            <section
              className="user-profile-feed"
              aria-label={feedLabel}
            >
              <div className="user-profile-feed-heading">
                <h2>
                  {{
                    posts: 'Posts',
                    comments: 'Comments',
                    subscriptions: 'Subscribed posts',
                    favorites: 'Favorite posts',
                  }[activeTab]}
                </h2>
                <span>
                  {shownCount} {shownCount === 1
                    ? activeTab === 'comments' ? 'comment' : 'post'
                    : activeTab === 'comments' ? 'comments' : 'posts'}
                </span>
              </div>

              {postsError ? (
                <p className="user-profile-error" role="alert">{postsError}</p>
              ) : isLoadingPosts && posts.length === 0 ? (
                <p className="user-profile-state" role="status">
                  Loading {activeTab === 'comments' ? 'comments' : 'posts'}…
                </p>
              ) : posts.length === 0 ? (
                <p className="user-profile-state">
                  {{
                    posts: 'No posts yet.',
                    comments: 'No comments yet.',
                    subscriptions: 'No subscribed posts yet.',
                    favorites: 'No favorite posts yet.',
                  }[activeTab]}
                </p>
              ) : activeTab === 'comments' ? (
                <div className="user-profile-comment-list">
                  {posts.map((comment) => (
                    <Link
                      className="user-profile-comment"
                      key={comment.id}
                      to={`/posts/${comment.post_id}`}
                    >
                      <div className="user-profile-comment-meta">
                        <span>{comment.publish_date ? new Date(comment.publish_date).toLocaleString() : ''}</span>
                        {comment.status === 'deleted' && <span>Deleted comment</span>}
                      </div>
                      <p>{comment.content}</p>
                      <span className="user-profile-comment-post">
                        On post: {comment.post_title || `Post #${comment.post_id}`}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="user-profile-post-list">
                  {posts.map((post) => (
                    <Post
                      key={post.id}
                      post={post}
                      onFavoriteChange={(id, value) => updatePostFlag(id, 'is_favorite', value)}
                      onSubscriptionChange={(id, value) => updatePostFlag(id, 'is_subscribed', value)}
                      onStatusChange={updatePostStatus}
                    />
                  ))}
                </div>
              )}

              {!isLoadingPosts && !postsError && (
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  total={totalPosts}
                  onPageChange={changePage}
                  onPageSizeChange={(value) => {
                    setPosts([]);
                    setPageSize(value);
                    setPage(1);
                  }}
                />
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default UserProfilePage;
