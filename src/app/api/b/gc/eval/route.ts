import { bStore, handleB } from "@/lib/mpc/b-http";
import type { GcEvalRequest } from "@/lib/mpc/protocol";
import { bGcEval } from "@/lib/mpc/server-b";

export const dynamic = "force-dynamic";

/** F19 round 2 (demo): Server B evaluates the garbled circuit and returns only the output label. */
export async function POST(req: Request) {
  return handleB(req, "/api/b/gc/eval", async (body) => bGcEval(bStore(), body as GcEvalRequest));
}
