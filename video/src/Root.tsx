import React from "react";
import { Composition, Folder } from "remotion";
import { Demo } from "./Demo";
import { LogoReveal, Outro } from "./scenes/Brand";
import { AfterClass, LiveQuestions, Presentations } from "./scenes/Modes";
import { Seen, Silence } from "./scenes/Opening";
import { TwoPeople } from "./scenes/Gap";
import { TheVoice } from "./scenes/Voice";
import { FPS, HEIGHT, SCENES, TOTAL, WIDTH } from "./theme";
import "./theme"; // loads the fonts

const scene = { fps: FPS, width: WIDTH, height: HEIGHT };

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="HushRoundDemo" component={Demo} durationInFrames={TOTAL} defaultProps={{ withVoiceover: true }} {...scene} />
    <Folder name="Scenes">
      <Composition id="Silence" component={Silence} durationInFrames={SCENES.silence} {...scene} />
      <Composition id="Seen" component={Seen} durationInFrames={SCENES.seen} {...scene} />
      <Composition id="TwoPeople" component={TwoPeople} durationInFrames={SCENES.two} {...scene} />
      <Composition id="TheVoice" component={TheVoice} durationInFrames={SCENES.voice} {...scene} />
      <Composition id="LogoReveal" component={LogoReveal} durationInFrames={SCENES.logo} {...scene} />
      <Composition id="LiveQuestions" component={LiveQuestions} durationInFrames={SCENES.live} {...scene} />
      <Composition id="AfterClass" component={AfterClass} durationInFrames={SCENES.after} {...scene} />
      <Composition id="Presentations" component={Presentations} durationInFrames={SCENES.present} {...scene} />
      <Composition id="Outro" component={Outro} durationInFrames={SCENES.outro} {...scene} />
    </Folder>
  </>
);
