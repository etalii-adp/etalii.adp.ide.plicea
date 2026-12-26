/* The warning of a repository that goes nowhere (etalii.adp spec 106, T009; FR-010 to FR-012, SC-002): while the
   project's repository has no remote the status bar says so in every view; a remote added in a terminal takes the
   warning away within two seconds, removing the last one brings it back, and pressing it sets a remote up. */
import { kindOf } from './page.mjs';
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import {
  assert,
  cloneOfExample,
  createAccount,
  equal,
  inIde,
  menuEntry,
  newPage,
  newPassword,
  onPage,
  open,
  ready,
  runner,
  startProgram,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long the warning follows what git says (SC-002) */
const SOON = 2000;
const WARNING = 'No remote: commits stay on this computer';

/* what the warning of the status bar says, or nothing where it shows none */
const warning = async page => {
  const shown = page.locator('#st-remote');
  /* it may go between the two questions */
  return (await shown.count()) ? ((await shown.textContent({ timeout: 200 }).catch(() => '')) ?? '').trim() : '';
};
async function warns(page, expected, what, within = SOON) {
  const until = Date.now() + within;
  for (;;) {
    const now = await warning(page);
    if (now === expected) {
      return;
    }
    if (Date.now() > until) {
      equal(now, expected, `${what}, within ${within} ms`);
    }
    await new Promise(next => setTimeout(next, 25));
  }
}

await test('the status bar warns while the repository has no remote, follows a terminal, and sets a remote up when pressed', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform', { alone: true });
    equal(clone.git('remote').trim(), '', 'the remotes of a new clone of the example');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await warns(page, WARNING, 'the warning of a repository with no remote', 15000);

    /* it stays in every view: another tool window, and the Git one */
    for (const tool of ['git', 'problems']) {
      await page.locator(`#status [data-tw="${tool}"]`).click();
      await warns(page, WARNING, `the warning with the ${tool} tool window open`);
    }

    /* a terminal adds a remote, and removes it again */
    clone.git('remote', 'add', 'origin', 'https://example.org/atlas.git');
    await warns(page, '', 'the warning after a terminal added a remote');
    clone.git('remote', 'remove', 'origin');
    await warns(page, WARNING, 'the warning after a terminal removed the last remote');

    /* pressed, it opens Manage Remotes with the set-up of a remote open, origin to start with */
    await page.locator('#st-remote').click();
    equal(await page.locator('.dlg #rm-n').inputValue(), 'origin', 'the name the set-up starts with');
    await page.locator('.dlg [data-host="other"]').click();
    await page.locator('.dlg #wz-remote').fill('https://example.org/atlas-platform.git');
    await page.locator('.dlg #rm-ok').click();
    await page.locator('.dlg [data-remote="origin"]').waitFor();
    await warns(page, '', 'the warning after a remote was set up from it');
    equal(
      clone.git('remote', '-v').trim().split('\n')[0],
      'origin\thttps://example.org/atlas-platform.git (fetch)',
      'what git in a terminal says of the remote that was set up',
    );
    await page.locator('.dlg .btn.pri', { hasText: 'Close' }).click();

    /* an address with a password in it is refused, and nothing is added */
    clone.git('remote', 'remove', 'origin');
    await warns(page, WARNING, 'the warning once the remote is gone again');
    await page.locator('#st-remote').click();
    await page.locator('.dlg [data-host="other"]').click();
    await page.locator('.dlg #wz-remote').fill('https://dana:secret@example.org/atlas-platform.git');
    await page.locator('.dlg #wz-remote').press('Enter');
    /* git is never asked: the address is refused in words, and the dialog stays */
    await page.locator('.dlg #wz-rerr', { hasText: 'password or a token' }).waitFor();
    equal(clone.git('remote').trim(), '', 'the remotes after an address with a password in it');
    await warns(page, WARNING, 'the warning after a refused address');
  } finally {
    await program.stop();
  }
});

await test('a linked repository that goes nowhere is warned of too, and Manage Remotes shows each repository', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    /* the parts the example's outage map is linked to, in a repository of this computer that goes nowhere */
    const parts = join(program.home, 'parts');
    await cp(join('examples', 'components', 'outage-map'), join(parts, 'examples', 'components', 'outage-map'), {
      recursive: true,
    });
    const inParts = (...args) => execFileSync('git', args, { cwd: parts, encoding: 'utf8' });
    inParts('init', '-q', '-b', 'develop');
    inParts('add', '.');
    inParts('-c', 'user.name=Dana', '-c', 'user.email=dana@example.test', 'commit', '-q', '-m', 'Parts');
    const clone = await cloneOfExample(program.home, 'atlas-platform', { alone: true });
    const link = join(clone.folder, 'components', 'outage-map', '.adp');
    await writeFile(
      link,
      (await readFile(link, 'utf8')).replace('repository: "."', `repository: "${parts}"\n  ref: develop`),
    );
    clone.git('commit', '-q', '-am', 'The outage map from the parts');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await warns(
      page,
      '2 repositories have no remote: their commits stay on this computer',
      'the warning of a project and a linked repository that go nowhere',
      15000,
    );

    /* the project's own goes somewhere: the linked one is still warned of, by its name */
    clone.git('remote', 'add', 'origin', 'https://example.org/atlas.git');
    await warns(
      page,
      'No remote for Live outage map: its commits stay on this computer',
      'the warning of the linked one',
    );

    /* pressed, Manage Remotes shows that repository, which is read here and not changed */
    await page.locator('#st-remote').click();
    await page.locator('.dlg #rm-linked').waitFor();
    assert(
      (await page.locator('.dlg [data-root].on').innerText()).includes('Live outage map'),
      'the repository Manage Remotes shows first',
    );
    assert((await page.locator('.dlg #rm-linked').innerText()).includes(parts), 'where the linked repository is');
    equal(await page.locator('.dlg #rm-add').isVisible(), false, 'Add Remote of a linked repository');
    /* the project's own is beside it, with its remote */
    await page.locator('.dlg [data-root=""]').click();
    await page.locator('.dlg [data-remote="origin"]').waitFor();
    await page.locator('.dlg .btn.pri', { hasText: 'Close' }).click();
  } finally {
    await program.stop();
  }
});

/* what git in a terminal says of the remotes of a folder */
const remotesOf = folder => execFileSync('git', ['remote', '-v'], { cwd: folder, encoding: 'utf8' }).trim();

await test('the wizard asks where the repository goes: a hosting service, another address or not now, each as git then says', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const page = await newPage(await another(), errors);
    await open(page, program, 'login/');
    await onPage(page, 'login');
    await createAccount(page, {
      name: 'Dana Lee',
      email: 'dana@example.test',
      password: newPassword(),
      code: program.startCode,
    });
    await onPage(page, 'projects');
    /* makes a project, with what was chosen at the last step, and says where it is; starts is where the last step
       says its repository goes before anything is chosen: where the last project went (spec 125, FR-018) */
    const make = async (name, choose, starts = 'none') => {
      await open(page, program, 'wizard/');
      await ready(page);
      await (await kindOf(page, 'console')).click();
      while ((await page.locator('.wz-step.on').evaluate(step => step.lastChild.textContent)) !== 'Name and location') {
        await page.locator('.wz [data-next]').click();
      }
      await page.locator('#wz-name').fill(name);
      const folder = join(program.home, name.toLowerCase().replace(/ /g, '-'));
      await page.locator('#wz-path').fill(folder);
      await page.locator('.wz [data-next]').click();
      equal(await page.locator('.rs-host.on').getAttribute('data-host'), starts, 'what the last step starts with');
      await choose();
      equal(await page.locator('.wz [data-next]').innerText(), 'Create Project', 'what the last step offers');
      await page.locator('.wz [data-next]').click();
      await onPage(page, 'ide');
      return folder;
    };

    /* GitHub: the owner, and the repository named after the project; the address and the page for a new one follow */
    const github = await make('Harbour Logistics', async () => {
      await page.locator('[data-host="github"]').click();
      await page.locator('#wz-f-owner').fill('dana-lee');
      equal(await page.locator('#wz-f-name').inputValue(), 'Harbour-Logistics', 'the name the repository gets');
      equal(
        await page.locator('#wz-remote').inputValue(),
        'https://github.com/dana-lee/Harbour-Logistics.git',
        'the address the set-up shows',
      );
      equal(
        await page.locator('[data-new-repository]').getAttribute('href'),
        'https://github.com/new?name=Harbour-Logistics&owner=dana-lee',
        "the link to GitHub's page for a new repository",
      );
      equal(await page.locator('[data-new-repository]').getAttribute('target'), '_blank', 'where that page opens');
    });
    equal(
      remotesOf(github),
      'origin\thttps://github.com/dana-lee/Harbour-Logistics.git (fetch)\norigin\thttps://github.com/dana-lee/Harbour-Logistics.git (push)',
      'the remote of the project made for GitHub',
    );
    await warns(page, '', 'the warning of a project whose repository goes somewhere');

    /* Azure DevOps names the repository on its page by hand; the address can be changed before it is written. The step
       starts with GitHub and its owner, where the project before this one went. */
    const azure = await make(
      'Tide Tables',
      async () => {
        equal(await page.locator('#wz-f-owner').inputValue(), 'dana-lee', 'the owner the last project had');
        equal(
          await page.locator('#wz-remote').inputValue(),
          'https://github.com/dana-lee/Tide-Tables.git',
          'the address the next project starts with',
        );
        await page.locator('[data-host="azure"]').click();
        await page.locator('#wz-f-organization').fill('contoso');
        await page.locator('#wz-f-project').fill('Harbour');
        assert(
          /and name it Tide-Tables/.test(await page.locator('.rs-new').innerText()),
          'the name to type at Azure DevOps',
        );
        /* a field that is missing is said, and nothing is made */
        await page.locator('#wz-f-project').fill('');
        await page.locator('.wz [data-next]').click();
        equal(await page.locator('#wz-rerr').innerText(), 'Fill in the project of the address.', 'a field left out');
        await page.locator('#wz-remote').fill('https://dev.azure.com/contoso/Harbour/_git/tides');
      },
      'github',
    );
    equal(
      remotesOf(azure).split('\n')[0],
      'origin\thttps://dev.azure.com/contoso/Harbour/_git/tides (fetch)',
      'the remote that was typed',
    );

    /* another address, refused with a password in it */
    const other = await make('Slow Boat', async () => {
      await page.locator('[data-host="other"]').click();
      await page.locator('#wz-remote').fill('https://dana:secret@example.org/boat.git');
      await page.locator('.wz [data-next]').click();
      assert(/password or a token/.test(await page.locator('#wz-rerr').innerText()), 'what is said of a password');
      await page.locator('#wz-remote').fill('git@example.org:boat.git');
    });
    equal(remotesOf(other).split('\n')[0], 'origin\tgit@example.org:boat.git (fetch)', 'the remote of another address');

    /* not now: no remote, and the warning */
    const none = await make('Closed Door', async () => undefined);
    equal(remotesOf(none), '', 'the remotes of a project made with Not now');
    await warns(page, WARNING, 'the warning of a project made with Not now', 15000);

    /* made in a folder of a repository that goes somewhere already: the step says which remote, and asks nothing */
    const outer = join(program.home, 'harbour-repository');
    execFileSync('git', ['init', '-q', '-b', 'main', outer]);
    execFileSync('git', ['remote', 'add', 'origin', 'https://example.org/dana/harbour.git'], { cwd: outer });
    await open(page, program, 'wizard/');
    await ready(page);
    await (await kindOf(page, 'console')).click();
    while ((await page.locator('.wz-step.on').evaluate(step => step.lastChild.textContent)) !== 'Name and location') {
      await page.locator('.wz [data-next]').click();
    }
    await page.locator('#wz-name').fill('Quay Side');
    const inside = join(outer, 'quay-side');
    await page.locator('#wz-path').fill(inside);
    /* what the location holds is said before the project is made, on the step a person is on (spec 125, FR-023) */
    await page
      .locator('.wz-now [data-now="repository"]', {
        hasText: `Joins the repository at ${outer}, and keeps its remotes`,
      })
      .waitFor();
    /* a folder that holds something is refused by the storage: the wizard goes to the step it is about, says why there
       and keeps every answer (FR-024) */
    const full = join(program.home, 'full-folder');
    await mkdir(full);
    await writeFile(join(full, 'notes.txt'), 'kept');
    await page.locator('#wz-path').fill(full);
    await page.locator('.wz-step', { hasText: 'Technology' }).click();
    await page.locator('.wz [data-create]').click();
    await page.locator('#wz-err', { hasText: `${full} is not empty.` }).waitFor();
    equal(
      [
        await page.locator('.wz-step.on').evaluate(step => step.lastChild.textContent),
        await page.locator('#wz-name').inputValue(),
        await page.locator('#wz-path').inputValue(),
        await page.locator('#wz-path').evaluate(field => field === document.activeElement),
        await page.locator('.wz [data-next]').isEnabled(),
      ].join(),
      ['Name and location', 'Quay Side', full, true, true].join(),
      'where a refusal of the location leads, and what it keeps',
    );
    await page.locator('#wz-path').fill(inside);
    equal(await page.locator('#wz-err').isHidden(), true, 'whether the refusal is gone once the location is another');
    await page.locator('.wz [data-next]').click();
    await page.locator('#wz-kept').waitFor();
    equal(await page.locator('.rs-host').count(), 0, 'what is asked of a repository that goes somewhere');
    equal(await page.locator('[data-used-remote]').innerText(), 'origin', 'the remote the step says is used');
    equal(
      await page.locator('[data-kept-remote="origin"]').innerText(),
      'origin\nhttps://example.org/dana/harbour.git',
      'the remote the step shows',
    );
    await page.locator('.wz [data-next]').click();
    await onPage(page, 'ide');
    equal(remotesOf(outer).split('\n').length, 2, 'the repository keeps its one remote');
    await warns(page, '', 'the warning of a project in a repository that goes somewhere', 15000);
  } finally {
    await program.stop();
  }
});

/* a bare repository in a folder of its own, as a server keeps one */
async function bare() {
  const folder = await mkdtemp(join(tmpdir(), 'adp-bare-'));
  execFileSync('git', ['init', '--bare', '-q', '-b', 'main', folder]);
  return folder;
}
/* a dialog's row of a remote, and what it says */
const row = (page, name) => page.locator(`.dlg [data-remote="${name}"]`);

await test('Manage Remotes adds, renames, changes the address of and removes a remote, and a first push defines one, each as git then says', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform', { alone: true });
    const [first, second] = [await bare(), await bare()];
    /* the server has a branch of its own before the remote is known here */
    clone.git('push', '-q', first, 'HEAD:refs/heads/shared');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await warns(page, WARNING, 'the warning of a repository with no remote', 15000);

    /* add: upstream, at another address */
    await menuEntry(page, 'Git', 'Manage Remotes');
    await page.locator('.dlg #rm-n').fill('upstream');
    await page.locator('.dlg [data-host="other"]').click();
    await page.locator('.dlg #wz-remote').fill(first);
    await page.locator('.dlg #rm-ok').click();
    await row(page, 'upstream').waitFor();
    equal(remotesOf(clone.folder), `upstream\t${first} (fetch)\nupstream\t${first} (push)`, 'git after Add');
    await warns(page, '', 'the warning once a remote was added');
    await page.locator('.dlg .btn.pri', { hasText: 'Close' }).click();

    /* fetch brings the branches of the remote */
    await menuEntry(page, 'Git', 'Fetch');
    const until = Date.now() + 10000;
    while (!clone.git('branch', '-r').includes('upstream/shared')) {
      assert(Date.now() < until, 'the branch of the remote after Fetch');
      await new Promise(next => setTimeout(next, 50));
    }
    clone.git('branch', '-q', '--track', 'local-shared', 'upstream/shared');

    /* rename, and change the address: the branch that followed it follows it under its new name */
    await menuEntry(page, 'Git', 'Manage Remotes');
    await row(page, 'upstream').locator('[data-edit]').click();
    await page.locator('.dlg #rm-n').fill('mirror');
    await page.locator('.dlg #rm-a').fill(second);
    await page.locator('.dlg #rm-ok').click();
    await row(page, 'mirror').waitFor();
    equal(remotesOf(clone.folder), `mirror\t${second} (fetch)\nmirror\t${second} (push)`, 'git after Edit');
    equal(
      clone.git('config', 'branch.local-shared.remote').trim(),
      'mirror',
      'the remote the branch follows after Edit',
    );
    assert(clone.git('branch', '-r').includes('mirror/shared'), 'the fetched branch under the new name');

    /* remove: it is said first which branches follow it */
    await row(page, 'mirror').locator('[data-remove]').click();
    assert(
      /The branch local-shared follows mirror/.test(await page.locator('.dlg #rm-leaves').innerText()),
      'what removing it leaves',
    );
    await page.locator('.dlg #rm-ok').click();
    await page.locator('.dlg #rm-none').waitFor();
    equal(remotesOf(clone.folder), '', 'git after Remove');
    equal(clone.git('branch', '-r').trim(), '', 'the fetched branches after Remove');
    await warns(page, WARNING, 'the warning once the last remote was removed');
    await page.locator('.dlg .btn.pri', { hasText: 'Close' }).click();

    /* the first push defines the remote it goes to, and the branch follows it (FR-015) */
    const branch = clone.git('branch', '--show-current').trim();
    await menuEntry(page, 'Git', 'Push');
    await page.locator('.dlg #push-define').waitFor();
    equal(await page.locator('.dlg #rm-n').inputValue(), 'origin', 'the name a defined remote starts with');
    await page.locator('.dlg [data-host="other"]').click();
    await page.locator('.dlg #wz-remote').fill(first);
    await page.locator('.dlg .btn.pri', { hasText: 'Push' }).click();
    await warns(page, '', 'the warning once the push defined a remote');
    equal(remotesOf(clone.folder), `origin\t${first} (fetch)\norigin\t${first} (push)`, 'git after the push');
    /* the warning goes once the remote is added, before the push that sets what the branch follows has ended */
    const pushed = Date.now() + 10000;
    const follows = () => {
      try {
        return clone.git('rev-parse', '--abbrev-ref', '@{upstream}').trim();
      } catch {
        return '';
      }
    };
    while (follows() === '') {
      assert(Date.now() < pushed, 'the branch follows origin after the push');
      await new Promise(next => setTimeout(next, 50));
    }
    equal(clone.git('rev-parse', '--abbrev-ref', '@{upstream}').trim(), `origin/${branch}`, 'what the branch follows');
    equal(
      execFileSync('git', ['rev-parse', branch], { cwd: first, encoding: 'utf8' }).trim(),
      clone.git('rev-parse', 'HEAD').trim(),
      'what the server has of the branch',
    );
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the warning of a repository that goes nowhere'));
