import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { axiosClient } from '../services/axiosClient';
import './AuthPage.css';

function ResetPasswordPage() {
  const { token } = useParams();
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage('');

    const formData = new FormData(event.currentTarget);
    const newpassword = formData.get('newpassword');
    const confirmpassword = formData.get('confirmpassword');

    if (newpassword !== confirmpassword) {
      setMessageType('error');
      setMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await axiosClient.post(
        `/auth/password-reset/${encodeURIComponent(token)}`,
        { newpassword, confirmpassword },
      );
      setMessageType(response.data.success ? 'success' : 'error');
      setMessage(response.data.message || 'Request completed.');
    } catch (error) {
      setMessageType('error');
      setMessage(
        error.response?.data?.message ||
          'Unable to connect to the server. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1 className="auth-title">Reset password</h1>
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-input">
            <input
              type="password"
              name="newpassword"
              placeholder="New password"
              aria-label="New password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <div className="auth-input">
            <input
              type="password"
              name="confirmpassword"
              placeholder="Confirm password"
              aria-label="Confirm password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>

          <div
            className={`auth-message ${messageType}`}
            role={messageType === 'error' ? 'alert' : 'status'}
            aria-live="polite"
          >
            {message}
          </div>

          <button className="auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Please wait…' : 'Update password'}
          </button>
        </form>
        <p className="auth-switch">
          <Link to="/auth">Back to login</Link>
        </p>
      </section>
    </main>
  );
}

export default ResetPasswordPage;
