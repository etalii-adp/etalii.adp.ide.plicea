/* The generic designers a tool can open in, in a browser on the program with the files of Atlas on disk: node
   test/e2e/generic-designers.mjs. A form, a checklist and a diagram of steps are filled in, extended, rearranged and
   taken apart on the page, by the Toolbox and in the Properties; every change is in the file, and Undo takes it
   back. */
import '../git-settings.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { parse } from 'yaml';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, inIde, newHome, newPage, runner, startProgram } from './program.mjs';

const SHOTS = process.env.SHOTS;
const browser = await chromium.launch();
const { test, done } = runner(browser);

/* the document a file of the clone holds, once it is as it should be */
async function held(clone, path, fits, says) {
  const file = join(clone.folder, ...path.split('/'));
  let held;
  for (let tries = 0; tries < 60; tries++) {
    held = parse(await readFile(file, 'utf8'));
    if (fits(held)) {
      return held;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`${path} does not hold ${says}: ${JSON.stringify(held).slice(-600)}`);
}
const shot = (page, name) => (SHOTS ? page.screenshot({ path: join(SHOTS, `${name}.png`) }) : Promise.resolve());
const fromToolbox = async (page, label) => {
  await page
    .locator('#toolbox .tx-e', { hasText: new RegExp(`^${label}$`) })
    .first()
    .dblclick();
};
const inProperties = (page, label) => page.locator(`.pgrid [data-f="${label}"]`);
/* A file holds a change a moment before the page draws it and selects what was added, and what is typed, clicked or
   measured in between is of what was there: the walk goes on once the Properties are of what was added. */
const chosen = (page, name) => page.locator('.pg-head b', { hasText: name }).waitFor();
const press = (page, label) => page.locator('.pgrid button', { hasText: label }).click();
/* an item of Atlas open in its tool, each time in a clone and a program of its own */
const openedIn = async ({ another, errors }, levels, name, shows) => {
  const program = await startProgram({ home: await newHome() });
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  for (const level of levels) {
    await expand(page, level);
  }
  await row(page, name).click();
  await page.locator(`#doc ${shows}`).first().waitFor();
  const kept = (path, fits, says) => held(clone, path, fits, says);
  const end = async () => {
    await page.close();
    await program.stop();
  };
  return { page, clone, kept, end };
};

const AGENT = 'ai/agents/outage-triage-agent/agent.ded';
await test('a form is filled in, extended and rearranged', async given => {
  const { page, clone, kept, end } = await openedIn(given, ['AI', 'Agents'], 'Outage triage agent', '.ld-form');
  const fields = held => held.sections.flatMap(([, settings]) => settings);
  await page.getByLabel('Model', { exact: true }).fill('Small model');
  await page.keyboard.press('Tab');
  await kept(AGENT, held => fields(held)[0][2] === 'Small model', 'the model that was typed');
  await shot(page, 'form');
  await page.getByLabel('Add to Tools').fill('Draw a map');
  await page.keyboard.press('Enter');
  await kept(AGENT, held => fields(held)[2][2].includes('Draw a map'), 'the tool that was added');
  await page.locator('[title="Remove Draw a map"]').click();
  await kept(AGENT, held => !fields(held)[2][2].includes('Draw a map'), 'the tools without the one taken away');

  await page.locator('#ld-section').click();
  await inProperties(page, 'Title').fill('Limits');
  await page.keyboard.press('Tab');
  await kept(AGENT, held => held.sections[2]?.[0] === 'Limits', 'the section that was added');
  await fromToolbox(page, 'Number');
  await inProperties(page, 'Name').fill('Time limit');
  await page.keyboard.press('Tab');
  await page.getByLabel('Time limit', { exact: true }).fill('30');
  await page.keyboard.press('Tab');
  await kept(AGENT, held => held.sections[2][1][0]?.join() === 'Time limit,num,30', 'the setting that was added');
  await shot(page, 'form-added');
  await page.locator('.ld-label', { hasText: 'Time limit' }).click();
  await press(page, 'Move up');
  await kept(AGENT, held => held.sections[1][1].at(-1)[0] === 'Time limit', 'the setting a section higher');
  await page.keyboard.press('Control+z');
  await kept(AGENT, held => held.sections[2][1][0]?.[0] === 'Time limit', 'the setting where it was');
  const text = await readFile(join(clone.folder, AGENT), 'utf8');
  assert(text.startsWith('{'), 'a file that holds JSON stays JSON');
  await end();
});

const SUITE = 'quality/test-suites/portal-end-to-end/suite.yaml';
await test('a checklist gets rows, results and a new run', async given => {
  const { page, kept, end } = await openedIn(given, ['Quality', 'Test suites'], 'Portal end-to-end', '.ld-rows');
  await page.locator('#c-add').click();
  await page.waitForFunction(() => document.querySelectorAll('.ld-rows tbody tr').length === 6);
  const added = page.locator('.ld-rows tbody tr').last().locator('input').first();
  await added.fill('A card is opened');
  await page.keyboard.press('Tab');
  await kept(SUITE, held => held.rows.at(-1).join() === 'A card is opened,Not run,', 'the case that was added');
  await page.getByLabel('Result of A card is opened').selectOption('Failed');
  await kept(SUITE, held => held.rows.at(-1)[1] === 'Failed', 'its result');
  await shot(page, 'check');
  await page.locator('#c-run').click();
  await kept(
    SUITE,
    held => held.rows.every(one => one[1] === 'Not run') && /^started \d/.test(held.lastRun),
    'a new run',
  );
  await page.locator('[title="Remove case"]').last().click();
  await kept(SUITE, held => held.rows.at(-1)[0] !== 'A card is opened', 'the rows without the one taken away');
  await end();
});

const PIPELINE = 'ingestion/pipelines/meter-readings-to-bronze/pipeline.did';
await test('a diagram of steps is drawn, joined, moved and renamed', async given => {
  const { page, kept, end } = await openedIn(given, ['Ingestion', 'Pipelines'], 'Meter readings to Bronze', '.fw-step');
  const steps = page.locator('.fw-step');
  const before = await kept(PIPELINE, () => true, '');
  await shot(page, 'flow');
  await steps.last().click();
  await fromToolbox(page, 'Validate');
  const added = before.nodes.length;
  await kept(
    PIPELINE,
    held => held.nodes.length === added + 1 && held.edges.at(-1).join() === `${added - 1},${added}`,
    'the step that was added, behind the one chosen',
  );
  await chosen(page, 'New validate');
  await inProperties(page, 'Retries').fill('3');
  await page.keyboard.press('Tab');
  await kept(PIPELINE, held => held.nodes[added].retries === 3, 'what was said of it');
  await steps.nth(added).dblclick();
  await page.locator('.fw-edit').fill('Count the rows');
  await page.keyboard.press('Enter');
  await kept(PIPELINE, held => held.nodes[added].n === 'Count the rows', 'its name');
  await steps.nth(added).locator('.fw-name', { hasText: 'Count the rows' }).waitFor();
  const box = await steps.nth(added).boundingBox();
  await page.mouse.move(box.x + 20, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 20, box.y + 60, { steps: 4 });
  await page.mouse.move(box.x + 20, box.y + 90, { steps: 4 });
  await page.mouse.up();
  const moved = await kept(
    PIPELINE,
    held => held.nodes[added].y > before.nodes[added - 1].y,
    'the place it was dragged to',
  );
  await page.waitForFunction(
    ([at, top]) => document.querySelectorAll('.fw-step')[at]?.style.top === top,
    [added, `${24 + moved.nodes[added].y * 80}px`],
  );
  /* an arrow from the anchor of the first step to the new one */
  await page.locator('button.tbtn', { hasText: /^Fit$/ }).click();
  await steps.first().locator('.fw-anchor').hover();
  await page.mouse.down();
  const to = await steps.nth(added).boundingBox();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
  await page.mouse.up();
  await kept(PIPELINE, held => held.edges.at(-1).join() === `0,${added}`, 'the arrow that was drawn');
  await chosen(page, '→ Count the rows');
  await shot(page, 'flow-changed');
  await steps.nth(added).click();
  await page.keyboard.press('Delete');
  await kept(
    PIPELINE,
    held => held.nodes.length === added && held.edges.length === before.edges.length,
    'the steps without the one taken away, and without its arrows',
  );
  await end();
});

const MODEL = 'ontology/asset-model/model.did';
await test('an ontology model is changed on its diagram: its entity types, attributes and relations', async given => {
  const { page, kept, end } = await openedIn(given, ['Ontology'], 'Asset model', '.en');
  const before = await kept(MODEL, () => true, '');
  const names = held => Object.values(held.entities).map(one => one.name);
  const named = (held, name) => Object.entries(held.entities).find(([, one]) => one.name === name) ?? [];
  const count = Object.keys(before.entities).length;
  await shot(page, 'ontology');
  await fromToolbox(page, 'Entity type');
  await kept(MODEL, held => names(held).length === count + 1, 'the entity type that was added');
  await chosen(page, 'NewType');
  await inProperties(page, 'Name').fill('Crew');
  await page.keyboard.press('Tab');
  await kept(MODEL, held => names(held).includes('Crew'), 'its name');
  const crew = page.locator('.en', { hasText: 'Crew' });
  await fromToolbox(page, 'boolean');
  await chosen(page, 'newAttribute');
  await inProperties(page, 'Name').fill('onDuty');
  await page.keyboard.press('Tab');
  await inProperties(page, 'Required').click();
  await kept(
    MODEL,
    held => {
      const [, one] = named(held, 'Crew');
      return one?.attrs.join() === 'onDuty: boolean' && one.req?.[0] === true;
    },
    'its attribute, which is required',
  );
  await page.locator('button.tbtn', { hasText: /^Fit$/ }).click();
  const first = page.locator('.en').first();
  await crew.hover();
  await crew.locator('.om-anchor').hover();
  await page.mouse.down();
  const to = await first.boundingBox();
  await page.mouse.move(to.x + to.width / 2, to.y + 8, { steps: 6 });
  await page.mouse.up();
  await kept(
    MODEL,
    held =>
      held.relations.length === before.relations.length + 1 && held.relations.at(-1)[0] === named(held, 'Crew')[0],
    'the relation that was drawn',
  );
  await chosen(page, 'relatesTo');
  await inProperties(page, 'Name').fill('repairs');
  await page.keyboard.press('Tab');
  await kept(MODEL, held => held.relations.at(-1)[2] === 'repairs', 'what the relation is called');
  await shot(page, 'ontology-changed');
  await crew.locator('.om-name').dblclick();
  await page.locator('.om-edit').fill('Field crew');
  await page.keyboard.press('Enter');
  await kept(MODEL, held => names(held).includes('Field crew'), 'its new name');
  const field = page.locator('.en', { hasText: 'Field crew' });
  await field.locator('.om-name').click();
  await page.keyboard.press('Delete');
  await kept(
    MODEL,
    held => names(held).length === count && held.relations.length === before.relations.length,
    'the model without it and its relation',
  );
  await page.keyboard.press('Control+z');
  await kept(MODEL, held => names(held).includes('Field crew') && held.relations.at(-1)[2] === 'repairs', 'both again');
  await end();
});

const SCHEMA = 'schemas/source-schemas/meter-reading.schema.json';
await test('a schema gets fields, and says what maps to nothing', async given => {
  const { page, kept, end } = await openedIn(given, ['Schemas', 'Source schemas'], 'Meter reading', '.s-fields');
  const rows = page.locator('.s-fields tbody tr');
  const count = (await kept(SCHEMA, () => true, '')).fields.length;
  await page.locator('#s-add').click();
  await kept(SCHEMA, held => held.fields.length === count + 1, 'the field that was added');
  const added = rows.nth(count);
  await added.locator('[data-c="0"]').fill('quality');
  await page.keyboard.press('Tab');
  await added.locator('[data-c="1"]').selectOption('int');
  await added.locator('[data-c="2"]').click();
  await added.locator('[data-c="4"]').fill('Meter.nothing');
  await page.keyboard.press('Tab');
  await added.locator('.badmap').waitFor();
  await kept(
    SCHEMA,
    held => held.fields[count].slice(0, 3).join() === 'quality,int,true' && held.fields[count][4] === 'Meter.nothing',
    'what was said of it',
  );
  await shot(page, 'schema');
  await inProperties(page, 'Required').click();
  await kept(SCHEMA, held => held.fields[count][2] === false, 'that it is not required');
  await inProperties(page, 'Place').selectOption(String(count - 1));
  await kept(SCHEMA, held => held.fields[count - 1][0] === 'quality', 'the field a place higher');
  await page.locator('#dm [data-dm="text"]').click();
  await page.locator('#doc .code', { hasText: 'quality' }).waitFor();
  await page.locator('#dm [data-dm="form"]').click();
  await rows
    .nth(count - 1)
    .locator('[data-del]')
    .click();
  await kept(SCHEMA, held => held.fields.length === count, 'the fields without the one taken away');
  await end();
});

process.exit(done('tests of the generic designers'));
