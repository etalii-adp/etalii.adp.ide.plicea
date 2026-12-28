/* The ADP settings language and the check of the service agree (etalii.adp spec 126, T021). The service holds every
   .adp it reads to the schema of its kind (src/core/service/workspace/checks/settings-checks.ts), in Node alone; the language
   holds the text of one that is open to the same schema, wherever Plicea runs. Over every .adp of the examples that
   the service reads as settings: neither finds anything in a file as it is, and where the name of a child's folder or
   file is made one no schema allows, both find it or neither does, the language on the line it is on.

   Most of what a schema refuses never reaches the service's check: the reader of an .adp (src/core/disk/settings.ts)
   refuses a key it does not know and a value of the wrong type itself, and says so as a problem of its own. Such a text
   is not compared here; the language marks it where it is wrong all the same (adp-examples.test.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSettings } from '../../../../../core/disk/write-settings';
import { settingsFindings } from '../../../../../core/service/workspace/checks/settings-checks';
import { exampleFiles, findingsOf } from './support';

/* what the service's check says of a text: undefined where the text is not read as settings */
function checkOf(text: string): string[] | undefined {
  const read = readSettings(text);
  return 'error' in read ? undefined : settingsFindings(read.settings.kind, read.plain);
}

/* the text with the first name of a child's folder or file made one with a folder before it, and the line it is on;
   undefined where it names none */
function withWrongName(text: string): { text: string; line: number } | undefined {
  const lines = text.split('\n');
  for (const [at, line] of lines.entries()) {
    for (const key of [' folder: ', ' file: ']) {
      const from = line.indexOf(key);
      const rest = from < 0 ? '' : line.slice(from + key.length);
      const name = rest.split(/[ ,}]/)[0];
      if (line.startsWith('  - {') && name && !name.startsWith('"')) {
        lines[at] = `${line.slice(0, from + key.length)}"a/b"${rest.slice(name.length)}`;
        return { text: lines.join('\n'), line: at };
      }
    }
  }
  return undefined;
}

test('the language and the check of the service find the same in the examples', async () => {
  const files = await exampleFiles();
  let compared = 0;
  let both = 0;
  const differ: string[] = [];
  for (const { address, text } of files) {
    const check = checkOf(text);
    const language = await findingsOf(address, text);
    if (check === undefined || language === undefined) {
      continue;
    }
    compared++;
    if (check.length || language.length) {
      differ.push(`${address}: the check ${check.length}, the language ${language.length}`);
      continue;
    }
    const wrong = withWrongName(text);
    const checked = wrong && checkOf(wrong.text);
    if (!wrong || checked === undefined) {
      continue;
    }
    const found = (await findingsOf(address, wrong.text)) ?? [];
    const byCheck = checked.some(one => /\.(folder|file) /.test(one));
    const byLanguage = found.some(one => one.range.start.line === wrong.line);
    both += byCheck && byLanguage ? 1 : 0;
    if (byCheck !== byLanguage || checked.length !== found.length) {
      differ.push(
        `${address}: the check ${JSON.stringify(checked)}, the language ${JSON.stringify(found.map(one => `${one.range.start.line + 1}: ${one.message}`))}`,
      );
    }
  }
  assert.ok(compared > 200, `${compared} files`);
  assert.deepEqual(differ, []);
  assert.ok(both > 100, `${both} files in which both found the name`);
});
