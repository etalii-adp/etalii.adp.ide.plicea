/* The .NET Package Management: the order of NuGet's versions, what is read of nuget.org's answers and of a restore, the
   changes the designer's buttons make to the file of central versions and its projects together, what the agent does
   with typed parameters, and what the checks say. nuget.org is never asked here: its answers are written below, in the
   shape it gives them. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { newCsproj } from '../../../code-net-project/0.0.1/disk/starter';
import { centralOf, packageOf, readCsproj, readPackagesProps } from '../../../../libraries/library-dotnet/0.0.1/public';
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { present } from '../../../../../core/platform/present';
import type { Finding } from '../../../../../core/platform/service/statement';
import { askAgain, enter, leave, lookIn, lookUp } from '../client/live';
import { centralised, installed, ownVersions, removed, uninstalled, versioned } from '../client/operations';
import { newEmptyFile } from '../disk/starter';
import {
  compareVersions,
  exactOf,
  frameworkSaid,
  knownOf,
  newerThan,
  newestOf,
  rangeSaid,
  type PackageBrief,
} from '../model/nuget';
import { agent } from '../service/agent/agent';
import { briefsOf, detailsOf, forgetKept, searched, type Ask } from '../service/calls/source';
import { broughtIn } from '../service/calls/local';
import { broughtSaid, detailsSaid, lookedUpSaid, searchedSaid } from '../service/calls/said';
import { calls } from '../service/calls/calls';
import { checks as checksOf } from '../service/checks/checks';
import { KNOWN, knownIn, knownWith } from '../service/calls/kept';
import { standIn } from '../../../../../../test/support/stand-in';

const PROPS = `<Project>
  <!-- kept -->
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
    <XunitVersion>2.9.2</XunitVersion>
  </PropertyGroup>
  <ItemGroup>
    <PackageVersion Include="Serilog" Version="4.0.0" />
    <PackageVersion Include="xunit" Version="$(XunitVersion)" />
    <PackageVersion Include="xunit.assert" Version="$(XunitVersion)" />
  </ItemGroup>
</Project>
`;
const versionOf = (props: string, name: string): string | undefined =>
  centralOf(readPackagesProps(props), name)?.version;
const run = (doc: string, name: string, args: Record<string, unknown>, kept?: Record<string, string>) =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args, kept ? standIn({ kept }) : undefined);

test('versions are in the order NuGet has them, and a newer one is a prerelease only where asked', () => {
  const order = ['1.0.0-alpha', '1.0.0-alpha.2', '1.0.0-alpha.10', '1.0.0-beta', '1.0.0', '1.0.0.1', '1.2', '1.10.0'];
  assert.deepEqual([...order].reverse().sort(compareVersions), order);
  assert.equal(compareVersions('1.0', '1.0.0+build'), 0);
  assert.equal(exactOf('[1.2.3]'), '1.2.3');
  assert.equal(exactOf('8.*'), undefined);
  const brief: PackageBrief = {
    id: 'A',
    versions: [{ version: '3.0.0-rc.1' }, { version: '2.1.0' }, { version: '2.0.0', vulnerable: 2 }],
  };
  assert.equal(newerThan(brief, '2.0.0', false), '2.1.0');
  assert.equal(newerThan(brief, '2.0.0', true), '3.0.0-rc.1');
  assert.equal(newerThan(brief, '3.0.0-beta', false), '3.0.0-rc.1');
  assert.equal(newerThan(brief, '2.1.0', false), undefined);
  assert.equal(newerThan(brief, '2.*', false), undefined, 'a version that floats finds its newest by itself');
  assert.equal(
    newerThan(brief, '2.0.0', true, version => version === '2.1.0'),
    '2.1.0',
  );
  assert.equal(newestOf(brief, false), '2.1.0');
  assert.equal(knownOf(brief, '[2.0.0]')?.vulnerable, 2);
  assert.equal(rangeSaid('[13.0.1, )'), '≥ 13.0.1');
  assert.equal(rangeSaid('[1.0, 2.0)'), '[1.0, 2.0)');
  assert.equal(frameworkSaid('.NETStandard2.0'), '.NETStandard 2.0');
  assert.equal(frameworkSaid('net8.0'), '.NET 8.0');
});

/* what nuget.org answers, by address, and which addresses were asked */
const asked: string[] = [];
const answering =
  (answers: Record<string, unknown>): Ask =>
  address => {
    asked.push(address);
    const found = Object.entries(answers).find(([start]) => address.startsWith(start))?.[1];
    if (found instanceof Error) {
      return Promise.reject(found);
    }
    return Promise.resolve(found === undefined ? new Response('', { status: 404 }) : Response.json(found));
  };
const INDEX = 'https://api.nuget.org/v3/registration5-gz-semver2/newtonsoft.json/index.json';
const PAGE = 'https://api.nuget.org/v3/registration5-gz-semver2/newtonsoft.json/page/2.json';
const NEWTONSOFT = {
  [INDEX]: {
    items: [
      {
        items: [
          {
            catalogEntry: {
              id: 'Newtonsoft.Json',
              version: '12.0.3',
              vulnerabilities: [{ advisoryUrl: 'https://github.com/advisories/GHSA-5crp-9r3c-p9vr', severity: '2' }],
            },
          },
          { catalogEntry: { id: 'Newtonsoft.Json', version: '12.0.4', listed: false } },
        ],
      },
      { '@id': PAGE },
    ],
  },
  [PAGE]: {
    items: [
      {
        catalogEntry: {
          id: 'Newtonsoft.Json',
          version: '13.0.3',
          authors: 'James Newton-King',
          description: 'Json.NET',
          licenseExpression: 'MIT',
          iconUrl: 'https://api.nuget.org/v3-flatcontainer/newtonsoft.json/13.0.3/icon',
          projectUrl: 'http://www.newtonsoft.com/json',
          dependencyGroups: [
            { targetFramework: '.NETStandard1.3', dependencies: [{ id: 'NETStandard.Library', range: '[1.6.1, )' }] },
            { targetFramework: 'net6.0' },
          ],
          deprecation: { reasons: ['Legacy'], alternatePackage: { id: 'System.Text.Json' } },
        },
      },
    ],
  },
};
beforeEach(() => {
  asked.length = 0;
  forgetKept();
});

test('a package is read from its registration, pages of their own included, and asked once', async () => {
  const ask = answering(NEWTONSOFT);
  const { packages, unknown } = await briefsOf(ask, ['Newtonsoft.Json', 'Company.Own']);
  assert.deepEqual(unknown, ['Company.Own']);
  assert.deepEqual(packages, [
    {
      id: 'Newtonsoft.Json',
      icon: 'https://api.nuget.org/v3-flatcontainer/newtonsoft.json/13.0.3/icon',
      versions: [
        { version: '13.0.3', deprecated: true },
        { version: '12.0.3', vulnerable: 2 },
      ],
    },
  ]);
  const count = asked.length;
  const details = present(await detailsOf(ask, 'newtonsoft.json', '13.0.3'), 'the details');
  assert.equal(asked.length, count, 'what is known is not asked again');
  assert.equal(details.projectUrl, 'https://www.newtonsoft.com/json');
  assert.match(details.deprecation ?? '', /Legacy.*Use System\.Text\.Json instead/);
  assert.deepEqual(
    details.frameworks.map(one => [one.framework, one.dependencies.length]),
    [
      ['.NETStandard1.3', 1],
      ['net6.0', 0],
    ],
  );
  await briefsOf(ask, ['Newtonsoft.Json'], true);
  assert.equal(asked.length, count + 2, 'Refresh asks again');
});

test('a search asks the second address where the first does not answer, and says why where neither does', async () => {
  const first = 'https://azuresearch-usnc.nuget.org/';
  const second = 'https://azuresearch-ussc.nuget.org/';
  const answer = {
    totalHits: 40,
    data: [{ id: 'Serilog', version: '4.3.0', authors: ['Serilog'], totalDownloads: 5 }],
  };
  const found = await searched(answering({ [first]: new Error('down'), [second]: answer }), 'serilog & co', false, 0);
  assert.equal(found.total, 40);
  assert.equal(found.packages[0]?.id, 'Serilog');
  assert.match(asked[1] ?? '', /q=serilog\+%26\+co&prerelease=false/);
  await assert.rejects(
    searched(answering({ [first]: new Error('down'), [second]: new Error('down') }), '', false, 0),
    /nuget\.org cannot be reached: down\. Check the connection/,
  );
});

test('a connection that fails for a moment is tried once more, and one that keeps failing says the reason behind it', async () => {
  let times = 0;
  const { packages } = await briefsOf(
    address => {
      times++;
      return times === 1 ? Promise.reject(new TypeError('fetch failed')) : answering(NEWTONSOFT)(address);
    },
    ['Newtonsoft.Json'],
  );
  assert.equal(packages.length, 1);
  const refused = (cause: Error): Ask => answering({ 'https://': new TypeError('fetch failed', { cause }) });
  const reason = new Error('getaddrinfo ENOTFOUND api.nuget.org');
  await assert.rejects(
    briefsOf(refused(reason), ['Polly']),
    /cannot be reached: getaddrinfo ENOTFOUND api\.nuget\.org\./,
  );
  const each = new AggregateError([new Error('connect ETIMEDOUT 192.0.2.1:443')]);
  await assert.rejects(briefsOf(refused(each), ['Polly']), /cannot be reached: connect ETIMEDOUT 192\.0\.2\.1:443\./);
});

test('what nuget.org did not answer is a problem until it answers, and none once the page is closed', async () => {
  /* all that is read of it here is its id */
  const known: unknown = { id: 'packages-file' };
  const item = known as Item;
  let isDown = true;
  let problems: readonly string[] = [];
  const host = {
    service: {
      call: (_item: Item, name: string, { ids = [] }: { ids?: readonly string[] }) =>
        isDown
          ? Promise.reject(new Error('down'))
          : Promise.resolve(
              name === 'packages' ? { packages: ids.map(id => ({ id, versions: [] })), unknown: [] } : null,
            ),
    },
    problems: {
      report: (_item: Item, found: ReadonlyArray<{ message: string }>) => {
        problems = found.map(one => one.message);
      },
    },
  } as unknown as ToolHost;
  enter(item);
  await lookUp(host, item, ['One', 'Two']);
  await lookIn(host, item, 'One', '1.0.0');
  assert.deepEqual(problems, ['down'], 'the same reason is said once');
  isDown = false;
  /* another package that is answered does not answer for those */
  await lookUp(host, item, ['Three']);
  await lookIn(host, item, 'One', '1.0.0');
  assert.deepEqual(problems, ['down']);
  await askAgain(host, item);
  assert.deepEqual(problems, [], 'they are answered');
  /* as Refresh asks */
  isDown = true;
  await lookUp(host, item, ['One', 'Two'], true);
  assert.deepEqual(problems, ['down']);
  isDown = false;
  await askAgain(host, item);
  assert.deepEqual(problems, [], 'what was known already and failed when it was asked afresh is answered');
  isDown = true;
  await lookUp(host, item, ['Gone']);
  assert.deepEqual(problems, ['down']);
  isDown = false;
  await lookUp(host, item, ['One', 'Two'], true);
  assert.deepEqual(problems, [], 'Refresh takes it away');
  isDown = true;
  await lookUp(host, item, ['One'], true);
  leave(host, item);
  assert.deepEqual(problems, [], 'the page is closed');
  await lookUp(host, item, ['Four']);
  assert.deepEqual(problems, [], 'an answer after that says nothing');
});

test('a restore says which packages others brought along, and who needs them', () => {
  const text = JSON.stringify({
    targets: {
      'net10.0': {
        'xunit/2.9.3': { type: 'package', dependencies: { 'xunit.core': '[2.9.3]' } },
        'xunit.core/2.9.3': { type: 'package' },
        'Atlas.Grid/1.0.0': { type: 'project' },
      },
    },
    project: { frameworks: { 'net10.0': { dependencies: { xunit: {} } } } },
  });
  assert.deepEqual(broughtIn(text), [{ id: 'xunit.core', version: '2.9.3', requiredBy: ['xunit'] }]);
  assert.deepEqual(broughtIn('not json'), []);
});

test('a package added to a project, and taken out, changes the file and the project together', () => {
  const texts = { props: PROPS, projects: [newCsproj('classlib'), newCsproj('console')] };
  const added = installed(texts, 1, 'Polly', '8.5.0');
  assert.equal(versionOf(added.props, 'Polly'), '8.5.0');
  assert.equal(added.projects[0], texts.projects[0]);
  const reference = present(packageOf(readCsproj(added.projects[1] ?? ''), 'polly'), 'the reference');
  assert.equal(reference.version, undefined, 'the version is said centrally alone');
  /* a second project takes the version that is there, whatever version was chosen */
  const both = installed(added, 0, 'Polly', '7.0.0');
  assert.equal(both.props, added.props);
  const out = uninstalled(both, 1, 'Polly');
  assert.equal(out.projects[1], texts.projects[1], 'taken out again, the project is byte for byte what it was');
  assert.equal(versionOf(out.props, 'Polly'), '8.5.0');
  const gone = removed(both, 'Polly');
  assert.deepEqual(gone, texts);
  /* a project that says its own versions is given one */
  const apart = newCsproj('classlib').replace(
    '<PropertyGroup>',
    '<PropertyGroup><ManagePackageVersionsCentrally>false</ManagePackageVersionsCentrally>',
  );
  const own = installed({ props: PROPS, projects: [apart] }, 0, 'Polly', '8.5.0');
  assert.equal(own.props, PROPS);
  assert.equal(packageOf(readCsproj(own.projects[0] ?? ''), 'Polly')?.version, '8.5.0');
  assert.deepEqual(ownVersions(own.projects), []);
});

test('an update of a package whose version is a property changes its family, and nothing else of the file', () => {
  const now = versioned(PROPS, 'xunit', '2.9.3');
  assert.equal(now, PROPS.replace('2.9.2', '2.9.3'));
  assert.equal(versionOf(now, 'xunit.assert'), '2.9.3');
});

test('the versions the projects say themselves move to the file, the highest where they differ', () => {
  const says = (version: string) =>
    newCsproj('classlib').replace(
      '</Project>',
      `<ItemGroup><PackageReference Include="Serilog" Version="${version}" /><PackageReference Include="Polly" Version="8.0.0" /></ItemGroup></Project>`,
    );
  const texts = { props: PROPS, projects: [says('4.3.0'), says('4.1.0')] };
  assert.equal(ownVersions(texts.projects).length, 4);
  const moved = centralised(texts);
  assert.equal(versionOf(moved.props, 'Serilog'), '4.3.0');
  assert.equal(versionOf(moved.props, 'Polly'), '8.0.0');
  assert.deepEqual(ownVersions(moved.projects), []);
  assert.ok(moved.projects.every(text => packageOf(readCsproj(text), 'Serilog')));
});

test('every function of the agent says what it does and asks for typed values', () => {
  assert.ok(agent.functions.length >= 5);
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent adds, updates and removes packages, and turns the management on and off', () => {
  const start = newEmptyFile();
  assert.match(agent.describe(start), /Central package management is on\.\nPackages: none\./);
  const added = present(run(start, 'add_package', { package: 'Serilog', version: '4.0.0' }).document, 'added');
  assert.match(agent.describe(added), /Serilog 4\.0\.0/);
  const newer = present(
    run(added, 'set_package_versions', { packages: [{ package: 'serilog', version: '4.3.0' }] }).document,
    'newer',
  );
  assert.equal(versionOf(newer, 'Serilog'), '4.3.0');
  const gone = present(run(newer, 'remove_package', { package: 'Serilog' }).document, 'gone');
  assert.equal(versionOf(gone, 'Serilog'), undefined);
  const off = present(run(gone, 'set_central_management', { managed: false }).document, 'off');
  assert.equal(readPackagesProps(off).managed, false);
  assert.throws(() => run(start, 'add_package', { package: 'no id', version: '1.0.0' }), /no id of a NuGet package/);
  assert.throws(() => run(start, 'set_package_versions', { packages: 'Serilog' }), /packages is a list/);
  assert.throws(() => run(added, 'set_package_versions', { packages: [{ package: 'Serilog', version: 'new' }] }));
});

test('the agent lists the updates the designer looked up, and says which were not', () => {
  const kept = knownWith(null, [
    {
      id: 'Serilog',
      versions: [{ version: '4.3.0' }, { version: '4.0.0', vulnerable: 3 }],
    },
  ]);
  assert.equal(knownIn(kept).serilog?.release, '4.3.0');
  const { said } = run(PROPS, 'list_updates', {}, { [KNOWN]: kept });
  assert.match(said, /Serilog 4\.0\.0: 4\.3\.0 is newer, and it has a known vulnerability of critical severity/);
  assert.match(said, /Not looked up yet: xunit, xunit\.assert/);
});

test('the checks say what is wrong in the file, and that its versions hold for nothing where nobody turned it on', async () => {
  const said = async (text: string, build?: string): Promise<string[]> =>
    (await checksOf(standIn({ text, beside: () => Promise.resolve(build) }))).map(one =>
      typeof one === 'string' ? one : (one as Finding).message,
    );
  assert.deepEqual(await said(PROPS), []);
  assert.deepEqual(await said(newEmptyFile()), []);
  assert.match((await said('<Project>'))[0] ?? '', /no well-formed XML/);
  const twice = PROPS.replace('Include="xunit"', 'Include="Serilog"');
  assert.match((await said(twice))[0] ?? '', /Serilog has its version twice, also on line/);
  const off = PROPS.replace('<ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>', '');
  assert.match((await said(off))[0] ?? '', /hold for no project/);
  const build = '<Project><ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally></Project>';
  assert.deepEqual(await said(off, build), []);
});

test('the agent is told what nuget.org and a restore say, in words', () => {
  assert.deepEqual(
    Object.entries(calls)
      .filter(([, one]) => one.agent)
      .map(([name]) => name),
    ['packages', 'details', 'search', 'brought', 'restore', 'output'],
  );
  assert.equal(
    lookedUpSaid({
      packages: [
        {
          id: 'Serilog',
          versions: [{ version: '5.0.0-dev.1' }, { version: '4.2.0' }, { version: '1.0.0', vulnerable: 2 }],
        },
      ],
      unknown: ['Nothing.Here'],
    }),
    '- Serilog: 4.2.0; prerelease 5.0.0-dev.1; known vulnerabilities in 1.0.0 (high)\nnuget.org has no package called Nothing.Here.',
  );
  assert.match(lookedUpSaid({ packages: [], unknown: [], offline: 'Only at home.' }), /^Only at home\.$/);
  assert.match(detailsSaid(null), /no such version/);
  assert.match(
    detailsSaid({
      id: 'Serilog',
      version: '4.2.0',
      authors: 'Serilog Contributors',
      description: 'Logging.',
      license: 'Apache-2.0',
      tags: [],
      frameworks: [{ framework: 'net8.0', dependencies: [{ id: 'Other', range: '>= 1.0' }] }],
      vulnerabilities: [],
    }),
    /^Serilog 4\.2\.0, by Serilog Contributors\. Licence: Apache-2\.0\.\nLogging\.\nFor net8\.0: Other >= 1\.0\.$/,
  );
  assert.equal(searchedSaid({ total: 0, packages: [] }), 'Nothing was found.');
  assert.match(
    broughtSaid([
      { path: 'a.csproj', restored: false, brought: [] },
      { path: 'b.csproj', restored: true, brought: [{ id: 'X', version: '1.0.0', requiredBy: ['Y', 'Z'] }] },
    ]),
    /^a\.csproj was not restored yet\.\nb\.csproj:\n- X 1\.0\.0, needed by Y, Z$/,
  );
});
