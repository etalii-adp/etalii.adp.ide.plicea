/* Changing the files of a clone in a browser on the program, with git in a terminal beside it (user story 4; FR-017 to
   FR-023, SC-004, SC-005, SC-012): node test/e2e/write.mjs [name]. What a person changes in the IDE is that change in
   the files and nothing else, git says so, and Undo takes it back. */
import '../git-settings.mjs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { fileOf, LEVEL, makeLarge, nameOf } from '../git/large.mjs';
import { asText, expand, fromEdit, row, shownText } from './page.mjs';
import {
  assert,
  cloneOfExample,
  equal,
  filesHolding,
  inIde,
  moments,
  newPage,
  newPassword,
  onPage,
  open,
  runner,
  signIn,
  startProgram,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long a change shows (SC-005) */
const SOON = 1000;
/* how long a text that was typed in may take to be in its file: the pause after the last key, and the writing */
const SAVED = 3000;

/* a program of its own with a clone of the example open in the IDE */
async function atlas(another, errors, person = {}) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder, person);
  return { program, clone, page };
}
const text = (clone, path) => readFile(join(clone.folder, path), 'utf8');
const put = (clone, path, content) => writeFile(join(clone.folder, path), content);
/* waits until a file of the clone is as somebody expects it */
async function onDisk(clone, path, is, within = SAVED) {
  const until = Date.now() + within;
  for (;;) {
    const now = await text(clone, path);
    if (is(now)) {
      return now;
    }
    assert(Date.now() < until, `${path} is not as expected within ${within} ms: ${JSON.stringify(now.slice(-200))}`);
    await new Promise(next => setTimeout(next, 25));
  }
}
/* what git says changed, as the lines of git status */
const status = clone => clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);
/* the lines git diff takes away and adds, without what it says of the file */
const changedLines = (clone, path) =>
  clone
    .git('diff', '--', path)
    .split('\n')
    .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+) /.test(line));
/* the files and folders that are of another moment than before, but for those that may be */
async function touched(clone, before, ...may) {
  const now = await moments(clone.folder);
  return [...new Set([...Object.keys(before), ...Object.keys(now)])]
    .filter(path => before[path] !== now[path] && !may.includes(path))
    .sort();
}
/* the field a text is typed in, with the caret at the end of one of its lines */
async function caretAfter(page, line) {
  const field = page.locator('#doc textarea.typed');
  await field.focus();
  await field.evaluate((area, at) => {
    const end = area.value.split('\n').slice(0, at).join('\n').length;
    area.setSelectionRange(end, end);
  }, line);
  return field;
}
const menuItem = (page, name) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();

const DOCUMENT = 'documentation/architecture-overview.md';
const GUIDE = 'documentation/onboarding-guide.md';
/* a file of an element kept as the files of a folder, whose tool is not here: it opens as text */
const SQL = 'data-analysis/views/data-quality-monitor/queries.sql';

await test('a text that is typed in is saved by itself, git shows that edit and nothing else, and Undo takes it back', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Views');
    await row(page, 'Data quality monitor').click();
    await page.locator('#doc table.grid tr', { hasText: 'queries.sql' }).click();
    await page.locator('#doc .code.editing').waitFor();
    const was = await text(clone, SQL);
    const before = await moments(clone.folder);

    /* a file beside the items: something typed at the end of its second line */
    await caretAfter(page, 2);
    await page.keyboard.type(', quality');
    const lines = was.split('\n');
    lines[1] += ', quality';
    await onDisk(clone, SQL, now => now === lines.join('\n'));
    equal(status(clone), [` M ${SQL}`], 'what git says changed after an edit of a file');
    equal(changedLines(clone, SQL), ['-' + was.split('\n')[1], '+' + lines[1]], 'what git says the edit is');
    equal(await touched(clone, before, SQL, dirname(SQL)), [], 'what else was touched by the edit');
    assert(
      (await page.evaluate(() => document.activeElement?.matches('#doc textarea.typed'))) === true,
      'The text loses the caret when it is saved.',
    );
    equal(await shownText(page), lines.join('\n'), 'the text that shows after it was saved');

    /* typed on, it is one change with what was typed before: Undo takes the file back to what it was, also when
       what was typed last is not saved yet and the text keeps the caret, as when a menu is opened by a key */
    await page.keyboard.type(', source');
    await fromEdit(page, 'Undo', { caret: true });
    await onDisk(clone, SQL, now => now === was);
    equal(status(clone), [], 'what git says changed after Undo');
    await page.waitForFunction(
      expected =>
        [...document.querySelectorAll('#doc .code .lines > div')].map(e => e.textContent).join('\n') === expected,
      was,
      { timeout: SOON },
    );
    assert((await page.locator('#doc .on-disk').count()) === 0, 'Undo of a text leaves it as changed on disk.');
    /* the field that has the caret holds it as well, or the next key would bring back what was taken back */
    equal(await page.locator('#doc textarea.typed').inputValue(), was, 'what the field holds after Undo');
    await fromEdit(page, 'Redo');
    await onDisk(clone, SQL, now => now.includes(', quality, source'));
    await fromEdit(page, 'Undo');
    await onDisk(clone, SQL, now => now === was);

    /* the document of an item, with the Tab key and a new line */
    await expand(page, 'Documentation');
    await row(page, 'Architecture overview').click();
    await asText(page);
    await page.locator('#doc .code.editing').waitFor();
    const document = await text(clone, DOCUMENT);
    const count = document.split('\n').length;
    await caretAfter(page, count);
    await page.keyboard.type('\n');
    await page.keyboard.press('Tab');
    await page.keyboard.type('A line more.');
    await onDisk(clone, DOCUMENT, now => now === document + '\n  A line more.');
    equal(status(clone), [` M ${DOCUMENT}`], 'what git says changed after an edit of a document');
    /* what was typed is saved before another file shows, and is there when the document shows again */
    await page.keyboard.type(' And more.');
    await row(page, 'Onboarding guide').click();
    await onDisk(clone, DOCUMENT, now => now.endsWith('A line more. And more.'), 400);
    await row(page, 'Architecture overview').click();
    await page.locator('#doc .code.editing', { hasText: 'A line more. And more.' }).waitFor();
    /* and the other file stays the one that shows: it was read before, so it is there at once, and the answer to the
       save of what was typed comes after it. The document area is one for every tab, and that answer is of a tab that
       no longer shows. What is drawn there is watched, because the next thing the folder tells of draws the right
       text again */
    await caretAfter(page, count + 1);
    await page.keyboard.type(' The end.');
    await page.evaluate(() => {
      window.drawnOver = [];
      new MutationObserver(() => {
        const tab = document.querySelector('#tabs .on')?.innerText.trim();
        const shown = document.querySelector('#doc .code')?.textContent ?? '';
        if (tab !== 'Architecture overview' && shown.includes('The end.')) {
          window.drawnOver.push(tab);
        }
      }).observe(document.querySelector('#doc'), { childList: true, subtree: true, characterData: true });
    });
    await row(page, 'Onboarding guide').click();
    await onDisk(clone, DOCUMENT, now => now.endsWith('And more. The end.'), 400);
    await page.waitForTimeout(300);
    equal(await page.evaluate(() => window.drawnOver), [], 'the tabs a text that was saved later was drawn over');
    await asText(page);
    equal(
      await shownText(page),
      await text(clone, GUIDE),
      'the text that shows once the text of another tab was saved',
    );
  } finally {
    await program.stop();
  }
});

/* the Markdown document in a real workspace (etalii.adp spec 107, T009): a change in its Rich text is in its file a
   moment later, git names the line of that block alone, the file holds only Markdown, and Undo takes the change back */
await test('a change of a Markdown document in its Rich text is the line of that block in its file and nothing else, and Undo takes it back', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    await row(page, 'Architecture overview').click();
    await page.locator('#doc .rich-doc').waitFor();
    const was = await text(clone, DOCUMENT);
    const before = await moments(clone.folder);
    await page.locator('#doc .rich-block').nth(1).click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' Typed in Rich text.');
    const now = await onDisk(clone, DOCUMENT, file => file.includes(' Typed in Rich text.'));
    const line = was.split('\n').findIndex(one => one.startsWith('Atlas Platform turns'));
    equal(
      changedLines(clone, DOCUMENT),
      ['-' + was.split('\n')[line], '+' + was.split('\n')[line] + ' Typed in Rich text.'],
      'what git says the edit in Rich text is',
    );
    equal(status(clone), [` M ${DOCUMENT}`], 'what git says changed after an edit in Rich text');
    equal(await touched(clone, before, DOCUMENT, dirname(DOCUMENT)), [], 'what else was touched by the edit');
    assert(!/^(id|kind):/m.test(now), 'The file of a Markdown document holds an id or a kind.');
    await page.locator('#tree').click({ position: { x: 5, y: 5 } });
    await fromEdit(page, 'Undo');
    await onDisk(clone, DOCUMENT, file => file === was);
    equal(status(clone), [], 'what git says changed after Undo of an edit in Rich text');
  } finally {
    await program.stop();
  }
});

/* the row of views of what shows, from the left to the right, with a star at the one that shows */
const views = page =>
  page
    .locator('#dm button')
    .evaluateAll(list => list.map(button => button.dataset.dm + (button.classList.contains('on') ? '*' : '')).join());
const LEVEL_FILE = 'ingestion/.adp';

await test('a level shows as the text of its .adp: what is typed there is saved to that file and is what the level is, and a text that is saved after the level shows as a canvas is not drawn over the canvas', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await row(page, 'Ingestion').click();
    await page.locator('#doc .card').first().waitFor();
    equal(await views(page), 'text,table,canvas*', 'the ways a level shows in');
    await page.locator('#dm [data-dm="text"]').click();
    await page.locator('#doc .code.editing').waitFor();
    const was = await text(clone, LEVEL_FILE);
    equal(await shownText(page), was, 'the text a level shows as');
    equal(await page.locator('#tabs .on').innerText(), 'Ingestion', 'the tab the text of a level is in');

    /* its name is typed over in the file: the level is called that, in the Explorer and on its tab */
    const field = page.locator('#doc textarea.typed');
    await field.focus();
    await field.evaluate(area => {
      const at = area.value.indexOf('"Ingestion"') + 1;
      area.setSelectionRange(at, at + 'Ingestion'.length);
    });
    await page.keyboard.type('Intake');
    const renamed = was.replace('name: "Ingestion"', 'name: "Intake"');
    await onDisk(clone, LEVEL_FILE, now => now === renamed);
    await row(page, 'Intake').waitFor({ timeout: SOON });
    equal(status(clone), [` M ${LEVEL_FILE}`], 'what git says changed after the text of a level was typed in');
    equal(changedLines(clone, LEVEL_FILE), ['-name: "Ingestion"', '+name: "Intake"'], 'what git says the edit is');
    equal(await shownText(page), renamed, 'the text that shows after it was saved');
    equal(await views(page), 'text*,table,canvas', 'the way the level shows in after its text was saved');

    /* What is typed and not saved yet is saved when the level shows as a canvas, and the answer to that comes after
       the canvas was drawn. The document area is one for every way an item shows in, and that answer is of a way
       that no longer shows: nothing of the text is drawn there. */
    await page.evaluate(() => {
      window.drawnOver = [];
      new MutationObserver(() => {
        const shows = document.querySelector('#dm .on')?.dataset.dm;
        if (shows !== 'text' && document.querySelector('#doc textarea.typed')) {
          window.drawnOver.push(shows);
        }
      }).observe(document.querySelector('#doc'), { childList: true, subtree: true });
    });
    await field.evaluate(area => area.setSelectionRange(area.value.length, area.value.length));
    await page.keyboard.type('\n# Asked every hour.');
    await page.locator('#dm [data-dm="canvas"]').click();
    await onDisk(clone, LEVEL_FILE, now => now === renamed + '\n# Asked every hour.');
    await page.waitForTimeout(300);
    equal(
      await page.evaluate(() => window.drawnOver),
      [],
      'the ways of a level a text that was saved later was drawn over',
    );
    assert((await page.locator('#doc .card').count()) > 0, 'The canvas of the level does not show its cards.');
    equal(await views(page), 'text,table,canvas*', 'the way the level shows in after its canvas was chosen');

    /* Undo takes back what was typed, the name with it: it is one change of the file */
    await fromEdit(page, 'Undo');
    await onDisk(clone, LEVEL_FILE, now => now === was);
    await row(page, 'Ingestion').waitFor({ timeout: SOON });
    equal(status(clone), [], 'what git says changed after Undo');
  } finally {
    await program.stop();
  }
});

await test('what is typed while the text before it is being saved is saved before Undo, and is taken back with it, also where the program answers late', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  const page = await newPage(await another(), errors);
  /* what the program says reaches the page late, one thing after the other, once the text shows: a save is then
     still on its way when the person goes on */
  let late = 0;
  /* and is held back altogether until a test lets it through */
  let held = Promise.resolve();
  let letThrough = () => undefined;
  const holdBack = () => {
    held = new Promise(go => (letThrough = go));
  };
  await page.routeWebSocket(/.*/, socket => {
    const server = socket.connectToServer();
    socket.onMessage(message => server.send(message));
    let last = Promise.resolve();
    server.onMessage(message => {
      const wait = late;
      const until = held;
      last = last
        .then(() => until)
        .then(() => new Promise(go => setTimeout(go, wait)))
        .then(() => socket.send(message));
    });
  });
  await inIde(page, program, clone.folder);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Views');
    await row(page, 'Data quality monitor').click();
    await page.locator('#doc table.grid tr', { hasText: 'queries.sql' }).click();
    await page.locator('#doc .code.editing').waitFor();
    const was = await text(clone, SQL);
    await caretAfter(page, 2);
    late = 150;
    await page.keyboard.type(', quality');
    await onDisk(clone, SQL, now => now.includes(', quality'));
    /* the file is written, and the page was not told yet */
    await page.keyboard.type(', source');
    await fromEdit(page, 'Undo', { caret: true, within: 10000 });
    await onDisk(clone, SQL, now => now === was, 10000);
    await page.waitForFunction(expected => document.querySelector('#doc textarea.typed')?.value === expected, was, {
      timeout: 10000,
    });
    late = 0;
    await page.waitForTimeout(1000);
    equal(await text(clone, SQL), was, 'the file a moment after Undo');
    equal(status(clone), [], 'what git says changed after Undo');
    assert((await page.locator('#doc .on-disk').count()) === 0, 'Undo leaves a text as changed on disk.');

    /* What is typed while the text before it is being saved, and is then left for another file, is saved as soon as
       that save is answered, and not a pause later: whoever went elsewhere types no key there, and Undo, a commit or
       a look at the file in a terminal right after would be of the text without its end. The answer is held back
       until the person has left, so that the save is still on its way then, however fast the program is. */
    await caretAfter(page, 2);
    holdBack();
    await page.keyboard.type(', quality');
    await onDisk(clone, SQL, now => now.includes(', quality'));
    await page.keyboard.type(', source');
    await row(page, 'Data quality monitor').click();
    await page.locator('#doc textarea.typed').waitFor({ state: 'detached' });
    const first = was.split('\n');
    first[1] += ', quality';
    equal(await text(clone, SQL), first.join('\n'), 'the file while its save is not answered');
    letThrough();
    await onDisk(clone, SQL, now => now.includes(', quality, source'), 400);
  } finally {
    await program.stop();
  }
});

await test('a file that changed on disk while it was typed in is not written over: both are kept until the person chooses', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    await row(page, 'Architecture overview').click();
    await asText(page);
    await page.locator('#doc .code.editing').waitFor();
    const was = await text(clone, DOCUMENT);
    const count = was.split('\n').length;
    const theirs = '# Changed in a terminal\n' + was;

    /* somebody changes the file in a terminal while it is typed in here */
    await caretAfter(page, count);
    await page.keyboard.type('\nMine.');
    await put(clone, DOCUMENT, theirs);
    const asked = page.locator('#doc .on-disk');
    await asked.waitFor();
    await page.waitForTimeout(1200);
    equal(await text(clone, DOCUMENT), theirs, 'the file on disk, which nobody chose to write over');
    equal(await page.locator('#doc textarea.typed').inputValue(), was + '\nMine.', 'the text that was typed in');
    /* typing goes on, and still nothing is written */
    await page.locator('#doc textarea.typed').focus();
    await page.keyboard.type(' More.');
    await page.waitForTimeout(1200);
    equal(await text(clone, DOCUMENT), theirs, 'the file on disk after more was typed');

    /* the difference between the two shows: what is on disk alone, and what is here alone */
    await asked.locator('button', { hasText: 'Show Difference' }).click();
    const difference = await page.locator('#doc .code.difference > div').allTextContents();
    assert(
      difference.includes('-# Changed in a terminal') && difference.includes('+Mine. More.'),
      `The difference shows ${JSON.stringify(difference)}.`,
    );
    await asked.locator('button', { hasText: 'Hide Difference' }).click();

    /* Keep Mine writes the text here over the file as it is now */
    await asked.locator('button', { hasText: 'Keep Mine' }).click();
    await onDisk(clone, DOCUMENT, now => now === was + '\nMine. More.');
    await asked.waitFor({ state: 'detached' });

    /* and Load from Disk takes the file as it is on disk, and what was typed is gone */
    await page.locator('#doc textarea.typed').focus();
    await page.keyboard.type(' Even more.');
    await put(clone, DOCUMENT, theirs);
    await asked.waitFor();
    /* a file that is written in place is empty for a moment, and the program may have read it just then: what is
       loaded is what the IDE read last, so the file as it was written is waited for, where the difference shows it */
    await asked.locator('button', { hasText: 'Show Difference' }).click();
    await page.locator('#doc .code.difference > div', { hasText: /^-# Changed in a terminal$/ }).waitFor();
    await asked.locator('button', { hasText: 'Hide Difference' }).click();
    await asked.locator('button', { hasText: 'Load from Disk' }).click();
    await asked.waitFor({ state: 'detached' });
    equal(await page.locator('#doc textarea.typed').inputValue(), theirs, 'the text after Load from Disk');
    await page.waitForTimeout(1200);
    equal(await text(clone, DOCUMENT), theirs, 'the file on disk after Load from Disk');

    /* a file nobody typed in follows what is on disk, and nobody is asked */
    await put(clone, DOCUMENT, was);
    await page.waitForFunction(expected => document.querySelector('#doc textarea.typed')?.value === expected, was, {
      timeout: 2000,
    });
    assert((await asked.count()) === 0, 'A text nobody typed in asks what to do with a change on disk.');
  } finally {
    await program.stop();
  }
});

/* what git says changed once everything is staged, so that a file that was renamed or moved shows as one rename */
const staged = clone => {
  clone.git('add', '--all');
  const lines = clone.git('status', '--porcelain').split('\n').filter(Boolean).sort();
  clone.git('reset', '--quiet');
  return lines;
};
const there = (clone, path) =>
  stat(join(clone.folder, path)).then(
    () => true,
    () => false,
  );
/* types a name into the field of the Explorer that asks for one, once it is there */
const named = async (page, name) => {
  await page.locator('#rn').waitFor();
  await page.waitForFunction(() => document.activeElement?.id === 'rn');
  await page.keyboard.type(name);
};
await test('a text that is typed in while the program is stopped is kept, and is saved when the program is back', async ({
  another,
  errors,
}) => {
  let { program, clone, page } = await atlas(another, errors, { keep: true });
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    await row(page, 'Architecture overview').click();
    await asText(page);
    await page.locator('#doc .code.editing').waitFor();
    const was = await text(clone, DOCUMENT);
    const count = was.split('\n').length;

    const { home, port } = program;
    await program.stop();
    await page.locator('#status', { hasText: 'Storage offline' }).waitFor({ timeout: 15000 });
    await caretAfter(page, count);
    await page.keyboard.type('Typed while the program was away.\n');
    /* nothing can be saved, the text stays, and the page does not say so again with every try */
    await page.waitForTimeout(2500);
    equal(await text(clone, DOCUMENT), was, 'the file while the program is stopped');
    equal(
      await page.locator('#doc textarea.typed').inputValue(),
      was + 'Typed while the program was away.\n',
      'the text that was typed in while the program is stopped',
    );
    assert((await page.locator('.toast').count()) <= 1, 'The page says with every try that the text is not saved.');

    program = await startProgram({ home, args: ['--port', String(port)] });
    await page.locator('#status', { hasText: 'Storage offline' }).waitFor({ state: 'detached', timeout: 15000 });
    await onDisk(clone, DOCUMENT, now => now === was + 'Typed while the program was away.\n', 8000);
    equal(changedLines(clone, DOCUMENT), ['+Typed while the program was away.'], 'what git diff says of the file');
    equal(
      await page.locator('#doc textarea.typed').inputValue(),
      was + 'Typed while the program was away.\n',
      'the text once the program is back',
    );
    assert((await page.locator('#doc .on-disk').count()) === 0, 'The page asks about a file nobody else changed.');
  } finally {
    await program.stop();
  }
});

/* what a person does in the Explorer */
const newIn = async (page, level, kind, name) => {
  await row(page, level).click({ button: 'right' });
  await menuItem(page, 'New').click();
  await menuItem(page, 'New')
    .locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${kind}")`) })
    .first()
    .click();
  await named(page, name);
  await page.keyboard.press('Enter');
};
const rename = async (page, from, to) => {
  await row(page, from).click();
  await page.keyboard.press('F2');
  await named(page, to);
  await page.keyboard.press('Enter');
};
const moveTo = async (page, name, level) => {
  await row(page, name).click();
  await page.keyboard.press('F6');
  await page.locator('.dlg #mv-to').selectOption({ label: level });
  await page.locator('.dlg .btn.pri').click();
};
const remove = async (page, name) => {
  await row(page, name).click();
  await page.locator('#tree').press('Delete');
};
const depth = (page, name) => row(page, name).evaluate(e => e.style.getPropertyValue('--d'));
const ENTRY =
  /^\+ {2}- \{ id: [0-9a-z]{25}, file: meeting-notes\.md, name: "Meeting notes", kind: adp\/document-markdown@[\d.]+ \}$/;
const DOCS = 'documentation';

await test('a README.md and an .html dropped into a level show as a Markdown document and an HTML document, a change in Rich text is in the file within a second and holds no id, and the level keeps their entries once it changes', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    await put(clone, `${DOCS}/README.md`, '# Read me\n\nDropped in from elsewhere.\n');
    await put(
      clone,
      `${DOCS}/notice.html`,
      '<!doctype html>\n<html><body>\n<h1>Notice</h1>\n<p>Dropped in too.</p>\n</body></html>\n',
    );
    clone.git('add', '--all');
    clone.git('commit', '--quiet', '-m', 'Dropped in');
    /* a file that no entry names shows by its file's name, in the tool of its kind */
    await row(page, 'README').waitFor({ timeout: 5000 });
    await row(page, 'notice').waitFor({ timeout: 5000 });
    await row(page, 'notice').click();
    await page.locator('#doc .htmldoc .rich-doc').waitFor();
    assert(
      (await page.locator('#doc .rich-doc').innerText()).includes('Dropped in too.'),
      'The HTML document does not show its body.',
    );
    await row(page, 'README').click();
    await page.locator('#doc .markdown .rich-doc').waitFor();
    await page.locator('#doc .rich-block').nth(1).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' Changed here.');
    /* from the last key: the rich view's pause after it, and the writing */
    const started = Date.now();
    const now = await onDisk(clone, `${DOCS}/README.md`, file => file.includes(' Changed here.'));
    assert(Date.now() - started < SOON, `The change was in its file after ${Date.now() - started} ms.`);
    equal(now, '# Read me\n\nDropped in from elsewhere. Changed here.\n', 'the file after a change in Rich text');
    equal(
      changedLines(clone, `${DOCS}/README.md`),
      ['-Dropped in from elsewhere.', '+Dropped in from elsewhere. Changed here.'],
      'what git says the edit is',
    );
    assert(!(await text(clone, `${DOCS}/.adp`)).includes('README.md'), 'The level names the README before it changed.');
    /* once the level changes, as by a rename of another of its items, its entries are kept in its .adp */
    await rename(page, 'Onboarding guide', 'Getting started');
    await row(page, 'Getting started').waitFor();
    const level = await onDisk(clone, `${DOCS}/.adp`, file => file.includes('name: "Getting started"'));
    assert(
      /file: README\.md, name: "README", kind: adp\/document-markdown/.test(level),
      `The level's .adp has no entry for the README: ${level}`,
    );
    assert(
      /file: notice\.html, name: "notice", kind: adp\/document-html/.test(level),
      `The level's .adp has no entry for the HTML file: ${level}`,
    );
  } finally {
    await program.stop();
  }
});

await test('an add, a rename, a move and a delete are each that change in the files and nothing else, a second window shows each within a second, and Undo takes each back', async ({
  another,
  errors,
}) => {
  const person = { email: 'dana@example.test', password: newPassword() };
  const { program, clone, page } = await atlas(another, errors, person);
  try {
    /* the same person in a second window, which has the levels open that change */
    const two = await newPage(await another(), errors);
    await open(two, program, 'login/');
    await onPage(two, 'login');
    await signIn(two, person);
    await onPage(two, 'projects');
    await two.locator('.pj-row').first().dblclick();
    await onPage(two, 'ide');
    for (const window of [page, two]) {
      await expand(window, 'Atlas Platform');
      await expand(window, 'Documentation');
      await expand(window, 'Runbooks');
    }
    const elsewhere = (name, state = 'visible') => row(two, name).waitFor({ state, timeout: SOON });

    /* a new document: its file, and one line more in the .adp of its level */
    await newIn(page, 'Documentation', 'Markdown document', 'Meeting notes');
    await row(page, 'Meeting notes').waitFor();
    await elsewhere('Meeting notes');
    equal(
      await text(clone, `${DOCS}/meeting-notes.md`),
      '# Meeting notes\n\nStart writing here.\n',
      'the file of a new document, which starts with the name it was given',
    );
    equal(staged(clone), [`A  ${DOCS}/meeting-notes.md`, `M  ${DOCS}/.adp`], 'what git says changed after an add');
    const added = changedLines(clone, `${DOCS}/.adp`);
    assert(added.length === 1 && ENTRY.test(added[0]), `An add changes the .adp by ${JSON.stringify(added)}.`);
    clone.git('add', '--all');
    clone.git('commit', '--quiet', '-m', 'Meeting notes');

    /* another name: only the name the .adp keeps changes, the file keeps its own (Rename File renames that) */
    await rename(page, 'Onboarding guide', 'Getting started');
    await row(page, 'Getting started').waitFor();
    await elsewhere('Getting started');
    equal(staged(clone), [`M  ${DOCS}/.adp`], 'what git says changed after a rename');
    equal(
      changedLines(clone, `${DOCS}/.adp`).map(line => line.replace(/id: \w+/, 'id').replace(/@[\d.]+/, '')),
      [
        '-  - { id, file: onboarding-guide.md, name: "Onboarding guide", kind: adp/document-markdown }',
        '+  - { id, file: onboarding-guide.md, name: "Getting started", kind: adp/document-markdown }',
      ],
      'what a rename changes in the .adp',
    );
    await page.keyboard.press('Control+z');
    await row(page, 'Onboarding guide').waitFor();
    await elsewhere('Onboarding guide');
    equal(status(clone), [], 'what git says changed after Undo of a rename');

    /* to another level: the file is moved, which git sees as one rename, one line leaves an .adp and one is added to
       the other */
    await moveTo(page, 'Onboarding guide', 'Atlas Platform / Documentation / Runbooks');
    await page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'Moved Onboarding guide to Runbooks' })
      .waitFor({ state: 'attached' });
    const started = Date.now();
    while ((await depth(two, 'Onboarding guide')) !== (await depth(two, 'Portal outage'))) {
      assert(Date.now() - started < SOON, 'The second window does not show the item in the level it was moved to.');
      await two.waitForTimeout(25);
    }
    equal(
      staged(clone),
      [
        `M  ${DOCS}/.adp`,
        `M  ${DOCS}/runbooks/.adp`,
        `R  ${DOCS}/onboarding-guide.md -> ${DOCS}/runbooks/onboarding-guide.md`,
      ],
      'what git says changed after a move',
    );
    equal(
      [changedLines(clone, `${DOCS}/.adp`), changedLines(clone, `${DOCS}/runbooks/.adp`)].map(lines =>
        lines.map(line => line.replace(/id: \w+/, 'id').replace(/@[\d.]+/, '')),
      ),
      [
        ['-  - { id, file: onboarding-guide.md, name: "Onboarding guide", kind: adp/document-markdown }'],
        ['+  - { id, file: onboarding-guide.md, name: "Onboarding guide", kind: adp/document-markdown }'],
      ],
      'what a move changes in the two .adp files',
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => !document.querySelector('.toast')?.textContent?.includes('Moved'));
    while (status(clone).length) {
      assert(Date.now() - started < 5000, `Undo of a move leaves ${JSON.stringify(status(clone))}.`);
      await page.waitForTimeout(25);
    }

    /* deleted: its file is gone, and its line */
    await remove(page, 'Meeting notes');
    await row(page, 'Meeting notes').waitFor({ state: 'detached' });
    await elsewhere('Meeting notes', 'detached');
    equal(staged(clone), [`D  ${DOCS}/meeting-notes.md`, `M  ${DOCS}/.adp`], 'what git says changed after a delete');
    const removed = changedLines(clone, `${DOCS}/.adp`);
    assert(
      removed.length === 1 && ENTRY.test(removed[0].replace(/^-/, '+')),
      `A delete changes the .adp by ${JSON.stringify(removed)}.`,
    );
    /* Undo, from the message that says it was deleted, puts all of it back */
    await page.locator('.toast button').click();
    await row(page, 'Meeting notes').waitFor();
    await elsewhere('Meeting notes');
    equal(status(clone), [], 'what git says changed after Undo of a delete');

    /* what a person sets for themselves is in no file git offers, and nothing of who they are is in the project */
    await row(page, 'Documentation').click({ button: 'right' });
    await menuItem(page, 'View As').click();
    await menuItem(page, 'View As')
      .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("File System")') })
      .first()
      .click();
    await page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'Documentation now shows as File System' })
      .waitFor({ state: 'attached' });
    assert(
      (await text(clone, `${DOCS}/.user.adp`).catch(() => '')).includes('view: files'),
      'How a person has a level show is not kept in its .user.adp.',
    );
    equal(status(clone), [], 'what git says changed after a person set how a level shows');
    equal(
      (await filesHolding(clone.folder, [person.email, person.password, 'Dana Lee'])).map(file =>
        file.slice(clone.folder.length + 1),
      ),
      [],
      'the files of the project that hold something of the person',
    );
  } finally {
    await program.stop();
  }
});

/* the colour the icon of a row of the Explorer is drawn in */
const iconOf = (page, name) =>
  row(page, name)
    .locator(':scope > svg.i')
    .evaluate(svg => [...svg.classList].filter(one => one.startsWith('c-')).join(' '));
const colourIn = async (page, name, colour) => {
  await row(page, name).click({ button: 'right' });
  await menuItem(page, 'Change Icon').click();
  await page.locator(`.ipick [data-colour="${colour}"]`).click();
  await page.waitForFunction(() => !document.querySelector('.ipick'));
};

await test('the colour of an icon is one line of the .adp that keeps the icon and nothing else, a second window shows it within a second, the colour of the kind leaves the files as they were, and Undo takes a colour back', async ({
  another,
  errors,
}) => {
  const person = { email: 'dana@example.test', password: newPassword() };
  const { program, clone, page } = await atlas(another, errors, person);
  try {
    const two = await newPage(await another(), errors);
    await open(two, program, 'login/');
    await onPage(two, 'login');
    await signIn(two, person);
    await onPage(two, 'projects');
    await two.locator('.pj-row').first().dblclick();
    await onPage(two, 'ide');
    for (const window of [page, two]) {
      await expand(window, 'Atlas Platform');
      await expand(window, 'Documentation');
    }
    const shows = async (window, name, colour, within = SAVED) => {
      const from = Date.now();
      while ((await iconOf(window, name)) !== 'c-' + colour) {
        assert(
          Date.now() - from < within,
          `The icon of ${name} is ${await iconOf(window, name)} and not ${colour} within ${within} ms.`,
        );
        await window.waitForTimeout(25);
      }
    };
    /* an item that is one file: its colour is in its line of the .adp of its level */
    const ofKind = (await iconOf(page, 'Onboarding guide')).slice(2);
    const other = ofKind === 'orange' ? 'teal' : 'orange';
    await colourIn(page, 'Onboarding guide', other);
    await shows(page, 'Onboarding guide', other);
    await shows(two, 'Onboarding guide', other, SOON);
    equal(status(clone), [` M ${DOCS}/.adp`], 'what git says changed after the colour of an icon');
    equal(
      changedLines(clone, `${DOCS}/.adp`).map(line => line.replace(/id: \w+/, 'id').replace(/@[\d.]+/, '')),
      [
        '-  - { id, file: onboarding-guide.md, name: "Onboarding guide", kind: adp/document-markdown }',
        `+  - { id, file: onboarding-guide.md, name: "Onboarding guide", kind: adp/document-markdown, colour: ${other} }`,
      ],
      'what the colour of an icon changes in the .adp',
    );
    /* a level: its colour is in its own .adp, under its icon */
    const ofLevel = (await iconOf(page, 'Documentation')).slice(2);
    await colourIn(page, 'Documentation', 'purple');
    await shows(page, 'Documentation', 'purple');
    await shows(two, 'Documentation', 'purple', SOON);
    equal(
      changedLines(clone, `${DOCS}/.adp`).filter(line => !line.includes('onboarding-guide.md')),
      ['+colour: purple'],
      'what the colour of the icon of a level changes in its .adp',
    );
    assert(
      /^icon: book\ncolour: purple$/m.test(await text(clone, `${DOCS}/.adp`)),
      'The colour of the icon of a level is not under its icon.',
    );
    /* the colour of the kind takes the line away again: the file is as it was, and so is git */
    await colourIn(page, 'Documentation', ofLevel);
    await onDisk(clone, `${DOCS}/.adp`, now => !now.includes('colour: purple'));
    await colourIn(page, 'Onboarding guide', ofKind);
    await shows(page, 'Onboarding guide', ofKind);
    await shows(two, 'Onboarding guide', ofKind, SOON);
    equal(status(clone), [], 'what git says changed once every icon has the colour of its kind again');
    /* Undo gives the colour back */
    await row(page, 'Onboarding guide').click();
    await page.keyboard.press('Control+z');
    await shows(page, 'Onboarding guide', other);
    equal(status(clone), [` M ${DOCS}/.adp`], 'what git says changed after Undo of the last colour');
    await page.keyboard.press('Control+z');
    await shows(page, 'Documentation', 'purple');
    await page.keyboard.press('Control+z');
    await shows(page, 'Documentation', ofLevel);
    await page.keyboard.press('Control+z');
    await shows(page, 'Onboarding guide', ofKind);
    equal(status(clone), [], 'what git says changed after Undo of every colour');
  } finally {
    await program.stop();
  }
});

await test('in a folder of a thousand files an add, a rename, a move and a delete each show in the Explorer within a second', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await makeLarge(join(program.home, 'thousand'), 1000);
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await expand(page, 'Large');
    await expand(page, LEVEL);
    await row(page, nameOf(1)).waitFor();
    const took = {};
    /* each is timed from the key or the click that asks for it to the row that shows it */
    const within = async (what, ask, shows) => {
      const started = Date.now();
      await ask();
      await shows();
      took[what] = Date.now() - started;
      assert(took[what] <= SOON, `${what} took ${took[what]} ms to show, longer than ${SOON} ms.`);
    };
    const enter = () => page.keyboard.press('Enter');

    await row(page, LEVEL).click({ button: 'right' });
    await menuItem(page, 'New').click();
    await within(
      'An add',
      () =>
        menuItem(page, 'New')
          .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("Markdown document")') })
          .first()
          .click(),
      () => page.locator('#rn').waitFor(),
    );
    /* what was added is the last of the level, so the rows the rest is asked of are the ones beside it, which are drawn */
    await named(page, 'Added');
    await within('The name of what was added', enter, () => row(page, 'Added').waitFor());
    await row(page, nameOf(1000)).click();
    await page.keyboard.press('F2');
    await named(page, 'Renamed');
    await within('A rename', enter, () => row(page, 'Renamed').waitFor());
    await row(page, nameOf(999)).click();
    await page.keyboard.press('F6');
    await page.locator('.dlg #mv-to').selectOption({ label: 'Large' });
    await within(
      'A move',
      () => page.locator('.dlg .btn.pri').click(),
      () =>
        page
          .locator('.toast, [data-panel="problems"] .prb > button', { hasText: `Moved ${nameOf(999)} to Large` })
          .waitFor({ state: 'attached' }),
    );
    await row(page, nameOf(998)).click();
    await within(
      'A delete',
      () => page.locator('#tree').press('Delete'),
      () => row(page, nameOf(998)).waitFor({ state: 'detached' }),
    );
    console.log(
      '      ' +
        Object.entries(took)
          .map(([what, ms]) => `${what}: ${ms} ms`)
          .join(', '),
    );

    /* and each is that change alone among the thousand: the rename changes only the name its .adp keeps */
    equal(
      staged(clone),
      [
        'A  many/added.md',
        'D  many/' + fileOf(998),
        'M  .adp',
        'M  many/.adp',
        `R  many/${fileOf(999)} -> ${fileOf(999)}`,
      ],
      'what git says changed in the folder of a thousand files',
    );
    assert(await there(clone, 'many/' + fileOf(5)), 'A file nobody touched is gone.');
    equal(changedLines(clone, 'many/.adp').length, 5, 'how many lines of the .adp of a thousand entries changed');
  } finally {
    await program.stop();
  }
});

/* shows the files of a level in the Explorer */
const viewFiles = async (page, level) => {
  await row(page, level).click({ button: 'right' });
  await menuItem(page, 'View As').click();
  await menuItem(page, 'View As')
    .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("File System")') })
    .first()
    .click();
};

await test('a .speckit.yaml file of a level that does not take a Spec Kit is added as one from its context menu, and keeps its file (spec 112)', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const file = 'documentation/plans.speckit.yaml';
    const kept = '# Plans\nroot: ..\n';
    await put(clone, file, kept);
    await expand(page, 'Atlas Platform');
    await viewFiles(page, 'Documentation');
    /* the File System view shows the files of Documentation, the new one among them once the program has seen it */
    /* switching the view opens Documentation by itself, after a moment; where it does not, it is opened */
    const shown = () =>
      row(page, 'release-banner.png')
        .waitFor({ timeout: 5000 })
        .then(
          () => true,
          () => false,
        );
    if (!(await shown())) {
      await expand(page, 'Documentation');
      await row(page, 'release-banner.png').waitFor({ timeout: 15000 });
    }
    await row(page, 'plans.speckit.yaml').waitFor({ timeout: 15000 });
    await row(page, 'plans.speckit.yaml').click({ button: 'right' });
    /* no other file is offered it */
    await menuItem(page, 'Add as Spec Kit').click();
    await onDisk(clone, 'documentation/.adp', now =>
      /file: plans\.speckit\.yaml, name: "plans", kind: adp\/github-spec-kit@0\.0\.1/.test(now),
    );
    equal(await text(clone, file), kept, 'the file stays as it was');
    await page.locator('#doc .sk-tiles, #doc .sk-empty').first().waitFor();
    await row(page, 'architecture-overview.md').click({ button: 'right' });
    equal(await menuItem(page, 'Add as Spec Kit').count(), 0, 'a file of another ending is offered no Spec Kit');
    await page.keyboard.press('Escape');
    /* a picture is the document of an image itself, and is left as it is */
    const banner = await readFile(join(clone.folder, 'documentation/release-banner.png'));
    await put(clone, 'ingestion/site.png', banner);
    await viewFiles(page, 'Ingestion');
    if (!(await row(page, 'site.png').isVisible())) {
      await expand(page, 'Ingestion');
    }
    await row(page, 'site.png').click({ button: 'right' });
    await menuItem(page, 'Add as Image').click();
    await onDisk(clone, 'ingestion/.adp', now =>
      /file: site\.png, name: "site", kind: adp\/document-image@0\.0\.1/.test(now),
    );
    equal(
      (await readFile(join(clone.folder, 'ingestion/site.png'))).equals(banner),
      true,
      'the picture stays as it was',
    );
    await page.locator('#doc .im-room[data-ready]').waitFor();
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of changing files'));
