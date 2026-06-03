// AI-generated: Error indicator displayed when the subscription fails to open

/**
 * Props for the SubscriptionErrorBanner component.
 */
interface SubscriptionErrorBannerProps {
  /** The error message to display */
  readonly message: string;
}

/**
 * Displays an error banner when the real-time subscription fails to open.
 *
 * Validates: Requirement 9.5 (display error indicator if subscription fails)
 */
export function SubscriptionErrorBanner({ message }: SubscriptionErrorBannerProps) {
  return (
    <div className="w-full px-4 py-3 bg-amber-100 dark:bg-amber-900 flex items-center gap-2" role="alert" aria-live="assertive">
      <span aria-hidden="true">
        ⚠️
      </span>
      <span className="text-amber-900 dark:text-amber-100 text-sm font-medium">
        Real-time connection failed: {message}
      </span>
    </div>
  );
}
