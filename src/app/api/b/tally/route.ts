import { bStore, handleB } from "@/lib/mpc/b-http";
import type { TallyRequest } from "@/lib/mpc/protocol";
import { bTally } from "@/lib/mpc/server-b";

export const dynamic = "force-dynamic";

/** F18: Server B's noisy sum share for one window. */
export async function POST(req: Request) {
  return handleB(req, "/api/b/tally", async (body) => bTally(bStore(), body as TallyRequest));
}
