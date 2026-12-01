import { errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { signItem, signPreview, verifyItem } from "@/lib/mix/sign";
import { rewrite } from "@/lib/rewrite";
import { ABUSE_MESSAGE, isAbusive } from "@/lib/rewrite/abuse";
import { TAGS } from "@/lib/rewrite/types";
import { ASK_CLOSED, ask, vote } from "@/lib/session/gate";
import { countRewrite } from "@/lib/session/service";
import { requireStudent } from "@/lib/session/student-auth";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * F21 Class Gate, student side.
 * - { action: "check", text }: privacy check of a question (S10). Insults are
 *   rejected here; the text is dropped at once and only the author is told.
 * - { action: "ask", item, sig }: put the approved, signed question in the pool.
 * - { action: "vote", item: <16-char id>, v: "a" | "d" | "s" }: same size for every vote.
 */
export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const auth = await requireStudent(req, id);
    if ("response" in auth) return auth.response;
    const { doc, tokenH } = auth;
    if (doc.gate.ended) return json({ error: "This session has ended" }, 409);
    const body = await readJson<{ action?: unknown; text?: unknown; item?: unknown; sig?: unknown; v?: unknown }>(req, 6000);

    if (body.action === "vote") {
      await vote(getStore(), doc, tokenH, body.item, body.v);
      return json({ ok: true });
    }

    if (body.action === "check") {
      // Nothing new can reach the screen: don't spend an AI call on it.
      if (doc.gate.limitReached) return json({ error: "The screen is full for this session. New questions need a new session." }, 409);
      if (doc.gate.askClosed) return json({ error: ASK_CLOSED }, 409);
      const text = typeof body.text === "string" ? body.text : "";
      // Checked before any AI call: an insult never even reaches the AI provider.
      if (isAbusive(text)) return json({ error: ABUSE_MESSAGE, code: "rejected" }, 422);
      if (!(await countRewrite(doc, tokenH))) return json({ error: "You've reached the limit of privacy checks for now." }, 429);
      const preview = await rewrite(text, null);
      // And after the rewrite, whatever the provider produced.
      if (isAbusive(preview.bullets.join(" "))) return json({ error: ABUSE_MESSAGE, code: "rejected" }, 422);
      const item = { bullets: preview.bullets, tag: preview.tag };
      return json({ preview, previewSig: signPreview(doc.id, preview), itemSig: signItem(doc.id, item) });
    }

    if (body.action === "ask") {
      const item = body.item as { bullets?: unknown; tag?: unknown } | undefined;
      const ok =
        item &&
        Array.isArray(item.bullets) &&
        item.bullets.length >= 1 &&
        item.bullets.length <= 3 &&
        item.bullets.every((b) => typeof b === "string" && b.length > 0 && b.length <= 400) &&
        (TAGS as readonly unknown[]).includes(item.tag);
      const poolItem = ok ? { bullets: item.bullets as string[], tag: item.tag as (typeof TAGS)[number] } : null;
      // Only text that went through the privacy check (signed by this server) can be asked.
      if (!poolItem || !verifyItem(doc.id, poolItem, body.sig) || isAbusive(poolItem.bullets.join(" "))) {
        return json({ error: "Please run the privacy check again." }, 409);
      }
      await ask(getStore(), doc, tokenH, poolItem);
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (err) {
    return errorResponse(err);
  }
}
