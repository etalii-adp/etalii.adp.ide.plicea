/* Small DOM helpers every script uses. What is drawn comes from a template file (.tsx) as Preact components; draw, el
   and raise are the ways it reaches the page. */
import { Component, Fragment, h, options, render, type ComponentChild, type ComponentChildren } from 'preact';
import 'preact/hooks';
import { knownAs } from '../../platform/fields';

/* oxlint-disable typescript/no-unnecessary-type-parameters -- as querySelector<E> of lib.dom: the caller names the
   element a selector it wrote finds */
/* the one element a selector names; a page that lacks it is a mistake in the page, and the error says which selector */
export const $ = <T extends Element = HTMLElement>(selector: string, within: ParentNode = document): T => {
  const found = within.querySelector<T>(selector);
  if (!found) {
    throw new Error(`No element matches ${selector}`);
  }
  return found;
};
/* the same, for an element that is not always there */
export const $maybe = <T extends Element = HTMLElement>(selector: string, within: ParentNode = document): T | null =>
  within.querySelector<T>(selector);
export const $$ = <T extends Element = HTMLElement>(selector: string, within: ParentNode = document): T[] => [
  ...within.querySelectorAll<T>(selector),
];
/* the element an event happened in or under, by selector */
export const hit = <T extends Element = HTMLElement>(event: Event, selector: string): T | null =>
  event.target instanceof Element ? event.target.closest<T>(selector) : null;
/* oxlint-enable typescript/no-unnecessary-type-parameters */

/* The field somebody is typing in: it was typed in since it got the focus, and what was typed was not handed over
   yet. */
type Field = HTMLInputElement | HTMLTextAreaElement;
let typing: Field | null = null;
const typedIn = (event: Event): void => {
  const target = event.target;
  typing =
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && !/^(checkbox|radio|range|file|color)$/.test(target.type))
      ? target
      : null;
};
const typedNoMore = (): void => {
  typing = null;
};
/* Follows which field somebody is typing in, so that a drawing leaves it as it is; a page asks for it as it starts
   (startPage in page.ts). */
export function followTyping(): void {
  document.addEventListener('input', typedIn, true);
  document.addEventListener('change', typedNoMore, true);
  document.addEventListener('focusout', typedNoMore, true);
}

/* What is told that something on the page failed while it was drawn: the page lists it in the Problems (failed.ts).
   Until a page says where, nothing is told. */
let toldOf: (error: unknown) => void = () => undefined;
export const tellDrawFailures = (tell: (error: unknown) => void): void => {
  toldOf = tell;
};
/* how often what one element holds may fail within a second before it is left empty until it is drawn again */
const TRIES = 3;
/* A guard around everything draw puts in an element. Without one, an error thrown while a part of it draws itself
   again (a map that measured its room, a tile that came) leaves Preact without the elements it drew last: the next
   drawing adds new ones beside them, and every error leaves one more copy on the page, as a map view showed three maps
   side by side (2026-12-19). The guard hears the error instead, says it in the Problems, and draws the whole of it
   afresh, the old elements taken away; what fails again and again within a second is left empty until it is drawn
   again from outside. */
class Guarded extends Component<{ children?: ComponentChildren }, { round: number; failing: boolean }> {
  override state = { round: 0, failing: false };
  private failures: number[] = [];
  override componentDidCatch(error: unknown): void {
    const now = Date.now();
    this.failures = [...this.failures.filter(at => now - at < 1000), now];
    const failing = this.failures.length > TRIES;
    this.setState(({ round }) => ({ round: round + 1, failing }));
    queueMicrotask(() => {
      toldOf(error);
    });
  }
  override componentDidUpdate(previous: { children?: ComponentChildren }): void {
    /* drawn again from outside, what was left empty is tried again */
    if (this.state.failing && previous.children !== this.props.children) {
      this.setState({ failing: false });
    }
  }
  override render(): ComponentChild {
    return this.state.failing ? null : h(Fragment, { key: this.state.round }, this.props.children);
  }
}

/* Draws what an element holds. Drawn again, only what differs from the last time changes on the page: an element that
   is still there keeps its focus and where it was scrolled to. A field somebody is typing in keeps what was typed as
   well, and the place in it, whatever the page has for it by now: what was typed is taken or dropped when the field is
   left, and not while it is drawn again around the one who types. */
/* whether something is being drawn now, and what each element was asked to hold meanwhile */
let drawing = false;
const owed = new Map<Element, ComponentChild>();
const drawOwed = (): void => {
  const [first] = owed;
  if (first) {
    owed.delete(first[0]);
    draw(...first);
  }
};
/* Draws what an element holds, as drawNow says. Nothing is drawn while something is being drawn: what an element is
   asked to hold meanwhile, as when a view that is being drawn tells the window that something changed and the window
   draws the document again at once, is drawn right after, the last of it. Drawn inside its own drawing, Preact loses
   the elements it made last and makes them again beside them: the whole view of a scene was on the page twice that
   way. */
export const draw = (target: Element, what: ComponentChild): void => {
  if (drawing) {
    owed.delete(target);
    owed.set(target, what);
    queueMicrotask(drawOwed);
    return;
  }
  drawing = true;
  try {
    drawNow(target, what);
  } finally {
    drawing = false;
  }
  drawOwed();
};
/* A component that draws itself again is in its drawing too, and that is where it happened: Preact's hooks run the
   effects a component still owes at the start of its next drawing, through the option Preact names `__r` in what it
   publishes (hooks.mjs sets it), so an effect that asks the window to draw is asked inside that drawing. The option is
   wrapped once, after the hooks set theirs, and what is asked meanwhile is drawn in a microtask. */
type BeforeDrawing = (vnode: unknown) => void;
const preact = options as Record<string, BeforeDrawing | undefined>;
const owedEffects = preact['__r'];
preact['__r'] = vnode => {
  const was = drawing;
  drawing = true;
  try {
    owedEffects?.(vnode);
  } finally {
    drawing = was;
  }
};
const drawNow = (target: Element, what: ComponentChild): void => {
  const field = typing && target.contains(typing) ? typing : null;
  const held = field && {
    value: field.value,
    from: field.selectionStart,
    to: field.selectionEnd,
    way: field.selectionDirection,
  };
  /* nothing to draw takes what was drawn away entirely, the guard with it */
  render(what === null || what === undefined ? null : h(Guarded, null, what), target);
  if (!field || !held || document.activeElement !== field || field.value === held.value) {
    return;
  }
  field.value = held.value;
  if (held.from !== null) {
    field.setSelectionRange(held.from, held.to, held.way ?? undefined);
  }
};

/* The element a component stands for, made but not yet on the page. It is drawn once: the page puts it where it
   belongs, and nothing draws it again. */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- as querySelector<E> of lib.dom: the caller names the element it drew
export const elementOf = <T extends Element = HTMLElement>(what: ComponentChild): T => {
  const made = document.createDocumentFragment();
  render(what, made);
  return made.firstElementChild as T;
};

/* What draws a popup: Preact draws into it as into an element, and what it draws lands at the end of the page, beside
   what is there. */
interface Layer {
  nodeType: 1;
  namespaceURI: string | null;
  ownerDocument: Document;
  firstChild: null;
  childNodes: Node[];
  insertBefore: (node: Node, before: Node | null) => Node;
}
const layers = new WeakMap<Element, Layer>();
const layer = (): Layer => ({
  nodeType: 1,
  namespaceURI: document.body.namespaceURI,
  ownerDocument: document,
  firstChild: null,
  childNodes: [],
  insertBefore: (node, before) => document.body.insertBefore(node, before),
});

/* Puts a popup, a component with one element, at the end of the page and gives its element. The component may draw
   itself again while it is there. */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- as querySelector<E> of lib.dom: the caller names the element it drew
export const raise = <T extends Element = HTMLElement>(what: ComponentChild): T => {
  const into = layer();
  render(what, knownAs(into));
  const made = document.body.lastElementChild as T;
  layers.set(made, into);
  return made;
};
/* draws a popup again, in place */
export const redraw = (popup: Element, what: ComponentChild): void => {
  const into = layers.get(popup);
  if (into) {
    render(what, knownAs(into));
  }
};
/* takes a popup, or any element, off the page */
export const drop = (popup: Element | null | undefined): void => {
  if (!popup) {
    return;
  }
  const into = layers.get(popup);
  if (into) {
    layers.delete(popup);
    render(null, knownAs(into));
  }
  popup.remove();
};

export { escapeHtml } from '../../storage/text';
export const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
