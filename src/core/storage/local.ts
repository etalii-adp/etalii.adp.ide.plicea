import { perhaps } from '../platform/present';
import { log } from '../log';
/* What is kept in this browser and nowhere else, and can be read before the first paint: the visit (which page was
   left, which backend the visit uses, which project is open, which projects were made in it), a person's own
   settings (theme, sizes, animation), and the token of a sign-in. Both answer at once, so the script in the head of every page can use them;
   everything else of the storage is asked from a backend. */

export type Theme = 'dark' | 'light';
export type SizeVar = '--fs' | '--row';
/* how "Update Project" takes in what the remote has, where the person said not to be asked again */
export type UpdateMethod = 'merge' | 'rebase';
/* a person's own settings; a setting that is not there follows the system or the style sheet */
export interface Personal {
  theme?: Theme | null;
  '--fs'?: string;
  '--row'?: string;
  anim?: boolean;
  /* not there where "Update Project" asks every time */
  update?: UpdateMethod;
  /* how a push that was rejected updates before it pushes again; not there where "Push Rejected" asks every time */
  pushRejected?: UpdateMethod;
  /* the short name this browser last joined a collaboration with (spec 102, FR-036) */
  collaborateName?: string;
  /* how a collaboration connects, where the person set it (spec 102, R11): each list empty and no TURN server leave
     the default in place */
  collaborate?: {
    relays?: string[];
    stun?: string[];
    turn?: { url: string; username: string; credential: string };
  };
  /* the links this browser was disconnected from, by their code, which it does not join by again (FR-032) */
  disconnectedFrom?: string[];
  /* the person's own level of the settings of the Settings dialog (layers.proto), by key, each as JSON text */
  values?: Record<string, string>;
}

/* what a visit remembers from one page to the next */
export type VisitKey =
  'from' | 'transition' | 'backend' | 'service' | 'project' | 'made' | 'git-relay' | 'git-commit' | 'signed-out';

/* every name this browser keeps something of Plicea under begins so */
const KEPT_UNDER = 'plicea-';
const VISIT = KEPT_UNDER;
const PERSONAL = `${KEPT_UNDER}prefs`;
/* set while the storage was asked to keep a change of the settings and has not answered yet */
const UNSENT = `${KEPT_UNDER}prefs-unsent`;
/* where the animation setting was kept before it joined the others */
const LEGACY_ANIM = 'adp-ide-anim';

/* a storage of the browser by its name, or nothing where the browser keeps it from the page */
const area = (name: 'sessionStorage' | 'localStorage'): Storage | null => {
  try {
    return perhaps(globalThis[name]) ?? null;
  } catch {
    return null;
  }
};

/* What the pages kept under the names they had before Plicea was named (adp-hosted-...) is kept under Plicea's from the
   first page that loads this: the settings, the layouts, the sign-ins, what was copied and the visit. A name already
   kept under Plicea's wins, and the former name is removed either way. */
export const FORMERLY_UNDER = 'adp-hosted-';
/* Moves what was kept in the browser under former names to the names used now. */
export function moveFormerNames(): void {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      const store = area(name);
      if (!store) {
        continue;
      }
      const former = Array.from({ length: store.length }, (_, at) => store.key(at)).filter(
        (key): key is string => !!key?.startsWith(FORMERLY_UNDER),
      );
      for (const key of former) {
        const now = KEPT_UNDER + key.slice(FORMERLY_UNDER.length);
        const value = store.getItem(key);
        if (store.getItem(now) === null && value !== null) {
          store.setItem(now, value);
        }
        store.removeItem(key);
      }
    } catch (error) {
      /* storage is off, or full: what was kept stays where it was */
      log.debug('storage/local', 'An error was let go', error);
    }
  }
}
moveFormerNames();

/* the visit: kept as long as the tab is, and lost without harm where the browser keeps nothing */
export const visit = {
  get(key: VisitKey): string {
    try {
      return area('sessionStorage')?.getItem(VISIT + key) ?? '';
    } catch {
      return '';
    }
  },
  set(key: VisitKey, value: string): void {
    try {
      area('sessionStorage')?.setItem(VISIT + key, value);
    } catch (error) {
      /* nothing to remember it in: the next page starts without it */
      log.debug('storage/local', 'An error was let go', error);
    }
  },
};

let known: Personal | null = null;
function read(): Personal {
  const store = area('localStorage');
  let found: Personal = {};
  try {
    found = (JSON.parse(store?.getItem(PERSONAL) ?? 'null') as Personal | null) ?? {};
  } catch (error) {
    /* unreadable: the defaults stand */
    log.debug('storage/local', 'An error was let go', error);
  }
  try {
    const kept = store?.getItem(LEGACY_ANIM);
    if (found.anim === undefined && kept != null) {
      found.anim = kept === '1';
    }
  } catch (error) {
    /* storage is off */
    log.debug('storage/local', 'An error was let go', error);
  }
  return found;
}

const keep = (): void => {
  try {
    area('localStorage')?.setItem(PERSONAL, JSON.stringify(known));
  } catch (error) {
    /* storage is off: the choice lasts as long as the page */
    log.debug('storage/local', 'An error was let go', error);
  }
};
/* who is told of a setting the person changed here, and who of settings that arrived from the storage */
const changed = new Set<(settings: Personal) => void>();
const arrived = new Set<() => void>();

/* A person's settings as this browser has them. Where the storage keeps them as well, its copy wins: this one is what
   a page is painted with before the storage has answered. */
export const personal = {
  get(): Personal {
    return (known ??= read());
  },
  set(change: Personal): void {
    known = { ...personal.get(), ...change };
    keep();
    for (const listener of changed) {
      listener(known);
    }
  },
  /* the settings as the storage keeps them take the place of the ones here */
  take(settings: Personal): void {
    const before = JSON.stringify(personal.get());
    known = settings;
    keep();
    if (JSON.stringify(known) !== before) {
      for (const listener of arrived) {
        listener();
      }
    }
  },
  /* Whether a change made here was sent to the storage and not yet kept there. A page that went away before the
     storage answered, as one that is reloaded right after its Settings dialog closed, leaves it set: the next page then
     sends its copy again rather than take the storage's older one in its place. */
  unsent(): boolean {
    try {
      return area('localStorage')?.getItem(UNSENT) === '1';
    } catch {
      return false;
    }
  },
  sending(on: boolean): void {
    try {
      if (on) {
        area('localStorage')?.setItem(UNSENT, '1');
      } else {
        area('localStorage')?.removeItem(UNSENT);
      }
    } catch (error) {
      /* storage is off: the storage's copy wins, as it did */
      log.debug('storage/local', 'An error was let go', error);
    }
  },
  /* told when the person changed a setting in this page */
  onSet(listener: (settings: Personal) => void): void {
    changed.add(listener);
  },
  /* told when the settings were replaced by the storage's own */
  onTaken(listener: () => void): void {
    arrived.add(listener);
  },
};

/* Where the tool windows were when a window of the IDE last laid them out: which place each is docked at and which
   each place shows. It is a guess at how the next window opens, for what the page shows while it waits for its project
   (ide/skeleton.ts); the project's own layout comes with the project. Each page keeps its own, as the pages of the two
   portals have tool windows of their own. */
export interface LastLayout {
  docks: Record<string, string>;
  active: Record<string, string>;
}
const LAYOUT = `${KEPT_UNDER}layout-${typeof document === 'undefined' ? '' : (document.documentElement.dataset.page ?? '')}`;
export const lastLayout = {
  get(): LastLayout | null {
    try {
      const kept = JSON.parse(area('localStorage')?.getItem(LAYOUT) ?? 'null') as LastLayout | null;
      return kept && typeof kept.docks === 'object' && typeof kept.active === 'object' ? kept : null;
    } catch {
      return null;
    }
  },
  set(layout: LastLayout): void {
    try {
      area('localStorage')?.setItem(LAYOUT, JSON.stringify(layout));
    } catch (error) {
      /* storage is off: the next window starts as a new one does */
      log.debug('storage/local', 'An error was let go', error);
    }
  },
};

/* How a person looks at an item in this browser, which a tool keeps here and nowhere else, as the filter of a prompt
   queue (etalii.adp spec 111, FR-037): under a name the tool makes of the item's id, as plain data. Nothing, null or
   storage that is off is no look. */
const LOOKS = `${KEPT_UNDER}look-`;
export const looks = {
  get(name: string): unknown {
    try {
      return JSON.parse(area('localStorage')?.getItem(LOOKS + name) ?? 'null') as unknown;
    } catch {
      return null;
    }
  },
  set(name: string, look: unknown): void {
    try {
      if (look === null || look === undefined) {
        area('localStorage')?.removeItem(LOOKS + name);
      } else {
        area('localStorage')?.setItem(LOOKS + name, JSON.stringify(look));
      }
    } catch (error) {
      /* storage is off: the look lasts as long as the page */
      log.debug('storage/local', 'An error was let go', error);
    }
  },
};

/* The version of the desktop app the person put off, and until when (app-updates.ts): a day with "Remind Me Later",
   for good with "Skip This Update". It is kept in this browser, so that the app's next start keeps it out of sight
   too; a newer version shows at once. */
const UPDATE_LATER = `${KEPT_UNDER}update-later`;
/* the last moment a Date holds */
const FOR_GOOD = 8.64e15;
export const updateLater = {
  /* whether this version is put off now */
  holds(version: string): boolean {
    try {
      const kept = JSON.parse(area('localStorage')?.getItem(UPDATE_LATER) ?? 'null') as {
        version?: string;
        until?: number;
      } | null;
      return kept?.version === version && (kept.until ?? 0) > Date.now();
    } catch {
      return false;
    }
  },
  /* nothing put off: the person asked for what is new (Help, Check for Updates) */
  clear(): void {
    try {
      area('localStorage')?.removeItem(UPDATE_LATER);
    } catch (error) {
      log.debug('storage/local', 'An error was let go', error);
    }
  },
  skip(version: string): void {
    updateLater.set(version, FOR_GOOD - Date.now());
  },
  set(version: string, forMs: number): void {
    try {
      area('localStorage')?.setItem(UPDATE_LATER, JSON.stringify({ version, until: Date.now() + forMs }));
    } catch (error) {
      /* nothing to keep it in: it shows again at the next start */
      log.debug('storage/local', 'An error was let go', error);
    }
  },
};

/* A page of the administration portal keeps the administrator's sign-in, under a name of its own: the two portals can
   be one address, and a sign-in of one is nothing to the other (spec 101). Such a page says on its first element that
   its storage is the administration portal's. */
const SESSION =
  typeof document !== 'undefined' && document.documentElement.dataset.storage === 'admin'
    ? `${KEPT_UNDER}admin-session`
    : `${KEPT_UNDER}session`;
const ended = new Set<() => void>();
/* The sign-in of a storage that has accounts: the token it gave, which the page sends with its hello from then on. It
   is kept for the tab, or for this browser where the person asked to stay signed in on this computer. The password is
   never kept. */
export const session = {
  get(): string {
    try {
      return area('sessionStorage')?.getItem(SESSION) ?? area('localStorage')?.getItem(SESSION) ?? '';
    } catch {
      return '';
    }
  },
  set(token: string, stay: boolean): void {
    session.clear();
    try {
      area(stay ? 'localStorage' : 'sessionStorage')?.setItem(SESSION, token);
    } catch (error) {
      /* nothing to keep it in: the sign-in lasts as long as the page */
      log.debug('storage/local', 'An error was let go', error);
    }
  },
  clear(): void {
    for (const name of ['sessionStorage', 'localStorage'] as const) {
      try {
        area(name)?.removeItem(SESSION);
      } catch (error) {
        /* nothing was kept */
        log.debug('storage/local', 'An error was let go', error);
      }
    }
  },
  /* the storage says nobody is signed in any more: the token is dropped, and the page is told */
  end(): void {
    session.clear();
    for (const listener of ended) {
      listener();
    }
  },
  onEnded(listener: () => void): void {
    ended.add(listener);
  },
};

const COPIED = `${KEPT_UNDER}copied`;
/* What was copied in a tool: what it is of, the document it was copied from, the lines a file would hold of it, and
   the document it was pasted into last and how often, so that another paste there goes a step further. */
export interface Copied {
  of: string;
  from: string;
  lines: string[];
  into?: string;
  times?: number;
}
const isCopied = (value: unknown): value is Copied => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { of, from, lines, into, times } = value as Record<string, unknown>;
  return (
    typeof of === 'string' &&
    typeof from === 'string' &&
    Array.isArray(lines) &&
    lines.every(line => typeof line === 'string') &&
    (into === undefined || typeof into === 'string') &&
    (times === undefined || typeof times === 'number')
  );
};
let copiedHere: Copied | null = null;
/* What was copied, kept in the memory of the window and in the local storage of the browser, so that another tab of
   the browser pastes it (spec 100, research R15). What the browser keeps is what was copied last in any tab, so it
   is read first; where the browser keeps nothing, or what it keeps is no such thing, the window has what it copied
   itself. */
export const copied = {
  get(of: string): Copied | null {
    let found = copiedHere;
    try {
      const kept: unknown = JSON.parse(area('localStorage')?.getItem(COPIED) ?? 'null');
      if (isCopied(kept)) {
        found = kept;
      }
    } catch (error) {
      /* nothing that can be read is kept: what the window copied stands */
      log.debug('storage/local', 'An error was let go', error);
    }
    return found?.of === of ? found : null;
  },
  set(what: Copied): void {
    copiedHere = what;
    try {
      area('localStorage')?.setItem(COPIED, JSON.stringify(what));
    } catch (error) {
      /* nothing to keep it in: it is pasted in this window alone */
      log.debug('storage/local', 'An error was let go', error);
    }
  },
};

const WIZARD = `${KEPT_UNDER}wizard`;
/* the name what the New Project wizard keeps is under: one per person, and one where the storage has no accounts */
const wizardName = (person: string): string => (person ? `${WIZARD}-${person}` : WIZARD);
/* What the New Project wizard keeps of a person in this browser, as the text it was written as (etalii.adp spec 125):
   the answers of a wizard that was left and what the last project remembers. Only wizard-kept.ts reads and writes it,
   by the contract it is held to, and it is never sent to the storage. Where the browser keeps nothing, nothing is
   kept and nothing is said. */
export const wizardKept = {
  get(person: string): string | null {
    try {
      return area('localStorage')?.getItem(wizardName(person)) ?? null;
    } catch (error) {
      log.debug('storage/local', 'An error was let go', error);
      return null;
    }
  },
  set(person: string, text: string): void {
    try {
      area('localStorage')?.setItem(wizardName(person), text);
    } catch (error) {
      log.debug('storage/local', 'An error was let go', error);
    }
  },
  remove(person: string): void {
    try {
      area('localStorage')?.removeItem(wizardName(person));
    } catch (error) {
      log.debug('storage/local', 'An error was let go', error);
    }
  },
};
