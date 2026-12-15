/* Takes the screenshots of this folder: node docs/screenshots/capture.mjs [image.png ...], after npm run build.
   Serves the built pages as the online version of Plicea does, opens each example project from the project overview,
   opens each document and saves the viewport. readme.md says what each image must show. */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { expand, row } from '../../test/e2e/page.mjs';
import { serve } from '../../test/e2e/serve.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = join(HERE, '..', '..', 'dist', 'pages');
const VIEWPORT = { width: 1600, height: 1000 };
/* a map draws its base from the internet; a clear tile leaves it out, so the images are the same wherever they are taken */
const CLEAR = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=',
  'base64',
);

/* per image: the example, the rows to open in the Explorer (the last one is the document), and what to wait for */
const IMAGES = [
  { file: 'prompt-queue.png', example: 'Atlas Platform', path: ['AI', 'Prompts', 'Next for the agent'] },
  { file: 'cascading-dependency-graph.png', example: 'Atlas Platform', path: ['Quality', 'Outage impact'] },
  { file: 'scribbles.png', example: 'Atlas Platform', path: ['Documentation', 'Platform sketch'] },
  { file: 'html-editor.png', example: 'Atlas Platform', path: ['Documentation', 'Release notes'] },
  { file: 'spec-kit.png', example: 'Atlas Platform', path: ['Feature specs'] },
  {
    file: 'nato-vector-graphics.png',
    example: 'Atlas Platform',
    path: ['Data analysis', 'Map data', 'Outage response'],
    wait: page => page.locator('#doc .gm-point.gm-marked img.gm-mark').nth(5).waitFor({ timeout: 20000 }),
  },
  { file: 'knowledge-base.png', example: 'Smart Charging Strategy', path: ['Decide', 'Decision log'] },
  { file: 'technology-radar.png', example: 'Smart Charging Strategy', path: ['Explore', 'Global technology radar'] },
];

const asked = process.argv.slice(2);
const images = IMAGES.filter(image => asked.length === 0 || asked.includes(image.file));
const site = await serve(PAGES);
const browser = await chromium.launch();
let failed = 0;
for (const example of [...new Set(images.map(image => image.example))]) {
  const context = await browser.newContext({ viewport: VIEWPORT, colorScheme: 'dark' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  if (process.env.CAPTURE_DEBUG)
    page.on('console', message => console.log('  console:', message.type(), message.text().slice(0, 300)));
  await page.route('https://*.openstreetmap.org/**', route => route.fulfill({ contentType: 'image/png', body: CLEAR }));
  await page.route('https://*.opentopomap.org/**', route => route.fulfill({ contentType: 'image/png', body: CLEAR }));
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await page.locator('.pj-row', { hasText: example }).first().dblclick();
  await page.locator('#tree .row .nm', { hasText: example }).first().waitFor();
  await page.waitForTimeout(1000);
  /* the documents the example opens with are closed, and so is the Git panel, so the document has the room */
  for (let open = await page.locator('#tabs .tab .x').count(); open > 0; open--) {
    await page.locator('#tabs .tab .x').first().click();
    await page.waitForTimeout(100);
  }
  if (await page.getByText('HEAD (Current Branch)').isVisible()) await page.locator('[data-tw="git"]').first().click();
  for (const image of images.filter(candidate => candidate.example === example)) {
    try {
      /* each image shows its own document alone: the Explorer folded up to the project, no other document open */
      await page.locator('#ex-col').click();
      await expand(page, example);
      for (const folder of image.path.slice(0, -1)) await expand(page, folder);
      const name = image.path.at(-1);
      await row(page, name).dblclick();
      await page.locator('#tabs .on', { hasText: name }).waitFor();
      await page.locator('#doc .tool').waitFor();
      await image.wait?.(page);
      await page.mouse.move(VIEWPORT.width - 2, VIEWPORT.height - 2);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: join(HERE, image.file) });
      console.log(`${image.file}: taken`);
      await page.locator('#tabs .on .x').click();
    } catch (error) {
      failed++;
      console.error(`${image.file}: ${error.message}`);
    }
  }
  await context.close();
}
await browser.close();
await site.close?.();
process.exit(failed ? 1 : 0);
