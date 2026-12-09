/* The page's side of the contract with its tools (src/client/common/tool/contract.ts): the ToolHost each tool reaches the
   page through, made of the parts of the page that answer it. The shell provides it before it draws a tool
   (startShell); a page whose tools act on accounts says how in its portal (portal.accounts). */
import { collaboratePanel } from '../collaborate/panel';
import { hostings } from '../collaborate/hosted';
import { collaborateOf } from '../collaborate/presence';
import { ico } from '../tool/icon.tsx';
import type { HostAccounts, ToolCapabilities, ToolHost } from '../tool/contract';
import { provideHost } from '../tool/host';
import { copied, looks, mergedText } from '../../../storage';
import { closePopup, dialog, menu, popup, toast } from '../popups';
import { editEntries, takesEdits } from './edits';
import { iconColour, KINDS } from './kinds';
import {
  byId,
  byPath,
  everyItem,
  lockedWhy,
  modelNamed,
  ofKind,
  ofTool,
  readOnlyBy,
  repositoryOf,
  unwritable,
} from './model';
import { inspect, openDoc, pick, uninspect } from './open';
import { portal } from './portal';
import { toolSetting } from './layered';
import { undo } from './undo';
import { keep, state, update } from './state';
import { act, project, refused, storage } from './storage';
import { kindEntries, kindOf, lockedBy, toolOffers } from './toolbox';
import { checkTool } from './tools/check';
import { codeTool, highlight } from './tools/code';
import { flowTool } from './tools/flow';
import { formTool } from './tools/form';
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
  },
  window: {
    /* a tool says what it shows changed; the page knows which of its parts show it */
    redraw: ({ view = true, sheet = false } = {}) => {
      /* the document area reads the counter of the view, the Properties the counter of the sheet */
      if (view || sheet)
        update('redrawn', counts => {
          if (view) counts.view++;
          if (sheet) counts.sheet++;
        });
    },
    selected: () => state.selected,
    document: () => state.document,
    inspected: () => state.inspected,
    expand: id => update('expanded', set => void set.add(id)),
    viewOf: id => state.views[id],
    setView: (id, view) => {
      update('views', all => void (all[id] = view));
      keep();
    },
    shownAs,
    looked: name => looks.get(name),
    look: (name, look) => looks.set(name, look),
    setting: toolSetting,
  },
  open: { openDoc, openNow, pick, higher, inspect, uninspect },
  items: { byId, byPath, everyItem, ofKind, ofTool, modelNamed, repositoryOf, lockedWhy, readOnlyBy, unwritable },
  catalogue: {
    kind: name => KINDS[name],
    itemIcon: item => ico(item.icon || KINDS[item.kind].icon, 'c-' + iconColour(item)),
  },
  documents: {
    editor,
    edit,
    editSeveral,
    unread,
    waiting,
    unreadable,
    leads,
    undo: redo => undo(redo),
    picture,
    merged: mergedText,
  },
  tools: { code: codeTool, highlight, form: formTool, check: checkTool, flow: flowTool },
  ui: { menu, toast, dialog, popup, closePopup },
};

/* what the page offers some tools besides; each is asked for by name (capability, src/client/common/tool/host.ts) */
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

/* the page provides its host; the shell does it before it draws a tool */
export const provideToolHost = (): void => provideHost(toolHost, toolCapabilities);
