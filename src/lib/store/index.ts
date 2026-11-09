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

/** Simple lock for read-modify-write of a session document. */
export async function withLock<T>(store: Store, key: string, fn: () => Promise<T>): Promise<T> {
  const lockKey = `lock:${key}`;
  for (let attempt = 0; attempt < 100; attempt++) {
    const exp = Math.floor(Date.now() / 1000) + 5;
    if (await store.set(lockKey, "1", exp, { nx: true })) {
      try {
        return await fn();
      } finally {
        await store.del(lockKey);
      }
    }
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 30));
  }
  throw new Error("lock timeout");
}
