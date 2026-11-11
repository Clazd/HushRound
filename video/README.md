# HushRound demo video (Remotion)

The logo tells the story: the round is the class, the two stems are the class and the professor,
and the amber wave is a voice that crosses without its name.

```bash
npm i
npx remotion studio                                   # preview and edit
npx remotion render HushRoundDemo out/HushRound-demo.mp4
npx remotion render HushRoundDemo out/HushRound-demo-vo.mp4 --props='{"withVoiceover":true}'
```

- Scenes, all in one world:
  - `src/scenes/Opening.tsx`: fly through space into the round; the lecture hall from your seat; 30 heads turn around.
  - `src/scenes/Gap.tsx`: side view, the class and the professor; the floor cracks open; both fold into the H.
  - `src/scenes/Voice.tsx`: the wave closes the gap; students type on the app; comments swirl in the round; names burn off.
  - `src/scenes/Brand.tsx`: the logo (shockwave, rays) and the outro.
  - `src/scenes/Modes.tsx`: Live questions (votes over the hall, the winner lands on the screen), After class (I'm done, a
    shuffled deck, every card turns over at once, a magnifier finds nothing), Presentations (stars into a sealed envelope that
    opens only on the presenter's phone).
  - Shared pieces (the hall, phones with the app's screens, comment cards, titles) are in `src/world.tsx`.
- Timing: `SCENES` in `src/theme.ts`; the music's cue sheet uses the same lengths (`scripts/make-music.py`).
- Music and sound effects: synthesised by `scripts/make-music.py` (no samples, no licences). Effects are their
  own track (`public/sfx.mp3`) so they are not ducked under the voice.
- Voiceover script for ElevenLabs: `voiceover-script.md`; the finished MP3 goes in `public/voiceover.mp3`.
