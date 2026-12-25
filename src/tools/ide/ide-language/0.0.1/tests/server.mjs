/* A language server for the tests of ide-language (etalii.adp spec 126): started as a program, it speaks the Language
   Server Protocol over what it reads and writes, for a language made up for the tests. In a text of it, a line that
   holds `wrong` is an error and one that holds `odd` a warning; a word is described by its letters; the words of the
   text are offered as completion; and the first line that holds `def <word>` is where a word is defined, in the text itself or else in
   another text it was told.

   What it does besides is asked in its arguments: `--slow` never answers a hover, `--crash` ends when it is told the
   word `crash`, `--outside` answers a definition outside the project beside one in it, `--no-rename` says it cannot
   rename, `--version=<v>` is the version it says. `--pieces` has it take the changes of a text as the pieces that
   changed, and end itself as the Roslyn language server does on a change that names no place; `--loads` has it call
   the first line of every text not needed until it was told what to open, and tell `test/loaded` then; `--twice` has
   it be asked by a third name, under which it says everything again; and `--fixes` has it offer ways to put right
   what it found. A line that holds `old` is a warning of what is not to be used any more, and one that holds
   `spare` a hint of what is not needed. `--on-disk` has it call a text wrong whose file is not where it was named:
   a file is named to a language service by the path it has on the computer. */
import { existsSync, readFileSync } from 'node:fs';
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

/* the name of a file nothing is at: what a language service would look for beside it, it would not find */
const missing = uri => {
  try {
    return flags.includes('--on-disk') && !existsSync(fileURLToPath(uri));
  } catch {
    return true;
  }
};

function foundIn(uri) {
  const first = { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } };
  return [
    ...(missing(uri)
      ? [{ range: first, severity: 1, code: 'T404', source: 'test', message: 'This file is not on disk.' }]
      : []),
    ...foundInText(uri),
    ...foundAcross(uri),
  ];
}

/* with --across, a line `needs <word>` is odd unless a file that is open says `def <word>`: what is found in one file
   depends on the text of another */
function foundAcross(uri) {
  if (!flags.includes('--across')) {
    return [];
  }
  const said = [...texts.values()].join('\n');
  return textOf(uri)
    .split('\n')
    .flatMap((line, at) => {
      const needs = /^needs (\w+)/.exec(line);
      return !needs || said.includes(`def ${needs[1]}`)
        ? []
        : [
            {
              range: { start: { line: at, character: 6 }, end: { line: at, character: 6 + needs[1].length } },
              severity: 2,
              code: 'T006',
              source: 'test',
              message: `No file says what ${needs[1]} is.`,
            },
          ];
    });
}

function foundInText(uri) {
  return textOf(uri)
    .split('\n')
    .flatMap((line, at) =>
      [
        ['wrong', 1, 'T001', 'This is wrong.'],
        ['odd', 2, 'T002', 'This is odd.'],
        ['note', 3, 'T003', 'This is noted.'],
        ['old', 2, 'T004', 'This is old.', [2]],
        ['spare', 4, 'T005', 'This is not needed.', [1]],
      ].flatMap(([word, severity, code, message, tags]) => {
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
                ...(tags ? { tags } : {}),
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
      textDocumentSync: flags.includes('--pieces') ? { openClose: true, change: 2 } : 1,
      ...(flags.includes('--fixes') ? { codeActionProvider: { resolveProvider: true } } : {}),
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
    items: [
      ...foundIn(textDocument.uri).filter(one =>
        identifier === 'errors'
          ? loaded && one.severity === 1
          : identifier === 'rest'
            ? one.severity !== 1
            : identifier === 'all',
      ),
      /* what a language service says of a file whose project it has not read yet, and takes back once it has */
      ...(flags.includes('--loads') && !loaded && identifier === 'rest'
        ? [
            {
              range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
              severity: 4,
              code: 'T900',
              message: 'This line is not needed.',
              tags: [1],
            },
          ]
        : []),
    ],
  }),
  /* the ways to put right what was found at a place: for what is odd, one whose change is asked for afterwards; a
     group, as a command of its own editor that holds the ways; one that would ask more first; and one that is a
     command of its editor alone */
  'textDocument/codeAction': ({ textDocument, context }) => {
    const { uri } = textDocument;
    const odd = (context?.diagnostics ?? []).filter(one => one.code === 'T002');
    return [
      ...odd.map(one => ({
        title: 'Make it even',
        kind: 'quickfix',
        diagnostics: [one],
        data: { uri, range: one.range },
      })),
      ...odd.slice(0, 1).map(one => ({
        title: 'Make every such even',
        kind: 'quickfix',
        command: { command: 'test.all', arguments: [{ reaches: ['file', 'project'] }] },
        data: { uri },
      })),
      {
        title: 'More',
        kind: 'refactor',
        command: {
          command: 'test.nested',
          arguments: [
            {
              nested: [
                {
                  title: 'Begin with a remark',
                  kind: 'refactor',
                  edit: {
                    documentChanges: [
                      {
                        textDocument: { uri, version: null },
                        edits: [
                          {
                            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
                            newText: '# \n',
                          },
                        ],
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
      },
      { title: 'Extract...', kind: 'refactor', data: { uri } },
      { title: 'Editor only', kind: 'refactor', command: { command: 'test.editor' } },
      { title: 'Switched off', kind: 'refactor', disabled: { reason: 'not here' }, data: { uri } },
    ];
  },
  'codeAction/resolve': action => ({
    ...action,
    ...(action.title === 'Make it even'
      ? { edit: { changes: { [action.data.uri]: [{ range: action.data.range, newText: 'even' }] } } }
      : {}),
  }),
  'test/resolveAll': ({ data, reach }) => ({
    edit: {
      changes: Object.fromEntries(
        [...(reach === 'project' ? new Set([data.uri, ...texts.keys()]) : [data.uri])]
          .map(uri => [
            uri,
            foundIn(uri)
              .filter(one => one.code === 'T002')
              .map(one => ({ range: one.range, newText: 'even' })),
          ])
          .filter(([, edits]) => edits.length),
      ),
    },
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
          registrations: ['errors', 'rest', ...(flags.includes('--twice') ? ['all'] : [])].map(identifier => ({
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
    if (flags.includes('--loads')) {
      send({ method: 'test/loaded' });
    }
    send({ id: ++asks, method: 'workspace/diagnostic/refresh' });
  },
  'textDocument/didOpen': ({ textDocument }) => {
    texts.set(textDocument.uri, textDocument.text);
    check(textDocument.uri);
  },
  'textDocument/didChange': ({ textDocument, contentChanges }) => {
    let text = texts.get(textDocument.uri) ?? '';
    for (const change of contentChanges) {
      if (!flags.includes('--pieces')) {
        text = change.text ?? '';
      } else if (!change.range) {
        /* as the Roslyn language server ends: its error, where it went wrong, and the report of the part that ended */
        process.stderr.write(
          'Unhandled exception. System.NullReferenceException: Object reference not set to an instance of an object.\n' +
            '   at Test.RangeToLinePositionSpan(Range range)\n   at Test.Main(String[] args)\n' +
            'Language server child exited with code 134.\n',
        );
        process.exit(134);
      } else {
        const lines = text.split('\n');
        const offset = ({ line, character }) =>
          lines.slice(0, line).reduce((sum, one) => sum + one.length + 1, 0) + character;
        text = text.slice(0, offset(change.range.start)) + change.text + text.slice(offset(change.range.end));
      }
    }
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
