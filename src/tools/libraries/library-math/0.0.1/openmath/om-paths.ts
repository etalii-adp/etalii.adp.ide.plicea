/* The parts of an OpenMath object by their path, and whether two objects are the same. */
import {
  type OMATTR,
  type OMBIND,
  type OMF,
  type OMFOREIGN,
  type OMI,
  type OMR,
  type OMS,
  type OMSTR,
  type OMV,
  type Om,
  mapped,
} from './meaning';
import { nth } from '../../../../../core/platform/present';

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
    yield* walked(nth(children, at), [...path, at]);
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
      return mine.length === theirs.length && mine.every((child, at) => sameOm(child, nth(theirs, at)));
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
