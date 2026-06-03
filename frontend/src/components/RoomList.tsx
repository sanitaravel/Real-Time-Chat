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
      <nav className="room-list" aria-label="Chat rooms">
        <p className="room-list__loading">Loading rooms...</p>
      </nav>
    );
  }

  if (error) {
    return (
      <nav className="room-list" aria-label="Chat rooms">
        <p className="room-list__error" role="alert">
          Failed to load rooms: {error.message}
        </p>
      </nav>
    );
  }

  const rooms = data?.myRooms ?? [];

  if (rooms.length === 0) {
    return (
      <nav className="room-list" aria-label="Chat rooms">
        <p className="room-list__empty">
          No rooms yet. Create or join a room to get started.
        </p>
      </nav>
    );
  }

  return (
    <nav className="room-list" aria-label="Chat rooms">
      <ul className="room-list__items">
        {rooms.map((room) => (
          <li key={room.id} className="room-list__item">
            <button
              className={`room-list__button ${
                selectedRoomId === room.id ? 'room-list__button--active' : ''
              }`}
              onClick={() => onRoomSelect(room)}
              aria-current={selectedRoomId === room.id ? 'true' : undefined}
              type="button"
            >
              <span className="room-list__name">{room.name}</span>
              {room.description && (
                <span className="room-list__description">{room.description}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
