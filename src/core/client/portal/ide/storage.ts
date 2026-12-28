/* The stores the IDE page reads, once they are open: storage for what every page shares, project for the project the
   page shows. With them, the one way the page carries out a command and says what came of it. */
import { ignored } from '../../../log';
import { reason } from '../dialogs/reason';
import { toast } from '../dialogs/popups';
import { Refused, visit, type Done, type ProjectStorage, type Storage } from '../../../storage';
import { connect } from '../connect';
import { pagePortal } from './window/portal';
import { failed } from './failed';

let connected: Storage;
export const pageStorage = (): Storage => connected;
let opened: ProjectStorage;
export const openedProject = (): ProjectStorage => opened;
/* the same where a page may show before any project is open */
export const projectIfOpen = (): ProjectStorage | undefined => opened;

/* Connects, and opens the project the visit remembers, or the one that was open last. False when there is none to
   open. */
export async function openStorage(): Promise<boolean> {
  const portal = pagePortal();
  connected = portal.storage ? portal.storage() : await connect(portal.inPage);
  await Promise.all([
    pageStorage().catalogue.load(),
    pageStorage().catalogue.loadIcons(),
    pageStorage().identity.load(),
    pageStorage().projects.load(),
  ]);
  /* a page that shows the one project of its storage remembers none */
  const all = pageStorage().projects.list.map(project => project.id);
  const ids = pagePortal().single ? all : [visit.get('project'), pageStorage().projects.lastOpenedId, ...all];
  for (const id of new Set(ids)) {
    if (!id) {
      continue;
    }
    try {
      /* the page reads the levels it shows beside the items the stores name, and waits for both (main.ts) */
      opened = await pageStorage().open(id, false);
      if (!pagePortal().single) {
        visit.set('project', id);
      }
      return true;
    } catch (error) {
      if (!(error instanceof Refused)) {
        throw error;
      }
    }
  }
  return false;
}

/* what the page does itself where a refusal offers a step that asks something first, by the name of its call */
const asking = new Map<string, () => void>();
export const onAction = (method: string, ask: () => void): void => void asking.set(method, ask);

/* shows why something was not done, in the Problems (failed.ts); a refusal that offers another step gets a button for it */
export function refused(error: unknown): void {
  const ask = error instanceof Refused ? asking.get(error.actionMethod) : undefined;
  if (ask && error instanceof Refused) {
    failed(error.message, { label: error.actionLabel, run: ask });
    return;
  }
  const again = error instanceof Refused && error.actionMethod ? openedProject().action(error.actionMethod) : null;
  if (again && error instanceof Refused) {
    failed(error.message, {
      label: error.actionLabel,
      run: () => {
        void act(again());
      },
    });
  } else {
    failed(reason(error));
  }
}

/* What changes the documents of the project has its turn, one after the other: the edits of the tools, and what
   takes a change back or carries it out again. Each starts when the one before it was answered, so it is made on
   what that one left, and none is written on what was held before an answer that is still on its way: a change made
   right after an Undo would be refused as written on what somebody else changed. */
let turns: Promise<unknown> = Promise.resolve();
/* how many of them have not had their turn to its end yet */
let waiting = 0;
/* Runs a change after the ones before it, so that the changes of the storage reach it in the order they were made. */
export function inTurn<T>(run: () => Promise<T>): Promise<T> {
  waiting++;
  const done = turns.then(run).finally(() => waiting--);
  turns = done.catch(ignored('client/portal/ide/storage'));
  return done;
}
/* whether a change is on its way that the history does not hold yet, as what a field handed over as it was left for
   the Edit menu: Undo is offered for it */
export const turnsWaiting = (): boolean => waiting > 0;

/* what the page does where a command left files in conflict: it asks what becomes of them */
let conflicts: (() => void) | null = null;
export const onConflicts = (ask: () => void): void => void (conflicts = ask);

/* Carries out a command and shows the words it answers with. Gives the answer, or null when it was refused or the
   storage did not answer; the reason is shown then. A command that leaves files in conflict where none was, as a
   merge that stopped, has the page ask about them. */
export async function act<T extends Done>(command: Promise<T>): Promise<T | null> {
  /* conflicts that were there before git said anything are none this command left */
  const before = !openedProject().git.known || openedProject().git.conflicts.length;
  try {
    const done = await command;
    if (done.message) {
      toast(done.message);
    }
    return done;
  } catch (error) {
    refused(error);
    return null;
  } finally {
    if (!before && openedProject().git.conflicts.length) {
      conflicts?.();
    }
  }
}
