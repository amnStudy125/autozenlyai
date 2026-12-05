import type { RenderInput } from '@autozenly/core';

/** Default props for Remotion Studio: a short storyboard with estimated timing. */
export const SAMPLE: RenderInput = {
  fps: 30,
  width: 1080,
  height: 1920,
  templateId: 'clean-light',
  totalFrames: 360,
  scenes: [
    {
      id: 's1',
      fromFrame: 0,
      durationFrames: 90,
      audioKey: '',
      visual: { type: 'title_card', text: ['Why is the sky blue?'] },
      cues: [],
    },
    {
      id: 's2',
      fromFrame: 90,
      durationFrames: 90,
      audioKey: '',
      visual: { type: 'big_statement', text: ['Sunlight holds', 'every color'] },
      cues: [],
    },
    {
      id: 's3',
      fromFrame: 180,
      durationFrames: 120,
      audioKey: '',
      visual: {
        type: 'bullet_list',
        items: [
          { label: 'Light hits air' },
          { label: 'Blue scatters most' },
          { label: 'Red passes through' },
        ],
      },
      cues: [
        { itemIndex: 0, frame: 190 },
        { itemIndex: 1, frame: 220 },
        { itemIndex: 2, frame: 250 },
      ],
    },
    {
      id: 's4',
      fromFrame: 300,
      durationFrames: 60,
      audioKey: '',
      visual: { type: 'closing_cta', text: ['You are seeing', 'scattered sunlight'] },
      cues: [],
    },
  ],
  captions: [
    {
      fromFrame: 0,
      toFrame: 90,
      words: [
        { text: 'Why', frame: 0, highlight: false },
        { text: 'is', frame: 10, highlight: false },
        { text: 'the', frame: 18, highlight: false },
        { text: 'sky', frame: 26, highlight: false },
        { text: 'blue?', frame: 36, highlight: true },
      ],
    },
  ],
};
