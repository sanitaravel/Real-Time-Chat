// AI-generated: Hook that manages a single messageReceived subscription for the authenticated user with reconnection support

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSubscription } from '@apollo/client';
import {
  MESSAGE_RECEIVED_SUBSCRIPTION,
  type ChatMessage,
  type MessageReceivedData,
  type MessageReceivedVariables,
} from '../graphql/chat';
import { decodeTokenPayload } from '../lib/auth';
import { onWsConnectionStateChange, type WsConnectionState } from '../lib/apollo-client';
import { useAuth } from '../providers/AuthProvider';

/**
 * Subscriber callback type for incoming messages.
 */
type MessageHandler = (message: ChatMessage) => void;

/**
 * Return value from the useSubscriptionManager hook.
 */
export interface SubscriptionManagerState {
  /** Whether the subscription encountered an error */
  readonly hasError: boolean;
  /** Error message if subscription failed */
  readonly errorMessage: string | null;
  /** Whether the subscription is currently reconnecting */
  readonly isReconnecting: boolean;
  /** Subscribe to incoming messages; returns an unsubscribe function */
  readonly subscribe: (handler: MessageHandler) => () => void;
}

/**
 * Manages a single persistent `messageReceived` subscription for the authenticated user.
 *
 * Opens the subscription when mounted with a valid token, covering all rooms
 * the user is a member of. Distributes incoming messages to registered handlers.
 * Displays an error indicator if the subscription fails to open.
 * Tracks reconnection state and shows a reconnecting indicator on unexpected disconnects.
 * On successful reconnect, resumes receiving messages from all rooms without user action.
 *
 * Validates: Requirements 9.5, 9.10
 */
export function useSubscriptionManager(): SubscriptionManagerState {
  const { token } = useAuth();
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const handlersRef = useRef<Set<MessageHandler>>(new Set());

  // Extract user ID from the JWT token
  const userId = token ? extractUserId(token) : null;

  // Subscribe to incoming messages
  const subscribe = useCallback((handler: MessageHandler): (() => void) => {
    handlersRef.current.add(handler);
    return () => {
      handlersRef.current.delete(handler);
    };
  }, []);

  // Listen for WebSocket connection state changes
  useEffect(() => {
    const unsubscribe = onWsConnectionStateChange((state: WsConnectionState) => {
      switch (state) {
        case 'connected':
          setIsReconnecting(false);
          setHasError(false);
          setErrorMessage(null);
          break;
        case 'reconnecting':
          setIsReconnecting(true);
          setHasError(false);
          setErrorMessage(null);
          break;
        case 'disconnected':
          setIsReconnecting(false);
          setHasError(true);
          setErrorMessage('Connection lost');
          break;
      }
    });
    return unsubscribe;
  }, []);

  // Open the single subscription for the authenticated user
  const { error } = useSubscription<MessageReceivedData, MessageReceivedVariables>(
    MESSAGE_RECEIVED_SUBSCRIPTION,
    {
      variables: { userId: userId ?? '' },
      skip: !userId,
      onData: ({ data }) => {
        if (data.data?.messageReceived) {
          const message = data.data.messageReceived;
          for (const handler of handlersRef.current) {
            handler(message);
          }
        }
      },
      onError: (subscriptionError) => {
        setHasError(true);
        setErrorMessage(
          subscriptionError.message || 'Subscription connection failed',
        );
      },
    },
  );

  // Update error state when subscription error changes
  useEffect(() => {
    if (error) {
      setHasError(true);
      setErrorMessage(error.message || 'Subscription connection failed');
    }
  }, [error]);

  // Clear error when token changes (re-authentication)
  useEffect(() => {
    if (token && userId) {
      setHasError(false);
      setErrorMessage(null);
    }
  }, [token, userId]);

  return { hasError, errorMessage, isReconnecting, subscribe };
}

/**
 * Extracts the user ID (sub claim) from a JWT token payload.
 * @param token - The JWT string
 * @returns The user ID or null if extraction fails
 */
function extractUserId(token: string): string | null {
  const payload = decodeTokenPayload(token);
  if (!payload || typeof payload['sub'] !== 'string') {
    return null;
  }
  return payload['sub'];
}
