/* What a language service is told of a text that is typed in, what is kept of what it finds, and the ways it offers to
   put that right (sessions.ts, calls.ts; etalii.adp spec 126, story 10), with the language server of the tests as its
   program. A language service that takes the changes of a text as pieces is told the piece that changed: told the
   whole text with no place, as the protocol allows too, the Roslyn language server ends itself, which the server of
   the tests does as well. One that says when it read the project is asked what it finds only from then on. A finding
   said under two names is one finding. And the ways of a place are listed with their groups and applied as one step
   of the history. */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  causeOf,
  changedPiece,
  languageCalls,
  languageDisposed,
  languageSessions,
  type LanguageAction,
  type LanguageFixes,
  type LanguageRenamed,
  type LanguageSaid,
  type LanguageStateOf,
} from '../public';
import { heard, hostOf, saidOf, until } from './support';
import { nth, present } from '../../../../../core/platform/present';

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-language-'));
  await writeFile(join(root, 'a.tl'), 'def alpha\n');
  await writeFile(join(root, 'b.tl'), 'odd beta\n');
});
after(async () => {
  /* on Windows a language service that is still ending holds its folder for a moment */
  await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});
const used: LanguageSaid[] = [];
afterEach(() => {
  for (const said of used.splice(0)) {
    languageDisposed(said);
  }
});
const language = (name: string, flags: readonly string[] = [], more = {}): LanguageSaid => {
  const said = saidOf(name, flags, more);
  used.push(said);
  return said;
};
const call = <R>(said: LanguageSaid, name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((languageCalls(said)[name] as ToolCall<Record<string, unknown>, R>).run(args, host));
const pidOf = (name: string): number | undefined =>
  languageSessions().find(one => one.key.includes(`\n${name}\n`))?.pid;

/* a text with a piece of it made another, as a language service that takes pieces makes it */
function applied(was: string, { range, text }: ReturnType<typeof changedPiece>): string {
  const offset = ({ line, character }: { line: number; character: number }): number => {
    let at = 0;
    for (let left = line; left > 0; left--) {
      const end = /\r\n|\r|\n/.exec(was.slice(at));
      at += (end?.index ?? 0) + (end?.[0].length ?? 0);
    }
    return at + character;
  };
  return was.slice(0, offset(range.start)) + text + was.slice(offset(range.end));
}

test('the piece of a text that changed is the least that makes the one text the other', () => {
  const cases: Array<[string, string]> = [
    ['one\ntwo\n', 'one\ntwo three\n'],
    ['one\ntwo\n', 'one\n'],
    ['one\ntwo\n', '// typed\none\ntwo\n'],
    ['', 'new'],
    ['all of it', ''],
    ['same', 'same'],
    ['a\r\nb\r\n', 'a\r\n\r\nb\r\n'],
    ['a\r\nb', 'a\nb'],
    ['a\rb', 'a\r\nb'],
    ['x = "😀";', 'x = "😁";'],
    ['aaa', 'aa'],
    ['abab', 'ab'],
  ];
  for (const [was, now] of cases) {
    const piece = changedPiece(was, now);
    assert.equal(applied(was, piece), now, JSON.stringify([was, now]));
  }
  assert.deepEqual(changedPiece('one\ntwo\n', 'one\ntwo three\n'), {
    range: { start: { line: 1, character: 3 }, end: { line: 1, character: 3 } },
    text: ' three',
  });
  /* never within the two code units of one letter, nor between the two of a line's end */
  assert.deepEqual(changedPiece('x = "😀";', 'x = "😁";').range.start, { line: 0, character: 5 });
  assert.deepEqual(changedPiece('a\r\nb', 'a\nb').range, {
    start: { line: 0, character: 1 },
    end: { line: 1, character: 0 },
  });
});

test('why a program ended is the line that names what went wrong, not where, nor the report that a part ended', () => {
  assert.equal(
    causeOf([
      'Unhandled exception. System.NullReferenceException: Object reference not set to an instance of an object.',
      'at Microsoft.CodeAnalysis.LanguageServer.ProtocolConversions.RangeToLinePositionSpan(Range range)',
      '--- End of stack trace from previous location ---',
      'at Program.<Main>(String[] args)',
      'Language server child exited with code -532462766.',
    ]),
    'Unhandled exception. System.NullReferenceException: Object reference not set to an instance of an object.',
  );
  assert.equal(causeOf(['thread main panicked', 'note: run with RUST_BACKTRACE=1']), 'thread main panicked');
  assert.equal(causeOf(['it said something']), 'it said something');
  assert.equal(causeOf([]), undefined);
});

test('a language service that takes pieces is told the piece that was typed, and stays', async () => {
  const said = language('Pieces', ['--pieces']);
  const to = heard();
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'def alpha\nodd\n', version: 1 }, host);
  await until(() => to.found.get('Pieces')?.get('a.tl')?.length === 1, 'the first finding');
  const pid = pidOf('Pieces');
  const texts = [
    'def alpha\nodd wrong\n',
    '# typed\ndef alpha\nodd wrong\n',
    '# typed\ndef alpha\n\nwrong\n',
    'wrong\n',
  ];
  for (const [at, text] of texts.entries()) {
    await call(said, 'typed', { file: 'a.tl', text, version: 2 + at }, host);
  }
  /* what it finds is of the last text, so every piece was put where it belongs */
  await until(
    () =>
      JSON.stringify(
        to.found
          .get('Pieces')
          ?.get('a.tl')
          ?.map(one => [one.code, one.line, one.column]),
      ) === '[["T001",1,1]]',
    'the finding of the last text',
  );
  assert.equal(pidOf('Pieces'), pid, 'it is the program that was started first');
  assert.equal((await call<LanguageStateOf>(said, 'state', {}, host)).state, 'running');
});

test('one that says when it read the project is asked what it finds only from then on', async () => {
  let open: (() => void) | undefined;
  const said = language('Loads', ['--named', '--loads'], {
    ready: ({ tell }: { tell: (method: string, params: unknown) => void }) => {
      open = () => {
        tell('test/open', {});
      };
      return { until: 'test/loaded' };
    },
  });
  const to = heard();
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'def alpha\nwrong alpha\nodd\n', version: 1 }, host);
  assert.equal((await call<LanguageStateOf>(said, 'state', {}, host)).state, 'running');
  await new Promise(done => setTimeout(done, 400));
  assert.equal(to.found.get('Loads')?.get('a.tl'), undefined, 'nothing is said of a project it has not read');
  open?.();
  await until(() => to.found.get('Loads')?.get('a.tl')?.length === 2, 'the findings once it read the project');
  /* what it said of the first line before it read the project was never told anyone */
  assert.equal(
    to.pushed.some(one => one.marks?.some(mark => mark.code === 'T900')),
    false,
  );
});

test('a change of one file asks again what is found in the other open files', async () => {
  const said = language('Across', ['--named', '--across']);
  const to = heard();
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'def alpha\n', version: 1 }, host);
  await call(said, 'opened', { file: 'b.tl', text: 'needs alpha\n', version: 1 }, host);
  assert.equal((await call<LanguageStateOf>(said, 'state', {}, host)).state, 'running');
  await new Promise(done => setTimeout(done, 400));
  assert.equal(to.found.get('Across')?.get('b.tl'), undefined, 'the other file says what alpha is');
  await call(said, 'typed', { file: 'a.tl', text: 'def gamma\n', version: 2 }, host);
  await until(() => to.found.get('Across')?.get('b.tl')?.length === 1, 'the file that was not typed in is asked again');
  await call(said, 'typed', { file: 'a.tl', text: 'def alpha\n', version: 3 }, host);
  await until(() => to.found.get('Across')?.get('b.tl') === undefined, 'and again once the name is back');
});

test('a finding said under two names is one finding, and how it is to be drawn is kept', async () => {
  let open: (() => void) | undefined;
  const said = language('Twice', ['--named', '--twice'], {
    ready: ({ tell }: { tell: (method: string, params: unknown) => void }) => {
      open = () => {
        tell('test/open', {});
      };
    },
  });
  const to = heard();
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'wrong\nodd\nold\nspare\n', version: 1 }, host);
  open?.();
  await until(() => to.found.get('Twice')?.get('a.tl')?.length === 4, 'the four findings, each once');
  await new Promise(done => setTimeout(done, 200));
  assert.equal(to.found.get('Twice')?.get('a.tl')?.length, 4);
  const marks = to.pushed.filter(one => one.file === 'a.tl').at(-1)?.marks ?? [];
  const of = (code: string) => marks.find(mark => mark.code === code);
  assert.equal(of('T004')?.deprecated, true);
  assert.equal(of('T004')?.severity, 'warning');
  assert.equal(of('T005')?.unneeded, true);
  assert.equal(of('T005')?.hint, true);
  assert.equal(of('T005')?.severity, 'remark');
  assert.equal(of('T001')?.hint, undefined);
});

/* what the language of the tests says in a way of its own, as Roslyn does: a group is a command that holds its ways,
   and a way for every such finding holds the reaches it is asked for in a request of its own */
const fixes = {
  nested: (action: LanguageAction): readonly LanguageAction[] | undefined => {
    const command = action.command as { command?: string; arguments?: Array<Record<string, unknown>> } | undefined;
    if (command?.command === 'test.nested') {
      return command.arguments?.[0]?.nested as LanguageAction[];
    }
    if (command?.command === 'test.all') {
      return (command.arguments?.[0]?.reaches as string[]).map(reach => ({
        title: `In the ${reach}`,
        kind: action.kind,
        data: action.data,
        reach,
      }));
    }
    return undefined;
  },
  change: (action: LanguageAction, ask: (method: string, params: unknown) => Promise<unknown>) =>
    typeof action.reach === 'string'
      ? ask('test/resolveAll', { data: action.data, reach: action.reach }).then(
          answer => (answer as { edit?: unknown }).edit,
        )
      : undefined,
};

test('the ways of a place are listed with their groups, and applied as one step of the history', async () => {
  const said = language('Fixes', ['--fixes'], { fixes });
  const to = heard();
  const written: Array<{ label: string; texts: Record<string, string> }> = [];
  const host: ToolServiceHost = {
    ...hostOf(root, to),
    rewrite: (label, texts) => {
      written.push({ label, texts: { ...texts } });
      return Promise.resolve();
    },
  };
  await call(said, 'opened', { file: 'a.tl', text: 'def alpha\nodd alpha\n', version: 1 }, host);
  await until(() => !!to.found.get('Fixes')?.get('a.tl'), 'the finding');
  assert.ok((await call<LanguageStateOf>(said, 'state', {}, host)).offers.includes('fix'));
  const place = { file: 'a.tl', line: 2, column: 2, version: 1 };
  const listed = await call<LanguageFixes>(said, 'fixes', place, host);
  /* one that would ask more first, one that is a command of its editor alone and one that is switched off are left out */
  assert.deepEqual(listed.fixes, [
    { id: '1', title: 'Make it even', kind: 'fix' },
    {
      id: '2',
      title: 'Make every such even',
      kind: 'fix',
      nested: [
        { id: '2.1', title: 'In the file', kind: 'fix' },
        { id: '2.2', title: 'In the project', kind: 'fix' },
      ],
    },
    { id: '3', title: 'More', kind: 'change', nested: [{ id: '3.1', title: 'Begin with a remark', kind: 'change' }] },
  ]);
  /* as the agent reads them */
  assert.equal(
    present(languageCalls(said).fixes, 'languageCalls(said).fixes').agent?.said(listed, {}),
    '1 Make it even (fix)\n2 Make every such even:\n  2.1 In the file (fix)\n  2.2 In the project (fix)\n3 More:\n  3.1 Begin with a remark',
  );
  /* at a place with no finding the fixes of a finding are not offered */
  const elsewhere = await call<LanguageFixes>(said, 'fixes', { ...place, line: 1 }, host);
  assert.deepEqual(
    elsewhere.fixes.map(one => one.title),
    ['More'],
  );

  /* not applied: the files that would change, and nothing changes */
  const would = await call<LanguageRenamed>(
    said,
    'fix',
    { ...place, fix: '1', title: 'Make it even', apply: false },
    host,
  );
  assert.deepEqual(would, { files: [{ file: 'a.tl', changes: 1 }], applied: false });
  assert.equal(written.length, 0);
  /* applied: its change is asked of the language service and written as one step, named as the way */
  const did = await call<LanguageRenamed>(
    said,
    'fix',
    { ...place, fix: '1', title: 'Make it even', apply: true },
    host,
  );
  assert.equal(did.applied, true);
  assert.deepEqual(written, [{ label: 'Make it even', texts: { 'a.tl': 'def alpha\neven alpha\n' } }]);
  /* a way of a group that carries its change with it */
  await call(said, 'fix', { ...place, fix: '3.1', title: 'Begin with a remark', apply: true }, host);
  assert.deepEqual(written[1], { label: 'Begin with a remark', texts: { 'a.tl': '# \ndef alpha\nodd alpha\n' } });
  /* a way whose change its tool asks for in the language's own way */
  await call(said, 'fix', { ...place, fix: '2.1', title: 'In the file', apply: true }, host);
  assert.deepEqual(nth(written, 2).texts, { 'a.tl': 'def alpha\neven alpha\n' });

  /* a way that is another by now, a group, and a number there is none of, are refused and change nothing */
  for (const [fix, title] of [
    ['1', 'Something else'],
    ['2', 'Make every such even'],
    ['9', 'Make it even'],
  ]) {
    await assert.rejects(
      call(said, 'fix', { ...place, fix, title, apply: true }, host),
      /The fixes of this place are others by now.*Nothing was changed/,
    );
  }
  assert.equal(written.length, 3);
});

test('a language service that offers no ways lists none, and says why a fix cannot be applied', async () => {
  const said = language('Fixless');
  const to = heard();
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'odd\n', version: 1 }, host);
  await until(() => !!to.found.get('Fixless')?.get('a.tl'), 'the finding');
  assert.equal((await call<LanguageStateOf>(said, 'state', {}, host)).offers.includes('fix'), false);
  assert.deepEqual(await call(said, 'fixes', { file: 'a.tl', line: 1, column: 1 }, host), { fixes: [] });
  await assert.rejects(
    call(said, 'fix', { file: 'a.tl', line: 1, column: 1, fix: '1', title: 'Any', apply: true }, host),
    /offers no fixes here. Nothing was changed/,
  );
});
