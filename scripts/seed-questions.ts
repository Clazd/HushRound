/**
 * Dev helper: join a running session with a few fake phones and ask one
 * question from each, so the projector can be tried without real students.
 *
 *   npx vite-node scripts/seed-questions.ts <JOINCODE> [count] [baseUrl]
 *   npx vite-node scripts/seed-questions.ts <JOINCODE> vote [count] [baseUrl]   (count phones agree with every open question)
 *
 * Only for a local dev server. Each phone goes through the same bot check and
 * privacy check as a real one.
 */
import { solvePow } from "../src/lib/crypto/pow";

const args = process.argv.slice(2);
const voteMode = args[1] === "vote";
const [code, countArg, baseArg] = voteMode ? [args[0], args[2], args[3]] : args;
const base = baseArg ?? "http://localhost:3123";
const count = Number(countArg ?? 3);
const QUESTIONS = [
  "Can you go over the proof on slide twelve again?",
  "What is the difference between k-anonymity and l-diversity?",
  "Will the exam cover differential privacy?",
  "Can we get the slides before the lecture?",
  "Why does the mix need at least three questions?",
];

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path}: ${res.status} ${JSON.stringify(data)}`);
  return data;
}

async function main() {
  if (!code) throw new Error("Usage: seed-questions.ts <JOINCODE> [count] [baseUrl]");
  for (let i = 0; i < count; i++) {
    const { challenge, bits } = await (await fetch(`${base}/api/challenge?purpose=join`)).json();
    const nonce = await solvePow(challenge, bits);
    const { sessionId, token } = await post("/api/join", { code, challenge, nonce });
    const h = { "x-device-token": token };
    if (voteMode) {
      const view = await (await fetch(`${base}/api/sessions/${sessionId}/student`, { headers: h })).json();
      for (const q of view.gate.open) await post(`/api/sessions/${sessionId}/gate`, { action: "vote", item: q.id, v: "a" }, h);
      console.log(`phone ${i + 1}: agreed with ${view.gate.open.length}`);
      continue;
    }
    const chk = await post(`/api/sessions/${sessionId}/gate`, { action: "check", text: QUESTIONS[i % QUESTIONS.length] }, h);
    await post(`/api/sessions/${sessionId}/gate`, { action: "ask", item: { bullets: chk.preview.bullets, tag: chk.preview.tag }, sig: chk.itemSig }, h);
    console.log(`phone ${i + 1}: asked`);
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
