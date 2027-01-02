/* What a language service found follows the files it was found in, whether a page shows them or not: each file it looked
   at is followed (src/core/platform/service/follows.ts), and after a change on disk it looks again at those the change
   touches. A file that no page shows is told as open for that, as it is on disk, and closed again. */
import { Changes } from '../../../../../core/platform/service/follows';
import { ignored } from '../../../../../core/log';
import { pathOf } from '../../../ide-debug/0.0.1/public';
import { tellOpen } from './open-documents';
import { pull, READ_MS } from './program-session';
import { self } from './self';
import { type Session, clock, marked, uriIn } from './sessions';

/* the most of a file that is read */
const MOST_BYTES = 2_000_000;

/** The text of a file of the project as it is on disk; undefined where it is not there or is no text. */
export async function textOnDisk(session: Session, file: string): Promise<string | undefined> {
  if (session.host.text) {
    return session.host.text(file);
  }
  const path = pathOf({ root: session.root, at: session.at }, file);
  if (path === undefined) {
    return undefined;
  }
  return session.host
    .io(session.said.program?.tool ?? self)
    .files.read(path)
    .then(
      bytes => (bytes.length > MOST_BYTES ? undefined : new TextDecoder().decode(bytes)),
      () => undefined,
    );
}

/** A file is open no more: the language service is told, where it runs. */
export function closes(session: Session, file: string): void {
  const open = session.open.get(file);
  session.open.delete(file);
  session.pulled.delete(file);
  const uri = uriIn(session, file);
  if (open?.told && uri && session.state === 'running') {
    session.client?.tell('textDocument/didClose', { textDocument: { uri } });
  }
}

/* how long a language service is waited for to say what it found in a file it was shown for one question */
const LOOK_MS = 10_000;

/* Has a running language service know a file of its language that no page shows, for one question (the agent's, which
   asks about files nobody has open): it is told the text as it is on disk, the question is asked, and the file is
   told as closed again. With `found`, the question waits until the service said what it found in the file, or for a
   while. A file a page shows, and one that cannot be read, is asked about as it is. */
export async function shown<R>(
  session: Session,
  file: string,
  found: boolean,
  ask: () => R | Promise<R>,
  waitMs = LOOK_MS,
): Promise<R> {
  const name = file.toLowerCase();
  if (session.open.has(file) || !session.said.endings.some(ending => name.endsWith(ending))) {
    return ask();
  }
  const text = await textOnDisk(session, file);
  if (text === undefined || session.open.has(file) || session.state !== 'running') {
    return ask();
  }
  const mine = { version: 0, text, told: 0 };
  session.open.set(file, mine);
  try {
    let heard: (() => void) | undefined;
    const told = new Promise<void>(done => {
      heard = done;
    });
    if (found) {
      session.looks.set(file, () => heard?.());
    }
    tellOpen(session, file);
    if (found) {
      await Promise.race([told, new Promise<void>(done => clock.later(done, waitMs))]);
    }
    return await ask();
  } finally {
    session.looks.delete(file);
    /* a page that began to show it meanwhile keeps it open */
    if (session.open.get(file) === mine) {
      closes(session, file);
    }
  }
}

/* ---- after a change --------------------------------------------------------------------------------------------- */

/* how long after the last change the files are looked at again: a page that shows one tells its text sooner */
const SETTLE_MS = 500;

/* true for a file the language serves, of the folder the session is of */
const serves = (session: Session, path: string): boolean => {
  const name = path.toLowerCase();
  return (
    (!session.at || path.startsWith(`${session.at}/`)) && session.said.endings.some(ending => name.endsWith(ending))
  );
};

/** Files of the project changed on disk: a running language service is told of those it serves, and what it found in a
    file is found again where the change touches the file, or what it was found with. One that rests wakes for it.
    `running` has the session run, where it may. */
export function changedOnDisk(
  session: Session,
  paths: readonly string[],
  running: (session: Session) => Promise<boolean>,
): void {
  const changes = new Changes(paths);
  const touched = session.follows.touchedBy(changes);
  const told = new Set([
    ...paths.filter(path => serves(session, path)),
    ...[...touched].filter(file => changes.touch(file)),
  ]);
  if (told.size && session.state === 'running') {
    session.client?.tell('workspace/didChangeWatchedFiles', {
      changes: [...told].flatMap(path => {
        const uri = uriIn(session, path);
        return uri ? [{ uri, type: 2 }] : [];
      }),
    });
  }
  for (const file of touched) {
    const was = session.again.get(file);
    const open = session.open.get(file);
    const others = open && new Changes(paths.filter(path => path !== file));
    session.again.set(file, {
      open,
      itself: !!was?.itself || changes.touch(file),
      beside: !!was?.beside || (!!others && session.follows.touchedBy(others).has(file)),
    });
  }
  if (!touched.size) {
    return;
  }
  session.unagain?.();
  session.unagain = clock.later(() => {
    session.unagain = undefined;
    session.looking = (session.looking ?? Promise.resolve())
      .then(() => lookAgain(session, running))
      .catch(ignored('ide-language/again'));
  }, SETTLE_MS);
}

/* whether a session ended, asked anew after each wait */
const over = (session: Session): boolean => !!session.over;

/* looks again at every file that is to be, one after the other */
async function lookAgain(session: Session, running: (session: Session) => Promise<boolean>): Promise<void> {
  const files = [...session.again];
  session.again.clear();
  if (!files.length || over(session)) {
    return;
  }
  const runs = await running(session);
  for (const [file, was] of files) {
    const uri = uriIn(session, file);
    if (!uri || over(session)) {
      continue;
    }
    const text = await textOnDisk(session, file);
    if (text === undefined) {
      /* it is gone: nothing is wrong in it */
      closes(session, file);
      session.follows.forget(file);
      marked(session, uri, []);
    } else if (!runs) {
      /* what it found stands until it runs again */
    } else if (!session.open.has(file)) {
      /* one that still reads the project says nothing until it did */
      await shown(session, file, true, () => undefined, session.until ? READ_MS : LOOK_MS);
    } else if (session.open.get(file) === was.open) {
      lookAtOpen(session, file, uri, was.itself ? text : undefined, was.beside);
    }
  }
}
/* A file a page opened is looked at again with the text it has on disk, where the page told nothing of it since it
   changed, as one that was left for another; and with the text it has where something beside it changed. */
function lookAtOpen(session: Session, file: string, uri: string, text: string | undefined, beside: boolean): void {
  const open = session.open.get(file);
  const { client } = session;
  if (!open || !client) {
    return;
  }
  const other = text !== undefined && text !== open.text;
  if (other) {
    open.text = text;
  }
  if (other || (beside && session.said.builtIn)) {
    tellOpen(session, file);
  } else if (beside && session.pulls && open.told) {
    pull(session, file, uri, client, open.told);
  }
}
