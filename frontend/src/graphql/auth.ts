// AI-generated: GraphQL mutation definitions for authentication operations

import { gql } from '@apollo/client';

/**
 * Mutation to register a new user account.
 * Returns an AuthPayload containing the JWT token and user data.
 */
export const REGISTER_MUTATION = gql`
  mutation Register($username: String!, $password: String!, $email: String) {
    register(username: $username, password: $password, email: $email) {
      token
      user {
        id
        username
      }
    }
  }
`;

/**
 * Mutation to log in an existing user.
 * Returns an AuthPayload containing the JWT token and user data.
 */
export const LOGIN_MUTATION = gql`
  mutation Login($username: String!, $password: String!) {
    login(username: $username, password: $password) {
      token
      user {
        id
        username
      }
    }
  }
`;

/** Shape of the User object returned in AuthPayload */
export interface AuthUser {
  readonly id: string;
  readonly username: string;
}

/** Shape of the AuthPayload returned by register and login mutations */
export interface AuthPayload {
  readonly token: string;
  readonly user: AuthUser;
}

/** Variables for the Register mutation */
export interface RegisterVariables {
  readonly username: string;
  readonly password: string;
  readonly email?: string;
}

/** Variables for the Login mutation */
export interface LoginVariables {
  readonly username: string;
  readonly password: string;
}

/** Response shape for the Register mutation */
export interface RegisterData {
  readonly register: AuthPayload;
}

/** Response shape for the Login mutation */
export interface LoginData {
  readonly login: AuthPayload;
}
