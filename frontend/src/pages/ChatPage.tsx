// AI-generated: Main chat page with room list, message pane, send bar, and subscription management

import { useCallback, useEffect, useState } from 'react';
import { CreateRoomDialog } from '../components/CreateRoomDialog';
import { MessagePane } from '../components/MessagePane';
import { RoomDetailsDialog } from '../components/RoomDetailsDialog';
import { RoomList } from '../components/RoomList';
import { SendBar } from '../components/SendBar';
import { SubscriptionErrorBanner } from '../components/SubscriptionErrorBanner';
import { UserProfileSection } from '../components/UserProfileSection';
import type { ChatMessage, ChatRoom } from '../graphql/chat';
import { useSubscriptionManager } from '../hooks/useSubscriptionManager';

/**
 * Main chat page component.
 * Displays room list on the left, message pane and send bar on the right.
 * Opens a single subscription at mount that covers all rooms.
 * On room select, loads the 50 most recent messages via messageHistory query.
 * Tracks the last message per room for the room list preview.
 *
 * Validates: Requirements 9.4, 9.5, 9.6, 9.7
 */
export function ChatPage() {
  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  const [lastMessages, setLastMessages] = useState<Map<string, ChatMessage>>(new Map());
  const { hasError, errorMessage, isReconnecting, subscribe } = useSubscriptionManager();

  const handleRoomSelect = useCallback((room: ChatRoom) => {
    setSelectedRoom(room);
  }, []);

  const handleSelectedRoomGone = useCallback(() => {
    setSelectedRoom(null);
  }, []);

  // Track last messages from the subscription
  useEffect(() => {
    const unsubscribe = subscribe((message) => {
      setLastMessages((prev) => {
        const next = new Map(prev);
        next.set(message.roomId, message);
        return next;
      });
    });
    return unsubscribe;
  }, [subscribe]);

  return (
    <div className="flex flex-col h-screen bg-white dark:bg-gray-900">
      {isReconnecting && (
        <SubscriptionErrorBanner isReconnecting />
      )}
      {hasError && errorMessage && !isReconnecting && (
        <SubscriptionErrorBanner message={errorMessage} />
      )}
      <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
        <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-gray-200 dark:border-gray-700 flex flex-col bg-gray-50 dark:bg-gray-800">
          <div className="flex items-center justify-between p-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Rooms</h2>
          </div>
          <RoomList
            selectedRoomId={selectedRoom?.id ?? null}
            onRoomSelect={handleRoomSelect}
            onSelectedRoomGone={handleSelectedRoomGone}
            lastMessages={lastMessages}
          />
          <div className="p-2 border-t border-gray-200 dark:border-gray-700">
            <CreateRoomDialog onRoomCreated={handleRoomSelect} />
          </div>
          <UserProfileSection />
        </aside>
        <main className="flex-1 flex flex-col overflow-hidden">
          {selectedRoom ? (
            <>
              <header className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedRoom.avatarUrl ? (
                    <img
                      src={selectedRoom.avatarUrl}
                      alt=""
                      className="w-10 h-10 rounded-full object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center flex-shrink-0">
                      <span className="text-sm font-medium text-gray-500 dark:text-gray-300">
                        {selectedRoom.name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100 truncate">{selectedRoom.name}</h1>
                    {selectedRoom.description && (
                      <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
                        {selectedRoom.description}
                      </p>
                    )}
                  </div>
                </div>
                <RoomDetailsDialog room={selectedRoom} />
              </header>
              <MessagePane
                roomId={selectedRoom.id}
                subscribe={subscribe}
              />
              <SendBar roomId={selectedRoom.id} />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-400 dark:text-gray-500">
              <p>Select a room to start chatting</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
