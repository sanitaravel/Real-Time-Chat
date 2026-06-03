// AI-generated: Main chat page with room list, message pane, and subscription management

import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageList } from '../components/MessageList';
import { RoomList } from '../components/RoomList';
import { SubscriptionErrorBanner } from '../components/SubscriptionErrorBanner';
import type { ChatMessage, ChatRoom } from '../graphql/chat';
import { useSubscriptionManager } from '../hooks/useSubscriptionManager';

/**
 * Main chat page component.
 * Displays room list on the left, message pane on the right.
 * Opens a single subscription at mount that covers all rooms.
 * On room select, loads the 50 most recent messages via messageHistory query.
 *
 * Validates: Requirements 9.4, 9.5
 */
export function ChatPage() {
  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
  const { hasError, errorMessage, subscribe } = useSubscriptionManager();
  const liveMessagesRef = useRef<ChatMessage[]>([]);

  // Keep ref in sync with state for use in the subscription handler
  useEffect(() => {
    liveMessagesRef.current = liveMessages;
  }, [liveMessages]);

  // Subscribe to incoming messages from the subscription manager
  useEffect(() => {
    const unsubscribe = subscribe((message: ChatMessage) => {
      setLiveMessages((prev) => [...prev, message]);
    });
    return unsubscribe;
  }, [subscribe]);

  const handleRoomSelect = useCallback((room: ChatRoom) => {
    setSelectedRoom(room);
    // Clear live messages when switching rooms to avoid stale messages
    // They will be repopulated from the subscription as new ones arrive
    setLiveMessages([]);
  }, []);

  return (
    <div className="flex flex-col h-screen bg-white dark:bg-gray-900">
      {hasError && errorMessage && (
        <SubscriptionErrorBanner message={errorMessage} />
      )}
      <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
        <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-gray-200 dark:border-gray-700 flex flex-col bg-gray-50 dark:bg-gray-800">
          <h2 className="p-4 text-lg font-semibold text-gray-900 dark:text-gray-100">Rooms</h2>
          <RoomList
            selectedRoomId={selectedRoom?.id ?? null}
            onRoomSelect={handleRoomSelect}
          />
        </aside>
        <main className="flex-1 flex flex-col overflow-hidden">
          {selectedRoom ? (
            <>
              <header className="p-4 border-b border-gray-200 dark:border-gray-700">
                <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{selectedRoom.name}</h1>
                {selectedRoom.description && (
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {selectedRoom.description}
                  </p>
                )}
              </header>
              <MessageList
                roomId={selectedRoom.id}
                liveMessages={liveMessages}
              />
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
