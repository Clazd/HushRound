/**
 * Join QR with the HushRound mark in the middle, drawn in the browser (no
 * third-party service).
 *
 * The mark is not pasted on top of the code: a square of WHOLE modules is
 * left empty in the centre and a one-colour version of the mark (the QR's own
 * dark and light colours) is drawn inside it, with a light margin. Error
 * correction level H can rebuild about 30% of the code; the cleared square is
 * well under 10%. Tested by decoding the result (tests/unit/qr.test.ts).
 */
import QRCode from "qrcode";

export interface QrLayout {
  size: number;
  /** Row-major dark modules, after clearing the logo square. */
  dark: boolean[];
  /** The cleared square: first module and side length (odd, so it is centred). */
  logo: { start: number; side: number };
}

export function qrLayout(text: string): QrLayout {
  const qr = QRCode.create(text, { errorCorrectionLevel: "H" });
  const size = qr.modules.size;
  // About 23% of the width, odd so it sits exactly in the middle.
  let side = Math.round(size * 0.23);
  if (side % 2 === 0) side++;
  side = Math.max(5, side);
  const start = (size - side) / 2;
  const dark: boolean[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inLogo = r >= start && r < start + side && c >= start && c < start + side;
      dark.push(!inLogo && qr.modules.get(r, c) === 1);
    }
  }
  return { size, dark, logo: { start, side } };
}

/** The mark in one colour pair, on a 64-unit grid (same shapes as public/logo-mark.svg). */
function monoMark(dark: string, light: string): string {
  const wave = "M18.5 32 C20.5 24.5 24 24.5 26 32 C28 38 31 38 33 32 C34.5 28.5 36.5 28.5 38 32 C39.5 34 42 34 45.5 32";
  return [
    `<circle cx="32" cy="32" r="31" fill="${dark}"/>`,
    `<rect x="19" y="15" width="8" height="34" rx="4" fill="${light}"/>`,
    `<rect x="37" y="15" width="8" height="34" rx="4" fill="${light}"/>`,
    // A dark outline around the light wave keeps it readable where it crosses the light stems.
    `<path d="${wave}" fill="none" stroke="${dark}" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="${wave}" fill="none" stroke="${light}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  ].join("");
}

export function qrSvgWithLogo(text: string, colors = { dark: "#0B1430", light: "#FFFFFF" }, margin = 1): string {
  const { size, dark, logo } = qrLayout(text);
  const total = size + 2 * margin;
  let d = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) if (dark[r * size + c]) d += `M${c + margin} ${r + margin}h1v1h-1z`;
  }
  // The mark fills the cleared square minus half a module of light margin on each side.
  const inner = logo.side - 1;
  const scale = inner / 64;
  const at = logo.start + margin + 0.5;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">`,
    `<rect width="${total}" height="${total}" fill="${colors.light}"/>`,
    `<path d="${d}" fill="${colors.dark}"/>`,
    `<g transform="translate(${at} ${at}) scale(${scale})" shape-rendering="geometricPrecision">${monoMark(colors.dark, colors.light)}</g>`,
    `</svg>`,
  ].join("");
}
