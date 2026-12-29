// tag: real git
/* The Git history tool: the order and the course of a history, the speed it is played at, how files are packed and
   folders laid out, what a scene does with a commit, and what the service answers of a real repository, to its page
   and to the agent. */
import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { adp, cloneOfExamples, commit, onProject, tempFolder, write } from '../../../../../../test/support/for-tools';
import {
  beginningOf,
  busyness,
  courseOf,
  DAY,
  indexAt,
  inOrder,
  sizeOf,
  minuteOf,
  speedFor,
  typeOfFile,
  type Commit,
  type Course,
  type SizedFile,
  type Touched,
} from '../format/history';
import { packed, radiusOf } from '../format/layout';
import { Scene } from '../format/scene-class';
import { saidOf, touchedIn, type Summary } from '../service/calls/calls';
import { leading, nth } from '../../../../../core/platform/present';

const START = Date.UTC(2026, 0, 1) / 1000;
const made = (at: number, author: string, files: Commit['files'], hash = String(at)): Commit => ({
  hash,
  at,
  author,
  subject: `What ${author} did`,
  files,
});

test('commits are played in the order of their moments, and one with a moment that cannot be stands beside its neighbour', () => {
  const commits = [
    { hash: 'a', at: START },
    { hash: 'late', at: START + 90 * DAY },
    { hash: 'nought', at: 0 },
    { hash: 'c', at: START + 2 * DAY },
    { hash: 'b', at: START + DAY },
    { hash: 'last', at: START + 3 * DAY },
  ];
  const order = inOrder(commits);
  assert.deepEqual(
    order.map(one => one.hash),
    ['a', 'late', 'nought', 'b', 'c', 'last'],
  );
  assert.ok(order.every(one => one.at >= START && one.at <= START + 3 * DAY));
});

test('the course of a history finds the commit a moment starts at, and says how busy its parts were', () => {
  const commits = Array.from({ length: 100 }, (_, at) => ({ hash: String(at), at: START + at * at * 3600 }));
  const course = courseOf('head', commits);
  assert.equal(course.total, 100);
  assert.equal(indexAt(course, course.first), 0);
  assert.equal(indexAt(course, course.last), 100);
  for (const at of [course.first + DAY, course.first + 40 * DAY, course.first + 300 * DAY]) {
    const from = beginningOf(course, at);
    assert.ok(from <= at);
    assert.equal(indexAt(course, at), commits.filter(one => one.at < from).length, String(at));
  }
  const bars = busyness(course, 10);
  assert.equal(Math.max(...bars), 1);
  assert.ok(nth(bars, 0) > nth(bars, 9), 'the first days were the busiest');
  /* no commit and a single one are histories as well */
  assert.equal(courseOf('', []).total, 0);
  assert.equal(indexAt(courseOf('x', [{ hash: 'x', at: START }]), START), 1);
});

test('a history plays in about two minutes, and slower where that is more than can be followed', () => {
  const course = (days: number, total: number): Course => ({
    head: 'x',
    total,
    first: START,
    last: START + days * DAY,
    starts: [0, total],
  });
  assert.equal(speedFor(course(1, 5)), 1, 'less than a day in a second is for a person to choose');
  assert.equal(speedFor(course(20, 60)), 1);
  assert.equal(speedFor(course(17 * 365, 5700)), 30);
  assert.equal(speedFor(course(11 * 365, 156_000)), 7);
});

test('a moment is read with its time in UTC', () => {
  assert.equal(minuteOf(Date.UTC(2026, 11, 24, 9, 5) / 1000), '24 Dec 2026, 09:05');
});

test('a larger file is a larger disc, and the files of a folder are packed beside each other, never over each other', () => {
  const sizes = [0, 100, 5_000, 80_000, 2_000_000];
  const radii = sizes.map(radiusOf);
  assert.deepEqual(
    [...radii].sort((a, b) => a - b),
    radii,
  );
  assert.ok(nth(radii, 0) > 0 && nth(radii, 4) > nth(radii, 1) * 3);
  const many = Array.from({ length: 120 }, (_, at) => nth(radii, at % 5)).sort((a, b) => b - a);
  const { places, room } = packed(many);
  for (let one = 0; one < many.length; one++) {
    const [x, y] = nth(places, one);
    assert.ok(Math.hypot(x, y) + nth(many, one) <= room + 0.01, `file ${one} is outside the room of its folder`);
    for (let other = one + 1; other < many.length; other++) {
      const far = Math.hypot(x - nth(places, other)[0], y - nth(places, other)[1]);
      assert.ok(far >= nth(many, one) + nth(many, other) - 0.01, `file ${one} is over file ${other}`);
    }
  }
  assert.equal(typeOfFile('src/Main.TS'), '.ts');
  assert.equal(typeOfFile('src/.gitignore'), '.gitignore');
  assert.equal(typeOfFile('Makefile'), 'Makefile');
  assert.equal(sizeOf(1500), '1.5 kB');
});

test('a commit brings who wrote it to the files it changed, which glow for a while, grow, and go when they are deleted', () => {
  const scene = new Scene();
  scene.play(
    made(START, 'Dana Lee', [
      { path: 'src/a.ts', change: 'added', size: 100 },
      { path: 'docs/deep/b.md', change: 'added', size: 100 },
    ]),
  );
  const file = scene.files.get('src/a.ts');
  assert.ok(file);
  assert.deepEqual([...scene.folders.keys()].sort(), ['', 'docs', 'docs/deep', 'src']);
  const small = file.radius;
  scene.play(made(START + 1, 'Noor Haddad', [{ path: 'src/a.ts', change: 'modified', size: 90_000 }]));
  assert.ok(file.radius > small);
  assert.equal(file.by?.name, 'Noor Haddad');
  assert.equal(scene.shown().length, 2);
  assert.equal(scene.strokes.length, 3);
  for (let frame = 0; frame < 30; frame++) {
    scene.step(0.05, true);
  }
  const noor = scene.shown().find(person => person.name === 'Noor Haddad');
  assert.ok(noor && Math.hypot(noor.x - file.x, noor.y - file.y) < 160, 'Noor is at the file');
  assert.ok(file.heat < 1);
  scene.play(made(START + 2, 'Dana Lee', [{ path: 'docs/deep/b.md', change: 'deleted', size: 0 }]));
  assert.ok(!scene.files.has('docs/deep/b.md'));
  assert.ok(!scene.folders.has('docs'), 'a folder that holds nothing any more goes as well');
  /* those who do nothing for a while leave */
  for (let frame = 0; frame < 600; frame++) {
    scene.step(0.05, true);
  }
  assert.equal(scene.shown().length, 0);
  assert.equal(file.heat, 0);
});

test('who changed a file last is what is played, and before that what is read back, the newest first', () => {
  const scene = new Scene();
  scene.hold(['a', 'b', 'c', 'd'].map(path => ({ path, size: 10 })));
  scene.play(made(START, 'Dana Lee', [{ path: 'a', change: 'modified', size: 10 }]), true);
  const newer = touchedIn([
    made(START, 'Aiko Mori', [
      { path: 'a', change: 'modified', size: 10 },
      { path: 'b', change: 'modified', size: 10 },
    ]),
    made(START, 'Noor Haddad', [
      { path: 'b', change: 'modified', size: 10 },
      { path: 'c', change: 'deleted', size: 0 },
    ]),
  ]);
  assert.equal(scene.touched(newer), true);
  assert.equal(
    scene.touched(
      touchedIn([
        made(START, 'Tomas Berg', [
          { path: 'b', change: 'added', size: 10 },
          { path: 'c', change: 'added', size: 10 },
          { path: 'd', change: 'added', size: 10 },
        ]),
      ]),
    ),
    false,
  );
  assert.deepEqual(
    [...scene.files.values()].map(file => [file.path, file.touchedBy]),
    [
      ['a', 'Dana Lee'],
      ['b', 'Noor Haddad'],
      ['c', 'Tomas Berg'],
      ['d', 'Tomas Berg'],
    ],
  );
  /* another moment is another story */
  scene.clearPeople();
  assert.equal(scene.untouched(), true);
});

test('a repository of very many folders comes to rest without shaking', () => {
  const scene = new Scene();
  const paths = Array.from({ length: 1200 }, (_, at) => `area${at % 8}/part${at % 90}/unit${at}/index.ts`);
  scene.play(
    made(
      START,
      'Dana Lee',
      paths.map(path => ({ path, change: 'added', size: 900 })),
    ),
  );
  /* they unfold for a second, and after that a folder that goes back where it came from, frame after frame, shakes */
  for (let frame = 0; frame < 60; frame++) {
    scene.step(1 / 60, true);
  }
  const folders = [...scene.folders.values()];
  let were = folders.map(({ x, y }) => ({ x, y, dx: 0, dy: 0 }));
  let [turned, frames] = [0, 0];
  for (; scene.moving && frames < 600; frames++) {
    scene.step(1 / 60, false);
    were = folders.map(({ x, y }, at) => {
      const [dx, dy] = [x - nth(were, at).x, y - nth(were, at).y];
      if (Math.hypot(dx, dy) > 1 && dx * nth(were, at).dx + dy * nth(were, at).dy < 0) {
        turned++;
      }
      return { x, y, dx, dy };
    });
  }
  assert.ok(!scene.moving, 'it comes to rest');
  assert.ok(turned / frames < folders.length / 100, `${Math.round(turned / frames)} folders turn back in each frame`);
});

test('nothing moves on for ever: a scene that is held comes to rest, everything where a number says', t => {
  /* folders are arranged for as long as may be waited for: with the clock held that is until they are still, so that a
     busy computer does not end with another arrangement, in which two folders can lie over each other */
  t.mock.timers.enable({ apis: ['Date'] });
  const scene = new Scene();
  scene.hold(Array.from({ length: 300 }, (_, at) => ({ path: `f${at % 20}/g${at % 7}/${at}.ts`, size: at * 40 })));
  for (let frame = 0; frame < 2000 && scene.moving; frame++) {
    scene.step(0.016, false);
  }
  assert.equal(scene.moving, false);
  const box = scene.all();
  assert.ok(Object.values(box).every(Number.isFinite) && box.right - box.left > 50);
  const file = scene.files.get('f0/g0/0.ts');
  assert.ok(file);
  assert.equal(scene.at(file.x, file.y, 1), file);
});

test('the service tells the history of a repository the tool was added to, and nothing of one it was not', async () => {
  const folder = await tempFolder('git-history');
  try {
    await write(folder, {
      '.adp': adp('p000000000000000000000001', 'Works', 'structure-solution', [], ['tools: [adp/code-git-history]']),
      'src/a.txt': 'one\n',
      'src/b.txt': 'two\n',
    });
    const git = commit(folder);
    await write(folder, { 'src/a.txt': 'one and more\n', 'docs/c.md': '# C\n' });
    git('rm', '--quiet', 'src/b.txt');
    git('add', '.');
    git('-c', 'user.name=Noor Haddad', 'commit', '--quiet', '-m', 'Write it down');
    const { project } = await onProject(folder, git);
    const root = project.solution.root.id;
    const course = await project.tools.call<Course>(root, 'history', {});
    assert.equal(course.total, 2);
    assert.equal(course.head, git('rev-parse', 'HEAD').trim());
    const [first, second] = leading(
      await project.tools.call<Commit[]>(root, 'historyCommits', { from: 0, count: 400 }),
      2,
    );
    assert.deepEqual(
      first.files.map(file => [file.path, file.change, file.path === '.adp' ? 0 : file.size]),
      [
        ['.adp', 'added', 0],
        ['src/a.txt', 'added', 4],
        ['src/b.txt', 'added', 4],
      ],
    );
    assert.equal(second.author, 'Noor Haddad');
    assert.equal(second.subject, 'Write it down');
    assert.deepEqual(
      [...second.files].sort((a, b) => (a.path < b.path ? -1 : 1)),
      [
        { path: 'docs/c.md', change: 'added', size: 4 },
        { path: 'src/a.txt', change: 'modified', size: 13 },
        { path: 'src/b.txt', change: 'deleted', size: 0 },
      ],
    );
    const { people, files: touched } = await project.tools.call<Touched>(root, 'historyTouched', { from: 0, count: 2 });
    assert.deepEqual(Object.fromEntries(touched.map(([path, person]) => [path, people[person]])), {
      '.adp': 'A test',
      'docs/c.md': 'Noor Haddad',
      'src/a.txt': 'Noor Haddad',
    });
    const files = await project.tools.call<SizedFile[]>(root, 'historyFiles', {});
    assert.deepEqual(files.map(file => file.path).sort(), ['.adp', 'docs/c.md', 'src/a.txt']);
    await assert.rejects(project.tools.call(root, 'historyCommits', { from: -1, count: 1 }));

    /* taken away from the project again, it answers nothing */
    await write(folder, { '.adp': adp('p000000000000000000000001', 'Works', 'structure-solution') });
    const without = await onProject(folder, git);
    await assert.rejects(without.project.tools.call(without.project.solution.root.id, 'history', {}));
  } finally {
    await rm(join(folder), { recursive: true, force: true });
  }
});

test('of a link it is the history of the repository the link leads to, and of the part of it that is linked', async () => {
  const { repository, folder, git } = await cloneOfExamples('atlas-platform');
  try {
    const { project, item } = await onProject(folder, git, repository);
    const link = await item('applications/reading-collector');
    assert.ok(link.link, 'the reading collector is a link');
    await project.solution.setTools(link, ['adp/code-git-history']);
    assert.equal((await project.tools.call<Course>(link.id, 'history', {})).total, 1);
    const files = await project.tools.call<SizedFile[]>(link.id, 'historyFiles', {});
    assert.ok(files.some(file => file.path === 'pyproject.toml'));
    assert.ok(!files.some(file => file.path.startsWith('examples/')));
  } finally {
    await rm(repository, { recursive: true, force: true });
  }
});

test('what the agent is told sums up who changed what, and says where nothing was found', () => {
  const summary: Summary = {
    total: 5000,
    read: 4000,
    from: START,
    to: START + DAY,
    contributors: [
      { name: 'Dana Lee', commits: 3 },
      { name: 'Noor Haddad', commits: 1 },
    ],
    files: [{ name: 'src/a.ts', commits: 4 }],
    largest: [{ path: 'src/b.ts', size: 2500 }],
    last: [{ name: 'Noor Haddad', files: 2 }],
    count: 2,
    latest: [{ hash: 'abc', at: START + DAY, author: 'Dana Lee', subject: 'Do it' }],
  };
  const said = saidOf(summary);
  assert.match(said, /^4 commits by 2 contributors from 1 Jan 2026 to 2 Jan 2026/);
  assert.match(said, /newest 4000 of 5000 commits/);
  assert.match(said, /last to change:\n- Noor Haddad: 2/);
  assert.match(said, /- src\/b\.ts: 2\.5 kB/);
  assert.match(said, /- abc 2 Jan 2026 Dana Lee: Do it/);
  assert.match(saidOf({ ...summary, contributors: [] }), /No commit/);
});
