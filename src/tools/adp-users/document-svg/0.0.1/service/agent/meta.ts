/* What each function of the SVG drawing's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_drawing: { title: 'Read the drawing', effect: { does: 'reads', repeatable: true } },
  read_element: { title: 'Read the SVG of an element', effect: { does: 'reads', repeatable: true } },
  add_shape: { title: 'Add a rectangle, an ellipse or a line', effect: { does: 'adds' } },
  add_path: {
    title: 'Add a path',
    effect: { does: 'adds' },
    examples: [{ d: 'M10 80 C40 10 65 10 95 80 S150 150 180 80', stroke: '#1e3a8a', stroke_width: 3 }],
  },
  add_text: { title: 'Add a text', effect: { does: 'adds' } },
  add_markup: {
    title: 'Add elements as SVG',
    effect: { does: 'adds' },
    when: 'Use it to draw a whole picture at once, with groups and gradients, rather than shape by shape.',
    examples: [{ markup: '<g id="sun"><circle cx="60" cy="60" r="30" fill="#fbbf24"/></g>' }],
  },
  set_look: { title: 'Set the look of elements', effect: { does: 'changes', repeatable: true } },
  move: { title: 'Move elements', effect: { does: 'changes' } },
  resize: { title: 'Resize elements', effect: { does: 'changes' } },
  turn: { title: 'Turn or flip elements', effect: { does: 'changes' } },
  arrange: { title: 'Order or line up elements', effect: { does: 'changes' } },
  group: { title: 'Group elements', effect: { does: 'changes' } },
  ungroup: { title: 'Take a group apart', effect: { does: 'changes' } },
  set_path: { title: 'Set the data of a path', effect: { does: 'changes', repeatable: true } },
  set_text: { title: 'Set what a text says', effect: { does: 'changes', repeatable: true } },
  set_name: { title: 'Name an element', effect: { does: 'changes', repeatable: true } },
  duplicate: { title: 'Copy elements', effect: { does: 'adds' } },
  remove: { title: 'Remove elements', effect: { does: 'removes' } },
  set_page: { title: 'Set the page of the drawing', effect: { does: 'changes', repeatable: true } },
};
