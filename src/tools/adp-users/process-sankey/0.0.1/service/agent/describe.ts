/* What the agent is told of a Sankey diagram, and how it names a node and a flow. */
import type { SankeyDocument, SankeyFlow, SankeyNode } from '../../document';
import { namedIn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { COLOURS, flowColourOf, formatted, isColour, labelOf, nodeFormat, nodeOf } from '../../format/operations';
import { drop } from '../../../../../../core/platform/drop';
import { laidOut } from '../../format/arranging/layout';
import { leading, nth, present } from '../../../../../../core/platform/present';
import { findingsOf } from '../../format/arranging/thickness-and-findings';
import { fieldsOf } from '../../../../../../core/platform/fields';

export type Doc = SankeyDocument;
type Args = Readonly<Record<string, unknown>>;

/* the place of a node, by its id or its name */
export const nodeNamed = (doc: Doc, named: string): number =>
  namedIn(
    doc.nodes,
    named,
    'node',
    node => node.id,
    node => labelOf(node),
  );
export const nameOf = (doc: Doc, id: string): string => labelOf(doc.nodes[nodeOf(doc, id)]) || `${id} (no such node)`;

/* a colour, where one is given: a word of the palette, #rrggbb, or "" for none */
function colourArg(args: Args): string | undefined {
  const value = args.colour;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && isColour(value.trim())) {
    return value.trim();
  }
  throw new Error(`colour is one of ${COLOURS.join(', ')}, a colour as #rrggbb, or "" for none.`);
}
/* a value of a flow: a number from 0 */
export function valueArg(args: Args, name: string): number | undefined {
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
export function flowNamed(doc: Doc, args: Args): number {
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
  const [one, other] = [nth(doc.nodes, nodeNamed(doc, from)).id, nth(doc.nodes, nodeNamed(doc, to)).id];
  const at = doc.flows.findIndex(flow => flow.from === one && flow.to === other);
  if (at < 0) {
    throw new Error(`No flow goes from "${nameOf(doc, one)}" to "${nameOf(doc, other)}".`);
  }
  return at;
}

/* sets what a node or a flow says besides what names it, as given: an empty text takes it away */
export function setTexts(one: SankeyNode | SankeyFlow, args: Args, keys: readonly string[]): string[] {
  const said: string[] = [];
  const set = fieldsOf(one);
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
export const NODE_TEXTS = ['note', 'format', 'description', 'link'] as const;
export const FLOW_TEXTS = ['description'] as const;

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
      const node = nth(doc.nodes, at);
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

export const NODE = {
  type: 'string',
  description: 'A node: its id, or its name where no other node has that name.',
} as const;
const COLOUR = {
  type: 'string',
  description: `A colour: one of ${COLOURS.join(', ')}, or #rrggbb; "" takes it away.`,
} as const;
export const NODE_DETAILS = {
  colour: COLOUR,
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
export const FLOW_DETAILS = {
  value: { type: 'number', minimum: 0, description: 'How much flows, in the unit of the diagram.' },
  step: { type: 'number', description: 'How much one step up or down changes its value; above 0.' },
  colour: {
    ...COLOUR,
    description: `Its own colour: one of ${COLOURS.join(', ')}, or #rrggbb; "" takes it away, and it takes the colour of one of its nodes.`,
  },
  description: { type: 'string', description: 'A few words of what flows; "" takes it away.' },
} as const;

/* sets the column of a node, where one is given */
export function setColumn(node: SankeyNode, args: Args): string[] {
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
export function setNumbers(flow: SankeyFlow, args: Args): string[] {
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
export function placeInColumn(doc: Doc, at: number, place: number): void {
  const laid = laidOut(doc);
  const bar = laid.byNode.get(at);
  if (!bar) {
    throw new Error(`"${labelOf(doc.nodes[at])}" is not drawn, so it has no place in a column.`);
  }
  const others = nth(laid.columns, bar.column).filter(one => one !== at);
  const before = others[Math.max(0, Math.min(place, others.length))];
  const last = others[others.length - 1];
  const [node] = leading(doc.nodes.splice(at, 1), 1);
  const shifted = (one: number): number => (one > at ? one - 1 : one);
  const to = before !== undefined ? shifted(before) : last !== undefined ? shifted(last) + 1 : at;
  doc.nodes.splice(to, 0, node);
}
