import { solvePow } from "@/lib/crypto/pow";
import { issueChallenge } from "@/lib/session/botcheck";

export async function solved(purpose: "create" | "join") {
  const { challenge, bits } = issueChallenge(purpose);
  return { challenge, nonce: await solvePow(challenge, bits) };
}

export function req(url: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  return new Request(`http://localhost${url}`, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

export const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
