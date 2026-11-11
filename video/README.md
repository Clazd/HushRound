# HushRound demo video (Remotion)

The logo tells the story: the round is the class, the two stems are the class and the professor,
and the amber wave is a voice that crosses without its name.

```bash
npm i
npx remotion studio                                   # preview and edit
npx remotion render HushRoundDemo out/HushRound-demo.mp4
npx remotion render HushRoundDemo out/HushRound-demo-vo.mp4 --props='{"withVoiceover":true}'
```

- Scenes: `src/scenes/Story.tsx` (silence, spotlight, two people, the voice) and `src/scenes/Brand.tsx` (logo, three modes, outro).
- Timing: `SCENES` in `src/theme.ts`; the music's cue sheet uses the same lengths (`scripts/make-music.py`).
- Music: an original score synthesised by `scripts/make-music.py` (no samples, no licences).
- Voiceover script for ElevenLabs: `voiceover-script.md`; the finished MP3 goes in `public/voiceover.mp3`.
