/* Makes the package Plicea loads of the code of a tool, as scripts/tool-package.mjs makes those Plicea comes with: a
   tool.json, the code of each side with what Plicea lends left out, its styles and its worker. */
import type { BuilderDocument } from '../document';
import type { Built, CodeFinding, ToolCode } from '../format/work';
import type { TypeScript } from './compiler';
import { bundled } from './emit';
import { exportedBy, linked, startsOf, WORK } from './link';
import { type Plicea, Tree, lentName } from './plicea';

const LENT = `const lentModules = {};
function lent(name) {
  if (!lentModules[name]) {
    const module = globalThis.__pliceaModules && globalThis.__pliceaModules[name];
    if (!module) throw new Error('This Plicea does not lend ' + name + ', which this version of the tool needs.');
    lentModules[name] = Object.assign({}, module, { __esModule: true });
  }
  return lentModules[name];
}`;
const NONE =
  "function lent(name) {\n  throw new Error('A worker takes nothing of Plicea, and it asked for ' + name + '.');\n}";
const SERVES = 'src/core/platform/service/tool-work-served.ts';

const needsOf = (doc: BuilderDocument): ReadonlySet<string> => new Set(doc.needs.map(one => one.tool));

/** What the sides of a tool take, and what of it cannot be had. */
export function linkFindings(ts: TypeScript, known: Plicea, code: ToolCode): CodeFinding[] {
  const tree = new Tree(known, code);
  const needs = needsOf(code.doc);
  const sides = (['client', 'service'] as const).map(side =>
    linked(ts, known, tree, side, startsOf(tree, side), needs),
  );
  const work = `${tree.folder}/${WORK}`;
  const all = [...sides, ...(tree.has(work) ? [linked(ts, known, tree, 'worker', [work], needs)] : [])];
  const seen = new Set<string>();
  return all
    .flatMap(one => one.findings)
    .filter(one => {
      const key = `${one.path}:${one.line}:${one.message}`;
      return !seen.has(key) && seen.add(key);
    });
}

function sideText(ts: TypeScript, known: Plicea, tree: Tree, side: 'client' | 'service', needs: ReadonlySet<string>) {
  const link = linked(ts, known, tree, side, startsOf(tree, side), needs);
  const paths = [...link.files.keys()];
  const from = (file: string): string => `own(${paths.indexOf(`${tree.folder}/${file}`)})`;
  const { parts, named, faces } = exportedBy(tree, side);
  const text = `${bundled(ts, tree, link, LENT)}
export const tool = { ...${from('tool.ts')}.tool${parts.map(([name, file]) => `, ${name}: ${from(file)}.${name}`).join('')} };
${named.map(([name, member, file]) => `export const ${name} = ${from(file)}.${member};`).join('\n')}
export const faces = { ${faces.map(file => `${JSON.stringify(lentName(`${tree.folder}/${file}`))}: ${from(file)}`).join(', ')} };
`;
  return { text, imports: link.imports };
}

/** The package of a tool, whose code was checked before. */
export function packaged(
  ts: TypeScript,
  known: Plicea,
  code: ToolCode,
  plicea: string,
): Required<Pick<Built, 'package'>> {
  const { doc, files } = code;
  const tree = new Tree(known, code);
  const needs = needsOf(doc);
  const client = sideText(ts, known, tree, 'client', needs);
  const service = sideText(ts, known, tree, 'service', needs);
  const styles = Object.keys(files)
    .filter(path => /^client\/[^/]+\.css$/.test(path))
    .sort((one, other) => (one < other ? -1 : 1))
    .map(path => files[path]);
  const work = `${tree.folder}/${WORK}`;
  let worker = '';
  if (tree.has(work)) {
    /* what serves the work is Plicea's own, and takes nothing but types */
    const link = linked(ts, known, tree, 'worker', [work, SERVES], needs);
    const paths = [...link.files.keys()];
    worker = `(() => {\n${bundled(ts, tree, link, NONE)}own(${paths.indexOf(SERVES)}).serveWork(own(${paths.indexOf(work)}).work);\n})();\n`;
  }
  const said = {
    tool: doc.tool,
    version: doc.version,
    plicea,
    client: 'client.js',
    service: 'service.js',
    ...(worker ? { worker: 'worker.js' } : {}),
    ...(styles.length ? { style: 'style.css' } : {}),
    ...(doc.needs.length ? { needs: doc.needs } : {}),
    runsOn: doc.runsOn,
    imports: { client: client.imports, service: service.imports },
  };
  return {
    package: {
      'tool.json': `${JSON.stringify(said, null, 2)}\n`,
      'client.js': client.text,
      'service.js': service.text,
      ...(worker ? { 'worker.js': worker } : {}),
      ...(styles.length ? { 'style.css': styles.join('\n') } : {}),
    },
  };
}
