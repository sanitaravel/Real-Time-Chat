# Requirements Document

## Introduction

A scalable real-time chat system delivered as a Git monorepo. The system consists of two NestJS/GraphQL backend services (User Service and Chat Service), a React/GraphQL frontend, and a Docker Compose setup that runs multiple instances of each backend service. Users can create accounts, be invited to chat rooms, send messages, and receive messages in real time. The system must remain correct when multiple backend instances are running concurrently.

## Glossary

- **User_Service**: The NestJS backend service responsible for user account management.
- **Chat_Service**: The NestJS backend service responsible for chat rooms, memberships, and messages.
- **Frontend**: The React single-page application that communicates with both backend services via GraphQL.
- **User**: A registered account identified by a unique ID and username.
- **Chat_Room**: A named conversation space that contains members and messages.
- **Message**: A text payload sent by a User inside a Chat_Room, carrying a timestamp and sequence number.
- **Invitation**: A record that grants a User access to a Chat_Room.
- **Subscription**: A single persistent GraphQL subscription connection opened by the Frontend at login time, scoped to the authenticated User, that delivers real-time Message events from all Chat_Rooms the User is a member of over one WebSocket connection for the duration of the session.
- **Broker**: A Redis Pub/Sub instance used to fan out events across multiple backend instances.
- **JWT**: A JSON Web Token used to authenticate requests between the Frontend and backend services.
- **Sequence_Number**: A monotonically increasing integer assigned to each Message within a Chat_Room to enforce ordering.
- **Instance**: A single running process of a backend service; the system must support 2 or more instances of each service.
- **Reset_Token**: A cryptographically random, single-use token issued by the User_Service that authorizes a password reset for a specific User; it carries an expiry time and is invalidated after use.
- **Email_Service**: An external SMTP or transactional email provider used by the User_Service to deliver password-reset emails to Users.
- **Bio**: A plain-text description of at most 300 characters that a User or Chat_Room owner may attach to a User profile or Chat_Room respectively.
- **Avatar**: A visual representation associated with a User profile or Chat_Room, stored as either a publicly accessible URL string or an uploaded image file.
- **Room_Owner**: The User who created a Chat_Room (or received ownership via transfer) and holds the exclusive right to update that Chat_Room's customization fields, manage Admin roles, and remove any member.
- **Room_Role**: The permission tier assigned to each member of a Chat_Room. Three tiers exist in descending order of privilege: Owner (exactly one per Chat_Room), Admin (zero or more), and Member (zero or more).
- **Admin**: A Chat_Room member promoted by the Room_Owner who can add new members to the Chat_Room and remove existing Members, but cannot modify other Admins or the Room_Owner.

---

## Requirements

### Requirement 1: User Registration

**User Story:** As a new visitor, I want to create an account with a username and password, so that I can access the chat system.

#### Acceptance Criteria

1. WHEN a registration request is received with a unique username (1–50 characters, alphanumeric and underscore only) and a password between 8 and 72 characters, THE User_Service SHALL create a new User record and return the User's ID and username with no error in the response; IF an internal error occurs during User creation, THE User_Service SHALL return an error response without any User data and SHALL NOT create a partial User record.
2. WHEN a registration request is received with a username that already exists, THE User_Service SHALL return a descriptive error indicating the username is taken.
3. WHEN a registration request is received with a password shorter than 8 characters or longer than 72 characters, THE User_Service SHALL return a descriptive validation error.
4. THE User_Service SHALL store passwords as bcrypt hashes and SHALL NOT store plaintext passwords.
5. WHEN a registration request is received with a missing or blank username or password field, THE User_Service SHALL return a descriptive validation error without creating any User record.

---

### Requirement 2: User Authentication

**User Story:** As a registered user, I want to log in with my credentials, so that I can receive a token to authenticate subsequent requests.

#### Acceptance Criteria

1. WHEN a login request is received with a valid username and correct password, THE User_Service SHALL return a signed JWT containing the User's ID and username with an expiry of 1 hour; THE User_Service SHALL always issue a JWT when credentials are valid and SHALL NOT return a success response without a JWT.
2. WHEN a login request is received with an invalid username or incorrect password, THE User_Service SHALL return an authentication error without revealing which field is incorrect.
3. WHEN a JWT is issued, THE User_Service SHALL sign it using the secret provided via the JWT_SECRET environment variable.
4. IF the JWT_SECRET environment variable is absent or empty at service startup, THE User_Service SHALL fail to start and log a descriptive configuration error; WHILE the service is running, IF the JWT_SECRET environment variable becomes unavailable or empty, THE User_Service SHALL continuously validate its availability and SHALL shut down the service with a descriptive error log.
5. WHEN a JWT is presented to any protected endpoint, THE Chat_Service SHALL validate the token signature and reject requests with invalid or expired tokens with an authentication error response.

---

### Requirement 3: User Profile

**User Story:** As an authenticated user, I want to look up user profiles and update my own profile with a bio and avatar, so that I can find people to invite and let others learn more about me.

#### Acceptance Criteria

1. WHEN an authenticated profile query is received with a valid User ID, THE User_Service SHALL return the User's ID, username, bio, and avatarUrl; fields that have not been set SHALL be returned as null.
2. WHEN an authenticated profile query is received with a username, THE User_Service SHALL perform a case-insensitive match and return the matching User's ID, username, bio, and avatarUrl.
3. WHEN a profile query is received with an ID or username that does not exist, THE User_Service SHALL return a not-found error and SHALL NOT include any User data in the response payload.
4. THE User_Service SHALL expose user profile data exclusively through authenticated GraphQL queries.
5. IF a profile query is received without a valid JWT, THE User_Service SHALL return an authentication error and SHALL NOT return any User data.
6. WHEN an authenticated update-profile mutation is received with a `bio` field containing at most 300 Unicode codepoints (excluding null bytes), THE User_Service SHALL persist the new Bio value for the requesting User and return the updated User profile; an empty string SHALL be accepted and SHALL clear the stored Bio.
7. WHEN an authenticated update-profile mutation is received with a `bio` field exceeding 300 Unicode codepoints, THE User_Service SHALL return a descriptive validation error and SHALL NOT update the User's Bio.
8. WHEN an authenticated update-profile mutation is received with an `avatarUrl` field containing a valid absolute URL of at most 2048 characters, THE User_Service SHALL persist the Avatar URL for the requesting User and return the updated User profile; a null or empty string value SHALL be accepted and SHALL clear the stored Avatar URL.
9. WHEN an authenticated update-profile mutation is received with an `avatarUrl` field that is not a valid absolute URL, THE User_Service SHALL return a descriptive validation error and SHALL NOT update the User's Avatar.
10. WHEN an authenticated update-profile mutation is received with an `avatarFile` upload of type JPEG, PNG, or GIF with a size of at most 5 MB, THE User_Service SHALL store the file and persist a resolvable absolute URL reference as the User's Avatar, returning the updated User profile.
11. IF an authenticated update-profile mutation is received with both `avatarUrl` and `avatarFile` fields present, THE User_Service SHALL return a validation error indicating that only one avatar source may be provided per request and SHALL NOT update the User's Avatar.
12. WHEN an authenticated update-profile mutation is received with an `avatarFile` whose MIME type is not JPEG, PNG, or GIF, or whose size exceeds 5 MB, THE User_Service SHALL return a descriptive validation error and SHALL NOT update the User's Avatar.
13. WHEN an authenticated update-profile mutation is received with neither `bio` nor any avatar field, THE User_Service SHALL return a validation error indicating that at least one field must be provided.
14. IF an update-profile mutation is received without a valid JWT, THE User_Service SHALL return an authentication error and SHALL NOT update any User's profile.
15. THE User_Service SHALL expose the update-profile operation as an authenticated GraphQL mutation; the mutation SHALL derive the target User exclusively from the JWT and SHALL NOT accept a User ID argument.
16. IF the file storage backend is unavailable or returns an error during an `avatarFile` upload, THE User_Service SHALL return an error response to the caller and SHALL NOT persist a partial or broken Avatar reference.

---

### Requirement 4: Chat Room Management

**User Story:** As an authenticated user, I want to create chat rooms, invite other users, and customize room details, so that I can organize conversations and help members understand each room's purpose.

#### Acceptance Criteria

1. WHEN an authenticated create-room request is received with a non-empty room name of at most 100 characters, THE Chat_Service SHALL create a Chat_Room record, assign the requesting User as the first member and Room_Owner, and return the Chat_Room ID and name.
2. WHEN a create-room request is received without a valid JWT, THE Chat_Service SHALL return an authentication error.
3. WHEN a create-room request is received with an empty, whitespace-only, or name exceeding 100 characters, THE Chat_Service SHALL return a validation error.
4. WHEN a create-room request is received with a room name that duplicates an existing Chat_Room name, THE Chat_Service SHALL create a new Chat_Room with that name; room names are not required to be unique.
5. THE Chat_Service SHALL record the creating User's ID as the Room_Owner at the time of Chat_Room creation; ownership SHALL only change through an explicit `transferOwnership` mutation (see Requirement 16).
6. WHEN an authenticated invite request is received from a current member of a Chat_Room with a non-empty, valid target User ID, THE Chat_Service SHALL create an Invitation record, add the target User as a member of the Chat_Room, and return the Invitation record ID, Chat_Room ID, and target User ID.
7. WHEN an invite request is received from a User who is not a member of the target Chat_Room, THE Chat_Service SHALL return an authorization error without revealing whether the target User exists or is already a member.
8. WHEN an invite request is received from a current member for a User who is already a member of the Chat_Room, THE Chat_Service SHALL return a descriptive error indicating the user is already a member; IF the invite request is received without a valid JWT, THE Chat_Service SHALL return an authentication error before checking membership status.
9. WHEN an invite request is received from a current member with a User ID that is empty, malformed, or does not exist in the User_Service, THE Chat_Service SHALL return a not-found or validation error as appropriate.
10. WHEN an invite request is received without a valid JWT, THE Chat_Service SHALL return an authentication error.
11. WHEN an authenticated update-room mutation is received from the Room_Owner of a Chat_Room with a `description` field containing at most 300 Unicode codepoints (excluding null bytes), THE Chat_Service SHALL persist the new description for that Chat_Room and return the updated Chat_Room record; an empty string SHALL be accepted and SHALL clear the stored description.
12. WHEN an authenticated update-room mutation is received with a `description` field exceeding 300 Unicode codepoints, THE Chat_Service SHALL return a descriptive validation error and SHALL NOT update the Chat_Room's description.
13. WHEN an authenticated update-room mutation is received from the Room_Owner with an `avatarUrl` field containing a valid absolute URL of at most 2048 characters, THE Chat_Service SHALL persist the Avatar URL for that Chat_Room and return the updated Chat_Room record; a null or empty string value SHALL be accepted and SHALL clear the stored Avatar URL; WHEN an authenticated update-room mutation is received from the Room_Owner with an `avatarUrl` field exceeding 2048 characters, THE Chat_Service SHALL return a descriptive validation error and SHALL NOT update the Chat_Room's Avatar.
14. WHEN an authenticated update-room mutation is received with an `avatarUrl` field that is not a valid absolute URL, THE Chat_Service SHALL return a descriptive validation error and SHALL NOT update the Chat_Room's Avatar.
15. WHEN an authenticated update-room mutation is received from the Room_Owner with an `avatarFile` upload of type JPEG, PNG, or GIF with a size of at most 5 MB, THE Chat_Service SHALL store the file and persist a resolvable absolute URL reference as the Chat_Room's Avatar, returning the updated Chat_Room record.
16. IF an authenticated update-room mutation is received with both `avatarUrl` and `avatarFile` fields present, THE Chat_Service SHALL return a validation error indicating that only one avatar source may be provided per request and SHALL NOT update the Chat_Room's Avatar.
17. WHEN an authenticated update-room mutation is received with an `avatarFile` whose MIME type is not JPEG, PNG, or GIF, or whose size exceeds 5 MB, THE Chat_Service SHALL return a descriptive validation error and SHALL NOT update the Chat_Room's Avatar.
18. WHEN an authenticated update-room mutation is received from a User who is not the Room_Owner of the target Chat_Room, THE Chat_Service SHALL return an authorization error and SHALL NOT update any Chat_Room field.
19. IF an update-room mutation is received without a valid JWT, THE Chat_Service SHALL return an authentication error and SHALL NOT update any Chat_Room field.
20. WHEN an authenticated update-room mutation is received with neither `description` nor any avatar field, THE Chat_Service SHALL check ownership first; IF the requesting User is not the Room_Owner, THE Chat_Service SHALL return an authorization error; IF the requesting User is the Room_Owner but no fields are provided, THE Chat_Service SHALL return a validation error indicating that at least one field must be provided.
21. WHEN a Chat_Room record is returned by any Chat_Service query or mutation, THE Chat_Service SHALL include the `description` and `avatarUrl` fields; fields that have not been set SHALL be returned as null.
22. IF the file storage backend is unavailable or returns an error during an `avatarFile` upload, THE Chat_Service SHALL return an error response to the caller and SHALL NOT persist a partial or broken Avatar reference for the Chat_Room.

---

### Requirement 5: Sending Messages

**User Story:** As a chat room member, I want to send a text message to a room, so that other members can read it.

#### Acceptance Criteria

1. WHEN an authenticated send-message mutation is received from a member of a Chat_Room with a non-empty text body of at most 4000 characters, THE Chat_Service SHALL persist the Message with a UTC timestamp and an atomically assigned Sequence_Number, and return the persisted Message including its ID, Sequence_Number, sender User ID, text body, and UTC timestamp.
2. WHEN a send-message mutation is received without a valid JWT, THE Chat_Service SHALL return an authentication error.
3. WHEN a send-message mutation is received from a User who is not a member of the Chat_Room, THE Chat_Service SHALL return an authorization error.
4. WHEN a send-message mutation is received with an empty, whitespace-only, or text body exceeding 4000 characters, THE Chat_Service SHALL return a validation error.
5. THE Chat_Service SHALL atomically assign Sequence_Numbers such that messages within a Chat_Room are strictly ordered, with no two messages sharing the same Sequence_Number in the same Chat_Room, even under concurrent writes from multiple Instances.

---

### Requirement 6: Real-Time Message Delivery

**User Story:** As a chat room member, I want to receive new messages instantly without refreshing the page, so that I can have a live conversation.

#### Acceptance Criteria

1. WHEN a Message is persisted in a Chat_Room, THE Chat_Service SHALL publish the Message to all active Subscriptions whose owning User is a member of that Chat_Room within 500 ms of persistence.
2. WHEN a Frontend client opens a Subscription at login, THE Chat_Service SHALL deliver all subsequent Messages from every Chat_Room the authenticated User is a member of to that single connection until the Subscription is closed; each delivered Message SHALL include the Chat_Room ID so the Frontend can route it to the correct room view.
3. IF a Subscription open request is received from a client without a valid JWT, THE Chat_Service SHALL reject the Subscription with an authentication error.
4. WHEN a User joins a new Chat_Room via Invitation while a Subscription is active, THE Chat_Service SHALL begin delivering Messages from that Chat_Room over the existing Subscription without requiring the client to reconnect.
5. WHILE multiple Instances of the Chat_Service are running, THE Chat_Service SHALL use the Broker to fan out Message events so that clients connected to any Instance receive the Message within 500 ms of persistence; the Broker SHALL acknowledge receipt of each published event before the send-message mutation returns a success response, and IF a Broker acknowledgement is not received, THE Chat_Service SHALL return an error to the caller.
6. WHEN a Subscription connection is closed by the client, THE Chat_Service SHALL cease delivering Messages to that client; cleanup of server-side resources SHOULD complete within 5 seconds of connection close but MAY exceed 5 seconds when necessary to ensure proper resource cleanup.
7. IF the Broker becomes unavailable, THE Chat_Service SHALL return an error to the send-message mutation caller and SHALL NOT silently drop the Message.

---

### Requirement 7: Message History

**User Story:** As a chat room member, I want to load the message history of a room, so that I can read past conversations.

#### Acceptance Criteria

1. WHEN an authenticated message-history query is received for a Chat_Room the requesting User is a member of, THE Chat_Service SHALL return Messages ordered by Sequence_Number in ascending order; WHEN no `limit` parameter is provided, THE Chat_Service SHALL default to a maximum of 100 Messages; WHEN a `limit` parameter between 1 and 100 is provided, THE Chat_Service SHALL return at most that many Messages.
2. WHEN a message-history query includes a `limit` parameter between 1 and 100, THE Chat_Service SHALL return at most that many Messages; this criterion is superseded by AC1 which handles all limit logic.
3. IF a message-history query includes a `limit` parameter outside the range 1–100, THE Chat_Service SHALL return a validation error.
4. WHEN a message-history query includes a `before` cursor (Sequence_Number), THE Chat_Service SHALL return only Messages with a Sequence_Number strictly less than the cursor.
5. IF a message-history query is received from a User who is not a member of the Chat_Room, THE Chat_Service SHALL return an authorization error and SHALL NOT include any Message data in the response payload.

---

### Requirement 8: Multi-Instance Correctness

**User Story:** As a system operator, I want to run multiple instances of each backend service, so that the system can handle higher load without losing messages or producing inconsistent state.

#### Acceptance Criteria

1. WHILE 2 or more Instances of the Chat_Service are running, WHEN a Message is sent to any Instance, THE Chat_Service SHALL deliver that Message to all active Subscription clients connected to any Instance within 500 ms of persistence.
2. WHILE 2 or more Instances of the Chat_Service are running, WHEN two Messages are sent concurrently to different Instances for the same Chat_Room, THE Chat_Service SHALL assign each Message a distinct, monotonically increasing Sequence_Number within that Chat_Room.
3. WHILE 2 or more Instances of the User_Service are running, WHEN the same User ID is queried twice within the same request context, THE User_Service SHALL return identical User data for both reads.
4. THE Chat_Service SHALL use the Broker for all cross-instance event propagation and SHALL NOT rely on in-process memory for any state shared between Instances, including read-only cached data that could affect consistency.
5. IF the Broker becomes unavailable while Instances are running, THE Chat_Service SHALL return an error to callers of affected operations and SHALL log the Broker unavailability; it SHALL NOT silently produce inconsistent state.

---

### Requirement 9: Frontend Chat Interface

**User Story:** As a user, I want a web interface to register, log in, create rooms, invite users, send messages, and see live updates, so that I can use the chat system without a separate API client.

#### Acceptance Criteria

1. THE Frontend SHALL provide a registration form that submits credentials to the User_Service and displays validation errors inline.
2. WHEN a login request succeeds, THE Frontend SHALL store the returned JWT in browser session storage and redirect the user to the chat view only after the entire login request completes successfully without any errors; THE Frontend SHALL NOT store the JWT or redirect if any error occurs during login processing.
3. IF a login request fails, THE Frontend SHALL display the authentication error inline without clearing the username field.
4. THE Frontend SHALL display a list of Chat_Rooms the authenticated User is a member of.
5. WHEN a login request succeeds, THE Frontend SHALL open a single persistent Subscription connection to the Chat_Service that covers all Chat_Rooms the authenticated User is a member of; WHEN the user selects a Chat_Room, THE Frontend SHALL load the most recent 50 Messages for that room without opening an additional Subscription; IF the Subscription fails to open at login, THE Frontend SHALL display an error indicator.
6. WHEN a new Message arrives via Subscription, THE Frontend SHALL append the Message to the chat view in Sequence_Number order without requiring a page reload.
7. WHILE a send mutation is in flight, THE Frontend SHALL disable the send button; IF the mutation returns an error, THE Frontend SHALL display the error inline and re-enable the send button.
8. THE Frontend SHALL provide a form to invite another user to the current Chat_Room by entering a username or user ID; IF the username or user ID is not found, THE Frontend SHALL display a not-found error inline.
9. IF the JWT is absent or expired at any point during navigation, THE Frontend SHALL check JWT validity before rendering any chat view content and SHALL immediately redirect the user to the login page without rendering any chat view content.
10. WHEN the single Subscription connection is lost unexpectedly, THE Frontend SHALL attempt to re-establish the Subscription and display a reconnecting indicator to the user; WHEN the connection is restored, THE Frontend SHALL resume receiving Messages from all Chat_Rooms the User is a member of without requiring the user to navigate away or re-select any room.

---

### Requirement 10: Docker Compose Deployment

**User Story:** As a developer, I want to start the entire system with a single command, so that I can evaluate and test it locally without manual setup.

#### Acceptance Criteria

1. THE Docker_Compose_Setup SHALL define services for: PostgreSQL, Redis (Broker), User_Service (2 replicas), Chat_Service (2 replicas), and Frontend.
2. WHEN `docker-compose up` is executed from the repository root, THE Docker_Compose_Setup SHALL start all services and make the Frontend accessible at `http://localhost:3000` (HTTP 200) within 60 seconds, with no additional configuration required beyond having Docker and Docker Compose installed.
3. THE Docker_Compose_Setup SHALL use environment variables for all secrets and connection strings, with default values defined in the Compose file that are sufficient to start the system without any additional configuration.
4. THE Docker_Compose_Setup SHALL run database migrations as a prerequisite step before any backend service begins accepting traffic.
5. IF a database migration exits with a non-zero code, THE Docker_Compose_Setup SHALL not start the backend services; frontend and other non-backend services MAY start independently of migration status.
6. IF migration completes successfully but a backend service does not begin accepting traffic within 30 seconds, THE Docker_Compose_Setup SHALL mark that service as failed and SHALL immediately terminate that service process.

---

### Requirement 11: Testing

**User Story:** As a developer, I want automated tests covering the core flows, so that I can verify correctness and prevent regressions.

#### Acceptance Criteria

1. THE Chat_Service SHALL include unit tests for message ordering logic that verify, for any sequence of N concurrent send operations (N ≥ 2) targeting the same Chat_Room, the resulting Sequence_Numbers form a set of N distinct integers in strictly ascending order.
2. THE Chat_Service SHALL include integration tests for the send-message and message-history flows using a real PostgreSQL instance, covering both the success path and at least one authorization error path for each flow.
3. THE System SHALL include at least one end-to-end test that: creates two users, creates a chat room, invites the second user, sends a message as the first user, and asserts the second user receives the identical message via Subscription within 2 seconds (≤ 2.0 seconds) of sending.
4. FOR ALL valid Message inputs, THE Chat_Service message serialization SHALL satisfy the round-trip property: serializing then deserializing a Message SHALL produce an object where the ID, Sequence_Number, sender User ID, text body, and UTC timestamp fields are equal to those of the original Message.

---

### Requirement 12: Documentation

**User Story:** As a reviewer, I want a README that explains how to run the system and the key design decisions, so that I can evaluate the implementation without guessing.

#### Acceptance Criteria

1. THE README SHALL include step-by-step instructions to start the system, covering: Docker and Docker Compose prerequisites, the exact command to run (`docker-compose up`), and a verification step confirming the Frontend is reachable at the documented local port.
2. THE README SHALL describe the architecture, explicitly covering: the role of User_Service, Chat_Service, Frontend, PostgreSQL, and the Broker; how the Broker enables multi-instance fan-out for real-time delivery; and how Sequence_Numbers are assigned to guarantee message ordering across concurrent Instances.
3. THE README SHALL describe the testing approach and include the exact command to execute the test suite, along with a description of what a passing result looks like.
4. THE README SHALL document known trade-offs and limitations, including at minimum: the Sequence_Number assignment strategy and its consistency guarantees, and the dependency on the Broker for cross-instance correctness.

---

### Requirement 13: Password Management

**User Story:** As a registered user, I want to reset a forgotten password via email and change my current password while authenticated, so that I can maintain secure access to my account.

#### Acceptance Criteria

1. WHEN a password-reset request is received with a registered email address, THE User_Service SHALL generate a cryptographically random Reset_Token of at least 32 bytes, invalidate any prior unexpired Reset_Token for that User, store a bcrypt hash of the new Reset_Token alongside the target User ID and an expiry timestamp of 1 hour from generation, and return a success response without revealing whether the email address is registered.
2. WHEN a password-reset request is received with an email address that is not registered, THE User_Service SHALL return the same success response as criterion 1 and SHALL NOT reveal that the address is unregistered.
3. WHEN a Reset_Token is generated, THE User_Service SHALL instruct the Email_Service to deliver a reset email to the User's registered address containing a URL that embeds the plaintext Reset_Token; the email SHALL be dispatched within 30 seconds of token generation.
4. IF the Email_Service is unavailable or returns an error, THE User_Service SHALL return an error response to the caller and SHALL NOT dispatch the reset email or silently discard the failure.
5. WHEN a password-reset confirmation request is received with a valid, unexpired Reset_Token and a new password between 8 and 72 characters, THE User_Service SHALL update the User's password hash to a bcrypt hash of the new password, invalidate the Reset_Token so it cannot be reused, and return a success response.
6. WHEN a password-reset confirmation request is received with a Reset_Token that has expired or has already been used, THE User_Service SHALL return an invalid-or-expired-token error and SHALL NOT update any User's password.
7. WHEN a password-reset confirmation request is received with a new password shorter than 8 characters or longer than 72 characters, THE User_Service SHALL return a password-validation error and SHALL NOT update any User's password.
8. WHEN a password-reset confirmation request is received with a Reset_Token that does not match any stored token, THE User_Service SHALL return an invalid-or-expired-token error and SHALL NOT reveal whether the token ever existed.
9. THE User_Service SHALL expose the password-reset request and password-reset confirmation operations as GraphQL mutations accessible without authentication.
10. THE User_Service token validation SHALL accept a Reset_Token exactly once via the confirmation flow and SHALL reject any subsequent confirmation attempt using the same token with an invalid-or-expired-token error.
11. WHEN more than 5 password-reset requests are received from the same IP address within any 15-minute window, THE User_Service SHALL return a rate-limit error for subsequent requests in that window and SHALL NOT generate additional Reset_Tokens; both the rate-limit error response and the absence of token generation SHALL be enforced together.
12. WHEN an authenticated password-change mutation is received with the correct current password and a new password between 8 and 72 characters that differs from the current password, THE User_Service SHALL update the User's password hash to a bcrypt hash of the new password and return a success acknowledgement.
13. WHEN an authenticated password-change mutation is received with an incorrect current password, THE User_Service SHALL return an authentication error and SHALL NOT update the User's password.
14. WHEN an authenticated password-change mutation is received, THE User_Service SHALL validate the new password length (8–72 characters) before verifying the current password; IF the new password fails length validation, THE User_Service SHALL return a descriptive validation error and SHALL NOT update the User's password.
15. WHEN an authenticated password-change mutation is received with a new password identical to the current password, THE User_Service SHALL return a descriptive validation error and SHALL NOT update the User's password.
16. IF a password-change mutation is received without a valid JWT, THE User_Service SHALL return an authentication error and SHALL NOT update any User's password.
17. THE User_Service SHALL expose the password-change operation as an authenticated GraphQL mutation; the mutation SHALL accept the current password and the new password as arguments and SHALL NOT accept a User ID argument, deriving the target User exclusively from the JWT.
18. IF a password-change mutation is received with a valid JWT whose User ID does not correspond to an existing User record, THE User_Service SHALL return a not-found error and SHALL NOT update any User's password.

---

### Requirement 14: Account Deletion

**User Story:** As an authenticated user, I want to permanently delete my account, so that I can remove my presence from the system and have my personal data erased.

#### Acceptance Criteria

1. THE User_Service SHALL expose an `deleteAccount` operation as an authenticated GraphQL mutation; the mutation SHALL accept the User's current password as a confirmation argument and SHALL derive the target User exclusively from the JWT, without accepting a User ID argument.
2. WHEN an authenticated `deleteAccount` mutation is received with the correct current password, THE User_Service SHALL permanently delete the User record and return a success acknowledgement.
3. WHEN an authenticated `deleteAccount` mutation is received with an incorrect current password, THE User_Service SHALL return an authentication error and SHALL NOT delete the User record or perform any associated cleanup.
4. IF a `deleteAccount` mutation is received without a valid JWT, THE User_Service SHALL return an authentication error and SHALL NOT delete any User record.
5. WHEN a User record is deleted, THE User_Service SHALL invalidate all JWTs issued to that User by recording the User ID in a token-denylist; subsequent requests bearing a JWT whose subject matches the deleted User ID SHALL be rejected with an authentication error.
6. WHEN a User record is deleted, THE Chat_Service SHALL remove that User from all Chat_Room membership records; the User SHALL no longer appear as a member of any Chat_Room.
7. WHEN a User record is deleted, THE Chat_Service SHALL terminate all active Subscription connections belonging to that User within 5 seconds of deletion.
8. WHEN a User record is deleted, THE Chat_Service SHALL retain all Message records previously authored by that User; the sender reference on each retained Message SHALL be updated to a tombstone value (a reserved sentinel User ID representing a deleted user) so that chat history remains intact for remaining Chat_Room members.
9. WHEN an authenticated `deleteAccount` mutation is received and the User is the Room_Owner of one or more Chat_Rooms that contain other members, THE User_Service SHALL reject the deletion with a descriptive error and SHALL return the list of Chat_Room IDs that the User still owns; the User SHALL transfer or otherwise handle ownership of each such Chat_Room before the account can be deleted.
10. WHEN an authenticated `deleteAccount` mutation is received and the User is the Room_Owner of one or more Chat_Rooms that contain no other members, THE Chat_Service SHALL automatically delete those empty Chat_Rooms as part of the account deletion process; these empty rooms SHALL NOT block account deletion.
11. WHEN the `deleteAccount` mutation completes successfully, THE Frontend SHALL clear the JWT from browser session storage, clear all other session state, and redirect the user to the registration/login page.
12. IF the `deleteAccount` mutation returns an error, THE Frontend SHALL display the error inline and SHALL NOT clear session storage or redirect the user.

---

### Requirement 15: Room Roles (Admin Tier)

**User Story:** As a room owner, I want to promote trusted members to an Admin role, so that they can help manage the room by adding and removing members without having full owner privileges.

#### Acceptance Criteria

1. THE Chat_Service SHALL support three Room_Role tiers for each Chat_Room membership: Owner (highest privilege), Admin, and Member (lowest privilege); exactly one User per Chat_Room SHALL hold the Owner role at any time.
2. WHEN an authenticated `grantAdmin` mutation is received from the Room_Owner of a Chat_Room targeting a current Member of that Chat_Room, THE Chat_Service SHALL promote the target User's Room_Role from Member to Admin and return the updated membership record.
3. WHEN an authenticated `grantAdmin` mutation is received from a User who is not the Room_Owner of the target Chat_Room, THE Chat_Service SHALL return an authorization error and SHALL NOT change any membership role.
4. WHEN an authenticated `grantAdmin` mutation is received targeting a User who is already an Admin of that Chat_Room, THE Chat_Service SHALL return a descriptive error indicating the user is already an Admin.
5. WHEN an authenticated `grantAdmin` mutation is received targeting the Room_Owner, THE Chat_Service SHALL return a validation error indicating the owner cannot be assigned the Admin role.
6. WHEN an authenticated `revokeAdmin` mutation is received from the Room_Owner of a Chat_Room targeting a current Admin of that Chat_Room, THE Chat_Service SHALL demote the target User's Room_Role from Admin to Member and return the updated membership record.
7. WHEN an authenticated `revokeAdmin` mutation is received from a User who is not the Room_Owner of the target Chat_Room, THE Chat_Service SHALL return an authorization error and SHALL NOT change any membership role.
8. WHEN an authenticated `revokeAdmin` mutation is received targeting a User who is not currently an Admin of that Chat_Room, THE Chat_Service SHALL return a descriptive error indicating the user is not an Admin.
9. IF a `grantAdmin` or `revokeAdmin` mutation is received without a valid JWT, THE Chat_Service SHALL return an authentication error.
10. WHEN a `grantAdmin` or `revokeAdmin` mutation is received targeting a User ID that is not a member of the Chat_Room, THE Chat_Service SHALL return a not-found error.

---

### Requirement 16: Ownership Transfer

**User Story:** As a room owner, I want to transfer ownership of my chat room to another member, so that I can hand over management responsibilities when I no longer want to maintain the room.

#### Acceptance Criteria

1. THE Chat_Service SHALL expose a `transferOwnership` mutation as an authenticated GraphQL mutation accepting a Chat_Room ID and a target User ID.
2. WHEN an authenticated `transferOwnership` mutation is received from the Room_Owner of a Chat_Room targeting a User who is a current member of that Chat_Room, THE Chat_Service SHALL assign the Owner role to the target User and demote the previous Room_Owner to the Member role (not Admin); the Chat_Service SHALL return the updated Chat_Room record reflecting the new owner.
3. WHEN an authenticated `transferOwnership` mutation is received from a User who is not the Room_Owner of the target Chat_Room, THE Chat_Service SHALL return an authorization error and SHALL NOT change ownership.
4. WHEN an authenticated `transferOwnership` mutation is received targeting a User who is not a current member of the Chat_Room, THE Chat_Service SHALL return a validation error indicating the target must be an existing member.
5. WHEN an authenticated `transferOwnership` mutation is received targeting the current Room_Owner (self-transfer), THE Chat_Service SHALL return a validation error indicating ownership cannot be transferred to oneself.
6. IF a `transferOwnership` mutation is received without a valid JWT, THE Chat_Service SHALL return an authentication error.
7. WHEN ownership is transferred, THE Chat_Service SHALL execute the role change atomically; at no point SHALL a Chat_Room have zero owners or two owners simultaneously.

---

### Requirement 17: Remove Member

**User Story:** As a room owner or admin, I want to remove a member from the chat room, so that I can moderate who participates in the conversation.

#### Acceptance Criteria

1. THE Chat_Service SHALL expose a `removeMember` mutation as an authenticated GraphQL mutation accepting a Chat_Room ID and a target User ID.
2. WHEN an authenticated `removeMember` mutation is received from the Room_Owner of a Chat_Room targeting any non-owner member (Admin or Member), THE Chat_Service SHALL remove the target User from the Chat_Room's membership and return a success acknowledgement.
3. WHEN an authenticated `removeMember` mutation is received from an Admin of a Chat_Room targeting a User whose Room_Role is Member, THE Chat_Service SHALL remove the target User from the Chat_Room's membership and return a success acknowledgement.
4. WHEN an authenticated `removeMember` mutation is received from an Admin of a Chat_Room targeting a User whose Room_Role is Admin or Owner, THE Chat_Service SHALL return an authorization error and SHALL NOT remove the target User.
5. WHEN an authenticated `removeMember` mutation is received from a User whose Room_Role is Member (not Admin or Owner), THE Chat_Service SHALL return an authorization error and SHALL NOT remove any User.
6. WHEN an authenticated `removeMember` mutation is received where the target User ID is the same as the requesting User (self-removal), THE Chat_Service SHALL return a validation error indicating that a user cannot remove themselves; a separate leave-room operation is required.
7. WHEN an authenticated `removeMember` mutation is received targeting the Room_Owner, THE Chat_Service SHALL return an authorization error indicating the owner cannot be removed.
8. WHEN an authenticated `removeMember` mutation is received targeting a User who is not a member of the Chat_Room, THE Chat_Service SHALL return a not-found error.
9. IF a `removeMember` mutation is received without a valid JWT, THE Chat_Service SHALL return an authentication error.
10. WHEN a member is removed from a Chat_Room, THE Chat_Service SHALL cease delivering Messages from that Chat_Room to any active Subscription belonging to the removed User.

---

### Requirement 18: Account Deletion Gating by Owned Rooms

**User Story:** As a system administrator, I want account deletion to be blocked when the user still owns rooms with other members, so that chat rooms are never left without an owner and members are not disrupted.

#### Acceptance Criteria

1. WHEN an authenticated `deleteAccount` mutation is received and the User is the Room_Owner of one or more Chat_Rooms that have at least one other member, THE User_Service SHALL reject the deletion request with a descriptive error.
2. WHEN the deletion is rejected due to owned rooms, THE User_Service SHALL include in the error response the list of Chat_Room IDs that the User still owns and that contain other members, so the User can transfer ownership before retrying.
3. WHEN an authenticated `deleteAccount` mutation is received and the User is the Room_Owner of one or more Chat_Rooms that contain no other members (the User is the sole member), THE Chat_Service SHALL delete those Chat_Rooms automatically as part of the account deletion flow; these empty rooms SHALL NOT block the deletion.
4. WHEN an authenticated `deleteAccount` mutation is received and the User does not own any Chat_Rooms (or all owned rooms are empty and will be auto-deleted), THE User_Service SHALL proceed with account deletion as defined in Requirement 14.
5. THE User_Service SHALL evaluate ownership gating before performing any destructive operations; IF the gating check fails, no data SHALL be deleted or modified.
6. WHEN the Frontend receives an account-deletion-blocked error with a list of owned room IDs, THE Frontend SHALL display the list of rooms that must be transferred and SHALL NOT clear session storage or redirect the user.
