/* The GitHub Spec Kit designer (etalii.adp spec 112): the item's file names the folder of a Spec Kit project, whose
   files are files of the item's level; the designer (tools-view.tsx) reads them through the page, keeps the last text
   of each while it is read again, and saves a tick of a task as one save of its tasks.md. Where a person was in it is
   kept as the page keeps the look of a document. */
import { h } from 'preact';
import { host } from '../../../../client/common/tool/host';
import { draw, type Item, type Tool } from '../../../../client/common/tool/kit';
import type { SpecKitDocument } from '../tools-document';
import { ticked } from './tools-tasks';
import { NO_LOOK, SpecKitView, type Look, type Read } from './tools-view.tsx';

/* the last text of each file read, by its level and path, so that a view does not go blank while the page reads a
   file again after the project changed */
const lastRead = new Map<string, Read>();
/* where a person was in an item, kept as the page keeps the look of a document */
const LOOK = (id: string): string => `spec-kit-look-${id}`;
const lookOf = (kept: unknown): Look =>
  kept && typeof kept === 'object' ? { ...NO_LOOK, ...(kept as Partial<Look>) } : NO_LOOK;

/* a file of a level as the page has it now, or as it was last read */
function readOf(owner: Item, path: string): Read | null | undefined {
  const key = owner.id + '/' + path;
  const file = host.stores.file(owner, path);
  if (file) {
    if (file.notText) {
      lastRead.delete(key);
      return null;
    }
    const read = { text: file.text, version: file.version, writable: file.editable && !file.readOnly };
    lastRead.set(key, read);
    return read;
  }
  return lastRead.get(key);
}

/* ticks or unticks tasks of a tasks.md: one save over the version it was read as; a file that changed meanwhile is
   refused, read again, and said */
async function tick(owner: Item, path: string, lines: readonly number[], done: boolean): Promise<void> {
  if (!lines.length) return;
  const read = readOf(owner, path);
  if (!read) {
    host.ui.toast(`${path} is not read yet. Try again in a moment.`);
    return;
  }
  const text = ticked(read.text, lines, done);
  if (text === read.text) return;
  try {
    const version = await host.stores.saveFile(owner, path, text, read.version);
    lastRead.set(owner.id + '/' + path, { ...read, text, version });
  } catch (error) {
    lastRead.delete(owner.id + '/' + path);
    host.stores.refused(error);
  }
  host.window.redraw();
}

export const view: Tool = (area, item) => {
  const doc = host.stores.doc<SpecKitDocument>(item);
  if (doc === undefined) {
    host.documents.waiting(area, item);
    return;
  }
  const owner = item.parent;
  if (!owner) return;
  draw(
    area,
    h(SpecKitView, {
      key: item.id,
      page: {
        text: typeof doc === 'string' ? doc : '',
        paths: owner.files ?? [],
        read: path => readOf(owner, path),
        locked: host.items.lockedWhy(owner) ?? host.items.unwritable(item),
        tick: (path, lines, done) => void tick(owner, path, lines, done),
        menu: host.ui.menu,
        toast: message => host.ui.toast(message),
        clipboard: text => navigator.clipboard.writeText(text),
        highlight: text => host.tools.highlight(text),
        kept: lookOf(host.window.looked(LOOK(item.id))),
        keep: look => host.window.look(LOOK(item.id), look),
      },
    }),
  );
};
