/* The languages whose service can run code of a project (etalii.adp spec 126, story 6, FR-029, FR-030, SC-008), as a
   person meets them on the Smart Meter Hub of the Atlas Platform, a project that was not made on this computer: on
   opening a Rust file Plicea asks whether the project is trusted and starts nothing; Not Now leaves it so; Trust
   Project in the menu of the status bar starts the language service, which then tells the Problems what it finds;
   Stop Trusting Project ends it and takes away what it found; and the answer is kept outside the project. The
   rust-analyzer and the cargo of this test are programs of the test: the first speaks the protocol
   (src/tools/ide/ide-language/0.0.1/tests/server.mjs) and leaves a file behind each time it is started, so the test
   sees that nothing ran. It needs Node.js alone: run it after npm run build, as node test/e2e/language-code.mjs. With
   SHOT=<folder> it keeps pictures there. */
import '../git-settings.mjs';
import { existsSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { expand, row, viewAs } from './page.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const SERVER = resolve('src/tools/ide/ide-language/0.0.1/tests/server.mjs');
const status = (page, says) => page.locator(`#st-language:text-is("${says}")`);
const notice = page => page.locator('[data-notice="language-trust"]');
const shot = async (page, name, of = page) => {
  if (process.env.SHOT) {
    await of.screenshot({ path: join(process.env.SHOT, `${name}.png`) });
  }
};
const settingsOpen = async (page, tool) => {
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Tools"]').click();
  const fold = page.locator(`.st-row[data-key="tools.${tool}"] .st-fold`);
  if ((await fold.getAttribute('aria-expanded')) !== 'true') {
    await fold.click();
  }
  await page.locator(`.st-row[data-key="tools.${tool}"]`).evaluate(one => one.scrollIntoView());
};

/* the programs of the test are shell scripts, which Windows does not run */
if (process.platform !== 'win32') {
  await test('a language that can run code of a project starts only once the person trusts the project', async ({
    another,
    errors,
  }) => {
    const bin = await mkdtemp(join(tmpdir(), 'plicea-language-code-'));
    const started = join(bin, 'started');
    await writeFile(
      join(bin, 'rust-analyzer'),
      `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "rust-analyzer 0.3.3162-standalone"; exit 0; fi\necho started >> "${started}"\nexec "${process.execPath}" "${SERVER}"\n`,
    );
    await writeFile(join(bin, 'cargo'), '#!/bin/sh\necho "cargo 1.101.0"\n');
    await chmod(join(bin, 'rust-analyzer'), 0o755);
    await chmod(join(bin, 'cargo'), 0o755);
    const program = await startProgram({ env: { PATH: [bin, process.env.PATH ?? ''].join(delimiter) } });
    try {
      const clone = await cloneOfExample(program.home, 'atlas-platform');
      const page = await newPage(await another(), errors);
      await page.setViewportSize({ width: 1500, height: 1000 });
      page.setDefaultTimeout(20000);
      await inIde(page, program, clone.folder);
      await row(page, 'Applications').waitFor();
      await expand(page, 'Applications');
      await viewAs(page, 'Smart Meter Hub', 'File System');
      await expand(page, 'crates');
      await expand(page, 'meter-cli');
      await expand(page, 'src');
      await row(page, 'main.rs').dblclick();
      await page.locator('#doc .code').waitFor();

      /* the question, with what trusting allows and the two answers; nothing was started */
      await notice(page).waitFor();
      const asked = (await notice(page).textContent()) ?? '';
      equal(asked.includes('Trust this project?'), true, 'the question');
      equal(asked.includes('can run code of this project on your computer'), true, 'what trusting allows');
      equal(asked.includes('kept on this computer, not in the project'), true, 'where the answer is kept');
      equal(await notice(page).locator('button', { hasText: 'Trust Project' }).count(), 1, 'Trust Project');
      equal(await notice(page).locator('button', { hasText: 'Not Now' }).count(), 1, 'Not Now');
      await status(page, 'Rust language: not trusted').waitFor();
      equal(existsSync(started), false, 'nothing was started before the answer');
      await shot(page, 'language-trust-question');

      /* Not Now: the file stays plain text, and still nothing was started */
      await notice(page).locator('button', { hasText: 'Not Now' }).click();
      await notice(page).waitFor({ state: 'detached' });
      await page.locator('#doc .code textarea').focus();
      await page.keyboard.press('Control+Home');
      await page.keyboard.type('// wrong\n');
      await page.waitForTimeout(1500);
      await status(page, 'Rust language: not trusted').waitFor();
      equal(existsSync(started), false, 'nothing was started after Not Now');
      equal(await notice(page).count(), 0, 'the question is not asked twice');

      /* the settings name the program that would run, and that it runs code of the project is no secret there */
      await settingsOpen(page, 'rustlang');
      await page
        .locator('.st-row[data-key="toolOwn.rustlang.program"] .st-found', {
          hasText: `rust-analyzer 0.3.3162-standalone, ${join(bin, 'rust-analyzer')}`,
        })
        .waitFor();
      await shot(page, 'rust-language-settings', page.locator('#settings'));
      await page.locator('.dlg button', { hasText: 'Cancel' }).click();
      await page.locator('#settings').waitFor({ state: 'detached' });

      /* the menu of the status bar offers to trust it: then the language service starts and tells what it finds */
      await status(page, 'Rust language: not trusted').click();
      const lines = page.locator('body > .menu .mi');
      await lines.filter({ hasText: 'Trust Project' }).waitFor();
      for (const label of await lines.allTextContents()) {
        equal(/(\.\.\.|…)$/.test(label.trim()), false, `the menu line ${label} ends in no ellipsis`);
      }
      await shot(page, 'language-trust-menu');
      await lines.filter({ hasText: 'Trust Project' }).click();
      await status(page, 'Rust language').waitFor();
      equal((await readFile(started, 'utf8')).trim(), 'started', 'it was started once');
      await page.locator('[data-tw="problems"]').first().click();
      const told = page.locator('[data-panel="problems"] .prb > button', { hasText: 'This is wrong.' });
      await told.waitFor();
      equal(/Rust/.test((await told.textContent()) ?? ''), true, 'who found it');

      /* the answer is kept for the person in the data folder, and nowhere in the project */
      const kept = join(program.data, 'trust');
      const files = await readdir(kept);
      equal(files.length, 1, 'one file of answers, of the one person');
      const answers = Object.entries(JSON.parse(await readFile(join(kept, files[0]), 'utf8')));
      equal(answers.length, 1, 'one answer');
      equal(answers[0][1], true, 'the project is trusted');

      /* taking the trust back ends the language service and takes away what it found */
      await status(page, 'Rust language').click();
      await lines.filter({ hasText: 'Stop Trusting Project' }).click();
      await status(page, 'Rust language: not trusted').waitFor();
      await told.waitFor({ state: 'detached' });
      equal((await readFile(started, 'utf8')).trim(), 'started', 'and it is not started again');
    } finally {
      await program.stop();
      await rm(bin, { recursive: true, force: true });
    }
  });
}

/* what Plicea would download for each of them is named before anything is pressed (FR-023), and nothing is offered
   for what changes the computer (FR-028) */
await test('the settings of the TypeScript, Rust and C# languages name what Plicea offers to download', async ({
  another,
  errors,
}) => {
  const without = (process.env.PATH ?? '')
    .split(delimiter)
    .filter(folder => !['tsc', 'rust-analyzer', 'roslyn-language-server'].some(name => existsSync(join(folder, name))))
    .join(delimiter);
  const program = await startProgram({ env: { PATH: without } });
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    await row(page, 'Applications').waitFor();
    for (const [tool, name, says] of [
      [
        'tscriptlang',
        'tscript',
        /^tsc is not on the PATH\. Plicea can download TypeScript 7\.\d+\.\d+ by Microsoft \(Apache-2\.0, 1\d MB\) from registry\.npmjs\.org and install it for Plicea alone\./,
      ],
      [
        'rustlang',
        'rust',
        /^rust-analyzer is not on the PATH\. Plicea can download rust-analyzer [\d.]+ by the Rust project \(MIT or Apache-2\.0, 1\d MB\) from github\.com and install it for Plicea alone\./,
      ],
      [
        'csharplang',
        'csharp',
        /^roslyn-language-server is not on the PATH\. Plicea can download Roslyn language server [\d.]+ by Microsoft \(MIT, 6\d MB\) from api\.nuget\.org and install it for Plicea alone\./,
      ],
    ]) {
      await settingsOpen(page, tool);
      const found = page.locator(`.st-row[data-key="toolOwn.${tool}.program"] .st-found`);
      await found.filter({ hasText: 'is not on the PATH.' }).waitFor();
      equal(
        says.test(((await found.textContent()) ?? '').trim()),
        true,
        `what Plicea offers for ${tool}: ${await found.textContent()}`,
      );
      equal(
        await page
          .locator(`.st-row[data-key="toolOwn.${tool}.program"] .st-fetch`, { hasText: 'Download and install' })
          .count(),
        1,
        `the button of ${tool}`,
      );
      await shot(page, `${name}-language-offer`, page.locator('#settings'));
      await page.locator('.dlg button', { hasText: 'Cancel' }).click();
      await page.locator('#settings').waitFor({ state: 'detached' });
    }
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of the languages that can run code of a project'));
