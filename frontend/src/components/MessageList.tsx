// AI-generated: MessageList component that loads and displays messages for a selected room

import { useEffect, useRef, useState } from 'react';
import { useLazyQuery } from '@apollo/client';
import {
  MESSAGE_HISTORY_QUERY,
  type ChatMessage,
  type MessageHistoryData,
  type MessageHistoryVariables,
} from '../graphql/chat';

/** Number of messages to load on room select */
const MESSAGE_LOAD_LIMIT = 50;

/**
 * Props for the MessageList component.
 */
interface MessageListProps {
  /** ID of the currently selected room */
  readonly roomId: string;
  /** Messages received via the real-time subscription for this room */
  readonly liveMessages: ChatMessage[];
}

/**
 * Loads the 50 most recent messages via messageHistory query when a room is
 * selected, and merges them with live subscription messages in sequence order.
 *
 * Validates: Requirement 9.5 (load most recent 50 messages on room select)
 */
export function MessageList({ roomId, liveMessages }: MessageListProps) {
  const [historyMessages, setHistoryMessages] = useState<ChatMessage[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [loadHistory, { loading, error }] = useLazyQuery<
    MessageHistoryData,
    MessageHistoryVariables
  >(MESSAGE_HISTORY_QUERY, {
    fetchPolicy: 'network-only',
    onCompleted: (data) => {
      setHistoryMessages(data.messageHistory);
    },
  });

  // Load messages when the room changes
  useEffect(() => {
    setHistoryMessages([]);
    loadHistory({ variables: { roomId, limit: MESSAGE_LOAD_LIMIT } });
  }, [roomId, loadHistory]);

  // Merge history and live messages, deduplicate by ID, sort by sequence number
  const allMessages = mergeMessages(historyMessages, liveMessages, roomId);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [allMessages.length]);

  if (loading && historyMessages.length === 0) {
    return (
      <div className="message-list" role="log" aria-label="Messages">
        <p className="message-list__loading">Loading messages...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="message-list" role="log" aria-label="Messages">
        <p className="message-list__error" role="alert">
          Failed to load messages: {error.message}
        </p>
      </div>
    );
  }

  if (allMessages.length === 0) {
    return (
      <div className="message-list" role="log" aria-label="Messages">
        <p className="message-list__empty">
          No messages yet. Send the first message!
        </p>
      </div>
    );
  }

  return (
    <div className="message-list" role="log" aria-label="Messages">
      <ul className="message-list__items">
        {allMessages.map((message) => (
          <li key={message.id} className="message-list__item">
            <span className="message-list__sender">{message.senderId}</span>
            <span className="message-list__text">{message.text}</span>
            <time className="message-list__time" dateTime={message.createdAt}>
              {formatTime(message.createdAt)}
            </time>
          </li>
        ))}
      </ul>
      <div ref={messagesEndRef} />
    </div>
  );
}

/**
 * Merges history and live messages, deduplicates by ID, filters by room,
 * and sorts by sequence number in ascending order.
 */
function mergeMessages(
  history: ChatMessage[],
  live: ChatMessage[],
  roomId: string,
): ChatMessage[] {
  const messageMap = new Map<string, ChatMessage>();

  for (const msg of history) {
    messageMap.set(msg.id, msg);
  }

  // Live messages for this room only
  for (const msg of live) {
    if (msg.roomId === roomId) {
      messageMap.set(msg.id, msg);
    }
  }

  return Array.from(messageMap.values()).sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );
}

/**
 * Formats an ISO timestamp into a short time string.
 */
function formatTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
