import { describe, it, expect, beforeEach, vi } from 'vitest';
import { hashPassword, verifyPassword, generateProvisionalPassword, PASSWORD_HASH_PARAMS } from './password';

describe('Password utilities', () => {
  describe('hashPassword', () => {
    it('should return hash and salt as hex strings', async () => {
      const result = await hashPassword('test-password-123');

      expect(result).toHaveProperty('hash');
      expect(result).toHaveProperty('salt');
      expect(typeof result.hash).toBe('string');
      expect(typeof result.salt).toBe('string');
      expect(result.hash.length).toBe(PASSWORD_HASH_PARAMS.keyLength * 2); // hex
      expect(result.salt.length).toBe(PASSWORD_HASH_PARAMS.saltLength * 2); // hex
    });

    it('should produce different hashes for same password (different salts)', async () => {
      const result1 = await hashPassword('same-password');
      const result2 = await hashPassword('same-password');

      expect(result1.hash).not.toBe(result2.hash);
      expect(result1.salt).not.toBe(result2.salt);
    });

    it('should produce different hashes for different passwords', async () => {
      const result1 = await hashPassword('password-1');
      const result2 = await hashPassword('password-2');

      expect(result1.hash).not.toBe(result2.hash);
    });
  });

  describe('verifyPassword', () => {
    it('should return true for correct password', async () => {
      const { hash, salt } = await hashPassword('correct-password');
      const isValid = await verifyPassword('correct-password', hash, salt);
      expect(isValid).toBe(true);
    });

    it('should return false for incorrect password', async () => {
      const { hash, salt } = await hashPassword('correct-password');
      const isValid = await verifyPassword('wrong-password', hash, salt);
      expect(isValid).toBe(false);
    });

    it('should be case-sensitive', async () => {
      const { hash, salt } = await hashPassword('Password123');
      const isValid = await verifyPassword('password123', hash, salt);
      expect(isValid).toBe(false);
    });

    it('should handle special characters', async () => {
      const { hash, salt } = await hashPassword('p@ssw0rd!#$%');
      const isValid = await verifyPassword('p@ssw0rd!#$%', hash, salt);
      expect(isValid).toBe(true);
    });
  });

  describe('generateProvisionalPassword', () => {
    it('should generate password with correct format (XXXX-XXXX-XXXX)', () => {
      const password = generateProvisionalPassword();
      expect(password).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    });

    it('should not contain confusing characters (I, O, 0, 1, L)', () => {
      const password = generateProvisionalPassword();
      const confusingChars = ['I', 'O', '0', '1', 'L'];
      for (const char of confusingChars) {
        expect(password).not.toContain(char);
      }
    });

    it('should generate different passwords each time', () => {
      const passwords = new Set<string>();
      for (let i = 0; i < 100; i++) {
        passwords.add(generateProvisionalPassword());
      }
      expect(passwords.size).toBe(100);
    });
  });
});