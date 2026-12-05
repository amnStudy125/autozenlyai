import type { RenderInput } from '@autozenly/core';
import type { Template } from '../templates';

export type SceneData = RenderInput['scenes'][number];

export type SceneProps = {
  scene: SceneData;
  t: Template;
};
