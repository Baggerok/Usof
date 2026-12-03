import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../components/Header/Header';
import { axiosClient } from '../services/axiosClient';
import { clearCurrentUser, restoreCurrentUser, setCurrentUser } from '../services/authSlice';
import './UserEditProfilePage.css';

const DEFAULT_AVATAR = '/icons/user-svgrepo-com.svg';

function getAvatarUrl(value) {
  if (!value) return DEFAULT_AVATAR;
  if (/^https?:\/\//i.test(value)) return value;
  const path = value.replace(/^\/+/, '');
  const publicPath = path.startsWith('uploads/') ? path : `uploads/${path}`;
  return `${new URL(axiosClient.defaults.baseURL).origin}/${publicPath}`;
}

function UserEditProfilePage() {
  const { userId } = useParams();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const userStatus = useSelector((state) => state.auth.status);
  const [profile, setProfile] = useState(null);
  const [activeTab, setActiveTab] = useState('avatar');
  const [profileError, setProfileError] = useState('');
  const [credentials, setCredentials] = useState({ login: '', full_name: '', email: '' });
  const [selectedAvatar, setSelectedAvatar] = useState(null);
  const [avatarError, setAvatarError] = useState('');
  const [avatarMessage, setAvatarMessage] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [credentialsError, setCredentialsError] = useState('');
  const [credentialsMessage, setCredentialsMessage] = useState('');
  const [isSavingCredentials, setIsSavingCredentials] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [isRequestingReset, setIsRequestingReset] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (userStatus === 'idle') dispatch(restoreCurrentUser());
  }, [dispatch, userStatus]);

  useEffect(() => {
    if (userStatus !== 'authenticated' || String(user?.id) !== String(userId)) return undefined;
    const controller = new AbortController();

    async function loadProfile() {
      setProfileError('');
      try {
        const response = await axiosClient.get(`/users/${userId}/profile`, {
          signal: controller.signal,
        });
        const result = response.data?.data;
        if (!result || String(result.id) !== String(userId)) {
          throw new Error('The profile response did not contain the requested user.');
        }
        setProfile(result);
        setCredentials({
          login: result.login || '',
          full_name: result.full_name || '',
          email: result.email || '',
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Unable to load profile editor.', error);
        setProfileError(
          error.response?.data?.message || error.message || 'Unable to load your profile.',
        );
      }
    }

    loadProfile();
    return () => controller.abort();
  }, [user?.id, userStatus, userId]);

  useEffect(() => () => {
    if (selectedAvatar) URL.revokeObjectURL(selectedAvatar.preview);
  }, [selectedAvatar]);

  if (userStatus === 'idle' || userStatus === 'loading') {
    return <p className="user-edit-state" role="status">Loading account…</p>;
  }
  if (userStatus !== 'authenticated') return <Navigate to="/auth" replace />;
  if (String(user?.id) !== String(userId)) return <Navigate to={`/users/${userId}`} replace />;

  function chooseAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    setAvatarMessage('');
    setAvatarError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('Choose an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('The image must be 5 MB or smaller.');
      return;
    }
    setSelectedAvatar({ file, preview: URL.createObjectURL(file) });
  }

  async function saveAvatar() {
    if (!selectedAvatar || isUploadingAvatar) return;
    setAvatarError('');
    setAvatarMessage('');
    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('avatar', selectedAvatar.file);
      const response = await axiosClient.patch('/users/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const updatedUser = response.data?.data;
      if (!updatedUser?.profile_picture) {
        throw new Error('The avatar response did not contain the updated image.');
      }
      setProfile((current) => ({ ...current, profile_picture: updatedUser.profile_picture }));
      dispatch(setCurrentUser({ ...user, ...updatedUser }));
      setSelectedAvatar(null);
      setAvatarMessage('Profile picture updated.');
    } catch (error) {
      console.error('Unable to upload profile avatar.', error);
      setAvatarError(
        error.response?.data?.message || error.message || 'Unable to upload profile image.',
      );
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  async function saveCredentials(event) {
    event.preventDefault();
    if (isSavingCredentials) return;
    setCredentialsError('');
    setCredentialsMessage('');
    setIsSavingCredentials(true);
    try {
      const response = await axiosClient.patch(`/users/${userId}`, {
        login: credentials.login.trim(),
        full_name: credentials.full_name.trim(),
        email: credentials.email.trim(),
      });
      const updatedUser = response.data?.user;
      if (!updatedUser?.id) throw new Error('The profile response did not contain the updated user.');
      dispatch(setCurrentUser({ ...user, ...updatedUser }));
      setProfile((current) => ({ ...current, ...updatedUser }));
      setCredentials({
        login: updatedUser.login || '',
        full_name: updatedUser.full_name || '',
        email: updatedUser.email || '',
      });
      setCredentialsMessage(response.data.message || 'Profile updated.');
    } catch (error) {
      console.error('Unable to update profile credentials.', error);
      setCredentialsError(
        error.response?.data?.message || error.message || 'Unable to update profile.',
      );
    } finally {
      setIsSavingCredentials(false);
    }
  }

  async function requestPasswordReset() {
    if (!profile?.email || isRequestingReset) return;
    setResetError('');
    setResetMessage('');
    setIsRequestingReset(true);
    try {
      const response = await axiosClient.post('/auth/password-reset', { email: profile.email });
      if (!response.data?.success) {
        throw new Error(response.data?.message || 'Unable to request a password reset.');
      }
      setResetMessage(response.data.message || 'A password reset link has been sent to your email.');
    } catch (error) {
      console.error('Unable to request password reset.', error);
      setResetError(
        error.response?.data?.message || error.message || 'Unable to request a password reset.',
      );
    } finally {
      setIsRequestingReset(false);
    }
  }

  async function deleteAccount() {
    if (isDeleting || !window.confirm(
      'Delete your account? Your profile will be anonymized and you will be signed out.',
    )) return;
    setDeleteError('');
    setIsDeleting(true);
    try {
      await axiosClient.delete(`/users/${userId}`);
      dispatch(clearCurrentUser());
    } catch (error) {
      console.error('Unable to delete user account.', error);
      setDeleteError(
        error.response?.data?.message || 'Unable to delete account. Please try again.',
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const avatarPreview = selectedAvatar?.preview || getAvatarUrl(profile?.profile_picture);

  return (
    <div className="user-edit-page">
      <Header />
      <main className="user-edit-content">
        <Link className="user-edit-back" to={`/users/${userId}`}>← Back to profile</Link>
        <div className="user-edit-heading">
          <img src={avatarPreview} alt="" />
          <div>
            <p>Profile settings</p>
            <h1>{profile?.login || user.login}</h1>
          </div>
        </div>
        {profileError ? (
          <section className="user-edit-card user-edit-error" role="alert">{profileError}</section>
        ) : !profile ? (
          <p className="user-edit-state" role="status">Loading profile…</p>
        ) : (
          <section className="user-edit-layout">
            <nav className="user-edit-tabs" aria-label="Profile settings">
              <button
                type="button"
                className={activeTab === 'avatar' ? 'is-active' : ''}
                aria-current={activeTab === 'avatar' ? 'page' : undefined}
                onClick={() => setActiveTab('avatar')}
              >
                Avatar
              </button>
              <button
                type="button"
                className={activeTab === 'credentials' ? 'is-active' : ''}
                aria-current={activeTab === 'credentials' ? 'page' : undefined}
                onClick={() => setActiveTab('credentials')}
              >
                Credentials
              </button>
            </nav>

            {activeTab === 'avatar' ? (
              <section className="user-edit-card" aria-labelledby="edit-avatar-title">
                <h2 id="edit-avatar-title">Avatar</h2>
                <p className="user-edit-help">Choose a profile picture. Images must be 5 MB or smaller.</p>
                <div className="user-edit-avatar-preview">
                  <img src={avatarPreview} alt="Profile picture preview" />
                  <label className="user-edit-secondary">
                    Choose image
                    <input type="file" accept="image/*" onChange={chooseAvatar} />
                  </label>
                </div>
                {avatarError && <p className="user-edit-error-text" role="alert">{avatarError}</p>}
                {avatarMessage && <p className="user-edit-success" role="status">{avatarMessage}</p>}
                <button
                  className="user-edit-primary"
                  type="button"
                  disabled={!selectedAvatar || isUploadingAvatar}
                  onClick={saveAvatar}
                >
                  {isUploadingAvatar ? 'Saving…' : 'Save avatar'}
                </button>
              </section>
            ) : (
              <div className="user-edit-credentials">
                <section className="user-edit-card" aria-labelledby="edit-credentials-title">
                  <h2 id="edit-credentials-title">Credentials</h2>
                  <form className="user-edit-form" onSubmit={saveCredentials}>
                    <label>
                      Login
                      <input
                        type="text"
                        autoComplete="username"
                        maxLength={50}
                        required
                        value={credentials.login}
                        onChange={(event) => setCredentials((current) => ({
                          ...current,
                          login: event.target.value,
                        }))}
                      />
                    </label>
                    <label>
                      Full name
                      <input
                        type="text"
                        autoComplete="name"
                        maxLength={100}
                        required
                        value={credentials.full_name}
                        onChange={(event) => setCredentials((current) => ({
                          ...current,
                          full_name: event.target.value,
                        }))}
                      />
                    </label>
                    <label>
                      Email
                      <input
                        type="email"
                        autoComplete="email"
                        maxLength={100}
                        required
                        value={credentials.email}
                        onChange={(event) => setCredentials((current) => ({
                          ...current,
                          email: event.target.value,
                        }))}
                      />
                      <span>Changes are saved immediately to your account email.</span>
                    </label>
                    {credentialsError && <p className="user-edit-error-text" role="alert">{credentialsError}</p>}
                    {credentialsMessage && <p className="user-edit-success" role="status">{credentialsMessage}</p>}
                    <button className="user-edit-primary" type="submit" disabled={isSavingCredentials}>
                      {isSavingCredentials ? 'Saving…' : 'Save credentials'}
                    </button>
                  </form>
                </section>

                <section className="user-edit-card" aria-labelledby="reset-password-title">
                  <h2 id="reset-password-title">Password</h2>
                  <p className="user-edit-help">
                    We’ll email a reset link to <strong>{profile.email}</strong>. Use the link to choose a new password.
                  </p>
                  {resetError && <p className="user-edit-error-text" role="alert">{resetError}</p>}
                  {resetMessage && <p className="user-edit-success" role="status">{resetMessage}</p>}
                  <button
                    className="user-edit-secondary"
                    type="button"
                    disabled={isRequestingReset}
                    onClick={requestPasswordReset}
                  >
                    {isRequestingReset ? 'Sending…' : 'Request password reset'}
                  </button>
                </section>

                <section className="user-edit-card user-edit-danger" aria-labelledby="delete-account-title">
                  <h2 id="delete-account-title">Delete account</h2>
                  <p className="user-edit-help">Your profile will be anonymized and you will be signed out.</p>
                  {deleteError && <p className="user-edit-error-text" role="alert">{deleteError}</p>}
                  <button
                    className="user-edit-delete"
                    type="button"
                    disabled={isDeleting}
                    onClick={deleteAccount}
                  >
                    {isDeleting ? 'Deleting…' : 'Delete account'}
                  </button>
                </section>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default UserEditProfilePage;
