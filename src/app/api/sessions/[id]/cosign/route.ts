import { errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { setCosign } from "@/lib/session/service";
import { requireStudent } from "@/lib/session/student-auth";

export const dynamic = "force-dynamic";

/** S6: toggle "I agree" on a Class Voice statement (max 3 per device). */
export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const auth = await requireStudent(req, id);
    if ("response" in auth) return auth.response;
    const body = await readJson<{ round?: unknown; index?: unknown; on?: unknown }>(req, 512);
    return json({ mine: await setCosign(auth.doc, auth.tokenH, body.round, body.index, body.on === true) });
  } catch (err) {
    return errorResponse(err);
  }
}
