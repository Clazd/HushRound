import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RedisStore } from "@/lib/store/redis";
import { closeSession, createSession, joinSession, currentJoinCode } from "@/lib/session/service";
import { CONFIG } from "@/lib/config";

const hasRedis = spawnSync("which", ["redis-server"]).status === 0;
const PORT = 6390 + Math.floor(Math.random() * 100);

describe.skipIf(!hasRedis)("RedisStore (real redis-server)", () => {
  let proc: ChildProcess;
  let store: RedisStore;

  beforeAll(async () => {
    proc = spawn("redis-server", ["--port", String(PORT), "--save", "", "--appendonly", "no"], { stdio: "ignore" });
    for (let i = 0; i < 50; i++) {
      if (spawnSync("redis-cli", ["-p", String(PORT), "ping"]).stdout?.toString().includes("PONG")) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    store = RedisStore.fromUrl(`redis://127.0.0.1:${PORT}`);
  });

  afterAll(async () => {
    await store?.quit();
    proc?.kill();
  });

  it("sets an expiry on every key and deletes a session by prefix", async () => {
    const now = Date.now();
    const { doc } = await createSession({ k: 3 }, now, store);
    await joinSession(doc, now, store);
    await currentJoinCode(doc, now, store);
    const keys = [...(await store.keys(`s:${doc.id}`)), ...(await store.keys("jc:"))];
    expect(keys.length).toBeGreaterThanOrEqual(4);
    for (const k of keys) {
      const ttl = await store.ttl(k);
      expect(ttl, k).toBeGreaterThan(0);
      expect(ttl, k).toBeLessThanOrEqual(CONFIG.sessionTtlSec);
    }
    await closeSession(doc.id, store);
    expect(await store.keys(`s:${doc.id}`)).toEqual([]);
  });

  it("supports nx, hsetnx and expiry", async () => {
    const exp = Math.floor(Date.now() / 1000) + 1;
    expect(await store.set("t:a", "1", exp, { nx: true })).toBe(true);
    expect(await store.set("t:a", "2", exp, { nx: true })).toBe(false);
    expect(await store.hsetnx("t:h", "f", "1", exp)).toBe(true);
    expect(await store.hsetnx("t:h", "f", "2", exp)).toBe(false);
    expect(await store.incr("t:c", exp)).toBe(1);
    await new Promise((r) => setTimeout(r, 2100));
    expect(await store.get("t:a")).toBeNull();
    expect(await store.hvals("t:h")).toEqual([]);
  });
});
