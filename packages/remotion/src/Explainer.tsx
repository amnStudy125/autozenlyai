import type { RenderInput, VisualType } from '@autozenly/core';
// The music maths has no Node dependencies, so the browser bundle imports it directly.
import { crossfadeGain, type MusicBed, musicPlays, musicVolume } from '@autozenly/core/music';
import { getAudioDurationInSeconds } from '@remotion/media-utils';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import {
  AbsoluteFill,
  Audio,
  continueRender,
  delayRender,
  Img,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { Captions } from './Captions';
import { loadFonts } from './fonts';
import { drift, exitOpacity, kenBurns } from './motion';
import { BarChart } from './scenes/BarChart';
import { BigNumber } from './scenes/BigNumber';
import { BigStatement } from './scenes/BigStatement';
import { BulletList } from './scenes/BulletList';
import { ClosingCta } from './scenes/ClosingCta';
import { Comparison } from './scenes/Comparison';
import { IconGrid } from './scenes/IconGrid';
import { NumberedSteps } from './scenes/NumberedSteps';
import { ProcessFlow } from './scenes/ProcessFlow';
import { Quote } from './scenes/Quote';
import { Timeline } from './scenes/Timeline';
import { TitleCard } from './scenes/TitleCard';
import type { SceneData, SceneProps } from './scenes/types';
import { getTemplate, type Template } from './templates';

export type ExplainerProps = RenderInput & {
  /** Folder under public/ holding this project's audio and pictures (set by the renderer). */
  assetBase?: string;
};

loadFonts();

const COMPONENTS: Record<VisualType, (p: SceneProps) => ReactElement> = {
  title_card: TitleCard,
  big_statement: BigStatement,
  bullet_list: BulletList,
  numbered_steps: NumberedSteps,
  process_flow: ProcessFlow,
  comparison: Comparison,
  icon_grid: IconGrid,
  timeline: Timeline,
  big_number: BigNumber,
  bar_chart: BarChart,
  quote: Quote,
  closing_cta: ClosingCta,
};

/** The scene's picture, slowly zooming and panning, under the template's readability scrim. */
function Background({
  src,
  scene,
  index,
  t,
}: {
  src: string;
  scene: SceneData;
  index: number;
  t: Template;
}) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: exitOpacity(frame, scene.durationFrames) }}>
      <AbsoluteFill style={{ transform: kenBurns(frame, scene.durationFrames, index) }}>
        <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: t.imageScrim }} />
    </AbsoluteFill>
  );
}

function SceneView({ scene, t }: { scene: SceneData; t: Template }) {
  const frame = useCurrentFrame();
  const Component = COMPONENTS[scene.visual.type] ?? BigStatement;
  return (
    <AbsoluteFill
      style={{
        opacity: exitOpacity(frame, scene.durationFrames),
        transform: drift(frame, scene.durationFrames),
      }}
    >
      <Component scene={scene} t={t} />
    </AbsoluteFill>
  );
}

/** The track's length in frames, read in the browser before the first frame renders; 0 if unknown. */
function useTrackFrames(src: string, fps: number): number {
  const [frames, setFrames] = useState<number | null>(null);
  const [handle] = useState(() => delayRender(`measuring music ${src}`));
  const released = useRef(false);
  useEffect(() => {
    let live = true;
    getAudioDurationInSeconds(src)
      .then((sec) => live && setFrames(Number.isFinite(sec) ? Math.floor(sec * fps) : 0))
      // Unmeasurable: the track plays once, which suits any track longer than the video.
      .catch(() => live && setFrames(0))
      .finally(() => {
        if (released.current) return;
        released.current = true;
        continueRender(handle);
      });
    return () => {
      live = false;
    };
  }, [src, fps, handle]);
  return frames ?? 0;
}

/**
 * The background track, faded at both ends and ducked under the voice. A track shorter than the
 * video plays again, crossfading into itself; built-in tracks are already made long enough.
 */
function Music({ bed, src, total }: { bed: MusicBed; src: string; total: number }) {
  const { fps } = useVideoConfig();
  const trackFrames = useTrackFrames(src, fps);
  const plays = musicPlays(trackFrames, total);
  if (plays.length === 1 || !trackFrames) {
    return <Audio src={src} volume={(f) => musicVolume(f, bed, total)} name="music" />;
  }
  return (
    <>
      {plays.map((start, k) => (
        <Sequence
          key={start}
          from={start}
          durationInFrames={Math.min(trackFrames, total - start)}
          layout="none"
          name={`music ${k + 1}`}
        >
          <Audio
            src={src}
            volume={(f) =>
              musicVolume(start + f, bed, total) *
              crossfadeGain(f, trackFrames, { fadeIn: k > 0, fadeOut: k < plays.length - 1 })
            }
          />
        </Sequence>
      ))}
    </>
  );
}

export function Explainer(props: ExplainerProps) {
  const t = getTemplate(props.templateId);
  return (
    <AbsoluteFill style={{ background: t.surface }}>
      {props.scenes.map((scene, index) => (
        <Sequence
          key={scene.id}
          from={scene.fromFrame}
          durationInFrames={scene.durationFrames}
          name={`${scene.id} · ${scene.visual.type}`}
        >
          {props.assetBase !== undefined && scene.imageKey ? (
            <Background
              src={staticFile(`${props.assetBase}/${scene.imageKey}`)}
              scene={scene}
              index={index}
              t={t}
            />
          ) : null}
          <SceneView scene={scene} t={t} />
          {props.assetBase !== undefined && scene.audioKey ? (
            <Audio src={staticFile(`${props.assetBase}/${scene.audioKey}`)} />
          ) : null}
        </Sequence>
      ))}
      <Captions lines={props.captions} t={t} />
      {props.assetBase !== undefined && props.music ? (
        <Music
          bed={props.music}
          src={staticFile(`${props.assetBase}/${props.music.trackKey}`)}
          total={props.totalFrames}
        />
      ) : null}
    </AbsoluteFill>
  );
}
