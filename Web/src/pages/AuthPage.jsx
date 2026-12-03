import { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { axiosClient } from '../services/axiosClient';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { setCurrentUser } from '../services/authSlice';
import './AuthPage.css';

function AuthPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const formRef = useRef(null);
  const [mode, setMode] = useState(
    () => (searchParams.get('mode') === 'register' ? 'register' : 'login'),
  );
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);
  const isRegistering = mode === 'register';

  useEffect(() => {
    document.title = `${isRegistering ? 'Sign up' : 'Login'} | USOF`;
  }, [isRegistering]);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage('');

    const formData = new FormData(event.currentTarget);
    const values = Object.fromEntries(formData.entries());

    if (isRegistering && values.password !== values.password_confirmation) {
      setMessageType('error');
      setMessage('Passwords do not match.');
      return;
    }

    const payload = isRegistering
      ? {
          login: values.login,
          full_name: values.full_name,
          email: values.email,
          password: values.password,
          password_confirmation: values.password_confirmation,
        }
      : {
          LoginOrEmail: values.LoginOrEmail,
          password: values.password,
        };

    try {
      setIsSubmitting(true);
      const endpoint = isRegistering ? '/auth/register' : '/auth/login';
      const response = await axiosClient.post(endpoint, payload);

      if (response.data.success && !isRegistering) {
        dispatch(setCurrentUser(response.data.data));
        navigate('/posts', { replace: true });
        return;
      }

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

  function handleInvalid(event) {
    event.preventDefault();

    const input = event.target;
    setMessageType('error');
    setMessage(
      input.validity.valueMissing
        ? 'Please fill in all fields.'
        : input.type === 'email' && input.validity.typeMismatch
          ? 'Please enter a valid email address.'
          : input.validationMessage,
    );
  }

  function handleInputChange(event) {
    if (event.target.validity.valid && messageType === 'error') {
      setMessage('');
      setMessageType('');
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-avatar">
          <img src="/icons/user-svgrepo-com.svg" alt="" />
        </div>

        <form
          ref={formRef}
          className="auth-form"
          onSubmit={handleSubmit}
          onInvalid={handleInvalid}
          onChange={handleInputChange}
        >
        {isRegistering && (
          <div className="auth-input">
            <span className="auth-input-icon">
              <img src="/icons/user-pen-svgrepo-com.svg" alt="" />
            </span>
            <input
              type="text"
              name="login"
              placeholder="Username"
              aria-label="Username"
              autoComplete="username"
              required
            />
          </div>
        )}

        {isRegistering && (
          <div className="auth-input">
            <span className="auth-input-icon">
              <img src="/icons/user-svgrepo-com.svg" alt="" />
            </span>
            <input
              type="text"
              name="full_name"
              placeholder="Full name"
              aria-label="Full name"
              autoComplete="name"
              required
            />
          </div>
        )}

        <div className="auth-input">
          <span className="auth-input-icon">
            <img
              src={isRegistering
                ? '/icons/mail-open-alt-svgrepo-com.svg'
                : '/icons/user-svgrepo-com.svg'}
              alt=""
            />
          </span>
          <input
            type={isRegistering ? 'email' : 'text'}
            name={isRegistering ? 'email' : 'LoginOrEmail'}
            placeholder={isRegistering ? 'Email' : 'Username or email'}
            aria-label={isRegistering ? 'Email' : 'Username or email'}
            autoComplete={isRegistering ? 'email' : 'username'}
            required
          />
        </div>

        <div className="auth-input">
          <button
            className="auth-input-icon"
            type="button"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            <img
              src={showPassword
                ? '/icons/lock-slash-svgrepo-com.svg'
                : '/icons/lock-alt-svgrepo-com.svg'}
              alt=""
            />
          </button>
          <input
            type={showPassword ? 'text' : 'password'}
            name="password"
            placeholder="Password"
            aria-label="Password"
            autoComplete={isRegistering ? 'new-password' : 'current-password'}
            required
          />
        </div>

        {isRegistering && (
          <div className="auth-input">
            <button
              className="auth-input-icon"
              type="button"
              aria-label={
                showPasswordConfirmation
                  ? 'Hide password confirmation'
                  : 'Show password confirmation'
              }
              aria-pressed={showPasswordConfirmation}
              onClick={() => setShowPasswordConfirmation((visible) => !visible)}
            >
              <img
                src={showPasswordConfirmation
                  ? '/icons/lock-slash-svgrepo-com.svg'
                  : '/icons/lock-alt-svgrepo-com.svg'}
                alt=""
              />
            </button>
            <input
              type={showPasswordConfirmation ? 'text' : 'password'}
              name="password_confirmation"
              placeholder="Confirm password"
              aria-label="Confirm password"
              autoComplete="new-password"
              required
            />
          </div>
        )}

        {!isRegistering && (
          <Link className="auth-forgot-password" to="/forgot-password">
            Forgot password?
          </Link>
        )}

          {message && (
            <div
              className={`auth-message ${messageType}${messageType === 'error' ? ' auth-toast' : ''}`}
              role={messageType === 'error' ? 'alert' : 'status'}
              aria-live="polite"
            >
              {message}
            </div>
          )}

          <button className="auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Please wait…' : isRegistering ? 'Sign up' : 'Login'}
          </button>
        </form>

        <p className="auth-switch">
          {isRegistering ? 'Already have an account?' : "Don't have an account?"}{' '}
          <a
            href={isRegistering ? '#login' : '#register'}
            onClick={(event) => {
              event.preventDefault();
              formRef.current?.reset();
              setShowPassword(false);
              setShowPasswordConfirmation(false);
              setMessage('');
              setMessageType('');
              setMode(isRegistering ? 'login' : 'register');
            }}
          >
            {isRegistering ? 'Login' : 'Sign up'}
          </a>
        </p>
      </section>
    </main>
  );
}

export default AuthPage;
