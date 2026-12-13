/* The page's side of the contract with its tools (src/core/client/common/tool/contract.ts): the ToolHost each tool reaches the
   page through, made of the parts of the page that answer it. The document area hands it to each tool it draws
   (etalii.adp spec 110, FR-032); a page whose tools act on accounts says how in its portal (portal.accounts). */
import { sharing } from './sharing';
import { ico } from '../../../../tools/ide/ide-symbols/client/icon.tsx';
import type { HostAccounts, ToolCapabilities, ToolHost } from '../tool/contract';
import { copied, looks, mergedText } from '../../../storage';
import { closePopup, dialog, menu, popup, toast } from '../popups';
import { editEntries, takesEdits } from './edits';
import { iconColour, KINDS } from './kinds';
import { byId, byPath, everyItem, lockedWhy, ofKind, ofTool, readOnlyBy, repositoryOf, unwritable } from './model';
import { inspect, openDoc, pick, uninspect } from './open';
import { portal } from './portal';
import { toolSetting } from './layered';
import { undo } from './undo';
import { problemsPart } from './given-parts';
import { failed } from './failed';
import { state, toolChanged, update } from './state';
import { act, project, refused, storage } from './storage';
import { toolboxPart } from './given-parts';
import { codeTool } from './tools/code';
import {
  edit,
  editor,
  editSeveral,
  higher,
  leads,
  openNow,
  picture,
  shownAs,
  unread,
  unreadable,
  waiting,
} from './tools/shared';

/* where the page has no administrator, what an administrator does is refused */
const noAccounts: HostAccounts = {
  lockOut: () => toast('Accounts are managed in the administration portal.'),
  unlock: () => toast('Accounts are managed in the administration portal.'),
  setEmail: () => toast('Accounts are managed in the administration portal.'),
};

/* a face the page does not offer says so where it is asked */
const none = (what: string): never => {
  throw new Error(`This page offers no ${what} to its tools`);
};

export const toolHost: ToolHost = {
  shell: {
    /* a tool says what it shows changed; the page knows which of its parts show it */
    redraw: toolChanged,
    document: () => state.document,
    viewOf: id => state.views[id],
    setView: (id, view) => {
      update('views', all => void (all[id] = view));
    },
    shownAs,
    looked: name => looks.get(name),
    look: (name, look) => looks.set(name, look),
    setting: toolSetting,
    openDoc,
    openNow,
    higher,
    editor,
    edit,
    editSeveral,
    text: (area, item, language, laid) => codeTool(language, laid)(area, item),
    unread,
    waiting,
    unreadable,
    undo: redo => undo(redo),
    picture,
    merged: mergedText,
    menu,
    toast,
    dialog,
    popup,
    closePopup,
    edits: { takes: takesEdits, entries: editEntries },
    clipboard: copied,
  },
  hierarchy: {
    doc: item => project.content.doc(item),
    state: item => project.content.state(item),
    held: item => project.content.held(item),
    onArrive: listener => project.content.onArrive(listener),
    file: (owner, path) => project.content.file(owner, path),
    saveFile: (owner, path, text, version) => project.content.save(owner, text, version, { owner, path }),
    add: (parent, kind) => project.solution.add(parent, kind),
    options: name => storage.catalogue.options(name),
    act,
    refused,
    run: item => act(project.status.run(item)),
    byId,
    byPath,
    everyItem,
    ofKind,
    ofTool,
    repositoryOf,
    lockedWhy,
    readOnlyBy,
    unwritable,
    kind: name => KINDS[name],
    selected: () => state.selected,
    pick,
    expand: id => update('expanded', set => void set.add(id)),
  },
  properties: { inspected: () => state.inspected, inspect, uninspect, leads },
  problems: {
    problemOf: item =>
      problemsPart()
        .now()
        .find(problem => problem.item === item)?.message || '',
    report: (item, found) => problemsPart().report(item, found),
    failed: (item, message) => failed(message, undefined, item),
  },
  /* the Toolbox's own part (ide-toolbox) */
  get toolbox() {
    return toolboxPart();
  },
  /* the host's collaborations, or the shared view's own where the page is one */
  get collaboration() {
    return portal.collaborate ?? sharing().collaborate;
  },
  /* the icons (ide-symbols): an item's in its colour, as the page knows its kind */
  symbols: {
    itemIcon: item => ico(item.icon || KINDS[item.kind].icon, 'c-' + iconColour(item)),
  },
  capability: name => toolCapabilities[name] ?? none(name),
};

/* what the administration portal offers its own tools besides; each is asked for by name (host.capability,
   src/core/client/common/tool/contract.ts) */
export const toolCapabilities: ToolCapabilities = {
  get accounts() {
    return portal.accounts ?? noAccounts;
  },
  /* the administration portal's store, where the page is that portal; elsewhere none is offered */
  get administration() {
    return portal.administration as ToolCapabilities['administration'];
  },
};
