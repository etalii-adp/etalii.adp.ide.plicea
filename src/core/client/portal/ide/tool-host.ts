/* The page's side of the contract with its tools (src/core/client/contract/contract.ts): the ToolHost each tool reaches the
   page through, made of the parts of the page that answer it. The document area hands it to each tool it draws
   (etalii.adp spec 110, FR-032); a page whose tools act on accounts says how in its portal (portal.accounts). */
import { sharing } from './sharing';
import { ico } from '../symbols';
import type { HostAdministration } from '../../contract/contract';
import type { ToolHost } from '../../contract/host-shell';
import { copied, looks, mergedText } from '../../../storage';
import { closePopup, dialog, menu, popup, toast } from '../dialogs/popups';
import { editEntries, takesEdits } from './edits';
import { iconColor, KINDS } from './kinds';
import { addressOf, byPath } from './model/shown-items';
import { byId, everyItem, lockedWhy, ofKind, ofTool, readOnlyBy, repositoryOf, unwritable } from './model';
import { inspect, openAsText, openDoc, pick, uninspect } from './open';
import { pagePortal } from './window/portal';
import { PAGES } from './dialogs/layered/setting';
import { toolSetting } from './dialogs/layered/apply-layered';
import { openSettings } from './dialogs/settings/open-settings';
import { onItsWay, undo } from './undo';
import { openIconPicker } from './tree/icon-picking';
import { debugPart, linksPart, problemsPart } from './window/given-parts';
import { failed } from './failed';
import { state, toolChanged, update } from './state';
import { toggleAnimated } from './canvases/animated';
import { act, openedProject, refused, pageStorage } from './storage';
import { toolboxPart } from './window/given-parts';
import { codeTool } from './tools/code/code-tool';
import { edit, editSeveral, higher, openNow, picture, shownAs, unread, unreadable, waiting } from './tools/tool-parts';
import { editor, leads } from './tools/tool-parts/editor';
import { nonEmpty, present } from '../../../platform/present';

/* a face the page does not offer says so where it is asked */
const none = (what: string): never => {
  throw new Error(`This page offers no ${what} to its tools`);
};

export const toolHost: ToolHost = {
  shell: {
    /* a tool says what it shows changed; the page knows which of its parts show it */
    redraw: toolChanged,
    document: () => state.document,
    me: () => pageStorage().identity.user.name,
    viewOf: id => state.views[id],
    setView: (id, view) => {
      update('views', all => void (all[id] = view));
    },
    shownAs,
    looked: name => looks.get(name),
    look: (name, look) => {
      looks.set(name, look);
    },
    animated: () => state.animated,
    animate: toggleAnimated,
    openDoc,
    openText: openAsText,
    openNow,
    higher,
    editor,
    edit,
    editSeveral,
    text: (area, item, language, laid) => {
      codeTool(language, laid)(area, item);
    },
    unread,
    waiting,
    unreadable,
    undo: redo => {
      undo(redo);
    },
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
    doc: item => openedProject().content.doc(item),
    state: item => openedProject().content.state(item),
    held: item => openedProject().content.held(item),
    onArrive: listener => openedProject().content.onArrive(listener),
    file: (owner, path, outdated) => openedProject().content.file(owner, path, outdated),
    saveFile: (owner, path, text, version) => openedProject().content.save(owner, text, version, { owner, path }),
    saveFiles: (writes, label) => openedProject().content.writeTexts(writes, label),
    bytes: (item, path) => openedProject().content.beside(item, path),
    filesEnding: (item, ending) => openedProject().content.findBeside(item, ending),
    addFile: async (item, name, bytes) => (await act(openedProject().content.addBeside(item, name, bytes)))?.path,
    onItsWay,
    add: (parent, kind) => openedProject().solution.add(parent, kind),
    setEntryKey: (item, key, value) => openedProject().solution.setEntryKey(item, key, value),
    options: name => pageStorage().catalogue.options(name),
    act,
    refused,
    run: item => act(openedProject().status.run(item)),
    byId,
    byPath,
    addressOf,
    everyItem,
    ofKind,
    ofTool,
    repositoryOf,
    lockedWhy,
    readOnlyBy,
    unwritable,
    kind: name => present(KINDS[name], 'KINDS[name]'),
    selected: () => state.selected,
    pick,
    expand: id => {
      update('expanded', set => void set.add(id));
    },
  },
  properties: { inspected: () => state.inspected, inspect, uninspect, leads },
  problems: {
    report: (item, found, from) => {
      problemsPart().report(item, found, from);
    },
    failed: (item, message) => {
      failed(message, undefined, item);
    },
    checked: item => problemsPart().checked(item),
    show: () => problemsPart().show(),
    onChecked: run => {
      run();
      return pageStorage().onApplied(store => {
        if (store === 'Status') {
          run();
        }
      });
    },
  },
  /* the Toolbox's own part (ide-toolbox) */
  get toolbox() {
    return toolboxPart();
  },
  /* the host's collaborations, or the shared view's own where the page is one */
  get collaboration() {
    return pagePortal().collaborate ?? sharing().collaborate;
  },
  /* the icons (ide-symbols): an item's in its color, as the page knows its kind */
  symbols: {
    itemIcon: item =>
      ico(nonEmpty(item.icon) ?? present(KINDS[item.kind], 'KINDS[item.kind]').icon, 'c-' + iconColor(item)),
    pickIcon: openIconPicker,
  },
  /* the settings (ide-settings): what holds of a tool's settings on the levels of the project */
  settings: {
    setting: toolSetting,
    open: (words, kept) => {
      openSettings(PAGES.tools, words, kept);
    },
  },
  /* linking items of several documents (ide-links): the entry Link of an element's context menu, where the page was
     given the part that links */
  links: {
    entry: (item, key, disabled) => linksPart()?.entry(item, key, disabled) ?? null,
    documents: () => linksPart()?.documents() ?? Promise.resolve([]),
    link: (items, name, target) => linksPart()?.link(items, name, target) ?? Promise.resolve(false),
    go: (item, key, from) => linksPart()?.go(item, key, from),
  },
  /* what a tool's page asks its own service, and what that service tells it (ide-io) */
  service: {
    get forGuest() {
      return !!pagePortal().guest;
    },
    call: (item, name, args, tool) => openedProject().tools.call(item.id, name, args ?? {}, tool),
    on: (kind, topic, run) => openedProject().tools.on(kind, topic, run),
  },
  /* debugging a program a tool starts under its debugger (ide-debug), where the page was given the part that debugs */
  debug: {
    start: connection => debugPart()?.host.start(connection) ?? Promise.resolve(false),
    debugging: () => debugPart()?.host.debugging() ?? false,
  },
  /* the administration (ide-administration): the portal's store and what an administrator does, where the page is
     the administration portal; elsewhere it is none of the page's */
  get administration(): HostAdministration {
    return pagePortal().administration ?? none('administration');
  },
};
