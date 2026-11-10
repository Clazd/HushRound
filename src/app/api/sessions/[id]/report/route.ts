import { errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { claimReport } from "@/lib/session/service";

export const dynamic = "force-dynamic";

/** F12: a presenter opens their report with the one-time token from the QR. Works once. */
export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const body = await readJson<{ round?: unknown; token?: unknown }>(req, 512);
    const report = await claimReport(id, body.round, body.token);
    if (!report) return json({ error: "This report link has already been used or is not valid." }, 404);
    return json({ report });
  } catch (err) {
    return errorResponse(err);
  }
}
