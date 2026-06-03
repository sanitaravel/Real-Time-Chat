// AI-generated: Sidebar profile section showing current user avatar and username with logout

import { useQuery } from '@apollo/client';
import { useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearToken, getToken, decodeTokenPayload } from '../lib/auth';
import {
  USER_BY_ID_QUERY,
  type UserByIdData,
  type UserByIdVariables,
} from '../graphql/user';

/** Pattern for validating absolute URLs */
const ABSOLUTE_URL_PATTERN = /^https?:\/\/.+/i;

/**
 * Sidebar section that displays the current user's avatar and username.
 * Clicking the avatar/username navigates to the profile edit page.
 * Includes a logout button that clears the session and redirects to login.
 * Positioned below the Create Room button in the chat sidebar.
 */
export function UserProfileSection() {
  const navigate = useNavigate();

  const currentUserId = (() => {
    const token = getToken();
    if (!token) return null;
    const payload = decodeTokenPayload(token);
    return payload && typeof payload['sub'] === 'string' ? (payload['sub'] as string) : null;
  })();

  const { data, loading } = useQuery<UserByIdData, UserByIdVariables>(
    USER_BY_ID_QUERY,
    {
      variables: { id: currentUserId ?? '' },
      skip: !currentUserId,
    },
  );

  const user = data?.userById;

  const handleLogout = useCallback(() => {
    clearToken();
    navigate('/login', { replace: true });
  }, [navigate]);

  if (loading || !user) {
    return (
      <div className="p-3 border-t border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-3 animate-pulse">
          <div className="w-9 h-9 rounded-full bg-gray-200 dark:bg-gray-600" />
          <div className="h-4 w-20 rounded bg-gray-200 dark:bg-gray-600" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 border-t border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-2">
        <Link
          to="/profile"
          className="flex items-center gap-3 rounded-md p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors flex-1 min-w-0"
          aria-label="Edit profile"
        >
          {user.avatarUrl && ABSOLUTE_URL_PATTERN.test(user.avatarUrl) ? (
            <img
              src={user.avatarUrl}
              alt=""
              className="w-9 h-9 rounded-full object-cover border border-gray-200 dark:border-gray-600 flex-shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center flex-shrink-0">
              <span className="text-sm font-medium text-blue-700 dark:text-blue-300">
                {user.username.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
          <span className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
            {user.username}
          </span>
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex-shrink-0 p-1.5 text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500 transition-colors"
          aria-label="Log out"
          title="Log out"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5" aria-hidden="true">
            <path fillRule="evenodd" d="M3 4.25A2.25 2.25 0 0 1 5.25 2h5.5A2.25 2.25 0 0 1 13 4.25v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 0-.75-.75h-5.5a.75.75 0 0 0-.75.75v11.5c0 .414.336.75.75.75h5.5a.75.75 0 0 0 .75-.75v-2a.75.75 0 0 1 1.5 0v2A2.25 2.25 0 0 1 10.75 18h-5.5A2.25 2.25 0 0 1 3 15.75V4.25Z" clipRule="evenodd" />
            <path fillRule="evenodd" d="M19 10a.75.75 0 0 0-.75-.75H8.704l1.048-.943a.75.75 0 1 0-1.004-1.114l-2.5 2.25a.75.75 0 0 0 0 1.114l2.5 2.25a.75.75 0 1 0 1.004-1.114l-1.048-.943h9.546A.75.75 0 0 0 19 10Z" clipRule="evenodd" />
          </svg>
        </button>
      </div>
    </div>
  );
}
