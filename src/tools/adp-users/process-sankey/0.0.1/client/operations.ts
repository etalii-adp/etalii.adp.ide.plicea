/* What a person does to a Sankey diagram, with the Toolbox, the Properties, the keys, the context menus and the
   pointer: each changes a document and answers the element to mark afterwards ("n.2" a node, "f.0" a flow, ""
   nothing), or says why it cannot. A node and a flow get an id when they are made, by which a flow names its two nodes
   and the changes of several people are told apart while the diagram is shared (spec 102). The order of the nodes of a
   column is their order in the list of nodes. The agent changes a diagram with these as a person does, so nothing here
   reads a page. The words a refusal and a finding say are those of the standalone host's Sankey diagram. */
import type { DeepReadonly, Point } from '../../../../../core/client/common/tool/kit';
import type { FlowColour, SankeyDocument, SankeyFlow, SankeyNode } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { arrangedOrder, columnAt, drawnOf, laidOut, statedColumn, valueOf } from './layout';
import { present } from '../../../../../core/platform/present';

type Doc = SankeyDocument;
type Read = DeepReadonly<SankeyDocument>;

/* the version of the form this tool reads and writes */
export const VERSION = 1;
/* the words of the palette, in the order the Properties offer them, each with the colour it is drawn in */
export const PALETTE: Readonly<Record<string, string>> = {
  grey: 'var(--muted)',
  slate: 'color-mix(in srgb, var(--blue) 55%, var(--muted))',
  purple: 'var(--purple)',
  blue: 'var(--blue)',
  teal: 'var(--teal)',
  green: 'var(--green)',
  lime: 'var(--lime)',
  yellow: 'var(--yellow)',
  orange: 'var(--orange)',
  red: 'var(--red)',
  pink: 'var(--pink)',
  brown: 'var(--brown)',
};
export const COLOURS = Object.keys(PALETTE);
/* what a node that states no colour is drawn in */
export const DEFAULT_COLOUR = 'grey';
export const FLOW_COLOURS: readonly FlowColour[] = ['target', 'source'];
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
export const isHex = (colour: string): boolean => HEX.test(colour);
/* whether a colour is one this diagram draws: a word of the palette, #rgb or #rrggbb, or none */
export const isColour = (colour: string | undefined): boolean =>
  !colour || Object.hasOwn(PALETTE, colour) || isHex(colour);
/* the colour a style draws a word or a hex in; the fallback's where it is no colour this diagram knows */
export const paintOf = (colour: string | undefined, fallback = DEFAULT_COLOUR): string =>
  colour && Object.hasOwn(PALETTE, colour)
    ? PALETTE[colour]
    : colour && isHex(colour)
      ? colour.toLowerCase()
      : (PALETTE[fallback] ?? (isHex(fallback) ? fallback : PALETTE[DEFAULT_COLOUR]));
/* whose colour the flows of a diagram take that state none */
export const flowColourOf = (doc: Read): FlowColour => (doc['flow-color'] === 'source' ? 'source' : 'target');
/* the colour a flow is drawn in: its own, or that of the end the diagram names */
export function flowPaint(doc: Read, flow: DeepReadonly<SankeyFlow>): string {
  const end = doc.nodes[nodeOf(doc, flowColourOf(doc) === 'source' ? flow.from : flow.to)];
  const endColour = end?.color && isColour(end.color) ? end.color : DEFAULT_COLOUR;
  return paintOf(flow.color, endColour);
}

/* A value as a reader reads it, thousands grouped and at most two decimals, written into a format, in which {value}
   stands for the number: "€{value}M", "{value} TWh". A format without it is said after the number. */
export function formatted(format: string | undefined, value: number): string {
  const number = value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (!format) {
    return number;
  }
  return format.includes('{value}') ? format.split('{value}').join(number) : `${number} ${format}`;
}
/* how a node's value is written: through its own format, or the diagram's */
export const nodeFormat = (doc: Read, node: DeepReadonly<SankeyNode>): string | undefined => node.format || doc.format;

/* what a node is called that a person did not name: New node, and a number where that is taken */
export function newName(doc: Read): string {
  const names = new Set(doc.nodes.map(node => node.name));
  if (!names.has('New node')) {
    return 'New node';
  }
  let n = 2;
  while (names.has(`New node ${n}`)) {
    n++;
  }
  return `New node ${n}`;
}
/* what a node's label says: its name, or its id where it has none */
export const labelOf = (node: DeepReadonly<SankeyNode> | undefined): string => node?.name || node?.id || '';

/* A new id of a node or a flow: a ShortGuid, as every id (src/core/platform/ids.ts). */
export const newSankeyId = newShortGuid;
/* an id that no node nor flow of a diagram has */
export function freeId(doc: Read): string {
  const taken = new Set([...doc.nodes.map(node => node.id), ...doc.flows.map(flow => flow.id)]);
  let id = newSankeyId();
  while (taken.has(id)) {
    id = newSankeyId();
  }
  return id;
}
/* the place of the node of an id: the first that has it; -1 where none has */
export const nodeOf = (doc: Read, id: string | undefined): number =>
  id ? doc.nodes.findIndex(node => node.id === id) : -1;
/* the flows from or to a node, by their places */
export function flowsOf(doc: Read, at: number): number[] {
  const id = doc.nodes[at]?.id;
  if (!id) {
    return [];
  }
  return doc.flows.flatMap((flow, place) => (flow.from === id || flow.to === id ? [place] : []));
}
/* what flows into a node and out of it, over every flow that names it */
export function throughOf(doc: Read, id: string): { inflow: number; outflow: number } {
  let [inflow, outflow] = [0, 0];
  for (const flow of doc.flows) {
    if (flow.to === id) {
      inflow += valueOf(flow);
    }
    if (flow.from === id) {
      outflow += valueOf(flow);
    }
  }
  return { inflow, outflow };
}

/* A new node, of a name where one is given, in a column where one is given (counted from 1), and before the node at
   before where that is given; answers it as the element to mark. */
export function addNode(doc: Doc, name?: string, column?: number, before?: number): string {
  const node: SankeyNode = { id: freeId(doc), name: name?.trim() || newName(doc) };
  if (column !== undefined && Number.isInteger(column) && column > 1) {
    node.column = column;
  }
  if (before !== undefined && doc.nodes[before]) {
    doc.nodes.splice(before, 0, node);
    return `n.${before}`;
  }
  return `n.${doc.nodes.push(node) - 1}`;
}
/* A new node dropped on a point of the plane: in the column nearest to it, which it states where that is not the first,
   and above the first node of that column whose middle is below the point. */
export function addNodeAt(doc: Doc, point: Point, name?: string): string {
  const laid = laidOut(doc);
  const column = columnAt(point.x);
  const below = laid.bars
    .filter(bar => bar.column === column && bar.y + bar.height / 2 > point.y)
    .sort((a, b) => a.y - b.y)[0];
  return addNode(doc, name, column > 0 ? column + 1 : undefined, below?.at);
}

/* Why a flow from one node to another cannot be drawn, by their ids; nothing where it can. */
export function whyNotFlow(doc: Read, from: string, to: string): string | null {
  if (nodeOf(doc, from) < 0 || nodeOf(doc, to) < 0) {
    return 'A flow runs from one node to another.';
  }
  if (from === to) {
    return 'A node does not flow into itself.';
  }
  if (doc.flows.some(flow => flow.from === from && flow.to === to)) {
    return 'These two are already joined by a flow in this direction; change its value instead.';
  }
  return null;
}
/* what flows into a node and has not flowed out again, or 1 where nothing is left over: what a new flow from it carries */
export function remainderOf(doc: Read, id: string): number {
  const { inflow, outflow } = throughOf(doc, id);
  const left = Math.round((inflow - outflow) * 10000) / 10000;
  return left > 0 ? left : 1;
}
/* Draws a flow from one node to another, by their places, carrying what is left over at the first where no value is
   given; answers it, or nothing where it cannot be. */
export function addFlow(doc: Doc, from: number, to: number, value?: number): string {
  const [one, other] = [doc.nodes[from]?.id, doc.nodes[to]?.id];
  if (!one || !other || whyNotFlow(doc, one, other)) {
    return '';
  }
  const flow: SankeyFlow = { id: freeId(doc), from: one, to: other, value: value ?? remainderOf(doc, one) };
  return `f.${doc.flows.push(flow) - 1}`;
}

/* What one step adds to a flow that states none: a tenth of the order of its value, so that a flow of 3.3 steps by
   0.1 and one of 1,302 by 100, the same few presses either way. */
export function defaultStep(value: number | undefined): number {
  const magnitude = Math.abs(value ?? 0);
  if (magnitude < 1) {
    return 0.1;
  }
  const step = Math.pow(10, Math.floor(Math.log10(magnitude)) - 1);
  return step >= 0.1 ? step : 0.1;
}
export const stepOf = (flow: DeepReadonly<SankeyFlow>): number =>
  typeof flow.step === 'number' && flow.step > 0 ? flow.step : defaultStep(flow.value);
/* why a flow's value cannot go down a step */
export const whyNotLess = (doc: Read, at: number): string | null =>
  doc.flows[at] && valueOf(doc.flows[at]) <= 0 ? 'The value is already zero.' : null;
/* adds steps to a flow's value, or takes them, never below zero; answers the flow */
export function stepValue(doc: Doc, at: number, steps: number): string {
  const flow = doc.flows[at];
  if (!flow || !steps) {
    return '';
  }
  const from = valueOf(flow);
  if (from <= 0 && steps < 0) {
    return `f.${at}`;
  }
  flow.value = Math.max(0, Math.round((from + steps * stepOf(flow)) * 10000) / 10000);
  return `f.${at}`;
}

/* Takes several elements away at once: the flows first, then the nodes with every flow from or to them. */
export function removeElements(doc: Doc, elements: readonly string[]): string {
  const places = (what: string): number[] =>
    elements
      .filter(element => element.startsWith(what + '.'))
      .map(element => Number(element.slice(2)))
      .sort((a, b) => b - a);
  const nodes = new Set(places('n').map(at => doc.nodes[at]));
  for (const at of places('f')) {
    doc.flows.splice(at, 1);
  }
  const ids = new Set([...nodes].flatMap(node => (node?.id ? [node.id] : [])));
  doc.nodes = doc.nodes.filter(node => !nodes.has(node));
  doc.flows = doc.flows.filter(flow => !ids.has(flow.from) && !ids.has(flow.to));
  return '';
}
/* what taking a node away asks first: how many flows go with it */
export function removalSaid(doc: Read, at: number): string | undefined {
  const count = flowsOf(doc, at).length;
  return count
    ? `Removing this node also removes the ${count} ${count === 1 ? 'flow' : 'flows'} to or from it.`
    : undefined;
}

/* the places of the nodes of the column a node is drawn in, top to bottom; none where it is not drawn */
export function columnOf(doc: Read, at: number): number[] {
  const laid = laidOut(doc);
  const bar = laid.byNode.get(at);
  return bar ? laid.columns[bar.column] : [];
}
/* Moves a node's entry so that it is before the node at before, or after the last node of its column where before is
   none; answers it where it is then. */
function moveEntry(doc: Doc, at: number, column: readonly number[], before: number | undefined): string {
  const [node] = doc.nodes.splice(at, 1);
  const shifted = (place: number): number => (place > at ? place - 1 : place);
  const last = column.filter(one => one !== at).pop();
  const to =
    before !== undefined ? shifted(before) : last !== undefined ? shifted(last) + 1 : Math.min(at, doc.nodes.length);
  doc.nodes.splice(to, 0, node);
  return `n.${to}`;
}
/* The place a node dragged to a height of the plane takes in its column: directly before the first other node of its
   column whose middle is below the middle of the drop, or after the last. Answers the node where it is then, and where
   that is where it is already, nothing changes. */
export function placeInColumn(doc: Doc, at: number, middle: number): string {
  const laid = laidOut(doc);
  const bar = laid.byNode.get(at);
  if (!bar) {
    return '';
  }
  const column = laid.columns[bar.column];
  const others = column.filter(one => one !== at);
  const before = others.find(one => {
    const other = present(laid.byNode.get(one), 'laid.byNode.get(one)');
    return other.y + other.height / 2 > middle;
  });
  const place = before === undefined ? others.length : others.indexOf(before);
  if (place === column.indexOf(at)) {
    return `n.${at}`;
  }
  return moveEntry(doc, at, column, before);
}
/* why a node cannot move up (-1) or down (1) its column */
export function whyNotAmong(doc: Read, at: number, step: -1 | 1): string | null {
  const column = columnOf(doc, at);
  const place = column.indexOf(at);
  if (place < 0) {
    return 'That is not something this diagram can move.';
  }
  return column[place + step] === undefined ? (step < 0 ? 'It is the first.' : 'It is the last.') : null;
}
/* moves a node up (-1) or down (1) its column, past the node beside it */
export function moveAmong(doc: Doc, at: number, step: -1 | 1): string {
  if (whyNotAmong(doc, at, step)) {
    return `n.${at}`;
  }
  const column = columnOf(doc, at);
  const place = column.indexOf(at);
  const others = column.filter(one => one !== at);
  /* up: before the node above it; down: before the node after the one below it, or after the last */
  return moveEntry(doc, at, column, others[place + step]);
}

/* why the diagram cannot be arranged */
export function whyNotArrange(doc: Read): string | null {
  if (!drawnOf(doc).nodes.length) {
    return 'There is nothing to arrange until this diagram has a node.';
  }
  if (!arrangedOrder(doc)) {
    return 'This diagram is already arranged.';
  }
  return null;
}
/* Arrange diagram: the nodes of each column in the order whose bands cross least, weighed by how thick they are. */
export function arrange(doc: Doc): string {
  const order = arrangedOrder(doc);
  if (order) {
    doc.nodes = order.map(at => doc.nodes[at]);
  }
  return '';
}

/* the factor one Thicker or Thinner applies, and the thinnest and thickest a diagram is drawn */
export const THICKER = 1.25;
export const THINNEST = 0.1;
export const THICKEST = 10;
const drawnThickness = (doc: Read): number =>
  typeof doc.thickness === 'number' && doc.thickness > 0 ? doc.thickness : 1;
/* Why the bands cannot be made thicker or thinner, or nothing where they can. */
export function whyNotThicker(doc: Read, steps: 1 | -1): string | null {
  const now = drawnThickness(doc);
  if (steps > 0 && now >= THICKEST) {
    return 'The bands are already as thick as they go.';
  }
  if (steps < 0 && now <= THINNEST) {
    return 'The bands are already as thin as they go.';
  }
  return null;
}
/* draws every bar and band thicker (1) or thinner (-1) */
export function scaleThickness(doc: Doc, steps: 1 | -1): void {
  if (whyNotThicker(doc, steps)) {
    return;
  }
  const next = Math.round(drawnThickness(doc) * Math.pow(THICKER, steps) * 1000) / 1000;
  const clamped = Math.min(THICKEST, Math.max(THINNEST, next));
  if (clamped === 1) {
    delete doc.thickness;
  } else {
    doc.thickness = clamped;
  }
}

/* the name of a node typed in; an empty name keeps what it was */
export function relabel(doc: Doc, element: string, text: string): void {
  const [what, place] = element.split('.');
  const node = what === 'n' ? doc.nodes[Number(place)] : undefined;
  if (node && text.trim()) {
    node.name = text.trim();
  }
}

/* every element of a diagram, as Select All selects it */
export const elementsOf = (doc: Read): string[] => [
  ...doc.nodes.map((_, at) => `n.${at}`),
  ...doc.flows.map((_, at) => `f.${at}`),
];
/* the id of a node or flow an element names, as a collaboration knows it, and the element of an id */
export function idOfElement(doc: Read, element: string): string | undefined {
  const [what, place] = element.split('.');
  return what === 'n' ? doc.nodes[Number(place)]?.id : what === 'f' ? doc.flows[Number(place)]?.id : undefined;
}
/* The element of the diagram an id is of, a node or a flow, or nothing where there is none. */
export function elementOfId(doc: Read, id: string): string | undefined {
  const node = nodeOf(doc, id);
  if (node >= 0) {
    return `n.${node}`;
  }
  const flow = doc.flows.findIndex(one => one.id === id);
  return flow >= 0 ? `f.${flow}` : undefined;
}

/* What is wrong with a diagram, each at its element and in the order of the document: an error where something is
   not drawn, a warning where it still draws what was meant. */
export interface Finding {
  code: string;
  severity: 'error' | 'warning';
  element: string;
  message: string;
}
const NOT_A_COLOUR = (colour: string): string =>
  `\`${colour}\` is not a colour this diagram knows - one of ${COLOURS.join(', ')}, or #rrggbb; it is drawn as if it stated none.`;
/* The findings of a Sankey diagram: its version, ids that are missing or twice, and flows that lead nowhere. */
export function findingsOf(doc: Read): Finding[] {
  const findings: Finding[] = [];
  const add = (code: string, severity: Finding['severity'], element: string, message: string): void =>
    void findings.push({ code, severity, element, message });
  if (doc.sankey !== VERSION) {
    add(
      'sankey.version',
      'warning',
      '',
      `This document states version ${String(doc.sankey)}; this tool reads version ${VERSION}.`,
    );
  }
  if (doc['flow-color'] !== undefined && !FLOW_COLOURS.includes(doc['flow-color'])) {
    add(
      'sankey.unreadable',
      'warning',
      '',
      `\`flow-color: ${String(doc['flow-color'])}\` is neither \`source\` nor \`target\`; flows take their target's colour.`,
    );
  }
  if (doc.thickness !== undefined && !(typeof doc.thickness === 'number' && doc.thickness > 0)) {
    add(
      'sankey.unreadable',
      'warning',
      '',
      `\`thickness: ${String(doc.thickness)}\` is not a number above zero and was ignored.`,
    );
  }
  const taken = new Set<string>();
  const ided = (id: string, element: string, missing: string, twice: string): boolean => {
    if (!id) {
      add('sankey.missing-id', 'error', element, missing);
      return false;
    }
    if (taken.has(id)) {
      add('sankey.duplicate-id', 'error', element, twice);
      return false;
    }
    taken.add(id);
    return true;
  };
  doc.nodes.forEach((node, at) => {
    const element = `n.${at}`;
    ided(
      node.id,
      element,
      'A node has no id and is not drawn.',
      `The id \`${node.id}\` is used more than once; only its first entry is drawn.`,
    );
    if (!isColour(node.color)) {
      add('sankey.unknown-color', 'warning', element, NOT_A_COLOUR(present(node.color, 'node.color')));
    }
    if (node.column !== undefined && statedColumn(node) === undefined) {
      add(
        'sankey.unreadable',
        'warning',
        element,
        `\`column: ${String(node.column)}\` is not a whole number from 1; the flows place this node.`,
      );
    }
  });
  const ids = new Set(doc.nodes.map(node => node.id).filter(Boolean));
  const laid = laidOut(doc);
  doc.flows.forEach((flow, at) => {
    const element = `f.${at}`;
    for (const end of [flow.from, flow.to]) {
      if (!ids.has(end)) {
        add(
          'sankey.dangling-flow',
          'error',
          element,
          end
            ? `A flow names \`${end}\`, which is not a node here; it is not drawn.`
            : 'A flow is missing an end and is not drawn.',
        );
      }
    }
    if (flow.from && flow.from === flow.to) {
      add('sankey.self-flow', 'error', element, `The flow from \`${flow.from}\` runs to itself and is not drawn.`);
    }
    ided(
      flow.id,
      element,
      'A flow has no id and is not drawn.',
      `The id \`${flow.id}\` is used more than once; only its first entry is drawn.`,
    );
    const said = `The flow from \`${flow.from}\` to \`${flow.to}\``;
    if (flow.value === undefined) {
      add('sankey.missing-value', 'warning', element, `${said} states no value, so it is drawn as a hairline.`);
    } else if (flow.value < 0) {
      add('sankey.negative-value', 'warning', element, `${said} has a negative value; it is drawn as zero.`);
    }
    if (!isColour(flow.color)) {
      add('sankey.unknown-color', 'warning', element, NOT_A_COLOUR(present(flow.color, 'flow.color')));
    }
    const band = laid.byFlow.get(at);
    if (band?.backward) {
      add(
        'sankey.backward-flow',
        'warning',
        element,
        `${said} runs back to a column at or before its own, so it loops round instead of reading left to right.`,
      );
    }
  });
  return findings;
}
