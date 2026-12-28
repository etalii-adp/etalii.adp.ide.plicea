/* What the page keeps of the languages (client/state.ts): which tool serves a file, the text of a shown file told on
   once after typing paused, what the service tells kept for the editor and the status bar, and what the status bar
   says of each state. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, PageReach, ServingTool } from '../../../../../core/client/portal/tool/kit';
import { reachOf } from '../client/reach';
import { language } from '../client/state';
import { servedBy, statusOf, TOLD_MS } from '../client/status-of';
import type { LanguageStateOf, LanguageTold } from '../served';
import { standIn } from '../../../../../../test/support/stand-in';

const TL: ServingTool = { tool: 'adp/language-tl', name: 'tl', label: 'Tl', serves: ['.tl'] };
const TLD: ServingTool = { tool: 'adp/language-tld', name: 'tld', label: 'Tl data', serves: ['.data.tl', '.tld'] };
const ITEM = standIn<Item>({ id: 'file' });
const labelOf = (line: unknown): string =>
  typeof line === 'object' && line && 'label' in line ? String(line.label) : '';
const wait = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms));

interface Asked {
  readonly item: string;
  readonly name: string;
  readonly args: Record<string, unknown>;
  readonly tool: string;
}
function pageOf(state: LanguageStateOf) {
  const asked: Asked[] = [];
  const told = new Map<string, (body: unknown) => void>();
  let drawn = 0;
  let settings = 0;
  let kept: () => void = () => undefined;
  const reach = standIn<PageReach>({
    own: () => ({ read: () => undefined, changed: () => void drawn++ }),
    redrawDocument: () => undefined,
    serving: () => [TL, TLD],
    openToolSettings: () => void settings++,
    onSettings: (run: () => void) => {
      kept = run;
      return () => undefined;
    },
    model: { root: () => ({ id: 'root' }) },
    project: () => ({
      tools: {
        call: (item: string, name: string, args: Record<string, unknown>, tool: string) => {
          asked.push({ item, name, args, tool });
          return Promise.resolve(name === 'state' ? state : null);
        },
        on: (kind: string, topic: string, run: (body: unknown) => void) => {
          told.set(`${kind} ${topic}`, run);
          return () => undefined;
        },
      },
    }),
  });
  reachOf(reach);
  return {
    asked,
    tell: (kind: string, body: LanguageTold) => told.get(`${kind} language`)?.(body),
    drawn: () => drawn,
    settings: () => settings,
    /* the settings were kept */
    kept: () => {
      kept();
    },
  };
}

test('the tool with the longest ending a file ends in serves it', () => {
  assert.equal(servedBy([TL, TLD], 'a/b.tl'), TL);
  assert.equal(servedBy([TL, TLD], 'a/b.DATA.tl'), TLD);
  assert.equal(servedBy([TL, TLD], 'a/b.tld'), TLD);
  assert.equal(servedBy([TL, TLD], 'a/b.txt'), undefined);
});

test('the text of a shown file is told once typing paused, first as opened and then as typed', async () => {
  const to = pageOf({ name: 'Tl', state: 'running', version: '1.2.3', offers: ['describe'] });
  language.shown(ITEM, 'src/a.tl', 'one');
  language.shown(ITEM, 'src/a.tl', 'one two');
  language.shown(ITEM, 'src/a.tl', 'one two three');
  assert.equal(to.asked.length, 0, 'nothing is asked on the turn of a key');
  await wait(TOLD_MS + 60);
  assert.deepEqual(
    to.asked.map(one => [one.name, one.args.text, one.args.version, one.tool, one.item]),
    [
      /* asked for the file's own item, and not for the project's root: its language service is of the folder the
         file is checked out in, which under a link to a repository is another than the project's */
      ['opened', 'one two three', 3, 'adp/language-tl', 'file'],
      ['state', undefined, undefined, 'adp/language-tl', 'file'],
    ],
  );
  /* the same text shown again, as when the page is drawn again, tells nothing */
  language.shown(ITEM, 'src/a.tl', 'one two three');
  await wait(TOLD_MS + 60);
  assert.equal(to.asked.length, 2);
  language.shown(ITEM, 'src/a.tl', 'four');
  await wait(TOLD_MS + 60);
  assert.deepEqual([to.asked[2]?.name, to.asked[2]?.args.text, to.asked[2]?.args.version], ['typed', 'four', 4]);
  /* a file no tool serves is told to nobody */
  language.shown(ITEM, 'src/a.txt', 'text');
  await wait(TOLD_MS + 60);
  assert.equal(to.asked.length, 3);
  assert.deepEqual(language.serves('src/a.tl'), { name: 'Tl', state: 'running', offers: ['describe'] });
  assert.equal(language.serves('src/a.txt'), undefined);
});

test('what the service tells is kept for the editor, and draws again', async () => {
  const to = pageOf({ name: 'Tl', state: 'running', offers: [] });
  language.shown(ITEM, 'b.tl', 'wrong');
  await wait(TOLD_MS + 60);
  const before = to.drawn();
  const mark = { severity: 'error', message: 'This is wrong.', line: 1, column: 1, endLine: 1, endColumn: 6 } as const;
  to.tell('adp/language-tl', { language: 'Tl', state: 'running', file: 'b.tl', marks: [mark] });
  assert.deepEqual(language.marks('b.tl'), [mark]);
  assert.ok(to.drawn() > before);
  to.tell('adp/language-tl', { language: 'Tl', state: 'running', file: 'b.tl', marks: [] });
  assert.deepEqual(language.marks('b.tl'), []);
});

test('the status bar says the language, how its service is, and offers Restart and its settings', () => {
  const does = { restart: () => undefined, settings: () => undefined, trust: () => undefined };
  const running = statusOf(
    TL,
    { name: 'Tl', state: 'running', version: '1.2.3', memory: 150 * 1024 * 1024, offers: [] },
    does,
  );
  assert.equal(running.text, 'Tl');
  assert.deepEqual(running.menu().map(labelOf), [
    'Its language service runs.',
    'Version 1.2.3',
    'Uses 150 MB of memory',
    'Restart',
    'Tool Settings',
  ]);
  const missing = statusOf(
    TL,
    { name: 'Tl', state: 'not-installed', why: 'tl-server was not found.', offers: [] },
    does,
  );
  assert.equal(missing.text, 'Tl: not installed');
  assert.equal(missing.title, 'Tl. tl-server was not found.');
  assert.equal(statusOf(TL, { name: 'Tl', state: 'stopped', offers: [] }, does).text, 'Tl: stopped');
  assert.equal(statusOf(TL, undefined, does).text, 'Tl');
  /* no line of the menu ends in an ellipsis */
  for (const line of running.menu()) {
    assert.doesNotMatch(labelOf(line), /(?:\.\.\.|…)$/);
  }
});

test('once the settings were kept, how each language that was asked is, is asked again', async () => {
  const to = pageOf({ name: 'Tl', state: 'not-installed', offers: [] });
  language.shown(ITEM, 'c.tl', 'text');
  await wait(TOLD_MS + 60);
  const before = to.asked.filter(one => one.name === 'state').length;
  to.kept();
  to.kept();
  await wait(400);
  const states = to.asked.filter(one => one.name === 'state');
  assert.equal(states.length, before + 1, 'asked once for the language that was shown, and not for the other');
  assert.equal(states.at(-1)?.tool, 'adp/language-tl');
});

test('a place is asked of the text that shows, and an answer for a text that is another by then is dropped', async () => {
  const to = pageOf({ name: 'Tl', state: 'running', offers: ['describe', 'definition'] });
  language.shown(ITEM, 'd.tl', 'alpha');
  /* asked before the text was told: it is told first, with no wait, and the place is asked of that text */
  const none = await language.describe('d.tl', 1, 2);
  assert.equal(none, undefined, 'a language service that says nothing');
  assert.deepEqual(
    to.asked.map(one => [one.name, one.args.version]),
    [
      ['opened', 1],
      ['state', undefined],
      ['describe', 1],
    ],
  );
  assert.deepEqual(to.asked.at(-1)?.args, { file: 'd.tl', line: 1, column: 2, version: 1 });
  /* where it says nothing, the places a name is defined at are none */
  assert.deepEqual(await language.definition('d.tl', 1, 2), []);
  /* typed on while it is asked: what is answered is of a text that no longer shows */
  const asked = language.uses('d.tl', 1, 2);
  language.shown(ITEM, 'd.tl', 'alpha beta');
  assert.deepEqual(await asked, []);
  /* a file that does not show is asked nothing */
  const before = to.asked.length;
  assert.equal(await language.complete('other.tl', 1, 1), undefined);
  assert.equal(to.asked.length, before);
});

test('an answer is given as the language service gave it, while the text is the one it was asked of', async () => {
  const to = pageOf({ name: 'Tl', state: 'running', offers: ['describe'] });
  language.shown(ITEM, 'e.tl', 'alpha');
  await wait(TOLD_MS + 60);
  assert.equal(to.asked.filter(one => one.name === 'opened').length, 1);
  /* told already: the place is asked at once, and nothing is told again */
  await language.describe('e.tl', 1, 1);
  assert.deepEqual(
    to.asked.map(one => one.name),
    ['opened', 'state', 'describe'],
  );
});
