// AI-generated: ProfilePage component for updating user bio and avatar URL

import { useMutation, useQuery } from '@apollo/client';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getToken, decodeTokenPayload } from '../lib/auth';
import {
  CHANGE_PASSWORD_MUTATION,
  UPDATE_PROFILE_MUTATION,
  USER_BY_ID_QUERY,
  type ChangePasswordData,
  type ChangePasswordVariables,
  type UpdateProfileData,
  type UpdateProfileVariables,
  type UserByIdData,
  type UserByIdVariables,
} from '../graphql/user';

/** Maximum bio length in Unicode codepoints */
const MAX_BIO_CODEPOINTS = 300;

/** Maximum avatar URL length in characters */
const MAX_AVATAR_URL_LENGTH = 2048;

/** Pattern for validating absolute URLs */
const ABSOLUTE_URL_PATTERN = /^https?:\/\/.+/i;

/**
 * Validates the bio input.
 * Returns an error message if invalid, or null if valid.
 */
function validateBio(bio: string): string | null {
  // Count Unicode codepoints (Array.from handles surrogate pairs)
  const codepoints = [...bio].length;
  if (codepoints > MAX_BIO_CODEPOINTS) {
    return `Bio must be at most ${MAX_BIO_CODEPOINTS} characters (currently ${codepoints}).`;
  }
  if (bio.includes('\0')) {
    return 'Bio must not contain null bytes.';
  }
  return null;
}

/**
 * Validates the avatar URL input.
 * Returns an error message if invalid, or null if valid.
 * Empty string is allowed (clears the avatar).
 */
function validateAvatarUrl(url: string): string | null {
  if (url.length === 0) {
    return null; // Empty clears the avatar
  }
  if (url.length > MAX_AVATAR_URL_LENGTH) {
    return `Avatar URL must be at most ${MAX_AVATAR_URL_LENGTH} characters.`;
  }
  if (!ABSOLUTE_URL_PATTERN.test(url)) {
    return 'Avatar URL must be a valid absolute URL (starting with http:// or https://).';
  }
  return null;
}

/**
 * Profile page for viewing and updating the current user's bio and avatar.
 * Provides a form with validation and calls the updateProfile mutation.
 *
 * Validates: Requirements 3.6, 3.8
 */
export function ProfilePage() {
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [bioError, setBioError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Get current user ID from JWT
  const currentUserId = (() => {
    const token = getToken();
    if (!token) return null;
    const payload = decodeTokenPayload(token);
    return payload && typeof payload['sub'] === 'string' ? (payload['sub'] as string) : null;
  })();

  // Load current profile data
  const { data: profileData, loading: profileLoading } = useQuery<UserByIdData, UserByIdVariables>(
    USER_BY_ID_QUERY,
    {
      variables: { id: currentUserId ?? '' },
      skip: !currentUserId,
      fetchPolicy: 'network-only',
    },
  );

  // Populate form fields when profile data loads
  useEffect(() => {
    if (profileData?.userById) {
      setBio(profileData.userById.bio ?? '');
      setAvatarUrl(profileData.userById.avatarUrl ?? '');
    }
  }, [profileData]);

  const [updateProfile, { loading: updating, error: mutationError }] = useMutation<
    UpdateProfileData,
    UpdateProfileVariables
  >(UPDATE_PROFILE_MUTATION);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setSuccessMessage(null);

      // Validate fields
      const bioValidation = validateBio(bio);
      const avatarValidation = validateAvatarUrl(avatarUrl);

      setBioError(bioValidation);
      setAvatarError(avatarValidation);

      if (bioValidation || avatarValidation) {
        return;
      }

      // Build variables — only include fields that changed
      const currentBio = profileData?.userById?.bio ?? '';
      const currentAvatar = profileData?.userById?.avatarUrl ?? '';

      const hasBioChanged = bio !== currentBio;
      const hasAvatarChanged = avatarUrl !== currentAvatar;

      // If nothing changed, show a message
      if (!hasBioChanged && !hasAvatarChanged) {
        setSuccessMessage('No changes to save.');
        return;
      }

      const mutationVars: UpdateProfileVariables = {
        input: {
          ...(hasBioChanged ? { bio } : {}),
          ...(hasAvatarChanged ? { avatarUrl: avatarUrl.length === 0 ? '' : avatarUrl } : {}),
        },
      };

      try {
        await updateProfile({ variables: mutationVars });
        setSuccessMessage('Profile updated successfully!');
      } catch {
        // Mutation error is handled via useMutation's error state
      }
    },
    [bio, avatarUrl, profileData, updateProfile],
  );

  const handleBioChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setBio(e.target.value);
    setBioError(null);
    setSuccessMessage(null);
  }, []);

  const handleAvatarUrlChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setAvatarUrl(e.target.value);
    setAvatarError(null);
    setSuccessMessage(null);
  }, []);

  if (profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <p className="text-gray-500 dark:text-gray-400">Loading profile...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8 px-4">
      <div className="max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Edit Profile
          </h1>
          <Link
            to="/chat"
            className="text-sm text-blue-600 dark:text-blue-400 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
          >
            ← Back to Chat
          </Link>
        </div>

        {/* Avatar preview */}
        <div className="mb-6 flex items-center gap-4">
          {avatarUrl && ABSOLUTE_URL_PATTERN.test(avatarUrl) ? (
            <img
              src={avatarUrl}
              alt="Avatar preview"
              className="w-16 h-16 rounded-full object-cover border-2 border-gray-200 dark:border-gray-600"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
              <span className="text-2xl text-gray-400 dark:text-gray-500">
                {profileData?.userById?.username?.charAt(0).toUpperCase() ?? '?'}
              </span>
            </div>
          )}
          <div>
            <p className="text-lg font-medium text-gray-900 dark:text-gray-100">
              {profileData?.userById?.username ?? 'Unknown'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* Bio field */}
          <div>
            <label
              htmlFor="profile-bio"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              Bio
            </label>
            <textarea
              id="profile-bio"
              value={bio}
              onChange={handleBioChange}
              rows={4}
              placeholder="Tell others about yourself..."
              className={`w-full px-3 py-2 border rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-vertical ${
                bioError
                  ? 'border-red-500 dark:border-red-400'
                  : 'border-gray-300 dark:border-gray-600'
              }`}
              aria-invalid={!!bioError}
              aria-describedby={bioError ? 'bio-error' : 'bio-hint'}
              disabled={updating}
            />
            <p id="bio-hint" className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {[...bio].length} / {MAX_BIO_CODEPOINTS} characters
            </p>
            {bioError && (
              <p
                id="bio-error"
                className="mt-1 text-sm text-red-600 dark:text-red-400"
                role="alert"
              >
                {bioError}
              </p>
            )}
          </div>

          {/* Avatar URL field */}
          <div>
            <label
              htmlFor="profile-avatar-url"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              Avatar URL
            </label>
            <input
              id="profile-avatar-url"
              type="url"
              value={avatarUrl}
              onChange={handleAvatarUrlChange}
              placeholder="https://example.com/avatar.png"
              className={`w-full px-3 py-2 border rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                avatarError
                  ? 'border-red-500 dark:border-red-400'
                  : 'border-gray-300 dark:border-gray-600'
              }`}
              aria-invalid={!!avatarError}
              aria-describedby={avatarError ? 'avatar-error' : 'avatar-hint'}
              disabled={updating}
            />
            <p id="avatar-hint" className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Must be a valid absolute URL. Leave empty to clear avatar.
            </p>
            {avatarError && (
              <p
                id="avatar-error"
                className="mt-1 text-sm text-red-600 dark:text-red-400"
                role="alert"
              >
                {avatarError}
              </p>
            )}
          </div>

          {/* Mutation error */}
          {mutationError && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {mutationError.message}
            </p>
          )}

          {/* Success message */}
          {successMessage && (
            <p className="text-sm text-green-600 dark:text-green-400" role="status">
              {successMessage}
            </p>
          )}

          {/* Submit button */}
          <button
            type="submit"
            disabled={updating}
            className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {updating ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        {/* Change Password Section */}
        <ChangePasswordSection />
      </div>
    </div>
  );
}

/** Minimum password length */
const MIN_PASSWORD_LENGTH = 8;

/** Maximum password length (bcrypt limit) */
const MAX_PASSWORD_LENGTH = 72;

/**
 * Validates a new password.
 * Returns an error message if invalid, or null if valid.
 */
function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

/**
 * Change password section displayed on the profile page.
 * Requires current password and new password (8–72 chars).
 * Calls the changePassword mutation on the User Service.
 *
 * Validates: Requirements 13.12, 13.13, 13.14, 13.15
 */
function ChangePasswordSection() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPasswordError, setCurrentPasswordError] = useState<string | null>(null);
  const [newPasswordError, setNewPasswordError] = useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const [changePassword, { loading: changingPassword, error: changePasswordMutationError }] =
    useMutation<ChangePasswordData, ChangePasswordVariables>(CHANGE_PASSWORD_MUTATION);

  const handlePasswordSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setPasswordSuccess(null);
      setCurrentPasswordError(null);
      setNewPasswordError(null);
      setConfirmPasswordError(null);

      // Validate current password is not empty
      if (currentPassword.length === 0) {
        setCurrentPasswordError('Current password is required.');
        return;
      }

      // Validate new password
      const newPwError = validatePassword(newPassword);
      if (newPwError) {
        setNewPasswordError(newPwError);
        return;
      }

      // Confirm passwords match
      if (newPassword !== confirmPassword) {
        setConfirmPasswordError('Passwords do not match.');
        return;
      }

      // Check new password differs from current
      if (newPassword === currentPassword) {
        setNewPasswordError('New password must be different from current password.');
        return;
      }

      try {
        await changePassword({
          variables: { currentPassword, newPassword },
        });
        setPasswordSuccess('Password changed successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } catch {
        // Mutation error is handled via useMutation's error state
      }
    },
    [currentPassword, newPassword, confirmPassword, changePassword],
  );

  return (
    <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-700">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
        Change Password
      </h2>

      <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
        {/* Current password */}
        <div>
          <label
            htmlFor="current-password"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
          >
            Current Password
          </label>
          <input
            id="current-password"
            type="password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              setCurrentPasswordError(null);
              setPasswordSuccess(null);
            }}
            className={`w-full px-3 py-2 border rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              currentPasswordError
                ? 'border-red-500 dark:border-red-400'
                : 'border-gray-300 dark:border-gray-600'
            }`}
            aria-invalid={!!currentPasswordError}
            aria-describedby={currentPasswordError ? 'current-pw-error' : undefined}
            disabled={changingPassword}
            autoComplete="current-password"
          />
          {currentPasswordError && (
            <p id="current-pw-error" className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
              {currentPasswordError}
            </p>
          )}
        </div>

        {/* New password */}
        <div>
          <label
            htmlFor="new-password"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
          >
            New Password
          </label>
          <input
            id="new-password"
            type="password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              setNewPasswordError(null);
              setPasswordSuccess(null);
            }}
            placeholder="8–72 characters"
            className={`w-full px-3 py-2 border rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              newPasswordError
                ? 'border-red-500 dark:border-red-400'
                : 'border-gray-300 dark:border-gray-600'
            }`}
            aria-invalid={!!newPasswordError}
            aria-describedby={newPasswordError ? 'new-pw-error' : 'new-pw-hint'}
            disabled={changingPassword}
            autoComplete="new-password"
          />
          <p id="new-pw-hint" className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Must be between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH} characters.
          </p>
          {newPasswordError && (
            <p id="new-pw-error" className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
              {newPasswordError}
            </p>
          )}
        </div>

        {/* Confirm new password */}
        <div>
          <label
            htmlFor="confirm-password"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
          >
            Confirm New Password
          </label>
          <input
            id="confirm-password"
            type="password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setConfirmPasswordError(null);
              setPasswordSuccess(null);
            }}
            className={`w-full px-3 py-2 border rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              confirmPasswordError
                ? 'border-red-500 dark:border-red-400'
                : 'border-gray-300 dark:border-gray-600'
            }`}
            aria-invalid={!!confirmPasswordError}
            aria-describedby={confirmPasswordError ? 'confirm-pw-error' : undefined}
            disabled={changingPassword}
            autoComplete="new-password"
          />
          {confirmPasswordError && (
            <p id="confirm-pw-error" className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
              {confirmPasswordError}
            </p>
          )}
        </div>

        {/* Mutation error */}
        {changePasswordMutationError && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {changePasswordMutationError.message}
          </p>
        )}

        {/* Success message */}
        {passwordSuccess && (
          <p className="text-sm text-green-600 dark:text-green-400" role="status">
            {passwordSuccess}
          </p>
        )}

        {/* Submit button */}
        <button
          type="submit"
          disabled={changingPassword}
          className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {changingPassword ? 'Changing...' : 'Change Password'}
        </button>
      </form>
    </div>
  );
}
