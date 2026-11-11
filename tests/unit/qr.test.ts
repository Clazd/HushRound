import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { qrLayout, qrSvgWithLogo } from "@/lib/qr";

/** Draw the code as a phone camera would see it, with the mark as a solid dark disc in the cleared square (worst case). */
function decode(text: string): string | null {
  const { size, dark, logo } = qrLayout(text);
  const px = 6;
  const margin = 4;
  const W = (size + 2 * margin) * px;
  const data = new Uint8ClampedArray(W * W * 4).fill(255);
  const paint = (x: number, y: number) => {
    const i = (y * W + x) * 4;
    data[i] = 11;
    data[i + 1] = 20;
    data[i + 2] = 48;
  };
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!dark[r * size + c]) continue;
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) paint((c + margin) * px + x, (r + margin) * px + y);
    }
  }
  const cx = (logo.start + logo.side / 2 + margin) * px;
  const rad = ((logo.side - 1) / 2) * px;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if ((x - cx) ** 2 + (y - cx) ** 2 <= rad * rad) paint(x, y);
  return jsQR(data, W, W)?.data ?? null;
}

describe("join QR with the logo in the middle", () => {
  const codes = ["ABCDEF", "K7MP2Q", "Z9Z9Z9", "HJKMNP"];
  const origins = [
    "https://hushround.com",
    "http://localhost:3100",
    "https://hamsat.app",
    "https://hushround-git-main-someone-projects.vercel.app",
    "https://a-much-longer-preview-deployment-name-for-testing.vercel.app",
  ];
  it("still decodes, for short and long web addresses", () => {
    for (const o of origins) for (const c of codes) expect(decode(`${o}/j/${c}`), `${o}/j/${c}`).toBe(`${o}/j/${c}`);
  });

  it("clears whole modules in the exact centre, well under what level H can rebuild", () => {
    for (const o of origins) {
      const { size, logo } = qrLayout(`${o}/j/ABCDEF`);
      expect(logo.side % 2).toBe(1);
      expect(logo.start * 2 + logo.side).toBe(size);
      expect((logo.side * logo.side) / (size * size)).toBeLessThan(0.08);
    }
  });

  it("is one SVG in the QR's own two colours, with nothing loaded from elsewhere", () => {
    const svg = qrSvgWithLogo("https://hushround.com/j/ABCDEF");
    expect(svg.match(/<svg/g)).toHaveLength(1);
    expect(svg).not.toMatch(/href|url\(|<image/);
    const colours = new Set(svg.match(/#[0-9A-Fa-f]{6}/g));
    expect([...colours].sort()).toEqual(["#0B1430", "#FFFFFF"]);
  });
});
