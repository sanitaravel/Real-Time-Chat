// AI-generated: EmailModule — provides EmailService for SMTP email delivery via Nodemailer
import { Module } from '@nestjs/common';

import { EmailService } from './email.service';

/**
 * EmailModule encapsulates SMTP email delivery using Nodemailer.
 *
 * Exports:
 * - `EmailService` — so PasswordModule can dispatch password-reset emails.
 *
 * Configuration is read from environment variables via `ConfigService`:
 * - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `FRONTEND_URL`
 *
 * Requirements: 13.3, 13.4
 */
@Module({
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
