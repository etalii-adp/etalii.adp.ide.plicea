/* The templates of the New Project wizard: what a file says for what was chosen, which element each file is, and that a
   project of every kind of software has code, with nothing of the template left in it. Whether that code runs is not
   seen here (docs/tool-statement.md, What a new project of software starts with). */
import { nth, present } from '../../src/core/platform/present';
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectWizard } from '../../src/core/service/catalogue';
import { elementsOf, filled } from '../../src/core/service/catalogue/templates';
import { newProject, type NewProject } from '../../src/core/service/workspace/create';
import { realCatalogue } from '../../src/core/service/workspace/stores/catalogue';
import { userTools } from '../../src/core/loader/set';
import { fits } from '../../src/core/storage/rules/names-and-paths';

const wizard = projectWizard();
const SOFTWARE = ['console', 'web', 'mobile', 'service', 'distributed', 'platform'];
const madeOf = (sizeId: string, optionIds: readonly string[]): NewProject => {
  const recipeIds = wizard.recipes.filter(recipe => fits(recipe, sizeId, new Set(optionIds))).map(recipe => recipe.id);
  return newProject(wizard, realCatalogue(), 'Harbour tasks', { sizeId, optionIds, recipeIds });
};
const suggested = (sizeId: string): readonly string[] =>
  present(
    wizard.sizes.find(size => size.id === sizeId),
    'the size',
  ).suggests;
const every = (sizeId: string): string[] =>
  wizard.questions
    .filter(question => !question.sizes.length || question.sizes.includes(sizeId))
    .flatMap(question => question.options.map(option => option.id));

const LANGUAGES = [
  { id: 'csharp', port: 5081 },
  { id: 'go', port: 5085 },
  { id: 'rust', port: 5086 },
];

test('a file of a template says what goes with what was chosen', () => {
  const text = [
    'always',
    '{{#postgres|mongodb}}',
    'a database',
    '{{/}}',
    '{{^postgres|mongodb}}',
    'no database',
    '{{/}}',
    'at {{api}} in {{language}}, or {{port-rust}}, never {{else}}',
  ].join('\n');
  assert.equal(
    filled(text, new Set(['go', 'rust', 'mongodb']), LANGUAGES),
    'always\na database\nat 5085 in go, or 5086, never {{else}}',
  );
  assert.equal(filled(text, new Set(), LANGUAGES), 'always\nno database\nat 5081 in csharp, or 5086, never {{else}}');
  const list = '{\n  "a": 1{{,}}\n{{#go}}\n  "b": 2{{,}}\n{{/}}\n}';
  assert.deepEqual(JSON.parse(filled(list, new Set(['go']), LANGUAGES)), { a: 1, b: 2 });
  assert.deepEqual(JSON.parse(filled(list, new Set(), LANGUAGES)), { a: 1 });
});

test('a folder with the file of a project is that project, and a file is what its ending says', () => {
  const made = elementsOf(
    userTools().kinds,
    'source-file',
    { 'one/App.slnx': 'sln', 'one/App/App.csproj': 'proj', 'one/App/Program.cs': 'code', 'one/notes/Dockerfile': 'x' },
    { from: 'one', name: 'One', folder: 'One', tools: { App: ['adp/some-tool'] } },
  );
  assert.deepEqual([made.name, made.kind, made.file, made.text], ['One', 'code-dotnet-solution', 'One', 'sln']);
  const children = present(made.children, 'its children');
  const app = nth(children, 0);
  const notes = nth(children, 1);
  assert.deepEqual([app.kind, app.text, app.tools], ['code-dotnet-project', 'proj', ['adp/some-tool']]);
  assert.deepEqual(
    app.children?.map(child => [child.name, child.kind, child.text]),
    [['Program.cs', 'source-csharp', 'code']],
  );
  assert.deepEqual([notes.kind, notes.children?.[0]?.kind], ['structure-group', 'source-file']);
  assert.throws(
    () => elementsOf(userTools().kinds, 'source-file', {}, { from: 'none', name: 'None', folder: 'none' }),
    /No template is called none/,
  );
});

test('a project of every kind of software has its code, and nothing of a template is left in it', () => {
  for (const size of SOFTWARE) {
    for (const options of [suggested(size), every(size)]) {
      const { files } = madeOf(size, options);
      for (const [path, text] of files) {
        assert.doesNotMatch(text, /\{\{[#^/,]|\{\{(api|language|port-\w+)\}\}/, `${size}: ${path}`);
        assert.ok(text.trim() || !/\.(cs|ts|tsx|py|java|go|rs|md|json|toml|ya?ml)$/.test(path) || sideFile(path), path);
        if (/(^|\/)(package|app|tsconfig[.\w]*|angular|launchSettings|appsettings)\.json$/.test(path)) {
          assert.doesNotThrow(() => JSON.parse(text) as unknown, `${size}: ${path}`);
        }
      }
    }
  }
});
/* a file beside the document of an item that is a folder, which its tool writes when there is something to write; and
   the file that makes a folder a package of Python */
const sideFile = (path: string): boolean =>
  /\/(stages|mapping|tools|evaluation)\.yaml$|\/(instructions\.md|__init__\.py)$/.test(path);

test('a web, a mobile and a distributed project have a client, a service and a database', () => {
  for (const [size, client] of [
    ['web', /^web\/.*package\.json$/],
    ['mobile', /^mobile\/.*package\.json$/],
    ['distributed', /^web\/.*package\.json$/],
  ] as const) {
    const { files, plan } = madeOf(size, suggested(size));
    const paths = [...files.keys()];
    for (const part of [client, /^services\/.*README\.md$/, /^data\/postgres\/compose\.yaml$/]) {
      assert.ok(
        paths.some(path => part.test(path)),
        `${size} has no ${part.source}`,
      );
    }
    /* the brief says what to start, and in which order */
    const brief = present(plan.brief?.document, 'the brief');
    assert.match(brief, /## Start it\n\n[^\n]+\n\n1\. Data › Run PostgreSQL\n/);
  }
});

test('what the builds of the code leave behind is ignored where the code is, and no item is', () => {
  const { files } = madeOf('platform', suggested('platform'));
  const ignored = present(files.get('.gitignore'), '.gitignore').split('\n');
  assert.ok(ignored.includes('/services/**/obj/'), ignored.join('\n'));
  assert.ok(ignored.includes('/web/**/node_modules/'));
  const areas = ignored.filter(line => line.startsWith('/')).map(line => line.split('/')[1]);
  assert.deepEqual([...new Set(areas)].sort(), ['services', 'web']);
});

test('a pyproject.toml with members is a solution, and one without is a project', () => {
  const { plan } = madeOf('platform', every('platform'));
  const python: string[] = [];
  const walk = (planned: typeof plan.root): void => {
    if (planned.kind === 'code-python-solution' || planned.kind === 'code-python-project') {
      const members = /^\[tool\.uv\.workspace\]/m.test(planned.document ?? '');
      assert.equal(planned.kind, members ? 'code-python-solution' : 'code-python-project', planned.name);
      python.push(planned.kind);
    }
    planned.children.forEach(walk);
  };
  walk(plan.root);
  assert.deepEqual([...new Set(python)].sort(), ['code-python-project', 'code-python-solution']);
});
