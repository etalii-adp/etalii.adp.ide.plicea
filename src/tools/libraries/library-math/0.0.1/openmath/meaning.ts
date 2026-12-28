/* What a formula means, as OpenMath writes it (etalii.adp spec 122, part A; the OpenMath Standard 2.0, revision 2): a
   tree of objects, each a symbol of a content dictionary (OMS), a variable (OMV), a number (OMI, OMF), a string (OMSTR),
   bytes (OMB), an application (OMA), a binding (OMBIND), an attribution (OMATTR), an error (OME), a reference to another
   object by its id (OMR) or something of another format (OMFOREIGN). Strict Content MathML is the same tree under other
   names, so this is the meaning tree of both math designers.

   Objects are read from the library's XML (xml.ts) and keep where each is written, so that a designer changes a file by
   splices; they are written back as the XML encoding. Every object may carry an id, which references and links name. */
import { type Span, type XmlElement, attributeOf, elementsOf, textOf } from '../xml';
import { leading, nth, present } from '../../../../../core/platform/present';

/* the namespace of OpenMath objects */
export const OPENMATH = 'http://www.openmath.org/OpenMath'; // NOSONAR -- the name of a namespace, which is never opened

interface Written {
  /* the object's id, where it has one */
  readonly id?: string | undefined;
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

const UNREADABLE = (element: XmlElement): Om => ({
  kind: 'OME',
  symbol: oms('moreerrors', 'unexpected'),
  args: [omstr(element.name)],
  span: element.span,
});

/* An element of the XML as an object. */
export function read(element: XmlElement, text: string, faults: OmFault[]): Om {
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
      return read(nth(children, 0), text, faults);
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
      const [head, ...args] = leading(
        children.map(child => read(child, text, faults)),
        1,
      );
      return { kind: 'OMA', head: head, args, ...written };
    }
    case 'OME': {
      if (!need(1, 'a symbol')) {
        return UNREADABLE(element);
      }
      const [first, ...args] = leading(
        children.map(child => read(child, text, faults)),
        1,
      );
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
      const vars = nth(children, 1);
      if (vars.local !== 'OMBVAR') {
        faults.push(faultAt(vars, 'The variables of OMBIND are in OMBVAR.'));
      }
      return {
        kind: 'OMBIND',
        binder: read(nth(children, 0), text, faults),
        vars: elementsOf(vars).map(child => read(child, text, faults)),
        body: read(nth(children, 2), text, faults),
        ...written,
      };
    }
    case 'OMATTR': {
      if (!need(2, 'its attributions and an object')) {
        return UNREADABLE(element);
      }
      const pairs = nth(children, 0);
      if (pairs.local !== 'OMATP') {
        faults.push(faultAt(pairs, 'The attributions of OMATTR are in OMATP.'));
      }
      const inside = elementsOf(pairs);
      const read_pairs: Pair[] = [];
      for (let at = 0; at + 1 < inside.length; at += 2) {
        const key = read(nth(inside, at), text, faults);
        const value = read(nth(inside, at + 1), text, faults);
        if (key.kind !== 'OMS') {
          faults.push(faultAt(nth(inside, at), 'A key of OMATP is a symbol.'));
        } else {
          read_pairs.push({ key, value });
        }
      }
      if (inside.length % 2) {
        faults.push(faultAt(pairs, 'OMATP holds pairs of a key and a value.'));
      }
      return { kind: 'OMATTR', pairs: read_pairs, object: read(nth(children, 1), text, faults), ...written };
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

/** The object with each child replaced by what change makes of it. */
export function mapped(om: Om, change: (child: Om, at: number) => Om): Om {
  switch (om.kind) {
    case 'OMA': {
      const [head, ...args] = leading(
        [om.head, ...om.args].map((child, at) => change(child, at)),
        1,
      );
      return { ...om, head: head, args };
    }
    case 'OMBIND': {
      const all = [om.binder, ...om.vars, om.body].map((child, at) => change(child, at));
      return { ...om, binder: nth(all, 0), vars: all.slice(1, -1), body: present(all.at(-1), 'all.at(-1)') };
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
      const [symbol, ...args] = leading(
        [om.symbol, ...om.args].map((child, at) => change(child, at)),
        1,
      );
      return { ...om, symbol: symbol.kind === 'OMS' ? symbol : om.symbol, args };
    }
    default:
      return om;
  }
}
