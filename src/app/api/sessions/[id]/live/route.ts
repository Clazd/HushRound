import { errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { ldpReport, tap } from "@/lib/session/live";
import { requireStudent } from "@/lib/session/student-auth";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * S7 live signals. Central mode: { signal }. Local-DP mode: { windowId, bits }
 * where the bits were already randomized on the phone (F11).
 */
export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const auth = await requireStudent(req, id);
    if ("response" in auth) return auth.response;
    const body = await readJson<{ signal?: unknown; windowId?: unknown; bits?: unknown }>(req, 512);
    if (body.bits !== undefined) await ldpReport(getStore(), auth.doc, auth.tokenH, body.windowId, body.bits);
    else await tap(getStore(), auth.doc, auth.tokenH, body.signal);
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
