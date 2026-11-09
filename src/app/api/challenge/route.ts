import { json } from "@/lib/api/http";
import { issueChallenge } from "@/lib/session/botcheck";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const purpose = new URL(req.url).searchParams.get("purpose") === "create" ? "create" : "join";
  return json(issueChallenge(purpose));
}
