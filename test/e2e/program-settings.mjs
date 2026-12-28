/* The settings of the programs the tools of code run (library-dotnet, library-nodejs, library-rust,
   library-python): each has a row on
   Settings > Tools whose panel says below the path of the program which one it leads to and its version, or why it leads
   nowhere, before OK; and the environment variables that are added there are kept. It needs Node.js alone: run it after
   npm run build, as node test/e2e/program-settings.mjs. With SHOT=<folder> it writes a picture of each panel there. */
import '../git-settings.mjs';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const settingsOpen = async page => {
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Tools"]').click();
};
const panelOpen = async (page, name) => {
  const fold = page.locator(`.st-row[data-key="tools.${name}"] .st-fold`);
  if ((await fold.getAttribute('aria-expanded')) !== 'true') {
    await fold.click();
  }
};
const ok = async page => {
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
};
/* the line that is said below the path of a program, once it is what is expected */
const found = async (page, name, wanted) => {
  const line = page.locator(`.st-row[data-key="toolOwn.${name}.program"] .st-found`, { hasText: wanted });
  await line.waitFor();
  return line;
};

await test('the panel of Node.js says which node its path leads to before OK, and keeps the variables that are added', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another({ deviceScaleFactor: 2 }), errors);
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    await settingsOpen(page);
    for (const name of ['library-dotnet', 'library-nodejs', 'library-rust', 'library-python']) {
      await page.locator(`[id="st-tools.${name}"]`).waitFor();
    }
    if (process.env.SHOT) {
      for (const name of ['library-dotnet', 'library-nodejs', 'library-rust', 'library-python']) {
        await panelOpen(page, name);
        await page.locator(`.st-row[data-key="toolOwn.${name}.program"] .st-found`).waitFor();
        await page.locator(`.st-row[data-key="tools.${name}"]`).evaluate(row => row.scrollIntoView());
        await page.locator('#settings').screenshot({ path: join(process.env.SHOT, `settings-${name}.png`) });
      }
    }
    await panelOpen(page, 'library-nodejs');
    /* a project never says which program runs on the computer: only the person and the host instance do */
    await page.locator('.st-levels [data-level="project"]').click();
    equal(
      await page.locator('[id="st-toolOwn.library-nodejs.program"]').isDisabled(),
      true,
      'the path is closed to a project',
    );
    await page.locator('.st-levels [data-level="user"]').click();
    await found(page, 'library-nodejs', `Node.js ${process.version}, `);

    /* a path that leads nowhere is said to, and one that does is said what it leads to, before OK */
    const path = page.locator('[id="st-toolOwn.library-nodejs.program"]');
    await path.fill(join(program.home, 'nowhere'));
    await path.press('Tab');
    const wrong = await found(page, 'library-nodejs', 'leads to no program called node');
    equal(
      await wrong.evaluate(line => line.classList.contains('st-wrong')),
      true,
      'a path that leads nowhere is wrong',
    );
    await path.fill(dirname(process.execPath));
    await path.press('Tab');
    await found(page, 'library-nodejs', `Node.js ${process.version}, `);

    const variables = page.locator('.st-row[data-key="toolOwn.library-nodejs.variables"]');
    await variables.locator('button', { hasText: 'Add' }).click();
    for (const [field, value] of [
      ['Name', 'PLICEA_TEST'],
      ['Value', 'here'],
    ]) {
      const input = variables.locator(`input[aria-label="${field} of entry 1"]`);
      await input.fill(value);
      await input.press('Tab');
    }
    await ok(page);

    await settingsOpen(page);
    await panelOpen(page, 'library-nodejs');
    equal(await path.inputValue(), dirname(process.execPath), 'the path of node that is kept');
    equal(await variables.locator('input[aria-label="Name of entry 1"]').inputValue(), 'PLICEA_TEST', 'its name');
    equal(await variables.locator('input[aria-label="Value of entry 1"]').inputValue(), 'here', 'its value');
    await ok(page);
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of the settings of programs'));
