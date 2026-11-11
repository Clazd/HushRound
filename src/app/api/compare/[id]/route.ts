import { errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { deleteCompare, finishCompare, joinCompare, viewCompare } from "@/lib/compare/service";

export const dynamic = "force-dynamic";

const token = (req: Request) => req.headers.get("x-compare-token");

/** F20 relay: each side reads what the protocol has given it so far. */
export async function GET(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    return json(await viewCompare(id, token(req)));
  } catch (err) {
    return errorResponse(err);
  }
}

/** { action: "join", b1, a2 } (the invited professor) or { action: "finish", b2 } (the creator). */
export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const body = await readJson<{ action?: unknown; b1?: unknown; a2?: unknown; b2?: unknown }>(req);
    if (body.action === "join") return json(await joinCompare(id, token(req), body.b1, body.a2));
    if (body.action === "finish") {
      await finishCompare(id, token(req), body.b2);
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    await deleteCompare(id, token(req));
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
