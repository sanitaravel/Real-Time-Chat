// AI-generated: Apollo Client configuration with HTTP and WebSocket links, including reconnection support

import {
  ApolloClient,
  InMemoryCache,
  HttpLink,
  split,
  from,
  type NormalizedCacheObject,
} from '@apollo/client';
import { setContext } from '@apollo/client/link/context';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { getMainDefinition } from '@apollo/client/utilities';
import { createClient, type Client } from 'graphql-ws';
import { getToken } from './auth';

/** User Service GraphQL HTTP endpoint */
const USER_SERVICE_HTTP_URL =
  import.meta.env.VITE_USER_SERVICE_URL || 'http://localhost:4001/graphql';

/** Chat Service GraphQL HTTP endpoint */
const CHAT_SERVICE_HTTP_URL =
  import.meta.env.VITE_CHAT_SERVICE_URL || 'http://localhost:5001/graphql';

/** Chat Service WebSocket endpoint for subscriptions */
const CHAT_SERVICE_WS_URL =
  import.meta.env.VITE_CHAT_SERVICE_WS_URL || 'ws://localhost:5001/graphql';

/** Maximum number of reconnection attempts before giving up */
const WS_MAX_RETRY_ATTEMPTS = Infinity;

/** Initial delay before the first retry (ms) */
const WS_RETRY_WAIT_INITIAL = 1000;

/** Maximum delay between retries (ms) */
const WS_RETRY_WAIT_MAX = 30000;

/**
 * Type for WebSocket connection state change listeners.
 */
export type WsConnectionState = 'connected' | 'reconnecting' | 'disconnected';
type WsStateListener = (state: WsConnectionState) => void;

/** Set of registered connection state listeners */
const wsStateListeners = new Set<WsStateListener>();

/**
 * Register a listener to be notified of WebSocket connection state changes.
 * Returns an unsubscribe function.
 */
export function onWsConnectionStateChange(listener: WsStateListener): () => void {
  wsStateListeners.add(listener);
  return () => {
    wsStateListeners.delete(listener);
  };
}

/** Notifies all registered listeners of a connection state change. */
function notifyWsState(state: WsConnectionState): void {
  for (const listener of wsStateListeners) {
    listener(state);
  }
}

/**
 * HTTP link for the User Service (registration, login, profile).
 */
const userServiceHttpLink = new HttpLink({
  uri: USER_SERVICE_HTTP_URL,
});

/**
 * HTTP link for the Chat Service (rooms, messages, invitations).
 */
const chatServiceHttpLink = new HttpLink({
  uri: CHAT_SERVICE_HTTP_URL,
});

/**
 * Auth link that attaches the JWT as a Bearer token to all HTTP requests.
 */
const authLink = setContext((_, { headers }: { headers?: Record<string, string> }) => {
  const token = getToken();
  return {
    headers: {
      ...headers,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  };
});

/**
 * graphql-ws client with automatic reconnection logic.
 * On unexpected disconnect, it retries with exponential backoff.
 * Notifies listeners of connection state transitions.
 */
export const wsClient: Client = createClient({
  url: CHAT_SERVICE_WS_URL,
  connectionParams: () => {
    const token = getToken();
    return token ? { token } : {};
  },
  shouldRetry: () => true,
  retryAttempts: WS_MAX_RETRY_ATTEMPTS,
  retryWait: async (retryCount) => {
    // Exponential backoff with jitter, capped at WS_RETRY_WAIT_MAX
    const baseDelay = Math.min(
      WS_RETRY_WAIT_INITIAL * Math.pow(2, retryCount),
      WS_RETRY_WAIT_MAX,
    );
    const jitter = Math.random() * baseDelay * 0.3;
    await new Promise((resolve) => setTimeout(resolve, baseDelay + jitter));
  },
  on: {
    connected: () => {
      notifyWsState('connected');
    },
    closed: (event) => {
      // Only treat as unexpected disconnect if not a normal close (code 1000)
      const closeEvent = event as CloseEvent | undefined;
      if (!closeEvent || closeEvent.code !== 1000) {
        notifyWsState('reconnecting');
      }
    },
    error: () => {
      notifyWsState('reconnecting');
    },
  },
});

/**
 * WebSocket link for GraphQL subscriptions to the Chat Service.
 * Uses the wsClient with built-in reconnection logic.
 * JWT is passed via connectionParams during the WebSocket handshake.
 */
const wsLink = new GraphQLWsLink(wsClient);

/**
 * Operations targeting the User Service.
 * User Service handles: register, login, updateProfile, userById, userByUsername,
 * requestPasswordReset, confirmPasswordReset, changePassword, deleteAccount.
 */
const USER_SERVICE_OPERATIONS = new Set([
  'Register',
  'Login',
  'UpdateProfile',
  'UserById',
  'UserByUsername',
  'RequestPasswordReset',
  'ConfirmPasswordReset',
  'ChangePassword',
  'DeleteAccount',
]);

/**
 * Splits HTTP traffic between User Service and Chat Service based on the
 * operation name. Operations matching USER_SERVICE_OPERATIONS go to the
 * User Service; all others go to the Chat Service.
 */
const httpLink = split(
  ({ query }) => {
    const definition = getMainDefinition(query);
    if (definition.kind === 'OperationDefinition' && definition.name) {
      return USER_SERVICE_OPERATIONS.has(definition.name.value);
    }
    return false;
  },
  userServiceHttpLink,
  chatServiceHttpLink,
);

/**
 * Splits between WebSocket (subscriptions) and HTTP (queries/mutations).
 * Subscriptions always go to the Chat Service via WebSocket.
 */
const splitLink = split(
  ({ query }) => {
    const definition = getMainDefinition(query);
    return (
      definition.kind === 'OperationDefinition' && definition.operation === 'subscription'
    );
  },
  wsLink,
  from([authLink, httpLink]),
);

/**
 * Pre-configured Apollo Client instance for the application.
 * - HTTP requests are split between User Service and Chat Service by operation name
 * - Subscriptions are routed via WebSocket to the Chat Service
 * - JWT is automatically attached to all HTTP requests and WebSocket connection params
 */
export const apolloClient: ApolloClient<NormalizedCacheObject> = new ApolloClient({
  link: splitLink,
  cache: new InMemoryCache(),
  defaultOptions: {
    watchQuery: {
      fetchPolicy: 'cache-and-network',
    },
  },
});
