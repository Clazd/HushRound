import { bearer, errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { checkHostKey, loadSession, sealedMarkOpened, sealedOpener, submitSealed } from "@/lib/session/service";
import { requireStudent } from "@/lib/session/student-auth";

export const dynamic = "force-dynamic";

/**
 * Sealed sessions (F16, F17).
 * - GET (host key): ciphertexts and noisy encrypted totals once collection has
 *   stopped; the server's key share only from the unseal date on.
 * - POST (device token): one sealed message per device, real or dummy.
 * - POST { action: "opened" } (host key): the early path opened the results.
 */
export async function GET(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const doc = await loadSession(id);
    if (!doc?.sealed) return json({ error: "Session ended" }, 404);
    if (!checkHostKey(doc, bearer(req))) return json({ error: "Not allowed" }, 403);
    return json(await sealedOpener(id));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const host = bearer(req);
    if (host) {
      const doc = await loadSession(id);
      if (!doc?.sealed) return json({ error: "Session ended" }, 404);
      if (!checkHostKey(doc, host)) return json({ error: "Not allowed" }, 403);
      const body = await readJson<{ action?: unknown }>(req);
      if (body.action !== "opened") return json({ error: "Unknown action" }, 400);
      await sealedMarkOpened(id);
      return json({ ok: true });
    }
    const auth = await requireStudent(req, id);
    if ("response" in auth) return auth.response;
    const body = await readJson<{ blob?: unknown; tally?: unknown }>(req, 16_384);
    await submitSealed(auth.doc, auth.tokenH, body);
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
