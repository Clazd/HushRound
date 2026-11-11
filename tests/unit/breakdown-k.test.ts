import { describe, expect, it } from "vitest";
import { safeBreakdown } from "@/lib/privacy/breakdown";

describe("F14 breakdown k-rule (finding from the §13 evaluation)", () => {
  it("a 2-person group is never shown alone, even when noise pushes its size over k", () => {
    const groups = [
      { concern: 1, mixed: 0, praise: 1 }, // 2 people, but diverse
      { concern: 4, mixed: 3, praise: 4 },
      { concern: 4, mixed: 4, praise: 3 },
    ];
    // +4 per cell: the tiny group's noisy size is 14, far above k.
    const view = safeBreakdown("Which section?", ["A", "B", "C"], groups, { noise: () => 4 });
    expect(view.groups.map((g) => g.label)).not.toContain("A");
  });
});
