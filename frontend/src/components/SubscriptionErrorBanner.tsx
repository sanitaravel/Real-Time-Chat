// AI-generated: Indicator displayed when the subscription fails or is reconnecting

/**
 * Props for the SubscriptionErrorBanner component.
 */
interface SubscriptionErrorBannerProps {
  /** The error message to display (used when not reconnecting) */
  readonly message?: string;
  /** Whether the subscription is actively reconnecting */
  readonly isReconnecting?: boolean;
}

/**
 * Displays a banner when the real-time subscription fails to open or is reconnecting.
 * Shows a reconnecting indicator with a spinner when the WebSocket is attempting to reconnect.
 * Shows an error message when the subscription has permanently failed.
 *
 * Validates: Requirements 9.5, 9.10
 */
export function SubscriptionErrorBanner({ message, isReconnecting }: SubscriptionErrorBannerProps) {
  if (isReconnecting) {
    return (
      <div
        className="w-full px-4 py-3 bg-yellow-100 dark:bg-yellow-900 flex items-center gap-2"
        role="status"
        aria-live="polite"
      >
        <span className="inline-block w-4 h-4 border-2 border-yellow-600 dark:border-yellow-300 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
        <span className="text-yellow-900 dark:text-yellow-100 text-sm font-medium">
          Reconnecting to real-time updates...
        </span>
      </div>
    );
  }

  if (message) {
    return (
      <div
        className="w-full px-4 py-3 bg-amber-100 dark:bg-amber-900 flex items-center gap-2"
        role="alert"
        aria-live="assertive"
      >
        <span aria-hidden="true">⚠️</span>
        <span className="text-amber-900 dark:text-amber-100 text-sm font-medium">
          Real-time connection failed: {message}
        </span>
      </div>
    );
  }

  return null;
}
