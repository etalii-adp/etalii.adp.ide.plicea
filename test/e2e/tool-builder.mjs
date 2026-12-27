/* The Tool builder in a browser on the program: node test/e2e/tool-builder.mjs [name]. The tool of the Atlas Platform is
   checked, trusted, tested and loaded in the Plicea that is open; a new item of it opens in its own page; its code is
   changed and loaded again without a restart; and it is unloaded, after which the item is text, and loaded once more.
   A tool that is made from nothing is started, and the tool of a file with a mistake says where it is. It needs dist/
   (npm run build).

   With SCREENSHOTS=<folder> it takes the image of the tool instead (docs/screenshots/readme.md). */
import '../git-settings.mjs';
import { existsSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, inIde, newPage, runner, startProgram } from './program.mjs';

const LONG = 30_000;
const browser = await chromium.launch();
const { test, done } = runner(browser);
const FOLDER = 'components/plicea-tools';
const CODE = `${FOLDER}/switching-plan/0.1.0`;

async function opened(another, errors, { before, alone = true } = {}) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform', { alone });
  await before?.(clone.folder);
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  await expand(page, 'Components');
  await expand(page, 'Tools for Plicea');
  return { program, page, folder: clone.folder };
}
const press = (page, name) => page.locator('#doc').getByRole('button', { name, exact: true }).click();
/* what the last thing that was done came to */
const came = (page, words) =>
  page.locator('#doc .tool-builder-last[aria-busy=false]', { hasText: words }).waitFor({ timeout: LONG });
const lamp = (page, words) => page.locator('#doc .tool-builder-note', { hasText: words }).waitFor({ timeout: LONG });
async function trusted(page) {
  await press(page, 'Trust Project');
  await page
    .locator('.dlg')
    .getByRole('button', { name: /^Trust/ })
    .click();
  await page
    .locator('#doc')
    .getByRole('button', { name: 'Run Tests', exact: true })
    .and(page.locator(':enabled'))
    .waitFor();
}
/* a new item in a folder, by its menu */
async function added(page, on, kind, name) {
  await row(page, on).click({ button: 'right' });
  await page
    .locator('.menu .mi', { hasText: /^\s*New/ })
    .first()
    .hover();
  await page
    .locator('.menu .menu .mi')
    .filter({ hasText: new RegExp(`^\\s*${kind}\\s*$`) })
    .first()
    .click();
  const field = page.locator('#tree input').last();
  await field.fill(name);
  await field.press('Enter');
  await page.locator('#tabs .on', { hasText: name }).waitFor();
}
async function changed(file, change) {
  const text = await readFile(file, 'utf8');
  const next = change(text);
  assert(next !== text, `${file} is not changed`);
  await writeFile(file, next);
}
/* the group takes items of the tool that is made in it */
const takesIt = folder =>
  changed(join(folder, FOLDER, '.adp'), text =>
    text.replace('accepts: [adp/ide-tool-builder,', 'accepts: [adp/ide-tool-builder, adp/switching-plan,'),
  );
/* the components that are links into Plicea's own repository, which a clone of the example alone does not reach */
const LINKS = ['outage-map', 'design-system', 'identity-and-access', 'audit-logging'];
const withoutLinks = async folder => {
  await changed(join(folder, 'components/.adp'), text =>
    text
      .split('\n')
      .filter(line => !LINKS.some(name => line.includes(`folder: ${name} }`)))
      .join('\n'),
  );
  for (const name of LINKS) {
    await rm(join(folder, 'components', name), { recursive: true });
  }
};

if (process.env.SCREENSHOTS) {
  await test('the image of the Tool builder', async ({ errors }) => {
    const another = () => browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' });
    const { program, page } = await opened(another, errors, { alone: false, before: withoutLinks });
    try {
      await page.locator('[data-tw="git"]').first().click();
      await row(page, 'Switching plan').dblclick();
      await trusted(page);
      await press(page, 'Load');
      await lamp(page, 'runs in this Plicea');
      await press(page, 'Run Tests');
      await came(page, 'passed');
      await page.mouse.move(1598, 998);
      await page.waitForTimeout(4500);
      await page.screenshot({ path: join(process.env.SCREENSHOTS, 'ide-tool-builder.png') });
    } finally {
      await program.stop();
    }
  });
  process.exit(done('images of the Tool builder'));
}

await test('a tool is checked, tested, loaded, used, changed, loaded again and unloaded in the Plicea that is open', async ({
  another,
  errors,
}) => {
  const { program, page, folder } = await opened(another, errors, { before: takesIt });
  try {
    await row(page, 'Switching plan').dblclick();
    await press(page, 'Check');
    await came(page, 'The code is right');
    assert(
      await page.locator('#doc').getByRole('button', { name: 'Load', exact: true }).isDisabled(),
      'it can be loaded before the project is trusted',
    );
    await trusted(page);
    await press(page, 'Run Tests');
    await came(page, 'passed');
    await press(page, 'Load');
    await lamp(page, 'Version 0.1.0 runs in this Plicea');

    /* an item of it, made as one of any other tool */
    await added(page, 'Tools for Plicea', 'Switching plan', 'Bay seven');
    const steps = page.locator('#doc .switching-plan-step');
    await steps.nth(1).waitFor();
    await page.getByRole('button', { name: 'Add Step' }).click();
    await steps.nth(2).waitFor();
    const file = join(folder, FOLDER, 'bay-seven.switching-plan.yaml');
    for (const start = Date.now(); !(existsSync(file) && (await readFile(file, 'utf8')).includes('New step'));) {
      assert(Date.now() - start < LONG, 'the step is not in the file of the item');
      await page.waitForTimeout(100);
    }
    assert((await readFile(file, 'utf8')).startsWith('steps:'), 'the file is not in the form of the tool');

    /* its page is changed, and is there after it is loaded again */
    await changed(join(folder, CODE, 'client/opened.tsx'), text => text.replace('Add Step', 'Add Another Step'));
    await row(page, 'Switching plan').dblclick();
    await press(page, 'Load Again');
    await came(page, 'It was built and loaded');
    await row(page, 'Bay seven').dblclick();
    await page.getByRole('button', { name: 'Add Another Step' }).waitFor({ timeout: LONG });

    await row(page, 'Switching plan').dblclick();
    await press(page, 'Unload');
    await lamp(page, 'It is not loaded in this Plicea');
    await row(page, 'Bay seven').dblclick();
    await page.locator('#doc').getByText('Open the feeder breaker').first().waitFor();
    assert((await steps.count()) === 0, 'the item still opens in the tool that was unloaded');

    await row(page, 'Switching plan').dblclick();
    await press(page, 'Load');
    await lamp(page, 'runs in this Plicea');
    await row(page, 'Bay seven').dblclick();
    await steps.nth(2).waitFor({ timeout: LONG });
  } finally {
    await program.stop();
  }
});

await test('a tool is made from nothing, and a mistake in its code is shown and opens its file', async ({
  another,
  errors,
}) => {
  const { program, page, folder } = await opened(another, errors);
  try {
    await added(page, 'Tools for Plicea', 'Tool builder', 'Shift planner');
    await page.waitForTimeout(500);
    await press(page, 'Start Code');
    await page.locator('#doc').getByRole('button', { name: 'Check', exact: true }).waitFor({ timeout: LONG });
    const code = join(folder, FOLDER, 'shift-planner/0.0.1');
    await writeFile(join(code, 'model/count.ts'), 'export const count: number = "one";\n');
    await press(page, 'Check');
    await came(page, 'model/count.ts');
    await page
      .locator('#doc .tool-builder-last')
      .getByRole('button', { name: /model\/count\.ts/ })
      .first()
      .click();
    await page.locator('#tabs .on', { hasText: 'count.ts' }).waitFor();
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of the Tool builder in a browser'));
