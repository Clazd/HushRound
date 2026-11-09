import { describe, expect, it } from "vitest";
import { CONFIG } from "@/lib/config";
import { applyGeneric, rewrite } from "@/lib/rewrite";
import { enforceStandardFormat, wordCount } from "@/lib/rewrite/format";
import { LocalRewriter } from "@/lib/rewrite/local";
import { RewriteError, type Rewriter, TAGS } from "@/lib/rewrite/types";

type Case = { text: string; tag: string; quasi?: RegExp; removed?: RegExp; mustNotContain?: RegExp };

/** The SP2 set of 20 test comments. */
const CASES: Case[] = [
  { text: "i didnt understand part 3 at all, the proof went way over my head", tag: "confusion" },
  { text: "Can you redo example 3 next time?", tag: "question" },
  { text: "WORST LECTURE EVER!!! so boring 😴😴", tag: "concern", mustNotContain: /😴|WORST|!!!/ },
  { text: "loved the demo with the cards, super helpful lol", tag: "praise", mustNotContain: /lol/i },
  { text: "Great examples but the pace was too fast at the end", tag: "mixed" },
  { text: "You should post the slides before class please", tag: "suggestion" },
  { text: "I was sick last week so I'm lost on the DP part", tag: "confusion", quasi: /I was sick last week/i },
  { text: "As the only one who missed the lab, I couldn't follow today", tag: "confusion", quasi: /the only one who missed the lab/i },
  { text: "Me and Sara from Group 4 think the deadline is unfair", tag: "concern", removed: /Group 4|Sara/, mustNotContain: /Sara|Group 4/ },
  { text: "my email is jane.doe@uni.edu, please send the notes", tag: "suggestion", removed: /jane\.doe@uni\.edu/, mustNotContain: /@uni\.edu/ },
  { text: "Student 2049117 here: why was the quiz moved?", tag: "question", removed: /2049117/, mustNotContain: /2049117/ },
  { text: "I'm an exchange student and the jargon is hard to follow", tag: "confusion", quasi: /exchange student/i },
  { text: "i sit in the back row and can't hear anything", tag: "concern", quasi: /sit in the back/i },
  { text: "My presentation on volcanoes got cut short, that felt unfair", tag: "concern", quasi: /presentation on volcanoes/i },
  { text: "thx this was really clear, best class so far", tag: "praise" },
  { text: "too much content, too little time. maybe slow down?", tag: "concern" },
  { text: "What is the difference between k-anonymity and l-diversity?", tag: "question" },
  { text: "Pleaseee more examples, the theory alone is kinda dry ngl", tag: "suggestion", mustNotContain: /ngl|kinda|Pleaseee/ },
  { text: "The slides were messy and hard to read but the explanations were good", tag: "mixed" },
  { text: "I have to leave early for my job so I always miss the last part", tag: "concern", quasi: /my job/i },
];

describe("SP2: rewrite into the standard format", () => {
  it("has 20 test comments", () => expect(CASES).toHaveLength(20));

  for (const c of CASES) {
    it(`rewrites: ${c.text.slice(0, 50)}`, async () => {
      const out = await rewrite(c.text, null);
      // F2 standard format
      expect(out.bullets.length).toBeGreaterThanOrEqual(1);
      expect(out.bullets.length).toBeLessThanOrEqual(CONFIG.format.maxBullets);
      for (const b of out.bullets) {
        expect(wordCount(b)).toBeLessThanOrEqual(CONFIG.format.hardWordsPerBullet);
        expect(b).toMatch(/^[A-Z"[]/);
        expect(b).toMatch(/[.?!]$/);
      }
      // Never expand.
      expect(out.bullets.join(" ").split(/\s+/).length).toBeLessThanOrEqual(Math.ceil(wordCount(c.text) * 1.25) + 6);
      expect(TAGS).toContain(out.tag);
      expect(out.tag).toBe(c.tag);
      if (c.quasi) {
        const f = out.flags.find((f) => f.kind === "quasi" && c.quasi!.test(f.phrase));
        expect(f, JSON.stringify(out.flags)).toBeDefined();
        expect(f!.generic.length).toBeGreaterThan(0);
      }
      if (c.removed) {
        expect(out.flags.some((f) => f.kind === "removed" && c.removed!.test(f.phrase)), JSON.stringify(out.flags)).toBe(true);
      }
      if (c.mustNotContain) expect(out.bullets.join(" ")).not.toMatch(c.mustNotContain);
    });
  }

  it("applies the generic version of a flagged phrase", async () => {
    const out = await rewrite("I was sick last week so I'm lost on the DP part", null);
    const idx = out.flags.findIndex((f) => f.kind === "quasi");
    const g = applyGeneric(out, idx);
    expect(g.bullets.join(" ")).not.toMatch(/sick/i);
    expect(g.bullets.join(" ")).toMatch(/for personal reasons/i);
    expect(g.flags.some((f) => f.kind === "quasi")).toBe(false);
  });
});

describe("format enforcement on AI output", () => {
  const fake = (out: unknown): Rewriter => ({ name: "fake", rewrite: async () => out as never });

  it("rejects output that adds content, after one retry", async () => {
    const long = { bullets: [Array(24).fill("word").join(" "), Array(24).fill("more").join(" ")], tag: "concern", flags: [] };
    await expect(rewrite("too fast", null, fake(long))).rejects.toBeInstanceOf(RewriteError);
  });

  it("scrubs direct identifiers the AI missed and drops flags for phrases not in the text", () => {
    const out = enforceStandardFormat(
      {
        bullets: ["- Email me at bob@x.org about the lab 😀"],
        tag: "suggestion",
        flags: [{ kind: "quasi", phrase: "the only one", reason: "x", generic: "y" }],
      },
      "email me at bob@x.org about the lab please thanks",
    );
    expect(out.bullets[0]).toBe("Email me at [removed] about the lab.");
    expect(out.flags.map((f) => f.kind)).toEqual(["removed"]);
  });

  it("rejects more than 3 points", () => {
    expect(() =>
      enforceStandardFormat({ bullets: ["A.", "B.", "C.", "D."], tag: "praise", flags: [] }, "a b c d e f g h"),
    ).toThrow(RewriteError);
  });

  it("local rewriter is deterministic about style", async () => {
    const r = new LocalRewriter();
    const a = await r.rewrite("sooo confusing!!! idk what u meant 🙃");
    expect(a.bullets.join(" ")).toBe("So confusing! I do not know what you meant.");
  });
});
