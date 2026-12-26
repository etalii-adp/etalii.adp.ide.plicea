/* What each function of the scribbles' agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_shape: {
    title: 'Add a scribbles shape',
    effect: { does: 'adds' },
    examples: [{ primitive: 'flowchart/decision', x: 300, y: 200, text: 'Approved?' }],
  },
  add_text: {
    title: 'Add a scribbles label or memo',
    effect: { does: 'adds' },
    when: 'Use it for text on its own; text inside a shape goes in add_shape or set_text.',
    examples: [{ text: 'Open questions', x: 40, y: 40, memo: true }],
  },
  add_line: {
    title: 'Connect two scribbles objects',
    effect: { does: 'adds' },
    when: 'Both ends are ids of objects already on the canvas, as read_document gives them.',
    examples: [{ from: 'a1', to: 'b2', end: 'arrow', route: 'curve' }],
  },
  set_text: { title: 'Change what a scribbles object says', effect: { does: 'changes' } },
  set_look: { title: 'Change how scribbles objects look', effect: { does: 'changes' } },
  move_objects: {
    title: 'Move scribbles objects',
    effect: { does: 'changes', repeatable: false },
    when: 'It moves by a distance, not to a place: calling it twice moves twice as far.',
  },
  remove_objects: { title: 'Remove scribbles objects', effect: { does: 'removes' } },
  draw_stroke: {
    title: 'Draw a scribbles stroke with a pen',
    effect: { does: 'adds' },
    when: 'For a line by hand, as a circle around something or an underline; a line between two shapes is add_line.',
    examples: [
      {
        places: [
          { x: 40, y: 120 },
          { x: 100, y: 124 },
          { x: 160, y: 119 },
        ],
        pen: 'marker',
        colour: 'red',
        size: 4,
      },
    ],
  },
  resize_objects: { title: 'Resize scribbles objects', effect: { does: 'changes' } },
  turn_objects: {
    title: 'Turn scribbles objects',
    effect: { does: 'changes', repeatable: false },
    when: 'It turns by so many degrees, not to an angle: calling it twice turns twice as far.',
  },
  order_objects: {
    title: 'Put scribbles objects over or under others',
    effect: { does: 'changes', repeatable: false },
  },
  duplicate_objects: { title: 'Duplicate scribbles objects', effect: { does: 'adds' } },
  set_line_end: { title: 'Move an end of a scribbles line', effect: { does: 'changes' } },
};
