import { Composition } from 'remotion';
import { ArtSheet } from './cartoon/ArtSheet';
import { Explainer, type ExplainerProps } from './Explainer';
import { GALLERY, GALLERY_STRESS, GALLERY_TEXT } from './gallery';
import { MascotSheet } from './mascot/MascotSheet';
import { SAMPLE } from './sample';

export function Root() {
  return (
    <>
      <Composition
        id="Explainer"
        component={Explainer}
        width={1080}
        height={1920}
        fps={30}
        durationInFrames={SAMPLE.totalFrames}
        defaultProps={SAMPLE as ExplainerProps}
        calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, props.totalFrames) })}
      />
      {/* Every scene component once, for checking layouts. */}
      <Composition
        id="Gallery"
        component={Explainer}
        width={1080}
        height={1920}
        fps={30}
        durationInFrames={GALLERY.totalFrames}
        defaultProps={GALLERY as ExplainerProps}
      />
      {/* The same, with every label and list at its maximum size. */}
      <Composition
        id="GalleryStress"
        component={Explainer}
        width={1080}
        height={1920}
        fps={30}
        durationInFrames={GALLERY_STRESS.totalFrames}
        defaultProps={GALLERY_STRESS as ExplainerProps}
      />
      {/* Every Flat Cartoon illustration. */}
      <Composition
        id="ArtSheet"
        component={ArtSheet}
        width={1080}
        height={1920}
        fps={30}
        durationInFrames={90}
      />
      <Composition
        id="MascotSheet"
        component={MascotSheet}
        width={1080}
        height={1920}
        fps={30}
        durationInFrames={90}
      />
      {/* Long real-world headlines and column titles. */}
      <Composition
        id="GalleryText"
        component={Explainer}
        width={1080}
        height={1920}
        fps={30}
        durationInFrames={GALLERY_TEXT.totalFrames}
        defaultProps={GALLERY_TEXT as ExplainerProps}
      />
    </>
  );
}
