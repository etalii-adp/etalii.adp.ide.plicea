/* What the Sankey diagram offers the agent a person set (src/core/platform/service/agent.ts): the diagram in words, its
   nodes column by column with their values and the flows between them, and the functions that add, change, move and
   take away its nodes and flows and change the keys of the whole diagram, as a person does them on the canvas. A node
   is named by its id, or by its name where no other node has that name; a flow by its id, or by the two nodes it
   joins. Every node and flow a function answers has an id, so that the agent can name it by its id afterwards and a
   diagram that is shared changes that one. What a function is given is checked before anything changes, and a mistake
   is answered in words. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  importEach,
  MOST_IMPORTED,
  namedIn,
  numberArg,
  refusedSaid,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { meta } from './meta';
import type { SankeyDocument, SankeyFlow, SankeyNode } from '../../document';
import {
  addFlow,
  addNode,
  arrange,
  COLOURS,
  findingsOf,
  flowColourOf,
  formatted,
  isColour,
  labelOf,
  nodeFormat,
  nodeOf,
  THICKEST,
  THINNEST,
  VERSION,
  whyNotArrange,
  whyNotFlow,
} from '../../client/operations';
import { laidOut } from '../../client/layout';
import { present } from '../../../../../../core/platform/present';
import { drop } from '../../../../../../core/platform/drop';

type Doc = SankeyDocument;
type Args = Readonly<Record<string, unknown>>;

/* the place of a node, by its id or its name */
const nodeNamed = (doc: Doc, named: string): number =>
  namedIn(
    doc.nodes,
    named,
    'node',
    node => node.id,
    node => labelOf(node),
  );
const nameOf = (doc: Doc, id: string): string => labelOf(doc.nodes[nodeOf(doc, id)]) || `${id} (no such node)`;

/* a colour, where one is given: a word of the palette, #rrggbb, or "" for none */
function colourArg(args: Args): string | undefined {
  const value = args.color;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && isColour(value.trim())) {
    return value.trim();
  }
  throw new Error(`color is one of ${COLOURS.join(', ')}, a colour as #rrggbb, or "" for none.`);
}
/* a value of a flow: a number from 0 */
function valueArg(args: Args, name: string): number | undefined {
  const value = numberArg(args, name);
  if (value !== undefined && value < 0) {
    throw new Error(`${name} is a number from 0.`);
  }
  return value;
}
/* a column, counted from 1, or 0 for none: the flows place the node */
function columnArg(args: Args): number | undefined {
  const value = numberArg(args, 'column');
  if (value === undefined) {
    return undefined;
  }
  if (!Number.isInteger(value) || value < 0) {
    throw new Error('column is a whole number from 1, or 0 to let the flows place the node.');
  }
  return value;
}
/* the place of a flow: by its id, or by the nodes it joins */
function flowNamed(doc: Doc, args: Args): number {
  const id = textArg(args, 'flow', true);
  if (id) {
    const at = doc.flows.findIndex(flow => flow.id === id);
    if (at < 0) {
      throw new Error(`No flow has the id "${id}".`);
    }
    return at;
  }
  const [from, to] = [textArg(args, 'from', true), textArg(args, 'to', true)];
  if (!from || !to) {
    throw new Error('Name a flow by its id (flow), or by its two nodes (from and to).');
  }
  const [one, other] = [doc.nodes[nodeNamed(doc, from)].id, doc.nodes[nodeNamed(doc, to)].id];
  const at = doc.flows.findIndex(flow => flow.from === one && flow.to === other);
  if (at < 0) {
    throw new Error(`No flow goes from "${nameOf(doc, one)}" to "${nameOf(doc, other)}".`);
  }
  return at;
}

/* sets what a node or a flow says besides what names it, as given: an empty text takes it away */
function setTexts(one: SankeyNode | SankeyFlow, args: Args, keys: readonly string[]): string[] {
  const said: string[] = [];
  const set = one as unknown as Record<string, unknown>;
  for (const key of keys) {
    const value = args[key];
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value !== 'string') {
      throw new Error(`${key} is a text; "" takes it away.`);
    }
    if (value.trim()) {
      set[key] = value.trim();
    } else {
      drop(set, key);
    }
    said.push(value.trim() ? `its ${key} set` : `its ${key} taken away`);
  }
  const colour = colourArg(args);
  if (colour !== undefined) {
    if (colour) {
      one.color = colour;
    } else {
      delete one.color;
    }
    said.push(colour ? `its colour is ${colour}` : 'its own colour taken away');
  }
  return said;
}
const NODE_TEXTS = ['note', 'format', 'description', 'link'] as const;
const FLOW_TEXTS = ['description'] as const;

/* the diagram in words: its keys, its nodes column by column with their values, its flows, and what is wrong with it */
export function describe(doc: Doc): string {
  const laid = laidOut(doc);
  const lines: string[] = [
    `Format of values: ${doc.format ? JSON.stringify(doc.format) : 'the number alone'}; flows take the colour of the node they ${flowColourOf(doc) === 'source' ? 'leave' : 'reach'}; thickness ${doc.thickness ?? 1}.`,
    '',
    `Nodes (${doc.nodes.length}), column by column, top to bottom, each with its id and its value (the larger of what flows in and what flows out):`,
  ];
  if (!doc.nodes.length) {
    lines.push('- none yet');
  }
  laid.columns.forEach((places, column) => {
    lines.push(`Column ${column + 1}:`);
    for (const at of places) {
      const node = doc.nodes[at];
      const bits = [
        `id ${node.id}`,
        formatted(nodeFormat(doc, node), present(laid.byNode.get(at), 'laid.byNode.get(at)').value),
        node.column !== undefined ? `column ${node.column} as it states` : '',
        node.color ? `colour ${node.color}` : '',
        node.note ? `note ${JSON.stringify(node.note)}` : '',
        node.format ? `format ${JSON.stringify(node.format)}` : '',
        node.description ? `about ${JSON.stringify(node.description)}` : '',
        node.link ? `link: ${node.link}` : '',
      ].filter(Boolean);
      lines.push(`- "${labelOf(node)}" (${bits.join(', ')})`);
    }
  });
  const undrawn = doc.nodes.filter((_, at) => !laid.byNode.has(at));
  if (undrawn.length) {
    lines.push(`Not drawn: ${undrawn.map(node => `"${labelOf(node)}"`).join(', ')}.`);
  }
  lines.push('', `Flows (${doc.flows.length}):`);
  if (!doc.flows.length) {
    lines.push('- none yet');
  }
  for (const flow of doc.flows) {
    lines.push(
      `- "${nameOf(doc, flow.from)}" to "${nameOf(doc, flow.to)}": ${flow.value === undefined ? 'no value' : formatted(doc.format, flow.value)} (flow ${flow.id}${flow.step !== undefined ? `, step ${flow.step}` : ''}${flow.color ? `, colour ${flow.color}` : ''}${flow.description ? `, about ${JSON.stringify(flow.description)}` : ''})`,
    );
  }
  const findings = findingsOf(doc);
  if (findings.length) {
    lines.push('', 'What is wrong with it:', ...findings.map(finding => `- ${finding.message}`));
  }
  return lines.join('\n');
}

const NODE = {
  type: 'string',
  description: 'A node: its id, or its name where no other node has that name.',
} as const;
const COLOUR = {
  type: 'string',
  description: `A colour: one of ${COLOURS.join(', ')}, or #rrggbb; "" takes it away.`,
} as const;
const NODE_DETAILS = {
  color: COLOUR,
  note: { type: 'string', description: 'A line shown under its value; "" takes it away.' },
  format: {
    type: 'string',
    description:
      'How its value is written, where not as the diagram writes values: {value} stands for the number; "" takes it away.',
  },
  column: {
    type: 'integer',
    minimum: 0,
    description:
      'The column it is drawn in, counted from 1; 0 lets its flows place it, one right of what flows into it.',
  },
  description: { type: 'string', description: 'A few words of what it is; "" takes it away.' },
  link: { type: 'string', description: 'A link to another document or an https address; "" takes it away.' },
} as const;
const FLOW_DETAILS = {
  value: { type: 'number', minimum: 0, description: 'How much flows, in the unit of the diagram.' },
  step: { type: 'number', description: 'How much one step up or down changes its value; above 0.' },
  color: {
    ...COLOUR,
    description: `Its own colour: one of ${COLOURS.join(', ')}, or #rrggbb; "" takes it away, and it takes the colour of one of its nodes.`,
  },
  description: { type: 'string', description: 'A few words of what flows; "" takes it away.' },
} as const;

/* sets the column of a node, where one is given */
function setColumn(node: SankeyNode, args: Args): string[] {
  const column = columnArg(args);
  if (column === undefined) {
    return [];
  }
  if (column > 0) {
    node.column = column;
  } else {
    delete node.column;
  }
  return [column > 0 ? `it is in column ${column}` : 'its flows place it'];
}
/* sets the value and step of a flow, where they are given */
function setNumbers(flow: SankeyFlow, args: Args): string[] {
  const said: string[] = [];
  const value = valueArg(args, 'value');
  if (value !== undefined) {
    flow.value = value;
    said.push(`its value is ${value}`);
  }
  const step = numberArg(args, 'step');
  if (step !== undefined) {
    if (step <= 0) {
      throw new Error('step is a number above 0.');
    }
    flow.step = step;
    said.push(`its step is ${step}`);
  }
  return said;
}
/* moves a node to a place among the nodes of its column, counted from 0 */
function placeInColumn(doc: Doc, at: number, place: number): void {
  const laid = laidOut(doc);
  const bar = laid.byNode.get(at);
  if (!bar) {
    throw new Error(`"${labelOf(doc.nodes[at])}" is not drawn, so it has no place in a column.`);
  }
  const others = laid.columns[bar.column].filter(one => one !== at);
  const before = others[Math.max(0, Math.min(place, others.length))];
  const last = others[others.length - 1];
  const [node] = doc.nodes.splice(at, 1);
  const shifted = (one: number): number => (one > at ? one - 1 : one);
  const to = before !== undefined ? shifted(before) : last !== undefined ? shifted(last) + 1 : at;
  doc.nodes.splice(to, 0, node);
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_node',
    'Adds a node: something a quantity flows into and out of. Its height is what flows through it, so it has no value of its own; draw flows to and from it.',
    { name: { type: 'string', description: 'What its label says.' }, ...NODE_DETAILS },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const name = textArg(args, 'name');
      const at = Number(addNode(doc, name).slice(2));
      const node = doc.nodes[at];
      const said = [...setColumn(node, args), ...setTexts(node, args, NODE_TEXTS)];
      return {
        document: doc,
        said: `Added the node "${name}" (id ${node.id})${said.length ? `, ${said.join(', ')}` : ''}.`,
        label: `Add ${name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'import_flows',
    `Imports many nodes and flows at once, as one change, so that a whole diagram is added in one call. A flow names its nodes by a key or a name of the list, or by a node of the diagram; a node a flow names that is neither is added. An entry that does not fit what this function takes refuses the call, with where and why; one that fits and cannot be added is refused alone, with its place in its list and why; the others are imported. ${MOST_IMPORTED} at most in each list.`,
    {
      nodes: {
        type: 'array',
        maxItems: MOST_IMPORTED,
        description: 'The nodes to add.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'What its label says.' },
            key: {
              type: 'string',
              description: 'A name of your own for it, unique in this list, by which a flow of the list names it.',
            },
            ...NODE_DETAILS,
          },
          required: ['name'],
        },
      },
      flows: {
        type: 'array',
        maxItems: MOST_IMPORTED,
        description: 'The flows to add, each from one node to another.',
        items: {
          type: 'object',
          properties: {
            from: {
              type: 'string',
              description: 'The node it leaves: a key or a name of the list, or a node of the diagram.',
            },
            to: { type: 'string', description: 'The node it reaches, named in the same way.' },
            ...FLOW_DETAILS,
          },
          required: ['from', 'to', 'value'],
        },
      },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const keys = new Map<string, string>();
      if (args.nodes === undefined && args.flows === undefined) {
        throw new Error('Give nodes, flows or both.');
      }
      const nodes =
        args.nodes === undefined
          ? { taken: 0, refused: [] as string[] }
          : importEach(args, 'nodes', entry => {
              const name = textArg(entry, 'name');
              const key = textArg(entry, 'key', true);
              if (key && keys.has(key)) {
                throw new Error(`the key "${key}" is an earlier node's already.`);
              }
              const node = doc.nodes[Number(addNode(doc, name).slice(2))];
              setColumn(node, entry);
              setTexts(node, entry, NODE_TEXTS);
              if (key) {
                keys.set(key, node.id);
              }
            });
      const endOf = (named: string): string => {
        const keyed = keys.get(named);
        if (keyed) {
          return keyed;
        }
        const found = doc.nodes.filter(node => node.id === named || labelOf(node) === named);
        if (found.length > 1) {
          throw new Error(`several nodes are called "${named}"; name one by its key or id.`);
        }
        if (found.length) {
          return found[0].id;
        }
        return doc.nodes[Number(addNode(doc, named).slice(2))].id;
      };
      let added = 0;
      const flows =
        args.flows === undefined
          ? { taken: 0, refused: [] as string[] }
          : importEach(args, 'flows', entry => {
              const value = valueArg(entry, 'value');
              if (value === undefined) {
                throw new Error('value is a number from 0.');
              }
              const [fromName, toName] = [textArg(entry, 'from'), textArg(entry, 'to')];
              const start = doc.nodes.length;
              let flow: SankeyFlow;
              try {
                const [from, to] = [endOf(fromName), endOf(toName)];
                const why = whyNotFlow(doc, from, to);
                if (why) {
                  throw new Error(why);
                }
                flow = doc.flows[Number(addFlow(doc, nodeOf(doc, from), nodeOf(doc, to), value).slice(2))];
              } catch (error) {
                /* the nodes it would have added go with it */
                doc.nodes.splice(start);
                throw error;
              }
              added += doc.nodes.length - start;
              setNumbers(flow, { step: entry.step });
              setTexts(flow, entry, FLOW_TEXTS);
            });
      const refused = [...nodes.refused.map(one => `node ${one}`), ...flows.refused.map(one => `flow ${one}`)];
      const count = nodes.taken + added;
      return {
        document: doc,
        said: [
          `Imported ${count} node${count === 1 ? '' : 's'} and ${flows.taken} flow${flows.taken === 1 ? '' : 's'}.`,
          refusedSaid(refused),
        ]
          .filter(Boolean)
          .join(' '),
        label: `Import ${count + flows.taken} nodes and flows`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_node',
    'Changes a node: its name, colour, note, format, column, description or link. What is not given stays as it is.',
    { node: NODE, name: { type: 'string', description: 'What its label says now.' }, ...NODE_DETAILS },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      const node = doc.nodes[nodeNamed(doc, textArg(args, 'node'))];
      const was = labelOf(node);
      const said: string[] = [];
      const name = textArg(args, 'name', true);
      if (name && name !== node.name) {
        node.name = name;
        said.push(`it is called "${name}"`);
      }
      said.push(...setColumn(node, args), ...setTexts(node, args, NODE_TEXTS));
      if (!said.length) {
        throw new Error('Say what to change: name, color, note, format, column, description or link.');
      }
      return { document: doc, said: `Changed "${was}": ${said.join(', ')}.`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'move_node',
    'Moves a node to another column, or to another place among the nodes of its column, top to bottom. Its column is otherwise placed by its flows.',
    {
      node: NODE,
      column: NODE_DETAILS.column,
      place: {
        type: 'integer',
        minimum: 0,
        description: 'Its place among the nodes of its column, counted from 0 at the top; last where it is not given.',
      },
    },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      let at = nodeNamed(doc, textArg(args, 'node'));
      const node = doc.nodes[at];
      const said = setColumn(node, args);
      const place = numberArg(args, 'place', true);
      if (place !== undefined) {
        if (place < 0) {
          throw new Error('place is a whole number from 0.');
        }
        placeInColumn(doc, at, place);
        at = doc.nodes.indexOf(node);
        said.push(`it is at place ${place} of its column`);
      }
      if (!said.length) {
        throw new Error('Say where to move it: column, or place.');
      }
      return { document: doc, said: `Moved "${labelOf(node)}": ${said.join(', ')}.`, label: `Move ${labelOf(node)}` };
    },
  ),
  agentFunction<Doc>(
    'remove_node',
    'Takes a node away, with every flow from or to it.',
    { node: NODE },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      const at = nodeNamed(doc, textArg(args, 'node'));
      const [node] = doc.nodes.splice(at, 1);
      const count = doc.flows.length;
      doc.flows = doc.flows.filter(flow => flow.from !== node.id && flow.to !== node.id);
      const gone = count - doc.flows.length;
      return {
        document: doc,
        said: `Took "${labelOf(node)}" away${gone ? `, with its ${gone === 1 ? 'flow' : `${gone} flows`}` : ''}.`,
        label: `Remove ${labelOf(node)}`,
      };
    },
  ),
  agentFunction<Doc>(
    'add_flow',
    'Draws a flow from one node to another, as thick as its value. Two nodes are joined once in each direction; change the value of a flow that is there already.',
    {
      from: { ...NODE, description: 'The node it leaves.' },
      to: { ...NODE, description: 'The node it reaches.' },
      ...FLOW_DETAILS,
    },
    ['from', 'to', 'value'],
    (before, args) => {
      const doc = copyOf(before);
      const [from, to] = [nodeNamed(doc, textArg(args, 'from')), nodeNamed(doc, textArg(args, 'to'))];
      const value = valueArg(args, 'value');
      if (value === undefined) {
        throw new Error('value is a number from 0.');
      }
      const why = whyNotFlow(doc, doc.nodes[from].id, doc.nodes[to].id);
      if (why) {
        throw new Error(why);
      }
      const flow = doc.flows[Number(addFlow(doc, from, to, value).slice(2))];
      setNumbers(flow, { step: args.step });
      setTexts(flow, args, FLOW_TEXTS);
      return {
        document: doc,
        said: `"${labelOf(doc.nodes[from])}" flows into "${labelOf(doc.nodes[to])}" now: ${formatted(doc.format, value)} (flow ${flow.id}).`,
        label: `Flow from ${labelOf(doc.nodes[from])} to ${labelOf(doc.nodes[to])}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_flow',
    'Changes a flow: its value, step, colour, description, or one of its nodes. What is not given stays as it is.',
    {
      flow: { type: 'string', description: 'A flow, by its id.' },
      from: { ...NODE, description: 'Where no id is given: the node it leaves.' },
      to: { ...NODE, description: 'Where no id is given: the node it reaches.' },
      new_from: { ...NODE, description: 'The node it leaves from now on.' },
      new_to: { ...NODE, description: 'The node it reaches from now on.' },
      ...FLOW_DETAILS,
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const at = flowNamed(doc, args);
      const flow = doc.flows[at];
      const said = [...setNumbers(flow, args), ...setTexts(flow, args, FLOW_TEXTS)];
      const [newFrom, newTo] = [textArg(args, 'new_from', true), textArg(args, 'new_to', true)];
      if (newFrom || newTo) {
        const from = newFrom ? doc.nodes[nodeNamed(doc, newFrom)].id : flow.from;
        const to = newTo ? doc.nodes[nodeNamed(doc, newTo)].id : flow.to;
        const why = whyNotFlow({ ...doc, flows: doc.flows.filter(one => one !== flow) }, from, to);
        if (why) {
          throw new Error(why);
        }
        [flow.from, flow.to] = [from, to];
        said.push(`it runs from "${nameOf(doc, from)}" to "${nameOf(doc, to)}"`);
      }
      if (!said.length) {
        throw new Error('Say what to change: value, step, color, description, new_from or new_to.');
      }
      return { document: doc, said: `Changed flow ${flow.id}: ${said.join(', ')}.`, label: 'Change flow' };
    },
  ),
  agentFunction<Doc>(
    'remove_flow',
    'Takes a flow away; its two nodes stay.',
    {
      flow: { type: 'string', description: 'A flow, by its id.' },
      from: { ...NODE, description: 'Where no id is given: the node it leaves.' },
      to: { ...NODE, description: 'Where no id is given: the node it reaches.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const [flow] = doc.flows.splice(flowNamed(doc, args), 1);
      return {
        document: doc,
        said: `The flow from "${nameOf(doc, flow.from)}" to "${nameOf(doc, flow.to)}" is gone.`,
        label: 'Remove flow',
      };
    },
  ),
  agentFunction<Doc>(
    'change_diagram',
    'Changes what holds for the whole diagram: how a value is written, whose colour a flow that states none takes, and how thick the bars and bands are drawn.',
    {
      format: {
        type: 'string',
        description:
          'How a value is written: {value} stands for the number, as "€{value}M" or "{value} TWh"; "" writes the number alone.',
      },
      flow_color: {
        type: 'string',
        enum: ['source', 'target'],
        description:
          'Whose colour a flow that states none takes: source, the node it leaves, or target, the node it reaches.',
      },
      thickness: {
        type: 'number',
        minimum: THINNEST,
        maximum: THICKEST,
        description:
          'How thick every bar and band is drawn, as a multiple of what they are drawn at; 1 is as they are.',
      },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const said: string[] = [];
      if (args.format !== undefined && args.format !== null) {
        if (typeof args.format !== 'string') {
          throw new Error('format is a text; "" writes the number alone.');
        }
        if (args.format.trim()) {
          doc.format = args.format.trim();
        } else {
          delete doc.format;
        }
        said.push(
          args.format.trim() ? `values are written as "${args.format.trim()}"` : 'values are written as numbers',
        );
      }
      if (args.flow_color !== undefined && args.flow_color !== null) {
        if (args.flow_color !== 'source' && args.flow_color !== 'target') {
          throw new Error('flow_color is source or target.');
        }
        if (args.flow_color === 'source') {
          doc['flow-color'] = 'source';
        } else {
          delete doc['flow-color'];
        }
        said.push(`flows take the colour of the node they ${args.flow_color === 'source' ? 'leave' : 'reach'}`);
      }
      const thickness = numberArg(args, 'thickness');
      if (thickness !== undefined) {
        if (thickness < THINNEST || thickness > THICKEST) {
          throw new Error(`thickness is a number from ${THINNEST} to ${THICKEST}.`);
        }
        if (thickness === 1) {
          delete doc.thickness;
        } else {
          doc.thickness = thickness;
        }
        said.push(`it is drawn ${thickness} times as thick`);
      }
      if (!said.length) {
        throw new Error('Say what to change: format, flow_color or thickness.');
      }
      return { document: doc, said: `Changed the diagram: ${said.join(', ')}.`, label: 'Change diagram' };
    },
  ),
  agentFunction<Doc>(
    'arrange_diagram',
    'Gives the nodes of each column the order in which the bands cross least, weighed by how thick they are.',
    {},
    [],
    before => {
      const doc = copyOf(before);
      const why = whyNotArrange(doc);
      if (why) {
        throw new Error(why);
      }
      arrange(doc);
      return { document: doc, said: 'Arranged the diagram.', label: 'Arrange diagram' };
    },
  ),
];

const isDocument = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Doc).nodes) &&
  Array.isArray((value as Doc).flows);

export const agent: AgentForm<Doc> = {
  name: 'sankey_diagram',
  about:
    'A Sankey diagram follows a quantity that is kept as it moves, such as money through an income statement or energy from its sources to its uses, and shows how it divides and combines: nodes, and flows from one node to another, each with a value. A bar is as tall as what passes through its node and a band as thick as its value, on one scale. The diagram lays itself out: a node is one column right of what flows into it unless it states a column, and the one thing to arrange is the order of the nodes within a column. A format such as "€{value}M" says what a value is counted in. Read a diagram before you change it. Name a node by its id where you can.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { sankey: VERSION, nodes: [], flows: [] };
    if (!isDocument(doc)) {
      throw new Error('A Sankey diagram has nodes and the flows between them.');
    }
    return doc as Doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
