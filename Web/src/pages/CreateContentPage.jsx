import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { axiosClient } from '../services/axiosClient';
import { restoreCurrentUser } from '../services/authSlice';
import Header from '../components/Header/Header';
import './CreateContentPage.css';

function getPostImageUrl(value) {
  if (!value) return '/icons/image-svgrepo-com.svg';
  if (/^https?:\/\//i.test(value)) return value;

  const normalized = value.replace(/^\/+/, '');
  const publicPath = normalized.startsWith('uploads/') ? normalized : `uploads/${normalized}`;
  return `${new URL(axiosClient.defaults.baseURL).origin}/${publicPath}`;
}

function CreateContentPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { postId } = useParams();
  const user = useSelector((state) => state.auth.user);
  const userStatus = useSelector((state) => state.auth.status);
  const isEditing = postId != null;
  const [isPostLoading, setIsPostLoading] = useState(isEditing);
  const [existingPost, setExistingPost] = useState(null);
  const [activeTab, setActiveTab] = useState('post');
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isCategoriesLoading, setIsCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [selectedImages, setSelectedImages] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [removedImageIds, setRemovedImageIds] = useState([]);
  const [categoryTitle, setCategoryTitle] = useState('');
  const isAdmin = user?.role === 'admin';
  const totalVisibleImages = existingImages.length + selectedImages.length;
  const canAddMoreImages = totalVisibleImages < 3;
  const canEditPost = !isEditing || (
    user?.id != null &&
    existingPost?.author_id != null &&
    String(user.id) === String(existingPost.author_id)
  );
  const canPublishPost =
    postTitle.trim().length > 0 &&
    postContent.trim().length > 0 &&
    selectedCategories.length > 0 &&
    !isPostLoading &&
    canEditPost &&
    !isCategoriesLoading &&
    !categoriesError &&
    categories.length > 0;
  const canCreateCategory = categoryTitle.trim().length > 0;

  useEffect(() => {
    if (userStatus === 'idle') dispatch(restoreCurrentUser());
  }, [dispatch, userStatus]);

  useEffect(() => {
    if (userStatus === 'idle' || userStatus === 'loading') return;
    if (!user) {
      navigate('/auth?mode=login', { replace: true });
    }
  }, [navigate, user, userStatus]);

  useEffect(() => {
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
        console.error('Unable to load categories for the create form.', error);
        setCategoriesError(
          error.response?.data?.message || 'Unable to load categories. Please try again.',
        );
      } finally {
        if (!controller.signal.aborted) setIsCategoriesLoading(false);
      }
    }

    loadCategories();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!isEditing || userStatus === 'idle' || userStatus === 'loading') return undefined;

    const controller = new AbortController();
    async function loadPostForEditing() {
      setIsPostLoading(true);
      setErrorMessage('');
      try {
        if (userStatus !== 'authenticated' || user?.id == null) {
          throw new Error('Sign in to edit this post.');
        }
        const response = await axiosClient.get(`/posts/${postId}`, {
          signal: controller.signal,
        });
        const postData = response.data?.data;
        if (!postData || postData.id == null) {
          throw new Error('The post response did not contain a post.');
        }
        if (String(postData.author_id) !== String(user.id)) {
          throw new Error('Only the post author can edit this post.');
        }

        setExistingPost(postData);
        setPostTitle(postData.title || '');
        setPostContent(postData.content || '');
        setExistingImages(Array.isArray(postData.images) ? postData.images : []);
        setSelectedImages([]);
        setRemovedImageIds([]);
        setSelectedCategories(
          Array.isArray(postData.categories)
            ? postData.categories.map((category) => String(category.id))
            : [],
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Unable to load post for editing.', error);
        setErrorMessage(
          error.response?.data?.message ||
            error.message ||
            'Unable to load this post for editing.',
        );
      } finally {
        if (!controller.signal.aborted) setIsPostLoading(false);
      }
    }

    loadPostForEditing();
    return () => controller.abort();
  }, [isEditing, postId, user?.id, userStatus]);

  function toggleCategory(categoryId) {
    setSelectedCategories((current) => (
      current.includes(categoryId)
        ? current.filter((item) => item !== categoryId)
        : [...current, categoryId]
    ));
  }

  function handleImageSelection(event) {
    const fileList = Array.from(event.target.files || []);
    if (fileList.length === 0) return;

    setSelectedImages((current) => {
      const remainingSlots = Math.max(0, 3 - (existingImages.length + current.length));
      return [...current, ...fileList.slice(0, remainingSlots)];
    });

    event.target.value = '';
  }

  function removeSelectedImage(index) {
    setSelectedImages((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  function removeExistingImage(imageId) {
    setExistingImages((current) => current.filter((image) => image.id !== imageId));
    setRemovedImageIds((current) => (current.includes(imageId) ? current : [...current, imageId]));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (isSubmitting) return;
    const form = event.currentTarget;
    const formData = new FormData(form);

    if (activeTab === 'post' && selectedCategories.length === 0) {
      setErrorMessage('Choose at least one category for your post.');
      return;
    }

    if (isEditing && !canEditPost) {
      setErrorMessage('Only the post author can edit this post.');
      return;
    }

    if (activeTab === 'category' && !isAdmin) {
      setErrorMessage('Only administrators can create categories.');
      return;
    }

    const payload = activeTab === 'post'
      ? {
          title: String(formData.get('title') || '').trim(),
          content: String(formData.get('content') || '').trim(),
          categories: selectedCategories,
        }
      : {
          title: String(formData.get('category') || '').trim(),
          description: String(formData.get('description') || '').trim(),
        };

    setIsSubmitting(true);
    try {
      if (activeTab === 'post') {
        const nextFormData = new FormData();
        nextFormData.append('title', payload.title);
        nextFormData.append('content', payload.content);
        selectedCategories.forEach((categoryId) => nextFormData.append('categories', categoryId));
        if (removedImageIds.length > 0) {
          nextFormData.append('removed_image_ids', JSON.stringify(removedImageIds));
        }
        selectedImages.forEach((file) => {
          nextFormData.append('images', file);
        });

        if (isEditing) {
          const response = await axiosClient.patch(`/posts/${postId}`, nextFormData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          const updatedPost = response.data?.data;
          if (updatedPost?.id == null) {
            throw new Error('The post response did not include the updated post.');
          }
          navigate(`/posts/${updatedPost.id}`);
        } else {
          const response = await axiosClient.post('/posts', nextFormData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          const createdPost = response.data?.data;
          if (createdPost?.id == null) {
            throw new Error('The post response did not include the created post.');
          }
          navigate(`/posts/${createdPost.id}`);
        }
      } else {
        const response = await axiosClient.post('/categories', payload);
        const createdCategory = response.data?.data;
        if (createdCategory?.id == null) {
          throw new Error('The category response did not include the created category.');
        }
        setCategories((current) => [...current, createdCategory]);
        setSuccessMessage('Category created successfully.');
        form.reset();
        setCategoryTitle('');
      }
    } catch (error) {
      console.error(`Unable to ${isEditing ? 'update' : 'create'} ${activeTab}.`, error);
      setErrorMessage(
        error.response?.data?.message ||
          error.message ||
          `Unable to ${isEditing ? 'update' : 'create'} ${activeTab}. Please try again.`,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function changeTab(tab) {
    if (tab === 'category' && !isAdmin) return;
    setActiveTab(tab);
    setErrorMessage('');
    setSuccessMessage('');
  }

  return (
    <div className="create-content-page">
      <Header />
      <main className="create-content-main">
        <Link className="create-content-back" to={isEditing ? `/posts/${postId}` : '/posts'}>
          {isEditing ? '← Back to post' : '← Back to posts'}
        </Link>

        <section className="create-content-card">
          <header className="create-content-heading">
            <span className="create-content-kicker">COMMUNITY</span>
            <h1>{isEditing ? 'Edit post' : activeTab === 'post' ? 'New post' : 'New category'}</h1>
            <p>
              {isEditing
                ? 'Update the title, content, and categories of your post.'
                : 'Start a conversation or add a category to organize the forum.'}
            </p>
          </header>

          {!isEditing && (
            <div className="create-content-tabs" role="tablist" aria-label="What to create">
              <button
                id="create-post-tab"
                className={activeTab === 'post' ? 'is-active' : ''}
                type="button"
                role="tab"
                aria-selected={activeTab === 'post'}
                aria-controls="create-content-panel"
                onClick={() => changeTab('post')}
              >
                <span aria-hidden="true">✎</span>
                New post
              </button>
              {isAdmin && (
                <button
                  id="create-category-tab"
                  className={activeTab === 'category' ? 'is-active' : ''}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'category'}
                  aria-controls="create-content-panel"
                  onClick={() => changeTab('category')}
                >
                  <span aria-hidden="true">#</span>
                  New category
                </button>
              )}
            </div>
          )}

          <form
            id="create-content-panel"
            className="create-content-form"
            role={isEditing ? undefined : 'tabpanel'}
            aria-labelledby={isEditing ? undefined : activeTab === 'post' ? 'create-post-tab' : 'create-category-tab'}
            onSubmit={handleSubmit}
          >
            {activeTab === 'post' ? (
              <>
                <label className="create-content-field">
                  <span>Post title</span>
                  <input
                    type="text"
                    name="title"
                    placeholder="Give your post a clear title"
                    maxLength={200}
                    required
                    value={postTitle}
                    onChange={(event) => setPostTitle(event.target.value)}
                  />
                </label>

                <label className="create-content-field">
                  <span>Your post</span>
                  <textarea
                    name="content"
                    rows="8"
                    placeholder="Share your idea, question, or story…"
                    required
                    value={postContent}
                    onChange={(event) => setPostContent(event.target.value)}
                  />
                </label>

                <fieldset className="create-content-categories">
                  <legend>Choose categories</legend>
                  {isCategoriesLoading ? (
                    <p className="create-content-inline-message">Loading categories…</p>
                  ) : categoriesError ? (
                    <p className="create-content-inline-error" role="alert">
                      {categoriesError}
                    </p>
                  ) : categories.length === 0 ? (
                    <p className="create-content-inline-message">
                      No categories are available yet. Ask an administrator to add one.
                    </p>
                  ) : (
                    <div className="create-content-category-options">
                      {categories.map((category) => (
                        <button
                          className={selectedCategories.includes(String(category.id)) ? 'is-selected' : ''}
                          key={category.id}
                          type="button"
                          aria-pressed={selectedCategories.includes(String(category.id))}
                          onClick={() => toggleCategory(String(category.id))}
                        >
                          {category.title}
                        </button>
                      ))}
                    </div>
                  )}
                  <small>Select one or more existing categories.</small>
                </fieldset>

                <div className="create-content-media">
                  <div className="create-content-media-header">
                    <span>Images</span>
                    <small>Up to 3</small>
                  </div>

                  <div className="create-content-media-grid">
                    {existingImages.map((image) => (
                      <div className="create-content-media-card" key={image.id}>
                        <img src={getPostImageUrl(image.image_url)} alt="Attached post preview" />
                        <button type="button" onClick={() => removeExistingImage(image.id)}>
                          Remove
                        </button>
                      </div>
                    ))}

                    {selectedImages.map((file, index) => (
                      <div className="create-content-media-card" key={`${file.name}-${index}`}>
                        <img src={URL.createObjectURL(file)} alt="New uploaded preview" />
                        <button type="button" onClick={() => removeSelectedImage(index)}>
                          Remove
                        </button>
                      </div>
                    ))}

                    {canAddMoreImages && (
                      <label className="create-content-media-picker">
                        <input type="file" accept="image/*" multiple onChange={handleImageSelection} />
                        <span>Add image</span>
                      </label>
                    )}
                  </div>
                </div>

                <div className="create-content-form-footer">
                  <span>Make sure your title and content are ready to share.</span>
                  <button
                    className="create-content-primary"
                    type="submit"
                    disabled={isSubmitting || !canPublishPost}
                  >
                    {isSubmitting
                      ? isEditing ? 'Saving…' : 'Publishing…'
                      : isEditing ? 'Save changes' : 'Publish post'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <label className="create-content-field">
                  <span>Category name</span>
                  <input
                    type="text"
                    name="category"
                    placeholder="For example: Campus life"
                    maxLength={60}
                    required
                    value={categoryTitle}
                    onChange={(event) => setCategoryTitle(event.target.value)}
                  />
                </label>

                <label className="create-content-field">
                  <span>Description <em>Optional</em></span>
                  <textarea
                    name="description"
                    rows="5"
                    placeholder="What kinds of posts belong here?"
                    maxLength={300}
                  />
                </label>

                <div className="create-content-form-footer">
                  <span>A short, recognizable name works best.</span>
                  <button
                    className="create-content-primary"
                    type="submit"
                    disabled={isSubmitting || !isAdmin || !canCreateCategory}
                  >
                    {isSubmitting ? 'Creating…' : 'Create category'}
                  </button>
                </div>
              </>
            )}
            {isPostLoading && <p className="create-content-inline-message">Loading post…</p>}
            {errorMessage && <p className="create-content-form-error" role="alert">{errorMessage}</p>}
            {successMessage && <p className="create-content-notice" role="status">{successMessage}</p>}
          </form>
        </section>
      </main>
    </div>
  );
}

export default CreateContentPage;
