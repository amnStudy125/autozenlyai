import type { RenderInput, VisualType } from '@autozenly/core';
// The music maths has no Node dependencies, so the browser bundle imports it directly.
import { crossfadeGain, type MusicBed, musicPlays, musicVolume } from '@autozenly/core/music';
import { getAudioDurationInSeconds } from '@remotion/media-utils';
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from 'react';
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
import { Backdrop, BeatAccents } from './Backdrop';
import { Captions } from './Captions';
import {
  backgroundTransform,
  beatFrames,
  cameraTransform,
  type Shot,
  shotPlan,
  WIDE_LAYOUTS,
} from './camera';
import type { ArtName } from './cartoon/art';
import { CARTOON_STATEMENT_TYPES, CartoonBackground, CartoonStatement } from './cartoon/Cartoon';
import { pickArts } from './cartoon/pick';
import { DOC_MASCOT_SIZE, DOC_STATEMENT_TYPES, DocPaper, DocStatement } from './documentary/Doc';
import { loadFonts } from './fonts';
import { captionTickFrames, TICK_VOLUME } from './kinetic';
import { MASCOT_CORNER, Mascot } from './mascot/Mascot';
import { MASCOT_SCENE_TYPES, pickMood } from './mascot/mood';
import { exitOpacity, kenBurns } from './motion';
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
import {
  enterStyle,
  exitStyle,
  planTransitions,
  SFX_FILES,
  SFX_LEAD_FRAMES,
  SFX_VOLUME,
  TRANSITION_FRAMES,
  TRANSITION_SFX,
  type TransitionKind,
} from './transitions';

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
  fadeOut,
}: {
  src: string;
  scene: SceneData;
  index: number;
  t: Template;
  fadeOut: boolean;
}) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: fadeOut ? exitOpacity(frame, scene.durationFrames) : 1 }}>
      <AbsoluteFill style={{ transform: kenBurns(frame, scene.durationFrames, index) }}>
        <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: t.imageScrim }} />
    </AbsoluteFill>
  );
}

function SceneView({
  scene,
  t,
  fadeOut,
  art,
  mascot,
  photo,
  index,
  shots,
  beats,
}: {
  scene: SceneData;
  t: Template;
  fadeOut: boolean;
  art: ArtName | null;
  shots: readonly Shot[];
  beats: readonly number[];
  /** Documentary: the scene photo's URL for its photo card. */
  photo: string | undefined;
  index: number;
  /** Zeni for this scene, or null when it doesn't appear. */
  mascot: ReactElement | null;
}) {
  const frame = useCurrentFrame();
  const cartoon = t.cartoon && CARTOON_STATEMENT_TYPES.has(scene.visual.type);
  const doc = t.documentary && DOC_STATEMENT_TYPES.has(scene.visual.type);
  const Component = COMPONENTS[scene.visual.type] ?? BigStatement;
  return (
    <AbsoluteFill
      style={{
        opacity: fadeOut ? exitOpacity(frame, scene.durationFrames) : 1,
        // The camera: short shots with reframes, a slow push and pan, a punch on each beat.
        transform: cameraTransform(frame, shots, beats, WIDE_LAYOUTS.has(scene.visual.type)),
      }}
    >
      {cartoon ? (
        <CartoonStatement scene={scene} t={t} art={art} side={mascot} />
      ) : doc ? (
        <DocStatement
          scene={scene}
          t={t}
          variant={index}
          side={mascot}
          {...(photo ? { photo } : {})}
          {...(scene.imageCredit ? { credit: scene.imageCredit } : {})}
        />
      ) : (
        <Component scene={scene} t={t} />
      )}
      {/* Other styles: Zeni stands in the bottom-left corner, clear of the captions. */}
      {mascot && !cartoon && !doc ? (
        <div style={{ position: 'absolute', ...MASCOT_CORNER }}>{mascot}</div>
      ) : null}
    </AbsoluteFill>
  );
}

/** The background, moved by the camera at a slower rate the other way (parallax). */
function ParallaxLayer({
  shots,
  beats,
  children,
}: {
  shots: readonly Shot[];
  beats: readonly number[];
  children: ReactNode;
}) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ transform: backgroundTransform(frame, shots, beats) }}>
      {children}
    </AbsoluteFill>
  );
}

/**
 * One scene's picture layer, moved by its transitions: the way in over its first frames, and the
 * way out (after its own end) while the next scene comes in on top. It has the template's
 * background, so the scene underneath only shows where the transition reveals it.
 */
function TransitionLayer({
  into,
  out,
  durationFrames,
  t,
  children,
}: {
  into: TransitionKind | null;
  out: TransitionKind | null;
  durationFrames: number;
  t: Template;
  children: ReactNode;
}) {
  const frame = useCurrentFrame();
  const style =
    into && frame < TRANSITION_FRAMES
      ? enterStyle(into, frame / TRANSITION_FRAMES)
      : out && frame >= durationFrames
        ? exitStyle(out, (frame - durationFrames) / TRANSITION_FRAMES)
        : {};
  return <AbsoluteFill style={{ background: t.surface, ...style }}>{children}</AbsoluteFill>;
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
  const transitions = planTransitions(props.scenes.map((s) => s.id));
  const withAssets = props.assetBase !== undefined;
  const allWords = props.captions.flatMap((l) => l.words.map((w) => w.frame)).sort((a, b) => a - b);
  const mascotFor = (scene: SceneData, index: number): ReactElement | null => {
    if (!props.mascot || !MASCOT_SCENE_TYPES.has(scene.visual.type)) return null;
    const end = scene.fromFrame + scene.durationFrames;
    // Word starts in this scene, on the scene's own clock, so the mouth moves with the voice.
    const words = allWords
      .filter((f) => f >= scene.fromFrame && f < end)
      .map((f) => f - scene.fromFrame);
    return (
      <Mascot
        mood={pickMood(scene, index, props.scenes.length)}
        size={t.cartoon ? 230 : t.documentary ? DOC_MASCOT_SIZE : 220}
        wordFrames={words}
        seed={index}
      />
    );
  };
  // Each scene's shots and beats, from its own spoken words (on the scene's clock).
  const motion = props.scenes.map((scene, index) => {
    const end = scene.fromFrame + scene.durationFrames;
    const words = allWords
      .filter((f) => f >= scene.fromFrame && f < end)
      .map((f) => f - scene.fromFrame);
    return {
      shots: shotPlan(scene.durationFrames, words, index),
      beats: beatFrames(scene.durationFrames, words),
    };
  });
  const arts = t.cartoon
    ? pickArts(props.scenes, (s) => CARTOON_STATEMENT_TYPES.has(s.visual.type))
    : props.scenes.map(() => null);
  return (
    <AbsoluteFill style={{ background: t.surface }}>
      {props.scenes.map((scene, index) => {
        const into = transitions[index] ?? null;
        const out = transitions[index + 1] ?? null;
        return (
          <Sequence
            key={scene.id}
            from={scene.fromFrame}
            // With a transition out, the scene stays on screen under the next one while it enters.
            durationInFrames={scene.durationFrames + (out ? TRANSITION_FRAMES : 0)}
            name={`${scene.id} · ${scene.visual.type}${into ? ` · ${into}` : ''}`}
          >
            <TransitionLayer into={into} out={out} durationFrames={scene.durationFrames} t={t}>
              <ParallaxLayer shots={motion[index]?.shots ?? []} beats={motion[index]?.beats ?? []}>
                {t.cartoon ? (
                  <CartoonBackground index={index} durationFrames={scene.durationFrames} />
                ) : t.documentary ? (
                  <>
                    <DocPaper index={index} />
                    {/* Statement scenes show their photo as a card; the rest behind paper. */}
                    {withAssets && scene.imageKey && !DOC_STATEMENT_TYPES.has(scene.visual.type) ? (
                      <Background
                        src={staticFile(`${props.assetBase}/${scene.imageKey}`)}
                        scene={scene}
                        index={index}
                        t={t}
                        fadeOut={!out}
                      />
                    ) : null}
                  </>
                ) : withAssets && scene.imageKey ? (
                  <Background
                    src={staticFile(`${props.assetBase}/${scene.imageKey}`)}
                    scene={scene}
                    index={index}
                    t={t}
                    fadeOut={!out}
                  />
                ) : (
                  <Backdrop index={index} t={t} beats={motion[index]?.beats ?? []} />
                )}
              </ParallaxLayer>
              <SceneView
                scene={scene}
                t={t}
                fadeOut={!out}
                art={arts[index] ?? null}
                mascot={mascotFor(scene, index)}
                index={index}
                shots={motion[index]?.shots ?? []}
                beats={motion[index]?.beats ?? []}
                photo={
                  withAssets && scene.imageKey
                    ? staticFile(`${props.assetBase}/${scene.imageKey}`)
                    : undefined
                }
              />
              <BeatAccents index={index} t={t} beats={motion[index]?.beats ?? []} />
            </TransitionLayer>
            {withAssets && scene.audioKey ? (
              <Sequence durationInFrames={scene.durationFrames} layout="none" name="voice">
                <Audio src={staticFile(`${props.assetBase}/${scene.audioKey}`)} />
              </Sequence>
            ) : null}
          </Sequence>
        );
      })}
      {withAssets
        ? props.scenes.map((scene, index) => {
            const kind = transitions[index];
            if (!kind) return null;
            const sfx = TRANSITION_SFX[kind];
            return (
              <Sequence
                key={`sfx-${scene.id}`}
                from={Math.max(0, scene.fromFrame - SFX_LEAD_FRAMES[sfx])}
                durationInFrames={Math.round(props.fps)}
                layout="none"
                name={`sfx ${sfx}`}
              >
                <Audio src={staticFile(SFX_FILES[sfx])} volume={SFX_VOLUME} />
              </Sequence>
            );
          })
        : null}
      {withAssets
        ? captionTickFrames(
            props.captions,
            props.scenes.map((s) => s.fromFrame),
          ).map((f) => (
            <Sequence key={`tick-${f}`} from={f} durationInFrames={6} layout="none" name="tick">
              <Audio src={staticFile(SFX_FILES.tick)} volume={TICK_VOLUME} />
            </Sequence>
          ))
        : null}
      <Captions
        lines={props.captions}
        t={t}
        hookEnd={props.scenes[1]?.fromFrame ?? props.totalFrames}
      />
      {withAssets && props.music ? (
        <Music
          bed={props.music}
          src={staticFile(`${props.assetBase}/${props.music.trackKey}`)}
          total={props.totalFrames}
        />
      ) : null}
    </AbsoluteFill>
  );
}
