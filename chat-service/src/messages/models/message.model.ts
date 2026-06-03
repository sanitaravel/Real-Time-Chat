// AI-generated: Message GraphQL object type for the Chat Service
import { ObjectType, Field, ID, Int } from '@nestjs/graphql';

/**
 * GraphQL object type representing a chat message.
 *
 * Returned by the `sendMessage` mutation and `messageHistory` query.
 *
 * Requirements: 5.1
 */
@ObjectType()
export class Message {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  roomId!: string;

  @Field(() => ID)
  senderId!: string;

  @Field()
  senderName!: string;

  @Field()
  text!: string;

  @Field(() => Int)
  sequenceNumber!: number;

  @Field()
  createdAt!: Date;
}
