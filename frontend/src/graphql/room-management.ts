// AI-generated: GraphQL operations for room management (members, roles, room settings)

import { gql } from '@apollo/client';

/**
 * Query to get all members of a room with their roles.
 */
export const ROOM_MEMBERS_QUERY = gql`
  query RoomMembers($roomId: String!) {
    roomMembers(roomId: $roomId) {
      roomId
      userId
      role
      joinedAt
    }
  }
`;

/**
 * Mutation to update room details (description, avatarUrl).
 * Only the room owner can perform this action.
 */
export const UPDATE_ROOM_MUTATION = gql`
  mutation UpdateRoom($input: UpdateRoomInput!) {
    updateRoom(input: $input) {
      id
      name
      description
      avatarUrl
      ownerId
    }
  }
`;

/**
 * Mutation to invite a user to a room.
 * Any room member can invite.
 */
export const INVITE_USER_MUTATION = gql`
  mutation InviteUser($input: InviteUserInput!) {
    inviteUser(input: $input) {
      id
      roomId
      inviteeId
    }
  }
`;

/**
 * Mutation to promote a member to admin.
 * Only the room owner can perform this action.
 */
export const GRANT_ADMIN_MUTATION = gql`
  mutation GrantAdmin($input: GrantAdminInput!) {
    grantAdmin(input: $input) {
      roomId
      userId
      role
      joinedAt
    }
  }
`;

/**
 * Mutation to demote an admin to member.
 * Only the room owner can perform this action.
 */
export const REVOKE_ADMIN_MUTATION = gql`
  mutation RevokeAdmin($input: RevokeAdminInput!) {
    revokeAdmin(input: $input) {
      roomId
      userId
      role
      joinedAt
    }
  }
`;

/**
 * Mutation to transfer room ownership to another member.
 * Only the room owner can perform this action.
 */
export const TRANSFER_OWNERSHIP_MUTATION = gql`
  mutation TransferOwnership($input: TransferOwnershipInput!) {
    transferOwnership(input: $input) {
      id
      name
      description
      avatarUrl
      ownerId
    }
  }
`;

/**
 * Mutation to remove a member from a room.
 * Owner can remove admins/members; admin can remove members only.
 */
export const REMOVE_MEMBER_MUTATION = gql`
  mutation RemoveMember($input: RemoveMemberInput!) {
    removeMember(input: $input)
  }
`;

/**
 * Mutation to leave a room voluntarily.
 * If the caller is the owner and other members exist, ownership is auto-transferred.
 * If sole member, the room is deleted.
 */
export const LEAVE_ROOM_MUTATION = gql`
  mutation LeaveRoom($roomId: String!) {
    leaveRoom(roomId: $roomId)
  }
`;

/**
 * Mutation to permanently delete a room.
 * Only the room owner may perform this action.
 */
export const DELETE_ROOM_MUTATION = gql`
  mutation DeleteRoom($roomId: String!) {
    deleteRoom(roomId: $roomId)
  }
`;

// ── TypeScript Interfaces ────────────────────────────────────────────────────

/** Role enum matching the backend RoomRole */
export type RoomRole = 'OWNER' | 'ADMIN' | 'MEMBER';

/** Room membership record returned by roomMembers query */
export interface RoomMember {
  readonly roomId: string;
  readonly userId: string;
  readonly role: RoomRole;
  readonly joinedAt: string;
}

/** Response shape for the RoomMembers query */
export interface RoomMembersData {
  readonly roomMembers: RoomMember[];
}

/** Variables for the RoomMembers query */
export interface RoomMembersVariables {
  readonly roomId: string;
}

/** Variables for the UpdateRoom mutation */
export interface UpdateRoomVariables {
  readonly input: {
    readonly roomId: string;
    readonly description?: string;
    readonly avatarUrl?: string;
  };
}

/** Variables for the InviteUser mutation (via input object) */
export interface InviteUserInputVariables {
  readonly input: {
    readonly roomId: string;
    readonly userId: string;
  };
}

/** Variables for GrantAdmin / RevokeAdmin / TransferOwnership / RemoveMember */
export interface RoomUserInputVariables {
  readonly input: {
    readonly roomId: string;
    readonly userId: string;
  };
}
