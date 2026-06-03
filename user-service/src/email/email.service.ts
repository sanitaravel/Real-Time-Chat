// AI-generated: EmailService — sends password-reset emails via Nodemailer SMTP
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GraphQLError } from 'graphql';
import * as nodemailer from 'nodemailer';

/** Timeout in milliseconds for SMTP send operations (30 seconds per Req 13.3). */
const EMAIL_SEND_TIMEOUT_MS = 30_000;

/**
 * EmailService dispatches transactional emails via SMTP using Nodemailer.
 *
 * SMTP credentials and the frontend base URL are read from environment
 * variables via `ConfigService`. Never uses `process.env` directly.
 *
 * Requirements: 13.3, 13.4
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly config: ConfigService) {
    // AI-generated: Build Nodemailer transporter from env-provided SMTP config
    const host = this.config.get<string>('SMTP_HOST', 'localhost');
    const port = this.config.get<number>('SMTP_PORT', 587);
    const user = this.config.get<string>('SMTP_USER', '');
    const pass = this.config.get<string>('SMTP_PASS', '');

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user
        ? {
            user,
            pass,
          }
        : undefined,
      // AI-generated: Skip STARTTLS when no credentials are configured (e.g., MailHog in dev)
      ...(user ? {} : { ignoreTLS: true }),
    });
  }

  /**
   * Sends a password-reset email to the given recipient.
   *
   * Constructs the reset URL as `${FRONTEND_URL}/reset-password?token=${token}`
   * and dispatches the email within {@link EMAIL_SEND_TIMEOUT_MS} milliseconds.
   *
   * Throws a `SERVICE_UNAVAILABLE` GraphQL error if:
   * - the SMTP server is unreachable
   * - the send operation exceeds the 30-second timeout
   * - any other transporter error occurs
   *
   * @param to - The recipient's email address.
   * @param token - The plaintext reset token to embed in the reset URL.
   * @param userId - The user's UUID (used for logging only).
   * @returns `void` on success.
   * @throws GraphQLError with code `SERVICE_UNAVAILABLE` on failure.
   *
   * Requirements: 13.3, 13.4
   */
  async sendPasswordResetEmail(
    to: string,
    token: string,
    userId: string,
  ): Promise<void> {
    const frontendUrl = this.config.get<string>(
      'FRONTEND_URL',
      'http://localhost:3000',
    );
    const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;

    const mailOptions: nodemailer.SendMailOptions = {
      from: this.config.get<string>('SMTP_FROM', 'no-reply@chat.local'),
      to,
      subject: 'Password Reset Request',
      text: [
        'You requested a password reset.',
        '',
        `Reset your password by visiting the link below (valid for 1 hour):`,
        resetUrl,
        '',
        'If you did not request this, you can safely ignore this email.',
      ].join('\n'),
      html: [
        '<p>You requested a password reset.</p>',
        `<p><a href="${resetUrl}">Click here to reset your password</a> (valid for 1 hour).</p>`,
        '<p>If you did not request this, you can safely ignore this email.</p>',
      ].join(''),
    };

    // AI-generated: Race the SMTP send against a 30-second timeout
    const sendPromise = this.transporter.sendMail(mailOptions);
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error('Email send timed out after 30 seconds')),
        EMAIL_SEND_TIMEOUT_MS,
      ),
    );

    try {
      await Promise.race([sendPromise, timeoutPromise]);
      this.logger.log(`Password-reset email dispatched to user ${userId}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Failed to send password-reset email to user ${userId}: ${message}`,
      );
      throw new GraphQLError(
        'Email service is currently unavailable. Please try again later.',
        {
          extensions: { code: 'SERVICE_UNAVAILABLE' },
        },
      );
    }
  }
}
