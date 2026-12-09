/* The page's side of the contract with its tools (src/core/client/common/tool/contract.ts): the ToolHost each tool reaches the
   page through, made of the parts of the page that answer it. The document area hands it to each tool it draws
   (etalii.adp spec 110, FR-032); a page whose tools act on accounts says how in its portal (portal.accounts). */
import { collaboratePanel } from '../collaborate/panel';
import { hostings } from '../collaborate/hosted';
import { collaborateOf } from '../collaborate/presence';
import { ico } from '../tool/icon.tsx';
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
import { state, toolChanged, update } from './state';
import { act, project, refused, storage } from './storage';
import { kindEntries, kindOf, lockedBy, toolOffers } from './toolbox';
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

const hosting = collaborateOf(hostings, collaboratePanel);

export const toolHost: ToolHost = {
  stores: {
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
  },
  window: {
    /* a tool says what it shows changed; the page knows which of its parts show it */
    redraw: toolChanged,
    selected: () => state.selected,
    document: () => state.document,
    inspected: () => state.inspected,
    expand: id => update('expanded', set => void set.add(id)),
    viewOf: id => state.views[id],
    setView: (id, view) => {
      update('views', all => void (all[id] = view));
    },
    shownAs,
    looked: name => looks.get(name),
    look: (name, look) => looks.set(name, look),
    setting: toolSetting,
  },
  open: { openDoc, openNow, pick, higher, inspect, uninspect },
  items: {
    byId,
    byPath,
    everyItem,
    ofKind,
    ofTool,
    repositoryOf,
    lockedWhy,
    readOnlyBy,
    unwritable,
    problemOf: item => project.status.problems.find(problem => problem.item === item)?.message || '',
  },
  catalogue: {
    kind: name => KINDS[name],
    itemIcon: item => ico(item.icon || KINDS[item.kind].icon, 'c-' + iconColour(item)),
  },
  documents: {
    editor,
    edit,
    editSeveral,
    text: (area, item, language, laid) => codeTool(language, laid)(area, item),
    unread,
    waiting,
    unreadable,
    leads,
    undo: redo => undo(redo),
    picture,
    merged: mergedText,
  },
  ui: { menu, toast, dialog, popup, closePopup },
  capability: name => {
    const offered = toolCapabilities[name];
    if (!offered) throw new Error(`This page offers no ${name} to its tools`);
    return offered;
  },
};

/* what the page offers some tools besides; each is asked for by name (host.capability, src/core/client/common/tool/contract.ts) */
export const toolCapabilities: ToolCapabilities = {
  toolbox: { offers: toolOffers, kindEntries, kindOf, lockedBy },
  edits: { takes: takesEdits, entries: editEntries },
  clipboard: copied,
  get accounts() {
    return portal.accounts ?? noAccounts;
  },
  /* the host's collaborations, or the shared view's own where the page is one */
  get collaborate() {
    return portal.collaborate ?? hosting;
  },
  /* the administration portal's store, where the page is that portal; elsewhere none is offered */
  get administration() {
    return portal.administration as ToolCapabilities['administration'];
  },
};
