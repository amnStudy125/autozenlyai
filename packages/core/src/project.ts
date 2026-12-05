import { z } from 'zod';

export const ProjectStatus = z.enum([
  'draft',
  'planning',
  'voicing',
  'timing',
  'imaging',
  'composing',
  'rendering',
  'ready',
  'outdated',
  'failed',
]);
export type ProjectStatus = z.infer<typeof ProjectStatus>;

export const StepName = z.enum(['plan', 'voice', 'timing', 'images', 'compose', 'render']);
export type StepName = z.infer<typeof StepName>;

export type ProjectEvent =
  | { type: 'plan_requested' }
  | { type: 'storyboard_valid' }
  | { type: 'generate_requested'; visualsOnly?: boolean }
  | { type: 'voicing_done' }
  | { type: 'timing_done' }
  | { type: 'images_done' }
  | { type: 'composed' }
  | { type: 'rendered' }
  | { type: 'edited' }
  | { type: 'step_failed'; step: StepName }
  | { type: 'retry'; failedStep: StepName };

const RUNNING: readonly ProjectStatus[] = [
  'planning',
  'voicing',
  'timing',
  'imaging',
  'composing',
  'rendering',
];

/** The running status a project is in while the given step executes. */
export function statusForStep(step: StepName): ProjectStatus {
  const map: Record<StepName, ProjectStatus> = {
    plan: 'planning',
    voice: 'voicing',
    timing: 'timing',
    images: 'imaging',
    compose: 'composing',
    render: 'rendering',
  };
  return map[step];
}

export function isRunning(status: ProjectStatus): boolean {
  return RUNNING.includes(status);
}

/**
 * The project status machine from the system design. Returns the next status,
 * or null when the event is not allowed in the current status.
 */
export function transition(status: ProjectStatus, event: ProjectEvent): ProjectStatus | null {
  switch (event.type) {
    case 'plan_requested':
      return status === 'draft' ? 'planning' : null;
    case 'storyboard_valid':
      return status === 'planning' ? 'draft' : null;
    case 'generate_requested':
      // A failed project can be regenerated after an edit; visual-only runs need existing audio
      // and start at the images step, since background pictures are visuals too.
      if (status === 'outdated') return event.visualsOnly ? 'imaging' : 'voicing';
      if (status === 'draft' || status === 'failed') return event.visualsOnly ? null : 'voicing';
      return null;
    case 'voicing_done':
      return status === 'voicing' ? 'timing' : null;
    case 'timing_done':
      return status === 'timing' ? 'imaging' : null;
    case 'images_done':
      return status === 'imaging' ? 'composing' : null;
    case 'composed':
      return status === 'composing' ? 'rendering' : null;
    case 'rendered':
      return status === 'rendering' ? 'ready' : null;
    case 'edited':
      if (status === 'ready') return 'outdated';
      if (status === 'draft' || status === 'outdated') return status;
      // Editing a failed project returns it to draft so it can be regenerated.
      if (status === 'failed') return 'draft';
      return null;
    case 'step_failed':
      return status === statusForStep(event.step) ? 'failed' : null;
    case 'retry':
      return status === 'failed' ? statusForStep(event.failedStep) : null;
  }
}
