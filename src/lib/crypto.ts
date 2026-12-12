import crypto from 'node:crypto';
import { startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { v4, v5, v7 } from 'uuid';
import { getAppSecret } from './app-secret';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;
const TAG_POSITION = SALT_LENGTH + IV_LENGTH;
const ENC_POSITION = TAG_POSITION + TAG_LENGTH;

const HASH_ALGO = 'sha512';
const HASH_ENCODING = 'hex';
const KEY_CACHE_MAX_ENTRIES = 256;

// ponytail: bounded FIFO cache for PBKDF2 derived keys; switch to LRU if active tokens exceed 256
const keyCache = new Map<string, Buffer>();

const getKeyCacheKey = (password: string | Buffer, salt: Buffer) => {
  const passwordBuf = Buffer.isBuffer(password) ? password : Buffer.from(String(password), 'utf8');
  return crypto
    .createHash(HASH_ALGO)
    .update(String(passwordBuf.length))
    .update(':')
    .update(passwordBuf)
    .update(salt)
    .digest('base64');
};

const getKey = (password: string, salt: Buffer) =>
  crypto.pbkdf2Sync(password, salt, 10000, 32, 'sha512');

export function encrypt(value: any, secret: any) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const salt = crypto.randomBytes(SALT_LENGTH);
  const key = getKey(secret, salt);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);

  const tag = cipher.getAuthTag();

  return Buffer.concat([salt, iv, tag, encrypted]).toString('base64');
}

export function decrypt(value: any, secret: any) {
  const str = Buffer.from(String(value), 'base64');
  const salt = str.subarray(0, SALT_LENGTH);
  const iv = str.subarray(SALT_LENGTH, TAG_POSITION);
  const tag = str.subarray(TAG_POSITION, ENC_POSITION);
  const encrypted = str.subarray(ENC_POSITION);

  const cacheKey = getKeyCacheKey(secret, salt);
  const cachedKey = keyCache.get(cacheKey);
  const key = cachedKey ?? getKey(secret, salt);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);

  decipher.setAuthTag(tag);

  const result = decipher.update(encrypted) + decipher.final('utf8');

  if (!cachedKey) {
    if (keyCache.size >= KEY_CACHE_MAX_ENTRIES) {
      const oldest = keyCache.keys().next().value;
      if (oldest !== undefined) {
        keyCache.delete(oldest);
      }
    }
    keyCache.set(cacheKey, key);
  }

  return result;
}

export function hash(...args: string[]) {
  return crypto.createHash(HASH_ALGO).update(args.join('')).digest(HASH_ENCODING);
}

export function md5(...args: string[]) {
  return crypto.createHash('md5').update(args.join('')).digest('hex');
}

export function secret() {
  return hash(getAppSecret());
}

export function uuid(...args: any) {
  if (args.length) {
    return v5(hash(...args, secret()), v5.DNS);
  }

  return process.env.USE_UUIDV7 ? v7() : v4();
}

export function createAuthKey() {
  return crypto.randomBytes(16).toString('hex');
}

const SALT_ROTATION_PERIODS: Record<string, (date: Date) => Date> = {
  day: startOfDay,
  daily: startOfDay,
  week: startOfWeek,
  weekly: startOfWeek,
  month: startOfMonth,
  monthly: startOfMonth,
};

/**
 * Session salt, controlled by SALT_ROTATION:
 * - unset/empty: rotates monthly (default)
 * - day/daily, week/weekly, month/monthly: rotates on that period
 * - any other string: a fixed salt derived from that string (no rotation)
 */
export function getSalt(saltRotation: string | undefined, createdAt: Date): string {
  const value = saltRotation?.trim();

  if (!value) {
    return hash(startOfMonth(createdAt).toUTCString());
  }

  const startOfPeriod = SALT_ROTATION_PERIODS[value.toLowerCase()];

  if (startOfPeriod) {
    return hash(startOfPeriod(createdAt).toUTCString());
  }

  return hash(value);
}
