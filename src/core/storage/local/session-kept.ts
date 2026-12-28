/* What a page keeps for as long as it is open: what was copied, and the wizard. */
import { area } from '../../browser-kept';
import { KEPT_UNDER } from '../local';
import { log } from '../../log';

/* A page of the administration portal keeps the administrator's sign-in, under a name of its own: the two portals can
   be one address, and a sign-in of one is nothing to the other (spec 101). Such a page says on its first element that
   its storage is the administration portal's. */
const page = typeof document === 'undefined' ? undefined : document;
const SESSION =
  page?.documentElement.dataset.storage === 'admin' ? `${KEPT_UNDER}admin-session` : `${KEPT_UNDER}session`;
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
