// AI-generated: Root AppModule wiring TypeORM and ConfigModule
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UsersModule } from './users/users.module';
import { PasswordModule } from './password/password.module';
import { UserEntity } from './users/entities/user.entity';
import { ResetTokenEntity } from './password/entities/reset-token.entity';

/**
 * Root application module.
 *
 * Wires up:
 * - ConfigModule (global, reads .env)
 * - TypeOrmModule (async, reads DATABASE_URL from ConfigService)
 * - UsersModule and PasswordModule
 */
@Module({
  imports: [
    // Load environment variables globally; validate at startup
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),

    // TypeORM async configuration — reads DATABASE_URL from environment
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        url: config.getOrThrow<string>('DATABASE_URL'),
        entities: [UserEntity, ResetTokenEntity],
        migrations: [__dirname + '/migrations/*.js'],
        // Never auto-sync — always use explicit migrations
        synchronize: false,
        logging: config.get<string>('NODE_ENV') !== 'test',
      }),
    }),

    UsersModule,
    PasswordModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
