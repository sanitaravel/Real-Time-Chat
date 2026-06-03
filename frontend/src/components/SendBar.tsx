// AI-generated: SendBar component with send button disabled during in-flight mutation and inline error display

import { type FormEvent, useState } from 'react';
import { useMutation } from '@apollo/client';
import {
  SEND_MESSAGE_MUTATION,
  type SendMessageData,
  type SendMessageVariables,
} from '../graphql/chat';

/**
 * Props for the SendBar component.
 */
interface SendBarProps {
  /** ID of the currently selected room to send messages to */
  readonly roomId: string;
}

/**
 * Text input and send button for composing messages.
 * Disables the send button while the sendMessage mutation is in flight.
 * Displays inline error messages on failure and re-enables the send button.
 *
 * Validates: Requirement 9.7
 */
export function SendBar({ roomId }: SendBarProps) {
  const [text, setText] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);

  const [sendMessage, { loading }] = useMutation<
    SendMessageData,
    SendMessageVariables
  >(SEND_MESSAGE_MUTATION, {
    onCompleted: () => {
      setText('');
      setInlineError(null);
    },
    onError: (mutationError) => {
      setInlineError(mutationError.message || 'Failed to send message');
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }

    setInlineError(null);
    sendMessage({
      variables: {
        input: { roomId, text: trimmed },
      },
    });
  };

  return (
    <div className="border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
      {inlineError && (
        <p
          id="send-error"
          className="px-4 pt-2 text-sm text-red-600 dark:text-red-400"
          role="alert"
        >
          {inlineError}
        </p>
      )}
      <form
        className="flex items-center gap-2 p-4"
        onSubmit={handleSubmit}
        aria-label="Send a message"
      >
        <label htmlFor="message-input" className="sr-only">
          Message
        </label>
        <input
          id="message-input"
          type="text"
          className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          placeholder="Type a message..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={loading}
          aria-describedby={inlineError ? 'send-error' : undefined}
          autoComplete="off"
        />
        <button
          type="submit"
          className="px-4 py-2 min-h-[44px] bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={loading || !text.trim()}
          aria-busy={loading}
        >
          {loading ? 'Sending...' : 'Send'}
        </button>
      </form>
    </div>
  );
}
