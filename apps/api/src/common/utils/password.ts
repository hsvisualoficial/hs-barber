import { scrypt, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

export const PASSWORD_HASH_PARAMS = {
  keyLength: 64,
  saltLength: 16,
  cost: 16384, // N parameter for scrypt
  blockSize: 8,  // r parameter
  parallelization: 1, // p parameter
} as const;

export interface PasswordHashResult {
  hash: string;
  salt: string;
}

/**
 * Hash a password using scrypt (Node.js built-in)
 */
export async function hashPassword(password: string): Promise<PasswordHashResult> {
  const salt = randomBytes(PASSWORD_HASH_PARAMS.saltLength);
  const hash = (await scryptAsync(password, salt, PASSWORD_HASH_PARAMS.keyLength)) as Buffer;

  return {
    hash: hash.toString('hex'),
    salt: salt.toString('hex'),
  };
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  const hashBuffer = Buffer.from(hash, 'hex');
  const saltBuffer = Buffer.from(salt, 'hex');

  const derivedKey = (await scryptAsync(password, saltBuffer, PASSWORD_HASH_PARAMS.keyLength)) as Buffer;

  // Use timingSafeEqual to prevent timing attacks
  return timingSafeEqual(hashBuffer, derivedKey);
}

/**
 * Generate a secure random provisional password
 */
export function generateProvisionalPassword(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // Excludes confusing chars: I, O, L, 0, 1
  let password = '';
  for (let i = 0; i < 12; i++) {
    password += chars.charAt(randomInt(0, chars.length));
  }
  // Format as groups of 4 for readability: XXXX-XXXX-XXXX
  return password.match(/.{1,4}/g)!.join('-');
}