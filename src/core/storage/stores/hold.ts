/* The text of a document as a page holds it, and one that is not read yet. */
import type { TextForm } from '../../platform/disk';
import { type AdpDocument, type DocumentIdentity, readDocument } from '../../loader/documents';
import type { FileState } from '../views/git';
import { log } from '../../log';
import { spelledNow } from '../../platform/texts/former-keys';

/* How the text of a document is what its tool reads: JSON, the text itself, or the file of a document that is an .adp
   of its own (project-format.md, section 11), whose first lines say what the item is and are not the tool's. */
/* how a document is held: JSON its tool reads, a text the code editor shows, an .adp of its own, or a text its tool
   reads as it is (a kind that says `text` of itself); or, where the file is YAML of what its tool reads, the form that
   reads and writes that text (src/core/disk/yaml-document.ts) */
export type Form = 'json' | 'text' | 'adp' | 'plain' | TextForm<AdpDocument>;
export interface Held extends FileState {
  revision: number;
  text: string;
  /* the form the text was read as */
  form: Form;
  parsed: unknown;
  /* what an .adp of its own says the item is: what the tool writes is put under it */
  identity?: DocumentIdentity | undefined;
}
/* a file that could not be read says why, in the words it was refused with, and nothing is changed in it */
export const unread = (error: unknown): FileState => ({
  notText: error instanceof Error ? error.message : String(error),
  readOnly: true,
  version: '',
  editable: false,
});

export const hold = (doc: { revision: number; text: string } & Partial<FileState>, form: Form): Held => {
  let parsed: unknown = null;
  let identity: DocumentIdentity | undefined;
  if (form === 'json' && doc.text) {
    try {
      parsed = spelledNow(JSON.parse(doc.text));
    } catch (error) {
      /* not a document a tool can read: it shows as empty */
      log.debug('storage/stores/content', 'An error was let go', error);
    }
  }
  if (typeof form === 'object' && doc.text.trim()) {
    try {
      parsed = form.read(doc.text);
    } catch (error) {
      /* a file that cannot be read whole is no document: nothing of it is shown, and nothing is written over it */
      log.debug('storage/stores/content', 'An error was let go', error);
    }
  }
  if (form === 'plain') {
    parsed = doc.text;
  }
  if (form === 'adp') {
    /* a file that cannot be read whole is no document: nothing of it is shown, and nothing is written over it */
    const read = readDocument(doc.text);
    if (!('error' in read)) {
      ({ identity, document: parsed } = read);
    }
  }
  return {
    revision: doc.revision,
    text: doc.text,
    form,
    parsed,
    identity,
    notText: doc.notText ?? '',
    readOnly: doc.readOnly ?? false,
    version: doc.version ?? '',
    editable: doc.editable ?? false,
    notWritten: doc.notWritten ?? '',
  };
};
