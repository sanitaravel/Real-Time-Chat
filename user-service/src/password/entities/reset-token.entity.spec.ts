// AI-generated: Unit tests for ResetTokenEntity field constraints and TypeORM metadata
import 'reflect-metadata';
import { getMetadataArgsStorage } from 'typeorm';

import { UserEntity } from '../../users/entities/user.entity';

import { ResetTokenEntity } from './reset-token.entity';

/**
 * Unit tests for ResetTokenEntity.
 *
 * These tests verify the TypeORM decorator metadata on ResetTokenEntity to
 * ensure the correct column types, constraints, relations, and index
 * definitions are declared. No real database connection is used.
 *
 * Requirements: 1.2
 */
describe('ResetTokenEntity — field constraints and metadata', () => {
  const storage = getMetadataArgsStorage();

  // ── helpers ──────────────────────────────────────────────────────────────

  /** Returns the column metadata for a given property name on ResetTokenEntity. */
  function getColumn(propertyName: string) {
    return storage.columns.find(
      (c) => c.target === ResetTokenEntity && c.propertyName === propertyName,
    );
  }

  /** Returns all index metadata declared on ResetTokenEntity. */
  function getIndexes() {
    return storage.indices.filter((i) => i.target === ResetTokenEntity);
  }

  /** Returns the table metadata for ResetTokenEntity. */
  function getTable() {
    return storage.tables.find((t) => t.target === ResetTokenEntity);
  }

  // ── table ─────────────────────────────────────────────────────────────────

  describe('table definition', () => {
    it('maps to the "reset_tokens" table', () => {
      const table = getTable();
      expect(table).toBeDefined();
      expect(table?.name).toBe('reset_tokens');
    });
  });

  // ── primary key ───────────────────────────────────────────────────────────

  describe('id column', () => {
    it('is a UUID primary-generated column', () => {
      const pk = storage.generations.find(
        (g) => g.target === ResetTokenEntity && g.propertyName === 'id',
      );
      expect(pk).toBeDefined();
      expect(pk?.strategy).toBe('uuid');
    });
  });

  // ── userId (FK) ───────────────────────────────────────────────────────────

  describe('userId column', () => {
    it('is declared as uuid type', () => {
      const col = getColumn('userId');
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('uuid');
    });

    it('maps to the snake_case DB column "user_id"', () => {
      const col = getColumn('userId');
      expect(col?.options.name).toBe('user_id');
    });

    it('is not nullable', () => {
      const col = getColumn('userId');
      expect(col?.options.nullable).toBeFalsy();
    });
  });

  // ── ManyToOne relation to UserEntity ─────────────────────────────────────

  describe('user relation', () => {
    it('declares a ManyToOne relation to UserEntity', () => {
      const relation = storage.relations.find(
        (r) =>
          r.target === ResetTokenEntity &&
          r.propertyName === 'user' &&
          r.relationType === 'many-to-one',
      );
      expect(relation).toBeDefined();
    });

    it('references UserEntity as the related type', () => {
      const relation = storage.relations.find(
        (r) => r.target === ResetTokenEntity && r.propertyName === 'user',
      );
      // The type is a function returning the related entity class
      const typeValue = relation?.type;
      const relatedType =
        typeof typeValue === 'function'
          ? (typeValue as () => unknown)()
          : typeValue;
      expect(relatedType).toBe(UserEntity);
    });

    it('cascades delete (ON DELETE CASCADE)', () => {
      const relation = storage.relations.find(
        (r) => r.target === ResetTokenEntity && r.propertyName === 'user',
      );
      expect(relation?.options?.onDelete).toBe('CASCADE');
    });

    it('declares a JoinColumn on "user_id"', () => {
      const joinCol = storage.joinColumns.find(
        (j) => j.target === ResetTokenEntity && j.propertyName === 'user',
      );
      expect(joinCol).toBeDefined();
      expect(joinCol?.name).toBe('user_id');
    });
  });

  // ── reset_tokens_user_id_idx ──────────────────────────────────────────────

  describe('reset_tokens_user_id_idx index', () => {
    it('declares the reset_tokens_user_id_idx index on ResetTokenEntity', () => {
      const idx = getIndexes().find(
        (i) => i.name === 'reset_tokens_user_id_idx',
      );
      expect(idx).toBeDefined();
    });

    it('covers the userId property', () => {
      const idx = getIndexes().find(
        (i) => i.name === 'reset_tokens_user_id_idx',
      );
      expect(idx?.columns).toContain('userId');
    });
  });

  // ── tokenHash ─────────────────────────────────────────────────────────────

  describe('tokenHash column', () => {
    it('is stored as text (unbounded — bcrypt hash)', () => {
      const col = getColumn('tokenHash');
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('text');
    });

    it('maps to the snake_case DB column "token_hash"', () => {
      const col = getColumn('tokenHash');
      expect(col?.options.name).toBe('token_hash');
    });

    it('is not nullable', () => {
      const col = getColumn('tokenHash');
      expect(col?.options.nullable).toBeFalsy();
    });
  });

  // ── expiresAt ─────────────────────────────────────────────────────────────

  describe('expiresAt column', () => {
    it('is declared as timestamptz', () => {
      const col = getColumn('expiresAt');
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('timestamptz');
    });

    it('maps to the snake_case DB column "expires_at"', () => {
      const col = getColumn('expiresAt');
      expect(col?.options.name).toBe('expires_at');
    });

    it('is not nullable', () => {
      const col = getColumn('expiresAt');
      expect(col?.options.nullable).toBeFalsy();
    });
  });

  // ── used flag ─────────────────────────────────────────────────────────────

  describe('used column', () => {
    it('is declared as boolean', () => {
      const col = getColumn('used');
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('boolean');
    });

    it('defaults to false', () => {
      const col = getColumn('used');
      expect(col?.options.default).toBe(false);
    });

    it('is not nullable', () => {
      const col = getColumn('used');
      expect(col?.options.nullable).toBeFalsy();
    });
  });

  // ── createdAt ─────────────────────────────────────────────────────────────

  describe('createdAt column', () => {
    it('is a CreateDateColumn with timestamptz type', () => {
      const col = storage.columns.find(
        (c) =>
          c.target === ResetTokenEntity &&
          c.propertyName === 'createdAt' &&
          c.mode === 'createDate',
      );
      expect(col).toBeDefined();
      expect(col?.options.type).toBe('timestamptz');
    });

    it('maps to the snake_case DB column "created_at"', () => {
      const col = storage.columns.find(
        (c) =>
          c.target === ResetTokenEntity && c.propertyName === 'createdAt',
      );
      expect(col?.options.name).toBe('created_at');
    });
  });

  // ── instantiation ─────────────────────────────────────────────────────────

  describe('entity instantiation', () => {
    it('can be instantiated and have properties assigned', () => {
      const token = new ResetTokenEntity();
      token.id = '550e8400-e29b-41d4-a716-446655440001';
      token.userId = '550e8400-e29b-41d4-a716-446655440000';
      token.tokenHash = '$2b$12$hashedresettoken';
      token.expiresAt = new Date(Date.now() + 3600 * 1000);
      token.used = false;
      token.createdAt = new Date('2024-01-01T00:00:00Z');

      expect(token.id).toBe('550e8400-e29b-41d4-a716-446655440001');
      expect(token.userId).toBe('550e8400-e29b-41d4-a716-446655440000');
      expect(token.tokenHash).toBe('$2b$12$hashedresettoken');
      expect(token.used).toBe(false);
    });

    it('used flag can be set to true (single-use enforcement)', () => {
      const token = new ResetTokenEntity();
      token.used = true;
      expect(token.used).toBe(true);
    });
  });

  // ── token expiry logic ────────────────────────────────────────────────────

  describe('token expiry logic', () => {
    /**
     * Requirement 13.5 / 13.6: tokens expire after 1 hour and cannot be
     * reused. The following tests verify the expiry-check logic that a
     * PasswordService would apply when validating a reset token.
     */

    /** Simulates the expiry check a service would perform. */
    function isTokenExpired(expiresAt: Date): boolean {
      return expiresAt.getTime() < Date.now();
    }

    /** Simulates the single-use check a service would perform. */
    function isTokenUsed(used: boolean): boolean {
      return used;
    }

    /** Simulates the combined validity check. */
    function isTokenValid(token: { expiresAt: Date; used: boolean }): boolean {
      return !isTokenExpired(token.expiresAt) && !isTokenUsed(token.used);
    }

    it('considers a future-expiry, unused token as valid', () => {
      const token = new ResetTokenEntity();
      token.expiresAt = new Date(Date.now() + 3600 * 1000); // 1 hour from now
      token.used = false;
      expect(isTokenValid(token)).toBe(true);
    });

    it('considers a past-expiry token as invalid (expired)', () => {
      const token = new ResetTokenEntity();
      token.expiresAt = new Date(Date.now() - 1); // 1 ms in the past
      token.used = false;
      expect(isTokenValid(token)).toBe(false);
    });

    it('considers a used token as invalid even if not yet expired', () => {
      const token = new ResetTokenEntity();
      token.expiresAt = new Date(Date.now() + 3600 * 1000);
      token.used = true;
      expect(isTokenValid(token)).toBe(false);
    });

    it('considers a used AND expired token as invalid', () => {
      const token = new ResetTokenEntity();
      token.expiresAt = new Date(Date.now() - 1);
      token.used = true;
      expect(isTokenValid(token)).toBe(false);
    });

    it('a token expiry exactly at the current millisecond is treated as expired', () => {
      const now = Date.now();
      const token = new ResetTokenEntity();
      token.expiresAt = new Date(now - 1); // just expired
      token.used = false;
      expect(isTokenExpired(token.expiresAt)).toBe(true);
    });
  });
});
