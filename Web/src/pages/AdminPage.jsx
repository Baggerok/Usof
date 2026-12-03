import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useNavigate } from 'react-router-dom';
import Header from '../components/Header/Header';
import Pagination from '../components/Pagination/Pagination';
import { axiosClient } from '../services/axiosClient';
import { clearCurrentUser, restoreCurrentUser } from '../services/authSlice';
import './AdminPage.css';

const SECTIONS = [
  { key: 'overview', label: 'Overview' },
  { key: 'posts', label: 'Posts' },
  { key: 'users', label: 'Users' },
  { key: 'categories', label: 'Categories' },
  { key: 'comments', label: 'Comments' },
];

function errorMessage(error, fallback) {
  return error.response?.data?.message || fallback;
}

function responseTotal(response, fallbackData = []) {
  const value = response.data?.pagination?.total ?? response.data?.total ?? response.data?.count;
  const total = Number(value);
  return Number.isFinite(total) && total >= 0 ? total : fallbackData.length;
}

export default function AdminPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const authStatus = useSelector((state) => state.auth.status);
  const user = useSelector((state) => state.auth.user);
  const [section, setSection] = useState('overview');
  const [posts, setPosts] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [comments, setComments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState(null);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [ratingsModal, setRatingsModal] = useState(null);
  const PAGE_SIZE = 50;
  const [pages, setPages] = useState({ posts: 1, users: 1, categories: 1, comments: 1 });
  const [totals, setTotals] = useState({ posts: 0, users: 0, categories: 0, comments: 0 });

  async function loadData(nextPages = pages) {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        axiosClient.get(`/posts?page=${nextPages.posts}&limit=${PAGE_SIZE}`),
        axiosClient.get(`/users?page=${nextPages.users}&limit=${PAGE_SIZE}`),
        axiosClient.get(`/categories?page=${nextPages.categories}&limit=${PAGE_SIZE}`),
        axiosClient.get(`/comments?page=${nextPages.comments}&limit=${PAGE_SIZE}`),
      ]);
      const [postsRes, usersRes, categoriesRes, commentsRes] = results;
      const loaded = [];
      if (postsRes.status === 'fulfilled') { setPosts(postsRes.value.data.data || []); setTotals((current) => ({ ...current, posts: responseTotal(postsRes.value, postsRes.value.data.data || []) })); } else loaded.push(errorMessage(postsRes.reason, 'posts')); 
      if (usersRes.status === 'fulfilled') { setUsers(usersRes.value.data.data || []); setTotals((current) => ({ ...current, users: responseTotal(usersRes.value, usersRes.value.data.data || []) })); } else loaded.push(errorMessage(usersRes.reason, 'users')); 
      if (categoriesRes.status === 'fulfilled') { setCategories(categoriesRes.value.data.data || []); setTotals((current) => ({ ...current, categories: responseTotal(categoriesRes.value, categoriesRes.value.data.data || []) })); } else loaded.push(errorMessage(categoriesRes.reason, 'categories')); 
      if (commentsRes.status === 'fulfilled') { setComments(commentsRes.value.data.data || []); setTotals((current) => ({ ...current, comments: responseTotal(commentsRes.value, commentsRes.value.data.data || []) })); } else loaded.push(errorMessage(commentsRes.reason, 'comments')); 
      if (loaded.length) setError(`Some data could not be loaded: ${loaded.join('; ')}`);
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to load admin data.'));
    } finally {
      setLoading(false);
    }
  }

  function changePage(section, page) {
    const nextPages = { ...pages, [section]: page };
    setPages(nextPages);
    loadData(nextPages);
  }

  useEffect(() => {
    if (authStatus === 'idle') dispatch(restoreCurrentUser());
  }, [authStatus, dispatch]);

  useEffect(() => {
    if (user?.role === 'admin') loadData();
  }, [user?.role]);

  const filteredPosts = useMemo(() => posts.filter((post) =>
    `${post.id} ${post.title} ${post.author_login || ''}`.toLowerCase().includes(search.toLowerCase())
  ), [posts, search]);
  const filteredUsers = useMemo(() => users.filter((item) =>
    `${item.id} ${item.login} ${item.full_name || ''} ${item.email || ''}`.toLowerCase().includes(search.toLowerCase())
  ), [users, search]);
  const filteredCategories = useMemo(() => categories.filter((item) =>
    `${item.id} ${item.title} ${item.description || ''}`.toLowerCase().includes(search.toLowerCase())
  ), [categories, search]);
  const filteredComments = useMemo(() => comments.filter((item) =>
    `${item.id} ${item.content || ''} ${item.parent_content || ''} ${item.author_login || ''} ${item.post_title || ''}`.toLowerCase().includes(search.toLowerCase())
  ), [comments, search]);

  async function openRatings(type, item) {
    setRatingsModal({ type, item, votes: [], loading: true });
    try {
      const endpoint = type === 'post' ? `/posts/${item.id}/like` : `/comments/${item.id}/like`;
      const response = await axiosClient.get(endpoint);
      setRatingsModal({ type, item, votes: response.data.data || [], loading: false });
    } catch (requestError) {
      setRatingsModal({ type, item, votes: [], loading: false, error: errorMessage(requestError, 'Unable to load votes.') });
    }
  }

  async function deleteComment(item) {
    if (!window.confirm(`Delete comment #${item.id}?`)) return;
    try {
      await axiosClient.delete(`/comments/${item.id}`);
      setComments((items) => items.map((comment) => comment.id === item.id ? { ...comment, status: 'deleted', content: '[deleted]' } : comment));
      setNotice('Comment deleted.');
    } catch (requestError) { setError(errorMessage(requestError, 'Unable to delete comment.')); }
  }

  async function setPostStatus(post, status) {
    try {
      await axiosClient.patch(`/posts/${post.id}`, { status });
      setPosts((items) => items.map((item) => item.id === post.id ? { ...item, status } : item));
      setNotice(status === 'inactive' ? 'Post hidden.' : 'Post restored.');
    } catch (requestError) { setError(errorMessage(requestError, 'Unable to update post.')); }
  }

  async function deletePost(post) {
    if (!window.confirm(`Delete post «${post.title}»?`)) return;
    try {
      await axiosClient.delete(`/posts/${post.id}`);
      setPosts((items) => items.filter((item) => item.id !== post.id));
      setNotice('Post deleted.');
    } catch (requestError) { setError(errorMessage(requestError, 'Unable to delete post.')); }
  }

  async function saveEditor(event) {
    event.preventDefault();
    try {
      if (editor.type === 'user') {
        const currentUserRoleBeforeSave = user?.role;
        const response = await axiosClient.patch(`/users/${editor.id}`, editor.values);
        const saved = response.data.user || editor.values;
        setUsers((items) => items.map((item) => item.id === editor.id ? { ...item, ...saved } : item));

        const currentUserWasPromotedToAdmin =
          String(editor.id) === String(user?.id) &&
          String(saved.role ?? editor.values.role) === 'admin' &&
          String(currentUserRoleBeforeSave) !== 'admin';

        if (currentUserWasPromotedToAdmin) {
          await axiosClient.post('/auth/logout');
          dispatch(clearCurrentUser());
          setEditor(null);
          navigate('/auth');
          return;
        }
      } else {
        const response = await axiosClient.patch(`/categories/${editor.id}`, editor.values);
        const saved = response.data.data || editor.values;
        setCategories((items) => items.map((item) => item.id === editor.id ? { ...item, ...saved } : item));
      }
      setEditor(null);
      setNotice('Changes saved.');
    } catch (requestError) { setError(errorMessage(requestError, 'Unable to save changes.')); }
  }

  async function setCommentStatus(comment, status) {
    try {
      const response = await axiosClient.patch(`/comments/${comment.id}`, { status });
      const updated = response.data?.data || { ...comment, status };
      setComments((items) => items.map((item) => item.id === comment.id ? { ...item, ...updated, status: updated.status ?? item.status } : item));
      setNotice(status === 'inactive' ? 'Comment hidden.' : 'Comment restored.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to update comment status.'));
    }
  }

  async function deleteUser(item) {
    if (!window.confirm(`Delete user ${item.login}?`)) return;
    try {
      await axiosClient.delete(`/users/${item.id}`);
      setUsers((items) => items.filter((userItem) => userItem.id !== item.id));
      setNotice('User deleted.');
    } catch (requestError) { setError(errorMessage(requestError, 'Unable to delete user.')); }
  }

  async function createUser(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.password !== values.password_confirmation) {
      setError('Passwords do not match.'); return;
    }
    try {
      await axiosClient.post('/users', { ...values, email_confirmed: true });
      await loadData();
      setCreateUserOpen(false);
      setNotice('User created.');
    } catch (requestError) { setError(errorMessage(requestError, 'Unable to create user.')); }
  }

  async function deleteCategory(item) {
    if (!window.confirm(`Delete category «${item.title}»?`)) return;
    try {
      await axiosClient.delete(`/categories/${item.id}`);
      setCategories((items) => items.filter((category) => category.id !== item.id));
      setNotice('Category deleted.');
    } catch (requestError) { setError(errorMessage(requestError, 'Unable to delete category.')); }
  }

  async function createCategory(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await axiosClient.post('/categories', values);
      await loadData();
      setCreateCategoryOpen(false);
      setNotice('Category created.');
    } catch (requestError) { setError(errorMessage(requestError, 'Unable to create category.')); }
  }

  if (authStatus === 'loading' || authStatus === 'idle') return <div className="admin-loading">Loading admin panel…</div>;
  if (!user || user.role !== 'admin') return <Navigate to="/" replace />;

  return (
    <div className="admin-page">
      <Header />
      <main className="admin-shell">
        <aside className="admin-sidebar">
          <nav>{SECTIONS.map((item) => (
            <button key={item.key} className={section === item.key ? 'active' : ''} onClick={() => { setSection(item.key); setSearch(''); }}>{item.label}</button>
          ))}</nav>
        </aside>
        <section className="admin-content">
          <div className="admin-heading">
            <div><p>Administration</p><h1>{SECTIONS.find((item) => item.key === section)?.label}</h1></div>
            {section !== 'overview' && <label className="admin-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search…" /></label>}
          </div>
          {error && <div className="admin-alert" role="alert">{error}<button onClick={() => setError('')} aria-label="Close">×</button></div>}
          {notice && <div className="admin-notice">{notice}<button onClick={() => setNotice('')} aria-label="Close">×</button></div>}
          {loading ? <div className="admin-loading-card">Loading data…</div> : (
            <>
              {section === 'overview' && <Overview posts={posts} users={users} categories={categories} comments={comments} setSection={setSection} />}
              {section === 'posts' && <PostsTable posts={filteredPosts} createPost={() => navigate('/create')} openRatings={(post) => openRatings('post', post)} setPostStatus={setPostStatus} deletePost={deletePost} total={totals.posts} pagination={<Pagination page={pages.posts} total={totals.posts} pageSize={PAGE_SIZE} onPageChange={(page) => changePage('posts', page)} />} />}
              {section === 'users' && (
                <UsersTable users={filteredUsers} openCreate={() => setCreateUserOpen(true)} edit={(item) => setEditor({ type: 'user', id: item.id, values: { login: item.login, full_name: item.full_name || '', email: item.email || '', role: item.role, email_confirmed: Boolean(item.email_confirmed) } })} remove={deleteUser} total={totals.users} pagination={<Pagination page={pages.users} total={totals.users} pageSize={PAGE_SIZE} onPageChange={(page) => changePage('users', page)} />} />
              )}
              {section === 'categories' && (
                <CategoriesTable categories={filteredCategories} openCreate={() => setCreateCategoryOpen(true)} edit={(item) => setEditor({ type: 'category', id: item.id, values: { title: item.title, description: item.description || '' } })} remove={deleteCategory} total={totals.categories} pagination={<Pagination page={pages.categories} total={totals.categories} pageSize={PAGE_SIZE} onPageChange={(page) => changePage('categories', page)} />} />
              )}
              {section === 'comments' && <CommentsTable comments={filteredComments} openRatings={(comment) => openRatings('comment', comment)} setCommentStatus={setCommentStatus} remove={deleteComment} pagination={<Pagination page={pages.comments} total={totals.comments} pageSize={PAGE_SIZE} onPageChange={(page) => changePage('comments', page)} />} />}
            </>
          )}
        </section>
      </main>

      {editor && <div className="admin-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setEditor(null)}>
        <form className="admin-modal" onSubmit={saveEditor}>
          <div className="admin-modal-title"><h2>Edit {editor.type === 'user' ? 'user' : 'category'}</h2><button type="button" onClick={() => setEditor(null)}>×</button></div>
          {editor.type === 'user' ? <>
            <label>Login<input value={editor.values.login} onChange={(e) => setEditor({...editor, values: {...editor.values, login: e.target.value}})} required /></label>
            <label>Name<input value={editor.values.full_name} onChange={(e) => setEditor({...editor, values: {...editor.values, full_name: e.target.value}})} /></label>
            <label>Email<input type="email" value={editor.values.email} onChange={(e) => setEditor({...editor, values: {...editor.values, email: e.target.value}})} required /></label>
            <div className="admin-form-row"><label>Role<select value={editor.values.role} onChange={(e) => setEditor({...editor, values: {...editor.values, role: e.target.value}})}><option value="user">User</option><option value="admin">Administrator</option></select></label><label>Confirmed<select value={String(editor.values.email_confirmed)} onChange={(e) => setEditor({...editor, values: {...editor.values, email_confirmed: e.target.value === 'true'}})}><option value="true">Yes</option><option value="false">No</option></select></label></div>
          </> : <>
            <label>Title<input value={editor.values.title} onChange={(e) => setEditor({...editor, values: {...editor.values, title: e.target.value}})} required /></label>
            <label>Description<textarea rows="4" value={editor.values.description} onChange={(e) => setEditor({...editor, values: {...editor.values, description: e.target.value}})} /></label>
          </>}
          <div className="admin-modal-actions"><button type="button" className="button-secondary" onClick={() => setEditor(null)}>Cancel</button><button className="button-primary">Save</button></div>
        </form>
      </div>}

      {createUserOpen && <div className="admin-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setCreateUserOpen(false)}><form className="admin-modal" onSubmit={createUser}>
        <div className="admin-modal-title"><h2>New user</h2><button type="button" onClick={() => setCreateUserOpen(false)}>×</button></div>
        <label>Login<input name="login" required /></label><label>Name<input name="full_name" /></label><label>Email<input type="email" name="email" required /></label>
        <div className="admin-form-row"><label>Password<input type="password" name="password" required /></label><label>Confirm password<input type="password" name="password_confirmation" required /></label></div>
        <label>Role<select name="role" defaultValue="user"><option value="user">User</option><option value="admin">Administrator</option></select></label>
        <div className="admin-modal-actions"><button type="button" className="button-secondary" onClick={() => setCreateUserOpen(false)}>Cancel</button><button className="button-primary">Create</button></div>
      </form></div>}

      {createCategoryOpen && <div className="admin-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setCreateCategoryOpen(false)}><form className="admin-modal" onSubmit={createCategory}>
        <div className="admin-modal-title"><h2>New category</h2><button type="button" onClick={() => setCreateCategoryOpen(false)}>×</button></div>
        <label>Title<input name="title" required /></label><label>Description<textarea name="description" rows="4" /></label>
        <div className="admin-modal-actions"><button type="button" className="button-secondary" onClick={() => setCreateCategoryOpen(false)}>Cancel</button><button className="button-primary">Create</button></div>
      </form></div>}

      {ratingsModal && <div className="admin-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setRatingsModal(null)}>
        <div className="admin-modal admin-rating-modal">
          <div className="admin-modal-title"><h2>{ratingsModal.type === 'post' ? 'Post' : 'Comment'} rating</h2><button type="button" onClick={() => setRatingsModal(null)}>×</button></div>
          {ratingsModal.loading ? <div className="admin-loading-card">Loading votes…</div> : <>
            {ratingsModal.error && <div className="admin-alert">{ratingsModal.error}</div>}
            <div className="admin-rating-summary">
              <button type="button" className="admin-vote-count like" onClick={() => addVote('like')}><strong>{ratingsModal.votes.filter((vote) => vote.type === 'like').reduce((total, vote) => total + Number(vote.vote_count || 1), 0)}</strong><span>Likes · +1</span></button>
              <button type="button" className="admin-vote-count dislike" onClick={() => addVote('dislike')}><strong>{ratingsModal.votes.filter((vote) => vote.type === 'dislike').reduce((total, vote) => total + Number(vote.vote_count || 1), 0)}</strong><span>Dislikes · -1</span></button>
              <div className="admin-vote-total"><strong>{ratingsModal.votes.reduce((total, vote) => total + Number(vote.vote_count || 1) * (vote.type === 'like' ? 1 : -1), 0)}</strong><span>Rating</span></div>
            </div>
            <div className="admin-vote-list">
              {!ratingsModal.votes.length && <div className="admin-empty">No votes yet</div>}
              {ratingsModal.votes.map((vote, index) => {
                const author = vote.login || vote.full_name || `User #${vote.user_id}`;
                const count = Number(vote.vote_count || 1);
                return <div className="admin-vote-row" key={`${vote.user_id}-${index}`}><span>{author}{count > 1 ? ` × ${count}` : ''}</span><strong className={vote.type === 'like' ? 'vote-like' : 'vote-dislike'}>{vote.type === 'like' ? 'Like' : 'Dislike'}</strong></div>;
              })}
            </div>
          </>}
        </div>
      </div>}
    </div>
  );
}

function SortableHeader({ label, column, sort, onSort, align = '' }) {
  const direction = sort.key === column ? sort.direction : null;
  return <th className={align}><button type="button" className={`admin-sort-header${direction ? ' is-sorted' : ''}`} onClick={() => onSort(column)}>{label}<span aria-hidden="true">{direction === 'asc' ? '▲' : direction === 'desc' ? '▼' : '↕'}</span></button></th>;
}

function sortRows(rows, sort, getValue) {
  return [...rows].sort((first, second) => {
    const a = getValue(first, sort.key);
    const b = getValue(second, sort.key);
    let result;
    if (typeof a === 'number' && typeof b === 'number') result = a - b;
    else result = String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true, sensitivity: 'base' });
    return sort.direction === 'asc' ? result : -result;
  });
}

function useTableSort(defaultKey = 'id') {
  const [sort, setSort] = useState({ key: defaultKey, direction: 'asc' });
  const onSort = (key) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  return { sort, onSort };
}

function Overview({ posts, users, categories, comments, setSection }) {
  const activePosts = posts.filter((post) => post.status !== 'inactive').length;
  const admins = users.filter((item) => item.role === 'admin').length;
  return <div className="admin-overview">
    <button className="admin-stat" onClick={() => setSection('posts')}><span className="stat-icon blue">▤</span><div><small>Posts</small><strong>{posts.length}</strong><em>{activePosts} active</em></div></button>
    <button className="admin-stat" onClick={() => setSection('users')}><span className="stat-icon green">◎</span><div><small>Users</small><strong>{users.length}</strong><em>{admins} administrators</em></div></button>
    <button className="admin-stat" onClick={() => setSection('categories')}><span className="stat-icon purple">◇</span><div><small>Categories</small><strong>{categories.length}</strong><em>in the system</em></div></button>
    <button className="admin-stat" onClick={() => setSection('comments')}><span className="stat-icon orange">✎</span><div><small>Comments</small><strong>{comments.length}</strong><em>in the system</em></div></button>
    <div className="admin-summary"><h2>System summary</h2><p>Total items <strong>{posts.length + users.length + categories.length + comments.length}</strong></p><div><span>Post activity</span><div className="summary-bar"><i style={{width: `${posts.length ? (activePosts / posts.length) * 100 : 0}%`}} /></div></div></div>
  </div>;
}

function PostsTable({ posts, createPost, openRatings, setPostStatus, deletePost, pagination, total }) {
  const { sort, onSort } = useTableSort('id');
  const sortedPosts = sortRows(posts, sort, (post, key) => ({
    id: Number(post.id), title: post.title, author: post.author_login || post.author_id || '', rating: Number(post.rating) || 0,
    status: post.status === 'inactive' ? 'Hidden' : 'Active', date: post.created_at || ''
  })[key]);
  return <div className="admin-table-card"><div className="admin-table-toolbar"><strong>{total ?? posts.length} posts</strong><button className="button-primary" onClick={createPost}>+ Add</button></div><div className="admin-table-wrap"><table><thead><tr><SortableHeader label="ID" column="id" sort={sort} onSort={onSort} /><SortableHeader label="Post" column="title" sort={sort} onSort={onSort} /><SortableHeader label="Author" column="author" sort={sort} onSort={onSort} /><SortableHeader label="Rating" column="rating" sort={sort} onSort={onSort} /><SortableHeader label="Status" column="status" sort={sort} onSort={onSort} /><SortableHeader label="Date" column="date" sort={sort} onSort={onSort} /><th className="actions-cell">Actions</th></tr></thead><tbody>
    {sortedPosts.map((post) => <tr key={post.id}><td>#{post.id}</td><td><strong>{post.title}</strong></td><td>{post.author_login || post.author_id || '—'}</td><td><button className="admin-rating-button" onClick={() => openRatings(post)}><strong>{Number(post.rating) || 0}</strong><span>Manage votes</span></button></td><td><span className={`status-pill ${post.status === 'inactive' ? 'inactive' : 'active'}`}>{post.status === 'inactive' ? 'Hidden' : 'Active'}</span></td><td>{post.created_at ? new Date(post.created_at).toLocaleDateString() : '—'}</td><td className="actions-cell">{post.status === 'inactive' ? <button className="table-action" onClick={() => setPostStatus(post, 'active')}>Restore</button> : <button className="table-action" onClick={() => setPostStatus(post, 'inactive')}>Hide</button>}<button className="table-action danger" onClick={() => deletePost(post)}>Delete</button></td></tr>)}
  </tbody></table>{!posts.length && <EmptyState text="No posts found" />}</div>{pagination}</div>;
}
function UsersTable({ users, openCreate, edit, remove, pagination, total }) {
  const { sort, onSort } = useTableSort('id');
  const sortedUsers = sortRows(users, sort, (item, key) => ({ id: Number(item.id), user: item.login, email: item.email, role: item.role, confirmed: item.email_confirmed ? 'Yes' : 'No' })[key]);
  return <div className="admin-table-card"><div className="admin-table-toolbar"><strong>{total ?? users.length} users</strong><button className="button-primary" onClick={openCreate}>+ Add</button></div><div className="admin-table-wrap"><table><thead><tr><SortableHeader label="ID" column="id" sort={sort} onSort={onSort} /><SortableHeader label="User" column="user" sort={sort} onSort={onSort} /><SortableHeader label="Email" column="email" sort={sort} onSort={onSort} /><SortableHeader label="Role" column="role" sort={sort} onSort={onSort} /><SortableHeader label="Confirmed" column="confirmed" sort={sort} onSort={onSort} /><th className="actions-cell">Actions</th></tr></thead><tbody>
    {sortedUsers.map((item) => <tr key={item.id}><td>#{item.id}</td><td><strong>{item.login}</strong><small>{item.full_name || 'No name'}</small></td><td>{item.email || '—'}</td><td><span className={`status-pill ${item.role === 'admin' ? 'admin' : 'active'}`}>{item.role === 'admin' ? 'Admin' : 'User'}</span></td><td>{item.email_confirmed ? 'Yes' : 'No'}</td><td className="actions-cell"><button className="table-action" onClick={() => edit(item)}>Edit</button><button className="table-action danger" onClick={() => remove(item)}>Delete</button></td></tr>)}
  </tbody></table>{!users.length && <EmptyState text="No users found" />}</div>{pagination}</div>;
}
function CategoriesTable({ categories, openCreate, edit, remove, pagination, total }) {
  const { sort, onSort } = useTableSort('id');
  const sortedCategories = sortRows(categories, sort, (item, key) => ({ id: Number(item.id), title: item.title, description: item.description || '' })[key]);
  return <div className="admin-table-card"><div className="admin-table-toolbar"><strong>{total ?? categories.length} categories</strong><button className="button-primary" onClick={openCreate}>+ Add</button></div><div className="admin-table-wrap"><table><thead><tr><SortableHeader label="ID" column="id" sort={sort} onSort={onSort} /><SortableHeader label="Title" column="title" sort={sort} onSort={onSort} /><SortableHeader label="Description" column="description" sort={sort} onSort={onSort} /><th className="actions-cell">Actions</th></tr></thead><tbody>
    {sortedCategories.map((item) => <tr key={item.id}><td>#{item.id}</td><td><strong>{item.title}</strong></td><td>{item.description || '—'}</td><td className="actions-cell"><button className="table-action" onClick={() => edit(item)}>Edit</button><button className="table-action danger" onClick={() => remove(item)}>Delete</button></td></tr>)}
  </tbody></table>{!categories.length && <EmptyState text="No categories found" />}</div>{pagination}</div>;
}
function CommentsTable({ comments, openRatings, setCommentStatus, remove, pagination }) {
  const { sort, onSort } = useTableSort('id');
  const sortedComments = sortRows(comments, sort, (item, key) => ({
    id: Number(item.id), comment: item.content || '', parent: item.parent_id ? `Reply to #${item.parent_id}` : 'Top-level comment',
    author: item.author_login || item.author_id || '', post: item.post_title || item.post_id || '',
    rating: Number(item.rating) || 0, status: item.status === 'deleted' ? 'Deleted' : 'Active'
  })[key]);
  return <div className="admin-table-card"><div className="admin-table-wrap"><table><thead><tr><SortableHeader label="ID" column="id" sort={sort} onSort={onSort} /><SortableHeader label="Comment" column="comment" sort={sort} onSort={onSort} /><SortableHeader label="Parent comment" column="parent" sort={sort} onSort={onSort} /><SortableHeader label="Author" column="author" sort={sort} onSort={onSort} /><SortableHeader label="Post" column="post" sort={sort} onSort={onSort} /><SortableHeader label="Rating" column="rating" sort={sort} onSort={onSort} /><SortableHeader label="Status" column="status" sort={sort} onSort={onSort} /><th className="actions-cell">Actions</th></tr></thead><tbody>
      {sortedComments.map((item) => <tr key={item.id}><td>#{item.id}</td><td className="admin-comment-content">{item.content || '—'}</td><td className="admin-comment-content">{item.parent_id ? <><span className="admin-reply-label">Reply to #{item.parent_id}</span>{item.parent_content || `Comment #${item.parent_id}`}</> : <span className="admin-top-level">Top-level comment</span>}</td><td>{item.author_login || item.author_id || '—'}</td><td>{item.post_title ? `#${item.post_id} ${item.post_title}` : `#${item.post_id}`}</td><td><button className="admin-rating-button" onClick={() => openRatings(item)}><strong>{Number(item.rating) || 0}</strong><span>Manage votes</span></button></td><td><span className={`status-pill ${item.status === 'deleted' || item.status === 'inactive' ? 'inactive' : 'active'}`}>{item.status === 'deleted' ? 'Deleted' : item.status === 'inactive' ? 'Hidden' : 'Active'}</span></td><td className="actions-cell">{item.status !== 'deleted' && <button className="table-action" onClick={() => setCommentStatus(item, item.status === 'inactive' ? 'active' : 'inactive')}>{item.status === 'inactive' ? 'Restore' : 'Hide'}</button>}<button className="table-action danger" disabled={item.status === 'deleted'} onClick={() => remove(item)}>{item.status === 'deleted' ? 'Deleted' : 'Delete'}</button></td></tr>)}
  </tbody></table>{!comments.length && <EmptyState text="No comments found" />}</div>{pagination}</div>;
}
function EmptyState({ text }) { return <div className="admin-empty">{text}</div>; }
