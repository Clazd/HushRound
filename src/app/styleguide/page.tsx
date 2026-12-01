"use client";

/** SP0 styleguide: every §10.5 component in Night and Day. */
import { useState } from "react";
import {
  CommentBox,
  FlagBanner,
  JoinedCounter,
  NoiseNote,
  PrimaryButton,
  PrivacyCheckCard,
  QRPanel,
  SecondaryButton,
  Starfield,
} from "@/components/ui";
import { DAY, NIGHT } from "@/design/tokens";
import { fromNoisy } from "@/lib/privacy/release";

const joined = fromNoisy(23, 5);
const few = fromNoisy(2, 5);

export default function Styleguide() {
  return (
    <div className="min-h-dvh bg-[#0B1430]">
      <header className="mx-auto max-w-[1400px] px-6 py-8 text-[#EEF1FA]">
        <h1 className="font-heading text-3xl font-bold">HamsRound styleguide</h1>
        <p className="text-[#A7B0CC]">Quiet Sky: Night (student phones) and Day (projector and host laptop).</p>
      </header>
      <div className="mx-auto grid max-w-[1400px] gap-6 px-6 pb-16 lg:grid-cols-2">
        <ThemePanel theme="night" />
        <ThemePanel theme="day" />
      </div>
    </div>
  );
}

function ThemePanel({ theme }: { theme: "night" | "day" }) {
  const [draft, setDraft] = useState("can u redo part 3?? didnt get it");
  const tokens = theme === "night" ? NIGHT : DAY;
  return (
    <section data-theme={theme} className="relative overflow-hidden rounded-3xl bg-bg p-6 text-fg" data-testid={`panel-${theme}`}>
      {theme === "night" && <Starfield count={30} />}
      <div className="relative space-y-8">
        <h2 className="font-heading text-2xl font-bold capitalize">{theme}</h2>

        <Group title="Colour tokens">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {Object.entries(tokens).map(([k, v]) => (
              <div key={k} className="rounded-lg border border-line p-2 text-xs">
                <span className="mb-1 block h-6 rounded" style={{ background: `var(--${k})` }} />
                <span className="block font-medium">--{k}</span>
                <span className="text-fg-muted">{v}</span>
              </div>
            ))}
          </div>
        </Group>

        <Group title="Typography">
          <p className="font-heading text-[32px] font-bold leading-tight">Plus Jakarta Sans 700</p>
          <p className="font-heading text-2xl font-semibold">Plus Jakarta Sans 600</p>
          <p className="text-base">Inter 400 body text. Numbers are tabular: <span className="tabular">0123456789</span></p>
          <p className="text-base font-medium text-fg-muted">Inter 500 muted</p>
          <p className="text-accent-text">Accent text and links</p>
        </Group>

        <Group title="Buttons">
          <div className="flex flex-wrap gap-3">
            <PrimaryButton>Primary</PrimaryButton>
            <SecondaryButton>Secondary</SecondaryButton>
            <PrimaryButton disabled>Disabled</PrimaryButton>
          </div>
        </Group>

        <Group title="Joined counter">
          <div className="flex flex-wrap gap-6">
            <JoinedCounter joined={joined} />
            <JoinedCounter joined={few} />
            <JoinedCounter joined={null} />
          </div>
          <NoiseNote />
        </Group>

        <Group title="Comment box">
          <CommentBox label="Ask a question" value={draft} onChange={setDraft} />
        </Group>

        <Group title="Privacy check card · flag banners">
          <PrivacyCheckCard
            original="i was sick last week so can u redo the DP part lol"
            bullets={["I was sick last week. Can you go over the differential privacy part again?"]}
          />
          <FlagBanner phrase="I was sick last week" reason="Mentions your absence" onGeneric={() => undefined} onEdit={() => undefined} />
          <FlagBanner phrase="Group 4" reason="Removed a group name" removed />
        </Group>

        <Group title="QR panel">
          <div className="h-[520px]">
            <QRPanel url="https://hushround.com/j/ABC234" code="ABC234" />
          </div>
        </Group>
      </div>
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-fg-muted">{title}</h3>
      {children}
    </div>
  );
}
