import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { axiosClient } from '../services/axiosClient';
import Header from '../components/Header/Header';
import Pagination from '../components/Pagination/Pagination';
import Post from '../components/Post/Post';
import { restoreCurrentUser } from '../services/authSlice';
import { POST_SORT_PREFERENCES, useUserPreferences } from '../services/userPreferences';
import './PostsPage.css';

async function getPosts({ sort, order, filters, search, page, pageSize }, signal) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(pageSize),
    sort,
    order,
  });

  if (!filters.includeInactive) params.set('status', 'active');
  if (filters.startDate) params.set('startDate', filters.startDate);
  if (filters.endDate) params.set('endDate', filters.endDate);
  if (filters.categories.length) params.set('categories', filters.categories.join(','));
  if (search) params.set('search', search);

  const response = await axiosClient.get(`/posts?${params.toString()}`, { signal });
  if (!Array.isArray(response.data?.data)) {
    throw new Error('The posts response did not contain a post list.');
  }
  return {
    posts: response.data.data,
    total: Number(response.data.pagination?.total ?? response.data.count ?? 0),
  };
}

function PostsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const userStatus = useSelector((state) => state.auth.status);
  const user = useSelector((state) => state.auth.user);
  const preferences = useUserPreferences();
  const filterRef = useRef(null);
  const defaultSortOption = POST_SORT_PREFERENCES.find(
    (option) => option.value === preferences.defaultSort,
  ) || POST_SORT_PREFERENCES[0];
  const [sortOverride, setSortOverride] = useState(null);
  const sortOption = sortOverride?.revision === preferences.defaultSortRevision
    ? sortOverride.option
    : defaultSortOption;
  const [pageState, setPageState] = useState(() => ({
    defaultSortRevision: preferences.defaultSortRevision,
    value: 1,
  }));
  const page = pageState.defaultSortRevision === preferences.defaultSortRevision
    ? pageState.value
    : 1;
  function setPage(value) {
    setPageState({ defaultSortRevision: preferences.defaultSortRevision, value });
  }
  const [searchTerm, setSearchTerm] = useState(() => {
    const params = new URLSearchParams(location.search);
    return params.get('search') ?? '';
  });
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const nextSearchTerm = params.get('search') ?? '';
    setSearchTerm((currentSearchTerm) =>
      currentSearchTerm === nextSearchTerm ? currentSearchTerm : nextSearchTerm,
    );
  }, [location.search]);
  const [pageSize, setPageSize] = useState(20);
  const [filters, setFilters] = useState({
    includeInactive: false,
    startDate: '',
    endDate: '',
    categories: [],
  });
  const [draftFilters, setDraftFilters] = useState(filters);
  const [posts, setPosts] = useState([]);
  const [favoritePostIdsByUser, setFavoritePostIdsByUser] = useState({});
  const [subscribedPostIdsByUser, setSubscribedPostIdsByUser] = useState({});
  const [totalPosts, setTotalPosts] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [categories, setCategories] = useState(null);
  const [categoriesError, setCategoriesError] = useState('');
  const [isCategoriesLoading, setIsCategoriesLoading] = useState(false);
  const [filterError, setFilterError] = useState('');

  function updatePostStatus(postId, status) {
    setPosts((currentPosts) => {
      if (status !== 'active') {
        return currentPosts.filter((post) => String(post.id) !== String(postId));
      }
      return currentPosts.map((post) =>
        String(post.id) === String(postId) ? { ...post, status } : post,
      );
    });
  }

  function updateFavorite(postId, isFavorite) {
    const userId = String(user.id);
    setFavoritePostIdsByUser((currentFavorites) => {
      const currentIds = currentFavorites[userId] || new Set();
      const nextIds = new Set(currentIds);
      if (isFavorite) {
        nextIds.add(String(postId));
      } else {
        nextIds.delete(String(postId));
      }
      return { ...currentFavorites, [userId]: nextIds };
    });
  }

  function updateSubscription(postId, isSubscribed) {
    const userId = String(user.id);
    setSubscribedPostIdsByUser((currentSubscriptions) => {
      const currentIds = currentSubscriptions[userId] || new Set();
      const nextIds = new Set(currentIds);
      if (isSubscribed) {
        nextIds.add(String(postId));
      } else {
        nextIds.delete(String(postId));
      }
      return { ...currentSubscriptions, [userId]: nextIds };
    });
  }

  function toggleCategory(categoryId) {
    const updateCategories = (current) => ({
      ...current,
      categories: current.categories.includes(categoryId)
        ? current.categories.filter((id) => id !== categoryId)
        : [...current.categories, categoryId],
    });

    setDraftFilters(updateCategories);
  }

  function applyPostCategory(categoryId) {
    const updateCategories = (current) => ({
      ...current,
      categories: current.categories.includes(categoryId)
        ? current.categories
        : [...current.categories, categoryId],
    });

    setFilters(updateCategories);
    setDraftFilters(updateCategories);
    setPage(1);
  }

  function handleCategoryCheckboxChange(categoryId) {
    toggleCategory(categoryId);
    setPage(1);
    setFilters((current) => ({
      ...current,
      categories: current.categories.includes(categoryId)
        ? current.categories.filter((id) => id !== categoryId)
        : [...current.categories, categoryId],
    }));
  }

  function applyFilters(event) {
    event.preventDefault();
    if (
      draftFilters.startDate &&
      draftFilters.endDate &&
      draftFilters.startDate > draftFilters.endDate
    ) {
      setFilterError('The start date must be before the end date.');
      return;
    }

    setFilterError('');
    setFilters(draftFilters);
    setPage(1);
    setIsFilterOpen(false);
  }

  function clearFilters() {
    const emptyFilters = {
      includeInactive: false,
      startDate: '',
      endDate: '',
      categories: [],
    };
    setDraftFilters(emptyFilters);
    setFilters(emptyFilters);
    setPage(1);
    setFilterError('');
    setIsFilterOpen(false);
  }

  useEffect(() => {
    if (userStatus === 'idle') {
      dispatch(restoreCurrentUser());
    }
  }, [dispatch, userStatus]);

  useEffect(() => {
    if (userStatus !== 'authenticated' || user?.id == null) {
      return undefined;
    }

    const controller = new AbortController();
    const userId = String(user.id);
    async function loadUserPostLists() {
      const [favoritesResult, subscriptionsResult] = await Promise.allSettled([
        axiosClient.get('/users/favorites', { signal: controller.signal }),
        axiosClient.get('/users/subscriptions', { signal: controller.signal }),
      ]);

      if (controller.signal.aborted) return;

      if (favoritesResult.status === 'fulfilled') {
        const favorites = favoritesResult.value.data?.data;
        if (Array.isArray(favorites)) {
          setFavoritePostIdsByUser((current) => ({
            ...current,
            [userId]: new Set(favorites.map((post) => String(post.id))),
          }));
        } else {
          console.error('The favorites response did not contain a post list.');
        }
      } else {
        console.error('Unable to load favorite posts.', favoritesResult.reason);
      }

      if (subscriptionsResult.status === 'fulfilled') {
        const subscriptions = subscriptionsResult.value.data?.data;
        if (Array.isArray(subscriptions)) {
          setSubscribedPostIdsByUser((current) => ({
            ...current,
            [userId]: new Set(subscriptions.map((post) => String(post.id))),
          }));
        } else {
          console.error('The subscriptions response did not contain a post list.');
        }
      } else {
        console.error('Unable to load post subscriptions.', subscriptionsResult.reason);
      }
    }

    loadUserPostLists();
    return () => controller.abort();
  }, [user?.id, userStatus]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadPosts() {
      setIsLoading(true);
      setErrorMessage('');
      try {
        const result = await getPosts(
          {
            sort: sortOption.sort,
            order: sortOption.order,
            filters,
            search: searchTerm.trim(),
            page,
            pageSize,
          },
          controller.signal,
        );
        setPosts(result.posts);
        setTotalPosts(result.total);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Unable to load posts.', error);
        setErrorMessage('Unable to load posts. Please try again later.');
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    const timer = setTimeout(loadPosts, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters, page, pageSize, searchTerm, sortOption]);

  useEffect(() => {
    if (!isFilterOpen || categories !== null) return undefined;

    const controller = new AbortController();
    async function loadCategories() {
      setIsCategoriesLoading(true);
      setCategoriesError('');
      try {
        const response = await axiosClient.get('/categories', {
          signal: controller.signal,
        });
        if (!Array.isArray(response.data?.data)) {
          throw new Error('The categories response did not contain a category list.');
        }
        setCategories(response.data.data);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Unable to load categories for post filters.', error);
        setCategoriesError('Unable to load categories.');
      } finally {
        if (!controller.signal.aborted) setIsCategoriesLoading(false);
      }
    }

    loadCategories();
    return () => controller.abort();
  }, [categories, isFilterOpen]);

  useEffect(() => {
    if (!isFilterOpen) return undefined;

    function closeFilter(event) {
      if (event.type === 'keydown' && event.key === 'Escape') {
        setIsFilterOpen(false);
      } else if (
        event.type === 'mousedown' &&
        !filterRef.current?.contains(event.target)
      ) {
        setIsFilterOpen(false);
      }
    }

    document.addEventListener('mousedown', closeFilter);
    document.addEventListener('keydown', closeFilter);
    return () => {
      document.removeEventListener('mousedown', closeFilter);
      document.removeEventListener('keydown', closeFilter);
    };
  }, [isFilterOpen]);

  const activeFilterCount =
    Number(filters.includeInactive) +
    Number(Boolean(filters.startDate)) +
    Number(Boolean(filters.endDate)) +
    filters.categories.length;
  const currentFavoritePostIds =
    user?.id == null ? new Set() : favoritePostIdsByUser[String(user.id)] || new Set();
  const currentSubscribedPostIds =
    user?.id == null
      ? new Set()
      : subscribedPostIdsByUser[String(user.id)] || new Set();

  return (
    <div className="posts-page">
      <Header
        showSearch
        searchValue={searchTerm}
        onSearchChange={(value) => {
          setSearchTerm(value);
          setPage(1);
        }}
      />
      <main className="posts-content">
        <section className="posts-toolbar" aria-label="Post feed controls">
          <p className="posts-total">
            <strong>{totalPosts.toLocaleString()}</strong>{' '}
            {totalPosts === 1 ? 'post' : 'posts'}
          </p>

          <div className="posts-toolbar-actions">
            <fieldset className="posts-sort-options" aria-label="Sort posts">
              {POST_SORT_PREFERENCES.map((option) => (
                <label className="posts-sort-option" key={option.label}>
                  <input
                    type="radio"
                    name="post-sort"
                    checked={sortOption.value === option.value}
                    onChange={() => {
                      setSortOverride({
                        revision: preferences.defaultSortRevision,
                        option,
                      });
                      setPage(1);
                    }}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </fieldset>

            <div className="posts-filter" ref={filterRef}>
              <button
                className={`posts-filter-trigger${isFilterOpen ? ' is-open' : ''}`}
                type="button"
                aria-expanded={isFilterOpen}
                aria-controls="posts-filter-panel"
                onClick={() => {
                  setDraftFilters(filters);
                  setIsFilterOpen((open) => !open);
                }}
              >
                <svg
                  className="posts-filter-icon"
                  viewBox="0 0 18 18"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2.5 4.25h13M4.5 8.75h9M6.5 13.25h5"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </svg>
                Filter
                {activeFilterCount > 0 && (
                  <span className="posts-filter-count">{activeFilterCount}</span>
                )}
              </button>

              {isFilterOpen && (
                <form
                  className="posts-filter-panel"
                  id="posts-filter-panel"
                  onSubmit={applyFilters}
                >
                  <div className="posts-filter-heading">
                    <strong>Filter posts</strong>
                    <button
                      className="posts-filter-close"
                      type="button"
                      aria-label="Close filters"
                      onClick={() => setIsFilterOpen(false)}
                    >
                      ×
                    </button>
                  </div>

                  {user && (
                    <label className="posts-filter-toggle">
                      <input
                        type="checkbox"
                        checked={draftFilters.includeInactive}
                        onChange={(event) =>
                          setDraftFilters((current) => ({
                            ...current,
                            includeInactive: event.target.checked,
                          }))
                        }
                      />
                      <span>
                        {user.role === 'admin'
                          ? 'Include inactive posts from all users'
                          : 'Include my inactive posts'}
                      </span>
                    </label>
                  )}

                  <div className="posts-filter-dates">
                    <label className="posts-filter-field">
                      <span>From</span>
                      <input
                        type="date"
                        value={draftFilters.startDate}
                        onChange={(event) =>
                          setDraftFilters((current) => ({
                            ...current,
                            startDate: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="posts-filter-field">
                      <span>To</span>
                      <input
                        type="date"
                        value={draftFilters.endDate}
                        onChange={(event) =>
                          setDraftFilters((current) => ({
                            ...current,
                            endDate: event.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>

                  <div className="posts-filter-field">
                    <span>Categories</span>
                    {isCategoriesLoading ? (
                      <span className="posts-filter-note">Loading categories…</span>
                    ) : categoriesError ? (
                      <span className="posts-filter-error" role="alert">
                        {categoriesError}
                      </span>
                    ) : (
                      <div className="posts-filter-categories">
                        {(categories || []).map((category) => (
                          <label className="posts-filter-checkbox" key={category.id}>
                            <input
                              type="checkbox"
                              checked={draftFilters.categories.includes(String(category.id))}
                              onChange={() =>
                                handleCategoryCheckboxChange(String(category.id))
                              }
                            />
                            <span>{category.title}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>

                  {filterError && (
                    <p className="posts-filter-error" role="alert">{filterError}</p>
                  )}
                  <div className="posts-filter-footer">
                    <button
                      className="posts-filter-clear"
                      type="button"
                      onClick={clearFilters}
                    >
                      Clear
                    </button>
                    <button className="posts-filter-apply" type="submit">
                      Apply filters
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>

        {isLoading ? (
          <p className="posts-state">Loading posts…</p>
        ) : errorMessage ? (
          <p className="posts-state posts-state-error" role="alert">
            {errorMessage}
          </p>
        ) : posts.length ? (
          <>
            <section className="posts-feed" aria-label="Posts">
              {posts.map((post) => (
                <Post
                  key={post.id}
                  post={{
                    ...post,
                    is_favorite: currentFavoritePostIds.has(String(post.id)),
                    is_subscribed: currentSubscribedPostIds.has(String(post.id)),
                  }}
                  onStatusChange={updatePostStatus}
                  onCategorySelect={applyPostCategory}
                  onFavoriteChange={updateFavorite}
                  onSubscriptionChange={updateSubscription}
                />
              ))}
            </section>
            <Pagination
              page={page}
              pageSize={pageSize}
              total={totalPosts}
              onPageChange={setPage}
              onPageSizeChange={(value) => {
                setPageSize(value);
                setPage(1);
              }}
            />
          </>
        ) : (
          <>
            <p className="posts-state">No posts to show yet.</p>
            <Pagination
              page={page}
              pageSize={pageSize}
              total={totalPosts}
              onPageChange={setPage}
              onPageSizeChange={(value) => {
                setPageSize(value);
                setPage(1);
              }}
            />
          </>
        )}
      </main>
      <button
        className="posts-new-button"
        type="button"
        aria-label="New post"
        title="New post"
        onClick={() => navigate('/create')}
      >
        <img src="/icons/plus-svgrepo-com.svg" alt="" />
        <span>Create</span>
      </button>
    </div>
  );
}

export default PostsPage;