# HushRound demo: voiceover script (ElevenLabs)

Model: **Eleven v3** (it reads the `[tags]` as delivery directions; it does not say them).
Paste everything between the lines as **one** text, generate once, and export a single MP3.
Target length: about 60 seconds (the video is 68 s). A calm, warm voice works best.

---

[softly] Every class has that one question… [short pause] the one nobody asks.

[whispers] Because asking means thirty heads turn around. [nervous laugh] At once.

[curious] On one side, the class. On the other, the professor. [short pause] And in between… a gap.

[warmly] HushRound closes that gap. You speak, your words are mixed with everyone else's, and your name just… [mischievously] disappears.

[excited] This is HushRound. [short pause] Say it straight. Stay unseen.

During class, students ask and vote, and only what the class agrees on reaches the screen.

After class, every comment appears at the same moment. [laughs softly] No guessing games.

On presentation day, the class rates each talk, and only the presenter sees the feedback.

[warmly] Honest feedback, from every seat. [long pause] HushRound. [confident] Scan. Speak. Stay unseen.

---

## Where each line lands (for syncing)

| Video time | Scene | Line starts with |
|---|---|---|
| 0–7 s | Silence | "Every class has that one question" |
| 7–13 s | Seen (spotlight) | "Because asking means" |
| 13–21 s | Two people | "On one side, the class" |
| 21–31 s | The voice | "HushRound closes that gap" |
| 31–38 s | Logo | "This is HushRound" |
| 38–45 s | Live questions | "During class" |
| 45–52 s | After class | "After class" |
| 52–59 s | Presentations | "On presentation day" |
| 59–68 s | Outro | "Honest feedback, from every seat" |

When the MP3 is ready, put it at `public/voiceover.mp3`. The scene lengths in `src/theme.ts` will be
retimed to the voice, and the music ducks under it (`withVoiceover: true`).
