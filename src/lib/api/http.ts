import { NextResponse } from "next/server";
import { RewriteError } from "../rewrite/types";
import { LiveError } from "../session/live";
import { CompareError } from "../compare/service";
import { GateError } from "../session/gate";
import { SealedError } from "../session/sealed";
import { SessionError } from "../session/service";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export class BadRequest extends Error {}

/** Parse a JSON body with a hard size cap. Bodies are never logged. */
export async function readJson<T = Record<string, unknown>>(req: Request, maxBytes = 8192): Promise<T> {
  const text = await req.text();
  if (text.length > maxBytes) throw new BadRequest("Request too large");
  try {
    const v = JSON.parse(text);
    if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error();
    return v as T;
  } catch {
    throw new BadRequest("Invalid JSON");
  }
}

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization");
  return h?.startsWith("Bearer ") ? h.slice(7).trim() : null;
}

export function deviceToken(req: Request): string | null {
  return req.headers.get("x-device-token");
}

export function errorResponse(err: unknown) {
  if (err instanceof SessionError || err instanceof LiveError || err instanceof SealedError || err instanceof CompareError || err instanceof GateError) return json({ error: err.message }, err.status);
  if (err instanceof BadRequest) return json({ error: err.message }, 400);
  if (err instanceof RewriteError) {
    const status = err.code === "unavailable" ? 503 : 422;
    return json({ error: err.message, code: err.code }, status);
  }
  // Log the kind only, never request data.
  console.error(`[api] unexpected error: ${err instanceof Error ? err.name : typeof err}`);
  return json({ error: "Something went wrong" }, 500);
}

export type RouteCtx = { params: Promise<{ id: string }> };
