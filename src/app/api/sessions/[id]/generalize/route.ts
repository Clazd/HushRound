import { errorResponse, json, readJson, type RouteCtx } from "@/lib/api/http";
import { sealedSignSeed, signItem, signPreview, verifyPreview } from "@/lib/mix/sign";
import { signSealed } from "@/lib/crypto/sealed";
import { applyGeneric, PreviewSchema } from "@/lib/rewrite";
import { requireStudent } from "@/lib/session/student-auth";

export const dynamic = "force-dynamic";

/** "Use generic version" for one flagged quasi-identifier. No AI call needed. */
export async function POST(req: Request, ctx: RouteCtx) {
  try {
    const { id } = await ctx.params;
    const auth = await requireStudent(req, id);
    if ("response" in auth) return auth.response;
    const { doc } = auth;
    const body = await readJson<{ preview?: unknown; previewSig?: unknown; round?: unknown; flagIndex?: unknown }>(req);
    const parsed = PreviewSchema.safeParse(body.preview);
    if (!parsed.success || body.round !== doc.round.n || !verifyPreview(doc.id, doc.round.n, parsed.data, body.previewSig)) {
      return json({ error: "Please run the privacy check again." }, 409);
    }
    const preview = applyGeneric(parsed.data, Number(body.flagIndex));
    const item = { bullets: preview.bullets, tag: preview.tag };
    return json({
      round: doc.round.n,
      preview,
      previewSig: signPreview(doc.id, doc.round.n, preview),
      itemSig: signItem(doc.id, doc.round.n, item),
      ...(doc.sealed ? { sealSig: signSealed(sealedSignSeed(doc.id), doc.id, item) } : {}),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
