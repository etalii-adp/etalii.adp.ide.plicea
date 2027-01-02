/* A language service that is part of Plicea (etalii.adp spec 126, research R4), spoken to as a program is: it hears
   the messages of the protocol a session writes and answers them, so that everything a session does with a language
   service (the files that are open, what was found in them, the calls of a place, its states) is the same for both.
   The work itself is a tool's worker (src/core/platform/service/tool-work.ts), which the language tool says what to
   ask for a file; this keeps the texts, since a worker is ended when nobody asked it anything for a while. */
import type { ToolWorkers } from '../../../../../core/platform/service/tool-work';
import type { LanguageAsking, LanguageBuiltIn, LanguageOffer, LanguagePosition } from '../served';
import type { Following, Follows } from '../../../../../core/platform/service/follows';
import { ignored } from '../../../../../core/log';

/* the requests of the protocol it answers, by what a language tool offers */
const OFFER_OF: Readonly<Record<string, LanguageOffer>> = {
  'textDocument/hover': 'describe',
  'textDocument/completion': 'complete',
  'textDocument/definition': 'definition',
  'textDocument/references': 'uses',
  'textDocument/rename': 'rename',
};

/** A message of the protocol, as a session writes and reads it. */
export interface BuiltInMessage {
  readonly id?: number | string | null;
  readonly method?: string;
  readonly params?: unknown;
  readonly result?: unknown;
  readonly error?: { readonly code: number; readonly message: string };
}

/** What a built-in language service is made with. */
export interface BuiltInWith {
  readonly builtIn: LanguageBuiltIn;
  readonly worker: ToolWorkers;
  /* the settings and the schemas of the one who asks now */
  host: () => LanguageAsking;
  /* the address of a file from the project's root, by what the protocol names it; undefined for what is no file of it */
  addressOf: (uri: string) => string | undefined;
  /* what each file it checks is checked with, by the address of the file */
  readonly follows: Follows;
  /* what it writes back */
  write: (message: BuiltInMessage) => void;
}

interface Kept {
  text: string;
  /* a check of it runs, and whether its text changed since that began */
  checking: boolean;
  again: boolean;
}

/* the host of a check, which notes each file and folder the check looks at, and the file it is of */
function followed(host: LanguageAsking, following: Following, address: string): LanguageAsking {
  const { text, names } = host;
  following.reads(address);
  return {
    ...host,
    ...(text
      ? {
          text: at => {
            following.reads(at);
            return text(at);
          },
        }
      : {}),
    ...(names
      ? {
          names: folder => {
            following.lists(folder);
            return names(folder);
          },
        }
      : {}),
  };
}

/** A built-in language service: hands it each message a session writes. */
export function builtInService(made: BuiltInWith): { heard: (message: BuiltInMessage) => void; end: () => void } {
  const { builtIn, worker, write } = made;
  const texts = new Map<string, Kept>();
  let over = false;

  /* asks the worker what the language tool says to ask of a file; nothing where the file gets no help */
  const ask = async (
    what: 'check' | LanguageOffer,
    uri: string,
    text: string,
    position?: LanguagePosition,
    more?: Readonly<Record<string, unknown>>,
  ): Promise<unknown> => {
    const address = made.addressOf(uri);
    if (address === undefined) {
      return null;
    }
    const host = what === 'check' ? followed(made.host(), made.follows.begin(address), address) : made.host();
    const request = await builtIn.asked(what, { address, text, uri }, position, host, more);
    return request === undefined ? null : worker.ask(builtIn.tool, request);
  };

  /* tells what is wrong in a file, for the text it has now: one check of a file at a time, and one more where its text
     changed while that ran */
  const check = (uri: string): void => {
    const kept = texts.get(uri);
    if (!kept) {
      return;
    }
    if (kept.checking) {
      kept.again = true;
      return;
    }
    kept.checking = true;
    const { text } = kept;
    ask('check', uri, text)
      .then(
        found => (Array.isArray(found) ? (found as unknown[]) : []),
        (): unknown[] => [],
      )
      .then(diagnostics => {
        kept.checking = false;
        if (over || texts.get(uri) !== kept) {
          return;
        }
        if (kept.again || kept.text !== text) {
          kept.again = false;
          check(uri);
          return;
        }
        write({ method: 'textDocument/publishDiagnostics', params: { uri, diagnostics } });
      })
      .catch(ignored('ide-language/builtin'));
  };

  const told = (method: string, params: unknown): void => {
    const { textDocument, contentChanges } = (params ?? {}) as {
      textDocument?: { uri?: string; text?: string };
      contentChanges?: ReadonlyArray<{ text?: string }>;
    };
    const uri = textDocument?.uri;
    if (typeof uri !== 'string') {
      return;
    }
    if (method === 'textDocument/didOpen' || method === 'textDocument/didChange') {
      const text = method === 'textDocument/didOpen' ? textDocument?.text : contentChanges?.at(-1)?.text;
      if (typeof text !== 'string') {
        return;
      }
      const kept = texts.get(uri);
      if (kept) {
        kept.text = text;
      } else {
        texts.set(uri, { text, checking: false, again: false });
      }
      check(uri);
    } else if (method === 'textDocument/didClose') {
      texts.delete(uri);
    }
  };

  const asked = async (method: string, params: unknown): Promise<unknown> => {
    if (method === 'initialize') {
      const offers = new Set(builtIn.offers);
      return {
        capabilities: {
          textDocumentSync: 1,
          ...(offers.has('describe') ? { hoverProvider: true } : {}),
          ...(offers.has('complete') ? { completionProvider: {} } : {}),
          ...(offers.has('definition') ? { definitionProvider: true } : {}),
          ...(offers.has('uses') ? { referencesProvider: true } : {}),
          ...(offers.has('rename') ? { renameProvider: true } : {}),
        },
      };
    }
    if (method === 'shutdown') {
      return null;
    }
    const what = OFFER_OF[method];
    if (!what || !builtIn.offers.includes(what)) {
      throw new Error(`It does not answer ${method}.`);
    }
    const { textDocument, position, ...more } = (params ?? {}) as {
      textDocument?: { uri?: string };
      position?: LanguagePosition;
    } & Record<string, unknown>;
    const kept = typeof textDocument?.uri === 'string' ? texts.get(textDocument.uri) : undefined;
    if (!kept || typeof textDocument?.uri !== 'string' || !position) {
      return null;
    }
    return ask(what, textDocument.uri, kept.text, position, more);
  };

  return {
    heard: message => {
      if (over || typeof message.method !== 'string') {
        return;
      }
      const { id, method, params } = message;
      if (id === undefined || id === null) {
        if (method === 'exit') {
          over = true;
          texts.clear();
        } else {
          told(method, params);
        }
        return;
      }
      asked(method, params).then(
        result => {
          if (!over) {
            write({ id, result: result ?? null });
          }
        },
        (error: unknown) => {
          if (!over) {
            write({ id, error: { code: -32601, message: error instanceof Error ? error.message : String(error) } });
          }
        },
      );
    },
    end: () => {
      over = true;
      texts.clear();
    },
  };
}
