import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { cloneOfExample, inIde, newPage, runner, startProgram } from './program.mjs';
const browser = await chromium.launch();
const { test, done } = runner(browser);
await test('look', async ({ errors }) => {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' });
  const page = await newPage(context, errors);
  const shot = n => page.screenshot({ path: `/tmp/s${n}.png` });
  try {
    await inIde(page, program, clone.folder);
    await page.waitForTimeout(800);
    for (let open = await page.locator('#tabs .tab .x').count(); open > 0; open--) { await page.locator('#tabs .tab .x').first().click(); await page.waitForTimeout(100); }
    if (await page.getByText('HEAD (Current Branch)').isVisible()) await page.locator('[data-tw="git"]').first().click();
    for (const f of ['.NET code', 'Atlas.Grid', 'src']) await expand(page, f);
    await page.locator('#tree .row').filter({ has: page.locator('.nm:text-is("Atlas.Grid")') }).nth(1).dblclick();
    await page.waitForTimeout(2500);
    await shot(1);
    await page.locator('button:has-text("Canvas")').first().click().catch(e => console.log('no canvas button', e.message.slice(0, 200)));
    await page.waitForTimeout(2500);
    await shot(2);
    console.log(await page.evaluate(() => document.querySelector('#doc').innerHTML.slice(0, 1500)));
  } finally { console.log(errors); await context.close(); await program.stop(); }
});
await browser.close();
process.exit(done('x'));
