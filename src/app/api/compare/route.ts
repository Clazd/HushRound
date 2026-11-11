import { errorResponse, json, readJson } from "@/lib/api/http";
import { createCompare } from "@/lib/compare/service";
import { verifyChallenge } from "@/lib/session/botcheck";

export const dynamic = "force-dynamic";

/** F20: create a compare link. The body carries only the topic list and blinded points. */
export async function POST(req: Request) {
  try {
    const body = await readJson<{ challenge?: unknown; nonce?: unknown; topics?: unknown; mode?: unknown; a1?: unknown; salt?: unknown }>(req, 16_384);
    if (!(await verifyChallenge("create", body.challenge, body.nonce))) return json({ error: "Bot check failed. Please try again." }, 403);
    return json(await createCompare(body), 201);
  } catch (err) {
    return errorResponse(err);
  }
}
