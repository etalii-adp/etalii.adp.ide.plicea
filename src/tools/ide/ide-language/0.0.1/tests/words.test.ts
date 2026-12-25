/* The IDE's part for languages knows no language (etalii.adp spec 126, FR-001, SC-010): no file of it holds the name
   of a language tool, what its tool is called, or an ending of the files it serves. The words are taken from the
   tool.ts of every language tool there is (src/tools/languages), so a new language is held to it without a change
   here. The tests of the part, which have a language made up for them, are not read. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const OWN = join(process.cwd(), 'src/tools/ide/ide-language/0.0.1');
const LANGUAGES = join(process.cwd(), 'src/tools/languages');

/* the files of the part, its tests and its documentation aside, and its package.json, which is written for every tool
   alike (scripts/tool-npm.mjs) and names the files of a package by their endings */
function filesOf(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? ['tests', 'docs'].includes(entry.name)
        ? []
        : filesOf(join(folder, entry.name))
      : /\.(?:tsx?|css|json)$/.test(entry.name) && entry.name !== 'package.json'
        ? [join(folder, entry.name)]
        : [],
  );
}

/** The words a language tool's tool.ts says of its language: its folder, its name, its label and its endings. */
export function wordsOf(folder: string, source: string): string[] {
  const named = /named\s*=\s*\{([^}]*)\}/.exec(source)?.[1] ?? '';
  const text = (key: string): string[] => {
    const found = new RegExp(`${key}:\\s*'([^']+)'`).exec(named)?.[1];
    return found ? [found] : [];
  };
  const endings = [...(/serves:\s*\[([^\]]*)\]/.exec(named)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(
    found => found[1] ?? '',
  );
  return [folder, ...text('name'), ...text('label'), ...endings].filter(word => word.length > 1);
}

/** Where a word stands in a text as a word of its own, whatever its capitals. */
export function standsIn(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i').test(text);
}

test('how the words of a language tool are read, and found', () => {
  const words = wordsOf(
    'language-sample',
    "export const named = { name: 'sample', label: 'Sample', serves: ['.smp', '.sample'] } as const;",
  );
  assert.deepEqual(words, ['language-sample', 'sample', 'Sample', '.smp', '.sample']);
  assert.equal(standsIn("if (file.endsWith('.smp')) {", '.smp'), true);
  assert.equal(standsIn('a SAMPLE of it', 'sample'), true);
  assert.equal(standsIn('resampled', 'sample'), false);
});

test('no file of the part names a language', () => {
  const tools = existsSync(LANGUAGES)
    ? readdirSync(LANGUAGES, { withFileTypes: true }).filter(entry => entry.isDirectory())
    : [];
  const words = new Set(
    tools.flatMap(tool =>
      readdirSync(join(LANGUAGES, tool.name), { withFileTypes: true })
        .filter(version => version.isDirectory() && existsSync(join(LANGUAGES, tool.name, version.name, 'tool.ts')))
        .flatMap(version =>
          wordsOf(tool.name, readFileSync(join(LANGUAGES, tool.name, version.name, 'tool.ts'), 'utf8')),
        ),
    ),
  );
  const found = filesOf(OWN).flatMap(file => {
    const text = readFileSync(file, 'utf8');
    return [...words].filter(word => standsIn(text, word)).map(word => `${file.slice(OWN.length + 1)}: ${word}`);
  });
  assert.deepEqual(found, []);
});
