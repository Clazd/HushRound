import { handleB } from "@/lib/mpc/b-http";
import { serverBPublicKey } from "@/lib/mpc/server-b";

export const dynamic = "force-dynamic";

/** Server B's public key; phones encrypt B's shares to it (relayed through Server A). */
export async function GET(req: Request) {
  return handleB(req, "/api/b/key", async () => ({ key: serverBPublicKey() }));
}
