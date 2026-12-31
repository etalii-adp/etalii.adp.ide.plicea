/* The New Project wizard in a real workspace (FR-017, FR-023; research R19): what it makes of its answers is written
   as the folders and files of a project into an empty folder, with the .gitignore and .gitattributes of its root and
   a repository of its own where the folder is in none. Nothing is written where it is refused. */
// tag: real git
import { nth, present } from '../../src/core/platform/present';
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { create } from '@bufbuild/protobuf';
import { projectWizard } from '../../src/core/service/catalogue';
import { Catalogue, ProjectWizardSchema } from '../../src/core/storage/gen/adp/storage/v1/catalogue_pb';
import { readDocument } from '../../src/core/loader/documents';
import { fits, isAdpDocument } from '../../src/core/storage/rules/names-and-paths';
import { Levels, ViewMode } from '../../src/core/storage/gen/adp/storage/v1/levels_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Severity, Status } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { newExampleFile as newFolderNote } from '../support/tools/test-folder-note/0.0.1/disk/starter';
import { newProject } from '../../src/core/service/workspace/create';
import { realCatalogue } from '../../src/core/service/workspace/stores/catalogue';
import { writeNew } from '../../src/core/service/workspace/files/write/write-new';
import { gitIn, tempFolder } from './on-disk';
import { account, program, SILENT, type Page } from './program';
import { hierarchy, refused } from './support';

const wizard = projectWizard();
/* every option of every question a size is asked, and every recipe that is offered for them */
function everything(sizeId: string): { sizeId: string; optionIds: string[]; recipeIds: string[] } {
  const optionIds = wizard.questions
    .filter(question => !question.sizes.length || question.sizes.includes(sizeId))
    .flatMap(question => question.options.map(option => option.id));
  const recipeIds = wizard.recipes.filter(recipe => fits(recipe, sizeId, new Set(optionIds))).map(recipe => recipe.id);
  return { sizeId, optionIds, recipeIds };
}
async function workspaceOf(): Promise<{ page: Page; says: string[]; create: Page['wire']['call'] }> {
  const says: string[] = [];
  const { workspace } = await program({ watching: { watcher: SILENT }, says: text => says.push(text) });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  return { page, says, create: page.wire.call.bind(page.wire) };
}
const there = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  );
/* every file under a folder but git's own, by its path from it */
async function filesIn(folder: string, under = ''): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
    if (entry.name === '.git') {
      continue;
    }
    const path = under ? `${under}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      found.push(...(await filesIn(folder, path)));
    } else {
      found.push(path);
    }
  }
  return found.sort();
}

test('a new project is written into a folder that is not there yet, in a repository of its own on the branch that was asked, and opens without an error', async () => {
  const { page, says } = await workspaceOf();
  const folder = join(await tempFolder('create'), 'made', 'web shop');
  const { project } = await page.wire.call(Projects.method.create, {
    name: '  Web   Shop ',
    path: folder,
    branch: 'trunk',
    sizeId: 'web',
    optionIds: ['csharp'],
    recipeIds: ['docs', 'service-csharp'],
  });
  assert.deepEqual(
    [
      present(project, 'project').name,
      present(project, 'project').path,
      present(project, 'project').repository,
      present(project, 'project').root,
      present(project, 'project').branch,
    ],
    ['Web Shop', folder, folder, '', 'trunk'],
  );
  assert.deepEqual(says, []);

  /* the root: its .adp, and what git needs of it */
  const root = await readFile(join(folder, '.adp'), 'utf8');
  assert.match(
    root,
    /^# Shared settings of this folder\. Committed with the project\.\nid: [0-9a-z]{25}\nname: "Web Shop"\nkind: adp\/structure-solution@[\d.]+\naccepts: \[adp\/structure-area, adp\/structure-group, adp\/data-query-sql, adp\/data-query-graphql, adp\/data-query-sparql, adp\/data-query-cypher, adp\/data-query-kql, adp\/data-query-promql, adp\/ai-prompt-queue, adp\/ai-anthropic-project, adp\/document-markdown, adp\/document-svg, adp\/content-bookmark-website, adp\/document-pdf, adp\/document-image, adp\/code-dotnet-solution, adp\/code-dotnet-project, adp\/code-dotnet-packages, adp\/code-nodejs-solution, adp\/code-dotnet-project-structure, adp\/code-nodejs-project, adp\/code-nodejs-project-structure, adp\/code-rust-solution, adp\/code-rust-project, adp\/code-rust-project-structure, adp\/code-python-solution, adp\/code-python-project, adp\/source-json, adp\/source-yaml, adp\/source-css, adp\/code-tool-builder, adp\/network-client-rest, adp\/network-client-websockets, adp\/network-client-grpc, adp\/network-client-tcp, adp\/network-client-udp, adp\/network-snmp, adp\/scene-usd, adp\/scene-gltf, adp\/scene-glb, adp\/scene-usd-binary, adp\/scene-story, adp\/construction-bim-ifc, adp\/reporting-rdl, adp\/reporting-jrxml, adp\/github-spec-kit\]\nchildren:\n/,
  );
  assert.match(
    await readFile(join(folder, '.gitignore'), 'utf8'),
    /^\.user\.adp\npreview\.cache\n\n# [^\n]+\n\/services\/\*\*\/bin\/\n/,
  );
  assert.equal(await readFile(join(folder, '.gitattributes'), 'utf8'), '*.adp text eol=lf merge=union\n');
  /* the brief says what the wizard was told, as the file of a text document holds it */
  const brief = await readFile(join(folder, 'project-brief.md'), 'utf8');
  assert.match(brief, /^# Web Shop\n\nWeb Shop was started as a /);
  assert.ok(brief.endsWith('of its API.\n') && !brief.endsWith('\n\n'), brief.slice(-40));
  assert.match(
    root,
    /\n {2}- \{ id: [0-9a-z]{25}, file: project-brief\.md, name: "Project brief", kind: adp\/document-markdown@[\d.]+ \}\n$/,
  );

  /* a repository of its own: nothing is committed, every file is the person's to add, and none is one person's own */
  const git = gitIn(folder);
  assert.equal(git('symbolic-ref', '--short', 'HEAD').trim(), 'trunk');
  assert.equal(git('rev-list', '--all').trim(), '');
  const offered = git('status', '--porcelain', '--untracked-files=all')
    .split('\n')
    .filter(Boolean)
    .map(line => line.slice(3).replace(/^"|"$/g, ''))
    .sort();
  assert.deepEqual(offered, await filesIn(folder));
  assert.ok(offered.length > 5, offered.join('\n'));

  /* it is the first of the list, and opens as what was planned: every element, and nothing wrong with any file */
  const list = await page.wire.call(Projects.method.read, {});
  assert.deepEqual(
    [list.projects.map(one => one.name), list.lastOpenedId],
    [['Web Shop'], present(project, 'project').id],
  );
  const opened = await page.wire.call(Projects.method.open, { projectId: present(project, 'project').id });
  assert.equal(present(opened.project, 'opened.project').errors, 0);
  const items = (await hierarchy(page.wire, present(project, 'project').id)).items;
  assert.equal(nth(items, 0).name, 'Web Shop');
  const top = items.filter(item => item.parentId === nth(items, 0).id).map(item => item.name);
  assert.deepEqual(top.at(-1), 'Project brief');
  assert.ok(top.length > 1, top.join(', '));
  assert.deepEqual(
    (await page.wire.call(Status.method.read, { projectId: present(project, 'project').id })).problems,
    [],
  );
  /* and what a person sets for themselves there is not offered to git */
  await page.wire.call(Levels.method.setView, {
    projectId: present(project, 'project').id,
    itemId: nth(items, 0).id,
    view: ViewMode.FILES,
  });
  assert.ok(await there(join(folder, '.user.adp')));
  assert.doesNotMatch(git('status', '--porcelain', '--untracked-files=all'), /\.user\.adp/);
});

test('every kind of solution with every recipe it is offered is written whole: each element it plans is in the hierarchy, and no file has an error', async () => {
  const { page } = await workspaceOf();
  const base = await tempFolder('create-all');
  for (const size of wizard.sizes) {
    const asked = everything(size.id);
    const folder = join(base, size.id);
    const { project } = await page.wire.call(Projects.method.create, {
      name: `All of ${size.id}`,
      path: folder,
      ...asked,
    });
    await page.wire.call(Projects.method.open, { projectId: present(project, 'project').id });
    const items = (await hierarchy(page.wire, present(project, 'project').id)).items;
    const problems = (await page.wire.call(Status.method.read, { projectId: present(project, 'project').id })).problems;
    assert.deepEqual(
      problems.filter(problem => problem.severity === Severity.ERROR).map(problem => problem.message),
      [],
      size.id,
    );
    /* what the recipes name, in the levels they name it in: nothing of it is left out because of what it is kept as */
    const planned = new Set<string>();
    const walk = (path: string, elements: (typeof wizard.recipes)[number]['elements']): void => {
      for (const element of elements) {
        planned.add(`${path}/${element.name}`);
        walk(`${path}/${element.name}`, element.children);
      }
    };
    for (const recipe of wizard.recipes.filter(recipe => asked.recipeIds.includes(recipe.id))) {
      walk(recipe.area, recipe.elements);
    }
    const byId = new Map(items.map(item => [item.id, item]));
    const pathOf = (id: string): string => {
      const item = present(byId.get(id), 'byId.get(id)');
      return item.parentId && present(byId.get(item.parentId), 'byId.get(item.parentId)').parentId
        ? `${pathOf(item.parentId)}/${item.name}`
        : item.name;
    };
    const made = new Set(items.slice(1).map(item => pathOf(item.id)));
    const missing = [...planned].filter(path => !made.has(path));
    assert.deepEqual(missing, [], `${size.id} lacks what a recipe names`);
    assert.ok(asked.recipeIds.length > 3 && items.length > 10, size.id);
    /* a document that is an .adp of its own is one file that says what it is, and its level names it by its id and
       its file alone */
    const own = (await filesIn(folder)).filter(path =>
      isAdpDocument(present(path.split('/').pop(), "path.split('/').pop()")),
    );
    assert.ok(own.length > 0, `${size.id} has no document that is an .adp of its own`);
    for (const path of own) {
      const read = readDocument(await readFile(join(folder, path), 'utf8'));
      assert.ok('document' in read, `${size.id}, ${path}: ${'error' in read ? read.error : ''}`);
      assert.equal(byId.get(read.identity.id)?.name, read.identity.name, `${size.id}, ${path}`);
      const cut = path.lastIndexOf('/');
      const level = await readFile(join(folder, path.slice(0, cut + 1) + '.adp'), 'utf8');
      assert.ok(
        level.includes(`\n  - { id: ${read.identity.id}, file: ${path.slice(cut + 1)} }\n`),
        `${size.id}, ${path}: ${level}`,
      );
    }
  }
});

test('a new project in a folder of a repository is of that repository, and one in an empty clone is of the clone', async () => {
  const { page } = await workspaceOf();
  const repository = join(await tempFolder('create-in'), 'clone');
  await mkdir(join(repository, 'apps', 'empty'), { recursive: true });
  const git = gitIn(repository);
  git('init', '--quiet', '--initial-branch=develop');
  const inside = await page.wire.call(Projects.method.create, {
    name: 'Inside',
    path: join(repository, 'apps', 'empty'),
    branch: 'ignored',
    sizeId: 'console',
  });
  assert.deepEqual(
    [
      present(inside.project, 'inside.project').repository,
      present(inside.project, 'inside.project').root,
      present(inside.project, 'inside.project').branch,
    ],
    [repository, 'apps/empty', 'develop'],
  );
  assert.equal(await there(join(repository, 'apps', 'empty', '.git')), false);
  assert.ok(await there(join(repository, 'apps', 'empty', '.adp')));

  /* a folder that holds nothing but what git keeps of it is empty */
  const clone = join(await tempFolder('create-in'), 'fresh');
  await mkdir(clone);
  gitIn(clone)('init', '--quiet', '--initial-branch=main');
  const fresh = await page.wire.call(Projects.method.create, { name: 'Fresh', path: clone, sizeId: 'console' });
  assert.deepEqual(
    [
      present(fresh.project, 'fresh.project').repository,
      present(fresh.project, 'fresh.project').root,
      present(fresh.project, 'fresh.project').branch,
    ],
    [clone, '', 'main'],
  );
});

test('the examples are offered in a real workspace, and a copy of each is its files under the name it was given, with what its links lead to beside it, and opens without an error', async () => {
  const { page, says } = await workspaceOf();
  const { examples } = await page.wire.call(Catalogue.method.readProjectWizard, {});
  assert.ok(examples.length >= 2, `${examples.length} examples are offered`);
  const base = await tempFolder('create-example');
  let linking = '';
  for (const [index, example] of examples.entries()) {
    const folder = join(base, `copy-${index}`);
    const name = `Copy ${index}`;
    const { project } = await page.wire.call(Projects.method.create, {
      name,
      path: folder,
      branch: example.branch,
      exampleId: example.id,
    });
    assert.equal(present(project, 'project').name, name);
    assert.equal(present(project, 'project').repository, folder);
    assert.equal(present(project, 'project').branch, example.branch);
    assert.equal(gitIn(folder)('symbolic-ref', '--short', 'HEAD').trim(), example.branch);
    const root = join(folder, ...present(project, 'project').root.split('/').filter(Boolean));
    assert.match(await readFile(join(root, '.adp'), 'utf8'), new RegExp(`\nname: "${name}"\n`));
    const opened = await page.wire.call(Projects.method.open, { projectId: present(project, 'project').id });
    assert.equal(present(opened.project, 'opened.project').errors, 0, example.name);
    const items = (await hierarchy(page.wire, present(project, 'project').id)).items;
    assert.equal(nth(items, 0).name, name);
    /* a link into its own repository leads to what was written beside it, read as it is checked out */
    const links = items.filter(item => item.link);
    for (const link of links) {
      assert.ok(
        items.some(item => item.parentId === link.id),
        `${example.name}: the link ${link.name} shows nothing`,
      );
    }
    /* the applications of the Atlas example are each a repository of their own beside the project, with everything in
       it committed and no remote; the project holds none of their files, and its links lead there */
    const beside = links.filter(link => present(link.link, 'link.link').repository.startsWith('../'));
    assert.equal(beside.length, example.id === 'atlas' ? 6 : 0, example.name);
    for (const link of beside) {
      const own = gitIn(join(folder, present(link.link, 'link.link').repository));
      assert.equal(
        present(link.link, 'link.link').repository,
        `../${basename(present(link.link, 'link.link').repository)}`,
      );
      assert.equal(
        own('rev-parse', '--show-toplevel').trim(),
        join(base, basename(present(link.link, 'link.link').repository)),
      );
      assert.equal(own('symbolic-ref', '--short', 'HEAD').trim(), example.branch);
      assert.equal(own('status', '--porcelain', '--ignored'), '');
      assert.equal(own('rev-list', '--count', 'HEAD').trim(), '1');
      assert.equal(own('remote'), '');
      assert.deepEqual([present(link.link, 'link.link').ref, present(link.link, 'link.link').root], ['', '']);
      assert.ok(!existsSync(join(folder, basename(present(link.link, 'link.link').repository))));
    }
    if (links.length) {
      linking = example.id;
    }
    if (links.length) {
      assert.notEqual(present(project, 'project').root, '', `${example.name} has links and is the folder itself`);
    } else {
      assert.equal(present(project, 'project').root, '', `${example.name} has no links and is not the folder itself`);
    }
  }
  assert.deepEqual(says, []);
  /* a second copy beside the first one gets repositories of its own, with a number after their names */
  const again = await page.wire.call(Projects.method.create, {
    name: 'Copy again',
    path: join(base, 'copy-again'),
    exampleId: 'atlas',
  });
  assert.deepEqual(
    (await hierarchy(page.wire, present(again.project, 'again.project').id)).items
      .flatMap(item => (item.link?.repository.startsWith('../') ? [item.link.repository] : []))
      .sort(),
    [
      '../grid-loss-explorer-2',
      '../grid-operator-console-2',
      '../load-forecast-studio-2',
      '../outage-dashboard-2',
      '../reading-collector-2',
      '../smart-meter-hub-2',
    ],
  );
  assert.ok(linking, 'no example links what is beside it');

  /* in a folder of a repository, a link leads to what is beside the copy from the root of that repository */
  const repository = join(await tempFolder('create-example-in'), 'clone');
  await mkdir(join(repository, 'design'), { recursive: true });
  gitIn(repository)('init', '--quiet', '--initial-branch=develop');
  const inside = await page.wire.call(Projects.method.create, {
    name: 'Inside',
    path: join(repository, 'design', 'copy'),
    exampleId: linking,
  });
  assert.equal(present(inside.project, 'inside.project').repository, repository);
  assert.equal(
    present(
      (await page.wire.call(Projects.method.open, { projectId: present(inside.project, 'inside.project').id })).project,
      'its project',
    ).errors,
    0,
  );
  const inner = (await hierarchy(page.wire, present(inside.project, 'inside.project').id)).items;
  for (const link of inner.filter(item => item.link)) {
    assert.match(present(link.link, 'link.link').root, /^design\/copy\//);
    assert.ok(
      inner.some(item => item.parentId === link.id),
      `the link ${link.name} shows nothing`,
    );
  }
});

test('a location that is not given is made of the name in the person’s own folder, and ~ is that folder', async () => {
  const home = await tempFolder('create-home');
  const before = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  process.env.HOME = process.env.USERPROFILE = home;
  try {
    const { page } = await workspaceOf();
    const made = await page.wire.call(Projects.method.create, { name: 'Web Shop', sizeId: 'console' });
    assert.equal(present(made.project, 'made.project').path, join(home, 'git', 'web-shop'));
    assert.equal(present(made.project, 'made.project').branch, 'main');
    const named = await page.wire.call(Projects.method.create, {
      name: 'Other',
      path: '~/work/other',
      sizeId: 'console',
    });
    assert.equal(present(named.project, 'named.project').path, join(home, 'work', 'other'));
    assert.ok(await there(join(home, 'work', 'other', '.adp')));
  } finally {
    process.env.HOME = before.HOME;
    if (before.USERPROFILE === undefined) {
      delete process.env.USERPROFILE;
    } else {
      process.env.USERPROFILE = before.USERPROFILE;
    }
  }
});

test('a new project is refused without a name or a kind of solution, under a name that is taken, and where its folder is none it can be made in; nothing is written then', async () => {
  const { page } = await workspaceOf();
  const base = await tempFolder('create-refused');
  const create = (request: Record<string, unknown>) =>
    page.wire.call(Projects.method.create, { name: 'Shop', path: join(base, 'new'), sizeId: 'console', ...request });
  const code = async (request: Record<string, unknown>): Promise<[string, string]> => {
    const answer = await refused(create(request));
    return [answer.code, answer.message];
  };
  await writeFile(join(base, 'a-file'), 'x');
  await mkdir(join(base, 'held'));
  await writeFile(join(base, 'held', 'readme.md'), '# Held\n');

  assert.deepEqual(await code({ name: '  ' }), ['invalid', 'A project needs a name.']);
  assert.deepEqual(await code({ name: 'a/b' }), ['invalid', 'A name cannot contain \\ / : * ? " < > |']);
  assert.deepEqual(await code({ sizeId: '' }), ['invalid', 'Choose what the project is for.']);
  assert.deepEqual(await code({ sizeId: 'none-such' }), ['invalid', 'Choose what kind of solution it is.']);
  assert.deepEqual(await code({ exampleId: 'nothing' }), ['invalid', 'That example is not here.']);
  assert.deepEqual(await code({ path: 'relative/folder' }), [
    'not-a-folder',
    'relative/folder is not a whole path. Enter the folder as your computer names it.',
  ]);
  assert.deepEqual(await code({ path: join(base, 'a-file') }), [
    'not-a-folder',
    `${join(base, 'a-file')} is a file. A project is made in a folder.`,
  ]);
  assert.deepEqual(await code({ path: join(base, 'held') }), [
    'not-empty',
    `${join(base, 'held')} is not empty. A new project is made in an empty folder.`,
  ]);
  assert.deepEqual(await code({ branch: 'not..a branch' }), [
    'invalid',
    '"not..a branch" is not a name a branch can have.',
  ]);
  assert.equal(await there(join(base, 'new')), false);
  assert.equal(await there(join('relative', 'folder')), false, 'A project was made where the program runs.');
  assert.deepEqual(await readdir(join(base, 'held')), ['readme.md']);
  assert.deepEqual((await page.wire.call(Projects.method.read, {})).projects, []);

  await create({});
  assert.deepEqual(await code({ name: 'SHOP', path: join(base, 'second') }), [
    'taken',
    'There is already a project called "SHOP".',
  ]);
  assert.equal(await there(join(base, 'second')), false);
  /* somebody else has a list of their own */
  assert.equal((await refused(page.wire.call(Projects.method.create, {}))).code, 'invalid');
});

test('files that cannot all be written leave nothing behind: neither a file, nor a folder that was made for them', async () => {
  const base = await tempFolder('create-failed');
  /* a folder that was there stays, empty as it was */
  await mkdir(join(base, 'there'));
  const clash = new Map([
    ['one.md', '1'],
    ['deep/two.md', '2'],
    /* a file where a folder has to be */
    ['one.md/three.md', '3'],
  ]);
  for (const folder of [join(base, 'there'), join(base, 'not', 'there', 'yet')]) {
    const answer = await refused(writeNew(folder, clash));
    assert.equal(answer.code, 'failed');
    assert.match(answer.message, /^It could not be written, and nothing was left behind\. /);
  }
  assert.deepEqual(await readdir(base), ['there']);
  assert.deepEqual(await readdir(join(base, 'there')), []);
  /* and a file that is there is not written over */
  await writeFile(join(base, 'there', 'one.md'), 'kept');
  await refused(writeNew(join(base, 'there'), new Map([['one.md', '1']])));
  assert.equal(await readFile(join(base, 'there', 'one.md'), 'utf8'), 'kept');
});

test('what a recipe names is written as its kind is kept: a folder with the files of its kind, a file under the name it was given, and two names that are one on disk under two', () => {
  const made = create(ProjectWizardSchema, {
    sizes: [{ id: 'small', label: 'Small thing', about: 'A thing.' }],
    areas: [
      {
        name: 'Data',
        icon: 'db',
        accepts: ['structure-group', 'document-markdown', 'data-pipeline', 'source-file', 'test-folder-note'],
      },
    ],
    brief: 'Project brief',
    recipes: [
      {
        id: 'all',
        name: 'All',
        area: 'Data',
        elements: [
          { name: 'Flow', kind: 'data-pipeline' },
          { name: 'A b', kind: 'document-markdown' },
          { name: 'a-b', kind: 'document-markdown' },
          { name: 'Main', kind: 'source-file', file: 'Program.cs' },
          { name: 'Shared', kind: 'structure-group', children: [{ name: 'Inner', kind: 'knowledge-mind-map' }] },
          { name: 'Start here', kind: 'test-folder-note' },
          { name: 'Nothing a workspace has', kind: 'no-such-kind' },
        ],
      },
    ],
  });
  const { files } = newProject(made, realCatalogue(), 'Thing', { sizeId: 'small', optionIds: [], recipeIds: ['all'] });
  assert.deepEqual([...files.keys()].sort(), [
    '.adp',
    '.gitattributes',
    '.gitignore',
    'data/.adp',
    'data/Program.cs',
    'data/a-b-2.md',
    'data/a-b.md',
    'data/flow/.adp',
    'data/flow/mapping.yaml',
    'data/flow/pipeline.did',
    'data/flow/transform.sql',
    'data/shared/.adp',
    'data/shared/inner.mm',
    'data/start-here/.adp',
    'data/start-here/notes.txt',
    'project-brief.md',
  ]);
  const data = present(files.get('data/.adp'), "files.get('data/.adp')");
  assert.match(
    data,
    /\naccepts: \[adp\/structure-group, adp\/document-markdown, adp\/data-pipeline, adp\/[a-z-]+, adp\/test-folder-note\]\n/,
  );
  assert.deepEqual(
    data
      .split('\n')
      .filter(line => line.startsWith('  - '))
      .map(line => line.replace(/id: [0-9a-z]{25}, /, '').replace(/@[\d.]+/, '')),
    [
      '  - { folder: flow }',
      '  - { file: a-b.md, name: "A b", kind: adp/document-markdown }',
      '  - { file: a-b-2.md, name: "a-b", kind: adp/document-markdown }',
      `  - { file: Program.cs, name: "Main", kind: ${present(
        realCatalogue().kinds.find(kind => kind.name === 'source-file'),
        'the one asked of realCatalogue',
      ).type.replace(/@.*/, '')} }`,
      '  - { folder: shared }',
      '  - { folder: start-here }',
    ],
  );
  /* a new item starts with what its tool starts one with, as its file keeps it */
  assert.match(
    present(files.get('data/shared/inner.mm'), "files.get('data/shared/inner.mm')"),
    /^\{\n {2}"root": \{\n {4}"id": "[0-9a-z]{25}",\n {4}"text": "Inner",[^]*\n\}\n$/,
  );
  assert.match(
    present(files.get('data/flow/.adp'), "files.get('data/flow/.adp')"),
    /\nname: "Flow"\nkind: adp\/data-pipeline@/,
  );
  /* a document that is the files of a folder starts as its tool starts one: its files, and an .adp that says what it
     is */
  assert.equal(files.get('data/start-here/notes.txt'), newFolderNote().notes.join('\n') + '\n');
  assert.match(
    present(files.get('data/start-here/.adp'), "files.get('data/start-here/.adp')"),
    /\nid: [0-9a-z]{25}\nname: "Start here"\nkind: adp\/test-folder-note@[\d.]+\n$/,
  );
});
