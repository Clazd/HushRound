import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/store/memory";
import { checkPow, leadingZeroBits, solvePow } from "@/lib/crypto/pow";
import { issueChallenge, verifyChallenge } from "@/lib/session/botcheck";

describe("bot check (proof of work)", () => {
  it("counts leading zero bits", () => {
    expect(leadingZeroBits(new Uint8Array([0, 0x10]))).toBe(11);
    expect(leadingZeroBits(new Uint8Array([0x80]))).toBe(0);
  });

  it("solves and verifies once", async () => {
    const store = new MemoryStore();
    const { challenge, bits } = issueChallenge("join");
    const nonce = await solvePow(challenge, bits);
    expect(checkPow(challenge, nonce, bits)).toBe(true);
    expect(await verifyChallenge("join", challenge, nonce, Date.now(), store)).toBe(true);
    // Single use.
    expect(await verifyChallenge("join", challenge, nonce, Date.now(), store)).toBe(false);
  });

  it("rejects tampered, wrong-purpose and expired challenges", async () => {
    const store = new MemoryStore();
    const { challenge, bits } = issueChallenge("join");
    const nonce = await solvePow(challenge, bits);
    expect(await verifyChallenge("create", challenge, nonce, Date.now(), store)).toBe(false);
    const tampered = challenge.replace(".join.", ".create.");
    expect(await verifyChallenge("create", tampered, nonce, Date.now(), store)).toBe(false);
    expect(await verifyChallenge("join", challenge, nonce, Date.now() + 10 * 60_000, store)).toBe(false);
  });
});
