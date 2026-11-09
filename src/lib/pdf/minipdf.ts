/**
 * A tiny PDF writer for the results export (§7: generated in the host's
 * browser, never on our server). Text only, Helvetica, A4, word-wrapped.
 * No dependency, so nothing is fetched when the host clicks Export.
 */

export type PdfLine = { text: string; size?: number; bold?: boolean; gapBefore?: number; indent?: number; color?: [number, number, number] };

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;

/** Map to WinAnsi-safe ASCII and escape PDF string delimiters. */
export function pdfSafe(s: string): string {
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[~]/g, "~")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/** Approximate Helvetica advance width (em) per character class. */
function charWidth(ch: string, bold: boolean): number {
  if ("il.,:;'!|".includes(ch)) return 0.28;
  if ("fjrt()[]-".includes(ch)) return 0.36;
  if (ch === " ") return 0.28;
  if ("mwMW".includes(ch)) return 0.86;
  if (/[A-Z]/.test(ch)) return bold ? 0.72 : 0.68;
  return bold ? 0.58 : 0.55;
}

export function wrap(text: string, size: number, maxWidth: number, bold = false): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  const width = (s: string) => [...s].reduce((w, c) => w + charWidth(c, bold), 0) * size;
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (width(candidate) <= maxWidth || !line) line = candidate;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export function buildPdf(content: PdfLine[], title = "HushRound results"): Uint8Array {
  const pages: string[] = [];
  let ops: string[] = [];
  let y = PAGE_H - MARGIN;
  const flush = () => {
    pages.push(ops.join("\n"));
    ops = [];
    y = PAGE_H - MARGIN;
  };
  for (const item of content) {
    const size = item.size ?? 11;
    const indent = item.indent ?? 0;
    const leading = size * 1.35;
    y -= item.gapBefore ?? 0;
    const [r, g, b] = item.color ?? [0.043, 0.078, 0.188];
    for (const l of wrap(item.text, size, PAGE_W - 2 * MARGIN - indent, item.bold)) {
      if (y - leading < MARGIN) flush();
      y -= leading;
      ops.push(
        `BT /${item.bold ? "F2" : "F1"} ${size} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${(MARGIN + indent).toFixed(2)} ${y.toFixed(2)} Td (${pdfSafe(l)}) Tj ET`,
      );
    }
  }
  flush();

  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length;
  };
  const catalog = add(""); // placeholder 1
  const pagesObj = add(""); // placeholder 2
  const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pageIds: number[] = [];
  for (const p of pages) {
    const stream = add(`<< /Length ${p.length} >>\nstream\n${p}\nendstream`);
    pageIds.push(
      add(
        `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${stream} 0 R >>`,
      ),
    );
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objects[pagesObj - 1] = `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  const info = add(`<< /Title (${pdfSafe(title)}) /Producer (HushRound) >>`);

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Content is pure ASCII after pdfSafe, so chars = bytes.
  return new TextEncoder().encode(out);
}
