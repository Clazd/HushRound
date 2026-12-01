import { z } from "zod";

export const TAGS = ["question", "confusion", "suggestion", "praise", "concern", "mixed"] as const;
export type Tag = (typeof TAGS)[number];

export const TAG_LABELS: Record<Tag, string> = {
  question: "Question",
  confusion: "Confusion",
  suggestion: "Suggestion",
  praise: "Praise",
  concern: "Concern",
  mixed: "Mixed",
};

/**
 * A flag shown to the student (§8.2):
 * - "quasi": a personal detail still in the text; `generic` is a safer wording.
 * - "removed": a direct identifier that was suppressed; informational only.
 */
export const FlagSchema = z.object({
  kind: z.enum(["quasi", "removed"]),
  phrase: z.string().max(200),
  reason: z.string().max(200),
  generic: z.string().max(200),
});
export type Flag = z.infer<typeof FlagSchema>;

/** What the professor would see, plus the flags for the student. */
export const PreviewSchema = z.object({
  bullets: z.array(z.string().min(1).max(400)).min(1).max(3),
  tag: z.enum(TAGS),
  flags: z.array(FlagSchema).max(8),
});
export type Preview = z.infer<typeof PreviewSchema>;

/** What goes into the pool: nothing but the text and its tag (F4). */
export interface PoolItem {
  bullets: string[];
  tag: Tag;
  /** Server only, never shown: how many asked it, once similar questions are merged (1 if absent). */
  askers?: number;
}

export class RewriteError extends Error {
  constructor(
    message: string,
    readonly code: "unavailable" | "invalid_output" | "refused" | "empty",
  ) {
    super(message);
  }
}

export interface Rewriter {
  readonly name: string;
  rewrite(text: string, prompt: string | null): Promise<Preview>;
}
