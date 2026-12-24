/* What is wrong in a JSON or a YAML text, what a place of it may hold and what is at a place (etalii.adp spec 126,
   research R4), by the JSON language service of Visual Studio Code (vscode-json-languageservice), which holds a text to
   a JSON Schema. A JSON text is read by that service; a YAML text is read here (yaml.ts) into the tree the service
   checks, and what a place of it may hold is found here from the schemas that match the place, since the service
   offers JSON's own writing. Nothing here reaches a file, the network or a page: the schemas are handed over with
   what is asked. */
import * as packaged from 'vscode-json-languageservice';
import type {
  ASTNode,
  Diagnostic,
  JSONDocument,
  JSONSchema,
  LanguageService,
  ObjectASTNode,
  PropertyASTNode,
  TextDocument as Text,
} from 'vscode-json-languageservice';
import {
  MOST_FINDINGS,
  MOST_OFFERED,
  type DataAsked,
  type DataDescribed,
  type DataFinding,
  type DataOf,
  type DataOffered,
  type DataPosition,
  type DataRange,
} from './asked';
import { yamlRead } from './yaml';

/* The package is CommonJS where Node.js loads it by itself, as in the unit tests, which hands all of it over as its
   default; bundled, it is the package's own modules, with each name exported. */
const { getLanguageService, TextDocument } = (packaged as unknown as { default?: typeof packaged }).default ?? packaged;

/* the schemas the service was handed, by their $id, as the text each was */
const known = new Map<string, string>();
let service: LanguageService | undefined;
/* the schema every text is held to now */
let held: string | undefined;

function serviceOf(): LanguageService {
  service ??= getLanguageService({
    schemaRequestService: uri => {
      /* a schema is known with or without the sign its name may end in */
      const text = known.get(uri) ?? known.get(`${uri}#`) ?? known.get(uri.replace(/#$/, ''));
      return text === undefined ? Promise.reject(new Error(`No schema is known as ${uri}.`)) : Promise.resolve(text);
    },
    workspaceContext: { resolveRelativePath: (relative, from) => new URL(relative, from).href },
  });
  return service;
}

/* what every text is called while it is read: a name of a schema that is no address is one beside it */
const textUri = (as: string): string => `file:///text.${as}`;
const sameSchema = (a: string, b: string | undefined): boolean => a.replace(/#$/, '') === b?.replace(/#$/, '');

/* holds the texts that follow to a schema, or to none; what a text itself calls its schema leads to the same */
function hold({ schemas, names, as }: DataOf): LanguageService {
  const one = serviceOf();
  let changed = held !== schemas?.schema;
  const know = (id: string, text: string): void => {
    if (known.get(id) !== text) {
      known.set(id, text);
      one.resetSchema(id);
      changed = true;
    }
  };
  for (const schema of schemas?.all ?? []) {
    const id = (schema as { $id?: unknown }).$id;
    if (typeof id === 'string') {
      know(id, JSON.stringify(schema));
    }
  }
  if (names) {
    let named: string | undefined;
    try {
      named = new URL(names, textUri(as)).href;
    } catch {
      named = undefined;
    }
    if (named && !sameSchema(named, schemas?.schema)) {
      know(named, JSON.stringify(schemas ? { $ref: schemas.schema } : {}));
    }
  }
  if (changed) {
    held = schemas?.schema;
    one.configure({
      validate: true,
      allowComments: false,
      schemas: schemas ? [{ uri: schemas.schema, fileMatch: ['*'] }] : [],
    });
  }
  return one;
}

interface Read {
  readonly service: LanguageService;
  readonly document: Text;
  readonly json: JSONDocument;
  /* the mistakes in the form of a YAML text; a JSON text's are the service's to say */
  readonly faults: readonly DataFinding[];
}

function read(asked: DataOf & { readonly text: string }, text = asked.text): Read {
  const one = hold(asked);
  const document = TextDocument.create(textUri(asked.as), asked.as, 1, text);
  if (asked.as === 'json') {
    return { service: one, document, json: one.parseJSONDocument(document), faults: [] };
  }
  const { root, faults } = yamlRead(text);
  return {
    service: one,
    document,
    json: one.newJSONDocument(root, []),
    faults: faults.map(fault => ({
      range: { start: document.positionAt(fault.from), end: document.positionAt(fault.to) },
      severity: fault.warning ? 2 : 1,
      message: fault.message.trim(),
      code: 'form',
    })),
  };
}

const findingOf = (found: Diagnostic): DataFinding => ({
  range: found.range,
  severity: found.severity === 1 || found.severity === undefined ? 1 : 2,
  message: typeof found.message === 'string' ? found.message : found.message.value,
  ...(found.code === undefined ? {} : { code: String(found.code) }),
});

/* Why a text that names a schema is checked for its form only, as a remark where it names the schema: the value of
   `$schema` in a JSON text, and the comment that names it in a YAML one. */
function unheld(asked: DataOf & { readonly text: string }, document: Text, json: JSONDocument): DataFinding[] {
  if (!asked.unheld) {
    return [];
  }
  let [from, to] = [0, Math.max(asked.text.indexOf('\n'), 0) || Math.min(asked.text.length, 1)];
  if (asked.as === 'json') {
    const named =
      json.root?.type === 'object'
        ? json.root.properties.find(property => property.keyNode.value === '$schema')?.valueNode
        : undefined;
    if (named) {
      [from, to] = [named.offset, named.offset + named.length];
    }
  } else {
    const line = /^#.*\$schema.*$/m.exec(asked.text);
    if (line) {
      [from, to] = [line.index, line.index + line[0].trimEnd().length];
    }
  }
  return [
    {
      range: { start: document.positionAt(from), end: document.positionAt(to) },
      severity: 3,
      message: asked.unheld,
      code: 'schema',
    },
  ];
}

/** What is wrong in a text: in its form, and against the schema it is held to. */
export async function checked(asked: DataOf & { readonly text: string }): Promise<DataFinding[]> {
  const { service: one, document, json, faults } = read(asked);
  /* a YAML text whose form is wrong is no tree to hold to a schema */
  const found =
    faults.some(fault => fault.severity === 1) && asked.as === 'yaml'
      ? []
      : await one.doValidation(document, json, {
          comments: asked.lenient ? 'ignore' : 'error',
          trailingCommas: asked.lenient ? 'ignore' : 'error',
          schemaValidation: asked.schemas ? 'error' : 'ignore',
          schemaRequest: 'warning',
        });
  /* the key that names the schema belongs to every JSON text, whatever keys its schema allows */
  const naming =
    asked.as === 'json' && json.root?.type === 'object'
      ? json.root.properties.find(property => property.keyNode.value === '$schema')?.keyNode
      : undefined;
  const at = naming ? document.positionAt(naming.offset) : undefined;
  const held = found.filter(
    one => !at || one.range.start.line !== at.line || one.range.start.character !== at.character,
  );
  const all = [...unheld(asked, document, json), ...faults, ...held.map(findingOf)];
  const seen = new Set<string>();
  return all
    .filter(one => {
      const key = `${one.range.start.line}:${one.range.start.character}:${one.message}`;
      return !seen.has(key) && !!seen.add(key);
    })
    .slice(0, MOST_FINDINGS);
}

/** What is at a place: what the schema says the key or the value there is for. */
export async function described(
  asked: DataOf & { readonly text: string; readonly position: DataPosition },
): Promise<DataDescribed | null> {
  if (!asked.schemas) {
    return null;
  }
  const { service: one, document, json } = read(asked);
  const hover = await one.doHover(document, asked.position, json);
  if (!hover?.range) {
    return null;
  }
  const said = (Array.isArray(hover.contents) ? hover.contents : [hover.contents])
    .map(part => (typeof part === 'string' ? part : part.value))
    .join('\n\n')
    /* the service writes a description as Markdown that shows its signs as they are: here it is the text itself */
    .replace(/\\([\\`*_{}[\]()#+\-.!<>|~])/g, '$1')
    .trim();
  return said ? { contents: { kind: 'markdown', value: said }, range: hover.range } : null;
}

/* ---- what a place may hold -------------------------------------------------------------------------------------- */

/* a snippet of the JSON service as the plain text it comes to: ${1:"text"} is "text", $1 is nothing */
const plain = (snippet: string): string =>
  snippet
    .replace(/\$\{\d+:((?:\\.|[^}\\])*)\}/g, '$1')
    .replace(/\$\{\d+\|([^,|}]*)(?:[,|][^}]*)?\}/g, '$1')
    .replace(/\$\d+/g, '')
    .replace(/\\([$}\\])/g, '$1');

async function completedJson(
  asked: DataOf & { readonly text: string; readonly position: DataPosition },
): Promise<DataOffered[]> {
  const { service: one, document, json } = read(asked);
  const list = await one.doComplete(document, asked.position, json);
  const here: DataRange = { start: asked.position, end: asked.position };
  return (list?.items ?? []).slice(0, MOST_OFFERED).map(item => {
    const edit = item.textEdit;
    const range = edit ? ('range' in edit ? edit.range : edit.replace) : here;
    const documentation =
      typeof item.documentation === 'string' ? item.documentation : (item.documentation?.value ?? '');
    return {
      label: item.label,
      ...(item.detail ? { detail: item.detail } : {}),
      ...(documentation ? { documentation } : {}),
      kind: item.kind === 10 ? 10 : 12,
      textEdit: { range, newText: plain(edit?.newText ?? item.insertText ?? item.label) },
    };
  });
}

/* a value as YAML writes it on one line: plain where that reads back as the same, else as JSON does */
const PLAIN = /^[A-Za-z_][\w./@+-]*$/;
const WORDS = new Set(['true', 'false', 'null', 'yes', 'no', 'on', 'off', '~']);
const yamlOf = (value: unknown): string =>
  typeof value === 'string' && PLAIN.test(value) && !WORDS.has(value.toLowerCase()) ? value : JSON.stringify(value);

const everyNode = (node: ASTNode | undefined, run: (node: ASTNode) => void): void => {
  if (node) {
    run(node);
    for (const child of node.children ?? []) {
      everyNode(child, run);
    }
  }
};

/* a line of YAML up to the caret: its indentation, a dash of a sequence, a key with its colon, and the word that is
   being typed */
const LINE = /^(\s*)(-\s+)?(?:("(?:[^"\\]|\\.)*"|'[^']*'|[^\s:#"'][^:#]*?):(?:\s+|$))?([^\s#]*)$/;

async function completedYaml(
  asked: DataOf & { readonly text: string; readonly position: DataPosition },
): Promise<DataOffered[]> {
  const lines = asked.text.split('\n');
  const line = (lines[asked.position.line] ?? '').replace(/\r$/, '');
  const before = line.slice(0, asked.position.character);
  const parts = LINE.exec(before);
  if (!parts) {
    return [];
  }
  const [, indent = '', dash = '', key, word = ''] = parts;
  /* the text with the word that is being typed taken out, so that half a word is no mistake of the form */
  const rest = line.slice(asked.position.character);
  const typedTo = asked.position.character + (/^[^\s#:]*/.exec(rest)?.[0].length ?? 0);
  const without = [...lines];
  without[asked.position.line] = before.slice(0, before.length - word.length) + line.slice(typedTo);
  const { service: one, document, json } = read(asked, without.join('\n'));
  const matching = (await one.getMatchingSchemas(document, json)).filter(
    match => !(match as { inverted?: boolean }).inverted,
  );
  const schemasOf = (node: ASTNode): JSONSchema[] =>
    matching.filter(match => match.node === node).map(match => match.schema);
  const range: DataRange = {
    start: { line: asked.position.line, character: asked.position.character - word.length },
    end: { line: asked.position.line, character: typedTo },
  };
  const column = indent.length + dash.length;
  const lineStart = document.offsetAt({ line: asked.position.line, character: 0 });
  /* the properties whose key starts at an offset */
  const propertyAt = (offset: number): PropertyASTNode | undefined => {
    let found: PropertyASTNode | undefined;
    everyNode(json.root, node => {
      if (node.type === 'property' && node.keyNode.offset === offset) {
        found = node;
      }
    });
    return found;
  };

  if (key !== undefined) {
    /* after a key: the values its schema allows */
    const property = propertyAt(lineStart + column);
    const value = property?.valueNode;
    const schemas = value
      ? schemasOf(value)
      : property?.parent
        ? schemasOf(property.parent).flatMap(schema => {
            const of = schema.properties?.[property.keyNode.value];
            return of && typeof of === 'object' ? [of] : [];
          })
        : [];
    const offered = new Map<string, DataOffered>();
    const offer = (value: unknown, documentation?: string): void => {
      const text = yamlOf(value);
      if (!offered.has(text)) {
        offered.set(text, {
          label: text,
          ...(documentation ? { documentation } : {}),
          kind: 12,
          textEdit: { range, newText: text },
        });
      }
    };
    for (const schema of schemas) {
      for (const [at, value] of (schema.enum ?? []).entries()) {
        offer(value, schema.enumDescriptions?.[at]);
      }
      if (schema.const !== undefined) {
        offer(schema.const);
      }
      if (schema.type === 'boolean') {
        offer(true);
        offer(false);
      }
      if (schema.default !== undefined && typeof schema.default !== 'object') {
        offer(schema.default);
      }
      for (const example of schema.examples ?? []) {
        if (typeof example !== 'object') {
          offer(example);
        }
      }
    }
    return [...offered.values()].slice(0, MOST_OFFERED);
  }

  /* at a key: the keys of the mapping the line is in that it does not hold yet. The mapping is found from the line
     above that is written no deeper: one as deep is a key beside this one, one less deep that ends in its colon is the
     key this mapping is the value of */
  let target: ASTNode | undefined;
  let fromSchemas: JSONSchema[] | undefined;
  if (!json.root || json.root.type === 'null') {
    /* nothing written yet: the keys of the schema itself */
    const empty: ObjectASTNode = { type: 'object', offset: 0, length: 0, properties: [], children: [] };
    const blank = one.newJSONDocument(empty, []);
    fromSchemas = (await one.getMatchingSchemas(document, blank))
      .filter(match => match.node === empty)
      .map(match => match.schema);
  } else {
    for (let at = asked.position.line - 1; at >= 0 && !target && !fromSchemas; at--) {
      const above = (without[at] ?? '').replace(/\r$/, '');
      const shaped = /^(\s*)(-\s+)?(\S.*)?$/.exec(above);
      if (!shaped?.[3] || shaped[3].startsWith('#')) {
        continue;
      }
      const aboveColumn = (shaped[1]?.length ?? 0) + (shaped[2]?.length ?? 0);
      if (aboveColumn > column) {
        continue;
      }
      const property = propertyAt(document.offsetAt({ line: at, character: aboveColumn }));
      if (!property) {
        break;
      }
      if (aboveColumn === column) {
        target = property.parent;
      } else if (!property.valueNode || property.valueNode.type === 'null') {
        fromSchemas = property.valueNode
          ? schemasOf(property.valueNode)
          : property.parent
            ? schemasOf(property.parent).flatMap(schema => {
                const of = schema.properties?.[property.keyNode.value];
                return of && typeof of === 'object' ? [of] : [];
              })
            : [];
      } else if (property.valueNode.type === 'object') {
        target = property.valueNode;
      }
      break;
    }
    if (!target && !fromSchemas && column === 0 && json.root.type === 'object') {
      target = json.root;
    }
  }
  const schemas = fromSchemas ?? (target ? schemasOf(target) : []);
  const has = new Set(target?.type === 'object' ? target.properties.map(property => property.keyNode.value) : []);
  const offered = new Map<string, DataOffered>();
  for (const schema of schemas) {
    for (const [name, of] of Object.entries(schema.properties ?? {})) {
      if (has.has(name) || offered.has(name) || typeof of !== 'object' || of.deprecationMessage || of.doNotSuggest) {
        continue;
      }
      const documentation = of.markdownDescription ?? of.description ?? '';
      offered.set(name, {
        label: name,
        ...(of.title ? { detail: of.title } : {}),
        ...(documentation ? { documentation } : {}),
        kind: 10,
        textEdit: { range, newText: `${PLAIN.test(name) ? name : JSON.stringify(name)}: ` },
      });
    }
  }
  return [...offered.values()].slice(0, MOST_OFFERED);
}

/** What a place may hold: the keys its mapping lacks, or the values its key allows, as text of the language. */
export const completed = (
  asked: DataOf & { readonly text: string; readonly position: DataPosition },
): Promise<DataOffered[]> =>
  !asked.schemas ? Promise.resolve([]) : asked.as === 'json' ? completedJson(asked) : completedYaml(asked);

/** Answers what the worker is asked. */
export function answered(asked: DataAsked): Promise<unknown> {
  switch (asked.do) {
    case 'check':
      return checked(asked);
    case 'complete':
      return completed(asked);
    case 'describe':
      return described(asked);
  }
}
