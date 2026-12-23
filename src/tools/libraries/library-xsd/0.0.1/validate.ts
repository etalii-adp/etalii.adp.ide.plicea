/* XML checked by libxml2 (libxml2-wasm, MIT; libxml2 MIT): whether a text is well-formed, and what W3C XML Schema 1.0
   finds of it against a set of schema files a tool hands over (etalii.adp spec 117, FR-010, contracts/library-xsd.md).
   The library comes with the package of this tool, and a set's schema is read once, until a set of that id with other files
   comes. The files of a set are read from memory alone: an include or an import resolves within the set, and nothing is
   read from a disk or fetched. Its WebAssembly needs 'wasm-unsafe-eval' in the content security policy of a page
   (src/service/http.ts). */
/* Imported as the module is, not when it is first asked for: libxml2-wasm's modules import each other in a circle and
   wait for their WebAssembly at the top, which a bundle that loads them later never settles (esbuild's lazy modules).
   The package of this tool is loaded only where a tool that checks XML is (src/core/loader/loaded.ts), and the program runs
   a package as the body of an async function, where that wait is allowed (src/service/adp-workspace.ts). */
import * as libxml from 'libxml2-wasm';
import { present } from '../../../../core/platform/present';

/* a set of schema files: what it is known by, the file a document is checked against, and every file of it as text by
   the name its includes and imports use */
export interface SchemaSet {
  readonly id: string;
  readonly entry: string;
  readonly files: Readonly<Record<string, string>>;
}
/* what libxml2 found, in words, with where: the line from 1, and the column from 1, or 0 where it says none */
export interface XmlFinding {
  readonly message: string;
  readonly severity: 'error' | 'warning';
  readonly line: number;
  readonly column: number;
  readonly kind: 'well-formed' | 'schema';
}

type Libxml = typeof libxml;
interface Detail {
  message: string;
  level?: number;
  line?: number;
  col?: number;
  file?: string;
}
let library: Promise<Libxml> | undefined;
/* the files of every set that was loaded, by the name libxml2 asks for them: xsd/<id>/<file> */
const buffers: Record<string, Uint8Array> = {};
const loaded = (): Promise<Libxml> =>
  (library ??= Promise.resolve(libxml).then(found => {
    found.xmlRegisterInputProvider({
      match: name => nameOf(name) in buffers,
      open: name => found.openBuffer(present(buffers[nameOf(name)], 'buffers[nameOf(name)]')),
      read: (fd, buffer) => found.readBuffer(fd, buffer),
      close: fd => {
        found.closeBuffer(fd);
        return true;
      },
    });
    return found;
  }));
/* libxml2 names a file by its address; the set's files are under xsd:/<id>/ */
const ROOT = 'xsd:/';
const nameOf = (address: string): string => address.replace(/^file:\/\//, '').replace(/^xsd:\/+/, ROOT);
const addressOf = (set: SchemaSet, file: string): string => `${ROOT}${encodeURIComponent(set.id)}/${file}`;

/* the validator of a set, made once for each id and the files it had */
const validators = new Map<string, { files: Readonly<Record<string, string>>; made: unknown }>();

/* a message of libxml2 as a sentence: without its line ending, and with a name in its namespace said by its name */
const said = (message: string): string =>
  message
    .trim()
    .replace(/\{[^{}]*\}/g, '')
    .replace(/\s+/g, ' ');
const findingsOf = (details: readonly Detail[], kind: XmlFinding['kind']): XmlFinding[] =>
  details.map(detail => ({
    message: said(detail.message),
    severity: (detail.level ?? 2) === 1 ? 'warning' : 'error',
    line: detail.line ?? 0,
    column: detail.col ?? 0,
    kind,
  }));
const detailsOf = (error: unknown): Detail[] => {
  const details = (error as { details?: Detail[] } | undefined)?.details;
  if (details?.length) {
    return details;
  }
  return [{ message: error instanceof Error ? error.message : String(error), level: 2, line: 0, col: 0 }];
};

/** Whether a text is well-formed XML: nothing where it is, and where it stops being so otherwise. */
export async function wellFormed(text: string): Promise<readonly XmlFinding[]> {
  const xml = await loaded();
  try {
    xml.XmlDocument.fromString(text).dispose();
    return [];
  } catch (error) {
    return findingsOf(detailsOf(error), 'well-formed');
  }
}

/* the validator of a set; a set whose schema cannot be read is one finding that names its file */
async function validatorOf(set: SchemaSet): Promise<InstanceType<Libxml['XsdValidator']> | XmlFinding> {
  const xml = await loaded();
  const known = validators.get(set.id);
  if (known && known.files === set.files) {
    return known.made as InstanceType<Libxml['XsdValidator']>;
  }
  const encoder = new TextEncoder();
  for (const [file, text] of Object.entries(set.files)) {
    const name = nameOf(addressOf(set, file));
    /* never a key that leads to the prototype of an object, checked right before the write as Aikido asks for it
       (js_prototype_pollution_recursive_func_call; Peter, 2026-12-23) */
    if (['__proto__', 'constructor', 'prototype'].includes(name)) {
      throw new Error(`The schema file ${file} of ${set.id} has a name that JavaScript keeps for itself.`);
    }
    buffers[name] = encoder.encode(text);
  }
  let schema: InstanceType<Libxml['XmlDocument']> | undefined;
  try {
    schema = xml.XmlDocument.fromString(set.files[set.entry] ?? '', { url: addressOf(set, set.entry) });
    const made = xml.XsdValidator.fromDoc(schema);
    validators.set(set.id, { files: set.files, made });
    return made;
  } catch (error) {
    const first = present(detailsOf(error)[0], 'detailsOf(error)[0]');
    return {
      message: `The schema ${first.file ? nameOf(first.file).split('/').at(-1) : set.entry} of ${set.id} cannot be read: ${said(first.message)}`,
      severity: 'error',
      line: first.line ?? 0,
      column: first.col ?? 0,
      kind: 'schema',
    };
  } finally {
    schema?.dispose();
  }
}

/** What a text breaks of a set of schemas, each with its line and column: nothing where it is valid, and where it stops
    being well-formed where it is not that. */
export async function checkXml(text: string, set: SchemaSet): Promise<readonly XmlFinding[]> {
  const xml = await loaded();
  let document: InstanceType<Libxml['XmlDocument']>;
  try {
    document = xml.XmlDocument.fromString(text);
  } catch (error) {
    return findingsOf(detailsOf(error), 'well-formed');
  }
  try {
    const validator = await validatorOf(set);
    if (!('validate' in validator)) {
      return [validator];
    }
    try {
      validator.validate(document);
      return [];
    } catch (error) {
      return findingsOf(detailsOf(error), 'schema');
    }
  } finally {
    document.dispose();
  }
}
