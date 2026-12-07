/* A document as its file in an example holds it, and as its tool reads it. A file is text that ends in a line end. What
   a tool reads as JSON is written over several lines, so a change to it is a change of a few lines; a text document is
   its text and not an object around it; and an ontology model holds the names of its entity types, which the hierarchy
   shows as items and no file of their own holds. */
import type { OntologyDocument } from '../../../storage/documents';
import { SETTINGS_FILE } from '../../../storage/rules';

/* an entity type as the file of its model holds it */
type KeptEntity = OntologyDocument['entities'][string] & { name: string };
interface KeptOntology {
  entities: Record<string, KeptEntity>;
  relations: OntologyDocument['relations'];
}

/* the tools whose document is text as it is, beside the kinds that say so of themselves */
const TEXT = new Set(['code']);
/* how a kind is kept, as these ask it: its tool, its ending, and whether its document is its file's text */
type KeptKind = { readonly tool: string; readonly storedSuffix: string; readonly text?: boolean };
const isText = (kind: KeptKind): boolean => !!kind.text || TEXT.has(kind.tool);

/* the text of a file, from what was put in it */
export const fileOf = (text: string): string => (text ? text + '\n' : '');
export const textOf = (file: string): string => (file.endsWith('\n') ? file.slice(0, -1) : file);
const written = (value: unknown): string => fileOf(JSON.stringify(value, null, 2));

/* the file of a document, from the text its tool reads; nameOf gives the name of an item. A document that is an .adp
   of its own, read and written in the form of its file (src/service/disk/document.ts), is its file as it is, to the
   line end it ends in. */
export function keptOf(kind: KeptKind, text: string, nameOf: (id: string) => string): string {
  const tool = kind.tool;
  if (kind.storedSuffix === SETTINGS_FILE) return text;
  if (!text || isText(kind)) return fileOf(text);
  if (tool === 'onto') {
    const doc = JSON.parse(text) as OntologyDocument;
    return written({
      entities: Object.fromEntries(
        Object.entries(doc.entities).map(([id, entity]) => [id, { name: nameOf(id), ...entity }]),
      ),
      relations: doc.relations,
    } satisfies KeptOntology);
  }
  return written(JSON.parse(text));
}

/* the text a tool reads, from the file of its document */
export function readOf(kind: KeptKind, file: string): string {
  const tool = kind.tool;
  if (kind.storedSuffix === SETTINGS_FILE) return file;
  const text = textOf(file);
  if (!text || isText(kind)) return text;
  if (tool === 'onto') {
    const doc = JSON.parse(text) as KeptOntology;
    return JSON.stringify({
      entities: Object.fromEntries(
        Object.entries(doc.entities).map(([id, { name: _name, ...entity }]) => [id, entity]),
      ),
      relations: doc.relations,
    } satisfies OntologyDocument);
  }
  return JSON.stringify(JSON.parse(text));
}

/* the entity types the file of an ontology model names, in its order */
export function entitiesOf(file: string): { id: string; name: string; external: boolean }[] {
  const text = textOf(file);
  if (!text) return [];
  return Object.entries((JSON.parse(text) as KeptOntology).entities).map(([id, entity]) => ({
    id,
    name: entity.name,
    external: !!entity.ext,
  }));
}
