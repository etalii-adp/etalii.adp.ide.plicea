/* The feature "Tools view" of Settings > Features: node test/e2e/tools-view.mjs

   Settings > Tools is one list until Structured is chosen, and then, before OK, a page below Tools for each thing they are for,
   its tools found by keywords, kinds and files, each with its switch, its version and its settings; OK keeps the choice, and Standard
   brings the list back. In the dark and in the light theme. It needs dist/ (npm run build). With SHOT=<folder> it writes
   pictures there. */
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

for (const theme of ['dark', 'light']) {
  const name = `settings: Features turns the Tools into the Structured view and back, in the ${theme} theme`;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
    colorScheme: theme,
    deviceScaleFactor: process.env.SHOT ? 2 : 1,
  });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  const shot = async what => {
    if (process.env.SHOT) {
      await page.locator('.dlg').screenshot({ path: join(process.env.SHOT, `tools-${what}-${theme}.png`) });
    }
  };
  const go = which => page.locator(`.st-page[data-page="${which}"]`).click();
  const category = which => page.locator(`.st-subpage[data-category="${which}"]`).click();
  const open = async () => {
    await page.keyboard.press('Control+Alt+s');
    await page.locator('#settings').waitFor();
  };
  const ok = async () => {
    await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
    await page.locator('#settings').waitFor({ state: 'detached' });
  };
  const view = page.locator('[id="st-features.toolsView"]');
  const structured = page.locator('.st-structured');
  const field = page.locator('#st-tools-q');
  const tool = kind => page.locator(`.st-structured .st-row[data-key="tools.${kind}"]`);
  try {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await page.waitForFunction(() => document.documentElement.classList.contains('drawn'), null, { timeout: 30_000 });
    await open();
    await go('Tools');
    await page.locator('.st-row[data-key="tools.knowledge-mind-map"]').waitFor();
    const listed = await page.locator('.st-rows [data-key^="tools."].st-row').count();
    assert(!(await structured.count()), 'the Tools are not one list to begin with');
    assert(!(await page.locator('.st-subpage').count()), 'the Standard view has pages below Tools');
    assert(!(await page.locator('.st-said').count()), 'the Standard view says more than it did');
    /* the tag of a tool is one of the words it is found by, in the dialog's own field as in that of the Structured view */
    const showcase = page.locator('.st-tag', { hasText: 'showcase' });
    const tagged = await page.locator('.st-rows .st-row[data-key^="tools."]').filter({ has: showcase }).count();
    const allTagged = async (rows, where) => {
      await page.waitForFunction(([at, count]) => document.querySelectorAll(at).length === count, [rows, tagged]);
      const found = await page.locator(rows).filter({ has: showcase }).count();
      assert(tagged > 0 && found === tagged, `${where} finds ${found} of the ${tagged} showcase tools`);
    };
    const search = page.locator('[name="settings-search"]');
    await search.fill('showcase');
    await allTagged('.st-rows .st-row', 'the field of the dialog');
    await shot('showcase-standard');
    await search.fill('');

    await go('Features');
    assert((await view.inputValue()) === 'standard', 'the Tools view is not Standard to begin with');
    assert(await page.locator('.st-levels [data-level="user"].on').count(), 'a feature is not kept for the person');
    await view.selectOption('structured');
    await shot('features');
    await go('Tools');
    /* Tools itself keeps where they come from, with the categories below it */
    await page.getByRole('heading', { name: 'Where tools come from' }).waitFor();
    assert(!(await page.locator('.st-rows [data-key^="tools."].st-row').count()), 'Tools itself lists tools');
    assert(await page.locator('.st-page[data-page="Tools"][aria-expanded="true"]').count(), 'Tools is not expanded');
    await shot('places');
    /* the pages of the categories hold every tool of the list between them, each with the same parts */
    let grouped = 0;
    let showcases = 0;
    const categories = await page.locator('.st-subpage').all();
    for (const one of categories) {
      await one.click();
      await page.locator(`.st-structured[data-category="${await one.getAttribute('data-category')}"]`).waitFor();
      assert(
        (await page.locator('.st-levels').isVisible()) &&
          (await field.isVisible()) &&
          (await page.locator('.st-filter').count()) === 5,
        `${await one.textContent()} lacks the level, the field or the filters`,
      );
      const tools = page.locator('.st-structured [data-key^="tools."].st-row');
      grouped += await tools.count();
      showcases += await tools.filter({ has: showcase }).count();
    }
    assert(grouped === listed, `the list has ${listed} tools and the categories ${grouped}`);
    assert(showcases === tagged, `the categories have ${showcases} of the ${tagged} showcase tools`);
    assert(
      !(await page.locator('.st-subpage[data-category="other"]').count()),
      'a tool Plicea comes with does not say what it is for',
    );
    await category('think');
    await shot('category');

    await field.fill('roadmap');
    await tool('knowledge-timeline').waitFor();
    assert(!(await tool('markdown').count()), 'a tool that is not found shows');
    await shot('found');
    /* a click on a word finds the tools that share it */
    await tool('knowledge-timeline').locator('.st-chip', { hasText: 'milestones' }).click();
    assert((await field.inputValue()) === 'milestones', 'a click on a keyword does not find by it');
    /* the dialog's own field finds the tools of every category, and going back to one shows all of its tools */
    await search.fill('showcase');
    await allTagged('.st-rows .st-row[data-key^="tools."]', 'the field of the dialog in the Structured view');
    await category('think');
    assert((await search.inputValue()) === '', 'a category leaves what the field of the dialog sought');
    await field.fill('no such tool');
    await page.locator('.st-structured .hint').waitFor();
    await page.locator('.st-clear').click();
    assert((await field.inputValue()) === '', 'Show all leaves what was typed');
    await page.locator('[data-filter="Editor"]').click();
    assert(!(await tool('knowledge-mind-map').count()), 'a diagram shows among the editors');
    await page.locator('[data-filter="Editor"]').click();

    /* a tool can do what it does in the list */
    await field.fill('mind map');
    await page.locator('.st-levels [data-level="user"]').click();
    await category('map');
    assert(await page.locator('.st-levels [data-level="user"].on').count(), 'another category changes the level');
    assert((await field.inputValue()) === '', 'a category shows what was sought in another');
    await category('think');
    await page.locator('[id="st-tools.knowledge-mind-map"]').uncheck();
    assert(
      await page.locator('[id="st-toolVersions.knowledge-mind-map"]').isDisabled(),
      'a tool that is off has a version',
    );
    await ok();

    await open();
    await go('Tools');
    await category('think');
    await page.locator('[data-filter="off"]').click();
    await tool('knowledge-mind-map').waitFor();
    assert(
      !(await page.locator('[id="st-tools.knowledge-mind-map"]').isChecked()),
      'the tool that was switched off is on',
    );
    await go('Features');
    await view.selectOption('standard');
    await go('Tools');
    await page.locator('.st-row[data-key="tools.knowledge-mind-map"]').waitFor();
    assert(!(await structured.count()), 'Standard does not bring the list back');
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    if (process.env.SHOT) {
      await page.screenshot({ path: join(process.env.SHOT, `tools-failed-${theme}.png`) });
    }
    console.log(`not ok - ${name}\n     ${error.message}\n     ${errors.join('\n     ')}`);
  }
  await context.close();
}
await browser.close();
await site.close?.();
process.exit(failed ? 1 : 0);
