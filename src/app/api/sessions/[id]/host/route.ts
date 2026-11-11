import { bearer, errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { checkHostKey, type HostAction, hostAction, hostView, loadAndAdvance, loadSession } from "@/lib/session/service";

export const dynamic = "force-dynamic";

async function authorised(req: Request, id: string) {
  const doc = await loadSession(id);
  if (!doc) return { status: 404 as const };
  if (!checkHostKey(doc, bearer(req))) return { status: 403 as const };
  return { status: 200 as const };
}

export async function GET(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const auth = await authorised(req, id);
    if (auth.status !== 200) return json({ error: auth.status === 404 ? "Session ended" : "Not allowed" }, auth.status);
    const doc = await loadAndAdvance(id);
    if (!doc) return json({ error: "Session ended" }, 404);
    // Report tokens are only sent to the host menu (never to the projector page).
    const menu = new URL(req.url).searchParams.get("menu") === "1";
    return json(await hostView(doc, Date.now(), undefined, { withReportTokens: menu }));
  } catch (err) {
    return errorResponse(err);
  }
}

const ACTIONS = new Set(["pause", "resume", "end", "start", "next"]);

export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const auth = await authorised(req, id);
    if (auth.status !== 200) return json({ error: auth.status === 404 ? "Session ended" : "Not allowed" }, auth.status);
    const body = await readJson<HostAction>(req);
    if (!ACTIONS.has(body.action)) return json({ error: "Unknown action" }, 400);
    const doc = await hostAction(id, body);
    return json(await hostView(doc));
  } catch (err) {
    return errorResponse(err);
  }
}
