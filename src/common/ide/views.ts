/* The ways an item shows in the document area: the row of buttons at its top right. Each button is one of a closed
   list, and the row is in the order of how much a way is of use: the text at the left, and at the right the way an
   item opens in. A level shows as a canvas, and as the text of the .adp it has; a document shows as a canvas only
   where it holds items of its own and its tool says so. */
import { KINDS } from './kinds';
import { lockedWhy, storedAsFiles, unwritable } from './model';
import { portal } from './portal';
import { repaint } from './repaint';
import { state } from './state';
import { project } from './storage';
import { isDiff } from './tools/diff';
import { isMerge } from './tools/merge';
import { edit, showsBy } from './tools/shared';
import type { DocMode, Item } from './types';

/* a way an item shows in: editor is none, it stands for the one an item opens in */
export type View = Exclude<DocMode, 'editor'>;
/* what the button of each says, and its icon */
export const VIEWS: Record<View, readonly [label: string, icon: string]> = {
  canvas: ['Canvas', 'canvas'],
  diagram: ['Diagram', 'flow'],
  table: ['Table', 'table'],
  form: ['Form', 'form'],
  map: ['Map', 'globe'],
  graph: ['Graph', 'graph'],
  designer: ['Designer', 'designer'],
  rich: ['Rich text', 'doc'],
  text: ['Text', 'code'],
  compare: ['Compare', 'diff'],
  resolve: ['Resolve conflicts', 'resolve'],
};

/* The ways a level with no tool of its own shows in: the text of its .adp, the table of what it holds, the ways the
   page's tools add for its kind (portal.ts), and a canvas where the page has one. */
const levelViews = (item: Item): readonly View[] => [
  'text',
  'table',
  ...portal.views.showsOf(item.kind),
  ...(portal.canvas ? (['canvas'] as const) : []),
];

/* The ways an item shows in, in the order of their buttons. What is no item is one thing: a folder of files its
   contents, a file its text, a comparison and a merge what they are. A level with no tool of its own is the text of
   its .adp, which every area and group has, a table of what it holds and a canvas; an item that is kept as the files
   of a folder and has no tool here is that table. A kind whose tool does not read real files is its text. Every other
   item shows as the folder of its tool says. */
export function viewsOf(item: Item): readonly View[] {
  if (item.entries) return ['table'];
  if (isDiff(item)) return ['compare'];
  if (isMerge(item)) return ['resolve'];
  if (item.pseudo) return ['text'];
  const kind = KINDS[item.kind];
  if (!kind.tool) {
    /* what is no level and opens in no tool of the catalogue shows in the ways the page's tools say for its kind */
    const own = portal.views.showsOf(item.kind);
    return item.children ? levelViews(item) : own.length ? own : storedAsFiles(item) ? ['table'] : [];
  }
  if (kind.tool === 'code' && !kind.files) return ['text'];
  return portal.views.showsOf(item.kind);
}

/* The way an item shows in: the one that was chosen for it in this window, where it is still one of its ways; or else
   the one its document keeps, where its tool keeps one there; or else the last of them. An item that was opened as
   not a canvas shows in the last that is none. */
export function viewOf(item: Item): View | undefined {
  const views = viewsOf(item);
  const chosen = item.pseudo ? undefined : state.documentModes[item.id];
  if (chosen && chosen !== 'editor' && views.includes(chosen)) return chosen;
  const kept = item.pseudo ? undefined : portal.views.keptOf(item.kind);
  if (kept) {
    const of = kept.of(project.content.doc(item));
    if (of !== 'editor' && views.includes(of)) return of;
  }
  return chosen === 'editor' ? [...views].reverse().find(view => view !== 'canvas') : views.at(-1);
}

showsBy(viewOf);

/* Shows the open item in another of its ways. A way its tool keeps in the document is written there, unless the
   document cannot be changed: then, and for every other way, it is this window's alone. */
export function choose(view: View): void {
  const item = state.document;
  const was = viewOf(item);
  if (item.pseudo || !viewsOf(item).includes(view) || was === view) return;
  const kept = portal.views.keptOf(item.kind);
  /* what the Properties show of the item stays where its tool draws both ways: a canvas and the text that is kept
     are drawn by something else, which knows nothing of an element that was marked */
  const ofTool = (one: View | undefined): boolean =>
    one !== 'canvas' &&
    (one !== 'text' || portal.views.ownTextOf(item.kind) || portal.views.showsOf(item.kind).length < 2);
  if (!ofTool(was) || !ofTool(view)) state.inspected = null;
  if (kept?.among.includes(view) && !lockedWhy(item) && !unwritable(item)) {
    delete state.documentModes[item.id];
    /* the document may keep it already, under another way this window had chosen */
    if (kept.of(project.content.doc(item)) !== view)
      void edit(item, kept.empty(), doc => kept.set(doc, view)).then(() => repaint('editor', 'properties'));
  } else state.documentModes[item.id] = view;
  repaint('editor', 'properties');
}

/* shows the open item in the next of its ways, from the right to the left and around */
export function next(): void {
  const item = state.document;
  const views = viewsOf(item);
  const now = viewOf(item);
  if (views.length < 2 || !now) return;
  choose(views[(views.indexOf(now) + views.length - 1) % views.length]);
}
