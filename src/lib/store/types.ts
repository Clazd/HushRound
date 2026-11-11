/**
 * Minimal key-value surface HushRound needs (§11: in-memory store with TTL,
 * no long-term database, no backups). Every write carries an absolute expiry
 * (unix seconds) so nothing can outlive its session.
 */
export interface Store {
  get(key: string): Promise<string | null>;
  /** Returns false only when `nx` is set and the key already exists. */
  set(key: string, value: string, expireAt: number, opts?: { nx?: boolean }): Promise<boolean>;
  del(...keys: string[]): Promise<void>;
  /** Delete every key starting with `prefix`. Returns how many were removed. */
  delPrefix(prefix: string): Promise<number>;
  incr(key: string, expireAt: number): Promise<number>;
  hset(key: string, field: string, value: string, expireAt: number): Promise<void>;
  hsetnx(key: string, field: string, value: string, expireAt: number): Promise<boolean>;
  hget(key: string, field: string): Promise<string | null>;
  hvals(key: string): Promise<string[]>;
  hgetall(key: string): Promise<Record<string, string>>;
  hdel(key: string, ...fields: string[]): Promise<void>;
  /** Move a key's absolute expiry (unix seconds). Used by the Sealed retention rule (§8.6). */
  expireAt(key: string, expireAt: number): Promise<void>;
  /** Seconds to live, -2 if missing, -1 if no expiry. */
  ttl(key: string): Promise<number>;
  /** Keys with the prefix (tests and Close & delete). */
  keys(prefix: string): Promise<string[]>;
}

export const nowSec = () => Math.floor(Date.now() / 1000);
