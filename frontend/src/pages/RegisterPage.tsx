// AI-generated: Registration page with form submission and inline error display

import { type FormEvent, useCallback, useState } from 'react';
import { useMutation } from '@apollo/client';
import { useNavigate } from 'react-router-dom';
import {
  REGISTER_MUTATION,
  type RegisterData,
  type RegisterVariables,
} from '../graphql/auth';
import { useAuth } from '../providers/AuthProvider';

/**
 * Registration page component.
 * Submits credentials to the User Service register mutation.
 * Displays validation errors inline. On success, stores JWT and redirects to chat.
 */
export function RegisterPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { login } = useAuth();
  const navigate = useNavigate();

  const [registerMutation, { loading }] = useMutation<RegisterData, RegisterVariables>(
    REGISTER_MUTATION,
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
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }

      try {
        const result = await registerMutation({
          variables: {
            input: {
              username: username.trim(),
              password,
              ...(email.trim() ? { email: email.trim() } : {}),
            },
          },
        });

        if (result.data) {
          login(result.data.register.token);
          navigate('/chat', { replace: true });
        }
      } catch (err: unknown) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Registration failed. Please try again.');
        }
      }
    },
    [username, password, email, registerMutation, login, navigate],
  );

  return (
    <div>
      <h1>Register</h1>
      <form onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor="register-username">Username</label>
          <input
            id="register-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
        </div>
        <div>
          <label htmlFor="register-email">Email (optional)</label>
          <input
            id="register-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </div>
        <div>
          <label htmlFor="register-password">Password</label>
          <input
            id="register-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
          />
        </div>
        {error && (
          <div role="alert" aria-live="assertive">
            {error}
          </div>
        )}
        <button type="submit" disabled={loading}>
          {loading ? 'Registering...' : 'Register'}
        </button>
      </form>
    </div>
  );
}
