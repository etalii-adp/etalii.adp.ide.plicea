/* What each function of the project structure's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';
import type { StructureLanguage } from '../../language';

export const metaOf = ({
  name,
  agent: { example },
}: StructureLanguage): Readonly<Record<string, AgentFunctionMeta>> => ({
  list_visuals: {
    title: 'List the shapes and design patterns',
    effect: { does: 'reads' },
    when: 'Use it before an arrow is attached to an anchor of a design pattern, to know its anchors and what each means.',
  },
  add_types: {
    title: `Add ${name} types to the canvas`,
    effect: { does: 'adds' },
    examples: [
      {
        types: [
          { type: example.other, file: example.otherFile },
          { type: example.full, file: example.file, shown_as: 'pattern/strategy' },
        ],
      },
    ],
  },
  add_figure: { title: 'Add a shape or a design pattern', effect: { does: 'adds' } },
  add_note: { title: 'Add a note to the canvas', effect: { does: 'adds' } },
  add_relations: {
    title: 'Link elements of the canvas',
    effect: { does: 'adds', repeatable: true },
    examples: [{ relations: [{ from: example.other, to: example.type, label: 'uses' }] }],
  },
  change_element: { title: 'Change an element of the canvas', effect: { does: 'changes' } },
  change_type_file: {
    title: 'Point a type at the file that declares it',
    effect: { does: 'changes' },
    when: 'Use it where the Problems say that a type is not in its file any more, once you found where it is now.',
  },
  change_relation: { title: 'Change a relation', effect: { does: 'changes' } },
  remove_elements: { title: 'Remove elements from the canvas', effect: { does: 'removes' } },
  remove_relation: { title: 'Remove a relation', effect: { does: 'removes' } },
});
