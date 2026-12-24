/* nuget.org as a test's program hears it, so that a walk needs no network and always reads the same packages: loaded into
   the program before it starts (NODE_OPTIONS=--import, test/e2e/net-packages.mjs), it answers what is asked of
   nuget.org's own hosts in the shape nuget.org gives, and leaves every other address as it is. */
const entry = (id, version, more = {}) => ({
  catalogEntry: { id, version, authors: 'The authors', description: `What ${id} does.`, listed: true, ...more },
});
const needs = (id, range) => ({
  dependencyGroups: [{ targetFramework: '.NETStandard2.0', dependencies: [{ id, range }] }],
});
const PACKAGES = {
  'coverlet.collector': [entry('coverlet.collector', '6.0.4')],
  'microsoft.net.test.sdk': [
    entry('Microsoft.NET.Test.Sdk', '17.14.1'),
    entry('Microsoft.NET.Test.Sdk', '18.0.0'),
    entry('Microsoft.NET.Test.Sdk', '19.0.0-preview.1'),
  ],
  xunit: [entry('xunit', '2.9.2'), entry('xunit', '2.9.3', needs('xunit.core', '[2.9.3, )'))],
  'xunit.core': [
    entry('xunit.core', '2.9.3', {
      vulnerabilities: [{ advisoryUrl: 'https://example.test/advisory', severity: '2' }],
    }),
  ],
  'xunit.runner.visualstudio': [
    entry('xunit.runner.visualstudio', '3.1.4'),
    entry('xunit.runner.visualstudio', '3.1.5'),
  ],
  'newtonsoft.json': [entry('Newtonsoft.Json', '12.0.3'), entry('Newtonsoft.Json', '13.0.4')],
};
const FOUND = [
  { id: 'Newtonsoft.Json', version: '13.0.4', authors: ['James Newton-King'], totalDownloads: 6_400_000_000 },
];

const outside = globalThis.fetch;
globalThis.fetch = (address, init) => {
  const url = new URL(typeof address === 'string' || address instanceof URL ? address : address.url);
  if (!url.hostname.endsWith('nuget.org')) {
    return outside(address, init);
  }
  if (url.pathname === '/query') {
    const text = url.searchParams.get('q').toLowerCase();
    const data = FOUND.filter(one => one.id.toLowerCase().includes(text));
    return Promise.resolve(Response.json({ totalHits: data.length, data }));
  }
  const items = PACKAGES[/registration5-gz-semver2\/([^/]+)\//.exec(url.pathname)?.[1]];
  return Promise.resolve(items ? Response.json({ items: [{ items }] }) : new Response('', { status: 404 }));
};
