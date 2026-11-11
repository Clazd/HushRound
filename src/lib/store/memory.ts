import type { Store } from "./types";

type Entry = { kind: "str"; value: string; exp: number } | { kind: "hash"; value: Map<string, string>; exp: number };

/**
 * Single-process store for development and tests. Same semantics as the
 * Redis store, including expiry. The clock is injectable for TTL tests.
 */
export class MemoryStore implements Store {
  private data = new Map<string, Entry>();
  constructor(private clock: () => number = () => Date.now() / 1000) {}

  private live(key: string): Entry | undefined {
    const e = this.data.get(key);
    if (!e) return undefined;
    if (e.exp <= this.clock()) {
      this.data.delete(key);
      return undefined;
    }
    return e;
  }

  async get(key: string) {
    const e = this.live(key);
    return e && e.kind === "str" ? e.value : null;
  }

  async set(key: string, value: string, expireAt: number, opts?: { nx?: boolean }) {
    if (opts?.nx && this.live(key)) return false;
    this.data.set(key, { kind: "str", value, exp: expireAt });
    return true;
  }

  async del(...keys: string[]) {
    for (const k of keys) this.data.delete(k);
  }

  async delPrefix(prefix: string) {
    let n = 0;
    for (const k of [...this.data.keys()]) {
      if (k.startsWith(prefix)) {
        this.data.delete(k);
        n++;
      }
    }
    return n;
  }

  async incr(key: string, expireAt: number) {
    const e = this.live(key);
    const next = (e && e.kind === "str" ? Number(e.value) : 0) + 1;
    this.data.set(key, { kind: "str", value: String(next), exp: expireAt });
    return next;
  }

  private hash(key: string, expireAt: number): Map<string, string> {
    const e = this.live(key);
    if (e && e.kind === "hash") {
      e.exp = expireAt;
      return e.value;
    }
    const m = new Map<string, string>();
    this.data.set(key, { kind: "hash", value: m, exp: expireAt });
    return m;
  }

  async hset(key: string, field: string, value: string, expireAt: number) {
    this.hash(key, expireAt).set(field, value);
  }

  async hsetnx(key: string, field: string, value: string, expireAt: number) {
    const h = this.hash(key, expireAt);
    if (h.has(field)) return false;
    h.set(field, value);
    return true;
  }

  async hget(key: string, field: string) {
    const e = this.live(key);
    return e && e.kind === "hash" ? (e.value.get(field) ?? null) : null;
  }

  async hvals(key: string) {
    const e = this.live(key);
    return e && e.kind === "hash" ? [...e.value.values()] : [];
  }

  async expireAt(key: string, expireAt: number) {
    const e = this.live(key);
    if (e) e.exp = expireAt;
  }

  async hgetall(key: string) {
    const e = this.live(key);
    return e && e.kind === "hash" ? Object.fromEntries(e.value) : {};
  }

  async hdel(key: string, ...fields: string[]) {
    const e = this.live(key);
    if (e && e.kind === "hash") for (const f of fields) e.value.delete(f);
  }

  async ttl(key: string) {
    const e = this.live(key);
    if (!e) return -2;
    return Math.max(0, Math.ceil(e.exp - this.clock()));
  }

  async keys(prefix: string) {
    return [...this.data.keys()].filter((k) => k.startsWith(prefix) && this.live(k));
  }

  /** Test helper: every live value as text, to search for leaked data. */
  dumpAll(): string {
    const parts: string[] = [];
    for (const k of [...this.data.keys()]) {
      const e = this.live(k);
      if (!e) continue;
      parts.push(k, e.kind === "str" ? e.value : JSON.stringify([...e.value.entries()]));
    }
    return parts.join("\n");
  }
}
