/* What a Rust file declares, read from its text as the outline of an editor lists it before anything is built: its
   module, each struct, enum, union, trait and type, and each public function, with the traits it implements (those of
   its derive among them) and the public fields, variants and functions it has. What an impl block of the same file adds
   to a type is of that type. This is a reading of the text, not of the code that is built: what a macro makes is not in
   it, nor is what another file implements, and a module of tests is left out. */
import {
  baseOf,
  before,
  closed,
  closedAny,
  folderOf,
  lineAt,
  moduleNamed,
  parted,
  pastSpace,
  type SourceDeclaration,
} from '../../../../libraries/library-project-structure/0.0.1/public';
import { blanked } from '../../../../libraries/library-rust/0.0.1/public';
import { leading, nth } from '../../../../../core/platform/present';

/** What the module of a file is called: a mod.rs is of its folder. */
export const moduleName = (file: string): string => {
  const base = baseOf(file);
  return base === 'mod' ? folderOf(file) || base : base;
};

const ITEM =
  /(pub\b(?:\s*\([^)]*\))?\s*)?(?:(?:default|async|unsafe|extern(?:\s+"[^"]*")?|const(?=\s+(?:unsafe|async|extern|fn)\b))\s+)*(struct|enum|union|trait|type|fn|mod|impl|use|const|static)\b\s*(?:r#)?(\w+)?/y;
const PUBLIC = /^pub\b(?:\s*\([^)]*\))?\s*/;

/* a type as it is collected: what an impl block says of it is added after */
interface Collected extends SourceDeclaration {
  readonly bases: string[];
  readonly members: string[];
}

/* the text without the attributes it starts with */
function unattributed(text: string): string {
  let rest = text.trimStart();
  while (/^#!?\s*\[/.test(rest)) {
    rest = rest.slice(closedAny(rest, rest.indexOf('['))).trimStart();
  }
  return rest;
}
/* where what is written at a place ends: after its ; or after its { } */
function endOf(code: string, from: number): number {
  for (let i = from; i < code.length;) {
    if (code[i] === ';') {
      return i + 1;
    }
    if ('([{'.includes(nth(code, i))) {
      const end = closedAny(code, i);
      if (code[i] === '{') {
        return end;
      }
      i = end;
    } else {
      i++;
    }
  }
  return code.length;
}
/* the items of a body, each with its attributes: where each starts, and where it is without them */
function* itemsIn(code: string, from: number, to: number): Generator<{ at: number; end: number; attributes: string }> {
  let at = pastSpace(code, from);
  while (at < to) {
    const bare = at + code.slice(at, to).length - unattributed(code.slice(at, to)).length;
    const end = Math.min(endOf(code, bare), to);
    yield { at: bare, end, attributes: code.slice(at, bare) };
    at = pastSpace(code, Math.max(end, at + 1));
  }
}
/* the public functions, constants and types of an impl block or a trait, whose own are all public */
function functionsIn(code: string, from: number, to: number, all: boolean): string[] {
  const names: string[] = [];
  for (const { at, end } of itemsIn(code, from, to)) {
    const item = code.slice(at, end);
    if (!all && !PUBLIC.test(item)) {
      continue;
    }
    const said = item.replace(PUBLIC, '');
    const named = /^(?:(?:default|async|unsafe|const|extern(?:\s+"[^"]*")?)\s+)*fn\s+(?:r#)?(\w+)/.exec(said);
    const other = /^(?:const|type)\s+(\w+)/.exec(said);
    names.push(...(named ? [`${named[1]}()`] : other ? [nth(other, 1)] : []));
  }
  return names;
}
const spaced = (text: string): string => text.replace(/\s+/g, ' ').trim();
/* the name of a trait or a type without where it is and what it is given: std::fmt::Display is Display */
const lastName = (path: string): string =>
  before(spaced(path).replace(/^(?:&(?:'\w+ )?(?:mut )?|dyn |\?|!)+/, ''), '<')
    .split('::')
    .at(-1)
    ?.trim() ?? '';
/* the bounds of a trait without the lifetimes among them */
const boundsOf = (text: string): string[] => parted(text, '+').filter(one => !one.startsWith("'"));

interface Reading {
  readonly text: string;
  readonly code: string;
  readonly types: Collected[];
  readonly reached: string[];
  readonly modules: string[];
}
/* the head of an item: from after its name and its type parameters to its body, its fields or its ; */
function headOf(code: string, from: number): { given: string; at: number } {
  const open = pastSpace(code, from);
  const at = code[open] === '<' ? closed(code, open, '<', '>') : from;
  return { given: at > from ? spaced(code.slice(open, at)) : '', at };
}
function declaredIn(reading: Reading, from: number, to: number, around: readonly string[]): void {
  const { text, code, types, reached, modules } = reading;
  const impls: Array<{ of: string; trait?: string; from: number; to: number }> = [];
  for (const { at, end, attributes } of itemsIn(code, from, to)) {
    if (/#\s*\[\s*cfg\s*\(\s*test\s*\)/.test(attributes)) {
      continue;
    }
    ITEM.lastIndex = at;
    const found = ITEM.exec(code);
    if (!found) {
      continue;
    }
    const [whole, shown = '', word, name = ''] = found;
    const past = at + whole.length;
    const isPublic = !!shown;
    if (word === 'use') {
      if (isPublic && !around.length) {
        reached.push(...usedBy(code.slice(past - name.length, end)));
      }
      continue;
    }
    if (word === 'impl') {
      /* impl<T> Trait for Type { … }, or impl Type { … } */
      const { at: headAt } = headOf(code, past - name.length);
      const open = code.indexOf('{', headAt);
      const [first, of] = leading(before(spaced(code.slice(headAt, open)), ' where ').split(/ for (?!<)/), 1);
      impls.push({ of: lastName(of ?? first), ...(of ? { trait: first } : {}), from: open + 1, to: end - 1 });
      continue;
    }
    if (!name) {
      continue;
    }
    if (isPublic && !around.length) {
      reached.push(word === 'fn' ? `${name}()` : name);
    }
    if (word === 'mod') {
      const open = pastSpace(code, past);
      if (code[open] === '{') {
        declaredIn(reading, open + 1, end - 1, [...around, name]);
      } else if (!around.length) {
        modules.push(name);
      }
      continue;
    }
    if (word === 'const' || word === 'static' || (word === 'fn' && !isPublic)) {
      continue;
    }
    const { given, at: headAt } = headOf(code, past);
    const derived = [...attributes.matchAll(/#\s*\[\s*derive\s*\(([^)]*)\)/g)].flatMap(one =>
      parted(nth(one, 1)).map(lastName),
    );
    const one: Collected = {
      fullName: [...around, name].join('::'),
      namespace: around.join('::'),
      name: name + given,
      form: word === 'fn' ? 'function' : (word as 'struct' | 'enum' | 'union' | 'trait' | 'type'),
      modifiers: isPublic ? [spaced(shown).replace(/ ?\( ?/, '(')] : [],
      bases: [],
      members: [],
      line: lineAt(text, past - name.length),
    };
    types.push(one);
    const start = pastSpace(code, headAt);
    if (word === 'fn') {
      one.members.push(
        ...parted(code.slice(start + 1, closedAny(code, start) - 1)).flatMap(
          each => /^(?:mut\s+)?(\w+)\s*:/.exec(unattributed(each))?.[1] ?? [],
        ),
      );
    } else if (word === 'type') {
      one.bases.push(spaced(code.slice(start, end)).replace(/^= ?|;$/g, ''));
    } else if (word === 'trait') {
      const open = code.indexOf('{', start);
      const bounds = before(spaced(code.slice(start, open)), 'where ');
      one.bases.push(...(bounds.startsWith(':') ? boundsOf(bounds.slice(1)) : []));
      one.members.push(...functionsIn(code, open + 1, end - 1, true));
    } else {
      one.bases.push(...derived);
      const open = code[start] === '(' ? start : code.indexOf('{', start);
      /* the fields of a struct or the variants of an enum; a unit struct has neither */
      if (open >= 0 && open < end) {
        for (const part of parted(code.slice(open + 1, closedAny(code, open) - 1))) {
          const field = unattributed(part);
          const named =
            word === 'enum' ? /^\w+/.exec(field)?.[0] : /^(?:r#)?(\w+)\s*:/.exec(field.replace(PUBLIC, ''))?.[1];
          if (named && (word === 'enum' || PUBLIC.test(field))) {
            one.members.push(named);
          }
        }
      }
    }
  }
  for (const impl of impls) {
    const of = types.find(one => one.fullName === [...around, impl.of].join('::') && one.form !== 'function');
    if (!of) {
      continue;
    }
    const added = impl.trait
      ? { to: of.bases, names: [impl.trait] }
      : { to: of.members, names: functionsIn(code, impl.from, impl.to, false) };
    /* a trait a type implements is told before those it derives */
    const fresh = added.names.filter(name => !added.to.includes(name));
    if (impl.trait) {
      of.bases.unshift(...fresh);
    } else {
      of.members.push(...fresh);
    }
  }
}
/* the names a pub use makes public: use a::{b, c as d}; is b and d */
function usedBy(path: string): string[] {
  const said = spaced(path).replace(/;$/, '').trim();
  const open = said.indexOf('{');
  if (open >= 0) {
    return parted(said.slice(open + 1, said.lastIndexOf('}'))).flatMap(usedBy);
  }
  const last = said.split(' as ').at(-1)?.split('::').at(-1)?.trim();
  return last === '*' ? [`* of ${said.split('::').at(-2) ?? ''}`] : last && last !== 'self' ? [last] : [];
}

/** The module, types and public functions of a file, in the order they are written. */
export function typesInSource(text: string, file: string): SourceDeclaration[] {
  const code = blanked(text);
  const reading: Reading = { text, code, types: [], reached: [], modules: [] };
  declaredIn(reading, 0, code.length, []);
  const from = [...code.matchAll(/^use\s+(?:crate|super|self)::([a-z]\w*)/gm)].map(one => nth(one, 1));
  return [...moduleNamed(moduleName(file), [...reading.modules, ...from], reading.reached), ...reading.types];
}
