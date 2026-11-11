import Redis from "ioredis";
import type { Store } from "./types";

/** Redis-backed store. Every write sets EXPIREAT in the same transaction. */
export class RedisStore implements Store {
  constructor(private redis: Redis) {}

  static fromUrl(url: string) {
    return new RedisStore(new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 }));
  }

  async get(key: string) {
    return this.redis.get(key);
  }

  async set(key: string, value: string, expireAt: number, opts?: { nx?: boolean }) {
    const res = opts?.nx
      ? await this.redis.set(key, value, "EXAT", expireAt, "NX")
      : await this.redis.set(key, value, "EXAT", expireAt);
    return res === "OK";
  }

  async del(...keys: string[]) {
    if (keys.length) await this.redis.unlink(...keys);
  }

  async delPrefix(prefix: string) {
    const keys = await this.keys(prefix);
    if (keys.length) await this.redis.unlink(...keys);
    return keys.length;
  }

  async incr(key: string, expireAt: number) {
    const res = await this.redis.multi().incr(key).expireat(key, expireAt).exec();
    return Number(res?.[0]?.[1] ?? 0);
  }

  async hset(key: string, field: string, value: string, expireAt: number) {
    await this.redis.multi().hset(key, field, value).expireat(key, expireAt).exec();
  }

  async hsetnx(key: string, field: string, value: string, expireAt: number) {
    const res = await this.redis.multi().hsetnx(key, field, value).expireat(key, expireAt).exec();
    return Number(res?.[0]?.[1] ?? 0) === 1;
  }

  async hget(key: string, field: string) {
    return this.redis.hget(key, field);
  }

  async hvals(key: string) {
    return this.redis.hvals(key);
  }

  async expireAt(key: string, expireAt: number) {
    await this.redis.expireat(key, expireAt);
  }

  async hgetall(key: string) {
    return this.redis.hgetall(key);
  }

  async hdel(key: string, ...fields: string[]) {
    if (fields.length) await this.redis.hdel(key, ...fields);
  }

  async ttl(key: string) {
    return this.redis.ttl(key);
  }

  async keys(prefix: string) {
    const out: string[] = [];
    const escaped = prefix.replace(/[*?[\]\\]/g, "\\$&");
    let cursor = "0";
    do {
      const [next, batch] = await this.redis.scan(cursor, "MATCH", `${escaped}*`, "COUNT", 500);
      cursor = next;
      out.push(...batch);
    } while (cursor !== "0");
    return out;
  }

  async quit() {
    await this.redis.quit();
  }
}
