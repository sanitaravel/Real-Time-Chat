// AI-generated: RoomDetailsDialog — tabbed dialog for room settings, inviting users, and managing members/roles

import { useLazyQuery, useMutation, useQuery } from '@apollo/client';
import { useCallback, useRef, useState } from 'react';
import { getToken, decodeTokenPayload } from '../lib/auth';
import type { ChatRoom } from '../graphql/chat';
import { MY_ROOMS_QUERY } from '../graphql/chat';
import {
  USER_BY_USERNAME_QUERY,
  USER_BY_ID_QUERY,
  type UserByUsernameData,
  type UserByUsernameVariables,
  type UserByIdData,
  type UserByIdVariables,
} from '../graphql/user';
import {
  GRANT_ADMIN_MUTATION,
  INVITE_USER_MUTATION,
  LEAVE_ROOM_MUTATION,
  DELETE_ROOM_MUTATION,
  REMOVE_MEMBER_MUTATION,
  REVOKE_ADMIN_MUTATION,
  ROOM_MEMBERS_QUERY,
  TRANSFER_OWNERSHIP_MUTATION,
  UPDATE_ROOM_MUTATION,
  type InviteUserInputVariables,
  type RoomMember,
  type RoomMembersData,
  type RoomMembersVariables,
  type RoomRole,
  type RoomUserInputVariables,
  type UpdateRoomVariables,
} from '../graphql/room-management';

/** UUID v4 pattern */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Tab = 'settings' | 'invite' | 'members';

interface RoomDetailsDialogProps {
  readonly room: ChatRoom;
}

/**
 * Dialog for managing room details: settings (name/description/avatar),
 * inviting users, and managing member roles.
 */
export function RoomDetailsDialog({ room }: RoomDetailsDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('settings');

  const openDialog = useCallback(() => {
    setIsOpen(true);
    setActiveTab('settings');
  }, []);

  const closeDialog = useCallback(() => {
    setIsOpen(false);
  }, []);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) closeDialog();
    },
    [closeDialog],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') closeDialog();
    },
    [closeDialog],
  );

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="p-2 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
        aria-label="Room details"
        title="Room details"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5" aria-hidden="true">
          <path fillRule="evenodd" d="M7.84 1.804A1 1 0 0 1 8.82 1h2.36a1 1 0 0 1 .98.804l.331 1.652a6.993 6.993 0 0 1 1.929 1.115l1.598-.54a1 1 0 0 1 1.186.447l1.18 2.044a1 1 0 0 1-.205 1.251l-1.267 1.113a7.047 7.047 0 0 1 0 2.228l1.267 1.113a1 1 0 0 1 .206 1.25l-1.18 2.045a1 1 0 0 1-1.187.447l-1.598-.54a6.993 6.993 0 0 1-1.929 1.115l-.33 1.652a1 1 0 0 1-.98.804H8.82a1 1 0 0 1-.98-.804l-.331-1.652a6.993 6.993 0 0 1-1.929-1.115l-1.598.54a1 1 0 0 1-1.186-.447l-1.18-2.044a1 1 0 0 1 .205-1.251l1.267-1.114a7.05 7.05 0 0 1 0-2.227L1.821 7.773a1 1 0 0 1-.206-1.25l1.18-2.045a1 1 0 0 1 1.187-.447l1.598.54A6.992 6.992 0 0 1 7.51 3.456l.33-1.652ZM10 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" clipRule="evenodd" />
        </svg>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onClick={handleBackdropClick}
          onKeyDown={handleKeyDown}
          role="presentation"
        >
          <dialog
            open
            className="relative w-full max-w-lg max-h-[80vh] flex flex-col rounded-lg bg-white dark:bg-gray-800 shadow-xl overflow-hidden"
            aria-labelledby="room-details-title"
            aria-modal="true"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
              <h2 id="room-details-title" className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {room.name}
              </h2>
              <button
                type="button"
                onClick={closeDialog}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-200 dark:border-gray-700" role="tablist">
              {(['settings', 'invite', 'members'] as Tab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 px-4 py-2.5 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 ${
                    activeTab === tab
                      ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                  }`}
                >
                  {tab === 'settings' ? 'Settings' : tab === 'invite' ? 'Invite' : 'Members'}
                </button>
              ))}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto p-4">
              {activeTab === 'settings' && <SettingsTab room={room} onClose={closeDialog} />}
              {activeTab === 'invite' && <InviteTab roomId={room.id} />}
              {activeTab === 'members' && <MembersTab room={room} />}
            </div>
          </dialog>
        </div>
      )}
    </>
  );
}


// ── Settings Tab ─────────────────────────────────────────────────────────────

function SettingsTab({ room, onClose }: { room: ChatRoom; onClose: () => void }) {
  const [description, setDescription] = useState(room.description ?? '');
  const [avatarUrl, setAvatarUrl] = useState(room.avatarUrl ?? '');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'leave' | 'delete' | null>(null);

  const currentUserId = getCurrentUserId();
  const isOwner = currentUserId === room.ownerId;

  const [updateRoom, { loading }] = useMutation(UPDATE_ROOM_MUTATION, {
    refetchQueries: [{ query: MY_ROOMS_QUERY }],
  });

  const [leaveRoom, { loading: leaving }] = useMutation(LEAVE_ROOM_MUTATION, {
    refetchQueries: [{ query: MY_ROOMS_QUERY }],
  });

  const [deleteRoom, { loading: deleting }] = useMutation(DELETE_ROOM_MUTATION, {
    refetchQueries: [{ query: MY_ROOMS_QUERY }],
  });

  const handleSave = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      setSuccess(null);

      // Validate description length
      if ([...description].length > 300) {
        setError('Description must be at most 300 characters.');
        return;
      }

      // Validate avatar URL
      if (avatarUrl && !/^https?:\/\/.+/i.test(avatarUrl)) {
        setError('Avatar URL must be a valid absolute URL.');
        return;
      }
      if (avatarUrl.length > 2048) {
        setError('Avatar URL must be at most 2048 characters.');
        return;
      }

      const vars: UpdateRoomVariables = {
        input: {
          roomId: room.id,
          ...(description !== (room.description ?? '') ? { description } : {}),
          ...(avatarUrl !== (room.avatarUrl ?? '') ? { avatarUrl } : {}),
        },
      };

      // Must have at least one field
      if (!('description' in vars.input) && !('avatarUrl' in vars.input)) {
        setSuccess('No changes to save.');
        return;
      }

      try {
        await updateRoom({ variables: vars });
        setSuccess('Room updated!');
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to update room.');
      }
    },
    [description, avatarUrl, room, updateRoom],
  );

  const handleConfirmAction = useCallback(async () => {
    setError(null);
    try {
      if (confirmAction === 'leave') {
        await leaveRoom({ variables: { roomId: room.id } });
      } else if (confirmAction === 'delete') {
        await deleteRoom({ variables: { roomId: room.id } });
      }
      setConfirmAction(null);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed.');
      setConfirmAction(null);
    }
  }, [confirmAction, room.id, leaveRoom, deleteRoom, onClose]);

  if (!isOwner) {
    return (
      <div className="space-y-4">
        <div>
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Description</p>
          <p className="text-sm text-gray-900 dark:text-gray-100">{room.description || '—'}</p>
        </div>
        {room.avatarUrl && (
          <div>
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Avatar</p>
            <img src={room.avatarUrl} alt="" className="w-12 h-12 rounded-full object-cover mt-1" />
          </div>
        )}
        {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}

        {/* Leave Room (non-owner) */}
        <div className="pt-4 border-t border-gray-200 dark:border-gray-700">
          <button
            type="button"
            onClick={() => setConfirmAction('leave')}
            disabled={leaving}
            className="w-full px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 border border-red-300 dark:border-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            {leaving ? 'Leaving...' : 'Leave Room'}
          </button>
        </div>

        {/* Confirm dialog */}
        {confirmAction && (
          <ConfirmOverlay
            message={confirmAction === 'leave' ? 'Are you sure you want to leave this room?' : 'Are you sure you want to permanently delete this room? All messages will be lost.'}
            confirmLabel={confirmAction === 'leave' ? 'Leave' : 'Delete'}
            onConfirm={handleConfirmAction}
            onCancel={() => setConfirmAction(null)}
          />
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} noValidate className="space-y-4">
      <div>
        <label htmlFor="room-desc" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          Description
        </label>
        <textarea
          id="room-desc"
          value={description}
          onChange={(e) => { setDescription(e.target.value); setError(null); setSuccess(null); }}
          rows={3}
          placeholder="What's this room about?"
          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-vertical"
          disabled={loading}
        />
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{[...description].length} / 300</p>
      </div>
      <div>
        <label htmlFor="room-avatar" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          Avatar URL
        </label>
        <input
          id="room-avatar"
          type="url"
          value={avatarUrl}
          onChange={(e) => { setAvatarUrl(e.target.value); setError(null); setSuccess(null); }}
          placeholder="https://example.com/avatar.png"
          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          disabled={loading}
        />
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
      {success && <p className="text-sm text-green-600 dark:text-green-400" role="status">{success}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {loading ? 'Saving...' : 'Save Settings'}
      </button>

      {/* Danger zone for owner */}
      <div className="pt-4 mt-4 border-t border-gray-200 dark:border-gray-700 space-y-2">
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Danger Zone</p>
        <button
          type="button"
          onClick={() => setConfirmAction('leave')}
          disabled={leaving}
          className="w-full px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 border border-red-300 dark:border-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
        >
          {leaving ? 'Leaving...' : 'Leave Room (transfer ownership)'}
        </button>
        <button
          type="button"
          onClick={() => setConfirmAction('delete')}
          disabled={deleting}
          className="w-full px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:bg-red-400 disabled:cursor-not-allowed rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
        >
          {deleting ? 'Deleting...' : 'Delete Room'}
        </button>
      </div>

      {/* Confirm dialog */}
      {confirmAction && (
        <ConfirmOverlay
          message={confirmAction === 'leave' ? 'Are you sure you want to leave? Ownership will be transferred to the next admin or member.' : 'Are you sure you want to permanently delete this room? All messages will be lost.'}
          confirmLabel={confirmAction === 'leave' ? 'Leave' : 'Delete'}
          onConfirm={handleConfirmAction}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </form>
  );
}

// ── Confirm Overlay ──────────────────────────────────────────────────────────

function ConfirmOverlay({
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
      <div className="w-full max-w-sm p-5 rounded-lg bg-white dark:bg-gray-800 shadow-xl">
        <p className="text-sm text-gray-900 dark:text-gray-100 mb-4">{message}</p>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-400"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Invite Tab ───────────────────────────────────────────────────────────────

function InviteTab({ roomId }: { roomId: string }) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [lookupUser] = useLazyQuery<UserByUsernameData, UserByUsernameVariables>(
    USER_BY_USERNAME_QUERY,
    { fetchPolicy: 'network-only' },
  );

  const [inviteUser] = useMutation(INVITE_USER_MUTATION);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = input.trim();
      if (!trimmed) {
        setError('Please enter a username or user ID.');
        return;
      }

      setError(null);
      setSuccess(null);
      setIsProcessing(true);

      try {
        let userId: string;

        if (UUID_PATTERN.test(trimmed)) {
          userId = trimmed;
        } else {
          const { data, error: queryError } = await lookupUser({ variables: { username: trimmed } });
          if (queryError) { setError(queryError.message); setIsProcessing(false); return; }
          if (!data?.userByUsername) { setError(`User "${trimmed}" not found.`); setIsProcessing(false); return; }
          userId = data.userByUsername.id;
        }

        const vars: InviteUserInputVariables = { input: { roomId, userId } };
        await inviteUser({ variables: vars });
        setSuccess(`User invited successfully!`);
        setInput('');
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to invite user.');
      } finally {
        setIsProcessing(false);
      }
    },
    [input, roomId, lookupUser, inviteUser],
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="invite-input" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          Username or User ID
        </label>
        <input
          ref={inputRef}
          id="invite-input"
          type="text"
          value={input}
          onChange={(e) => { setInput(e.target.value); setError(null); setSuccess(null); }}
          placeholder="Enter username or user ID"
          className={`w-full px-3 py-2 border rounded-md text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            error ? 'border-red-500 dark:border-red-400' : 'border-gray-300 dark:border-gray-600'
          }`}
          disabled={isProcessing}
        />
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
      {success && <p className="text-sm text-green-600 dark:text-green-400" role="status">{success}</p>}
      <button
        type="submit"
        disabled={isProcessing}
        className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {isProcessing ? 'Inviting...' : 'Invite User'}
      </button>
    </form>
  );
}

// ── Members Tab ──────────────────────────────────────────────────────────────

function MembersTab({ room }: { room: ChatRoom }) {
  const currentUserId = getCurrentUserId();

  const { data, loading, refetch } = useQuery<RoomMembersData, RoomMembersVariables>(
    ROOM_MEMBERS_QUERY,
    { variables: { roomId: room.id }, fetchPolicy: 'network-only', pollInterval: 5000 },
  );

  const [grantAdmin] = useMutation(GRANT_ADMIN_MUTATION);
  const [revokeAdmin] = useMutation(REVOKE_ADMIN_MUTATION);
  const [transferOwnership] = useMutation(TRANSFER_OWNERSHIP_MUTATION, {
    refetchQueries: [{ query: MY_ROOMS_QUERY }],
  });
  const [removeMember] = useMutation(REMOVE_MEMBER_MUTATION, {
    refetchQueries: [{ query: MY_ROOMS_QUERY }],
  });

  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    action: 'transfer' | 'remove';
    member: RoomMember;
    message: string;
  } | null>(null);

  const executeAction = useCallback(
    async (action: 'grant' | 'revoke' | 'transfer' | 'remove', member: RoomMember) => {
      setActionError(null);
      const vars: RoomUserInputVariables = { input: { roomId: room.id, userId: member.userId } };

      try {
        if (action === 'grant') await grantAdmin({ variables: vars });
        else if (action === 'revoke') await revokeAdmin({ variables: vars });
        else if (action === 'transfer') await transferOwnership({ variables: vars });
        else if (action === 'remove') await removeMember({ variables: vars });
        await refetch();
      } catch (err: unknown) {
        setActionError(err instanceof Error ? err.message : 'Action failed.');
      }
    },
    [room.id, grantAdmin, revokeAdmin, transferOwnership, removeMember, refetch],
  );

  const handleAction = useCallback(
    (action: 'grant' | 'revoke' | 'transfer' | 'remove', member: RoomMember) => {
      if (action === 'transfer') {
        setConfirmState({ action, member, message: 'Transfer ownership to this user? You will become a regular member.' });
      } else if (action === 'remove') {
        setConfirmState({ action, member, message: 'Remove this member from the room?' });
      } else {
        void executeAction(action, member);
      }
    },
    [executeAction],
  );

  const handleConfirm = useCallback(() => {
    if (confirmState) {
      void executeAction(confirmState.action, confirmState.member);
      setConfirmState(null);
    }
  }, [confirmState, executeAction]);

  const handleCancel = useCallback(() => {
    setConfirmState(null);
  }, []);

  if (loading && !data) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">Loading members...</p>;
  }

  const members = data?.roomMembers ?? [];
  const callerRole: RoomRole = members.find((m) => m.userId === currentUserId)?.role ?? 'MEMBER';
  // Derive ownership from the live members data (more up-to-date than room.ownerId prop)
  const isOwnerLive = callerRole === 'OWNER';

  return (
    <div className="space-y-3">
      {actionError && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{actionError}</p>}
      {members.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">No members found.</p>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
            <th className="pb-2 font-medium">Username</th>
            <th className="pb-2 font-medium">Role</th>
            <th className="pb-2 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
          {members.map((member) => (
            <MemberRow
              key={member.userId}
              member={member}
              callerRole={callerRole}
              isOwner={isOwnerLive}
              isSelf={member.userId === currentUserId}
              onAction={handleAction}
            />
          ))}
        </tbody>
      </table>

      {/* Styled confirmation dialog */}
      {confirmState && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
          <div className="w-full max-w-sm p-5 rounded-lg bg-white dark:bg-gray-800 shadow-xl">
            <p className="text-sm text-gray-900 dark:text-gray-100 mb-4">
              {confirmState.message}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={handleCancel}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-400"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Member Row ───────────────────────────────────────────────────────────────

/** Tombstone sentinel UUID used for deleted users */
const TOMBSTONE_SENTINEL_UUID = '00000000-0000-0000-0000-000000000000';

function MemberRow({
  member,
  callerRole,
  isOwner,
  isSelf,
  onAction,
}: {
  member: RoomMember;
  callerRole: RoomRole;
  isOwner: boolean;
  isSelf: boolean;
  onAction: (action: 'grant' | 'revoke' | 'transfer' | 'remove', member: RoomMember) => void;
}) {
  const roleBadge = getRoleBadge(member.role);
  const isDeletedUser = member.userId === TOMBSTONE_SENTINEL_UUID;

  // Resolve username from userId via the User Service (skip for deleted users)
  const { data: userData } = useQuery<UserByIdData, UserByIdVariables>(
    USER_BY_ID_QUERY,
    { variables: { id: member.userId }, skip: isDeletedUser },
  );
  const username = isDeletedUser
    ? 'Deleted user'
    : userData?.userById?.username ?? 'Deleted user';

  // Permission matrix for actions:
  // Owner: can promote/demote/transfer/remove any non-owner, non-self member
  // Admin: can remove Members only (not other Admins or Owner)
  const canManageRoles = isOwner && !isSelf && member.role !== 'OWNER';
  const canRemove =
    !isSelf &&
    member.role !== 'OWNER' &&
    (isOwner || (callerRole === 'ADMIN' && member.role === 'MEMBER'));

  return (
    <tr className="py-2">
      <td className="py-2 text-gray-900 dark:text-gray-100">
        {username}
        {isSelf && <span className="text-xs text-gray-400 ml-1">(you)</span>}
      </td>
      <td className="py-2">
        <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${roleBadge}`}>
          {member.role}
        </span>
      </td>
      <td className="py-2 text-right">
        {(canManageRoles || canRemove) && (
          <div className="flex items-center justify-end gap-1">
            {canManageRoles && member.role === 'MEMBER' && (
              <button
                type="button"
                onClick={() => onAction('grant', member)}
                className="text-xs px-2 py-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-gray-700 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                title="Promote to Admin"
              >
                ↑ Admin
              </button>
            )}
            {canManageRoles && member.role === 'ADMIN' && (
              <button
                type="button"
                onClick={() => onAction('revoke', member)}
                className="text-xs px-2 py-1 text-yellow-600 dark:text-yellow-400 hover:bg-yellow-50 dark:hover:bg-gray-700 rounded focus:outline-none focus:ring-1 focus:ring-yellow-500"
                title="Demote to Member"
              >
                ↓ Member
              </button>
            )}
            {canManageRoles && (
              <button
                type="button"
                onClick={() => onAction('transfer', member)}
                className="text-xs px-2 py-1 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-gray-700 rounded focus:outline-none focus:ring-1 focus:ring-purple-500"
                title="Transfer Ownership"
              >
                👑
              </button>
            )}
            {canRemove && (
              <button
                type="button"
                onClick={() => onAction('remove', member)}
                className="text-xs px-2 py-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-gray-700 rounded focus:outline-none focus:ring-1 focus:ring-red-500"
                title="Remove from room"
              >
                ✕
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function getCurrentUserId(): string | null {
  const token = getToken();
  if (!token) return null;
  const payload = decodeTokenPayload(token);
  return payload && typeof payload['sub'] === 'string' ? (payload['sub'] as string) : null;
}

function getRoleBadge(role: RoomRole): string {
  switch (role) {
    case 'OWNER':
      return 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300';
    case 'ADMIN':
      return 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300';
    case 'MEMBER':
      return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
  }
}
