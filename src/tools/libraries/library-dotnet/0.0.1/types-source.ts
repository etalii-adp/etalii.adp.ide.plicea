/* The types a C# file declares, read from its text as a class view lists them before anything is built: each class,
   record, struct, interface, enum and delegate, with the namespace and the types it is in, what it derives from, and
   the members it declares itself. This is a reading of the text, not of the compiled code: what a source generator
   adds is not in it, a type that is partial is there once for every file that has a part of it (joinedTypes puts the
   parts together), and what stands behind #if is read whatever is defined. */
import { blanked, lineAt } from './source-text';

/** What a type is, as C# says it. */
export const TYPE_FORMS = ['class', 'record', 'struct', 'interface', 'enum', 'delegate'] as const;
export type TypeForm = (typeof TYPE_FORMS)[number];
export const isTypeForm = (value: unknown): value is TypeForm => TYPE_FORMS.includes(value as TypeForm);

/** One type as the source says it. */
export interface SourceType {
  /* Namespace.Outer.Name, with `1 after a name that takes one type parameter, so that Box and Box<T> are two */
  readonly fullName: string;
  readonly namespace: string;
  /* its name as it is written, with its type parameters: Box<T> */
  readonly name: string;
  readonly form: TypeForm;
  /* abstract, static, sealed, partial, readonly, in the order they are written */
  readonly modifiers: readonly string[];
  /* what it derives from and implements, as written */
  readonly bases: readonly string[];
  /* the names of the members it declares itself and others reach (public, internal, protected), methods with their () */
  readonly members: readonly string[];
  /* where its name is written, from 1 */
  readonly line: number;
}

const MODIFIERS = 'public|internal|protected|private|file|new|abstract|static|sealed|partial|readonly|ref|unsafe';
const TOLD = new Set(['abstract', 'static', 'sealed', 'partial', 'readonly']);
/* the words that start what is no member of a type, or are no name of one */
const NO_NAMES = new Set([
  'if',
  'for',
  'foreach',
  'while',
  'switch',
  'return',
  'using',
  'lock',
  'catch',
  'new',
  'where',
]);

/* the place after the bracket that closes the one at a place; the end of the text where none does */
function closed(code: string, at: number, open: string, close: string): number {
  let depth = 0;
  for (let i = at; i < code.length; i++) {
    if (code[i] === open) {
      depth++;
    } else if (code[i] === close && --depth === 0) {
      return i + 1;
    }
  }
  return code.length;
}
/* the parts of a text between the commas that are in no bracket */
function parted(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if ('<([{'.includes(text[i])) {
      depth++;
    } else if ('>)]}'.includes(text[i])) {
      depth--;
    } else if (text[i] === ',' && depth === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts.map(part => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
/* a text without the attributes it starts with */
function unattributed(text: string): string {
  let rest = text.trimStart();
  while (rest.startsWith('[')) {
    rest = rest.slice(closed(rest, 0, '[', ']')).trimStart();
  }
  return rest;
}

/* the text before a mark, or all of it where the mark is not in it */
function before(text: string, mark: string): string {
  const at = text.indexOf(mark);
  return at < 0 ? text : text.slice(0, at);
}
/* the name a declaration ends with, after its type: where the name starts, and the type parameters after it. Nothing
   where no type is before it, as before the name of a constructor. */
function declaredLast(text: string): { name: string; at: number; parameters: string } | undefined {
  let rest = text.trimEnd();
  let parameters = '';
  if (rest.endsWith('>')) {
    let depth = 0;
    let from = rest.length;
    do {
      from--;
      depth += rest[from] === '>' ? 1 : rest[from] === '<' ? -1 : 0;
    } while (depth > 0 && from > 0);
    parameters = rest.slice(from);
    rest = rest.slice(0, from).trimEnd();
  }
  const name = /(?<!\w)\w+$/.exec(rest)?.[0];
  if (!name) {
    return undefined;
  }
  const at = rest.length - name.length;
  let type = rest.slice(0, at);
  if (type.endsWith('@')) {
    type = type.slice(0, -1);
  } else if (type.endsWith('.')) {
    /* a member that implements an interface by its name: IDisposable.Dispose */
    type = type.slice(0, type.lastIndexOf(' ') + 1);
  }
  const typed = /[\s>\]?)]$/.test(type) && /[\w>\]?)]$/.test(type.trimEnd());
  return typed ? { name, at, parameters } : undefined;
}

/* The member one declaration of a body says, by what stands before its body, its value or its ;. Nothing where it says
   none, as a constructor, a finalizer or a type in the type, or one that is private: in anything but an interface that is
   what a member is that says nothing of who reaches it. */
function memberOf(declaration: string, typeName: string, open: boolean): string[] {
  const head = unattributed(declaration)
    .replace(/\s+/g, ' ')
    .replace(/\) ?where .*$/, ')')
    /* a tuple is a type like any other, and no list of parameters */
    .replace(/(^|[\s<,])\([^()]*\)(?=[?>,]| \w)/g, '$1tuple')
    .trim();
  if (!head || /\b(class|struct|interface|enum|record|delegate|operator|namespace)\b/.test(head)) {
    return [];
  }
  if (/\bprivate\b/.test(head) || !(open || /\b(public|internal|protected)\b/.test(head))) {
    return [];
  }
  const paren = head.indexOf('(');
  const value = head.search(/=(?!=)/);
  if (paren >= 0 && (value < 0 || paren < value)) {
    /* a method: its name is before its ( and its type parameters, and has a type before it */
    const name = declaredLast(head.slice(0, paren))?.name;
    return !name || name === typeName || NO_NAMES.has(name) ? [] : [`${name}()`];
  }
  const said = (value < 0 ? head : head.slice(0, value)).trim();
  if (/\bthis ?\[/.test(said)) {
    return ['this[]'];
  }
  /* a property or a field: several fields may be declared at once */
  const [first, ...others] = parted(said);
  const name = first?.endsWith('>') ? undefined : declaredLast(first ?? '')?.name;
  return name && !NO_NAMES.has(name) ? [name, ...others.filter(other => /^\w+$/.test(other))] : [];
}
/* the members of a body, in the order they are written: what is in a bracket of the body belongs to one of them */
function membersIn(body: string, typeName: string, open: boolean): string[] {
  const members: string[] = [];
  let from = 0;
  for (let i = 0; i < body.length;) {
    const char = body[i];
    if (char === '(' || char === '[') {
      i = closed(body, i, char, char === '(' ? ')' : ']');
    } else if (char === '{') {
      const declared = body.slice(from, i);
      members.push(...memberOf(declared, typeName, open));
      i = closed(body, i, '{', '}');
      /* what follows a property's body, or that of a value, up to its ;, is of it still */
      const rest = /^\s*(?:=[^;{]*;|;|\)[^;{]*;)/.exec(body.slice(i));
      i += rest ? rest[0].length : 0;
      from = i;
    } else if (char === ';') {
      members.push(...memberOf(body.slice(from, i), typeName, open));
      from = ++i;
    } else if (char === '=' && body[i + 1] === '>') {
      /* a member that is one expression ends at the ; after it, whatever brackets that has */
      members.push(...memberOf(body.slice(from, i), typeName, open));
      while (i < body.length && body[i] !== ';') {
        const bracket = '([{'.indexOf(body[i]);
        i = bracket < 0 ? i + 1 : closed(body, i, '([{'[bracket], ')]}'[bracket]);
      }
      from = ++i;
    } else {
      i++;
    }
  }
  return [...new Set(members)];
}

/* the name of a type where its declaration goes on after its word (class, struct, …): where the name starts, its type
   parameters, and where what follows them starts */
interface Named {
  readonly name: string;
  readonly at: number;
  readonly parameters: string;
  readonly end: number;
}
/* a delegate has what it answers before its name, and its parameters after it */
function delegateNamed(rest: string): Named | undefined {
  const end = rest.search(/[;(){}=]/);
  const found = end >= 0 && rest[end] === '(' ? declaredLast(rest.slice(0, end)) : undefined;
  return found && { ...found, end };
}
/* any other type has its name at once */
function typeNamed(rest: string): Named | undefined {
  const said = /^@?\w+/.exec(rest)?.[0];
  if (!said) {
    return undefined;
  }
  const at = said.startsWith('@') ? 1 : 0;
  const open = rest.length - rest.slice(said.length).trimStart().length;
  const end = rest[open] === '<' ? closed(rest, open, '<', '>') : said.length;
  return { name: said.slice(at), at, parameters: end > said.length ? rest.slice(open, end) : '', end };
}

/** The types of a C# file, in the order they are written. */
export function typesInSource(text: string): SourceType[] {
  const code = blanked(text).replace(/^[ \t]*#.*$/gm, line => ' '.repeat(line.length));
  /* the namespaces and types whose bodies the reading is in, by where each ends */
  const scopes: Array<{ readonly name: string; readonly type: boolean; readonly end: number }> = [];
  const found: SourceType[] = [];
  const declared = new RegExp(
    `\\bnamespace\\s+([\\w.]+)\\s*([;{])` +
      `|(?<![\\w.@])((?:(?:${MODIFIERS})\\s+)*)(record\\s+struct|record\\s+class|class|record|struct|interface|enum|delegate)\\s+(?=[\\w@])`,
    'g',
  );
  let fileScoped = '';
  for (let match = declared.exec(code); match; match = declared.exec(code)) {
    const start = match.index;
    while (scopes.length && scopes[scopes.length - 1].end <= start) {
      scopes.pop();
    }
    if (match[1]) {
      if (match[2] === ';') {
        fileScoped = match[1];
      } else {
        scopes.push({ name: match[1], type: false, end: closed(code, declared.lastIndex - 1, '{', '}') });
      }
      continue;
    }
    const word = (match[4] ?? '').split(/\s+/);
    const form = (word.includes('record') ? 'record' : word[0]) as TypeForm;
    const rest = code.slice(declared.lastIndex);
    /* a delegate has what it answers before its name; any other type has its name at once */
    const named = form === 'delegate' ? delegateNamed(rest) : typeNamed(rest);
    /* a word of a type before a name that is no declaration: a constraint (where T : class), an anonymous delegate, a
       field called record; a declaration goes on with a list, a base, a constraint, a body or a ; */
    const after = named ? rest.slice(named.end).trimStart() : '';
    if (!named || (form !== 'delegate' && !/^(?:[({:;]|where\b)/.test(after)) || named.name === 'where') {
      continue;
    }
    const nameAt = declared.lastIndex + named.at;
    const bare = named.name;
    const parameters = named.parameters ? parted(named.parameters.slice(1, -1)) : [];
    /* from the name on: the parameters of a primary constructor, the bases, the constraints, and the body or its ; */
    let at = declared.lastIndex + named.end;
    const skipped = (): void => {
      at += code.slice(at).length - code.slice(at).trimStart().length;
    };
    skipped();
    let positional: string[] = [];
    if (code[at] === '(') {
      const end = closed(code, at, '(', ')');
      if (form === 'record') {
        /* what a record lists after its name are its properties */
        positional = parted(code.slice(at + 1, end - 1)).flatMap(
          one => /(?<!\w)\w+$/.exec(before(one, '=').trimEnd())?.[0] ?? [],
        );
      }
      at = end;
      skipped();
    }
    const head = /^[^{;]*/.exec(code.slice(at))?.[0] ?? '';
    const constraint = head.search(/\bwhere\s+\w+\s*:/);
    const bases = head.startsWith(':')
      ? parted(head.slice(1, constraint < 0 ? undefined : constraint)).map(base => before(base, '(').trimEnd())
      : [];
    at += head.length;
    const around = scopes.filter(scope => scope.type).map(scope => scope.name);
    const namespace = [fileScoped, ...scopes.filter(scope => !scope.type).map(scope => scope.name)]
      .filter(Boolean)
      .join('.');
    const own = bare + (parameters.length ? `\`${parameters.length}` : '');
    const body = code[at] === '{' && form !== 'delegate' ? closed(code, at, '{', '}') : at;
    const inside = code.slice(at + 1, body - 1);
    found.push({
      fullName: [namespace, ...around, own].filter(Boolean).join('.'),
      namespace,
      name: bare + (parameters.length ? `<${parameters.join(', ')}>` : ''),
      form,
      modifiers: (match[3] ?? '').split(/\s+/).filter(one => TOLD.has(one)),
      bases: form === 'enum' ? [] : bases,
      members:
        form === 'delegate' || body === at
          ? positional
          : form === 'enum'
            ? parted(inside).flatMap(one => /^(\w+)/.exec(unattributed(one))?.[1] ?? [])
            : [...new Set([...positional, ...membersIn(inside, bare, form === 'interface')])],
      line: lineAt(text, nameAt),
    });
    if (body > at) {
      scopes.push({ name: own, type: true, end: body });
      declared.lastIndex = at + 1;
    } else {
      declared.lastIndex = Math.max(declared.lastIndex, at);
    }
  }
  return found;
}

/** The types of several files, by their names, with the parts of a partial type as one: it derives from what any part
    says and has the members of all, and is where its first part is. */
export function joinedTypes<T extends SourceType>(types: readonly T[]): T[] {
  const by = new Map<string, T>();
  for (const type of types) {
    const was = by.get(type.fullName);
    by.set(
      type.fullName,
      was
        ? {
            ...was,
            modifiers: [...new Set([...was.modifiers, ...type.modifiers])],
            bases: [...new Set([...was.bases, ...type.bases])],
            members: [...new Set([...was.members, ...type.members])],
          }
        : type,
    );
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name) || a.fullName.localeCompare(b.fullName));
}
