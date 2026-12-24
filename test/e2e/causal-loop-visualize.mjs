/* The visualization of a causal loop diagram (knowledge-causal-loop-visualization): a tool without a kind of its own
   adds Visualize to the ways a causal loop diagram shows in, right of Text and Diagram, while the diagram still opens
   as Diagram. Visualize shows the diagram's flow page in a frame, its title and its loops the diagram's, and the
   context menu of the diagram's file offers Generate visualization. node test/e2e/causal-loop-visualize.mjs */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const errors = [];
const fail = message => {
  throw new Error(message);
};
let failed = 0;
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource/);
  await page.goto(`${site.url}ide/index.html?backend=browser`);
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(page, 'Documentation');
  await row(page, 'Data quality dynamics').dblclick();
  await page.locator('#doc .km-loops').waitFor();

  /* the buttons: Visualize right of Text and Diagram, and the diagram opens as Diagram */
  const buttons = await page
    .locator('#dm [data-dm]')
    .evaluateAll(all => all.map(one => one.dataset.dm + (one.classList.contains('on') ? ' (shown)' : '')));
  if (JSON.stringify(buttons) !== JSON.stringify(['text', 'diagram (shown)', 'visualize'])) {
    fail(`the buttons are ${buttons.join(', ')}`);
  }

  /* Visualize shows the flow page of the diagram in a frame */
  await page.locator('#dm [data-dm="visualize"]').click();
  const frame = page.frameLocator('#doc iframe.kv-frame');
  await frame.locator('#loops .loop').first().waitFor();
  const title = await frame.locator('h1').textContent();
  if (title !== 'Data quality dynamics') {
    fail(`the flow page is called ${title}`);
  }
  if ((await frame.locator('#loops .loop').count()) < 1) {
    fail('the flow page shows no loop');
  }
  await page.locator('#crumb-side .kv-save', { hasText: 'Save as a page' }).waitFor();

  /* the context menu of the diagram's file offers its visualization */
  await row(page, 'Data quality dynamics').click({ button: 'right' });
  const menu = await page.locator('body > .menu').innerText();
  if (!menu.includes('Generate visualization')) {
    fail(`the context menu has no Generate visualization: ${menu}`);
  }
  await page.keyboard.press('Escape');

  /* and back to the diagram */
  await page.locator('#dm [data-dm="diagram"]').click();
  await page.locator('#doc .km-loops').waitFor();
  if (errors.length) {
    fail(errors.join('; '));
  }
  console.log('ok    causal loop: Visualize shows the flow page of the diagram, right of Text and Diagram');
} catch (e) {
  failed++;
  console.log(`FAIL  causal loop: Visualize\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
} finally {
  await browser.close();
  site.close();
}
process.exit(failed ? 1 : 0);
