import { deviceToken, errorResponse, json, type RouteCtx } from "@/lib/api/http";
import { checkToken, loadAndAdvance, studentView } from "@/lib/session/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const doc = await loadAndAdvance(id);
    if (!doc) return json({ error: "Session ended" }, 404);
    const tokenH = await checkToken(doc, deviceToken(req));
    if (!tokenH) return json({ error: "Not joined" }, 403);
    return json(await studentView(doc, tokenH));
  } catch (err) {
    return errorResponse(err);
  }
}
