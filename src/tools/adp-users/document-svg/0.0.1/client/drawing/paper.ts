/* The drawing itself on the page: the elements that are safe to draw (format/safe.ts), made one by one, in a shadow of
   their own, so that the styles and the ids of a file and those of the page never meet. It says which element is at a
   place, and where an element is, as the browser drew it. */
import type { Box, Matrix } from '../../format/matrix';
import { SVG } from '../../format/read';
import type { SafeNode } from '../../format/safe';

/* the box of an element in its own units, and what takes those to the drawing */
export interface Placed {
  readonly box: Box;
  readonly matrix: Matrix;
}
/* how far from the pointer an element is still what it points at, in pixels: a line is thin */
const REACH = 4;
const AROUND = [
  [0, 0],
  [-REACH, 0],
  [REACH, 0],
  [0, -REACH],
  [0, REACH],
  [-3, -3],
  [3, 3],
  [-3, 3],
  [3, -3],
] as const;

/* Where an SVG drawing is drawn, in a shadow root of its own, with the elements it holds by their keys. */
export class Paper {
  private readonly shadow: ShadowRoot;
  private root: SVGSVGElement | null = null;
  private readonly nodes = new Map<string, SVGGraphicsElement>();
  private readonly keys = new WeakMap<Element, string>();
  private drawn: SafeNode | null = null;
  /* whether something is shown otherwise than it was drawn (show) */
  private changed = false;
  readonly host: HTMLElement;

  constructor(host: HTMLElement) {
    this.host = host;

    this.shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  }
  /** Draws a tree, the part of its plane that shows filling the page. While something of it is dragged, what is shown
      of that stays. */
  draw(tree: SafeNode, view: Box, dragging: boolean): void {
    if (tree === this.drawn && (dragging || !this.changed)) {
      return;
    }
    this.drawn = tree;
    this.changed = false;
    this.nodes.clear();
    const root = this.made(tree) as SVGSVGElement;
    for (const name of ['x', 'y', 'transform']) {
      root.removeAttribute(name);
    }
    root.setAttribute('viewBox', `${view.x} ${view.y} ${view.width} ${view.height}`);
    root.setAttribute('width', '100%');
    root.setAttribute('height', '100%');
    root.setAttribute('preserveAspectRatio', 'none');
    root.style.removeProperty('transform');
    root.style.setProperty('display', 'block', 'important');
    root.style.setProperty('overflow', 'visible', 'important');
    this.root = root;
    this.shadow.replaceChildren(root);
  }
  private made(node: SafeNode): SVGElement {
    const element = document.createElementNS(SVG, node.name);
    for (const [name, value] of Object.entries(node.attributes)) {
      if (name === 'style') {
        element.style.cssText = value;
      } else {
        element.setAttribute(name, value);
      }
    }
    for (const child of node.children) {
      element.append(typeof child === 'string' ? child : this.made(child));
    }
    if (node.key !== undefined) {
      this.nodes.set(node.key, element as SVGGraphicsElement);
      this.keys.set(element, node.key);
    }
    return element;
  }
  /** The keys of what is at a place of the window, from the innermost element out; none where there is nothing. */
  at(x: number, y: number): string[] {
    for (const [dx, dy] of AROUND) {
      const found: string[] = [];
      for (
        let element = this.shadow.elementFromPoint(x + dx, y + dy);
        element && element !== this.root;
        element = element.parentElement
      ) {
        const key = this.keys.get(element);
        if (key !== undefined) {
          found.push(key);
        }
      }
      if (found.length) {
        return found;
      }
    }
    return [];
  }
  /** Where an element is, as the browser drew it; none where it is not drawn. */
  placed(key: string): Placed | undefined {
    const node = this.nodes.get(key);
    const root = this.root?.getScreenCTM();
    const own = node?.getScreenCTM();
    if (!node || !root || !own) {
      return undefined;
    }
    const { x, y, width, height } = node.getBBox();
    const { a, b, c, d, e, f } = root.inverse().multiply(own);
    return width || height ? { box: { x, y, width, height }, matrix: { a, b, c, d, e, f } } : undefined;
  }
  /** Shows an element elsewhere, or as another path, while it is dragged; the next drawing puts it where the file says. */
  show(key: string, set: Readonly<Record<string, string>>): void {
    const node = this.nodes.get(key);
    for (const [name, value] of Object.entries(set)) {
      node?.setAttribute(name, value);
    }
    this.changed = true;
  }
}
