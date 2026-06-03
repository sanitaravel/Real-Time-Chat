// AI-generated: Login page with form submission and inline error display

import { type FormEvent, useCallback, useState } from 'react';
import { useMutation } from '@apollo/client';
import { useNavigate } from 'react-router-dom';
import { LOGIN_MUTATION, type LoginData, type LoginVariables } from '../graphql/auth';
import { useAuth } from '../providers/AuthProvider';

/**
 * Login page component.
 * Handles user authentication via the User Service login mutation.
 * On success, stores JWT in sessionStorage and redirects to chat view
 * only after the entire login request completes successfully.
 * On failure, displays the error inline without clearing the username field.
 */
export function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { login } = useAuth();
  const navigate = useNavigate();

  const [loginMutation, { loading }] = useMutation<LoginData, LoginVariables>(
    LOGIN_MUTATION,
  );

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setError(null);

      if (!username.trim()) {
        setError('Username is required.');
        return;
      }
      if (!password) {
        setError('Password is required.');
        return;
      }

      try {
        const result = await loginMutation({
          variables: {
            input: {
              username: username.trim(),
              password,
            },
          },
        });

        // Store JWT and redirect ONLY after full success — no partial state
        if (result.data) {
          login(result.data.login.token);
          navigate('/chat', { replace: true });
        }
      } catch (err: unknown) {
        // On failure: display error inline without clearing the username field
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Login failed. Please try again.');
        }
        // Clear only the password field on failure, preserve username (req 9.3)
        setPassword('');
      }
    },
    [username, password, loginMutation, login, navigate],
  );

  return (
    <div>
      <h1>Login</h1>
      <form onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor="login-username">Username</label>
          <input
            id="login-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
        </div>
        <div>
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>
        {error && (
          <div role="alert" aria-live="assertive">
            {error}
          </div>
        )}
        <button type="submit" disabled={loading}>
          {loading ? 'Logging in...' : 'Login'}
        </button>
      </form>
    </div>
  );
}
