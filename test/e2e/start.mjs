/* Starting it on a clone, in a browser on the program as a person starts it (user story 9, FR-045, SC-011):
   node test/e2e/start.mjs [name]. The program is started on a folder, as "npm run service -- <folder>" starts it:
   it says the project it opens, and whoever makes the first account on the address it opens the browser on has that
   project open in the IDE. A repository that holds no project lists the projects, and "New Project" makes one in a
   new folder of it. Every password is made for this run and typed only into the program on this computer. */
import '../git-settings.mjs';
import { existsSync } from 'node:fs';
import { mkdir, readFile, symlink, utimes, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { copyOwn } from '../../scripts/own-files.mjs';
import { kindOf, row } from './page.mjs';
import {
  assert,
  cloneOfExample,
  committed,
  createAccount,
  equal,
  makeClone,
  newHome,
  newPage,
  newPassword,
  onPage,
  projectNames,
  ready,
  runner,
  signIn,
  startProgram,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const dana = { name: 'Dana Lee', email: 'dana@example.test', password: newPassword() };
const lee = { name: 'Lee Park', email: 'lee@example.test', password: newPassword() };
/* the line the program says of the project it opens, and none where it lists the projects */
const projectLine = program => /^ {2}Project {5}(.*)$/m.exec(program.output())?.[1] ?? '';
/* a browser that knows nothing of the program, on the address the program opens it on */
const arrive = async (context, errors, program) => {
  const page = await newPage(context, errors);
  await page.goto(`${program.url}login/#code=${program.startCode}`);
  await onPage(page, 'login');
  return page;
};
/* the IDE with a project open: its root is the first row of the Explorer, and nothing is said to have gone wrong */
const opened = async (page, name) => {
  await onPage(page, 'ide');
  await row(page, name).waitFor();
  equal(await page.locator('#tree .row .nm').first().textContent(), name, 'the project that is open');
  equal(await page.locator('.toast').allTextContents(), [], 'what the page says went wrong');
};
const signOut = async page => {
  await page.locator('#menus [data-m="File"]').click();
  await page.locator('body > .menu > .mi', { hasText: 'Sign Out' }).click();
  await onPage(page, 'login');
};
const listed = async (page, names) => {
  await page.waitForFunction(count => document.querySelectorAll('#pj-list .pj-row').length === count, names.length);
  equal(await projectNames(page), names, 'the list of projects');
};

await test('started on a folder that holds a project, the program says which, and whoever makes the first account on the address it opens has that project open in the IDE', async ({
  another,
  errors,
}) => {
  const home = await newHome();
  const clone = await cloneOfExample(home, 'atlas-platform');
  const began = Date.now();
  const program = await startProgram({ home, args: [clone.folder] });
  try {
    equal(projectLine(program), `${clone.folder} · main`, 'the project the program says it opens');
    /* the first account: the start code is in its field from the address, and the project opens without a step more */
    const page = await arrive(await another(), errors, program);
    await createAccount(page, dana);
    await opened(page, 'Atlas Platform');
    await page.locator('#doc .card').first().waitFor();
    const took = Date.now() - began;
    assert(took < 5 * 60 * 1000, `From the start to the open project took ${took} ms.`);

    /* it is the first of that person's projects, and signing in again leads to it */
    await signOut(page);
    await signIn(page, dana);
    await opened(page, 'Atlas Platform');
    await page.goto(program.url + 'projects/');
    await onPage(page, 'projects');
    await listed(page, ['Atlas Platform']);
    assert(
      (await page.locator('.pj-row').first().textContent()).includes(clone.folder),
      'The row does not say where the project is.',
    );

    /* somebody else who makes an account on that program has it open as well */
    const other = await arrive(await another(), errors, program);
    await createAccount(other, lee);
    await opened(other, 'Atlas Platform');

    /* a project somebody took off their list stays off it: signing in leads to the list, and for nobody else */
    await page.locator('.pj-row', { hasText: 'Atlas Platform' }).click({ button: 'right' });
    await page.locator('body > .menu > .mi', { hasText: 'Remove from List' }).click();
    await listed(page, []);
    await page.click('#pj-me');
    await onPage(page, 'login');
    const visited = [];
    page.on('framenavigated', frame => visited.push(new URL(frame.url()).pathname));
    await signIn(page, dana);
    await onPage(page, 'projects');
    await listed(page, []);
    equal(
      visited.filter(path => path.startsWith('/ide/')),
      [],
      'the pages on the way to the list for who took the project off it',
    );
    await signOut(other);
    await signIn(other, lee);
    await opened(other, 'Atlas Platform');
  } finally {
    await program.stop();
  }
});

await test('started after what it is built from changed, as after a pull, "npm run service" builds the pages and the program anew with what the build generates, and the sign-in page offers an account and a new password', async ({
  another,
  errors,
}) => {
  const home = await newHome();
  const clone = await cloneOfExample(home, 'atlas-platform');
  /* the concept as a clone has it, with the packages of this one */
  const copy = join(home, 'hosted');
  await copyOwn('.', copy);
  await symlink(resolve('node_modules'), join(copy, 'node_modules'), 'junction');
  /* What an earlier state of the clone left, and git does not keep: example data that is not of these sources, and
     a program that was built before the sources were written. */
  const data = join(copy, 'src/core/service/example/gen/parts.ts');
  const built = join(copy, 'dist/workspace/adp-workspace.mjs');
  for (const file of [data, built]) {
    await mkdir(dirname(file), { recursive: true });
  }
  await writeFile(data, "export const parts = { left: 'by an earlier state' } as never;\n");
  await writeFile(built, "console.log('The program of an earlier state.');\n");
  const earlier = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await utimes(built, earlier, earlier);
  /* the packages are this one's, installed after its package-lock.json: a copy is newer than they are, and would
     have npm ci run through the link, emptying this one's node_modules */
  await utimes(join(copy, 'package-lock.json'), earlier, earlier);

  const program = await startProgram({
    home,
    args: [clone.folder],
    run: join(copy, 'src/service/run.mjs'),
    /* a whole build: up to three minutes on GitHub's runners as a rule, and twice it was not done after five */
    within: 10 * 60 * 1000,
  });
  try {
    assert(
      /Building the pages and the program\. \S+ changed since they were built\./.test(program.output()),
      'The start does not say that it builds, and why: ' + program.output().slice(0, 400),
    );
    assert(
      !(await readFile(data, 'utf8')).includes('by an earlier state'),
      'The build left the example data of an earlier state.',
    );
    equal(projectLine(program), `${clone.folder} · main`, 'the project the program says it opens');
    /* the pages work: an account is made, the project opens, and the sign-in page has what leads to an account and
       to a new password */
    const page = await arrive(await another(), errors, program);
    await createAccount(page, dana);
    await opened(page, 'Atlas Platform');
    await signOut(page);
    for (const offered of ['Create your account', 'Forgot your password?']) {
      await page.locator('#loginForm button', { hasText: offered }).waitFor();
    }

    /* started again with nothing changed, it starts what is built */
    await program.stop();
    const again = await startProgram({
      home,
      args: [clone.folder],
      run: join(copy, 'src/service/run.mjs'),
    });
    try {
      assert(!again.output().includes('Building'), 'It built again with nothing changed: ' + again.output());
    } finally {
      await again.stop();
    }
  } finally {
    await program.stop();
  }
});

await test('a root folder that is named is the project that opens; one that holds no project is said, and the projects are listed', async ({
  another,
  errors,
}) => {
  const home = await newHome();
  const clone = await makeClone(home);
  let program = await startProgram({ home, args: [clone.folder, '--root', 'examples/charging'] });
  try {
    equal(projectLine(program), `${clone.folder} · examples/charging · main`, 'the project the program says it opens');
    const page = await arrive(await another(), errors, program);
    await createAccount(page, dana);
    await opened(page, 'Charging Plan');
    /* a page that is still open asks a program that is gone for the parts it loads as it needs them */
    await page.close();
    await program.stop();

    /* started again on a folder of it, without a root: the folder itself is the project */
    program = await startProgram({ home, args: [clone.folder] });
    equal(projectLine(program), `${clone.folder} · main`, 'the project of the folder itself');
    const again = await arrive(await another(), errors, program);
    await signIn(again, dana);
    await opened(again, 'Web Shop');
    await again.goto(program.url + 'projects/');
    await onPage(again, 'projects');
    await listed(again, ['Web Shop', 'Charging Plan']);
    await again.close();
    await program.stop();

    /* a root folder that holds no project */
    program = await startProgram({ home, args: [clone.folder, '--root', 'examples'] });
    equal(projectLine(program), '', 'the project of a root folder that holds none');
    assert(
      program.output().includes(`${join(clone.folder, 'examples')} holds no project: it has no .adp file.`),
      `The program does not say that the root folder holds no project: ${program.output()}`,
    );
    const listing = await arrive(await another(), errors, program);
    await signIn(listing, dana);
    await onPage(listing, 'projects');
    await listed(listing, ['Web Shop', 'Charging Plan']);
  } finally {
    await program.stop();
  }
});

await test('started on a repository that holds no project the projects are listed; "New Project" makes one in a new folder of it, and the program opens that one the next time', async ({
  another,
  errors,
}) => {
  const home = await newHome();
  const own = join(home, 'harbour');
  await mkdir(join(own, 'src'), { recursive: true });
  await writeFile(join(own, 'README.md'), '# Harbour\n');
  await writeFile(join(own, 'src', 'main.txt'), 'What the repository is for.\n');
  const git = committed(own);
  let program = await startProgram({ home, args: [own] });
  try {
    equal(projectLine(program), '', 'the project of a repository that holds none');
    const page = await arrive(await another(), errors, program);
    await createAccount(page, dana);
    await onPage(page, 'projects');
    await listed(page, []);

    /* the wizard, with what is usual, into a folder of the repository that is not there yet */
    await page.locator('#pj-new').click();
    await page.waitForURL(/\/wizard\//);
    await ready(page);
    await (await kindOf(page, 'console')).click();
    while ((await page.locator('.wz-step.on').evaluate(step => step.lastChild.textContent)) !== 'Name and location') {
      await page.locator('.wz [data-next]').click();
    }
    await page.locator('#wz-name').fill('Harbour Design');
    await page.locator('#wz-path').fill(join(own, 'design'));
    await page.locator('.wz [data-next]').click();
    /* where its repository goes: Not now (spec 106) */
    await page.locator('.wz [data-next]').click();
    await opened(page, 'Harbour Design');
    /* it is of the repository it was made in, as that person's first change there */
    assert(existsSync(join(own, 'design', '.adp')), 'The project is not in the folder that was named.');
    assert(!existsSync(join(own, 'design', '.git')), 'The new project is a repository of its own in the repository.');
    equal(git('status', '--porcelain').trim(), '?? design/', 'what git says changed in the repository');
    await page.locator('#w-branch', { hasText: 'main' }).waitFor();
    /* as above: the page still loads parts as it needs them */
    await page.close();
    await program.stop();

    /* the one folder below that holds a project is what the program opens from now on */
    program = await startProgram({ home, args: [own] });
    equal(projectLine(program), `${own} · design · main`, 'the project of the one folder below');
    const again = await arrive(await another(), errors, program);
    await signIn(again, dana);
    await opened(again, 'Harbour Design');
    await again.close();
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of starting it on a clone'));
