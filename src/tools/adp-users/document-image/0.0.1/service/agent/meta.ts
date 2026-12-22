/* What each function of the image's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  set_image: {
    title: 'Set the picture file shown',
    effect: { does: 'changes' },
    examples: [{ path: 'Site plan.png' }, { path: '../photos/Substation.jpg' }],
  },
  read_image: {
    title: 'Read the size of an image',
    effect: { does: 'reads' },
    when: 'Use it before crop_image and draw_on_image, whose places are in pixels of the picture.',
  },
  turn_image: {
    title: 'Turn or mirror an image',
    effect: { does: 'changes', repeatable: false },
    examples: [{ how: 'right' }],
  },
  crop_image: {
    title: 'Crop an image',
    effect: { does: 'changes' },
    examples: [{ x: 40, y: 0, width: 800, height: 600 }],
  },
  adjust_image: {
    title: 'Adjust the colours of an image',
    effect: { does: 'changes' },
    examples: [{ brightness: 15, contrast: 10 }, { effect: 'greyscale' }],
  },
  draw_on_image: {
    title: 'Draw on an image',
    effect: { does: 'adds' },
    when: 'Use it to point something out with an arrow, a frame or a text, or to cover something with a filled rectangle.',
    examples: [
      {
        drawings: [
          { kind: 'box', x: 120, y: 80, width: 200, height: 90 },
          { kind: 'arrow', x: 500, y: 300, to_x: 330, to_y: 140, colour: 'blue' },
          { kind: 'text', x: 510, y: 300, text: 'Replace this one', colour: 'blue' },
        ],
      },
    ],
  },
  change_drawing: { title: 'Change a drawing on an image', effect: { does: 'changes' } },
  remove_drawings: { title: 'Remove drawings from an image', effect: { does: 'removes' } },
};
