import { bStore, handleB } from "@/lib/mpc/b-http";
import type { GcStartRequest } from "@/lib/mpc/protocol";
import { bGcStart } from "@/lib/mpc/server-b";

export const dynamic = "force-dynamic";

/** F19 round 1 (demo): Server B fixes its input and answers the oblivious transfer. */
export async function POST(req: Request) {
  return handleB(req, "/api/b/gc/start", async (body) => bGcStart(bStore(), body as GcStartRequest));
}
