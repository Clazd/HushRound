import { errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { sealedSignSeed, signItem, signPreview } from "@/lib/mix/sign";
import { signSealed } from "@/lib/crypto/sealed";
import { rewrite } from "@/lib/rewrite";
import { countRewrite } from "@/lib/session/service";
import { requireStudent } from "@/lib/session/student-auth";

export const dynamic = "force-dynamic";

/**
 * F5 privacy check. The original text lives only in this request's memory:
 * it is passed to the rewriter and dropped. It is never stored or logged.
 */
export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const auth = await requireStudent(req, id);
    if ("response" in auth) return auth.response;
    const { doc, tokenH } = auth;
    if (doc.round.phase !== "writing" && doc.round.phase !== "closing") {
      return json({ error: "This round has ended" }, 409);
    }
    if (!(await countRewrite(doc, tokenH))) {
      return json({ error: "You've reached the limit of privacy checks for this round." }, 429);
    }
    const body = await readJson<{ text?: unknown }>(req, 6000);
    const text = typeof body.text === "string" ? body.text : "";
    const preview = await rewrite(text, doc.settings.prompt);
    const item = { bullets: preview.bullets, tag: preview.tag };
    if (new TextEncoder().encode(JSON.stringify(item)).length > 1100) {
      return json({ error: "That is too long for one comment. Please shorten it." }, 422);
    }
    return json({
      round: doc.round.n,
      preview,
      previewSig: signPreview(doc.id, doc.round.n, preview),
      itemSig: signItem(doc.id, doc.round.n, item),
      // Sealed sessions: an Ed25519 signature the opener's browser verifies after decryption.
      ...(doc.sealed ? { sealSig: signSealed(sealedSignSeed(doc.id), doc.id, item) } : {}),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
