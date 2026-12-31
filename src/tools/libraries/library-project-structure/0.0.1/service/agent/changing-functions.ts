/* The functions of the agent that change and remove what is on the canvas of a structure. */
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
  elementNamed,
  nameOf,
  pathOf,
  preparedOf,
  relationNamed,
  typeIn,
  visualArg,
} from './describe';
import { agentFunction, copyOf, numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { figureName } from '../../figures/figures';
import {
  anchorIds,
  attached,
  calledOf,
  changeNote,
  drawnAs,
  reconnect,
  relabel,
  removeAll,
  resizeElement,
  showAs,
  turn,
} from '../../operations';
import { nth } from '../../../../../../core/platform/present';

/** The functions of the agent that change and remove what is on the canvas of a structure. */
export const changingFunctions = (language: StructureLanguage): ReadonlyArray<AgentFunction<Doc>> => [
  agentFunction<Doc>(
    'change_element',
    'Changes an element: what it is shown as, what a shape says, the text or color of a note, its place or its size. What is not given stays as it is.',
    {
      element: ELEMENT,
      shown_as: { ...VISUAL, description: 'What a type, a shape or a pattern is shown as now.' },
      as_source: { type: 'boolean', description: 'true shows a type as the UML box of what its source says it is.' },
      label: { type: 'string', description: 'What a shape or a pattern says.' },
      text: { type: 'string', description: 'The text of a note, in Markdown.' },
      colour: COLOR,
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
      const colour = colorArg(args);
      const text = args.text;
      if (colour !== undefined || (text !== undefined && text !== null)) {
        if (one.is !== 'note' || (text !== undefined && text !== null && typeof text !== 'string')) {
          throw new Error(one.is === 'note' ? 'text is a text.' : 'Only a note has a text and a color.');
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
        throw new Error('Say what to change: shown_as, as_source, label, text, color, x, y, width or height.');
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
