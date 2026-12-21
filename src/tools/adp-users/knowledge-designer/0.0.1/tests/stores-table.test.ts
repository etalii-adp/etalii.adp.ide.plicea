/* A knowledge table through the stores of a page: the text of its own .adp. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Writable } from '../../../../../core/storage';
import type { KnowledgeTableDocument } from '../document';
import { readTable } from '../disk/disk';
import { named, opened, storesPage, storesUntil } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

test('a knowledge table is kept as the text of its own .adp: its tool is handed the table, and what it writes, a rename and an icon are lines of that text', async () => {
  const { storage } = await storesPage();
  const made = await storage.projects.create({
    name: 'Charging',
    sizeId: '',
    optionIds: [],
    recipeIds: [],
    exampleId: 'knowledge',
  });
  const project = await opened(storage, made.id);
  const risks = named(project, 'Risks');
  project.content.doc(risks);
  await storesUntil(() => project.content.doc(risks) !== undefined, 'the table did not arrive');
  /* the tool is handed the table, and nothing of what identifies it */
  const table = present(
    project.content.doc<KnowledgeTableDocument>(risks),
    'project.content.doc<KnowledgeTableDocument>(risks)',
  );
  assert.deepEqual(Object.keys(table).sort(), ['properties', 'rows', 'views']);
  assert.ok(table.rows.length > 3 && table.views.length === 3);
  /* its stored form is the text of its file, which says what it is first */
  const text = present(project.content.text(risks), 'project.content.text(risks)');
  assert.ok(
    text.startsWith(`id: ${risks.id}\nname: "Risks"\nkind: adp/knowledge-designer@0.0.1\nproperties:\n`),
    text.slice(0, 120),
  );
  const read = readTable(text);
  assert.ok('table' in read, 'error' in read ? read.error : '');
  assert.deepEqual(read.table, table);
  /* and its level names that file by the id of the table, and says nothing else of it */
  const level = async (): Promise<string> =>
    (
      await project.content.again(present(risks.parent, 'risks.parent'), {
        owner: present(risks.parent, 'risks.parent'),
        path: '.adp',
      })
    ).text;
  assert.ok((await level()).includes(`\n  - { id: ${risks.id}, file: risks.adp }\n`), await level());

  /* what the tool writes is the line of what it changed */
  const changed = structuredClone(table) as Writable<KnowledgeTableDocument>;
  changed.rows.push({ id: 'new-row', cells: [{ property: 'name', text: 'A new risk' }] });
  await project.content.write(risks, changed);
  assert.equal(
    project.content.text(risks),
    text + '  - { id: new-row, cells: [{ property: name, text: "A new risk" }] }\n',
  );
  assert.deepEqual(project.content.doc(risks), changed);

  /* a rename and an icon are said in the file of the table, and what it holds stays */
  const written = present(project.content.text(risks), 'project.content.text(risks)');
  await project.solution.rename(risks, 'Open risks');
  await project.solution.setIcon(risks, 'shield');
  await project.solution.setColour(risks, 'red');
  const now = (await project.content.again(risks)).text;
  assert.ok(
    now.startsWith(
      `id: ${risks.id}\nname: "Open risks"\nkind: adp/knowledge-designer@0.0.1\nicon: shield\ncolour: red\nproperties:\n`,
    ),
    now.slice(0, 140),
  );
  assert.equal(risks.colour, 'red');
  await assert.rejects(project.solution.setColour(risks, 'pink'), /An icon cannot be pink\./);
  await project.solution.setColour(risks, '');
  assert.equal(risks.colour, undefined);
  assert.equal(now.split('\n').slice(5).join('\n'), written.split('\n').slice(3).join('\n'));
  assert.doesNotMatch(await level(), /name: "Open risks"|icon: shield/);
  /* a table the tool writes after that still says the name and the icon the element has: it is written once the
     table is read again after those changes, as a tool's write waits for it; until then the page goes on showing
     the table as it was, and a write on that is refused */
  project.content.doc(risks);
  await storesUntil(() => project.content.doc(risks) !== undefined, 'the table did not arrive');
  await project.content.settled(risks);
  changed.rows.pop();
  await project.content.write(risks, changed);
  assert.equal(
    (await project.content.again(risks)).text.split('\n').slice(0, 4).join('\n'),
    now.split('\n').slice(0, 4).join('\n'),
  );
  assert.deepEqual(project.content.doc(risks), changed);
});
