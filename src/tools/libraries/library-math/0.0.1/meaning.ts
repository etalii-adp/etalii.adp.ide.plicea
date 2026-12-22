/* What a formula means, as OpenMath writes it (etalii.adp spec 122, part A; the OpenMath Standard 2.0, revision 2): a
   tree of objects, each a symbol of a content dictionary (OMS), a variable (OMV), a number (OMI, OMF), a string (OMSTR),
   bytes (OMB), an application (OMA), a binding (OMBIND), an attribution (OMATTR), an error (OME), a reference to another
   object by its id (OMR) or something of another format (OMFOREIGN). Strict Content MathML is the same tree under other
   names, so this is the meaning tree of both math designers.

   Objects are read from the library's XML (xml.ts) and keep where each is written, so that a designer changes a file by
   splices; they are written back as the XML encoding. Every object may carry an id, which references and links name. */
import { attributeOf, elementsOf, escaped, readXml, textOf, type Span, type XmlElement, type XmlFault } from './xml';
import { present } from '../../../../core/platform/present';

/* the namespace of OpenMath objects */
export const OPENMATH = 'http://www.openmath.org/OpenMath';

interface Written {
  /* the object's id, where it has one */
  readonly id?: string;
  /* where its element is written in the text it was read from */
  readonly span?: Span;
}
export interface OMS extends Written {
  readonly kind: 'OMS';
  readonly cd: string;
  readonly name: string;
  readonly cdbase?: string;
}
export interface OMV extends Written {
  readonly kind: 'OMV';
  readonly name: string;
}
/* an integer as written: decimal digits with an optional minus, or x and hexadecimal digits */
export interface OMI extends Written {
  readonly kind: 'OMI';
  readonly text: string;
}
/* a floating-point number, as a decimal or as the hexadecimal of its 64 bits */
export interface OMF extends Written {
  readonly kind: 'OMF';
  readonly dec?: string;
  readonly hex?: string;
}
export interface OMSTR extends Written {
  readonly kind: 'OMSTR';
  readonly text: string;
}
/* bytes, as their base64 */
export interface OMB extends Written {
  readonly kind: 'OMB';
  readonly text: string;
}
export interface OMA extends Written {
  readonly kind: 'OMA';
  readonly head: Om;
  readonly args: readonly Om[];
}
export interface OMBIND extends Written {
  readonly kind: 'OMBIND';
  readonly binder: Om;
  /* each a variable, or a variable with attributions */
  readonly vars: readonly Om[];
  readonly body: Om;
}
export interface Pair {
  readonly key: OMS;
  readonly value: Om;
}
export interface OMATTR extends Written {
  readonly kind: 'OMATTR';
  readonly pairs: readonly Pair[];
  readonly object: Om;
}
export interface OME extends Written {
  readonly kind: 'OME';
  readonly symbol: OMS;
  readonly args: readonly Om[];
}
export interface OMR extends Written {
  readonly kind: 'OMR';
  readonly href: string;
}
export interface OMFOREIGN extends Written {
  readonly kind: 'OMFOREIGN';
  readonly encoding?: string;
  /* what it holds, as written */
  readonly xml: string;
}
export type Om = OMS | OMV | OMI | OMF | OMSTR | OMB | OMA | OMBIND | OMATTR | OME | OMR | OMFOREIGN;
export type OmKind = Om['kind'];

/* ------------------------------------------------------------------------------------------------- making */

export const oms = (cd: string, name: string): OMS => ({ kind: 'OMS', cd, name });
export const omv = (name: string): OMV => ({ kind: 'OMV', name });
export const omi = (value: number | bigint | string): OMI => ({ kind: 'OMI', text: String(value) });
export const omf = (value: number | string): OMF => ({ kind: 'OMF', dec: String(value) });
export const omstr = (text: string): OMSTR => ({ kind: 'OMSTR', text });
export const oma = (head: Om, ...args: Om[]): OMA => ({ kind: 'OMA', head, args });
export const ombind = (binder: Om, vars: readonly Om[], body: Om): OMBIND => ({ kind: 'OMBIND', binder, vars, body });
export const omattr = (pairs: readonly Pair[], object: Om): OMATTR => ({ kind: 'OMATTR', pairs, object });
export const ome = (symbol: OMS, ...args: Om[]): OME => ({ kind: 'OME', symbol, args });
export const omr = (href: string): OMR => ({ kind: 'OMR', href });
/** The object with an id, or without one where it is undefined. */
export function withId<T extends Om>(om: T, id: string | undefined): T {
  const { id: _old, ...rest } = om;
  return (id === undefined ? rest : { ...rest, id }) as T;
}
/** The object without where it was written, all the way down, as an object made anew is. */
export function unwritten<T extends Om>(om: T): T {
  const { span: _span, ...rest } = om;
  return mapped(rest as T, child => unwritten(child)) as T;
}

/* ------------------------------------------------------------------------------------------------- reading */

export interface OmFault {
  readonly message: string;
  readonly line: number;
  readonly column: number;
}
export interface OmRead {
  readonly om?: Om;
  readonly faults: readonly OmFault[];
}

const faultAt = (element: XmlElement, message: string): OmFault => ({
  message,
  line: element.line,
  column: element.column,
});

/** An object read from its element, with what is wrong with it; what cannot be read becomes an error object of the
    content dictionary moreerrors, so that the rest is still read. */
export function omOf(element: XmlElement, text: string): OmRead {
  const faults: OmFault[] = [];
  const om = read(element, text, faults);
  return { om, faults };
}

const UNREADABLE = (element: XmlElement): Om => ({
  kind: 'OME',
  symbol: oms('moreerrors', 'unexpected'),
  args: [omstr(element.name)],
  span: element.span,
});

function read(element: XmlElement, text: string, faults: OmFault[]): Om {
  const written: Written = {
    span: element.span,
    ...(attributeOf(element, 'id') !== undefined
      ? { id: present(attributeOf(element, 'id'), "attributeOf(element, 'id')") }
      : {}),
  };
  const children = elementsOf(element);
  const need = (count: number, what: string): boolean => {
    if (children.length >= count) {
      return true;
    }
    faults.push(faultAt(element, `${element.local} needs ${what}.`));
    return false;
  };
  const cdbase = attributeOf(element, 'cdbase');
  switch (element.local) {
    case 'OMOBJ': {
      if (!need(1, 'an object')) {
        return UNREADABLE(element);
      }
      return read(children[0], text, faults);
    }
    case 'OMS': {
      const cd = attributeOf(element, 'cd');
      const name = attributeOf(element, 'name');
      if (cd === undefined || name === undefined) {
        faults.push(faultAt(element, 'OMS needs a cd and a name.'));
      }
      return { kind: 'OMS', cd: cd ?? '', name: name ?? '', ...(cdbase !== undefined ? { cdbase } : {}), ...written };
    }
    case 'OMV': {
      const name = attributeOf(element, 'name');
      if (name === undefined) {
        faults.push(faultAt(element, 'OMV needs a name.'));
      }
      return { kind: 'OMV', name: name ?? '', ...written };
    }
    case 'OMI': {
      const value = textOf(element).trim();
      if (!/^(-?\d+|-?x[0-9A-Fa-f]+)$/.test(value)) {
        faults.push(faultAt(element, `"${value}" is no integer.`));
      }
      return { kind: 'OMI', text: value, ...written };
    }
    case 'OMF': {
      const dec = attributeOf(element, 'dec');
      const hex = attributeOf(element, 'hex');
      if (dec === undefined && hex === undefined) {
        faults.push(faultAt(element, 'OMF needs dec or hex.'));
      }
      return { kind: 'OMF', ...(dec !== undefined ? { dec } : {}), ...(hex !== undefined ? { hex } : {}), ...written };
    }
    case 'OMSTR':
      return { kind: 'OMSTR', text: textOf(element), ...written };
    case 'OMB':
      return { kind: 'OMB', text: textOf(element).trim(), ...written };
    case 'OMR': {
      const href = attributeOf(element, 'href');
      if (href === undefined) {
        faults.push(faultAt(element, 'OMR needs an href.'));
      }
      return { kind: 'OMR', href: href ?? '', ...written };
    }
    case 'OMA': {
      if (!need(1, 'a head')) {
        return UNREADABLE(element);
      }
      const [head, ...args] = children.map(child => read(child, text, faults));
      return { kind: 'OMA', head: head, args, ...written };
    }
    case 'OME': {
      if (!need(1, 'a symbol')) {
        return UNREADABLE(element);
      }
      const [first, ...args] = children.map(child => read(child, text, faults));
      if (first.kind !== 'OMS') {
        faults.push(faultAt(element, 'OME starts with a symbol.'));
      }
      const symbol = first.kind === 'OMS' ? first : oms('moreerrors', 'unexpected');
      return { kind: 'OME', symbol, args, ...written };
    }
    case 'OMBIND': {
      if (!need(3, 'a binder, its variables and a body')) {
        return UNREADABLE(element);
      }
      const vars = children[1];
      if (vars.local !== 'OMBVAR') {
        faults.push(faultAt(vars, 'The variables of OMBIND are in OMBVAR.'));
      }
      return {
        kind: 'OMBIND',
        binder: read(children[0], text, faults),
        vars: elementsOf(vars).map(child => read(child, text, faults)),
        body: read(children[2], text, faults),
        ...written,
      };
    }
    case 'OMATTR': {
      if (!need(2, 'its attributions and an object')) {
        return UNREADABLE(element);
      }
      const pairs = children[0];
      if (pairs.local !== 'OMATP') {
        faults.push(faultAt(pairs, 'The attributions of OMATTR are in OMATP.'));
      }
      const inside = elementsOf(pairs);
      const read_pairs: Pair[] = [];
      for (let at = 0; at + 1 < inside.length; at += 2) {
        const key = read(inside[at], text, faults);
        const value = read(inside[at + 1], text, faults);
        if (key.kind !== 'OMS') {
          faults.push(faultAt(inside[at], 'A key of OMATP is a symbol.'));
        } else {
          read_pairs.push({ key, value });
        }
      }
      if (inside.length % 2) {
        faults.push(faultAt(pairs, 'OMATP holds pairs of a key and a value.'));
      }
      return { kind: 'OMATTR', pairs: read_pairs, object: read(children[1], text, faults), ...written };
    }
    case 'OMFOREIGN': {
      const encoding = attributeOf(element, 'encoding');
      const inner = element.close ? text.slice(element.tag.end, element.close.start) : '';
      return { kind: 'OMFOREIGN', ...(encoding !== undefined ? { encoding } : {}), xml: inner, ...written };
    }
    default:
      faults.push(faultAt(element, `${element.name} is no OpenMath object.`));
      return UNREADABLE(element);
  }
}

export interface OmObjectRead {
  /* the OMOBJ element, and the object in it */
  readonly element: XmlElement;
  readonly om: Om;
}
export interface OmTextRead {
  readonly objects: readonly OmObjectRead[];
  readonly faults: readonly OmFault[];
  /* where the text is no XML */
  readonly fault?: XmlFault;
}

/** The OpenMath objects of a text: an OMOBJ, an element holding OMOBJ elements, or a stream of OMOBJ elements one after
    another (as some systems write them), each with where it is written. */
export function readOpenMath(text: string): OmTextRead {
  let document = readXml(text);
  let shift = 0;
  if (document.fault && document.root?.local === 'OMOBJ') {
    /* a stream: read again inside an element of its own, and take the places back */
    const declaration = /^\s*<\?xml[^>]*\?>/.exec(text)?.[0] ?? '';
    const opening = '<stream>';
    const again = readXml(declaration + opening + text.slice(declaration.length) + '</stream>');
    if (!again.fault && again.root) {
      shift = opening.length;
      document = again;
    }
  }
  if (document.fault || !document.root) {
    return { objects: [], faults: [], fault: document.fault };
  }
  const back = (element: XmlElement): XmlElement => (shift ? shifted(element, shift) : element);
  const original = shift ? text : document.text;
  const roots =
    document.root.local === 'OMOBJ' ? [document.root] : elementsOf(document.root).filter(one => one.local === 'OMOBJ');
  const faults: OmFault[] = [];
  const objects = roots.map(root => {
    const element = back(root);
    const readOne = omOf(element, original);
    faults.push(...readOne.faults);
    return { element, om: present(readOne.om, 'readOne.om') };
  });
  if (!roots.length) {
    faults.push({ message: 'The text holds no OpenMath object.', line: 1, column: 1 });
  }
  return { objects, faults };
}

const shiftedSpan = (span: Span, by: number): Span => ({ start: span.start - by, end: span.end - by });
function shifted(element: XmlElement, by: number): XmlElement {
  return {
    ...element,
    span: shiftedSpan(element.span, by),
    tag: shiftedSpan(element.tag, by),
    ...(element.close ? { close: shiftedSpan(element.close, by) } : {}),
    attributes: element.attributes.map(one => ({
      ...one,
      span: shiftedSpan(one.span, by),
      valueSpan: shiftedSpan(one.valueSpan, by),
    })),
    children: element.children.map(child =>
      child.kind === 'text' ? { ...child, span: shiftedSpan(child.span, by) } : shifted(child, by),
    ),
  };
}

/* ------------------------------------------------------------------------------------------------- writing */

export interface Layout {
  /* the indentation of the object's own line, and one step more */
  readonly indent: string;
  readonly step: string;
  readonly eol: string;
}
const ONE_LINE: Layout = { indent: '', step: '', eol: '' };
const DOCUMENT: Layout = { indent: '', step: '  ', eol: '\n' };

const idOf = (om: Om): string => (om.id !== undefined ? ` id="${escaped(om.id)}"` : '');
const attributes = (pairs: ReadonlyArray<readonly [string, string | undefined]>): string =>
  pairs.flatMap(([name, value]) => (value === undefined ? [] : [` ${name}="${escaped(value)}"`])).join('');

/** An object written as the XML encoding: leaves on one line, compound objects one child to a line, indented as the
    layout says; without a layout, all on one line. */
export function omXml(om: Om, layout: Layout = ONE_LINE): string {
  const { indent, step, eol } = layout;
  const deeper: Layout = { indent: indent + step, step, eol };
  const block = (tag: string, open: string, parts: readonly string[]): string =>
    `<${tag}${open}>` + parts.map(part => eol + indent + step + part).join('') + eol + indent + `</${tag}>`;
  switch (om.kind) {
    case 'OMS':
      return `<OMS${attributes([
        ['cdbase', om.cdbase],
        ['cd', om.cd],
        ['name', om.name],
      ])}${idOf(om)}/>`;
    case 'OMV':
      return `<OMV name="${escaped(om.name)}"${idOf(om)}/>`;
    case 'OMI':
      return `<OMI${idOf(om)}>${escaped(om.text)}</OMI>`;
    case 'OMF':
      return `<OMF${attributes([
        ['dec', om.dec],
        ['hex', om.hex],
      ])}${idOf(om)}/>`;
    case 'OMSTR':
      return `<OMSTR${idOf(om)}>${escaped(om.text)}</OMSTR>`;
    case 'OMB':
      return `<OMB${idOf(om)}>${om.text}</OMB>`;
    case 'OMR':
      return `<OMR href="${escaped(om.href)}"${idOf(om)}/>`;
    case 'OMFOREIGN':
      return `<OMFOREIGN${attributes([['encoding', om.encoding]])}${idOf(om)}>${om.xml}</OMFOREIGN>`;
    case 'OMA':
      return block(
        'OMA',
        idOf(om),
        [om.head, ...om.args].map(child => omXml(child, deeper)),
      );
    case 'OME':
      return block(
        'OME',
        idOf(om),
        [om.symbol, ...om.args].map(child => omXml(child, deeper)),
      );
    case 'OMBIND': {
      const varLayout = { ...deeper, indent: deeper.indent + step };
      const vars =
        `<OMBVAR>` +
        om.vars.map(one => eol + varLayout.indent + omXml(one, varLayout)).join('') +
        eol +
        deeper.indent +
        `</OMBVAR>`;
      return block('OMBIND', idOf(om), [omXml(om.binder, deeper), vars, omXml(om.body, deeper)]);
    }
    case 'OMATTR': {
      const pairLayout = { ...deeper, indent: deeper.indent + step };
      const pairs = om.pairs.flatMap(pair => [omXml(pair.key, pairLayout), omXml(pair.value, pairLayout)]);
      const atp =
        `<OMATP>` + pairs.map(part => eol + pairLayout.indent + part).join('') + eol + deeper.indent + `</OMATP>`;
      return block('OMATTR', idOf(om), [atp, omXml(om.object, deeper)]);
    }
  }
}

/** An object as a whole OpenMath XML document of its own. */
export const omDocument = (om: Om, layout = DOCUMENT): string =>
  `<?xml version="1.0" encoding="UTF-8"?>${layout.eol}<OMOBJ xmlns="${OPENMATH}" version="2.0">` +
  `${layout.eol}${layout.step}${omXml(om, { ...layout, indent: layout.step })}${layout.eol}</OMOBJ>${layout.eol}`;

/* ------------------------------------------------------------------------------------------------- walking */

/** The objects an object holds, in the order they are written: an application's head and arguments, a binding's binder,
    variables and body, an attribution's values and object, an error's symbol and arguments. */
export function childrenOf(om: Om): readonly Om[] {
  switch (om.kind) {
    case 'OMA':
      return [om.head, ...om.args];
    case 'OMBIND':
      return [om.binder, ...om.vars, om.body];
    case 'OMATTR':
      return [...om.pairs.flatMap(pair => [pair.key, pair.value]), om.object];
    case 'OME':
      return [om.symbol, ...om.args];
    default:
      return [];
  }
}

/** The object with each child replaced by what change makes of it. */
export function mapped(om: Om, change: (child: Om, at: number) => Om): Om {
  switch (om.kind) {
    case 'OMA': {
      const [head, ...args] = [om.head, ...om.args].map((child, at) => change(child, at));
      return { ...om, head: head, args };
    }
    case 'OMBIND': {
      const all = [om.binder, ...om.vars, om.body].map((child, at) => change(child, at));
      return { ...om, binder: all[0], vars: all.slice(1, -1), body: present(all.at(-1), 'all.at(-1)') };
    }
    case 'OMATTR': {
      let at = 0;
      const pairs = om.pairs.map(pair => {
        const key = change(pair.key, at++);
        const value = change(pair.value, at++);
        return { key: key.kind === 'OMS' ? key : pair.key, value };
      });
      return { ...om, pairs, object: change(om.object, at) };
    }
    case 'OME': {
      const [symbol, ...args] = [om.symbol, ...om.args].map((child, at) => change(child, at));
      return { ...om, symbol: symbol.kind === 'OMS' ? symbol : om.symbol, args };
    }
    default:
      return om;
  }
}

/* where an object is inside another: the index of each child taken on the way down */
export type OmPath = readonly number[];

/** The object at a path, if there is one. */
export function omAt(om: Om, path: OmPath): Om | undefined {
  let now: Om | undefined = om;
  for (const at of path) {
    now = now ? childrenOf(now)[at] : undefined;
  }
  return now;
}
/** The object with the object at a path replaced. */
export function withOmAt(om: Om, path: OmPath, make: (old: Om) => Om): Om {
  if (!path.length) {
    return make(om);
  }
  const [first, ...rest] = path;
  return mapped(om, (child, at) => (at === first ? withOmAt(child, rest, make) : child));
}

/** Every object within an object, itself first, with its path. */
export function* walked(om: Om, path: OmPath = []): Generator<{ om: Om; path: OmPath }> {
  yield { om, path };
  const children = childrenOf(om);
  for (let at = 0; at < children.length; at++) {
    yield* walked(children[at], [...path, at]);
  }
}

/** The path of the object with an id, if there is one. */
export function pathOfId(om: Om, id: string): OmPath | undefined {
  for (const found of walked(om)) {
    if (found.om.id === id) {
      return found.path;
    }
  }
  return undefined;
}

/** Whether two objects are the same, ids included and where they were written left out. */
export function sameOm(one: Om, other: Om): boolean {
  if (one.kind !== other.kind || one.id !== other.id) {
    return false;
  }
  switch (one.kind) {
    case 'OMS':
      return one.cd === (other as OMS).cd && one.name === (other as OMS).name && one.cdbase === (other as OMS).cdbase;
    case 'OMV':
      return one.name === (other as OMV).name;
    case 'OMI':
      return one.text === (other as OMI).text;
    case 'OMF':
      return one.dec === (other as OMF).dec && one.hex === (other as OMF).hex;
    case 'OMSTR':
    case 'OMB':
      return one.text === (other as OMSTR).text;
    case 'OMR':
      return one.href === (other as OMR).href;
    case 'OMFOREIGN':
      return one.xml === (other as OMFOREIGN).xml && one.encoding === (other as OMFOREIGN).encoding;
    default: {
      const mine = childrenOf(one);
      const theirs = childrenOf(other);
      if (one.kind === 'OMBIND' && one.vars.length !== (other as OMBIND).vars.length) {
        return false;
      }
      if (one.kind === 'OMATTR' && one.pairs.length !== (other as OMATTR).pairs.length) {
        return false;
      }
      return mine.length === theirs.length && mine.every((child, at) => sameOm(child, theirs[at]));
    }
  }
}

/** Whether an object is the symbol cd.name. */
export const isSymbol = (om: Om | undefined, cd: string, name: string): om is OMS =>
  om?.kind === 'OMS' && om.cd === cd && om.name === name;

/** The symbol an application, binding or error is headed by, if it is a symbol. */
export function headOf(om: Om): OMS | undefined {
  if (om.kind === 'OMA') {
    return om.head.kind === 'OMS' ? om.head : undefined;
  }
  if (om.kind === 'OMBIND') {
    return om.binder.kind === 'OMS' ? om.binder : undefined;
  }
  if (om.kind === 'OME') {
    return om.symbol;
  }
  return undefined;
}

/** The variable a bound variable is, through the attributions it may carry. */
export function boundName(om: Om): string | undefined {
  if (om.kind === 'OMV') {
    return om.name;
  }
  if (om.kind === 'OMATTR') {
    return boundName(om.object);
  }
  return undefined;
}

/** The value of an attribution by its key, and the object attributed, through nested attributions. */
export function attributionOf(om: Om, cd: string, name: string): Om | undefined {
  if (om.kind !== 'OMATTR') {
    return undefined;
  }
  return (
    om.pairs.find(pair => pair.key.cd === cd && pair.key.name === name)?.value ?? attributionOf(om.object, cd, name)
  );
}
/** What an object is under every attribution around it. */
export const bare = (om: Om): Om => (om.kind === 'OMATTR' ? bare(om.object) : om);

/** Every id given within an object, with how often. */
export function idsOf(om: Om): Map<string, number> {
  const found = new Map<string, number>();
  for (const { om: one } of walked(om)) {
    if (one.id !== undefined) {
      found.set(one.id, (found.get(one.id) ?? 0) + 1);
    }
  }
  return found;
}

/** The id a reference names: what follows # in its href. */
export const referenced = (href: string): string => href.replace(/^.*#/, '');
