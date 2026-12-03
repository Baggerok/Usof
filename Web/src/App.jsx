
import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import PostsPage from './pages/PostsPage';
import PostDetailsPage from './pages/PostDetailsPage';
import AuthPage from './pages/AuthPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import UserProfilePage from './pages/UserProfilePage';
import UserEditProfilePage from './pages/UserEditProfilePage';
import CreateContentPage from './pages/CreateContentPage';
import AdminPage from './pages/AdminPage';

function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    const pageTitles = {
      '/': 'Posts',
      '/auth': 'Login',
      '/posts': 'Posts',
      '/create': 'Create',
      '/admin': 'Admin panel',
      '/forgot-password': 'Forgot password',
      '/verify-email': 'Verify email',
    };
    const pageTitle = pathname.startsWith('/reset-password/')
      ? 'Reset password'
      : pathname.startsWith('/users/')
        ? (pathname.endsWith('/edit') ? 'Edit profile' : 'Profile')
        : pathname.startsWith('/posts/')
          ? (pathname.endsWith('/edit') ? 'Edit post' : 'Post')
          : pageTitles[pathname] || 'Login';

    document.title = `${pageTitle} | USOF`;
  }, [pathname]);

  return (
    <Routes>
      <Route path="/" element={<PostsPage />} />
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/posts/:postId" element={<PostDetailsPage />} />
      <Route path="/posts/:postId/edit" element={<CreateContentPage />} />
      <Route path="/users/:userId" element={<UserProfilePage />} />
      <Route path="/users/:userId/edit" element={<UserEditProfilePage />} />
      <Route path="/create" element={<CreateContentPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/posts" element={<PostsPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="*" element={<Navigate to="/auth" replace />} />
    </Routes>
  );
}

export default App;
