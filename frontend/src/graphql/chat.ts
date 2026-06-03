// AI-generated: GraphQL operation definitions for chat functionality

import { gql } from '@apollo/client';

/**
 * Subscription to receive real-time messages for the authenticated user.
 * Opens a single connection covering all rooms the user is a member of.
 */
export const MESSAGE_RECEIVED_SUBSCRIPTION = gql`
  subscription MessageReceived($userId: ID!) {
    messageReceived(userId: $userId) {
      id
      roomId
      senderId
      senderName
      text
      sequenceNumber
      createdAt
    }
  }
`;

/**
 * Query to load message history for a specific room.
 * Returns messages ordered by sequence number ascending.
 */
export const MESSAGE_HISTORY_QUERY = gql`
  query MessageHistory($roomId: ID!, $limit: Int, $before: Int) {
    messageHistory(roomId: $roomId, limit: $limit, before: $before) {
      id
      roomId
      senderId
      senderName
      text
      sequenceNumber
      createdAt
    }
  }
`;

/**
 * Query to get rooms the authenticated user is a member of.
 */
export const MY_ROOMS_QUERY = gql`
  query MyRooms {
    myRooms {
      id
      name
      description
      avatarUrl
      ownerId
    }
  }
`;

/**
 * Mutation to send a message to a chat room.
 */
export const SEND_MESSAGE_MUTATION = gql`
  mutation SendMessage($input: SendMessageInput!) {
    sendMessage(input: $input) {
      id
      roomId
      senderId
      senderName
      text
      sequenceNumber
      createdAt
    }
  }
`;

/**
 * Mutation to create a new chat room.
 */
export const CREATE_ROOM_MUTATION = gql`
  mutation CreateRoom($input: CreateRoomInput!) {
    createRoom(input: $input) {
      id
      name
      description
      avatarUrl
      ownerId
    }
  }
`;

/** Variables for the CreateRoom mutation */
export interface CreateRoomVariables {
  readonly input: { readonly name: string };
}

/** Response shape for the CreateRoom mutation */
export interface CreateRoomData {
  readonly createRoom: ChatRoom;
}

/** Input type for the sendMessage mutation */
export interface SendMessageInput {
  readonly roomId: string;
  readonly text: string;
}

/** Variables for the SendMessage mutation */
export interface SendMessageVariables {
  readonly input: SendMessageInput;
}

/** Response shape for the SendMessage mutation */
export interface SendMessageData {
  readonly sendMessage: ChatMessage;
}

/** Shape of a Message received via subscription or history query */
export interface ChatMessage {
  readonly id: string;
  readonly roomId: string;
  readonly senderId: string;
  readonly senderName: string;
  readonly text: string;
  readonly sequenceNumber: number;
  readonly createdAt: string;
}

/** Shape of a ChatRoom returned by myRooms query */
export interface ChatRoom {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly avatarUrl: string | null;
  readonly ownerId: string | null;
}

/** Variables for the MessageReceived subscription */
export interface MessageReceivedVariables {
  readonly userId: string;
}

/** Response shape for the MessageReceived subscription */
export interface MessageReceivedData {
  readonly messageReceived: ChatMessage;
}

/** Variables for the MessageHistory query */
export interface MessageHistoryVariables {
  readonly roomId: string;
  readonly limit?: number;
  readonly before?: number;
}

/** Response shape for the MessageHistory query */
export interface MessageHistoryData {
  readonly messageHistory: ChatMessage[];
}

/** Response shape for the MyRooms query */
export interface MyRoomsData {
  readonly myRooms: ChatRoom[];
}
