/* What the agent can do with the structure of a project. */
import type { StructureLanguage } from '../language';
import type { AgentFunction } from '../../../../../core/platform/service/agent';
import {
  ANCHOR,
  COLOUR,
  type Doc,
  ELEMENT,
  VISUAL,
  X,
  Y,
  colourArg,
  declaredIn,
  elementNamed,
  endArg,
  filesNamed,
  layOut,
  nameOf,
  pathOf,
  placeArgs,
  preparedOf,
  relationNamed,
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
  textsArg,
} from '../../../../../core/platform/service/agent-kit';
import { FIGURES, figureName } from '../figures/figures';
import {
  addFigure,
  addNote,
  addRelation,
  addType,
  anchorIds,
  attached,
  calledOf,
  changeNote,
  drawnAs,
  placeForNew,
  reconnect,
  relabel,
  removeAll,
  resizeElement,
  showAs,
  turn,
  whyNotRelation,
} from '../operations';
import { isShortGuid } from '../../../../../core/platform/ids';
import { nth } from '../../../../../core/platform/present';

export const functionsOf = (language: StructureLanguage): ReadonlyArray<AgentFunction<Doc>> => [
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
      colour: COLOUR,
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
        colour: colourArg(args),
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
  agentFunction<Doc>(
    'change_element',
    'Changes an element: what it is shown as, what a shape says, the text or colour of a note, its place or its size. What is not given stays as it is.',
    {
      element: ELEMENT,
      shown_as: { ...VISUAL, description: 'What a type, a shape or a pattern is shown as now.' },
      as_source: { type: 'boolean', description: 'true shows a type as the UML box of what its source says it is.' },
      label: { type: 'string', description: 'What a shape or a pattern says.' },
      text: { type: 'string', description: 'The text of a note, in Markdown.' },
      colour: COLOUR,
      x: X,
      y: Y,
      width: { type: 'number', description: 'How wide it is.' },
      height: { type: 'number', description: 'How high it is.' },
    },
    ['element'],
    (before, args) => {
      const doc = copyOf(before);
      const one = elementNamed(doc, textArg(args, 'element'));
      const was = calledOf(one);
      const said: string[] = [];
      const shown = visualArg(args, 'shown_as');
      if (args.as_source !== undefined && args.as_source !== null && typeof args.as_source !== 'boolean') {
        throw new Error('as_source is true or false.');
      }
      if ((shown || args.as_source) && one.is === 'note') {
        throw new Error('A note is shown as a note.');
      }
      if (args.as_source && one.is !== 'type') {
        throw new Error(`Only a ${language.name} type has a visual its source says.`);
      }
      if (shown && args.as_source) {
        throw new Error('Give either shown_as or as_source.');
      }
      if (shown || args.as_source) {
        showAs(doc, one.id, shown);
        said.push(`it is shown as ${one.is === 'note' ? 'a note' : figureName(drawnAs(one))}`);
      }
      const label = args.label;
      if (label !== undefined && label !== null) {
        if (typeof label !== 'string' || one.is !== 'figure') {
          throw new Error(
            one.is === 'figure'
              ? 'label is a text.'
              : 'Only a shape or a pattern has a label: a type is called what its source calls it.',
          );
        }
        relabel(doc, one.id, label);
        said.push(`it says ${JSON.stringify(one.label)}`);
      }
      const colour = colourArg(args);
      const text = args.text;
      if (colour !== undefined || (text !== undefined && text !== null)) {
        if (one.is !== 'note' || (text !== undefined && text !== null && typeof text !== 'string')) {
          throw new Error(one.is === 'note' ? 'text is a text.' : 'Only a note has a text and a colour.');
        }
        if (typeof text === 'string' && one.of) {
          throw new Error(`The note shows the document ${one.of}: change that document.`);
        }
        changeNote(doc, one.id, { ...(typeof text === 'string' ? { text } : {}), ...(colour ? { colour } : {}) });
        said.push(typeof text === 'string' ? 'its text is another' : `it is ${colour}`);
      }
      const [x, y] = [numberArg(args, 'x'), numberArg(args, 'y')];
      if (x !== undefined || y !== undefined) {
        one.x = Math.round(x ?? one.x);
        one.y = Math.round(y ?? one.y);
        said.push(`it is at ${one.x}, ${one.y}`);
      }
      const [width, height] = [numberArg(args, 'width'), numberArg(args, 'height')];
      if (width !== undefined || height !== undefined) {
        resizeElement(doc, one.id, width ?? one.width, height ?? one.height);
        said.push(`it is ${one.width} by ${one.height}`);
      }
      if (!said.length) {
        throw new Error('Say what to change: shown_as, as_source, label, text, colour, x, y, width or height.');
      }
      return { document: doc, said: `Changed "${was}": ${said.join(', ')}.`, label: `Change ${was}` };
    },
  ),
  {
    ...agentFunction<Doc>(
      'change_type_file',
      `Points a ${language.name} type of the canvas at the file that declares it now, where it was moved or renamed. Its place, its visual and its relations stay.`,
      {
        element: { ...ELEMENT, description: 'The type on the canvas: its id, or its name.' },
        file: {
          type: 'string',
          description: `The ${language.name} file that declares it now, by its path from the folder of the canvas.`,
        },
        type: { type: 'string', description: 'What it is called now, where that is another name.' },
      },
      ['element', 'file'],
      (before, args, context) => {
        const doc = copyOf(before);
        const one = elementNamed(doc, textArg(args, 'element'));
        if (one.is !== 'type') {
          throw new Error(`"${calledOf(one)}" is no ${language.name} type.`);
        }
        const path = pathOf(language, textArg(args, 'file'));
        const named = textArg(args, 'type', true);
        const declared = preparedOf(context);
        const type = typeIn(declared, path, named || calledOf(one));
        one.type = type.fullName;
        one.form = type.form;
        one.file = path;
        return {
          document: doc,
          said: `"${calledOf(one)}" is the ${type.form} ${type.fullName} of ${path} now.`,
          label: `Change ${calledOf(one)}`,
        };
      },
    ),
    prepares: (_doc, args, files) => declaredIn(language, files, [pathOf(language, textArg(args, 'file'))]),
  },
  agentFunction<Doc>(
    'change_relation',
    'Changes a relation: its label, its direction, or the anchors it is attached to.',
    {
      relation: { type: 'string', description: 'A relation, by its id.' },
      from: { ...ELEMENT, description: 'Where no id is given: the element it leads from.' },
      to: { ...ELEMENT, description: 'Where no id is given: the element it leads to.' },
      label: { type: 'string', description: 'What it means; "" takes the label away.' },
      turned: { type: 'boolean', description: 'true turns it round.' },
      from_anchor: { type: 'string', description: `The anchor it leaves at, or "" for the side that faces; ${ANCHOR}` },
      to_anchor: { type: 'string', description: `The anchor it arrives at, or "" for the side that faces; ${ANCHOR}` },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const one = relationNamed(doc, args);
      const said: string[] = [];
      for (const which of ['from', 'to'] as const) {
        const anchor = args[`${which}_anchor`];
        if (anchor === undefined || anchor === null) {
          continue;
        }
        if (typeof anchor !== 'string') {
          throw new Error(`${which}_anchor is a text.`);
        }
        const end = doc.elements.find(each => each.id === one[which]);
        if (anchor && !(end && anchorIds(end).includes(anchor))) {
          throw new Error(
            `"${nameOf(doc, one[which])}" has no anchor "${anchor}": it has ${end ? anchorIds(end).join(', ') : 'none'}.`,
          );
        }
        reconnect(doc, one.id, which, { id: one[which], ...(anchor ? { anchor } : {}) });
        said.push(`it ${which === 'from' ? 'leaves' : 'arrives'} at ${anchor || 'the side that faces'}`);
      }
      const label = args.label;
      if (label !== undefined && label !== null) {
        if (typeof label !== 'string') {
          throw new Error('label is a text; "" takes it away.');
        }
        relabel(doc, one.id, label);
        said.push(one.label ? `it says ${JSON.stringify(one.label)}` : 'its label taken away');
      }
      if (args.turned !== undefined && args.turned !== null) {
        if (typeof args.turned !== 'boolean') {
          throw new Error('turned is true or false.');
        }
        if (args.turned) {
          turn(doc, one.id);
          said.push(`it leads from "${nameOf(doc, one.from)}" to "${nameOf(doc, one.to)}" now`);
        }
      }
      if (!said.length) {
        throw new Error('Say what to change: label, turned, from_anchor or to_anchor.');
      }
      return { document: doc, said: `Changed relation ${one.id}: ${said.join(', ')}.`, label: 'Change relation' };
    },
  ),
  agentFunction<Doc>(
    'remove_elements',
    `Takes elements off the canvas, with every relation from or to them. A ${language.name} type stays in its source, and a Markdown document stays in the project.`,
    {
      elements: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        description: 'The elements, each by its id or name.',
      },
    },
    ['elements'],
    (before, args) => {
      const doc = copyOf(before);
      const named = textsArg(args, 'elements');
      if (!named.length) {
        throw new Error('elements is a list of one element at least.');
      }
      const going = named.map(one => elementNamed(doc, one));
      const names = going.map(one => `"${calledOf(one)}"`).join(', ');
      const relations = new Set(going.flatMap(one => attached(doc, one.id).map(relation => relation.id))).size;
      removeAll(
        doc,
        going.map(one => one.id),
      );
      return {
        document: doc,
        said: `Took ${names} away${relations ? `, with ${relations} relation${relations === 1 ? '' : 's'}` : ''}.`,
        label: `Remove ${going.length === 1 ? calledOf(nth(going, 0)) : `${going.length} elements`}`,
      };
    },
  ),
  agentFunction<Doc>(
    'remove_relation',
    'Takes a relation away; its two elements stay.',
    {
      relation: { type: 'string', description: 'A relation, by its id.' },
      from: { ...ELEMENT, description: 'Where no id is given: the element it leads from.' },
      to: { ...ELEMENT, description: 'Where no id is given: the element it leads to.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const one = relationNamed(doc, args);
      removeAll(doc, [one.id]);
      return {
        document: doc,
        said: `"${nameOf(doc, one.from)}" is not linked to "${nameOf(doc, one.to)}" by ${one.id} any more.`,
        label: 'Remove relation',
      };
    },
  ),
];
