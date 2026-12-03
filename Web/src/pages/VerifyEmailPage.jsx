import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { axiosClient } from '../services/axiosClient';
import './AuthPage.css';

function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [message, setMessage] = useState(
    token ? '' : 'Verification token is missing.',
  );
  const [messageType, setMessageType] = useState(token ? '' : 'error');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerified, setIsVerified] = useState(false);

  async function handleVerify() {
    if (!token) {
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await axiosClient.get('/auth/verify-email', {
        params: { token },
      });
      if (response.data.success) {
        setIsVerified(true);
        setMessageType('');
        setMessage('');
      } else {
        setMessageType('error');
        setMessage(response.data.message || 'Unable to verify your email.');
      }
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
        <h1 className="auth-title">Verify email</h1>
        <p className="auth-message">
          Confirm your email address to activate your account or apply an email change.
        </p>
        <button
          className={`auth-submit${isVerified ? ' is-verified' : ''}`}
          type="button"
          onClick={handleVerify}
          disabled={!token || isSubmitting || isVerified}
        >
          {isSubmitting ? 'Please wait…' : isVerified ? 'Verified' : 'Verify email'}
        </button>
        <p className="auth-switch">
          <Link to="/auth">Back to login</Link>
        </p>
        {message && messageType === 'error' && (
          <div className="auth-message error auth-toast" role="alert" aria-live="polite">
            {message}
          </div>
        )}
      </section>
    </main>
  );
}

export default VerifyEmailPage;
