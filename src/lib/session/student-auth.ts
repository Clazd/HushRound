import { deviceToken, json } from "../api/http";
import type { SessionDoc } from "./model";
import { checkToken, loadAndAdvance } from "./service";

export async function requireStudent(
  req: Request,
  id: string,
): Promise<{ doc: SessionDoc; tokenH: string } | { response: Response }> {
  const doc = await loadAndAdvance(id);
  if (!doc) return { response: json({ error: "Session ended" }, 404) };
  const tokenH = await checkToken(doc, deviceToken(req));
  if (!tokenH) return { response: json({ error: "Not joined" }, 403) };
  return { doc, tokenH };
}
