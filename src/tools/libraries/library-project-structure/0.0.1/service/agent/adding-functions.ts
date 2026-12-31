/* The functions of the agent that show what can be on the canvas of a structure, and put it there. */
import type { StructureLanguage } from '../../language';
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  ANCHOR,
  COLOR,
  type Doc,
  ELEMENT,
  VISUAL,
  X,
  Y,
  colorArg,
  declaredIn,
  endArg,
  filesNamed,
  layOut,
  nameOf,
  pathOf,
  placeArgs,
  preparedOf,
  typeIn,
  visualArg,
} from './describe';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  numberArg,
  refusedSaid,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import { FIGURES, figureName } from '../../figures/figures';
import { addFigure, addNote, addRelation, addType, placeForNew, showAs, whyNotRelation } from '../../operations';
import { isShortGuid } from '../../../../../../core/platform/ids';

/** The functions of the agent that show what can be on the canvas of a structure, and put it there. */
export const addingFunctions = (language: StructureLanguage): ReadonlyArray<AgentFunction<Doc>> => [
  agentFunction<Doc>(
    'list_visuals',
    'Lists what an element can be shown as: the boxes of UML, the shapes of a flowchart and the design patterns, each with the anchors an arrow can be attached to and what each means.',
    { group: { type: 'string', enum: ['uml', 'flowchart', 'pattern'], description: 'Only those of one group.' } },
    [],
    (_doc, args) => {
      const group = textArg(args, 'group', true);
      if (group && !['uml', 'flowchart', 'pattern'].includes(group)) {
        throw new Error('group is one of uml, flowchart, pattern.');
      }
      return {
        said: FIGURES.filter(figure => !group || figure.group === group)
          .map(
            figure =>
              `- ${figureName(figure)}: ${figure.name}${figure.about ? `. ${figure.about}` : ''} Anchors: ${figure.anchors.map(anchor => (anchor.means ? `${anchor.id} (${anchor.means})` : anchor.id)).join(', ')}.`,
          )
          .join('\n'),
      };
    },
  ),
  {
    ...agentFunction<Doc>(
      'add_types',
      `Puts ${language.name} types on the canvas, each read from the file that declares it: a type its file does not declare is refused alone, with why, and the others are added. Those without a place are laid out in rows under everything. ${MOST_IMPORTED} at most in one call.`,
      {
        types: {
          type: 'array',
          minItems: 1,
          maxItems: MOST_IMPORTED,
          description: 'The types to add.',
          items: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
                description: `Its name, or its full name (${language.agent.example.full}) where the file declares two of one name.`,
              },
              file: {
                type: 'string',
                description: `The ${language.name} file that declares it, by its path from the folder of the canvas, as ${language.agent.example.file}.`,
              },
              shown_as: { ...VISUAL, description: 'What it is shown as; without it, as the UML box of what it is.' },
              x: X,
              y: Y,
            },
            required: ['type', 'file'],
          },
        },
      },
      ['types'],
      (before, args, context) => {
        const doc = copyOf(before);
        const declared = preparedOf(context);
        const { y: top } = placeForNew(doc);
        const unplaced: string[] = [];
        const added: string[] = [];
        const { taken, refused } = importEach(args, 'types', entry => {
          const path = pathOf(language, textArg(entry, 'file'));
          const shown = visualArg(entry, 'shown_as');
          const [x, y] = [numberArg(entry, 'x'), numberArg(entry, 'y')];
          const type = typeIn(declared, path, textArg(entry, 'type'));
          const id = addType(doc, { x: x ?? 0, y: y ?? top }, { ...type, file: path });
          if (shown) {
            showAs(doc, id, shown);
          }
          if (x === undefined && y === undefined) {
            unplaced.push(id);
          }
          added.push(`"${type.name}" (id ${id})`);
        });
        layOut(doc, unplaced, top);
        return {
          document: doc,
          said: [`Added ${taken} type${taken === 1 ? '' : 's'}: ${added.join(', ')}.`, refusedSaid(refused)]
            .filter(Boolean)
            .join(' '),
          label: `Add ${taken} type${taken === 1 ? '' : 's'}`,
        };
      },
    ),
    prepares: (_doc, args, files) => declaredIn(language, files, filesNamed(language, args)),
  },
  agentFunction<Doc>(
    'add_figure',
    'Puts a shape of UML or of a flowchart, or a design pattern, on the canvas. Without a place it goes under everything.',
    {
      visual: { ...VISUAL, description: 'Which shape or pattern.' },
      label: { type: 'string', description: 'What it says; its own name where none is given.' },
      x: X,
      y: Y,
    },
    ['visual'],
    (before, args) => {
      const doc = copyOf(before);
      const visual = visualArg(args, 'visual');
      if (!visual) {
        throw new Error('visual is a text that is not empty.');
      }
      const id = addFigure(doc, placeArgs(doc, args), visual, textArg(args, 'label', true) || undefined);
      const name = nameOf(doc, id);
      return { document: doc, said: `Added ${visual} "${name}" (id ${id}).`, label: `Add ${name}` };
    },
  ),
  agentFunction<Doc>(
    'add_note',
    'Puts a note on the canvas: with a text of its own, in Markdown, or showing a Markdown document of the project, whose file is then its text.',
    {
      text: { type: 'string', description: 'What it says, in Markdown.' },
      document: { type: 'string', description: 'The id of a Markdown document of the project, in the place of text.' },
      colour: COLOR,
      x: X,
      y: Y,
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const [text, of] = [textArg(args, 'text', true), textArg(args, 'document', true)];
      if (!text === !of) {
        throw new Error('Give either text or document.');
      }
      if (of && !isShortGuid(of)) {
        throw new Error(`"${String(of)}" is no id of a document.`);
      }
      const id = addNote(doc, placeArgs(doc, args), {
        text,
        ...(of ? { of } : {}),
        colour: colorArg(args),
        author: 'Agent',
      });
      return { document: doc, said: `Added a note (id ${id}).`, label: 'Add note' };
    },
  ),
  agentFunction<Doc>(
    'add_relations',
    `Links elements with arrows, each from one element to another, with a label where one is given. One that cannot be is refused alone, with why. ${MOST_IMPORTED} at most in one call.`,
    {
      relations: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The arrows to draw.',
        items: {
          type: 'object',
          properties: {
            from: { ...ELEMENT, description: 'The element it leads from: its id, or what it is called.' },
            to: { ...ELEMENT, description: 'The element it leads to: its id, or what it is called.' },
            from_anchor: { type: 'string', description: `The anchor it leaves at, ${ANCHOR}` },
            to_anchor: { type: 'string', description: `The anchor it arrives at, ${ANCHOR}` },
            label: { type: 'string', description: 'What it means, in a few words, as implements, has or uses.' },
          },
          required: ['from', 'to'],
        },
      },
    },
    ['relations'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'relations', entry => {
        const [from, to] = [endArg(doc, entry, 'from'), endArg(doc, entry, 'to')];
        const why = whyNotRelation(doc, from, to);
        if (why) {
          throw new Error(why);
        }
        addRelation(doc, from, to, textArg(entry, 'label', true) || undefined);
      });
      return {
        document: doc,
        said: [`Drew ${taken} relation${taken === 1 ? '' : 's'}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Add ${taken} relation${taken === 1 ? '' : 's'}`,
      };
    },
  ),
];
