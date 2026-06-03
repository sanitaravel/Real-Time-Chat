// AI-generated: RoomList component displaying rooms with last message preview

import { useEffect, useRef } from 'react';
import { useQuery } from '@apollo/client';
import {
  MESSAGE_HISTORY_QUERY,
  MY_ROOMS_QUERY,
  type ChatMessage,
  type ChatRoom,
  type MessageHistoryData,
  type MessageHistoryVariables,
  type MyRoomsData,
} from '../graphql/chat';

/**
 * Props for the RoomList component.
 */
interface RoomListProps {
  /** ID of the currently selected room, or null if none selected */
  readonly selectedRoomId: string | null;
  /** Callback invoked when a room is selected */
  readonly onRoomSelect: (room: ChatRoom) => void;
  /** Callback invoked when the selected room is no longer in the list (user was removed) */
  readonly onSelectedRoomGone?: () => void;
  /** Optional map of roomId → last message, updated in real time via subscription */
  readonly lastMessages?: ReadonlyMap<string, ChatMessage>;
}

/**
 * Displays the list of chat rooms the authenticated user is a member of.
 * Shows last message preview (author: text... + time) under the room name.
 * Polls every 5 seconds to detect membership changes.
 *
 * Validates: Requirement 9.4
 */
export function RoomList({ selectedRoomId, onRoomSelect, onSelectedRoomGone, lastMessages }: RoomListProps) {
  const { data, loading, error } = useQuery<MyRoomsData>(MY_ROOMS_QUERY, {
    fetchPolicy: 'cache-and-network',
    pollInterval: 5000,
  });

  // When rooms data updates, check if the selected room is still in the list
  useEffect(() => {
    if (!data || !selectedRoomId) return;
    const stillExists = data.myRooms.some((r) => r.id === selectedRoomId);
    if (!stillExists && onSelectedRoomGone) {
      onSelectedRoomGone();
    }
  }, [data, selectedRoomId, onSelectedRoomGone]);

  if (loading && !data) {
    return (
      <nav className="flex flex-col flex-1 overflow-hidden" aria-label="Chat rooms">
        <p className="text-sm text-gray-400 dark:text-gray-500 text-center p-4">Loading rooms...</p>
      </nav>
    );
  }

  if (error) {
    return (
      <nav className="flex flex-col flex-1 overflow-hidden" aria-label="Chat rooms">
        <p className="text-sm text-red-600 dark:text-red-400 p-4" role="alert">
          Failed to load rooms: {error.message}
        </p>
      </nav>
    );
  }

  const rooms = data?.myRooms ?? [];

  if (rooms.length === 0) {
    return (
      <nav className="flex flex-col flex-1 overflow-hidden" aria-label="Chat rooms">
        <p className="text-sm text-gray-400 dark:text-gray-500 text-center p-4">
          No rooms yet. Create or join a room to get started.
        </p>
      </nav>
    );
  }

  return (
    <nav className="flex flex-col flex-1 overflow-hidden" aria-label="Chat rooms">
      <ul className="flex-1 overflow-y-auto">
        {rooms.map((room) => (
          <RoomItem
            key={room.id}
            room={room}
            isSelected={selectedRoomId === room.id}
            onSelect={onRoomSelect}
            lastMessage={lastMessages?.get(room.id)}
          />
        ))}
      </ul>
    </nav>
  );
}

// ── Room Item ────────────────────────────────────────────────────────────────

function RoomItem({
  room,
  isSelected,
  onSelect,
  lastMessage: lastMessageProp,
}: {
  room: ChatRoom;
  isSelected: boolean;
  onSelect: (room: ChatRoom) => void;
  lastMessage?: ChatMessage;
}) {
  // Fetch the latest message for this room (limit: 100, take last)
  const { data } = useQuery<MessageHistoryData, MessageHistoryVariables>(
    MESSAGE_HISTORY_QUERY,
    {
      variables: { roomId: room.id, limit: 100 },
      fetchPolicy: 'cache-first',
    },
  );

  // Use subscription-provided last message if available, otherwise take from history
  const historyMessages = data?.messageHistory ?? [];
  const lastFromHistory = historyMessages.length > 0 ? historyMessages[historyMessages.length - 1] : undefined;
  const lastMessage = lastMessageProp ?? lastFromHistory;

  return (
    <li>
      <button
        className={`w-full text-left px-3 py-2.5 min-h-[56px] focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          isSelected
            ? 'bg-blue-100 dark:bg-blue-900 text-blue-900 dark:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-900'
            : 'hover:bg-gray-200 dark:hover:bg-gray-700'
        }`}
        onClick={() => onSelect(room)}
        aria-current={isSelected ? 'true' : undefined}
        type="button"
      >
        <div className="flex items-center gap-2.5">
          {room.avatarUrl ? (
            <img
              src={room.avatarUrl}
              alt=""
              className="w-9 h-9 rounded-full object-cover flex-shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center flex-shrink-0">
              <span className="text-xs font-medium text-gray-500 dark:text-gray-300">
                {room.name.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-sm text-gray-900 dark:text-gray-100 truncate">{room.name}</span>
              {lastMessage && (
                <span className="text-[10px] text-gray-400 dark:text-gray-500 flex-shrink-0">
                  {formatMessageTime(lastMessage.createdAt)}
                </span>
              )}
            </div>
            {lastMessage ? (
              <span className="block text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                <span className="font-medium">{lastMessage.senderName.split(' ')[0]}:</span>{' '}
                {lastMessage.text}
              </span>
            ) : (
              <span className="block text-xs text-gray-400 dark:text-gray-500 italic mt-0.5">No messages yet</span>
            )}
          </div>
        </div>
      </button>
    </li>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatMessageTime(createdAt: string): string {
  const date = new Date(createdAt);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) {
    return 'Yesterday';
  }

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
