/* What the page asks of a language: its marks, its fixes and its state. */
import type { LanguageMark, LanguageOffer, LanguageSaid, LanguageState, LanguageStateOf } from './served';
import { type LanguageHost, languageState, running, sessionOf } from './sessions/session-of';
import { MOST_OPEN, type Position, addressOf, endsSession, everySession, uriIn } from './sessions/sessions';
import { start, tellOpen } from './sessions/open-documents';
import { Unanswered } from './sessions/lsp';
import { closes, shown, textOnDisk } from './sessions/again';
import { end, unmarked } from './sessions/program-session';

/** A file shows on a page, or its text was typed in: the language service is told, and started where it rests. */
export async function languageText(
  said: LanguageSaid,
  host: LanguageHost,
  file: string,
  text: string,
  version: number,
): Promise<void> {
  const session = sessionOf(said, host);
  /* an address that is none of the project is refused before anything is kept of it */
  uriIn(session, file);
  const was = session.open.get(file);
  session.open.delete(file);
  session.pulled.delete(file);
  session.open.set(file, {
    version,
    text,
    told: was?.told ?? 0,
    ...(was?.toldText === undefined ? {} : { toldText: was.toldText }),
  });
  for (const oldest of [...session.open.keys()].slice(0, Math.max(0, session.open.size - MOST_OPEN))) {
    languageClosed(said, host, oldest);
  }
  if ((await running(session)) && session.open.get(file)?.version === version && (was?.text !== text || !was.told)) {
    tellOpen(session, file);
  }
}

/** A file no longer shows: the language service is told, where it runs. What it found in the file stands, and follows
    the file from then on as it is on disk (sessions/again.ts). */
export function languageClosed(said: LanguageSaid, host: LanguageHost, file: string): void {
  closes(sessionOf(said, host), file);
}

/** What a session answers an ask of the protocol about a place in a file; undefined where it does not run, does not
    offer it, the text it knows is another than the one asked about, or it does not answer in time. */
export async function languageAsk(
  said: LanguageSaid,
  host: LanguageHost,
  offer: LanguageOffer,
  method: string,
  place: {
    readonly file: string;
    readonly line: number;
    readonly column: number;
    readonly version?: number | undefined;
  },
  more: Readonly<Record<string, unknown>> = {},
  timeoutMs?: number,
): Promise<{ readonly answer: unknown; readonly address: (uri: string) => string | undefined } | undefined> {
  const session = sessionOf(said, host);
  if (!(await running(session)) || !session.offers.includes(offer)) {
    return undefined;
  }
  const open = session.open.get(place.file);
  if (place.version !== undefined && open && open.version !== place.version) {
    return undefined;
  }
  const uri = uriIn(session, place.file);
  const client = session.client;
  if (!uri || !client) {
    return undefined;
  }
  try {
    const answer = await shown(session, place.file, false, () =>
      client.ask(
        method,
        {
          textDocument: { uri },
          position: { line: place.line - 1, character: place.column - 1 },
          ...more,
        },
        timeoutMs === undefined ? {} : { timeoutMs },
      ),
    );
    return { answer, address: one => addressOf(session, one) };
  } catch (error) {
    if (error instanceof Unanswered) {
      return undefined;
    }
    throw error;
  }
}

/** The ways a running language service offers at a place of a file, as it answers them (the protocol's code actions),
    with the way to ask it more of one of them; undefined where it does not run, offers none, or knows another text
    than the one asked about. It is handed back what it found at the place, as it said it. */
export async function languageWays(
  said: LanguageSaid,
  host: LanguageHost,
  place: {
    readonly file: string;
    readonly line: number;
    readonly column: number;
    readonly version?: number | undefined;
  },
): Promise<
  | {
      readonly ways: readonly unknown[];
      readonly address: (uri: string) => string | undefined;
      readonly ask: (method: string, params: unknown) => Promise<unknown>;
    }
  | undefined
> {
  const session = sessionOf(said, host);
  const at = { line: place.line - 1, character: place.column - 1 };
  const before = (one: Position, other: Position): boolean =>
    one.line < other.line || (one.line === other.line && one.character <= other.character);
  const asked = await languageAsk(
    said,
    host,
    'fix',
    'textDocument/codeAction',
    place,
    {
      range: { start: at, end: at },
      context: {
        diagnostics: (session.raw.get(place.file) ?? []).filter(
          one => before(one.range.start, at) && before(at, one.range.end),
        ),
        triggerKind: 1,
      },
    },
    FIX_MS,
  );
  const client = session.client;
  if (!asked || !client) {
    return undefined;
  }
  return {
    ways: Array.isArray(asked.answer) ? (asked.answer as readonly unknown[]) : [],
    address: asked.address,
    ask: (method, params) => client.ask(method, params, { timeoutMs: FIX_MS }),
  };
}
/* how long a language service is given to say its ways, or the change of one: a change of every file takes a while */
const FIX_MS = 30_000;

/** What a language service found, in a file or in every file under a folder; the session is started where it rests. */
export async function languageMarks(
  said: LanguageSaid,
  host: LanguageHost,
  path: string,
): Promise<{
  readonly state: LanguageStateOf;
  readonly marks: ReadonlyArray<LanguageMark & { readonly file: string }>;
}> {
  const session = sessionOf(said, host);
  const under = path.replace(/\/$/, '');
  const marksOf = () =>
    [...session.marks].flatMap(([file, of]) =>
      !under || file === under || file.startsWith(`${under}/`) ? of.map(mark => ({ ...mark, file })) : [],
    );
  /* a file no page shows is looked at for this question; a folder is answered by what was looked at before */
  const marks = (await running(session)) && under ? await shown(session, under, true, marksOf) : marksOf();
  return { state: await languageState(said, host), marks };
}

/** Starts the language service of the project again, as a person asks: what it found before goes with it. */
export async function languageRestart(said: LanguageSaid, host: LanguageHost): Promise<void> {
  const session = sessionOf(said, host);
  if (session.starting) {
    await session.starting;
  }
  if (session.client) {
    end(session, 'resting');
  }
  session.restarts = [];
  unmarked(session);
  session.state = 'resting';
  await start(session);
}

/** Ends every session of a language, as when its tool is switched off or goes: what they found leaves the Problems. */
export function languageDisposed(said: LanguageSaid): void {
  for (const [key, session] of [...everySession()]) {
    if (session.said.name === said.name) {
      endsSession(key);
      session.unfollow?.();
      end(session, 'off');
    }
  }
}

/** The sessions there are, for a test. */
export const languageSessions = (): ReadonlyArray<{
  readonly key: string;
  readonly state: LanguageState;
  readonly pid?: number;
}> => [...everySession()].map(([, { key, state, pid }]) => ({ key, state, ...(pid === undefined ? {} : { pid }) }));

/** The text of a file of the project as the session knows it: what a page shows of it, else what is on disk;
    undefined where it cannot be read. */
export async function languageFile(said: LanguageSaid, host: LanguageHost, file: string): Promise<string | undefined> {
  const session = sessionOf(said, host);
  const open = session.open.get(file);
  if (open) {
    return open.text;
  }
  return textOnDisk(session, file);
}
