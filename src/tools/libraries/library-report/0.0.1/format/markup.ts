/* An XML text that is changed step by step, each step a splice: elements found by their path under another, added in the
   order the schema of a format asks for, given a text or an attribute, or taken away. After each step the text is read
   again, so that a step sees what the one before it did. */
import {
  applied,
  attributeOf,
  elementsOf,
  escaped,
  indentOf,
  indentStepOf,
  lineEndOf,
  lineSpanOf,
  readXml,
  textOf,
  type XmlDocument,
  type XmlElement,
} from '../../../library-xml/0.0.1/public';

/** The first child of an element with a name, its prefix aside. */
export const childOf = (element: XmlElement | undefined, name: string): XmlElement | undefined =>
  element && elementsOf(element).find(one => one.local === name);
/** The children of an element with a name. */
export const childrenOf = (element: XmlElement | undefined, name: string): XmlElement[] =>
  element ? elementsOf(element).filter(one => one.local === name) : [];
/** The element at a path of names under another, as Page/Style. */
export const under = (element: XmlElement | undefined, path: string): XmlElement | undefined =>
  path.split('/').reduce<XmlElement | undefined>((at, name) => childOf(at, name), element);
/** The text at a path under an element, without the white space around it; undefined where there is no such element. */
export function saidAt(element: XmlElement | undefined, path: string): string | undefined {
  const found = under(element, path);
  return found && textOf(found).trim();
}
/** Every element within another, itself first. */
export const allOf = (element: XmlElement): XmlElement[] => [element, ...elementsOf(element).flatMap(allOf)];

/* where the part of markup that begins somewhere ends: a CDATA section, a tag, or the text up to the next of them */
function partEnd(markup: string, at: number): number {
  const until = (found: number, long: number): number => (found < 0 ? markup.length : found + long);
  if (markup.startsWith('<![CDATA[', at)) {
    return until(markup.indexOf(']]>', at), 3);
  }
  if (markup.startsWith('<!--', at)) {
    return until(markup.indexOf('-->', at), 3);
  }
  if (markup[at] !== '<') {
    return until(markup.indexOf('<', at), 0);
  }
  let quote = '';
  for (let to = at; to < markup.length; to++) {
    const char = markup[to] ?? '';
    if (quote) {
      quote = char === quote ? '' : quote;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '>') {
      return to + 1;
    }
  }
  return markup.length;
}
/* the lines of markup, each with whether it begins within a text: such a line is what a person wrote and not moved */
function linesOf(markup: string): Array<{ readonly line: string; readonly isText: boolean }> {
  const within = new Set<number>();
  let at = 0;
  for (let from = 0; from < markup.length;) {
    const to = partEnd(markup, from);
    const part = markup.slice(from, to);
    from = to;
    const isText = part.startsWith('<![CDATA[') || (!part.startsWith('<') && Boolean(part.trim()));
    for (const char of part) {
      if (char === '\n') {
        at++;
        if (isText) {
          within.add(at);
        }
      }
    }
  }
  return markup.split('\n').map((line, number) => ({ line, isText: within.has(number) }));
}
/** Markup without the line ends around it, each line as far in as given but those within a text. */
export function indented(markup: string, indent: string): string {
  return linesOf(markup.trimEnd().replace(/^[^\S\n]*\n/, ''))
    .map(({ line, isText }) => (line.trim() && !isText ? indent + line : line))
    .join('\n');
}
/** An element as markup, with its attributes and what is in it: texts and elements, each element on a line of its own. */
export function tag(
  name: string,
  attributes: Readonly<Record<string, string | number | undefined>>,
  ...content: ReadonlyArray<string | false | undefined>
): string {
  const said = Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => ` ${key}="${escaped(String(value))}"`)
    .join('');
  const inside = content.filter(one => one !== undefined && one !== false && one !== '');
  if (!inside.length) {
    return `<${name}${said}/>`;
  }
  return inside.every(one => !(one as string).startsWith('<') || (one as string).startsWith('<![CDATA['))
    ? `<${name}${said}>${inside.join('')}</${name}>`
    : `<${name}${said}>\n${inside.map(one => indented(one as string, '  ')).join('\n')}\n</${name}>`;
}
/** An element that holds a text. */
export const said = (
  name: string,
  text: string,
  attributes: Readonly<Record<string, string | undefined>> = {},
): string => (text === '' ? tag(name, attributes) : tag(name, attributes, escaped(text)));

/* which element a step is about: found anew in the text as it is then */
export type Find = (root: XmlElement) => XmlElement | undefined;
/* the order the schema wants the children of an element in, by its name; an element it does not name goes last */
export type Orders = Readonly<Record<string, readonly string[]>>;

/** The text of an XML file that is changed by splices, each of which is made of what the text says at that moment. */
export class Markup {
  #document: XmlDocument;
  readonly #orders: Orders;
  constructor(text: string, orders: Orders = {}) {
    this.#document = readXml(text);
    this.#orders = orders;
  }
  get text(): string {
    return this.#document.text;
  }
  get root(): XmlElement {
    const { root, fault } = this.#document;
    if (!root || fault) {
      throw new Error(
        `The file is not well-formed XML: ${fault?.message ?? 'it holds nothing'} Correct it in its text first.`,
      );
    }
    return root;
  }
  /* puts a text in the place of a part of this one */
  splice(start: number, end: number, text: string): void {
    this.#document = readXml(applied(this.text, [{ start, end, text }]));
  }
  find(find: Find, what = 'What is changed'): XmlElement {
    const found = find(this.root);
    if (!found) {
      throw new Error(`${what} is not in the report any more.`);
    }
    return found;
  }
  #orderOf(element: XmlElement): readonly string[] {
    return this.#orders[element.local] ?? [];
  }
  /* writes markup as a child of an element: before another of its children, or where the order of its name asks for it
     and else last */
  insert(find: Find, markup: string, before?: Find): void {
    const parent = this.find(find);
    const { text } = this;
    const end = lineEndOf(text);
    const name = /^\s*<(?:[\w.-]+:)?([\w.-]+)/.exec(markup)?.[1] ?? '';
    const order = this.#orderOf(parent);
    const place = order.indexOf(name);
    const next =
      before?.(this.root) ?? (place < 0 ? undefined : elementsOf(parent).find(one => order.indexOf(one.local) > place));
    const own = indentOf(text, parent.span.start);
    const step = indentStepOf(text);
    const block = (indent: string): string => indented(markup, indent).split('\n').join(end);
    if (next) {
      const indent = indentOf(text, next.span.start);
      const alone = lineSpanOf(text, next.span);
      this.splice(alone.start, alone.start, alone.start === next.span.start ? block('') : block(indent) + end);
      return;
    }
    if (!parent.close) {
      /* one that closes itself is opened */
      const open = text.slice(parent.tag.start, parent.tag.end).replace(/\/>$/, '').trimEnd() + '>';
      this.splice(parent.span.start, parent.span.end, `${open}${end}${block(own + step)}${end}${own}</${parent.name}>`);
      return;
    }
    const last = elementsOf(parent).at(-1);
    const indent =
      last && lineSpanOf(text, last.span).start !== last.span.start ? indentOf(text, last.span.start) : own + step;
    const start = text.lastIndexOf('\n', parent.close.start - 1) + 1;
    if (/^[ \t]*$/.test(text.slice(start, parent.close.start)) && start > parent.tag.end - 1) {
      this.splice(start, start, block(indent) + end);
    } else {
      this.splice(parent.close.start, parent.close.start, `${end}${block(indent)}${end}${own}`);
    }
  }
  /* takes an element away, with the lines it stands alone on */
  remove(find: Find): void {
    const found = find(this.root);
    if (found) {
      const { start, end } = lineSpanOf(this.text, found.span);
      this.splice(start, end, '');
    }
  }
  /* puts markup in the place of an element */
  replace(find: Find, markup: string): void {
    const found = this.find(find);
    const indent = indentOf(this.text, found.span.start);
    this.splice(
      found.span.start,
      found.span.end,
      indented(markup, indent).trimStart().split('\n').join(lineEndOf(this.text)),
    );
  }
  /* the element at a path under another, made where it is not there; prefix is what the names are written with */
  reach(find: Find, path: string): Find {
    let at = find;
    for (const name of path.split('/').filter(Boolean)) {
      const from = at;
      if (!childOf(this.find(from), name)) {
        const prefix = /^(.*:)/.exec(this.find(from).name)?.[1] ?? '';
        this.insert(from, `<${prefix}${name}/>`);
      }
      at = root => childOf(from(root), name);
    }
    return at;
  }
  /* sets the text at a path under an element, which is made where it is not there; null takes the last of it away */
  setText(find: Find, path: string, value: string | null, cdata = false): void {
    if (value === null) {
      this.remove(root => under(find(root), path));
      return;
    }
    const at = this.reach(find, path);
    const element = this.find(at);
    const written = cdata ? cdataOf(value) : escaped(value);
    if (element.close) {
      this.splice(element.tag.end, element.close.start, written);
    } else if (value) {
      const open = this.text.slice(element.tag.start, element.tag.end).replace(/\/>$/, '').trimEnd() + '>';
      this.splice(element.span.start, element.span.end, `${open}${written}</${element.name}>`);
    }
  }
  /* sets an attribute of an element; null takes it away */
  setAttribute(find: Find, name: string, value: string | null): void {
    const element = this.find(find);
    const found = element.attributes.find(one => one.name === name);
    if (value === null) {
      if (found) {
        const before = this.text.slice(element.tag.start, found.span.start).trimEnd().length;
        this.splice(element.tag.start + before, found.span.end, '');
      }
    } else if (found) {
      this.splice(found.valueSpan.start, found.valueSpan.end, escaped(value));
    } else {
      const after = element.attributes.at(-1)?.span.end ?? element.tag.start + 1 + element.name.length;
      this.splice(after, after, ` ${name}="${escaped(value)}"`);
    }
  }
}
/** A text in a CDATA section, in several where it holds the end of one. */
export const cdataOf = (text: string): string => `<![CDATA[${text.replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`;
/** The markup of an element as it is written, its further lines as far out as its first. */
export function markupOf(text: string, element: XmlElement): string {
  const indent = indentOf(text, element.span.start);
  return linesOf(text.slice(element.span.start, element.span.end).replace(/\r\n/g, '\n'))
    .map(({ line, isText }, at) => (at && !isText && line.startsWith(indent) ? line.slice(indent.length) : line))
    .join('\n');
}
export { attributeOf };
/** A name as a regular expression finds it. */
export const escapedName = (name: string): string => name.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
