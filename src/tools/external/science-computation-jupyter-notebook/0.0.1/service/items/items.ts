/* The cells of a Jupyter notebook as Link and search list them (src/core/platform/service/items.ts; etalii.adp spec 123,
   FR-055): each by its id, named by its heading where it is a Markdown cell that starts with one and else by its first
   line, under the heading of the section it stands in. A cell given another id elsewhere takes it here; a heading cell
   renamed elsewhere takes the new words as its heading. A cell id of nbformat holds letters, digits, - and _, from 1 to
   64 of them. Nothing here reads a disk. */
import {
  placedKey,
  placeOfKey,
  type ItemsForm,
  type LinkableItem,
} from '../../../../../../core/platform/service/items';
import { fieldOf } from '../../format/json';
import { editable, setSource } from '../../format/edit';
import { readNotebook, type Cell } from '../../format/model';
import { applied, layoutOf, memberSet, replaced } from '../../format/write';
import { present } from '../../../../../../core/platform/present';

const ID = /^[a-zA-Z0-9-_]{1,64}$/;
const HEADING = /^(#{1,6})[ \t]+(?![ \t])(.+)$/;
/* the #s a heading may be closed with */
const CLOSING = /(?<=[^ \t#])[ \t#]+$/;

/* a Markdown cell's heading, where its first line that says something is one */
const headingOf = (cell: Cell): { level: number; text: string } | undefined => {
  if (cell.type !== 'markdown') {
    return undefined;
  }
  const first = cell.source.split('\n').find(line => line.trim());
  const found = first ? HEADING.exec(first.trim()) : null;
  return found
    ? { level: present(found[1], 'found[1]').length, text: present(found[2], 'found[2]').replace(CLOSING, '') }
    : undefined;
};
const nameOf = (cell: Cell): string => {
  const heading = headingOf(cell);
  if (heading) {
    return heading.text;
  }
  const first =
    cell.source
      .split('\n')
      .find(line => line.trim())
      ?.trim() ?? '';
  const said = first.length > 80 ? `${first.slice(0, 80)}…` : first;
  return said || `Cell ${cell.index + 1}`;
};
const WHAT = { code: 'Code cell', markdown: 'Markdown cell', raw: 'Raw cell' } as const;

const keyOf = (cell: Cell): string => (cell.id && ID.test(cell.id) ? cell.id : placedKey(String(cell.index)));
const cellOfKey = (cells: readonly Cell[], key: string): Cell | undefined => {
  const place = placeOfKey(key);
  return place !== undefined ? cells[Number(place)] : cells.find(cell => cell.id === key);
};

export const items: ItemsForm<string> = {
  read: text => text,
  write: text => text,
  items(text) {
    const notebook = readNotebook(text);
    if (notebook.fault) {
      return [];
    }
    const found: LinkableItem[] = [];
    /* the headings the cells stand under, by their level */
    const under: Array<{ level: number; text: string }> = [];
    for (const cell of notebook.cells) {
      const heading = headingOf(cell);
      if (heading) {
        while (under.length && present(under[under.length - 1], 'under[under.length - 1]').level >= heading.level) {
          under.pop();
        }
      }
      found.push({
        key: keyOf(cell),
        ...(cell.id && ID.test(cell.id) ? { id: cell.id } : {}),
        name: nameOf(cell),
        path: under.map(one => one.text),
        what: WHAT[cell.type],
      });
      if (heading) {
        under.push(heading);
      }
    }
    return found;
  },
  update(text, update) {
    const notebook = readNotebook(text);
    if (notebook.fault) {
      return undefined;
    }
    const cell = cellOfKey(notebook.cells, update.key);
    if (!cell || cell.node.kind !== 'object') {
      return undefined;
    }
    let now = text;
    if (update.newId !== undefined) {
      if (!ID.test(update.newId)) {
        return undefined;
      }
      const there = fieldOf(cell.node, 'id');
      const layout = layoutOf(now);
      now = applied(now, [
        there ? replaced(now, there, update.newId, layout) : memberSet(now, cell.node, 'id', update.newId, layout),
      ]);
    }
    if (update.name !== undefined) {
      const heading = headingOf(cell);
      if (!heading || !update.name.trim()) {
        return update.newId !== undefined ? now : undefined;
      }
      const lines = cell.source.split('\n');
      const at = lines.findIndex(line => line.trim());
      lines[at] = `${'#'.repeat(heading.level)} ${update.name.trim()}`;
      now = setSource(
        now,
        present(editable(now).cells[cell.index], 'editable(now).cells[cell.index]').index,
        lines.join('\n'),
      );
    }
    return now;
  },
  accepts: id => ID.test(id),
};
