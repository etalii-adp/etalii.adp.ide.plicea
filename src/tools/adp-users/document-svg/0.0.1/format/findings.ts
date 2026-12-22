/* What is wrong in an SVG file, in words a person can act on, each on the line it is written in and with the element it
   is about: what no program can read as errors (XML that is not well-formed, a root that is no svg, a path or a size
   that cannot be read), and what draws otherwise than meant, or not here, as warnings (an id used twice, a reference to
   nothing, a script, a picture from elsewhere). */
import { placeOf } from '../../../../libraries/library-xml/0.0.1/public';
import { attribute, hrefOf, SVG, type SvgDocument, type SvgNode } from './read';
import { numbersOf, readTransform } from './matrix';
import { readPath } from './path';
import { isHeldPicture, isSafeValue } from './safe';
import { lengthOf } from './style';
import { referredIn } from './write';
import { textOf } from '../../../../libraries/library-xml/0.0.1/public';

export interface SvgFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
  /* the key of the element it is about, where that is on the drawing */
  readonly element?: string;
}

/* the sizes that are never less than nothing */
const SIZES: Readonly<Record<string, readonly string[]>> = {
  svg: ['width', 'height'],
  rect: ['width', 'height', 'rx', 'ry'],
  image: ['width', 'height'],
  circle: ['r'],
  ellipse: ['rx', 'ry'],
};
const NOT_HERE: Readonly<Record<string, string>> = {
  script: 'A script is kept in the file, but never run here.',
  foreignObject: 'Foreign content (foreignObject) is kept in the file, but not shown here.',
  animate: 'An animation is kept in the file, but the drawing stands still here.',
  animateTransform: 'An animation is kept in the file, but the drawing stands still here.',
  animateMotion: 'An animation is kept in the file, but the drawing stands still here.',
  set: 'An animation is kept in the file, but the drawing stands still here.',
};
/* no more of one kind than a person reads */
const MOST = 50;

type Say = (node: SvgNode, severity: SvgFinding['severity'], message: string, name?: string) => void;

function shapeFindings(node: SvgNode, say: Say): void {
  for (const name of SIZES[node.local] ?? []) {
    const size = lengthOf(attribute(node, name));
    if (size !== undefined && size < 0) {
      say(node, 'error', `The ${name} of a ${node.local} is never less than 0; this one is not drawn.`, name);
    }
  }
  const transform = attribute(node, 'transform');
  if (transform !== undefined && !readTransform(transform)) {
    say(node, 'error', `The transform "${short(transform)}" cannot be read, so it does nothing.`, 'transform');
  }
  if (node.local === 'path') {
    const d = attribute(node, 'd') ?? '';
    const { at } = readPath(d);
    if (at !== undefined) {
      const near = d.slice(at).trim();
      say(
        node,
        'error',
        near
          ? `The path cannot be read from "${short(near)}" on, so it is drawn up to there.`
          : 'The path stops in the middle of a command, so it is drawn up to there.',
        'd',
      );
    }
  }
  if (node.local === 'polygon' || node.local === 'polyline') {
    const points = numbersOf(attribute(node, 'points') ?? '');
    if (!points || points.length % 2) {
      say(
        node,
        'error',
        `The points of a ${node.local} are pairs of numbers; these cannot be read to their end.`,
        'points',
      );
    }
  }
  const view = attribute(node, 'viewBox');
  if (view !== undefined) {
    const box = numbersOf(view);
    if (box?.length !== 4 || !((box[2] ?? 0) > 0) || !((box[3] ?? 0) > 0)) {
      say(node, 'error', 'A viewBox is four numbers: left, top, a width and a height, both more than 0.', 'viewBox');
    }
  }
}
const short = (text: string): string => (text.length > 40 ? `${text.slice(0, 40)}…` : text);

/* what a node refers to that is not there, or that is elsewhere and not fetched here */
function referenceFindings(document: SvgDocument, node: SvgNode, say: Say): void {
  for (const { name, value } of node.element.attributes) {
    if (/^on[a-z]/i.test(name)) {
      say(node, 'warning', `What an event starts (${name}) is kept in the file, but never run here.`, name);
      continue;
    }
    for (const id of referredIn(name, value)) {
      if (!document.byId.has(id)) {
        say(node, 'warning', `Nothing in the file has the id "${short(id)}" that ${name} refers to.`, name);
      }
    }
    if (name === 'style' && !isSafeValue(value)) {
      say(node, 'warning', 'The style refers to something outside the file, which is not fetched here.', name);
    }
  }
  const address = hrefOf(node);
  if (address === undefined || address.startsWith('#') || node.local === 'a') {
    return;
  }
  if (node.local === 'image' && !isHeldPicture(address)) {
    say(
      node,
      'warning',
      `The picture ${short(address)} is not in the file itself, so it is not shown here. Put it in the file as a data address to show it.`,
    );
  } else if (node.local === 'use') {
    say(node, 'warning', `A copy of ${short(address)}, which is another file, is not shown here.`);
  }
}

/** What is wrong in a file, in the order it is written. */
export function findingsOf(document: SvgDocument): SvgFinding[] {
  const { fault, root } = document;
  if (fault) {
    return [{ severity: 'error', message: `The file is no well-formed XML: ${fault.message}`, ...place(fault) }];
  }
  if (!root) {
    return [];
  }
  if (root.local !== 'svg') {
    const { line, column } = root.element;
    return [
      {
        severity: 'error',
        message: `The file starts with a ${root.local}, and an SVG starts with an svg.`,
        line,
        column,
      },
    ];
  }
  const found: SvgFinding[] = [];
  const times = new Map<string, number>();
  const say: Say = (node, severity, message, name) => {
    const said = times.get(message) ?? 0;
    times.set(message, said + 1);
    if (said >= MOST) {
      return;
    }
    const at = name === undefined ? undefined : node.element.attributes.find(one => one.name === name);
    const where = at ? placeOf(document.text, at.span.start) : node.element;
    let shown: SvgNode | undefined = node;
    while (shown && !shown.drawn) {
      shown = shown.parent;
    }
    found.push({
      severity,
      message,
      ...place(where),
      ...(shown?.parent ? { element: shown.key } : {}),
    });
  };
  if (root.element.namespace !== SVG) {
    say(root, 'error', `The svg does not say that it is one (xmlns="${SVG}"), so other programs do not draw the file.`);
  }
  for (const node of document.byKey.values()) {
    if (node.id !== undefined && document.byId.get(node.id) !== node) {
      say(
        node,
        'warning',
        `Another element has the id "${short(node.id)}" already, so what refers to it finds that one.`,
        'id',
      );
    }
    const not = NOT_HERE[node.local];
    if (not) {
      say(node, 'warning', not);
    }
    if (node.local === 'style' && /@import|url\(\s*["']?(?!["']?#)/i.test(textOf(node.element))) {
      say(node, 'warning', 'The style sheet refers to something outside the file, which is not fetched here.');
    }
    shapeFindings(node, say);
    referenceFindings(document, node, say);
  }
  return found;
}
const place = ({ line, column }: { line: number; column: number }): { line: number; column: number } => ({
  line,
  column,
});
