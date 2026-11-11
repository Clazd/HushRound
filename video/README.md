# HushRound demo video (Remotion)

The logo tells the story: the round is the class, the two stems are the class and the professor,
and the amber wave is a voice that crosses without its name.

```bash
npm i
npx remotion studio                                   # preview and edit
npx remotion render HushRoundDemo out/HushRound-demo.mp4
npx remotion render HushRoundDemo out/HushRound-demo-vo.mp4 --props='{"withVoiceover":true}'
```

- Scenes: `src/scenes/Opening.tsx` (fly into the round, the lecture hall from your seat, 30 heads turn around),
  `src/scenes/Story.tsx` (two people, the voice) and `src/scenes/Brand.tsx` (logo, three modes, outro).
  Between the logo, the modes and the outro the camera dives into the round and comes out of it (`Dive` in `src/common.tsx`).
- Timing: `SCENES` in `src/theme.ts`; the music's cue sheet uses the same lengths (`scripts/make-music.py`).
- Music and sound effects: synthesised by `scripts/make-music.py` (no samples, no licences). Effects are their
  own track (`public/sfx.mp3`) so they are not ducked under the voice.
- Voiceover script for ElevenLabs: `voiceover-script.md`; the finished MP3 goes in `public/voiceover.mp3`.
