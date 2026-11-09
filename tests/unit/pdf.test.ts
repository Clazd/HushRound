import { describe, expect, it } from "vitest";
import { buildPdf, pdfSafe, wrap } from "@/lib/pdf/minipdf";

describe("browser PDF export", () => {
  it("produces a well-formed PDF with correct xref offsets", () => {
    const lines = [{ text: "HushRound results", size: 20, bold: true }];
    for (let i = 0; i < 120; i++) lines.push({ text: `Comment ${i}: the pace (part two) was too fast — please slow down.`, size: 11, bold: false });
    const bytes = buildPdf(lines);
    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("(Comment 119: the pace \\(part two\\) was too fast - please slow down.) Tj");
    const pages = Number(text.match(/\/Count (\d+)/)![1]);
    expect(pages).toBeGreaterThan(1);
    // Every xref entry points at "N 0 obj".
    const xrefStart = Number(text.match(/startxref\n(\d+)/)![1]);
    const entries = text.slice(xrefStart).split("\n").slice(3).filter((l) => / n $/.test(l));
    entries.forEach((e, i) => expect(text.slice(Number(e.slice(0, 10))).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });

  it("escapes and sanitises text", () => {
    expect(pdfSafe("a(b)\\c ☀️")).toBe("a\\(b\\)\\\\c ??");
    expect(wrap("one two three four five six seven", 11, 60).length).toBeGreaterThan(1);
  });
});
