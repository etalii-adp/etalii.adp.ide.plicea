/* Changes of an XML text that the .NET tools make, each as splices of the text it is about (library-xml), so that
   everything else of a .slnx or a .csproj stays byte for byte as Visual Studio, Rider or a person wrote it: an attribute
   set or taken away, the text of an element set, an element added at the end of another with the indentation and the
   line ending of the file, and an element taken away with its line. */
import {
  applied,
  attributeOf,
  elementsOf,
  escaped,
  indentOf,
  indentStepOf,
  lineEndOf,
  lineSpanOf,
  type Splice,
  type XmlElement,
} from '../../library-xml/0.0.1/public';
import { present } from '../../../../core/platform/present';

/** The text with an attribute of an element set to a value: in the place of its value where it is written, else
    added after its last attribute. */
export function withAttribute(text: string, element: XmlElement, name: string, value: string): string {
  const there = element.attributes.find(one => one.name === name);
  if (there) {
    return applied(text, [{ ...there.valueSpan, text: escaped(value) }]);
  }
  /* after its last attribute, else after its name */
  const at = element.attributes.at(-1)?.span.end ?? element.tag.start + 1 + element.name.length;
  return applied(text, [{ start: at, end: at, text: ` ${name}="${escaped(value)}"` }]);
}

/** The text without an attribute of an element, with the white space before it. */
export function withoutAttribute(text: string, element: XmlElement, name: string): string {
  const there = element.attributes.find(one => one.name === name);
  if (!there) {
    return text;
  }
  let start = there.span.start;
  while (start > element.tag.start && /\s/.test(present(text[start - 1], 'text[start - 1]'))) {
    start--;
  }
  return applied(text, [{ start, end: there.span.end, text: '' }]);
}

/** The text with the text of an element set, in the place of what it held; a self-closing element is opened. */
export function withText(text: string, element: XmlElement, value: string): string {
  if (!element.close) {
    const tag = text.slice(element.tag.start, element.tag.end).replace(/(?<!\s)\s*\/>$/, '>');
    return applied(text, [{ ...element.span, text: `${tag}${escaped(value)}</${element.name}>` }]);
  }
  return applied(text, [{ start: element.tag.end, end: element.close.start, text: escaped(value) }]);
}

/** The text without an element, with its lines where it stands alone on them. */
export const withoutElement = (text: string, element: XmlElement): string =>
  applied(text, [{ ...lineSpanOf(text, element.span), text: '' }]);

/** The splice that adds markup as the last child of an element, on a line of its own, indented one step more than
    the element is. A self-closing element is opened for it. */
export function addingTo(text: string, parent: XmlElement, markup: string): Splice {
  const end = lineEndOf(text);
  const indent = indentOf(text, parent.tag.start);
  const inner = indent + indentStepOf(text);
  const lines = stepped(markup, indentStepOf(text)).map((line, at) => (at ? inner + line : line));
  const child = lines.join(end);
  if (!parent.close) {
    const tag = text.slice(parent.tag.start, parent.tag.end).replace(/(?<!\s)\s*\/>$/, '>');
    return { ...parent.span, text: `${tag}${end}${inner}${child}${end}${indent}</${parent.name}>` };
  }
  const lineStart = text.lastIndexOf('\n', parent.close.start - 1) + 1;
  /* an end tag on a line of its own takes the new child on the line above it */
  if (/^[ \t]*$/.test(text.slice(lineStart, parent.close.start))) {
    return { start: lineStart, end: lineStart, text: `${inner}${child}${end}` };
  }
  return { start: parent.close.start, end: parent.close.start, text: `${end}${inner}${child}${end}${indent}` };
}

/** The text with markup added as the last child of an element. */
export const withChild = (text: string, parent: XmlElement, markup: string): string =>
  applied(text, [addingTo(text, parent, markup)]);

type Attributes = Readonly<Record<string, string | undefined>>;
/* attributes as they stand in a tag, in the order given; those with no value are left out */
const attributesSaid = (attributes: Attributes): string =>
  Object.entries(attributes)
    .filter((entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== '')
    .map(([key, value]) => ` ${key}="${escaped(value)}"`)
    .join('');
/** A start tag that closes itself, with its attributes. */
export const emptyTag = (name: string, attributes: Attributes): string => `<${name}${attributesSaid(attributes)} />`;
/** An element with its attributes that holds one other, on a line of its own. */
export const tagAround = (name: string, attributes: Attributes, markup: string): string =>
  `<${name}${attributesSaid(attributes)}>\n  ${markup}\n</${name}>`;

/** The lines of markup written with two spaces a step, each step as one of the text's. */
export const stepped = (markup: string, step: string): string[] =>
  markup.split('\n').map(line => line.replace(/^(?: {2})+/, spaces => step.repeat(spaces.length / 2)));

/** The text with an item of a kind (a PackageReference, a PackageVersion) added to an MSBuild file, by its root: to the
    first ItemGroup that holds one of them and has no condition, else to a new one at the end. */
export function withItem(text: string, root: XmlElement, kind: string, markup: string): string {
  const group = elementsOf(root).find(
    one =>
      one.local === 'ItemGroup' && !attributeOf(one, 'Condition') && elementsOf(one).some(item => item.local === kind),
  );
  return group ? withChild(text, group, markup) : withChild(text, root, `<ItemGroup>\n  ${markup}\n</ItemGroup>`);
}
/** The text without an item of an MSBuild file, and without its ItemGroup where that held nothing else. */
export function withoutItem(text: string, root: XmlElement, item: XmlElement): string {
  const group = elementsOf(root).find(one => one.local === 'ItemGroup' && elementsOf(one).includes(item));
  return withoutElement(text, group && elementsOf(group).length === 1 ? group : item);
}
