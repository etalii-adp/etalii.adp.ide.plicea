/* What the page keeps of the languages (client/state.ts): which tool serves a file, the text of a shown file told on
   once after typing paused, what the service tells kept for the editor and the status bar, and what the status bar
   says of each state. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, PageReach, ServingTool } from '../../../../../core/client/common/tool/kit';
import { reachOf } from '../client/reach';
import { language, servedBy, statusOf, TOLD_MS } from '../client/state';
import type { LanguageStateOf, LanguageTold } from '../served';

const TL: ServingTool = { tool: 'adp/language-tl', name: 'tl', label: 'Tl', serves: ['.tl'] };
const TLD: ServingTool = { tool: 'adp/language-tld', name: 'tld', label: 'Tl data', serves: ['.data.tl', '.tld'] };
const ITEM = { id: 'file' } as unknown as Item;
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
  const reach = {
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
        call: async (item: string, name: string, args: Record<string, unknown>, tool: string) => {
          asked.push({ item, name, args, tool });
          return name === 'state' ? state : null;
        },
        on: (kind: string, topic: string, run: (body: unknown) => void) => {
          told.set(`${kind} ${topic}`, run);
          return () => undefined;
        },
      },
    }),
  } as unknown as PageReach;
  reachOf(reach);
  return {
    asked,
    tell: (kind: string, body: LanguageTold) => told.get(`${kind} language`)?.(body),
    drawn: () => drawn,
    settings: () => settings,
    /* the settings were kept */
    kept: () => kept(),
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
      ['opened', 'one two three', 3, 'adp/language-tl', 'root'],
      ['state', undefined, undefined, 'adp/language-tl', 'root'],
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
  const does = { restart: () => undefined, settings: () => undefined };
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
