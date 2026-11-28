/**
 * §13 evaluation harness. Run all:   npm run eval
 * or some:                          npm run eval -- gate mix authorship
 * Results (Markdown tables, CSV, SVG charts) land in eval/results/.
 */
import { run as authorship } from "./authorship";
import { run as gate } from "./gate-approval";
import { run as mix } from "./mix-entropy";

const ALL: Record<string, () => void | Promise<void>> = { gate, mix, authorship };

async function main() {
  const wanted = process.argv.slice(2).filter((a) => a in ALL);
  for (const name of wanted.length ? wanted : Object.keys(ALL)) await ALL[name]();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
