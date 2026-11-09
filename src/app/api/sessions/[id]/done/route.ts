import { errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { submitFinal } from "@/lib/session/service";
import { requireStudent } from "@/lib/session/student-auth";

export const dynamic = "force-dynamic";

/**
 * F3 final message. Writers and non-writers send byte-identical-size bodies
 * and always get the same response.
 */
export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const auth = await requireStudent(req, id);
    if ("response" in auth) return auth.response;
    const body = await readJson<{ round?: unknown; payload?: unknown }>(req, 4096);
    await submitFinal(auth.doc, auth.tokenH, body.round, body.payload);
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
