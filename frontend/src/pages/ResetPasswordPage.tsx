// AI-generated: Reset password page — confirms a password reset using token from email URL

import { type FormEvent, useCallback, useState } from 'react';
import { useMutation } from '@apollo/client';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CONFIRM_PASSWORD_RESET_MUTATION,
  type ConfirmPasswordResetData,
  type ConfirmPasswordResetVariables,
} from '../graphql/auth';

/** Minimum password length enforced by the backend */
const MIN_PASSWORD_LENGTH = 8;

/** Maximum password length (bcrypt effective limit) */
const MAX_PASSWORD_LENGTH = 72;

/**
 * Reset password page component.
 * Reads the reset token from the `?token=` query parameter, presents a form
 * for the new password, and calls confirmPasswordReset on the backend.
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [confirmReset, { loading }] = useMutation<
    ConfirmPasswordResetData,
    ConfirmPasswordResetVariables
  >(CONFIRM_PASSWORD_RESET_MUTATION);

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setError(null);

      if (!token) {
        setError('Invalid or missing reset token.');
        return;
      }

      if (!newPassword) {
        setError('New password is required.');
        return;
      }

      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        setError(
          `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
        );
        return;
      }

      if (newPassword.length > MAX_PASSWORD_LENGTH) {
        setError(`Password must be at most ${MAX_PASSWORD_LENGTH} characters.`);
        return;
      }

      if (newPassword !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      try {
        const result = await confirmReset({
          variables: { token, newPassword },
        });

        if (result.data?.confirmPasswordReset) {
          setSuccess(true);
        }
      } catch (err: unknown) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Password reset failed. Please try again.');
        }
      }
    },
    [token, newPassword, confirmPassword, confirmReset],
  );

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 md:px-8 bg-gray-50 dark:bg-gray-900">
        <div className="w-full max-w-[480px] p-6 md:p-8 rounded-lg shadow-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-center">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">
            Invalid link
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            This password reset link is invalid or has expired. Please request a
            new one.
          </p>
          <Link
            to="/forgot-password"
            className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
          >
            Request new reset link
          </Link>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 md:px-8 bg-gray-50 dark:bg-gray-900">
        <div className="w-full max-w-[480px] p-6 md:p-8 rounded-lg shadow-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-center">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">
            Password reset successful
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            Your password has been updated. You can now log in with your new
            password.
          </p>
          <Link
            to="/login"
            className="inline-block py-2 px-4 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            Go to login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 md:px-8 bg-gray-50 dark:bg-gray-900">
      <div className="w-full max-w-[480px] p-6 md:p-8 rounded-lg shadow-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
          Reset your password
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
          Enter a new password for your account.
        </p>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="reset-new-password"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              New password
            </label>
            <input
              id="reset-new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
            />
          </div>
          <div>
            <label
              htmlFor="reset-confirm-password"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              Confirm new password
            </label>
            <input
              id="reset-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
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
            {loading ? 'Resetting...' : 'Reset password'}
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
