/**
 * Shared helpers for the §13 evaluation scripts: result files, Markdown
 * tables and a small static SVG line chart for the report.
 *
 * Chart rules (dataviz method): one y-axis, thin 2 px lines, 8 px markers
 * with a 2 px surface ring, recessive grid, categorical hues in fixed order
 * (validated: blue, orange, aqua), a legend AND direct labels, text in text
 * colours only, and every chart ships next to a table with the same numbers.
 * Native <title> tooltips give a hover value on each marker.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

export const RESULTS = path.resolve(__dirname, "results");

export function save(name: string, content: string) {
  mkdirSync(RESULTS, { recursive: true });
  writeFileSync(path.join(RESULTS, name), content);
  console.log(`  wrote eval/results/${name}`);
}

export function mdTable(header: string[], rows: (string | number)[][]): string {
  const line = (cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...rows.map(line)].join("\n");
}

export const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "—");

const C = {
  surface: "#fcfcfb",
  text: "#0b0b0b",
  text2: "#52514e",
  grid: "#e6e5e1",
  axis: "#b9b8b2",
  series: ["#2a78d6", "#eb6834", "#1baf7a"],
};

export interface Series {
  name: string;
  points: { x: number; y: number }[];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

export function lineChart(opts: {
  title: string;
  subtitle: string;
  xLabel: string;
  yLabel: string;
  series: Series[];
  logX?: boolean;
  yFormat?: (v: number) => string;
}): string {
  if (opts.series.length > 3) throw new Error("max 3 series (validated palette slots)");
  const W = 760;
  const H = 440;
  const m = { l: 72, r: 150, t: 92, b: 64 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const xs = opts.series.flatMap((s) => s.points.map((p) => p.x));
  const ys = opts.series.flatMap((s) => s.points.map((p) => p.y));
  const fx = (v: number) => (opts.logX ? Math.log10(v) : v);
  const x0 = fx(Math.min(...xs));
  const x1 = fx(Math.max(...xs));
  const yMax = niceMax(Math.max(...ys));
  const X = (v: number) => m.l + ((fx(v) - x0) / (x1 - x0 || 1)) * pw;
  const Y = (v: number) => m.t + ph - (v / yMax) * ph;
  const yf = opts.yFormat ?? ((v: number) => String(Math.round(v * 100) / 100));
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(opts.title)}" font-family="Inter, Helvetica, Arial, sans-serif">`);
  out.push(`<rect width="${W}" height="${H}" fill="${C.surface}"/>`);
  out.push(`<text x="${m.l}" y="30" font-size="17" font-weight="600" fill="${C.text}">${esc(opts.title)}</text>`);
  out.push(`<text x="${m.l}" y="50" font-size="12" fill="${C.text2}">${esc(opts.subtitle)}</text>`);
  // Legend (≥ 2 series), one row above the plot.
  let lx = m.l;
  opts.series.forEach((s, i) => {
    out.push(`<circle cx="${lx + 5}" cy="70" r="5" fill="${C.series[i]}"/>`);
    out.push(`<text x="${lx + 15}" y="74" font-size="12" fill="${C.text}">${esc(s.name)}</text>`);
    lx += 24 + s.name.length * 7;
  });
  // Grid + y ticks.
  for (let i = 0; i <= 4; i++) {
    const v = (yMax * i) / 4;
    out.push(`<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(v)}" y2="${Y(v)}" stroke="${C.grid}" stroke-width="1"/>`);
    out.push(`<text x="${m.l - 8}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="${C.text2}">${esc(yf(v))}</text>`);
  }
  out.push(`<line x1="${m.l}" x2="${m.l + pw}" y1="${m.t + ph}" y2="${m.t + ph}" stroke="${C.axis}" stroke-width="1"/>`);
  // x ticks at the data's x values.
  for (const v of [...new Set(xs)].sort((a, b) => a - b)) {
    out.push(`<text x="${X(v)}" y="${m.t + ph + 18}" font-size="11" text-anchor="middle" fill="${C.text2}">${v}</text>`);
  }
  out.push(`<text x="${m.l + pw / 2}" y="${H - 16}" font-size="12" text-anchor="middle" fill="${C.text2}">${esc(opts.xLabel)}</text>`);
  out.push(`<text transform="translate(18 ${m.t + ph / 2}) rotate(-90)" font-size="12" text-anchor="middle" fill="${C.text2}">${esc(opts.yLabel)}</text>`);
  const ends: { name: string; x: number; y: number }[] = [];
  // Lines, markers with a surface ring and a hover title, then a direct label at the end.
  opts.series.forEach((s, i) => {
    const pts = [...s.points].sort((a, b) => a.x - b.x);
    out.push(`<polyline fill="none" stroke="${C.series[i]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ")}"/>`);
    for (const p of pts) {
      out.push(`<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="4" fill="${C.series[i]}" stroke="${C.surface}" stroke-width="2"><title>${esc(`${s.name}: ${opts.xLabel} ${p.x} → ${yf(p.y)}`)}</title></circle>`);
    }
    const last = pts[pts.length - 1];
    ends.push({ name: s.name, x: X(last.x) + 10, y: Y(last.y) + 4 });
  });
  // Direct labels: keep at least 15 px apart so converging lines don't collide.
  ends.sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 15);
  for (const e of ends) out.push(`<text x="${e.x}" y="${e.y.toFixed(1)}" font-size="12" fill="${C.text}">${esc(e.name)}</text>`);
  out.push(`</svg>`);
  return out.join("\n");
}
