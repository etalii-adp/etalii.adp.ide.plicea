/* The ways an item shows in the document area: the row of buttons at its top right. Each button is one of a closed
   list, and the row is in the order of how much a way is of use: the text at the left, and at the right the way an
   item opens in. A level shows as a canvas, and as the text of the .adp it has; a document shows as a canvas only
   where it holds items of its own and its tool says so. */
import { KINDS } from '../kinds';
import { lockedWhy, storedAsFiles, unwritable } from '../model';
import { pagePortal } from '../window/portal';
import { state, toolChanged, update } from '../state';
import { openedProject } from '../storage';
import { isDiff } from '../tools/compare/diff';
import { isMerge } from '../tools/compare/merge';
import { edit, showsBy } from '../tools/tool-parts';
import type { DocMode, Item } from '../types';
import { drop } from '../../../../platform/drop';
import { nth, present } from '../../../../platform/present';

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
  mapping: ['Mapping', 'table'],
  document: ['Document', 'book'],
  ring: ['Ring', 'target'],
  visualize: ['Visualize', 'motion'],
  visualization: ['Visualization', 'stream'],
  tests: ['Tests', 'beaker'],
  analysis: ['Analysis', 'chart'],
  structure: ['Canvas', 'canvas'],
  history: ['History', 'clock'],
  dependencies: ['Dependencies', 'flow'],
  compare: ['Compare', 'diff'],
  resolve: ['Resolve conflicts', 'resolve'],
};

/* The ways a level with no tool of its own shows in: the text of its .adp, the table of what it holds, the ways the
   page's tools add for its kind (portal.ts), and a canvas where the page has one. */
const levelViews = (item: Item): readonly View[] => [
  'text',
  'table',
  ...pagePortal().views.showsOf(item.kind, item),
  ...(pagePortal().canvas ? (['canvas'] as const) : []),
];

/* The ways an item shows in, in the order of their buttons. What is no item is one thing: a folder of files its
   contents, a file its text, a comparison and a merge what they are. A level with no tool of its own is the text of
   its .adp, which every area and group has, a table of what it holds and a canvas; an item that is kept as the files
   of a folder and has no tool here is that table. A kind whose tool does not read real files is its text. Every other
   item shows as the folder of its tool says. */
export function viewsOf(item: Item): readonly View[] {
  if (item.entries) {
    return ['table'];
  }
  if (isDiff(item)) {
    return ['compare'];
  }
  if (isMerge(item)) {
    return ['resolve'];
  }
  if (item.pseudo) {
    return ['text'];
  }
  const kind = present(KINDS[item.kind], 'KINDS[item.kind]');
  if (!kind.tool) {
    return item.children ? levelViews(item) : storedAsFiles(item) ? ['table'] : [];
  }
  if (kind.tool === 'code' && !kind.files) {
    return ['text'];
  }
  return pagePortal().views.showsOf(item.kind, item);
}

/* The way an item shows in: the one that was chosen for it in this window, where it is still one of its ways; or else
   the one its document keeps, where its tool keeps one there; or else the last of them that its own tool shows, as a
   way another tool adds (ToolClient.adds) is only ever chosen. An item that was opened as not a canvas shows in the
   last that is none. */
export function viewOf(item: Item): View | undefined {
  const views = viewsOf(item);
  const chosen = item.pseudo ? undefined : state.documentModes[item.id];
  if (chosen && chosen !== 'editor' && views.includes(chosen)) {
    return chosen;
  }
  const kept = item.pseudo ? undefined : pagePortal().views.keptOf(item.kind);
  if (kept) {
    const of = kept.of(openedProject().content.doc(item));
    if (of !== 'editor' && views.includes(of)) {
      return of;
    }
  }
  const own = views.filter(view => !pagePortal().views.addedOf?.(item.kind, view, item));
  return chosen === 'editor' ? [...own].reverse().find(view => view !== 'canvas') : own.at(-1);
}

showsBy(viewOf);

/* Shows the open item in another of its ways. A way its tool keeps in the document is written there, unless the
   document cannot be changed: then, and for every other way, it is this window's alone. */
export function choose(view: View): void {
  const item = state.document;
  const was = viewOf(item);
  if (item.pseudo || !viewsOf(item).includes(view) || was === view) {
    return;
  }
  const kept = pagePortal().views.keptOf(item.kind);
  /* what the Properties show of the item stays where its tool draws both ways: a canvas and the text that is kept
     are drawn by something else, which knows nothing of an element that was marked */
  const ofTool = (one: View | undefined): boolean =>
    one !== 'canvas' &&
    !(one && pagePortal().views.addedOf?.(item.kind, one, item)) &&
    (one !== 'text' ||
      pagePortal().views.ownTextOf(item.kind) ||
      pagePortal().views.showsOf(item.kind, item).length < 2);
  if (!ofTool(was) || !ofTool(view)) {
    state.inspected = null;
  }
  if (kept?.among.includes(view) && !lockedWhy(item) && !unwritable(item)) {
    update('documentModes', all => {
      drop(all, item.id);
    });
    /* the document may keep it already, under another way this window had chosen */
    if (kept.of(openedProject().content.doc(item)) !== view) {
      void edit(item, kept.empty(), doc => {
        kept.set(doc, view);
      }).then(() => {
        toolChanged({ view: true, sheet: true });
      });
    }
  } else {
    update('documentModes', all => void (all[item.id] = view));
  }
  toolChanged({ view: true, sheet: true });
}

/* shows the open item in the next of its ways, from the right to the left and around */
export function next(): void {
  const item = state.document;
  const views = viewsOf(item);
  const now = viewOf(item);
  if (views.length < 2 || !now) {
    return;
  }
  choose(nth(views, (views.indexOf(now) + views.length - 1) % views.length));
}
