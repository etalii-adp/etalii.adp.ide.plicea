/* What a TypeScript or JavaScript file declares, read from its text as the outline of an editor lists it before anything
   is built: each module (a file that exports something), class, interface, type and enum, and each function that is
   exported, with what it extends or implements and the members others reach. What a type alias says is its members where
   it is written as a type literal, a list of texts or a list of names. This is a reading of the text, not of what the
   compiler makes of it: a type that is worked out from others has the name it is given and no members. */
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
import { nth } from '../../../../../core/platform/present';

/* the place after a text or a template that starts at a place, whatever a template holds between ${ and } */
function pastText(text: string, at: number): number {
  const quote = text[at];
  let i = at + 1;
  while (i < text.length && text[i] !== quote) {
    if (quote !== '`' && text[i] === '\n') {
      return i;
    }
    if (quote === '`' && text.startsWith('${', i)) {
      i = pastHole(text, i + 2);
    } else {
      i += text[i] === '\\' ? 2 : 1;
    }
  }
  return i + 1;
}
/* the place after the } that ends what a template holds */
function pastHole(text: string, from: number): number {
  let depth = 1;
  let i = from;
  while (i < text.length && depth) {
    if (`"'\``.includes(nth(text, i))) {
      i = pastText(text, i);
      continue;
    }
    depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    i++;
  }
  return i;
}
/* the place after a regular expression that starts at a place; the place itself where a / divides */
function pastPattern(text: string, at: number, code: string): number {
  const last = code.slice(-60).trimEnd();
  if (last && !/[(,=:[!&|?{};+\-*%~^<>]$|\b(?:return|typeof|case|in|of|do|else)$/.test(last)) {
    return at;
  }
  let set = false;
  for (let i = at + 1; i < text.length && text[i] !== '\n'; i++) {
    if (text[i] === '\\') {
      i++;
    } else if (text[i] === '[') {
      set = true;
    } else if (text[i] === ']') {
      set = false;
    } else if (text[i] === '/' && !set) {
      return i + 1;
    }
  }
  return at;
}
/* the text with its comments, texts and patterns replaced by spaces of their length, so that places stay; a text keeps
   its quotes */
export function blanked(text: string): string {
  let code = '';
  for (let at = 0; at < text.length;) {
    let past = at;
    if (text.startsWith('//', at)) {
      const end = text.indexOf('\n', at);
      past = end < 0 ? text.length : end;
    } else if (text.startsWith('/*', at)) {
      const end = text.indexOf('*/', at + 2);
      past = end < 0 ? text.length : end + 2;
    } else if (`"'\``.includes(nth(text, at))) {
      past = Math.min(pastText(text, at), text.length);
    } else if (text[at] === '/') {
      past = pastPattern(text, at, code);
    }
    if (past === at) {
      code += text[at++];
      continue;
    }
    const gone = text.slice(at, past).replace(/[^\n]/g, ' ');
    code += `"'\``.includes(nth(text, at)) && gone.length > 1 ? text[at] + gone.slice(2) + text[at] : gone;
    at = past;
  }
  return code;
}

/* Where what is written at a place ends: at the ; after it, or at the end of a line on which it can end, as the language
   ends it where no ; is written. What is in a bracket belongs to it. In a type literal a comma ends a member too. */
function endOf(code: string, from: number, commas = false): number {
  let angles = 0;
  let i = from;
  while (i < code.length) {
    const char = nth(code, i);
    if ('([{'.includes(char)) {
      i = closedAny(code, i);
      continue;
    }
    if (commas) {
      angles += char === '<' ? 1 : char === '>' && code[i - 1] !== '=' ? -1 : 0;
    }
    if (char === ';' || (commas && char === ',' && angles <= 0)) {
      return i;
    }
    if (char === '\n' && !goesOn(code, from, i)) {
      return i;
    }
    i++;
  }
  return i;
}
/* whether what is written goes on over the end of a line */
function goesOn(code: string, from: number, at: number): boolean {
  const last = code.slice(Math.max(from, at - 60), at).trimEnd();
  const next = code.slice(pastSpace(code, at)).slice(0, 12);
  return (
    !last ||
    /(?:=>|[=,|&+\-*<?:(.]|\b(?:extends|implements|keyof|typeof))$/.test(last) ||
    /^(?:[|&.?:=,{)]|extends\b|implements\b)/.test(next)
  );
}

/* the name of a parameter: none for one that is taken apart */
const parameterName = (text: string): string[] => {
  const name = /^(?:(?:public|private|protected|readonly|override)\s+)*(?:\.\.\.)?([\w$]+)/.exec(text)?.[1];
  return name && name !== 'this' ? [name] : [];
};
/* The members of a class, an interface or a type literal that others reach, in the order they are written. */
function membersIn(body: string, isClass: boolean): string[] {
  const members: string[] = [];
  let at = pastSpace(body, 0);
  while (at < body.length) {
    const end = Math.max(endOf(body, at, !isClass), at + 1);
    members.push(...memberOf(body.slice(at, end), isClass));
    at = pastSpace(body, body[end] === ';' || body[end] === ',' ? end + 1 : end);
  }
  return [...new Set(members)];
}
function memberOf(text: string, isClass: boolean): string[] {
  let rest = text;
  /* the decorators before it, each with what it is given */
  for (let found = /^@[\w$.]+/.exec(rest); found; found = /^@[\w$.]+/.exec(rest)) {
    const after = pastSpace(rest, found[0].length);
    rest = rest.slice(pastSpace(rest, rest[after] === '(' ? closedAny(rest, after) : after));
  }
  const words =
    /^(?:(?:public|private|protected|static|abstract|override|readonly|declare|async|accessor|get|set)\s+(?=[\w$#["'*]))*/.exec(
      rest,
    );
  const modifiers = words?.[0] ?? '';
  const named = /^\*?\s*([\w$]+)\s*[?!]?\s*/.exec(rest.slice(modifiers.length));
  if (!named || /\bprivate\b/.test(modifiers)) {
    return [];
  }
  const name = nth(named, 1);
  const next = rest[modifiers.length + named[0].length];
  const called = (next === '(' || next === '<') && !/\b[gs]et\s+$/.test(modifiers);
  if (name === 'constructor' && isClass) {
    /* what a constructor takes with a word before it is a member as well */
    const open = rest.indexOf('(');
    return parted(rest.slice(open + 1, closedAny(rest, open) - 1)).flatMap(one =>
      /^(?:public|protected|readonly|override)\b/.test(one) ? parameterName(one) : [],
    );
  }
  if (name === 'new' && called) {
    return [];
  }
  return [called ? `${name}()` : name];
}

/* the members a type alias says, and the types it is made of, by what stands after its = */
function aliasOf(code: string, text: string): { members: string[]; bases: string[] } {
  const start = pastSpace(code, 0);
  const said = code.slice(start).replace(/^\|\s*/, '');
  const choices = parted(said, '|');
  if (choices.length && choices.every(one => /^(["']).*\1$/.test(one))) {
    /* a list of texts, which only the text itself still has */
    return { members: [...text.matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)].map(one => one[1] ?? nth(one, 2)), bases: [] };
  }
  if (choices.length > 1) {
    return { members: choices.filter(one => /^[\w$.]+(?:<.*>)?$/.test(one)), bases: [] };
  }
  const parts = parted(said, '&');
  return {
    members: parts.flatMap(one => (one.startsWith('{') ? literalMembers(said, one) : [])),
    bases: parts.filter(one => /^[A-Z][\w$.]*(?:<.*>)?$/.test(one)),
  };
}
/* the members of a type literal of an alias, from the text itself, whose lines are what ends a member */
function literalMembers(said: string, one: string): string[] {
  for (let open = said.indexOf('{'); open >= 0; open = said.indexOf('{', closedAny(said, open))) {
    const literal = said.slice(open, closedAny(said, open));
    if (literal.replace(/\s+/g, ' ').trim() === one) {
      return membersIn(literal.slice(1, -1), false);
    }
  }
  return [];
}

/* the parameters of a function that a const holds, by what stands after the name of the const; nothing where it holds
   something else */
function heldFunction(code: string): string[] | undefined {
  /* the type a const is given ends at the = that is no arrow */
  let at = 0;
  while (at < code.length && !(code[at] === '=' && code[at + 1] !== '>' && code[at + 1] !== '=')) {
    at = '([{'.includes(nth(code, at)) ? closedAny(code, at) : at + 1;
  }
  const value = code.slice(pastSpace(code, at + 1)).replace(/^async\b\s*/, '');
  const single = /^([\w$]+)\s*=>/.exec(value);
  if (single) {
    return [nth(single, 1)];
  }
  const written = /^function\b\s*\*?\s*[\w$]*\s*/.exec(value)?.[0].length ?? 0;
  const open = value[written] === '<' ? pastSpace(value, closed(value, written, '<', '>')) : written;
  if (value[open] !== '(') {
    return undefined;
  }
  const end = closedAny(value, open);
  return written || /^\s*(?:=>|:)/.test(value.slice(end))
    ? parted(value.slice(open + 1, end - 1)).flatMap(parameterName)
    : undefined;
}

export const moduleName = (file: string): string => {
  const base = baseOf(file);
  return base === 'index' && folderOf(file) ? `${folderOf(file)}/index` : base;
};

const DECLARED =
  /(?:(export)\s+)?(?:(default)\s+)?(?:declare\s+)?(?:(abstract)\s+)?(?:async\s+)?(?:(class|interface|type|namespace|module|function|const\s+enum|enum|const|let|var)\b\s*\*?\s*)([\w$]+)?/y;

/* the declarations of a file or of a namespace, and the names it exports */
interface Reading {
  readonly text: string;
  readonly code: string;
  readonly types: SourceDeclaration[];
  readonly exported: string[];
}
function declaredIn(
  { text, code, types, exported }: Reading,
  from: number,
  to: number,
  around: readonly string[],
): void {
  let at = pastSpace(code, from);
  while (at < to) {
    if (code[at] === '@') {
      /* a decorator, before the class it is of */
      const past = pastSpace(code, at + (/^@[\w$.]+/.exec(code.slice(at, at + 200))?.[0].length ?? 1));
      at = pastSpace(code, code[past] === '(' ? closedAny(code, past) : past);
      continue;
    }
    DECLARED.lastIndex = at;
    const found = DECLARED.exec(code);
    const [whole = '', isExported, isDefault, abstract, word = '', named = ''] = found ?? [];
    const sort = word.replace(/\s+/g, ' ');
    const past = at + whole.length;
    const add = (one: Pick<SourceDeclaration, 'form'> & Partial<SourceDeclaration>, name = named): void => {
      types.push({
        fullName: [...around, name].join('.'),
        namespace: around.join('.'),
        name,
        modifiers: [
          ...(isExported ? ['export'] : []),
          ...(isDefault ? ['default'] : []),
          ...(abstract ? [abstract] : []),
        ],
        bases: [],
        members: [],
        line: lineAt(text, past - named.length),
        ...one,
      });
      if (isExported && !around.length) {
        exported.push(one.form === 'function' ? `${name}()` : name);
      }
    };
    const generic = named && code[past] === '<' ? closed(code, past, '<', '>') : past;
    const full = named + code.slice(past, generic).replace(/\s+/g, ' ');
    let end = Math.max(endOf(code, at), at + 1);
    if ((sort === 'namespace' || sort === 'module') && code[pastSpace(code, past)] === '{') {
      const open = pastSpace(code, past);
      end = closedAny(code, open);
      declaredIn({ text, code, types, exported }, open + 1, end - 1, [...around, named]);
      if (isExported && !around.length) {
        exported.push(named);
      }
    } else if (sort === 'class' || (sort === 'interface' && named)) {
      const name = !named || named === 'extends' || named === 'implements' ? 'default' : named;
      const headFrom = name === named ? generic : past - named.length;
      let open = headFrom;
      while (open < code.length && code[open] !== '{') {
        open = '(['.includes(code[open] ?? ' ') ? closedAny(code, open) : open + 1;
      }
      end = closedAny(code, open);
      const head = code.slice(headFrom, open);
      const bases = head
        .split(/\b(?:extends|implements)\b/)
        .slice(1)
        .flatMap(one => parted(one));
      add(
        {
          form: sort,
          bases: bases.map(base => before(base, '(').trim()),
          members: membersIn(code.slice(open + 1, end - 1), sort === 'class'),
          ...(name === named ? { name: full } : {}),
        },
        name,
      );
      if (isExported && !around.length && name === named) {
        exported[exported.length - 1] = named;
      }
    } else if (sort.endsWith('enum') && named) {
      const open = pastSpace(code, past);
      end = closedAny(code, open);
      add({
        form: 'enum',
        members: parted(code.slice(open + 1, end - 1)).flatMap(one => /^[\w$]+/.exec(one)?.[0] ?? []),
      });
    } else if (sort === 'type' && named && code[pastSpace(code, generic)] === '=') {
      const value = pastSpace(code, generic) + 1;
      add({ form: 'type', name: full, ...aliasOf(code.slice(value, end), text.slice(value, end)) });
      if (isExported && !around.length) {
        exported[exported.length - 1] = named;
      }
    } else if (sort === 'function' && isExported) {
      const open = code.indexOf('(', past);
      const taken = parted(code.slice(open + 1, closedAny(code, open) - 1)).flatMap(parameterName);
      /* one that is written several times, for what it may be given, is one */
      if (!types.some(one => one.form === 'function' && one.fullName === [...around, named || 'default'].join('.'))) {
        add({ form: 'function', members: taken }, named || 'default');
      }
    } else if (/^(?:const|let|var)$/.test(sort) && isExported && named) {
      const taken = heldFunction(code.slice(past, end));
      if (taken) {
        add({ form: 'function', members: taken });
      } else if (!around.length) {
        exported.push(named);
      }
    } else if (!around.length) {
      exported.push(...exportedBy(code.slice(at, end)));
    }
    at = pastSpace(code, code[end] === ';' ? end + 1 : end);
  }
}
/* the names a statement exports that declares none: export { a, type B as C } from …, module.exports = { … } */
function exportedBy(statement: string): string[] {
  const list =
    /^export\s+(?:type\s+)?\{([^}]*)\}/.exec(statement) ?? /^module\.exports\s*=\s*\{([^}]*)\}/.exec(statement);
  if (list) {
    return parted(nth(list, 1)).flatMap(one => /(?<![\w$])[\w$]+$/.exec(before(one, ':').trimEnd())?.[0] ?? []);
  }
  const one = /^(?:module\.)?exports\.([\w$]+)\s*=/.exec(statement)?.[1];
  return one ? [one] : /^(?:export\s+default\b|module\.exports\s*=)/.test(statement) ? ['default'] : [];
}

/** The module, types and exported functions of a file, in the order they are written. */
export function typesInSource(text: string, file: string): SourceDeclaration[] {
  const code = blanked(text);
  const reading: Reading = { text, code, types: [], exported: [] };
  declaredIn(reading, 0, code.length, []);
  /* the files beside it that it takes something from, by the names of their modules; the blanked text says where one is */
  const taken = [...text.matchAll(/\b(?:from|import)\s*(?:\(\s*)?(["'])(\.{1,2}\/[^"'\n]*)\1/g)]
    .filter(one => /^(?:from|import)/.test(code.slice(one.index)))
    .map(one => nth(one, 2).replace(/\.[cm]?[jt]sx?$/, ''));
  /* what a module takes all of from another is said by the name of that one */
  const all = [...text.matchAll(/^export\s*\*\s*from\s*(["'])([^"'\n]*)\1/gm)].map(
    one => `* of ${nth(one, 2).replace(/\.[cm]?[jt]sx?$/, '')}`,
  );
  return [...moduleNamed(moduleName(file), taken, [...reading.exported, ...all]), ...reading.types];
}
