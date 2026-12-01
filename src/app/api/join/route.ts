import { errorResponse, json, readJson } from "@/lib/api/http";
import { verifyChallenge } from "@/lib/session/botcheck";
import { joinSession, resolveJoinCode } from "@/lib/session/service";

export const dynamic = "force-dynamic";

/** Is this join code live? Lets the phone show "expired" before doing the bot check. */
export async function GET(req: Request) {
  const doc = await resolveJoinCode(new URL(req.url).searchParams.get("code"));
  // The session id alone grants nothing: every student call needs a device token.
  if (doc && !doc.joinOpen) return json({ valid: false, closed: true });
  return json(doc ? { valid: true, sessionId: doc.id } : { valid: false });
}

/** Join with a live code. Returns a fresh random device token (never a fingerprint). */
export async function POST(req: Request) {
  try {
    const body = await readJson<{ code?: unknown; challenge?: unknown; nonce?: unknown }>(req);
    const doc = await resolveJoinCode(body.code);
    if (!doc) return json({ error: "This code has expired. Use the one on the screen now." }, 404);
    if (!doc.joinOpen) return json({ error: "Joining is closed for this session." }, 403);
    if (!(await verifyChallenge("join", body.challenge, body.nonce))) {
      return json({ error: "Bot check failed. Please try again." }, 403);
    }
    const token = await joinSession(doc);
    return json({ sessionId: doc.id, token }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
