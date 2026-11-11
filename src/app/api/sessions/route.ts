import { errorResponse, json, readJson } from "@/lib/api/http";
import { verifyChallenge } from "@/lib/session/botcheck";
import { pubFromHex } from "@/lib/crypto/ecies";
import { getServerB } from "@/lib/mpc/client";
import { createSession, type SettingsInput } from "@/lib/session/service";

export const dynamic = "force-dynamic";

/** Create a session (H2 → Start). Returns the host key once; only its hash is stored. */
export async function POST(req: Request) {
  try {
    const body = await readJson<{ challenge?: unknown; nonce?: unknown; settings?: SettingsInput; sealed?: unknown }>(req, 16_384);
    if (!(await verifyChallenge("create", body.challenge, body.nonce))) {
      return json({ error: "Bot check failed. Please try again." }, 403);
    }
    // Two-server live modes (F18/F19): pin Server B's public key for this session.
    let serverBKey: string | null = null;
    const s = body.settings;
    if (s?.mode === "live" && (s.liveTally === "two-server" || s.liveTally === "alert")) {
      const b = getServerB();
      const key = b ? await b.publicKey().catch(() => null) : null;
      serverBKey = pubFromHex(key) ? key : null;
    }
    const { doc, hostKey } = await createSession(body.settings ?? {}, Date.now(), undefined, { sealed: body.sealed, serverBKey });
    return json({ id: doc.id, hostKey }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
