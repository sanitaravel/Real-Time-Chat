// AI-generated: Login page with form submission and inline error display

import { type FormEvent, useCallback, useState } from 'react';
import { useMutation } from '@apollo/client';
import { Link, useNavigate } from 'react-router-dom';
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
    <div className="min-h-screen flex items-center justify-center px-4 md:px-8 bg-gray-50 dark:bg-gray-900">
      <div className="w-full max-w-[480px] p-6 md:p-8 rounded-lg shadow-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6">Login</h1>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              Username
            </label>
            <input
              id="login-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
            />
          </div>
          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
            />
          </div>
          {error && (
            <div role="alert" aria-live="assertive" className="text-red-600 dark:text-red-400 text-sm mt-2">
              {error}
            </div>
          )}
          <div className="flex items-center justify-end">
            <Link
              to="/forgot-password"
              className="text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
            >
              Forgot password?
            </Link>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
          Don&apos;t have an account?{' '}
          <Link
            to="/register"
            className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
          >
            Register
          </Link>
        </p>
      </div>
    </div>
  );
}
