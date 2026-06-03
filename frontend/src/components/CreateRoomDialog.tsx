// AI-generated: CreateRoomDialog component with validation and createRoom mutation

import { useMutation } from '@apollo/client';
import { useCallback, useRef, useState } from 'react';
import {
  CREATE_ROOM_MUTATION,
  MY_ROOMS_QUERY,
  type ChatRoom,
  type CreateRoomData,
  type CreateRoomVariables,
} from '../graphql/chat';

/**
 * Props for the CreateRoomDialog component.
 */
interface CreateRoomDialogProps {
  /** Callback invoked when a new room is created, to auto-select it */
  readonly onRoomCreated: (room: ChatRoom) => void;
}

/**
 * Validates the room name input.
 * Returns an error message if invalid, or null if valid.
 */
function validateRoomName(name: string): string | null {
  if (name.length === 0) {
    return 'Room name is required.';
  }
  if (name.trim().length === 0) {
    return 'Room name cannot be whitespace only.';
  }
  if (name.length > 100) {
    return 'Room name must be at most 100 characters.';
  }
  return null;
}

/**
 * Dialog/modal for creating a new chat room.
 * Validates room name (1–100 chars, non-empty, not whitespace-only).
 * Submits via createRoom mutation and auto-selects the new room on success.
 *
 * Validates: Requirements 4.1, 4.2, 4.3
 */
export function CreateRoomDialog({ onRoomCreated }: CreateRoomDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [createRoom, { loading, error: mutationError }] = useMutation<CreateRoomData, CreateRoomVariables>(
    CREATE_ROOM_MUTATION,
    {
      refetchQueries: [{ query: MY_ROOMS_QUERY }],
      awaitRefetchQueries: true,
    },
  );

  const openDialog = useCallback(() => {
    setIsOpen(true);
    setRoomName('');
    setValidationError(null);
    // Focus input after the dialog renders
    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  }, []);

  const closeDialog = useCallback(() => {
    setIsOpen(false);
    setRoomName('');
    setValidationError(null);
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      const error = validateRoomName(roomName);
      if (error) {
        setValidationError(error);
        return;
      }

      setValidationError(null);

      try {
        const result = await createRoom({ variables: { input: { name: roomName } } });
        if (result.data?.createRoom) {
          onRoomCreated(result.data.createRoom);
          closeDialog();
        }
      } catch {
        // Mutation error is handled via the `error` state from useMutation
      }
    },
    [roomName, createRoom, onRoomCreated, closeDialog],
  );

  const handleNameChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setRoomName(e.target.value);
    // Clear validation error as user types
    setValidationError(null);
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
        className="w-full px-3 py-2 text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-gray-700 rounded-md min-h-[44px] focus:outline-none focus:ring-2 focus:ring-blue-500"
        aria-label="Create room"
      >
        + Create Room
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onClick={handleBackdropClick}
          onKeyDown={handleKeyDown}
          role="presentation"
        >
          <dialog
            ref={dialogRef}
            open
            className="relative w-full max-w-md p-6 rounded-lg bg-white dark:bg-gray-800 shadow-xl"
            aria-labelledby="create-room-title"
            aria-modal="true"
          >
            <h2
              id="create-room-title"
              className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4"
            >
              Create a New Room
            </h2>

            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-4">
                <label
                  htmlFor="room-name-input"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Room Name
                </label>
                <input
                  ref={inputRef}
                  id="room-name-input"
                  type="text"
                  value={roomName}
                  onChange={handleNameChange}
                  maxLength={100}
                  placeholder="Enter room name"
                  className={`w-full px-3 py-2 border rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    validationError || mutationError
                      ? 'border-red-500 dark:border-red-400'
                      : 'border-gray-300 dark:border-gray-600'
                  }`}
                  aria-invalid={!!(validationError || mutationError)}
                  aria-describedby={validationError || mutationError ? 'room-name-error' : undefined}
                  disabled={loading}
                />
                {validationError && (
                  <p
                    id="room-name-error"
                    className="mt-1 text-sm text-red-600 dark:text-red-400"
                    role="alert"
                  >
                    {validationError}
                  </p>
                )}
                {mutationError && !validationError && (
                  <p
                    id="room-name-error"
                    className="mt-1 text-sm text-red-600 dark:text-red-400"
                    role="alert"
                  >
                    {mutationError.message}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeDialog}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-400"
                  disabled={loading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {loading ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </dialog>
        </div>
      )}
    </>
  );
}
