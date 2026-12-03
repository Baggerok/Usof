import { useState } from 'react';
import { Link } from 'react-router-dom';
import { axiosClient } from '../services/axiosClient';
import './AuthPage.css';

function ForgotPasswordPage() {
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage('');
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);

    try {
      const response = await axiosClient.post('/auth/password-reset', {
        email: formData.get('email'),
      });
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
        <h1 className="auth-title">Forgot password</h1>
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-input">
            <span className="auth-input-icon">
              <img src="/icons/mail-open-alt-svgrepo-com.svg" alt="" />
            </span>
            <input
              type="email"
              name="email"
              placeholder="Email"
              aria-label="Email"
              autoComplete="email"
              required
            />
          </div>

          {message && messageType === 'success' && (
            <div className="auth-message success" role="status" aria-live="polite">
              {message}
            </div>
          )}

          <button className="auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Please wait…' : 'Send reset link'}
          </button>
        </form>
        {message && messageType === 'error' && (
          <div className="auth-message error auth-toast" role="alert" aria-live="polite">
            {message}
          </div>
        )}
        <p className="auth-switch">
          <Link to="/auth">Back to login</Link>
        </p>
      </section>
    </main>
  );
}

export default ForgotPasswordPage;
