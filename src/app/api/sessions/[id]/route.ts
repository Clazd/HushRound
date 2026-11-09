import { bearer, errorResponse, json, type RouteCtx } from "@/lib/api/http";
import { checkHostKey, closeSession, loadSession } from "@/lib/session/service";

export const dynamic = "force-dynamic";

/** Close & delete: removes every key of the session immediately. */
export async function DELETE(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const doc = await loadSession(id);
    if (!doc) return json({ ok: true });
    if (!checkHostKey(doc, bearer(req))) return json({ error: "Not allowed" }, 403);
    await closeSession(id);
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
