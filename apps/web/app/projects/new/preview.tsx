'use client';

import type { RenderInput } from '@autozenly/core';
import { Explainer } from '@autozenly/remotion/explainer';
import { Player } from '@remotion/player';

/** Plays the storyboard with estimated timing — no voice, music or pictures yet. */
export function Preview({ input }: { input: RenderInput }) {
  return (
    <Player
      component={Explainer}
      inputProps={input}
      durationInFrames={input.totalFrames}
      fps={input.fps}
      compositionWidth={input.width}
      compositionHeight={input.height}
      controls
      loop
      autoPlay
      style={{ width: '100%', height: '100%' }}
    />
  );
}
