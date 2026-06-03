// AI-generated: MessagePane component that displays messages and appends live subscription messages in sequence order

import { useCallback, useEffect, useRef, useState } from 'react';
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
 * Props for the MessagePane component.
 */
interface MessagePaneProps {
  /** ID of the currently selected room */
  readonly roomId: string;
  /** Subscribe to live messages from the subscription manager */
  readonly subscribe: (handler: (message: ChatMessage) => void) => () => void;
}

/**
 * Loads the 50 most recent messages via messageHistory query when a room is
 * selected, and appends incoming subscription messages in sequence number order
 * without requiring a page reload.
 *
 * Validates: Requirements 9.5, 9.6
 */
export function MessagePane({ roomId, subscribe }: MessagePaneProps) {
  const [historyMessages, setHistoryMessages] = useState<ChatMessage[]>([]);
  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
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
    setLiveMessages([]);
    loadHistory({ variables: { roomId, limit: MESSAGE_LOAD_LIMIT } });
  }, [roomId, loadHistory]);

  // Subscribe to live messages from the subscription manager
  const handleMessage = useCallback(
    (message: ChatMessage) => {
      if (message.roomId === roomId) {
        setLiveMessages((prev) => {
          // Avoid duplicates by checking if the message ID already exists
          if (prev.some((m) => m.id === message.id)) {
            return prev;
          }
          return [...prev, message];
        });
      }
    },
    [roomId],
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleMessage);
    return unsubscribe;
  }, [subscribe, handleMessage]);

  // Merge history and live messages, deduplicate by ID, sort by sequence number
  const allMessages = mergeMessages(historyMessages, liveMessages);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [allMessages.length]);

  if (loading && historyMessages.length === 0) {
    return (
      <div
        className="flex-1 flex items-center justify-center overflow-y-auto p-4"
        role="log"
        aria-label="Messages"
      >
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
      <div
        className="flex-1 flex items-center justify-center overflow-y-auto p-4"
        role="log"
        aria-label="Messages"
      >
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
            <span className="font-semibold text-gray-900 dark:text-gray-100 mr-2">
              {message.senderName}
            </span>
            <span className="text-gray-800 dark:text-gray-200">{message.text}</span>
            <time
              className="text-xs text-gray-400 dark:text-gray-500 ml-2"
              dateTime={message.createdAt}
            >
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
 * Merges history and live messages, deduplicates by ID,
 * and sorts by sequence number in ascending order.
 */
function mergeMessages(
  history: ChatMessage[],
  live: ChatMessage[],
): ChatMessage[] {
  const messageMap = new Map<string, ChatMessage>();

  for (const msg of history) {
    messageMap.set(msg.id, msg);
  }

  for (const msg of live) {
    messageMap.set(msg.id, msg);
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
