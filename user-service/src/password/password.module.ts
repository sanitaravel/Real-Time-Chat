// AI-generated: PasswordModule — registers ResetTokenEntity with TypeORM
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ResetTokenEntity } from './entities/reset-token.entity';

/**
 * PasswordModule manages password reset and change operations.
 * Exports TypeOrmModule.forFeature so other modules can inject ResetTokenRepository.
 */
@Module({
  imports: [TypeOrmModule.forFeature([ResetTokenEntity])],
  exports: [TypeOrmModule],
})
export class PasswordModule {}
