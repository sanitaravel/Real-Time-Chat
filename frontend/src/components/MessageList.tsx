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
      <div className="flex-1 flex items-center justify-center overflow-y-auto p-4" role="log" aria-label="Messages">
        <p className="text-gray-400 dark:text-gray-500">Loading messages...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 overflow-y-auto p-4" role="log" aria-label="Messages">
        <p className="text-red-600 dark:text-red-400" role="alert">
          Failed to load messages: {error.message}
        </p>
      </div>
    );
  }

  if (allMessages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center overflow-y-auto p-4" role="log" aria-label="Messages">
        <p className="text-gray-400 dark:text-gray-500">
          No messages yet. Send the first message!
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-4" role="log" aria-label="Messages">
      <ul>
        {allMessages.map((message) => (
          <li key={message.id} className="mb-2">
            <span className="font-semibold text-gray-900 dark:text-gray-100 mr-2">{message.senderId}</span>
            <span className="text-gray-800 dark:text-gray-200">{message.text}</span>
            <time className="text-xs text-gray-400 dark:text-gray-500 ml-2" dateTime={message.createdAt}>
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
