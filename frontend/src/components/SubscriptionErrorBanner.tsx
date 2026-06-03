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
    <div className="subscription-error" role="alert" aria-live="assertive">
      <span className="subscription-error__icon" aria-hidden="true">
        ⚠️
      </span>
      <span className="subscription-error__text">
        Real-time connection failed: {message}
      </span>
    </div>
  );
}
