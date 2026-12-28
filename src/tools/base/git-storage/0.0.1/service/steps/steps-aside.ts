/* Setting the changes of a project aside on the shelf and bringing them back, as an update, a checkout and whatever
   else moves the files of a repository do before and after (steps.ts hands them to every part of the git store). */
import { Refused, newShortGuid, inFull, plural } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import { ChangeState } from '../../../../../../core/storage/gen/adp/storage/v1/git_pb';
import {
  listOf,
  move,
  shelve,
  shelvedOf,
  unshelve,
  type Shelved,
  type Unshelved,
  type Changed,
  type RootRead,
} from '../../../../../ide/ide-git/0.0.1/service/public';
import { pathsOf, type GitBase } from '../context';
import type { Account, Call, Opened } from '../host';
import { nth } from '../../../../../../core/platform/present';

/* what asideSteps gives */
export interface AsideStepsMade {
  setAside: (opened: Opened, account: Account, files: readonly Changed[], name: string) => Promise<Shelved | null>;
  shelvedIn: (opened: Opened, one: Shelved) => Opened;
  bringBack: (
    asked: Opened,
    account: Account,
    id: string,
    paths: readonly string[],
    changelist: string,
    off: boolean,
  ) => Promise<Unshelved>;
  cameBack: (done: Unshelved) => string;
  changesAside: (
    opened: Opened,
    account: Account,
    call: Call,
    before: RootRead,
    what: string,
  ) => Promise<{ names: string[]; touched: Set<string>; back: () => Promise<string>; told: () => Promise<RootRead> }>;
}

/* The steps of git that set changes aside and bring them back, which several calls share. */
export function asideSteps(context: GitBase): AsideStepsMade {
  const { workspace, listsOf, shelfOf, tell, byGit, viewOf } = context;
  /* Sets changes aside under a name: null where there was nothing in them. Whoever calls it tells what that changed
     in the project. */
  const setAside = async (
    opened: Opened,
    account: Account,
    files: readonly Changed[],
    name: string,
  ): Promise<Shelved | null> => {
    const { disk, git } = opened;
    const kept = shelfOf(disk.id);
    const id = newShortGuid();
    const shelved = await byGit(() => shelve(git.repository, git.within, files, kept.patches(account.id, id)));
    if (!shelved.length) {
      return null;
    }
    const one: Shelved = {
      id,
      name,
      at: new Date().toISOString(),
      deleted: false,
      files: shelved,
      ...(opened.rootId ? { root: opened.rootId } : {}),
    };
    await kept.change(account.id, shelf => {
      shelf.shelved.unshift(one);
    });
    return one;
  };
  /* the project as the repository a shelved change is of */
  const shelvedIn = (opened: Opened, one: Shelved): Opened => {
    const whole = opened.whole ?? opened;
    const found = one.root ? viewOf(whole, one.root) : whole;
    if (!found) {
      throw new Refused('gone', 'The link these changes were shelved from is not there any more.');
    }
    return found;
  };
  /* Brings files of a shelved change back, all of them where none is named, into a changelist where one is named.
     With `off`, what came back is taken off the shelf: a shelved change that came back whole is listed as deleted,
     with its files, so that it can be restored. Whoever calls it tells what that changed in the project. */
  const bringBack = async (
    asked: Opened,
    account: Account,
    id: string,
    paths: readonly string[],
    changelist: string,
    off: boolean,
  ): Promise<Unshelved> => {
    const { disk } = asked;
    const kept = shelfOf(disk.id);
    const one = shelvedOf(await kept.of(account.id), id);
    const { git } = shelvedIn(asked, one);
    const files = paths.length ? one.files.filter(file => paths.includes(file.path)) : one.files;
    if (!files.length) {
      throw new Refused('invalid', 'Select at least one file to unshelve.');
    }
    const lists = await listsOf(disk.id).of(account.id);
    if (changelist && !lists.changelists.some(list => list.id === changelist)) {
      throw new Refused('unknown', 'That changelist is not there any more.');
    }
    const done = await byGit(() => unshelve(git.repository, kept.patches(account.id, one.id), files));
    if (!done.applied.length) {
      return done;
    }
    if (changelist) {
      await listsOf(disk.id).change(account.id, mine => {
        move(
          mine,
          done.applied.map(file => file.path),
          changelist,
        );
      });
    }
    if (off) {
      const left = one.files.filter(file => !done.applied.includes(file));
      await kept.change(account.id, shelf => {
        const now = shelvedOf(shelf, one.id);
        if (left.length) {
          now.files = left;
        } else {
          now.deleted = true;
        }
      });
      if (left.length) {
        await kept.forget(
          account.id,
          one.id,
          done.applied.map(file => file.patch),
        );
      }
    }
    return done;
  };
  /* what bringing files back came to, in words: the conflicts, and what stays on the shelf with git's words for it */
  const cameBack = (done: Unshelved): string => {
    const conflicts = done.conflicts.length
      ? `, with conflicts in ${done.conflicts.map(file => file.path).join(', ')}`
      : '';
    const failed = done.failed.length
      ? `. ${plural(done.failed.length, 'file')} could not be brought back and ${done.failed.length === 1 ? 'stays' : 'stay'} on the shelf: ${nth(done.failed, 0).words}`
      : '';
    return conflicts + failed;
  };
  /* The changes of the project that are not committed, set aside on the shelf before something moves the files of the
     repository: a shelved change for each changelist they are in, under a name that says before what. What it
     answers puts them back into their changelists, and tells every window what is another now. */
  async function changesAside(
    opened: Opened,
    account: Account,
    call: Call,
    before: RootRead,
    what: string,
  ): Promise<{
    /* the names of the shelved changes */
    names: string[];
    /* the paths that are another by now; what the caller moves is added to them */
    touched: Set<string>;
    /* puts what was set aside back, and says in words what did not come back as it was */
    back: () => Promise<string>;
    /* tells every window what is another now: in the files, and in what git says */
    told: () => Promise<RootRead>;
  }> {
    const { disk, git } = opened;
    const lists = await listsOf(disk.id).of(account.id);
    const perList = new Map<string, Changed[]>();
    for (const change of before.changed) {
      if (change.state !== ChangeState.UNVERSIONED) {
        const list = listOf(lists, change.path);
        perList.set(list, [...(perList.get(list) ?? []), change]);
      }
    }
    const at = inFull(new Date(workspace.clock.now()));
    const aside: Array<{ shelved: Shelved; list: string }> = [];
    const touched = new Set<string>();
    for (const [list, changes] of perList) {
      const name = lists.changelists.find(one => one.id === list)?.name ?? 'Changes';
      const shelved = await setAside(opened, account, changes, `Uncommitted changes before ${what} at ${at} [${name}]`);
      if (shelved) {
        aside.push({ shelved, list });
      }
      for (const path of shelved?.files.flatMap(pathsOf) ?? []) {
        touched.add(path);
      }
    }
    const back = async (): Promise<string> => {
      const words: string[] = [];
      for (const { shelved, list } of aside) {
        const stillThere = lists.changelists.some(one => one.id === list);
        const done = await bringBack(opened, account, shelved.id, [], stillThere ? list : '', true);
        const said = cameBack(done);
        if (said) {
          words.push(`Your uncommitted changes came back${said}`);
        }
      }
      return words.length ? '. ' + words.join('. ') : '';
    };
    const told = async (): Promise<RootRead> => {
      await workspace.opened.changed(disk.id, touched, call);
      const state = await git.settled();
      await tell(opened, call);
      return state;
    };
    return { names: aside.map(one => one.shelved.name), touched, back, told };
  }
  return { setAside, shelvedIn, bringBack, cameBack, changesAside };
}
