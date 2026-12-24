/* A language server for the tests of ide-language (etalii.adp spec 126): started as a program, it speaks the Language
   Server Protocol over what it reads and writes, for a language made up for the tests. In a text of it, a line that
   holds `wrong` is an error and one that holds `odd` a warning; a word is described by its letters; the words of the
   text are offered as completion; and the first line that holds `def <word>` is where a word is defined, in the text itself or else in
   another text it was told.

   What it does besides is asked in its arguments: `--slow` never answers a hover, `--crash` ends when it is told the
   word `crash`, `--outside` answers a definition outside the project beside one in it, `--no-rename` says it cannot
   rename, `--version=<v>` is the version it says. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const flags = process.argv.slice(2);
const version = flags.find(flag => flag.startsWith('--version='))?.slice(10) ?? '1.0.0';
const texts = new Map();
let held = Buffer.alloc(0);

const send = message => {
  const json = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }));
  process.stdout.write(Buffer.concat([Buffer.from(`Content-Length: ${json.length}\r\n\r\n`), json]));
};

const textOf = uri => {
  if (texts.has(uri)) {
    return texts.get(uri);
  }
  try {
    return readFileSync(fileURLToPath(uri), 'utf8');
  } catch {
    return '';
  }
};
const wordAt = (text, { line, character }) => {
  const of = text.split('\n')[line] ?? '';
  const before = /[A-Za-z_]*$/.exec(of.slice(0, character))?.[0] ?? '';
  const after = /^[A-Za-z_]*/.exec(of.slice(character))?.[0] ?? '';
  return { word: before + after, start: character - before.length, end: character + after.length };
};
const usesOf = (uri, word) =>
  textOf(uri)
    .split('\n')
    .flatMap((line, at) =>
      [...line.matchAll(new RegExp(`\\b${word}\\b`, 'g'))].map(found => ({
        uri,
        range: { start: { line: at, character: found.index }, end: { line: at, character: found.index + word.length } },
      })),
    );

/* with --named it tells nothing by itself: it asks to be asked, by two names, for the errors and for the rest, and
   answers no error before it was told what to open (test/open), as a language service that first loads a project */
const named = flags.includes('--named');
let loaded = false;
let asks = 100;

function foundIn(uri) {
  return textOf(uri)
    .split('\n')
    .flatMap((line, at) =>
      [
        ['wrong', 1, 'T001', 'This is wrong.'],
        ['odd', 2, 'T002', 'This is odd.'],
        ['note', 3, 'T003', 'This is noted.'],
      ].flatMap(([word, severity, code, message]) => {
        const start = line.indexOf(word);
        return start < 0
          ? []
          : [
              {
                range: { start: { line: at, character: start }, end: { line: at, character: start + word.length } },
                severity,
                code,
                source: 'test',
                message,
              },
            ];
      }),
    );
}

function check(uri) {
  if (!named) {
    send({ method: 'textDocument/publishDiagnostics', params: { uri, diagnostics: foundIn(uri) } });
  }
}

const answers = {
  initialize: () => ({
    capabilities: {
      textDocumentSync: 1,
      hoverProvider: true,
      completionProvider: { triggerCharacters: ['.'] },
      definitionProvider: true,
      referencesProvider: true,
      ...(flags.includes('--no-rename') ? {} : { renameProvider: true }),
    },
    serverInfo: { name: 'test-language-server', version },
  }),
  shutdown: () => null,
  'textDocument/diagnostic': ({ textDocument, identifier }) => ({
    kind: 'full',
    items: foundIn(textDocument.uri).filter(one =>
      identifier === 'errors' ? loaded && one.severity === 1 : identifier === 'rest' ? one.severity !== 1 : false,
    ),
  }),
  'textDocument/hover': ({ textDocument, position }) => {
    if (flags.includes('--slow')) {
      return undefined;
    }
    const { word, start, end } = wordAt(textOf(textDocument.uri), position);
    return word
      ? {
          contents: { kind: 'markdown', value: `**${word}** has ${word.length} letters` },
          range: { start: { line: position.line, character: start }, end: { line: position.line, character: end } },
        }
      : null;
  },
  'textDocument/completion': ({ textDocument, position }) => {
    const text = textOf(textDocument.uri);
    const { word, start } = wordAt(text, position);
    const words = [...new Set(text.match(/[A-Za-z_]{2,}/g) ?? [])].filter(one => one !== word && one.startsWith(word));
    return {
      isIncomplete: false,
      items: words.sort().map(label => ({
        label,
        detail: 'word',
        textEdit: {
          range: { start: { line: position.line, character: start }, end: position },
          newText: label,
        },
      })),
    };
  },
  'textDocument/definition': ({ textDocument, position }) => {
    const text = textOf(textDocument.uri);
    const { word } = wordAt(text, position);
    const at = text.split('\n').findIndex(line => line.includes(`def ${word}`));
    if (flags.includes('--outside')) {
      /* a definition in a library, outside any project, beside the one in the text */
      const range = { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } };
      return [
        { uri: 'file:///usr/lib/testlanguage/builtins.tl', range },
        { targetUri: textDocument.uri, targetRange: range, targetSelectionRange: range },
      ];
    }
    if (at < 0 && word) {
      /* defined in another text it was told: the first one that holds it */
      for (const [uri, other] of texts) {
        const line = other.split('\n').findIndex(one => one.includes(`def ${word}`));
        if (line >= 0) {
          const start = other.split('\n')[line].indexOf(word);
          return {
            uri,
            range: { start: { line, character: start }, end: { line, character: start + word.length } },
          };
        }
      }
    }
    return at < 0 || !word
      ? null
      : {
          uri: textDocument.uri,
          range: {
            start: { line: at, character: text.split('\n')[at].indexOf(word) },
            end: { line: at, character: text.split('\n')[at].indexOf(word) + word.length },
          },
        };
  },
  'textDocument/references': ({ textDocument, position }) => {
    const { word } = wordAt(textOf(textDocument.uri), position);
    return word ? [...new Set([textDocument.uri, ...texts.keys()])].flatMap(uri => usesOf(uri, word)) : [];
  },
  'textDocument/rename': ({ textDocument, position, newName }) => {
    const { word } = wordAt(textOf(textDocument.uri), position);
    if (!word) {
      return null;
    }
    const changes = {};
    for (const uri of new Set([textDocument.uri, ...texts.keys()])) {
      const edits = usesOf(uri, word).map(({ range }) => ({ range, newText: newName }));
      if (edits.length) {
        changes[uri] = edits;
      }
    }
    return { changes };
  },
};

const tellings = {
  initialized: () => {
    if (named) {
      send({
        id: ++asks,
        method: 'client/registerCapability',
        params: {
          registrations: ['errors', 'rest'].map(identifier => ({
            id: `id-${identifier}`,
            method: 'textDocument/diagnostic',
            registerOptions: { identifier },
          })),
        },
      });
    }
  },
  'test/open': () => {
    loaded = true;
    send({ id: ++asks, method: 'workspace/diagnostic/refresh' });
  },
  'textDocument/didOpen': ({ textDocument }) => {
    texts.set(textDocument.uri, textDocument.text);
    check(textDocument.uri);
  },
  'textDocument/didChange': ({ textDocument, contentChanges }) => {
    const text = contentChanges.at(-1)?.text ?? '';
    if (flags.includes('--crash') && text.includes('crash')) {
      process.exit(3);
    }
    texts.set(textDocument.uri, text);
    check(textDocument.uri);
  },
  'textDocument/didClose': ({ textDocument }) => {
    texts.delete(textDocument.uri);
    if (!named) {
      send({ method: 'textDocument/publishDiagnostics', params: { uri: textDocument.uri, diagnostics: [] } });
    }
  },
  exit: () => process.exit(0),
};

process.stdin.on('data', chunk => {
  held = Buffer.concat([held, chunk]);
  for (;;) {
    const end = held.indexOf('\r\n\r\n');
    if (end < 0) {
      return;
    }
    const length = Number(/Content-Length:\s*(\d+)/i.exec(held.subarray(0, end).toString())?.[1]);
    if (held.length < end + 4 + length) {
      return;
    }
    const message = JSON.parse(held.subarray(end + 4, end + 4 + length).toString());
    held = held.subarray(end + 4 + length);
    if (message.method && message.id !== undefined) {
      const answer = answers[message.method];
      const result = answer ? answer(message.params ?? {}) : undefined;
      if (answer && result === undefined) {
        continue;
      }
      send(answer ? { id: message.id, result } : { id: message.id, error: { code: -32601, message: 'not found' } });
    } else if (message.method) {
      tellings[message.method]?.(message.params ?? {});
    }
  }
});
process.stdin.on('end', () => process.exit(0));
