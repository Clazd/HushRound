import { MemoryStore } from "./memory";
import { RedisStore } from "./redis";
import type { Store } from "./types";

export type { Store } from "./types";
export { nowSec } from "./types";

const g = globalThis as unknown as { __hushroundStore?: Store };

/**
 * One store per process. REDIS_URL selects Redis; otherwise an in-memory
 * store (fine for a single dev server and for tests).
 */
export function getStore(): Store {
  if (!g.__hushroundStore) {
    const url = process.env.REDIS_URL;
    g.__hushroundStore = url ? RedisStore.fromUrl(url) : new MemoryStore();
  }
  return g.__hushroundStore;
}

/** Tests only. */
export function setStore(store: Store) {
  g.__hushroundStore = store;
}

export class LockBusy extends Error {}

/**
 * Lock for read-modify-write of a session document. `ttlSec` must cover the
 * longest work done under the lock; `waitMs` is how long to wait for it.
 */
export async function withLock<T>(
  store: Store,
  key: string,
  fn: () => Promise<T>,
  opts: { ttlSec?: number; waitMs?: number } = {},
): Promise<T> {
  const lockKey = `lock:${key}`;
  const deadline = Date.now() + (opts.waitMs ?? 4000);
  for (;;) {
    const exp = Math.floor(Date.now() / 1000) + (opts.ttlSec ?? 5);
    if (await store.set(lockKey, "1", exp, { nx: true })) {
      try {
        return await fn();
      } finally {
        await store.del(lockKey);
      }
    }
    if (Date.now() >= deadline) throw new LockBusy("lock busy");
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 30));
  }
}
