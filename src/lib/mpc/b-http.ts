/**
 * HTTP surface of Server B. Every call must carry a fresh HMAC from Server A
 * (HUSHROUND_AB_SECRET). Only processes started with HUSHROUND_ROLE=b answer.
 */
import { json } from "../api/http";
import { safeEqual } from "../crypto/hash";
import { getStore } from "../store";
import { abSignature } from "./client";
import { ServerBError } from "./protocol";

export const isServerB = () => process.env.HUSHROUND_ROLE === "b";

export async function handleB(req: Request, path: string, fn: (body: unknown) => Promise<unknown>): Promise<Response> {
  if (!isServerB()) return json({ error: "Not found" }, 404);
  const secret = process.env.HUSHROUND_AB_SECRET;
  if (!secret || secret.length < 16) return json({ error: "Server B is not configured" }, 503);
  const text = await req.text();
  if (text.length > 2_000_000) return json({ error: "Request too large" }, 413);
  const ts = req.headers.get("x-hr-ts") ?? "";
  const mac = req.headers.get("x-hr-mac") ?? "";
  if (!/^\d{10,16}$/.test(ts) || Math.abs(Date.now() - Number(ts)) > 60_000 || !safeEqual(abSignature(secret, ts, path, text), mac)) {
    return json({ error: "Not allowed" }, 403);
  }
  try {
    return json(await fn(text ? JSON.parse(text) : undefined));
  } catch (err) {
    if (err instanceof ServerBError) return json({ error: err.message }, err.status);
    console.error(`[server-b] unexpected error: ${err instanceof Error ? err.name : typeof err}`);
    return json({ error: "Something went wrong" }, 500);
  }
}

export const bStore = () => getStore();
