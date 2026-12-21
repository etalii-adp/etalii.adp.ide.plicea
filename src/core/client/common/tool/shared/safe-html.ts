/* What a tool shows of HTML somebody else wrote, made so that it runs nothing, loads nothing and reaches nothing of the
   IDE (spec 099, FR-016; the contract web-page-files.md, section 5). The web page shows its sections with it, and the
   Markdown and HTML documents what they hold of HTML (spec 107, FR-003, FR-014).

   A section is built node by node from a closed list of elements and attributes: its HTML is read by the browser's own
   parser into a document that is not shown, in which no script runs and nothing is loaded, and what the list knows of
   it is made anew. An element or an attribute nobody thought of is not shown. No HTML is handed to the browser.

   The style sheet of a page is read by the browser as well, and walked as rules: what loads something is taken out,
   and so is every rule that names the element a section's tree hangs on. What a page says of its root and its body is
   given to that element, as far as text inherits it. */
import { h, type ComponentChild, type ComponentChildren } from 'preact';

const SVG = 'http://www.w3.org/2000/svg';
const HTML = 'http://www.w3.org/1999/xhtml';
const words = (list: string): Set<string> => new Set(list.split(/\s+/).filter(Boolean));

/* the elements that are shown as they are: text, structure, lists, tables and the parts of a form */
const SHOWN = words(`
  a abbr address b bdi bdo blockquote br cite code del dfn em figcaption figure h1 h2 h3 h4 h5 h6 hr i ins kbd mark p
  pre q s samp small span strong sub sup time u var wbr
  article aside details div footer header hgroup main nav section summary
  dd dl dt li menu ol ul
  caption col colgroup table tbody td tfoot th thead tr
  button input label option select textarea`);
/* the elements that are not shown at all, with what is in them */
const NEVER = words(`
  script style iframe frame frameset object embed template noscript link meta base audio video canvas math title head
  applet portal`);
/* a drawing and its shapes, and what of a drawing is not shown at all */
const SHAPES = words('svg g path circle rect line polyline polygon ellipse text tspan');
const NEVER_DRAWN = words('use image foreignObject a script style');

/* the attributes that are taken as they are */
const ATTRIBUTES = words(`
  class id title lang dir role colspan rowspan scope for type value placeholder checked selected disabled alt width
  height`);
/* of a drawing: its geometry and its paint */
const DRAWN = words(`
  class id viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry d points transform dx dy
  fill fill-opacity fill-rule clip-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray
  stroke-dashoffset stroke-miterlimit stroke-opacity opacity text-anchor dominant-baseline font-family font-size
  font-weight`);
/* the attributes that say yes by being there */
const SWITCHES = words('checked selected disabled');

/* what in a value of CSS names something to load */
const LOADS = /url\(|image-set\(|image\(|src\(|element\(|cross-fade\(/i;
/* the properties a style of an element can set: size, margin, padding, how a box is laid out, text and colour */
const STYLED = new RegExp(
  '^(?:' +
    [
      '(?:min-|max-)?(?:width|height)',
      'aspect-ratio',
      'box-sizing',
      '(?:margin|padding)-(?:top|right|bottom|left)',
      'display',
      'flex-(?:direction|wrap|grow|shrink|basis)',
      'order',
      '(?:row|column)-gap',
      '(?:align|justify)-(?:items|content|self)',
      'grid-template-(?:columns|rows|areas)',
      'grid-auto-(?:flow|columns|rows)',
      'grid-(?:row|column)-(?:start|end)',
      'float',
      'clear',
      'vertical-align',
      'text-(?:align|indent|transform|overflow)',
      'text-decoration-(?:line|style|color|thickness)',
      'white-space(?:-collapse)?',
      'text-wrap(?:-mode|-style)?',
      'word-(?:break|spacing)',
      'overflow-wrap',
      'line-height',
      'letter-spacing',
      'font-(?:family|size|weight|style|stretch|variant-caps)',
      'color',
      'background-color',
      'opacity',
      'border-(?:top|right|bottom|left)-(?:width|style|color)',
      'border-(?:top|bottom)-(?:left|right)-radius',
    ].join('|') +
    ')$',
);
/* what a page says of its root or its body that the text of a section inherits */
const INHERITED =
  /^(?:--|font-(?:family|size|weight|style|stretch|variant-caps)$|line-height$|letter-spacing$|word-spacing$|color$|text-align$|text-transform$)/;
/* a picture that is in the page itself */
const PICTURE = /^data:image\/(?:png|jpeg|gif|webp)[;,]/i;

/* the declarations of a style that are of the list and name nothing to load, as the browser read them */
function styleOf(element: Element): string {
  const style = (element as Element & { style?: CSSStyleDeclaration }).style;
  if (!style) {
    return '';
  }
  const kept: string[] = [];
  for (let at = 0; at < style.length; at++) {
    const name = style[at];
    const value = style.getPropertyValue(name);
    if (!STYLED.test(name) || !value || LOADS.test(value) || value.includes('\\')) {
      continue;
    }
    kept.push(`${name}: ${value}${style.getPropertyPriority(name) ? ' !important' : ''}`);
  }
  return kept.join('; ');
}

/* the attributes of an element that are of the list, without a value that names something to load */
function attributesOf(element: Element, drawn: boolean): Record<string, string | boolean> {
  const made: Record<string, string | boolean> = {};
  for (const { name, value } of Array.from(element.attributes)) {
    if (name === 'style') {
      const style = styleOf(element);
      if (style) {
        made.style = style;
      }
    } else if (drawn ? DRAWN.has(name) : ATTRIBUTES.has(name) || /^aria-[a-z]+$/.test(name)) {
      /* what paints a shape is read as CSS, in which a letter can be written as an escape */
      if (LOADS.test(value) || (drawn && value.includes('\\'))) {
        continue;
      }
      made[name] = SWITCHES.has(name) ? true : value;
    }
  }
  return made;
}

/* what is shown of the nodes in an element, in their order; drawn says that they are in a drawing */
const within = (element: Element, drawn: boolean): ComponentChild[] =>
  Array.from(element.childNodes).map(node => shown(node, drawn));

/* what is shown of a node: its text, the element the list knows, what is in an element it does not know, or nothing */
function shown(node: Node, drawn: boolean): ComponentChild {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.nodeValue;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }
  const element = node as Element;
  const name = element.localName;
  if (element.namespaceURI === SVG) {
    if (NEVER_DRAWN.has(name)) {
      return null;
    }
    /* a shape is one inside a drawing, and a drawing starts with svg */
    if (!SHAPES.has(name) || drawn !== (name !== 'svg')) {
      return within(element, drawn);
    }
    return h(name, attributesOf(element, true), ...within(element, true));
  }
  if (element.namespaceURI !== HTML || NEVER.has(name)) {
    return null;
  }
  /* nothing of a page is in a drawing but its shapes */
  if (drawn) {
    return within(element, true);
  }
  if (name === 'img') {
    const source = (element.getAttribute('src') ?? '').trim();
    if (!PICTURE.test(source)) {
      return element.getAttribute('alt') ?? '';
    }
    return h('img', { ...attributesOf(element, false), src: source });
  }
  /* a link is its text, a form is what is in it, and so is every element nobody thought of */
  if (!SHOWN.has(name)) {
    return within(element, false);
  }
  return h(name, attributesOf(element, false), ...within(element, false));
}

/* What is shown of a piece of HTML, as a section of a page or HTML within Markdown. */
export function safeHtml(html: string): ComponentChildren {
  const read = new DOMParser().parseFromString(html, 'text/html');
  return within(read.body, false);
}

/* a declaration block without what loads something; a block that still names something to load, as a shorthand whose
   value waits for a custom property does, is left empty */
function cleaned(style: CSSStyleDeclaration): void {
  const names: string[] = [];
  for (let at = 0; at < style.length; at++) {
    names.push(style[at]);
  }
  for (const name of names) {
    if (LOADS.test(style.getPropertyValue(name))) {
      style.removeProperty(name);
    }
  }
  if (LOADS.test(style.cssText)) {
    style.cssText = '';
  }
}

/* the selectors of a rule that name the root or the body of a page, where nothing of a section's tree is */
const ROOTS = /^(?::root|html|body)$/i;
const namesRoot = (selector: string): boolean => selector.split(',').some(part => ROOTS.test(part.trim()));

/* what a rule of the root or the body gives the element a section's tree hangs on: its custom properties and what text
   inherits */
function inherited(style: CSSStyleDeclaration): string {
  const kept: string[] = [];
  for (let at = 0; at < style.length; at++) {
    const name = style[at];
    const value = style.getPropertyValue(name);
    if (INHERITED.test(name) && value && !LOADS.test(value)) {
      kept.push(`${name}: ${value}${style.getPropertyPriority(name) ? ' !important' : ''}`);
    }
  }
  return kept.join('; ');
}

/* what holds rules: a style sheet, and a rule that has rules in it */
interface Rules {
  readonly cssRules: CSSRuleList;
  deleteRule(index: number): void;
  insertRule(rule: string, index?: number): number;
}

/* The rules of a style sheet, made safe where they are: a rule that is not of the kinds the contract names is taken
   out, and so is one whose selector names :host; a declaration that loads something is taken out of the rest. */
function safe(rules: Rules): void {
  for (let at = rules.cssRules.length - 1; at >= 0; at--) {
    const rule = rules.cssRules[at];
    if (rule instanceof CSSStyleRule) {
      if (/:host/i.test(rule.selectorText)) {
        rules.deleteRule(at);
        continue;
      }
      cleaned(rule.style);
      if (rule.cssRules?.length) {
        safe(rule);
      }
      if (namesRoot(rule.selectorText)) {
        const given = inherited(rule.style);
        if (given) {
          rules.insertRule(`:host { ${given} }`, at);
        }
      }
    } else if (rule instanceof CSSKeyframesRule) {
      for (const frame of Array.from(rule.cssRules)) {
        cleaned((frame as CSSKeyframeRule).style);
      }
    } else if (rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule || rule instanceof CSSLayerBlockRule) {
      safe(rule);
    } else if (!(rule instanceof CSSLayerStatementRule)) {
      /* @import, @font-face, @namespace, and every kind of rule nobody thought of */
      rules.deleteRule(at);
    }
  }
}

/* the style sheet that was made last, by the text it was made of: the sections of a page share one */
let last: { css: string; sheet: CSSStyleSheet } | undefined;

/* The style sheet of a page, for the trees of its sections. Nothing of it is in use while it is made safe, so nothing
   it names is asked for. */
export function safeSheet(css: string): CSSStyleSheet {
  if (last?.css === css) {
    return last.sheet;
  }
  const sheet = new CSSStyleSheet();
  try {
    sheet.replaceSync(css);
    safe(sheet);
  } catch {
    /* a style sheet that cannot be read or walked is none */
    sheet.replaceSync('');
  }
  last = { css, sheet };
  return sheet;
}
