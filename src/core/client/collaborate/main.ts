/* The shared view of a collaboration (spec 102): a page that a link opens, which asks a short name, joins the host
   over the collaboration's connection, and then shows the shared drawing in the shell the IDE is drawn by, with the
   canvas, the Toolbox, the Properties and the Problems alone (portal.ts, guest); the Problems list what the checks at the
   host found in what is shared. Where the host shares an area or a group, the page
   shows the Explorer too, with the items the host shares and the ones above them, which do not open. Nothing of the
   host's computer is read: the documents and every change arrive over the connection, and Undo and Redo are carried
   out by the host. */
import '../given/symbols';
import { READS, toolsGiven } from './tools-given';
import { offerTools, toolsTaken } from './tools-sent';
import { highlight } from '../../../tools/base/library-designers/0.0.1/code/highlight';
import { h, type ComponentChild } from 'preact';
import { $, elementOf } from '../portal/dom';
import { pageReady } from '../portal/nav';
import { startPage } from '../portal/page';
import { failed } from '../portal/ide/failed';
import { says, type Portal } from '../portal/ide/window/portal';
import type { Item } from '../portal/ide/types';
import { toolChanged } from '../portal/ide/state';
import { startShell } from '../portal/ide/window/shell';
import { personal, Storage } from '../../storage';
import { guestServer, GuestBackend, ScopeGuestBackend, type Welcomed } from './shared-view';
import { connectingOf, DEFAULT_CONNECTING } from '../../storage/collaborate/wire';
import { ENDED_WORDS } from '../../storage/collaborate/guest';
import { GuestCollaboration } from '../../storage/collaborate/guest/guest-collaboration';
import { linkOf } from '../../storage/collaborate/link';
import { nameOk, type Crumb } from '../../storage/collaborate/protocol';
import { BASE_TOOLS, PAGE_TOOLS } from '../../loader/client/page-tools';
import { languagesReady, loadKindsOf, onToolArrivedOf, propertiesOf, viewsOf } from '../../loader/client/page-views';
import { CannotJoin, Joining, JoinForm } from './forms.tsx';
/* what the base adds to the page, from its packages (toolsGiven) */
const PARTS = BASE_TOOLS.parts;
/* the views of the user portal's tools: a guest's items have no menu */
const {
  viewOf,
  showsOf,
  addedOf,
  addedByOf,
  keptOf,
  ownTextOf,
  textFileOf,
  thumbOf,
  besideOf,
  settingsOf,
  namedTools,
  looks,
} = viewsOf(PAGE_TOOLS, true);
import type { GuestPresenceOf } from '../contract/page-parts';
import { present } from '../../platform/present';

/* how each kind of item is shared, as the tools this page is given say (their collaborate/ folders), and the presence
   it draws of the others, as collaborate's part draws it (etalii.adp spec 113): the parts come from their packages
   (toolsGiven), so they are asked for once they are here */
const formOf: NonNullable<(typeof PARTS)[number]['formOf']> = (...asked) =>
  PARTS.find(one => one.formOf)?.formOf?.(...asked);
const presenceOf = (): (typeof PARTS)[number]['guest'] => PARTS.find(one => one.guest)?.guest;

const WORDS = {
  form: 'This link is not complete. Ask for the link again, and open it whole.',
  version: 'This link was made by another version of Plicea. Open it again once both are the same version.',
  connecting: 'Connecting to the host…',
  tool: 'Getting what is shared…',
  name: 'A name is one to twenty characters.',
  none: 'This page shares nothing: it was made without collaboration.',
};

let storage: Storage | undefined;
let backend: GuestBackend | undefined;
/* the backend where a hierarchy is shared */
let scope: ScopeGuestBackend | undefined;
let presence: GuestPresenceOf | undefined;

const step = (what: ComponentChild): void => {
  $('#co-step').replaceChildren(elementOf(h('div', null, what)));
};

/* the drawing cannot be shown, or no longer: the page says why, and holds nothing of it (FR-013) */
function cannot(words: string): void {
  backend?.forget();
  backend = undefined;
  scope?.forget();
  scope = undefined;
  storage = undefined;
  $('#v-ide').hidden = true;
  $('#v-join').hidden = false;
  step(h(CannotJoin, { words }));
}

async function join(parts: { room: string; link: string; host: string }, name: string): Promise<void> {
  step(h(Joining, { words: WORDS.connecting }));
  /* the tools of the user portal come from their packages (etalii.adp spec 116, part I) */
  try {
    await toolsGiven;
  } catch (error) {
    cannot(`The tools could not be loaded: ${(error as Error).message}`);
    return;
  }
  const { wireOf } = await import('../../storage/collaborate/channel');
  const wire = wireOf(parts.room, connectingOf(location.search) ?? DEFAULT_CONNECTING);
  let trail: readonly Crumb[] = [];
  let shown = false;
  wire.onTrouble((_where, words) => {
    if (!shown) {
      step(h(Joining, { words }));
    }
  });
  const guest = new GuestCollaboration(wire, parts.host, formOf, {
    runs: kind => PAGE_TOOLS.versionOf(kind) ?? BASE_TOOLS.versionOf(kind),
    trail: crumbs => void (trail = crumbs),
    roster: participants => presence?.roster(participants),
    presence: (by, doing) => presence?.presence(by, doing),
    access: access => {
      backend?.access(access);
      scope?.access(access);
      presence?.changed();
      if (shown) {
        toolChanged({ view: true, sheet: true });
      }
    },
    findings: found => (scope ?? backend)?.findings(found),
    labels: labels => backend?.told(labels),
    docLabels: (doc, labels) => scope?.told(doc, labels),
    items: items => {
      if (scope) {
        scope.items(items);
        return;
      }
      const made = new ScopeGuestBackend(
        items,
        {
          changed: (after, label, doc, from) => {
            guest.changed(after, label, doc, from);
          },
          undo: (redo, doc) => {
            guest.undo(redo, doc);
          },
          ask: (name, args, doc) => guest.ask(name, args, doc),
        },
        guestServer(toolsTaken()),
      );
      scope = made;
      made.access(guest.access);
      storage = new Storage(made);
      shown = true;
      says(portalOf(present(presence, 'presence'), made));
      void show();
    },
    lacks: lacking => {
      offerTools(guest, lacking, {
        step,
        loads: () => {
          step(h(Joining, { words: WORDS.tool }));
        },
        cannot,
      });
    },
    refused: (code, message) => {
      if (!shown || code === 'link' || code === 'version' || code === 'full') {
        cannot(message);
      } else {
        failed(message);
      }
    },
    ended: why => {
      shown = false;
      /* a guest the host disconnected does not come back by this link (FR-032) */
      if (why === 'disconnected') {
        personal.set({ disconnectedFrom: [...(personal.get().disconnectedFrom ?? []), parts.link].slice(-20) });
      }
      cannot(ENDED_WORDS[why]);
    },
    drawing: (drawing, identity, form) => {
      if (scope) {
        scope.shown(drawing, identity, form);
        return;
      }
      if (backend) {
        backend.shown(drawing);
        return;
      }
      const welcomed: Welcomed = { identity, drawing, trail, form };
      backend = GuestBackend.open(
        welcomed,
        {
          changed: (after, label, from) => {
            guest.changed(after, label, undefined, from);
          },
          undo: redo => {
            guest.undo(redo);
          },
          ask: (name, args) => guest.ask(name, args),
        },
        guestServer(toolsTaken()),
      );
      backend.access(guest.access);
      storage = new Storage(backend);
      shown = true;
      void show();
    },
  });
  presence = presenceOf()?.(guest);
  if (!presence) {
    cannot(WORDS.none);
    return;
  }
  says(portalOf(presence));
  /* leaving the page leaves the collaboration */
  addEventListener('pagehide', () => void guest.leave());
  guest.join(parts.link, name);
}

/* What the page says of itself: the canvas, the Toolbox and the Properties of one shared document, and where a
   hierarchy is shared the Explorer as well, with the items that open; an item has no menu here. */
function portalOf(presence: GuestPresenceOf, scoped?: ScopeGuestBackend): Portal {
  return {
    panels: scoped
      ? ['explorer', 'properties', 'toolbox', 'problems', 'console']
      : ['properties', 'toolbox', 'problems'],
    canvas: !!scoped,
    single: true,
    guest: true,
    storage: () => present(storage, 'storage'),
    collaborate: presence.collaborate,
    ...(presence.whereabouts ? { whereabouts: presence.whereabouts } : {}),
    views: {
      viewOf,
      showsOf,
      addedOf,
      addedByOf,
      keptOf,
      ownTextOf,
      textFileOf,
      thumbOf,
      besideOf,
      settingsOf,
      namedTools,
      looks,
    },
    properties: propertiesOf(PAGE_TOOLS),
    languages: PAGE_TOOLS.languages,
    languagesReady,
    highlight,
    reads: READS,
    loadKinds: loadKindsOf(PAGE_TOOLS),
    onToolArrived: onToolArrivedOf(PAGE_TOOLS),
    /* the Toolbox, the Properties, the Problems and the Console are the tool windows of ide-toolbox,
       ide-properties, ide-problems and ide-console, whose tools say what of an output a guest may look at: the guest's page is given those parts alone */
    parts: PARTS.filter(
      one =>
        one.toolbox ?? one.problems ?? one.drawn?.some(({ window }) => window === 'properties' || window === 'console'),
    ),
    ...(scoped ? { itemMenu: () => [], opens: (item: Item) => scoped.opens(item.id) } : {}),
  };
}

/* the drawing is here: it shows in the shell */
async function show(): Promise<void> {
  document.documentElement.classList.add('guest');
  document.documentElement.classList.toggle('scoped', !!scope);
  $('#v-join').hidden = true;
  $('#v-ide').hidden = false;
  await startShell();
}

function start(): void {
  startPage();
  $('#v-ide').hidden = true;
  const parts = linkOf(location.hash);
  if ('wrong' in parts) {
    cannot(WORDS[parts.wrong]);
    pageReady();
    return;
  }
  if (personal.get().disconnectedFrom?.includes(parts.link)) {
    cannot(ENDED_WORDS.disconnected);
    pageReady();
    return;
  }
  step(h(JoinForm, { name: personal.get().collaborateName ?? '' }));
  const field = $<HTMLInputElement>('#co-name');
  $('#joinForm').addEventListener('submit', event => {
    event.preventDefault();
    const name = field.value.trim();
    if (!nameOk(name)) {
      const message = $('#co-msg');
      message.textContent = WORDS.name;
      message.hidden = false;
      return;
    }
    personal.set({ collaborateName: name });
    void join(parts, name);
  });
  field.focus();
  pageReady();
}

start();
