/* The open-source software Plicea is made of, as the page dist/pages/docs/open-source/ lists it: every third-party package, with
   its website, its license (linked to its own text), its version and what it is. Nothing of it is written by hand but
   what no package manager knows of (open-source.vendored.json): the list follows from what the build bundled, from
   what the desktop app installs, and from what Plicea is built and tested with, so it is current with every build.

   - In Plicea: each package a page, the online version's worker or the program has code of, as esbuild's metafiles say.
   - In the desktop app: Electron and what the app installs beside it, as src/desktop/package-lock.json says. Those are
     not in node_modules/ when the pages are built, so their own files are taken from their packages on the npm
     registry (npm pack), once per version, into node_modules/.cache/plicea-open-source/.
   - Used to build and test Plicea: the packages package.json and src/desktop/package.json name for that, but not their
     own dependencies. */
import { existsSync } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { readText, writeText } from './files.mjs';
import { textOrder } from './order.mjs';
import { runProgram } from './programs.mjs';

/* the folder of the package a file bundled from node_modules/ belongs to, or nothing for a file of Plicea's own */
export const packageFolderOf = file => {
  /* a package inside another's node_modules/ is the innermost one */
  const found = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file.replaceAll('\\', '/'));
  return found ? found[1] : null;
};

/* the folders of the packages the outputs of esbuild's metafiles have code of; outputs that are not kept are left out */
export const bundledFolders = (metafiles, kept = () => true) => {
  const folders = new Set();
  for (const metafile of metafiles) {
    for (const [output, { inputs }] of Object.entries(metafile.outputs)) {
      if (output.endsWith('.map') || !kept(output)) {
        continue;
      }
      for (const [input, { bytesInOutput }] of Object.entries(inputs)) {
        const folder = bytesInOutput > 0 ? packageFolderOf(input) : null;
        if (folder) {
          folders.add(folder);
        }
      }
    }
  }
  return [...folders];
};

/* the license a package.json states, as an SPDX expression */
export const licenseOf = manifest => {
  const { license, licenses } = manifest;
  if (typeof license === 'string') {
    return license;
  }
  if (license && typeof license === 'object' && license.type) {
    return license.type;
  }
  if (Array.isArray(licenses) && licenses.length) {
    return licenses.map(one => (typeof one === 'string' ? one : one.type)).join(' OR ');
  }
  return 'Unknown';
};

/* a page at an https address: one of a code host at http is asked for at https, which each of them answers; any other
   http address is left out, since plicea.net links only to https addresses */
const secure = url =>
  typeof url !== 'string'
    ? ''
    : url.startsWith('https://')
      ? url
      : /^http:\/\/(www\.)?(github\.com|gitlab\.com|bitbucket\.org|npmjs\.com)\//.test(url)
        ? url.replace(/^http:/, 'https:')
        : '';

/* a repository as a page a browser opens: git+https://github.com/a/b.git and github:a/b are https://github.com/a/b */
export const repositoryPage = repository => {
  const url = typeof repository === 'string' ? repository : repository?.url;
  if (!url) {
    return '';
  }
  const short = /^(github|gitlab|bitbucket):([^/]+\/[^/]+)$/.exec(url) ?? /^()([\w.-]+\/[\w.-]+)$/.exec(url);
  if (short) {
    return `https://${short[1] === 'gitlab' ? 'gitlab.com' : short[1] === 'bitbucket' ? 'bitbucket.org' : 'github.com'}/${short[2]}`;
  }
  const page = url
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^ssh:\/\/git@/, 'https://')
    .replace(/^git@([^:]+):/, 'https://$1/')
    .replace(/\.git$/, '')
    .replace(/#.*/, '');
  /* a package in a folder of a larger repository says so */
  const folder = typeof repository === 'object' && repository.directory ? repository.directory : '';
  const shown = secure(page);
  return shown && folder && shown.includes('github.com') ? `${shown}/tree/HEAD/${folder}` : shown;
};

/* the page of a package: its homepage, else its repository, else its page on the npm registry, each at https */
export const websiteOf = manifest =>
  secure(manifest.homepage) || repositoryPage(manifest.repository) || `https://www.npmjs.com/package/${manifest.name}`;

/* the file of a package's own license text, where it has one */
const LICENSE_FILE = /^(licen[cs]e|copying|unlicense)(\.[\w-]+)?$/i;
const licenseFileOf = async folder => {
  const names = (await readdir(folder)).filter(name => LICENSE_FILE.test(name)).sort(textOrder);
  return names.length ? join(folder, names[0]) : null;
};

/* what is listed of a package in the folder given */
export const packageIn = async named => {
  /* esbuild names a package from the folder of the build, with .. where node_modules is a link to another folder */
  const folder = resolve(named);
  const manifest = JSON.parse(await readText(join(folder, 'package.json')));
  const file = await licenseFileOf(folder);
  const text = file ? await readText(file) : '';
  const stated = licenseOf(manifest);
  return {
    name: manifest.name,
    version: manifest.version,
    description: (manifest.description ?? '').trim(),
    website: websiteOf(manifest),
    /* a package that only points to its license text is under the one that text begins with */
    license: /^SEE LICEN[CS]E/i.test(stated) && /^\s*MIT License\b/.test(text) ? 'MIT' : stated,
    text,
  };
};

/* the packages of a lock file that an installed app carries: what is not only for development, and those named */
export const shippedOfLock = (lock, also = []) =>
  Object.entries(lock.packages ?? {})
    .filter(([path, entry]) => path && (!entry.dev || also.includes(path.replace(/^.*node_modules\//, ''))))
    .map(([path, entry]) => ({
      name: entry.name ?? path.replace(/^.*node_modules\//, ''),
      version: entry.version,
      license: entry.license ?? 'Unknown',
    }));

/* A package of the npm registry, unpacked into the cache: npm pack fetches its tarball, which holds its package.json and
   license. What cannot be fetched, as on a computer without a network, is listed with what the lock file says of it. */
const fetched = async (cache, { name, version, license }) => {
  const into = resolve(cache, `${name.replace('/', '__')}@${version}`);
  const folder = join(into, 'package');
  if (!existsSync(join(folder, 'package.json'))) {
    await mkdir(into, { recursive: true });
    const packed = runProgram('npm', ['pack', `${name}@${version}`, '--json', '--pack-destination', '.'], {
      cwd: into,
      encoding: 'utf8',
    });
    let tarball = null;
    try {
      tarball = packed.status === 0 ? JSON.parse(packed.stdout)[0]?.filename : null;
    } catch {
      tarball = null;
    }
    const unpacked = tarball && runProgram('tar', ['-xzf', tarball], { cwd: into, encoding: 'utf8' });
    if (!unpacked || unpacked.status !== 0 || !existsSync(join(folder, 'package.json'))) {
      console.warn(`open-source: could not fetch ${name}@${version}; it is listed without its description`);
      return {
        name,
        version,
        description: '',
        website: `https://www.npmjs.com/package/${name}`,
        license,
        text: '',
      };
    }
  }
  return packageIn(folder);
};

/* the packages package.json names for building and testing, as they are installed */
const toolsOf = async (manifest, installed) =>
  Promise.all(Object.keys(manifest.devDependencies ?? {}).map(name => installed(name)));

const byName = (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version, 'en', { numeric: true });
const once = list => [...new Map(list.map(one => [`${one.name}@${one.version}`, one])).values()].sort(byName);

/* Every list of the page: the packages of each part, each once and by name. bundled are the folders of the packages
   in Plicea's code; root is the repository's folder. */
export async function openSource(bundled, root = '.') {
  const cache = join(root, 'node_modules', '.cache', 'plicea-open-source');
  const inPlicea = once(await Promise.all(bundled.map(folder => packageIn(folder))));
  const read = file => readText(join(root, file)).then(JSON.parse);
  const desktop = await read('src/desktop/package.json');
  const lock = await read('src/desktop/package-lock.json');
  /* Electron is how the app is made, and the app carries it: it is the app's runtime, though npm counts it as a tool */
  const carried = ['electron'];
  const inApp = once(await Promise.all(shippedOfLock(lock, carried).map(one => fetched(cache, one))));
  const own = await read('package.json');
  const shipped = new Set([...inPlicea, ...inApp].map(one => one.name));
  const locked = name => ({ name, version: lock.packages[`node_modules/${name}`].version, license: 'Unknown' });
  const tools = once(
    [
      ...(await toolsOf(own, name => packageIn(join(root, 'node_modules', name)))),
      ...(await Promise.all(
        Object.keys(desktop.devDependencies ?? {})
          .filter(name => !carried.includes(name))
          .map(name => fetched(cache, locked(name))),
      )),
    ].filter(one => !shipped.has(one.name)),
  );
  return { inPlicea, inApp, tools };
}

const escaped = text =>
  String(text).replace(/[&<>"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]);

/* the file a package's license text is kept in on the page, under licenses/ */
export const textFileOf = one =>
  `${one.name.replace('/', '__').replace(/[^\w.@-]+/g, '-')}${one.version ? `@${one.version}` : ''}.txt`;

/* where a license that a package keeps no text of is read: the SPDX page of a single identifier, and the package's own
   website for more than one */
const licensePage = one =>
  one.textUrl ||
  (/^[\w.+-]+$/.test(one.license) && one.license !== 'Unknown'
    ? `https://spdx.org/licenses/${one.license.replace(/\+$/, '')}.html`
    : one.website);

const row = one => {
  const text = one.text ? `licenses/${textFileOf(one)}` : licensePage(one);
  return `<tr>
<td><a href="${escaped(one.website)}">${escaped(one.name)}</a></td>
<td class="v">${escaped(one.version ?? '')}</td>
<td><a href="${escaped(text)}">${escaped(one.license.replace(/^\((.*)\)$/, '$1'))}</a></td>
<td>${escaped(one.description || '')}</td>
</tr>`;
};
const table = (id, title, about, list) => `<section id="${id}">
<h2>${escaped(title)} <span class="count">${list.length}</span></h2>
<p>${about}</p>
<table>
<colgroup><col class="c-package"><col class="c-version"><col class="c-license"><col class="c-description"></colgroup>
<thead><tr><th>Package</th><th>Version</th><th>License</th><th>Description</th></tr></thead>
<tbody>
${list.map(row).join('\n')}
</tbody>
</table>
</section>`;

/* The page and the license texts, written into out/docs/open-source/. version is Plicea's own; vendored is what Plicea
   carries or loads that no package manager lists (open-source.vendored.json). */
export async function writeOpenSource(out, lists, version, vendored) {
  const folder = join(out, 'docs', 'open-source');
  await mkdir(join(folder, 'licenses'), { recursive: true });
  const all = [...lists.inPlicea, ...lists.inApp, ...lists.tools, ...vendored];
  for (const one of all) {
    if (one.text) {
      await writeText(join(folder, 'licenses', textFileOf(one)), one.text);
    }
  }
  const page = `<!doctype html>
<html lang="en" data-page="open-source">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Open-source software · Plicea</title>
<meta name="description" content="The open-source software Plicea ${escaped(version)} is built on: every package, with its version, its license and a link to its website.">
<script src="../../common/boot.js"></script>
<link rel="stylesheet" href="../../common/css/tokens.css">
<link rel="stylesheet" href="open-source.css">
</head>
<body>
<header class="top"><a class="brand" href="../../">Plicea</a><a href="https://plicea.net/docs/">Documentation</a></header>
<main>
<h1>Open-source software</h1>
<p class="lead">Plicea ${escaped(version)} is built on the open-source software below. Each package links to its website, and each license to its own text. The build writes these lists from what Plicea is made of, so they always match this version.</p>
<nav class="parts"><a href="#in-plicea">In Plicea</a><a href="#in-the-app">In the desktop app</a><a href="#vendored">Marks and fonts</a><a href="#tools">Used to build and test</a></nav>
${table('in-plicea', 'In Plicea', 'Code of these packages is part of the pages, of the online version and of the program that serves a workspace.', lists.inPlicea)}
${table('in-the-app', 'In the desktop app', 'The desktop app is Plicea’s program in a window of Electron, which brings Chromium and Node.js; the notices of Chromium’s own parts come with the app, in its file LICENSES.chromium.html.', lists.inApp)}
${table('vendored', 'Marks and fonts', 'What Plicea draws or loads that is not a package: marks of other services, and the fonts its pages keep and serve themselves.', vendored)}
${table('tools', 'Used to build and test', 'These packages build and test Plicea and are not part of what it delivers; the packages they use in turn are not listed.', lists.tools)}
<p class="own">Plicea itself is licensed under the <a href="https://github.com/etalii-adp/etalii.adp.ide.plicea/blob/develop/LICENSE">Apache License 2.0</a>. Copyright © 2026 Peter Vrenken.</p>
</main>
</body>
</html>
`;
  await writeText(join(folder, 'index.html'), page);
  return all.length;
}
