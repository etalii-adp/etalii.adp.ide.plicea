/* A document as its file in an example holds it, and as its tool reads it. A file is text that ends in a line end. What
   a tool reads as JSON is written over several lines, so a change to it is a change of a few lines, or as YAML where its
   form on disk says so (src/core/disk/yaml-document.ts); a text document is its text and not an object around it; and a
   document that holds items of its own (an ontology model its entity types) names them in its file, as the form of its
   kind says (src/core/platform/service/inside.ts). */
import { textFormOf } from '../../loader/documents';
import { isOwnAdp } from '../../storage/rules/names-and-paths';
import type { HeldItem } from '../../platform/service/inside';
import { insideFormOf } from '../../loader/service/insides';
import { spelledNow } from '../../platform/texts/former-keys';

/* the tools whose document is text as it is, beside the kinds that say so of themselves */
const TEXT = new Set(['code']);
/* how a kind is kept, as these ask it: its tool, its ending, and whether its document is its file's text */
interface KeptKind {
  readonly tool: string;
  readonly type?: string;
  readonly storedSuffix: string;
  readonly text?: boolean;
}
const isText = (kind: KeptKind): boolean => !!kind.text || TEXT.has(kind.tool);

/* the text of a file, from what was put in it */
export const fileOf = (text: string): string => (text ? text + '\n' : '');
export const textOf = (file: string): string => (file.endsWith('\n') ? file.slice(0, -1) : file);
const written = (value: unknown): string => fileOf(JSON.stringify(value, null, 2));

/* the file of a document, from the text its tool reads; nameOf gives the name of an item. A document that is an .adp
   of its own, read and written in the form of its file (src/core/loader/documents.ts), is its file as it is, to the
   line end it ends in. */
export function keptOf(kind: KeptKind, text: string, nameOf: (id: string) => string): string {
  if (isOwnAdp(kind)) {
    return text;
  }
  if (!text || isText(kind)) {
    return fileOf(text);
  }
  const form = kind.type ? textFormOf(kind.type) : undefined;
  if (form) {
    return form.write(spelledNow(JSON.parse(text)) as object);
  }
  const inside = insideFormOf(kind.type);
  const held = spelledNow(JSON.parse(text));
  return written(inside ? inside.kept(held, nameOf) : held);
}

/* the text a tool reads, from the file of its document */
export function readOf(kind: KeptKind, file: string): string {
  if (isOwnAdp(kind)) {
    return file;
  }
  const text = textOf(file);
  if (!text || isText(kind)) {
    return text;
  }
  const form = kind.type ? textFormOf(kind.type) : undefined;
  if (form) {
    return JSON.stringify(form.read(text));
  }
  const inside = insideFormOf(kind.type);
  const held = spelledNow(JSON.parse(text));
  return JSON.stringify(inside ? inside.read(held) : held);
}

/* the items the file of a document names that holds items of its own (an ontology model its entity types), in its
   order; none for a kind whose document holds none */
export function heldIn(kind: KeptKind, file: string): readonly HeldItem[] {
  const inside = insideFormOf(kind.type);
  const text = textOf(file);
  return inside && text ? inside.heldIn(JSON.parse(text)) : [];
}
