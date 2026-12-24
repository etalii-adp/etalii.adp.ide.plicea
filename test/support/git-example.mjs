/* A repository with a history that is made up, for the tests and the image of the Git History tool: the files of the
   applications among the examples, added folder after folder and revised by people who do not exist, over a year. It is
   the same each time, and git reads it in one go (git fast-import). */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

const PEOPLE = [
  'Dana Lee',
  'Noor Haddad',
  'Tomas Berg',
  'Aiko Mori',
  'Lucia Romero',
  'Samuel Osei',
  'Ines Duarte',
  'Jonas Weber',
  'Priya Nair',
];
const PARTS = [
  'field-service-app',
  'grid-loss-explorer',
  'grid-operator-console',
  'load-forecast-studio',
  'outage-dashboard',
  'reading-collector',
  'smart-meter-hub',
];
const HOUR = 3600;
const FIRST = Date.UTC(2025, 1, 3, 8) / 1000;

/* numbers that look like chance and are the same each time */
function chances(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return state / 0x80000000;
  };
}

/** Makes the repository in a folder, with an .adp of a project at its root, and says how many commits and files it has. */
export function makeHistory(folder) {
  const chance = chances(7);
  const below = count => Math.floor(chance() * count);
  const files = execFileSync('git', ['ls-files', '-z', ...PARTS], { cwd: 'examples', encoding: 'utf8' })
    .split('\0')
    .filter(file => file && !file.endsWith('.adp'));
  const folders = Map.groupBy(files, file => posix.dirname(file));
  /* the folders near the root come first, mostly */
  const order = [...folders.keys()]
    .map(path => ({ path, rank: path.split('/').length + chance() * 6 }))
    .sort((a, b) => a.rank - b.rank);
  const parts = [];
  const text = said => parts.push(Buffer.from(said));
  const data = bytes => {
    text(`data ${bytes.length}\n`);
    parts.push(bytes);
    text('\n');
  };
  let [at, commits] = [FIRST, 0];
  const held = new Map();
  const commit = (author, subject, changed) => {
    at += Math.round((1 + chance() * chance() * 90) * HOUR);
    const who = `${author} <${author.toLowerCase().replace(' ', '.')}@example.test> ${at} +0000`;
    text(`commit refs/heads/main\nauthor ${who}\ncommitter ${who}\n`);
    data(Buffer.from(subject));
    for (const file of changed) {
      text(`M 100644 inline ${file}\n`);
      data(held.get(file));
    }
    commits++;
  };
  held.set(
    '.adp',
    Buffer.from('id: 3v9k2m7q0x5b8d1f6h4j0n2p7\nname: "Grid services"\nkind: adp/structure-solution@0.0.1\n'),
  );
  commit(PEOPLE[0], 'Begin the grid services', ['.adp']);
  const owners = new Map(PARTS.map((part, index) => [part, [0, 1, 2].map(next => PEOPLE[(index * 2 + next) % 9])]));
  const there = [];
  for (const { path } of order) {
    const left = [...folders.get(path)];
    while (left.length) {
      const added = left.splice(0, 1 + below(9));
      const own = owners.get(path.split('/')[0]);
      for (const file of added) {
        held.set(file, readFileSync(posix.join('examples', file)));
      }
      there.push(...added);
      commit(chance() < 0.8 ? own[below(3)] : PEOPLE[below(9)], `Add ${posix.basename(added[0])}`, added);
      if (chance() < 0.8) {
        const near = there.slice(-120);
        const revised = [...new Set(Array.from({ length: 1 + below(4) }, () => near[below(near.length)]))];
        for (const file of revised) {
          held.set(file, Buffer.concat([held.get(file), Buffer.from('\n')]));
        }
        commit(PEOPLE[below(9)], `Revise ${posix.basename(revised[0])}`, revised);
      }
    }
  }
  mkdirSync(folder, { recursive: true });
  const git = (args, input) => execFileSync('git', args, { cwd: folder, input });
  git(['init', '--quiet', '--initial-branch=main']);
  git(['fast-import', '--quiet'], Buffer.concat(parts));
  git(['reset', '--quiet', '--hard']);
  return { commits, files: held.size };
}
