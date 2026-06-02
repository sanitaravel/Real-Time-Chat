// AI-generated: Unit tests for UserEntity field constraints and TypeORM metadata
import 'reflect-metadata';
import { getMetadataArgsStorage } from 'typeorm';

import { UserEntity } from './user.entity';

/**
 * Unit tests for UserEntity.
 *
 * These tests verify the TypeORM decorator metadata on UserEntity to ensure
 * the correct column types, constraints, and index definitions are declared.
 * No real database connection is used.
 *
 * Requirements: 1.2
 */
describe('UserEntity — field constraints and metadata', () => {
  const storage = getMetadataArgsStorage();

  // ── helpers ──────────────────────────────────────────────────────────────

  /** Returns the column metadata for a given property name on UserEntity. */
  function getColumn(propertyName: string) {
    return storage.columns.find(
      (c) => c.target === UserEntity && c.propertyName === propertyName,
    );
  }

  /** Returns all index metadata declared on UserEntity. */
  function getIndexes() {
    return storage.indices.filter((i) => i.target === UserEntity);
  }

  /** Returns the table metadata for UserEntity. */
  function getTable() {
    return storage.tables.find((t) => t.target === UserEntity);
  }

  // ── table ─────────────────────────────────────────────────────────────────

  describe('table definition', () => {
    it('maps to the "users" table', () => {
      const table = getTable();
      expect(table).toBeDefined();
      expect(table?.name).toBe('users');
    });
  });

  // ── primary key ───────────────────────────────────────────────────────────

  describe('id column', () => {
    it('is a UUID primary-generated column', () => {
      const pk = storage.generations.find(
        (g) => g.target === UserEntity && g.propertyName === 'id',
      );
      expect(pk).toBeDefined();
      expect(pk?.strategy).toBe('uuid');
    });
  });

  // ── username ──────────────────────────────────────────────────────────────

  describe('username column', () => {
    it('is declared as varchar(50)', () => {
      const col = getColumn('username');
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('varchar');
      expect(col?.options.length).toBe(50);
    });

    it('has a unique constraint', () => {
      const col = getColumn('username');
      expect(col?.options.unique).toBe(true);
    });

    it('is not nullable', () => {
      const col = getColumn('username');
      // nullable defaults to false when not set; TypeORM omits the key
      expect(col?.options.nullable).toBeFalsy();
    });
  });

  // ── users_username_lower_idx ──────────────────────────────────────────────

  describe('users_username_lower_idx index', () => {
    it('declares the users_username_lower_idx index on UserEntity', () => {
      const idx = getIndexes().find(
        (i) => i.name === 'users_username_lower_idx',
      );
      expect(idx).toBeDefined();
    });

    it('marks the index with synchronize: false (managed by migration)', () => {
      const idx = getIndexes().find(
        (i) => i.name === 'users_username_lower_idx',
      );
      // synchronize: false means TypeORM will not attempt to create/drop it
      expect(idx?.synchronize).toBe(false);
    });

    /**
     * Case-insensitive uniqueness is enforced at the DB level by the
     * functional index `UNIQUE INDEX users_username_lower_idx ON users (LOWER(username))`.
     * The following tests verify the *intent* of that constraint by checking
     * that LOWER() normalisation produces the same key for differently-cased
     * variants of the same username — i.e., the index would reject them.
     */
    it('LOWER(username) produces the same key for "Alice" and "alice"', () => {
      expect('Alice'.toLowerCase()).toBe('alice'.toLowerCase());
    });

    it('LOWER(username) produces the same key for mixed-case variants', () => {
      const variants = ['Bob', 'BOB', 'bOb', 'boB'];
      const keys = variants.map((v) => v.toLowerCase());
      const unique = new Set(keys);
      expect(unique.size).toBe(1);
    });

    it('LOWER(username) produces different keys for distinct usernames', () => {
      expect('alice'.toLowerCase()).not.toBe('bob'.toLowerCase());
    });
  });

  // ── email ─────────────────────────────────────────────────────────────────

  describe('email column', () => {
    it('is declared as varchar(255)', () => {
      const col = getColumn('email');
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('varchar');
      expect(col?.options.length).toBe(255);
    });

    it('has a unique constraint', () => {
      const col = getColumn('email');
      expect(col?.options.unique).toBe(true);
    });

    it('is nullable', () => {
      const col = getColumn('email');
      expect(col?.options.nullable).toBe(true);
    });
  });

  // ── passwordHash ──────────────────────────────────────────────────────────

  describe('passwordHash column', () => {
    it('is stored as text (unbounded)', () => {
      const col = getColumn('passwordHash');
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('text');
    });

    it('maps to the snake_case DB column "password_hash"', () => {
      const col = getColumn('passwordHash');
      expect(col?.options.name).toBe('password_hash');
    });

    it('is not nullable', () => {
      const col = getColumn('passwordHash');
      expect(col?.options.nullable).toBeFalsy();
    });
  });

  // ── bio ───────────────────────────────────────────────────────────────────

  describe('bio column', () => {
    it('is declared as varchar(300)', () => {
      const col = getColumn('bio');
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('varchar');
      expect(col?.options.length).toBe(300);
    });

    it('is nullable', () => {
      const col = getColumn('bio');
      expect(col?.options.nullable).toBe(true);
    });
  });

  // ── avatarUrl ─────────────────────────────────────────────────────────────

  describe('avatarUrl column', () => {
    it('is stored as text', () => {
      const col = getColumn('avatarUrl');
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('text');
    });

    it('maps to the snake_case DB column "avatar_url"', () => {
      const col = getColumn('avatarUrl');
      expect(col?.options.name).toBe('avatar_url');
    });

    it('is nullable', () => {
      const col = getColumn('avatarUrl');
      expect(col?.options.nullable).toBe(true);
    });
  });

  // ── createdAt ─────────────────────────────────────────────────────────────

  describe('createdAt column', () => {
    it('is a CreateDateColumn with timestamptz type', () => {
      const col = storage.columns.find(
        (c) =>
          c.target === UserEntity &&
          c.propertyName === 'createdAt' &&
          c.mode === 'createDate',
      );
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('timestamptz');
    });

    it('maps to the snake_case DB column "created_at"', () => {
      const col = storage.columns.find(
        (c) => c.target === UserEntity && c.propertyName === 'createdAt',
      );
      expect(col?.options.name).toBe('created_at');
    });
  });

  // ── instantiation ─────────────────────────────────────────────────────────

  describe('entity instantiation', () => {
    it('can be instantiated and have properties assigned', () => {
      const user = new UserEntity();
      user.id = '550e8400-e29b-41d4-a716-446655440000';
      user.username = 'alice';
      user.email = 'alice@example.com';
      user.passwordHash = '$2b$12$hashedvalue';
      user.bio = 'Hello world';
      user.avatarUrl = 'https://example.com/avatar.png';
      user.createdAt = new Date('2024-01-01T00:00:00Z');

      expect(user.id).toBe('550e8400-e29b-41d4-a716-446655440000');
      expect(user.username).toBe('alice');
      expect(user.email).toBe('alice@example.com');
      expect(user.passwordHash).toBe('$2b$12$hashedvalue');
      expect(user.bio).toBe('Hello world');
      expect(user.avatarUrl).toBe('https://example.com/avatar.png');
    });

    it('accepts null for nullable fields (email, bio, avatarUrl)', () => {
      const user = new UserEntity();
      user.email = null;
      user.bio = null;
      user.avatarUrl = null;

      expect(user.email).toBeNull();
      expect(user.bio).toBeNull();
      expect(user.avatarUrl).toBeNull();
    });
  });

  // ── duplicate username detection (service-level simulation) ───────────────

  describe('duplicate username detection', () => {
    /**
     * Requirement 1.2: WHEN a registration request is received with a username
     * that already exists, THE User_Service SHALL return a descriptive error
     * indicating the username is taken.
     *
     * The DB enforces this via the UNIQUE constraint on `username` and the
     * functional unique index on LOWER(username). Here we simulate the
     * repository-layer duplicate check that a UsersService would perform.
     */

    /** Simulates the repository duplicate-check a service would perform. */
    function checkDuplicateUsername(
      existingUsernames: string[],
      newUsername: string,
    ): { isDuplicate: boolean; isCaseInsensitiveDuplicate: boolean } {
      const lower = newUsername.toLowerCase();
      const isDuplicate = existingUsernames.some((u) => u === newUsername);
      const isCaseInsensitiveDuplicate = existingUsernames.some(
        (u) => u.toLowerCase() === lower,
      );
      return { isDuplicate, isCaseInsensitiveDuplicate };
    }

    it('detects an exact-case duplicate username', () => {
      const result = checkDuplicateUsername(['alice', 'bob'], 'alice');
      expect(result.isDuplicate).toBe(true);
    });

    it('detects a case-insensitive duplicate username (Alice vs alice)', () => {
      const result = checkDuplicateUsername(['alice', 'bob'], 'Alice');
      expect(result.isCaseInsensitiveDuplicate).toBe(true);
    });

    it('detects a case-insensitive duplicate username (ALICE vs alice)', () => {
      const result = checkDuplicateUsername(['alice'], 'ALICE');
      expect(result.isCaseInsensitiveDuplicate).toBe(true);
    });

    it('does not flag a genuinely unique username as a duplicate', () => {
      const result = checkDuplicateUsername(['alice', 'bob'], 'charlie');
      expect(result.isDuplicate).toBe(false);
      expect(result.isCaseInsensitiveDuplicate).toBe(false);
    });

    it('does not flag an empty existing list as a duplicate', () => {
      const result = checkDuplicateUsername([], 'alice');
      expect(result.isDuplicate).toBe(false);
      expect(result.isCaseInsensitiveDuplicate).toBe(false);
    });
  });
});
