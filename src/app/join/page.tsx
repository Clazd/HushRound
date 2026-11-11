"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PrimaryButton, Starfield, ThemeRoot } from "@/components/ui";
import { Wordmark } from "@/components/Logo";
import { CONFIG } from "@/lib/config";

/** Manual entry of the code shown under the QR. */
export default function JoinByCode() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (
    <ThemeRoot theme="night" className="relative">
      <Starfield />
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6">
        <Wordmark size={40} animated />
        <h1 className="font-heading text-3xl font-bold">Join a round</h1>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (clean.length === CONFIG.joinCodeLength) router.push(`/j/${clean}`);
          }}
        >
          <label className="block">
            <span className="mb-2 block text-fg-muted">Enter the code on the screen</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={8}
              className="min-h-14 w-full rounded-[var(--radius-input)] border border-line-strong bg-raised px-4 text-center font-heading text-3xl tracking-[0.3em]"
              aria-label="Join code"
            />
          </label>
          <PrimaryButton full size="lg" type="submit" disabled={clean.length !== CONFIG.joinCodeLength}>
            Join
          </PrimaryButton>
        </form>
      </main>
    </ThemeRoot>
  );
}
