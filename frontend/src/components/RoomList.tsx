// AI-generated: RoomList component displaying rooms the authenticated user is a member of

import { useQuery } from '@apollo/client';
import { MY_ROOMS_QUERY, type ChatRoom, type MyRoomsData } from '../graphql/chat';

/**
 * Props for the RoomList component.
 */
interface RoomListProps {
  /** ID of the currently selected room, or null if none selected */
  readonly selectedRoomId: string | null;
  /** Callback invoked when a room is selected */
  readonly onRoomSelect: (room: ChatRoom) => void;
}

/**
 * Displays the list of chat rooms the authenticated user is a member of.
 * Highlights the currently selected room and invokes onRoomSelect on click.
 *
 * Validates: Requirement 9.4
 */
export function RoomList({ selectedRoomId, onRoomSelect }: RoomListProps) {
  const { data, loading, error } = useQuery<MyRoomsData>(MY_ROOMS_QUERY, {
    fetchPolicy: 'cache-and-network',
  });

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
          <li key={room.id}>
            <button
              className={`w-full text-left px-3 py-2 rounded-md min-h-[44px] focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                selectedRoomId === room.id
                  ? 'bg-blue-100 dark:bg-blue-900 text-blue-900 dark:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-900'
                  : 'hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
              onClick={() => onRoomSelect(room)}
              aria-current={selectedRoomId === room.id ? 'true' : undefined}
              type="button"
            >
              <span className="block font-medium text-gray-900 dark:text-gray-100">{room.name}</span>
              {room.description && (
                <span className="block text-xs text-gray-500 dark:text-gray-400">{room.description}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
