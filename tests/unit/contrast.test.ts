import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CONTRAST_PAIRS, contrastRatio, DAY, NIGHT } from "@/design/tokens";

describe("§10.3 contrast (WCAG 2.2 AA)", () => {
  for (const p of CONTRAST_PAIRS) {
    it(`${p.theme}: ${p.label} ≥ ${p.min}:1`, () => {
      expect(contrastRatio(p.fg, p.bg)).toBeGreaterThanOrEqual(p.min);
    });
  }
});

describe("globals.css matches tokens.ts", () => {
  const css = readFileSync(path.join(__dirname, "../../src/app/globals.css"), "utf8");
  const block = (selector: string) => {
    const start = css.indexOf(selector);
    expect(start).toBeGreaterThan(-1);
    return css.slice(start, css.indexOf("}", start));
  };
  const check = (name: string, tokens: Record<string, string>, selector: string) => {
    it(`${name} tokens`, () => {
      const b = block(selector);
      for (const [k, v] of Object.entries(tokens)) {
        const m = b.match(new RegExp(`--${k}:\\s*(#[0-9A-Fa-f]{6})`));
        expect(m?.[1]?.toUpperCase(), `--${k}`).toBe(v.toUpperCase());
      }
    });
  };
  check("night", NIGHT, '[data-theme="night"]');
  check("day", DAY, '[data-theme="day"]');
});
