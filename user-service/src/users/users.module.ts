// AI-generated: UsersModule — registers UserEntity with TypeORM
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from './entities/user.entity';

/**
 * UsersModule manages user CRUD operations and profile updates.
 * Exports TypeOrmModule.forFeature so other modules can inject UserRepository.
 */
@Module({
  imports: [TypeOrmModule.forFeature([UserEntity])],
  exports: [TypeOrmModule],
})
export class UsersModule {}
