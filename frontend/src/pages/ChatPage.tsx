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
    <div className="chat-page">
      {hasError && errorMessage && (
        <SubscriptionErrorBanner message={errorMessage} />
      )}
      <div className="chat-page__layout">
        <aside className="chat-page__sidebar">
          <h2 className="chat-page__sidebar-title">Rooms</h2>
          <RoomList
            selectedRoomId={selectedRoom?.id ?? null}
            onRoomSelect={handleRoomSelect}
          />
        </aside>
        <main className="chat-page__main">
          {selectedRoom ? (
            <>
              <header className="chat-page__header">
                <h1 className="chat-page__room-name">{selectedRoom.name}</h1>
                {selectedRoom.description && (
                  <p className="chat-page__room-description">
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
            <div className="chat-page__placeholder">
              <p>Select a room to start chatting</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
