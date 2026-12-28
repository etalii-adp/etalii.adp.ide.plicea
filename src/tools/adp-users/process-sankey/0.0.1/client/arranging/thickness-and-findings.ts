/* How thick the flows are drawn, and what is wrong with a Sankey diagram. */
import { COLOURS, type Doc, FLOW_COLOURS, type Read, VERSION, isColour, nodeOf } from '../operations';
import { arrangedOrder } from './arranged-order';
import { nth, present } from '../../../../../../core/platform/present';
import { laidOut, statedColumn } from './layout';

/* Arrange diagram: the nodes of each column in the order whose bands cross least, weighed by how thick they are. */
export function arrange(doc: Doc): string {
  const order = arrangedOrder(doc);
  if (order) {
    doc.nodes = order.map(at => nth(doc.nodes, at));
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
