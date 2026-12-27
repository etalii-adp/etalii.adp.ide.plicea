/* The languages of data queries, as a person meets them in the online version of Plicea: a query of each in the Atlas
   Platform opens in the code editor with nothing wrong in it and its language in the status bar, what a place may hold
   is offered from the schema beside it, its keywords have the color of the color scheme, a mistake is listed in the Problems and leaves when it is put right, and what is
   under the cursor is described. Each language service comes when the first file of its language is shown. It needs
   dist/ (npm run build): node test/e2e/language-queries.mjs [language]. */
import '../git-settings.mjs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from './page.mjs';
import { equal, runner } from './program.mjs';
import { serve } from './serve.mjs';

const only = process.argv[2];
const browser = await chromium.launch();
const { test, done } = runner(browser);

/* Each language: the query that is opened, a query with a mistake and what is said of it, one that is not finished at
   its end and what is offered there, and one with the cursor after a name that is described. */
const LANGUAGES = [
  {
    tool: 'language-sql',
    name: 'SQL',
    opens: 'Peak load by feeder',
    wrong: 'select from ontology.feeder;',
    says: "'from' is not valid at this position",
    begun: 'select f.sub',
    after: ' from ontology.feeder f',
    offers: 'substation',
    named: 'select count',
    rest: '(*) from ontology.feeder',
    described: 'How many rows',
  },
  {
    tool: 'language-graphql',
    name: 'GraphQL',
    opens: 'Open outages by region',
    wrong: '{ feeder(code: "A") { cod } }',
    says: 'Cannot query field "cod" on type "Feeder"',
    begun: '{ feeder(code: "A") { sub',
    after: ' } }',
    offers: 'substation',
    named: '{ feeder',
    rest: '(code: "A") { code } }',
    described: 'One feeder, by its code',
  },
  {
    tool: 'language-sparql',
    name: 'SPARQL',
    opens: 'Overloaded transformers',
    wrong: 'SELECT ?m WHERE { ?m a atlas:Meter }',
    says: "'atlas' is used here, but was never declared",
    begun: 'SELECT ?meter WHERE { ?meter ?b ?c . FILTER(strst',
    after: ') }',
    offers: 'STRSTARTS',
    named: 'SELECT ?a WHERE { ?a ?b ?c FILTER',
    rest: '(?c > 1) }',
    described: 'restrict the results',
  },
  {
    tool: 'language-cypher',
    name: 'Cypher',
    opens: 'Customers behind a substation',
    wrong: 'MATCH (m:Meter) RETURN n',
    says: 'Variable `n` not defined',
    begun: 'MATCH (m:Meter) RETURN coal',
    after: '',
    offers: 'coalesce',
    named: 'MATCH (m:Meter) RETURN count',
    rest: '(m)',
    described: 'number of values or rows',
  },
  {
    tool: 'language-kql',
    name: 'KQL',
    opens: 'Late pipelines',
    wrong: 'IngestionLog | where Delay > 3',
    says: "The name 'Delay' does not refer to any known column",
    begun: 'IngestionLog | where Del',
    after: '',
    offers: 'DelaySeconds',
    named: 'IngestionLog | where DelaySeconds',
    rest: ' > 3',
    described: 'DelaySeconds: real',
  },
  {
    tool: 'language-promql',
    name: 'PromQL',
    opens: 'Gateway error rate',
    wrong: 'rate(gateway_requests_total)',
    says: 'expected type matrix in call to function "rate"',
    begun: 'histogram_q',
    after: '',
    offers: 'histogram_quantile',
    named: 'rate',
    rest: '(up[5m])',
    described: 'per-second increase',
  },
].filter(one => !only || one.tool.endsWith(only));

const site = await serve(resolve('dist/pages'));
try {
  await test('a query of each language is checked, completed and described as it is typed, in the online version', async ({
    another,
    errors,
  }) => {
    const context = await another();
    const page = await context.newPage();
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
    const workers = [];
    page.on('request', request => {
      const worker = /\/(language-[a-z]+)@[^/]+\/worker\.js/.exec(request.url())?.[1];
      if (worker) {
        workers.push(worker);
      }
    });
    const field = page.locator('#doc .code textarea');
    /* a line of the Problems about the file that is open */
    const told = says => page.locator('[data-panel="problems"] .prb > button', { hasText: says });
    /* the whole text becomes this, with the cursor between the two */
    const written = async (before, after = '') => {
      await field.focus();
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText(before + after);
      for (const _ of after) {
        await page.keyboard.press('ArrowLeft');
      }
    };

    await page.goto(`${site.url}ide/index.html?backend=browser`);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    for (const folder of ['Data analysis', 'Queries']) {
      await expand(page, folder);
    }
    await page.locator('[data-tw="problems"]').first().click();
    equal(workers.length, 0, 'language services loaded before a query is shown');

    for (const one of LANGUAGES) {
      await row(page, one.opens).dblclick();
      await page.locator('#tabs .tab.on .tab-name', { hasText: one.opens }).waitFor();
      await page.locator(`#st-language:text-is("${one.name} language")`).waitFor();
      await field.waitFor();
      equal(await field.isEditable(), true, `${one.name} is written in`);
      const query = await field.inputValue();
      /* its keywords are the element of its color scheme, in the color of the scheme of the light theme */
      const keyword = page.locator(`#doc .code .lines span[class*="${one.name.toUpperCase()}_KEYWORD" i]`).first();
      equal(
        await keyword.evaluate(piece => getComputedStyle(piece).color),
        'rgb(0, 51, 179)',
        `${one.name} is colored`,
      );

      await written(one.wrong);
      await told(one.says).first().waitFor();
      await page.locator('#doc .code .marks i').first().waitFor();

      await written(one.begun, one.after);
      await page.keyboard.press('Control+Space');
      const offered = page.locator('body > .code-help.offered');
      await offered.locator('[role="option"]', { hasText: one.offers }).first().waitFor();
      await page.keyboard.press('Enter');
      await offered.waitFor({ state: 'detached' });
      const put = await field.inputValue();
      equal(put.includes(one.offers), true, `${one.name} puts in what was chosen: ${put}`);

      await written(one.named, one.rest);
      await page.keyboard.press('Control+q');
      await page.locator('body > .code-help', { hasText: one.described }).waitFor();
      await page.keyboard.press('Escape');

      /* the query as it was has nothing wrong in it */
      await written(query);
      await page.waitForFunction(() => !document.querySelector('#doc .code .marks i'));
      await told(one.says).first().waitFor({ state: 'detached' });
      equal(workers.includes(one.tool), true, `${one.name} has its language service loaded`);
    }
    equal(new Set(workers).size, LANGUAGES.length, `language services loaded: ${workers.join(' ')}`);
  });
} finally {
  await site.close();
}
process.exit(done('the languages of data queries'));
