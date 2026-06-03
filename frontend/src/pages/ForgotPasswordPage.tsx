// AI-generated: Forgot password page — requests a password reset email

import { type FormEvent, useCallback, useState } from 'react';
import { useMutation } from '@apollo/client';
import { Link } from 'react-router-dom';
import {
  REQUEST_PASSWORD_RESET_MUTATION,
  type RequestPasswordResetData,
  type RequestPasswordResetVariables,
} from '../graphql/auth';

/**
 * Forgot password page component.
 * Accepts an email address and sends a password reset request to the backend.
 * Always shows a success message after submission regardless of whether the
 * email is registered, to prevent user enumeration.
 */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const [requestReset, { loading }] = useMutation<
    RequestPasswordResetData,
    RequestPasswordResetVariables
  >(REQUEST_PASSWORD_RESET_MUTATION);

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setError(null);

      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        setError('Email address is required.');
        return;
      }

      try {
        await requestReset({ variables: { email: trimmedEmail } });
        setSubmitted(true);
      } catch (err: unknown) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Something went wrong. Please try again.');
        }
      }
    },
    [email, requestReset],
  );

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 md:px-8 bg-gray-50 dark:bg-gray-900">
        <div className="w-full max-w-[480px] p-6 md:p-8 rounded-lg shadow-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-center">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">
            Check your email
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            If an account with that email exists, we sent a password reset link.
            The link is valid for 1 hour.
          </p>
          <Link
            to="/login"
            className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
          >
            Back to login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 md:px-8 bg-gray-50 dark:bg-gray-900">
      <div className="w-full max-w-[480px] p-6 md:p-8 rounded-lg shadow-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
          Forgot password
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
          Enter your email address and we&apos;ll send you a link to reset your
          password.
        </p>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="forgot-email"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              Email
            </label>
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
            />
          </div>
          {error && (
            <div
              role="alert"
              aria-live="assertive"
              className="text-red-600 dark:text-red-400 text-sm mt-2"
            >
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Sending...' : 'Send reset link'}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
          <Link
            to="/login"
            className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
          >
            Back to login
          </Link>
        </p>
      </div>
    </div>
  );
}
