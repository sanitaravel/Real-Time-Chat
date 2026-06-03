// AI-generated: GraphQL operation definitions for user profile functionality

import { gql } from '@apollo/client';

/**
 * Query to look up a user by username (case-insensitive).
 * Used by InviteDialog to resolve a username to a user ID.
 */
export const USER_BY_USERNAME_QUERY = gql`
  query UserByUsername($username: String!) {
    userByUsername(username: $username) {
      id
      username
      bio
      avatarUrl
    }
  }
`;

/**
 * Query to look up a user by ID.
 * Used by InviteDialog when a UUID is entered directly.
 */
export const USER_BY_ID_QUERY = gql`
  query UserById($id: String!) {
    userById(id: $id) {
      id
      username
      bio
      avatarUrl
    }
  }
`;

/**
 * Mutation to update the authenticated user's profile.
 * Supports bio and avatarUrl fields via an input object.
 */
export const UPDATE_PROFILE_MUTATION = gql`
  mutation UpdateProfile($input: UpdateProfileInput!) {
    updateProfile(input: $input) {
      id
      username
      bio
      avatarUrl
    }
  }
`;

/**
 * Mutation to invite a user to a chat room.
 * Requires roomId and userId (the target user's ID).
 */
export const INVITE_USER_MUTATION = gql`
  mutation InviteUser($roomId: ID!, $userId: ID!) {
    inviteUser(roomId: $roomId, userId: $userId) {
      id
      roomId
      inviteeId
    }
  }
`;

/** Shape of a User profile returned by queries */
export interface UserProfile {
  readonly id: string;
  readonly username: string;
  readonly bio: string | null;
  readonly avatarUrl: string | null;
}

/** Variables for the UserByUsername query */
export interface UserByUsernameVariables {
  readonly username: string;
}

/** Response shape for the UserByUsername query */
export interface UserByUsernameData {
  readonly userByUsername: UserProfile | null;
}

/** Variables for the UserById query */
export interface UserByIdVariables {
  readonly id: string;
}

/** Response shape for the UserById query */
export interface UserByIdData {
  readonly userById: UserProfile | null;
}

/** Variables for the UpdateProfile mutation */
export interface UpdateProfileVariables {
  readonly input: {
    readonly bio?: string | null;
    readonly avatarUrl?: string | null;
  };
}

/** Response shape for the UpdateProfile mutation */
export interface UpdateProfileData {
  readonly updateProfile: UserProfile;
}

/** Variables for the InviteUser mutation */
export interface InviteUserVariables {
  readonly roomId: string;
  readonly userId: string;
}

/** Invitation record returned by the InviteUser mutation */
export interface Invitation {
  readonly id: string;
  readonly roomId: string;
  readonly inviteeId: string;
}

/** Response shape for the InviteUser mutation */
export interface InviteUserData {
  readonly inviteUser: Invitation;
}

/**
 * Mutation to change the authenticated user's password.
 * Requires currentPassword and newPassword as direct arguments.
 */
export const CHANGE_PASSWORD_MUTATION = gql`
  mutation ChangePassword($currentPassword: String!, $newPassword: String!) {
    changePassword(currentPassword: $currentPassword, newPassword: $newPassword)
  }
`;

/** Variables for the ChangePassword mutation */
export interface ChangePasswordVariables {
  readonly currentPassword: string;
  readonly newPassword: string;
}

/** Response shape for the ChangePassword mutation */
export interface ChangePasswordData {
  readonly changePassword: boolean;
}

/**
 * Mutation to delete the authenticated user's account.
 * Returns a DeleteAccountResult indicating success or blocked status.
 * If blocked, includes the list of room IDs that must have ownership transferred.
 */
export const DELETE_ACCOUNT_MUTATION = gql`
  mutation DeleteAccount($input: DeleteAccountInput!) {
    deleteAccount(input: $input) {
      success
      blockedByRoomIds
    }
  }
`;

/** Result shape for the DeleteAccount mutation */
export interface DeleteAccountResult {
  readonly success: boolean;
  readonly blockedByRoomIds: string[] | null;
}

/** Variables for the DeleteAccount mutation */
export interface DeleteAccountVariables {
  readonly input: {
    readonly password: string;
  };
}

/** Response shape for the DeleteAccount mutation */
export interface DeleteAccountData {
  readonly deleteAccount: DeleteAccountResult;
}
