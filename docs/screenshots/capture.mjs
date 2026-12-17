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

/* per image: the example, the rows to open in the Explorer (the last one is the document, none for the project itself),
   the name of its tab where a folder shown as files names its row by its file, the view to switch to where it does not
   open in the one shown, whether it is a map whose base tiles are waited for, whether to fit a diagram wider than the room (and zoom out where Fit leaves it wider), and what to wait for */
const IMAGES = [
  { file: 'prompt-queue.png', example: 'Atlas Platform', path: ['AI', 'Prompts', 'Next for the agent'] },
  { file: 'cascading-dependency-graph.png', example: 'Atlas Platform', path: ['Quality', 'Outage impact'] },
  { file: 'scribbles.png', example: 'Atlas Platform', path: ['Documentation', 'Platform sketch'] },
  { file: 'html-editor.png', example: 'Atlas Platform', path: ['Documentation', 'Release notes'] },
  { file: 'spec-kit.png', example: 'Atlas Platform', path: ['Feature specs'] },
  {
    file: 'nato-vector-graphics.png',
    map: true,
    example: 'Atlas Platform',
    path: ['Data analysis', 'Map data', 'Outage response'],
    wait: page => page.locator('#doc .gm-point.gm-marked img.gm-mark').nth(5).waitFor({ timeout: 20000 }),
  },
  { file: 'knowledge-base.png', example: 'Smart Charging Strategy', path: ['Decide', 'Decision log'] },
  { file: 'technology-radar.png', example: 'Smart Charging Strategy', path: ['Explore', 'Global technology radar'] },
  { file: 'ai-agent.png', example: 'Atlas Platform', path: ['AI', 'Agents', 'Outage triage agent'] },
  { file: 'ai-evaluation-set.png', example: 'Atlas Platform', path: ['AI', 'Evaluation sets', 'Triage golden set'] },
  { file: 'ai-model.png', example: 'Atlas Platform', path: ['AI', 'Models', 'Load forecast'] },
  { file: 'ai-prompt.png', example: 'Atlas Platform', path: ['AI', 'Prompts', 'Summarize outage'] },
  { file: 'map-view.png', example: 'Atlas Platform', path: ['Data analysis', 'Maps', 'Open outages'], map: true },
  { file: 'notebook.png', example: 'Atlas Platform', path: ['Data analysis', 'Notebooks', 'Forecast error analysis'] },
  { file: 'query.png', example: 'Atlas Platform', path: ['Data analysis', 'Queries', 'Peak load by feeder'] },
  {
    file: 'csharp-console-application.png',
    example: 'Atlas Platform',
    path: ['Applications', 'Console client'],
    view: 'canvas',
    ready: '#doc .card',
  },
  { file: 'csharp-file.png', example: 'Atlas Platform', path: ['Applications', 'Console client', 'Program'] },
  {
    file: 'python-project.png',
    example: 'Atlas Platform',
    path: ['Applications', 'Reading collector'],
    view: 'canvas',
    ready: '#doc .card',
  },
  {
    file: 'python-file.png',
    example: 'Atlas Platform',
    path: ['Applications', 'Reading collector', 'Collector', 'Head-end client'],
  },
  {
    file: 'mobile-app.png',
    example: 'Field Service App',
    path: ['Technician app'],
    view: 'canvas',
    ready: '#doc .card',
  },
  {
    file: 'geojson-data.png',
    example: 'Atlas Platform',
    path: ['Data analysis', 'Map data', 'Substations'],
    view: 'map',
    map: true,
  },
  {
    file: 'graph-query.png',
    example: 'Atlas Platform',
    path: ['Ontology', 'Grid knowledge graph', 'Large transformers'],
  },
  {
    file: 'graph-view.png',
    example: 'Atlas Platform',
    path: ['Ontology', 'Grid knowledge graph', 'Network of Lage Weide'],
  },
  { file: 'knowledge-graph.png', example: 'Atlas Platform', path: ['Ontology', 'Grid knowledge graph'] },
  { file: 'ontology-model.png', example: 'Atlas Platform', path: ['Ontology', 'Asset model'] },
  {
    file: 'data-pipeline.png',
    example: 'Atlas Platform',
    path: ['Ingestion', 'Pipelines', 'Meter readings to Bronze'],
    fit: true,
    out: 2,
  },
  { file: 'schema.png', example: 'Atlas Platform', path: ['Schemas', 'Source schemas', 'Meter reading'] },
  {
    file: 'data-source.png',
    example: 'Atlas Platform',
    path: ['Ingestion', 'Sources', 'smart-meter-readings.source.yaml'],
    tab: 'Smart meter readings',
  },
  { file: 'vocabulary.png', example: 'Atlas Platform', path: ['Ontology', 'Vocabularies', 'Asset types'] },
  { file: 'environment.png', example: 'Atlas Platform', path: ['Delivery', 'Environments', 'Production'] },
  {
    file: 'release-pipeline.png',
    example: 'Atlas Platform',
    path: ['Delivery', 'Release pipelines', 'Deploy to production'],
    fit: true,
  },
  { file: 'markdown-editor.png', example: 'Atlas Platform', path: ['Documentation', 'Architecture overview'] },
  {
    file: 'website-bookmark.png',
    example: 'Atlas Platform',
    path: ['Documentation', 'Smart grid'],
    ready: '#doc .bm-frame',
    wait: page =>
      page
        .frameLocator('#doc iframe.bm-frame')
        .locator('#firstHeading')
        .waitFor({ timeout: 30000 })
        .then(() => page.waitForTimeout(3000)),
  },
  { file: 'causal-loop-diagram.png', example: 'Smart Charging Strategy', path: ['Explore', 'Congestion dynamics'] },
  {
    file: 'dependency-graph.png',
    example: 'Smart Charging Strategy',
    path: ['Plan', 'Rollout dependencies'],
    fit: true,
  },
  { file: 'knowledge-table.png', example: 'Atlas Platform', path: ['Delivery', 'Release work'] },
  { file: 'hype-cycle-graph.png', example: 'Smart Charging Strategy', path: ['Explore', 'Technology hype cycle'] },
  { file: 'mind-map.png', example: 'Smart Charging Strategy', path: ['Explore', 'Charging options'], fit: true },
  {
    file: 'hierarchical-requirements.png',
    example: 'Smart Charging Strategy',
    path: ['Plan', 'Smart charging requirements'],
  },
  { file: 'timeline.png', example: 'Smart Charging Strategy', path: ['Plan', 'Rollout roadmap'], fit: true },
  { file: 'wardley-map.png', example: 'Smart Charging Strategy', path: ['Decide', 'Charging value chain'] },
  {
    file: 'validation-procedure.png',
    example: 'Atlas Platform',
    path: ['Quality', 'Validation procedures', 'Data quality rules'],
  },
  { file: 'test-suite.png', example: 'Atlas Platform', path: ['Quality', 'Test suites', 'Portal end-to-end'] },
  { file: 'web-page.png', example: 'Atlas Platform', path: ['Portal', 'Pages', 'Home'] },
  { file: 'theme.png', example: 'Atlas Platform', path: ['Portal', 'Portal theme'] },
  {
    file: 'typescript-component.png',
    example: 'Atlas Platform',
    path: ['Components', 'Live outage map'],
    view: 'canvas',
    ready: '#doc .card',
  },
  {
    file: 'typescript-file.png',
    example: 'Atlas Platform',
    path: ['Components', 'Live outage map', 'src', 'OutageMap.tsx'],
    tab: 'Outage map view',
  },
  {
    file: 'music-engraving.png',
    example: 'Atlas Platform',
    path: ['Arts', 'Mozart - Eine kleine Nachtmusik, KV 525', 'Score'],
    ready: '#doc .me-room svg',
  },
  { file: 'solution.png', example: 'Atlas Platform', path: [], view: 'canvas', ready: '#doc .card' },
  { file: 'area.png', example: 'Atlas Platform', path: ['Data analysis'], view: 'canvas', ready: '#doc .card' },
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
      const name = image.path.at(-1) ?? example;
      await row(page, name).dblclick();
      await page.locator('#tabs .on', { hasText: image.tab ?? name }).waitFor();
      if (image.view) await page.locator(`#dm [data-dm="${image.view}"]`).click();
      await page
        .locator(image.ready ?? '#doc .tool')
        .first()
        .waitFor();
      /* a diagram wider than the room is fitted into it, so none of it is cut off at the edge */
      if (image.fit) await page.locator('[id$="-fit"]:visible').first().click();
      for (let step = 0; step < (image.out ?? 0); step++) await page.locator('[id$="-out"]:visible').first().click();
      await image.wait?.(page);
      await page.mouse.move(VIEWPORT.width - 2, VIEWPORT.height - 2);
      /* a map draws its base from the internet: its tiles are waited for, so the base map is in the image */
      if (image.map)
        await page.waitForFunction(
          () => {
            const tiles = [...document.querySelectorAll('#doc img')].filter(img => img.src.includes('tile.'));
            return tiles.length > 0 && tiles.every(img => img.complete && img.naturalWidth > 0);
          },
          undefined,
          { timeout: 30000 },
        );
      await page.waitForTimeout(image.map ? 3000 : 1500);
      await page.screenshot({ path: join(HERE, image.file) });
      console.log(`${image.file}: taken`);
      await page.locator('#tabs .on .x').click();
    } catch (error) {
      failed++;
      console.error(`${image.file}: ${error.message}`);
      if (process.env.CAPTURE_DEBUG) await page.screenshot({ path: join(HERE, `failed-${image.file}`) });
      /* what a failed image opened is closed, so the next one starts as every other does */
      for (let open = await page.locator('#tabs .tab .x').count(); open > 0; open--) {
        await page.locator('#tabs .tab .x').first().click();
        await page.waitForTimeout(100);
      }
    }
  }
  await context.close();
}
await browser.close();
await site.close?.();
process.exit(failed ? 1 : 0);
