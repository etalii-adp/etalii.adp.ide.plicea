/* Reads a JSON or YAML text as its language service needs it, with the schema it is held to. */
import * as packaged from 'vscode-json-languageservice';
import type { JSONDocument, LanguageService, TextDocument as Text } from 'vscode-json-languageservice';
import type { DataFinding, DataOf } from './asked';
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

/* A text as the language service needs it. */
export function read(asked: DataOf & { readonly text: string }, text = asked.text): Read {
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
