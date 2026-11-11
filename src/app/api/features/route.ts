import { json } from "@/lib/api/http";
import { getServerB } from "@/lib/mpc/client";

export const dynamic = "force-dynamic";

/** Which optional features this deployment offers (no secrets, no session data). */
export async function GET() {
  return json({ twoServer: getServerB() !== null });
}
