/* The session of a language: whether the person trusts it, whether it runs, and what it remembers. */
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import type { LanguageSaid, LanguageStateOf, LanguageTrust } from '../served';
import {
  IDLE_MS,
  type Session,
  endsSession,
  isWindows,
  keepsSession,
  keyOf,
  sessionAt,
  tellState,
  uriIn,
} from './sessions';
import { end, touch, unmarked } from './program-session';
import { start } from './open-documents';
import { io } from '../tool';
import { ignored } from '../../../../../core/log';

/* ---- what the calls ask ----------------------------------------------------------------------------------------- */

/** What a call needs of its host to reach the session of its language in the project. */
export type LanguageHost = Pick<
  ToolServiceHost,
  | 'project'
  | 'where'
  | 'push'
  | 'found'
  | 'forgets'
  | 'follows'
  | 'io'
  | 'setting'
  | 'offered'
  | 'worker'
  | 'settingsSchemas'
  | 'ownName'
  | 'text'
  | 'names'
  | 'trust'
>;

/** How a session learns whether the person who asks trusts the project: by what they answered (ToolServiceHost.trust),
    and not where they were not asked, or where the host has no trust to ask, as one a test made by hand. */
const answeredOf = async (host: LanguageHost): Promise<boolean> => (await host.trust?.answered()) === true;
let trustOf: (host: LanguageHost) => Promise<boolean> = answeredOf;
/** Has the sessions learn it as they do by themselves again, after a test had them learn it another way. */
export const trustAsAnswered = (): void => void (trustOf = answeredOf);
export const trustBy = (asks: typeof trustOf): void => void (trustOf = asks);

/** The session of a language in the project of a call, made where there is none; it is not started by being asked for. */
export function sessionOf(said: LanguageSaid, host: LanguageHost): Session {
  const root = host.where?.root ?? '';
  const at = host.where?.at ?? '';
  const key = keyOf(host.project, said.name, at);
  let session = sessionAt(key);
  if (!session) {
    session = {
      key,
      said,
      project: host.project,
      root,
      at,
      host,
      state: 'resting',
      offers: [],
      pulls: false,
      sources: new Map(),
      pulled: new Map(),
      open: new Map(),
      marks: new Map(),
      raw: new Map(),
      pieces: false,
      looks: new Map(),
      restarts: [],
      ending: false,
      heard: [],
      idleMs: IDLE_MS,
      trusted: () => trustOf(host),
    };
    keepsSession(key, session);
    const made = session;
    made.unfollow = host.follows?.(
      paths => {
        changedOnDisk(made, paths);
      },
      () => {
        /* its project closed */
        if (sessionAt(key) === made) {
          endsSession(key);
          end(made, 'resting');
        }
      },
    );
  }
  /* the newest call's host is the one that is asked from then on: its settings are the person's who asks now */
  session.host = host;
  return session;
}

/* files of the project changed on disk: a running language service is told, and one that rests wakes where it said
   something of one of them, which may no longer hold */
function changedOnDisk(session: Session, paths: readonly string[]): void {
  const served = paths.filter(path => {
    const name = path.toLowerCase();
    return (
      (!session.at || path.startsWith(`${session.at}/`)) && session.said.endings.some(ending => name.endsWith(ending))
    );
  });
  if (!served.length) {
    return;
  }
  if (session.state === 'running' && session.client) {
    session.client.tell('workspace/didChangeWatchedFiles', {
      changes: served.flatMap(path => {
        const uri = uriIn(session, path);
        return uri ? [{ uri, type: 2 }] : [];
      }),
    });
  } else if (session.state === 'resting' && served.some(path => session.marks.has(path))) {
    start(session).catch(ignored('ide-language/session-of'));
  }
}

/* has the session run, where it may: started where it rests, waited for where it starts */
export async function running(session: Session): Promise<boolean> {
  const idle = Number(await session.host.setting('idle'));
  session.idleMs = Number.isFinite(idle) && idle >= 1 ? idle * 60_000 : IDLE_MS;
  if (
    session.state === 'resting' ||
    session.state === 'not-installed' ||
    session.state === 'off' ||
    session.state === 'untrusted'
  ) {
    await start(session);
  } else if (session.starting) {
    await session.starting;
  }
  if (session.state === 'running') {
    touch(session);
    return true;
  }
  return false;
}

/* what the person who asks answered about trusting the project */
async function trustSaid(host: LanguageHost): Promise<LanguageTrust> {
  const answered = await host.trust?.answered();
  return answered === undefined ? 'unasked' : answered ? 'trusted' : 'refused';
}

/** Keeps what a person answered about trusting the project, and brings the language in step with it: its service
    starts where it waited for the answer and has files open, and ends where the trust was taken back. Only a call a
    page of the person makes can answer (ToolServiceHost.trust). */
export async function languageTrust(said: LanguageSaid, host: LanguageHost, trusted: boolean): Promise<void> {
  const answer = host.trust?.answer;
  if (!answer) {
    throw new Error(
      'Only the person whose computer this is answers whether a project is trusted, on a page of Plicea.',
    );
  }
  await answer(trusted);
  const session = sessionOf(said, host);
  const was = session.state;
  await settled(session);
  if (session.state !== was) {
    tellState(session);
  }
}

/** The state of a language's service in the project, without starting it. */
export async function languageState(said: LanguageSaid, host: LanguageHost): Promise<LanguageStateOf> {
  const session = sessionOf(said, host);
  await settled(session);
  let memory: number | undefined;
  if (session.pid !== undefined && session.state === 'running') {
    memory = await memoryOf(session.pid, host).catch(ignored('ide-language/session-of'));
  }
  return {
    name: said.name,
    state: session.state,
    ...(session.why ? { why: session.why } : {}),
    ...(session.version ? { version: session.version } : {}),
    ...(memory ? { memory } : {}),
    offers: session.state === 'running' ? session.offers : [],
    ...(said.program?.runsCode ? { trust: await trustSaid(host) } : {}),
  };
}

/* Brings a session in step with the settings of its tool, which may have changed since it was started or refused: one
   that is switched off or whose program is gone is ended, and one that was off or had no program is started again where
   it has files open. A
   page asks how a language is when its settings were kept, so the status bar follows them. */
async function settled(session: Session): Promise<void> {
  const was = session.state;
  const { program } = session.said;
  if (
    program?.runsCode &&
    was !== 'untrusted' &&
    was !== 'off' &&
    was !== 'not-installed' &&
    !(await session.trusted())
  ) {
    /* the trust was taken back: its program ends, and what it found leaves */
    end(
      session,
      'untrusted',
      `The ${session.said.name} language service can run code of this project, so it starts only once you trust the project.`,
    );
    unmarked(session);
    return;
  }
  if (was === 'off' || was === 'not-installed' || (was === 'untrusted' && (await session.trusted()))) {
    if (session.open.size) {
      await start(session);
      if (session.state !== was && session.state !== 'starting' && session.state !== 'running') {
        tellState(session);
      }
    }
  } else if (was !== 'untrusted' && (await session.host.setting('on')) === false) {
    end(session, 'off', `The ${session.said.name} language service is switched off in its settings.`);
  } else if (was === 'running' || was === 'resting' || was === 'stopped') {
    /* its program was taken away, as with Remove in its settings: it is ended and says why */
    const gone = await session.said.program?.find(session.host).then(
      () => undefined,
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );
    if (gone !== undefined && session.state === was) {
      end(session, 'not-installed', gone);
    }
  }
}

/* the tool that asks the system how much memory a program uses: the IDE's own part, which declares the commands */
export const self = { named: { label: 'Languages' }, io };
async function memoryOf(pid: number, host: LanguageHost): Promise<number | undefined> {
  const { where } = host;
  if (!where) {
    return undefined;
  }
  const io = host.io(self);
  const within = { root: where.root, timeoutMs: 3000 };
  if (isWindows(where.root)) {
    const ran = await io.run('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], within);
    const kilobytes = /"([\d.,\s]+) K"/.exec(ran.out)?.[1]?.replace(/\D/g, '');
    return kilobytes ? Number(kilobytes) * 1024 : undefined;
  }
  const ran = await io.run('ps', ['-o', 'rss=', '-p', String(pid)], within);
  const kilobytes = Number(ran.out.trim());
  return Number.isFinite(kilobytes) && kilobytes > 0 ? kilobytes * 1024 : undefined;
}
