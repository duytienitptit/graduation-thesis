import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt) as (
  password: string,
  salt: string,
  length: number,
) => Promise<Buffer>;

const KEY_LENGTH = 64;

/** Stored in place of a hash when an account has no password; it never matches. */
export const UNUSABLE_PASSWORD = '!';

/** "salt:hash" in hex, scrypt, as in Person 1's code. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await derive(password, salt, KEY_LENGTH)).toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');
  const expected = Buffer.from(hash ?? '', 'hex');
  // Derives even for an unusable value, so the time taken does not tell whether an account exists.
  const actual = await derive(password, salt || 'unusable', KEY_LENGTH);
  return expected.length === KEY_LENGTH && timingSafeEqual(actual, expected);
}
