import { json } from "@/lib/api/http";
import { isServerB } from "@/lib/mpc/b-http";

export const dynamic = "force-dynamic";

/** Liveness only (no data). Lets a deployment check that Server B is up. */
export async function GET() {
  return isServerB() ? json({ ok: true }) : json({ error: "Not found" }, 404);
}
