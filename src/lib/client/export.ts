"use client";

import { buildPdf, type PdfLine } from "../pdf/minipdf";
import { TAG_LABELS, TAGS } from "../rewrite/types";
import type { HostView } from "./types";

/** Results PDF, built entirely in the browser (§7). No request is made. */
export function resultsPdfLines(view: HostView): PdfLine[] {
  const b = view.batch;
  const lines: PdfLine[] = [
    { text: "HushRound results", size: 22, bold: true },
    { text: "Say it straight. Stay unseen.", size: 11, color: [0.29, 0.333, 0.471] },
    { text: `Round ${view.round.n} - exported ${new Date().toLocaleString("en-GB")}`, size: 10, gapBefore: 4, color: [0.29, 0.333, 0.471] },
  ];
  if (view.settings.prompt) lines.push({ text: `Prompt: ${view.settings.prompt}`, size: 13, bold: true, gapBefore: 14 });
  if (!b) {
    lines.push({ text: "Not enough responses to protect anonymity. Nothing was revealed.", gapBefore: 12 });
    return lines;
  }
  if (b.aggregates.mood) lines.push({ text: `Classroom weather: ${b.aggregates.weather} - ${b.aggregates.headline}`, size: 12, gapBefore: 12 });
  const shown = TAGS.filter((t) => b.aggregates.tags[t].value !== null);
  if (shown.length > 0) {
    lines.push({ text: shown.map((t) => `${TAG_LABELS[t]} ${b.aggregates.tags[t].display}`).join("   "), size: 11, gapBefore: 6 });
    lines.push({ text: "Numbers include a little random noise to protect individuals.", size: 9, color: [0.29, 0.333, 0.471] });
  }
  if (b.voice.length > 0) {
    lines.push({ text: "Class Voice", size: 14, bold: true, gapBefore: 16 });
    b.voice.forEach((v, i) => {
      const agree = b.cosign ? `, ${b.cosign[i].display} agree` : "";
      lines.push({ text: `${v.statement} (${TAG_LABELS[v.tag]}, ${v.count.display}${agree})`, size: 11, gapBefore: 4 });
    });
  }
  if (b.breakdown && b.breakdown.groups.length > 0) {
    lines.push({ text: b.breakdown.question, size: 14, bold: true, gapBefore: 16 });
    for (const g of b.breakdown.groups) {
      lines.push({ text: `${g.label} (${g.size.display}): praise ~${g.shares.praise}%, mixed ~${g.shares.mixed}%, concern ~${g.shares.concern}%`, size: 11 });
    }
  }
  if (b.summaryOnly) {
    lines.push({ text: "Individual comments are hidden in small classes.", size: 10, gapBefore: 12, color: [0.29, 0.333, 0.471] });
    return lines;
  }
  lines.push({ text: b.voice.length > 0 ? "Other comments (shuffled)" : "Comments (shuffled)", size: 14, bold: true, gapBefore: 16 });
  b.items.forEach((item, i) => {
    lines.push({ text: `${i + 1}. [${TAG_LABELS[item.tag]}]`, size: 10, bold: true, gapBefore: 8, color: [0.29, 0.333, 0.471] });
    for (const bullet of item.bullets) lines.push({ text: `- ${bullet}`, size: 11, indent: 12 });
  });
  return lines;
}

export function exportResultsPdf(view: HostView) {
  const bytes = buildPdf(resultsPdfLines(view), `HushRound round ${view.round.n}`);
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `hushround-round-${view.round.n}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
