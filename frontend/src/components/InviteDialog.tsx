// AI-generated: InviteDialog component for inviting users to a chat room

import { useLazyQuery, useMutation } from '@apollo/client';
import { useCallback, useRef, useState } from 'react';
import {
  INVITE_USER_MUTATION,
  USER_BY_USERNAME_QUERY,
  type InviteUserData,
  type InviteUserVariables,
  type UserByUsernameData,
  type UserByUsernameVariables,
} from '../graphql/user';

/** UUID v4 pattern for detecting whether input is a user ID */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Props for the InviteDialog component.
 */
interface InviteDialogProps {
  /** The ID of the room to invite the user to */
  readonly roomId: string;
}

/**
 * Dialog for inviting another user to the current chat room.
 * Accepts a username or user ID. If a non-UUID string is entered,
 * looks up the user via userByUsername query first.
 * Displays not-found errors and mutation errors inline.
 *
 * Validates: Requirement 9.8
 */
export function InviteDialog({ roomId }: InviteDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [lookupUser] = useLazyQuery<UserByUsernameData, UserByUsernameVariables>(
    USER_BY_USERNAME_QUERY,
    { fetchPolicy: 'network-only' },
  );

  const [inviteUser] = useMutation<InviteUserData, InviteUserVariables>(
    INVITE_USER_MUTATION,
  );

  const openDialog = useCallback(() => {
    setIsOpen(true);
    setInput('');
    setErrorMessage(null);
    setSuccessMessage(null);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  }, []);

  const closeDialog = useCallback(() => {
    setIsOpen(false);
    setInput('');
    setErrorMessage(null);
    setSuccessMessage(null);
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      const trimmed = input.trim();
      if (trimmed.length === 0) {
        setErrorMessage('Please enter a username or user ID.');
        return;
      }

      setErrorMessage(null);
      setSuccessMessage(null);
      setIsProcessing(true);

      try {
        let userId: string;

        if (UUID_PATTERN.test(trimmed)) {
          // Input looks like a UUID — use it directly as the user ID
          userId = trimmed;
        } else {
          // Input is a username — look up the user first
          const { data, error } = await lookupUser({
            variables: { username: trimmed },
          });

          if (error) {
            setErrorMessage(error.message);
            setIsProcessing(false);
            return;
          }

          if (!data?.userByUsername) {
            setErrorMessage(`User "${trimmed}" not found.`);
            setIsProcessing(false);
            return;
          }

          userId = data.userByUsername.id;
        }

        // Perform the invite mutation
        await inviteUser({ variables: { roomId, userId } });
        setSuccessMessage('User invited successfully!');
        setInput('');
      } catch (err: unknown) {
        if (err instanceof Error) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage('An unexpected error occurred.');
        }
      } finally {
        setIsProcessing(false);
      }
    },
    [input, roomId, lookupUser, inviteUser],
  );

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
    setErrorMessage(null);
    setSuccessMessage(null);
  }, []);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) {
        closeDialog();
      }
    },
    [closeDialog],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeDialog();
      }
    },
    [closeDialog],
  );

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="px-3 py-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        aria-label="Invite user to room"
      >
        + Invite
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onClick={handleBackdropClick}
          onKeyDown={handleKeyDown}
          role="presentation"
        >
          <dialog
            open
            className="relative w-full max-w-md p-6 rounded-lg bg-white dark:bg-gray-800 shadow-xl"
            aria-labelledby="invite-dialog-title"
            aria-modal="true"
          >
            <h2
              id="invite-dialog-title"
              className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4"
            >
              Invite User to Room
            </h2>

            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-4">
                <label
                  htmlFor="invite-user-input"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Username or User ID
                </label>
                <input
                  ref={inputRef}
                  id="invite-user-input"
                  type="text"
                  value={input}
                  onChange={handleInputChange}
                  placeholder="Enter username or user ID"
                  className={`w-full px-3 py-2 border rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    errorMessage
                      ? 'border-red-500 dark:border-red-400'
                      : 'border-gray-300 dark:border-gray-600'
                  }`}
                  aria-invalid={!!errorMessage}
                  aria-describedby={
                    errorMessage ? 'invite-error' : successMessage ? 'invite-success' : undefined
                  }
                  disabled={isProcessing}
                />
                {errorMessage && (
                  <p
                    id="invite-error"
                    className="mt-1 text-sm text-red-600 dark:text-red-400"
                    role="alert"
                  >
                    {errorMessage}
                  </p>
                )}
                {successMessage && (
                  <p
                    id="invite-success"
                    className="mt-1 text-sm text-green-600 dark:text-green-400"
                    role="status"
                  >
                    {successMessage}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeDialog}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-400"
                  disabled={isProcessing}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {isProcessing ? 'Inviting...' : 'Invite'}
                </button>
              </div>
            </form>
          </dialog>
        </div>
      )}
    </>
  );
}
