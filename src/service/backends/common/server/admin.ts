/* The calls of the Admin store where the storage is in the page (spec 101, FR-050): the users of a data folder that
   is a seed, what is known of them beside their files, the details of git and the sizes the seed says, and what is
   deleted. The data folder is the one project of such a world. What changes a file of it and can be taken back is a
   command of its history, as with the program; what the program does on a disk or with an account is done here to
   the items alone, and lasts as long as the page. Nothing here authenticates, and nothing is kept of a password. */
import { create, type MessageInitShape } from '@bufbuild/protobuf';
import { Refused } from '../../../../storage/backend';
import type { AccountLine, KeptSettings } from '../../../disk/settings';
import {
  Admin,
  AdminChangesSchema,
  AdminState,
  SizeState,
  UserState,
  type SizeSchema,
  type UserFactsSchema,
} from '../../../../storage/gen/adp/storage/v1/admin_pb';
import { ChangeState } from '../../../../storage/gen/adp/storage/v1/git_pb';
import { ItemSchema, type Item } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import { newShortGuid } from '../../../../storage/ids';
import { slug } from '../../../../storage/rules';
import type { Call, ProjectState, World } from '../../../common/core';
import { tellSolution } from '../../../common/open-levels';
import {
  childrenOf,
  itemOf,
  mark,
  parentOf,
  pathOf,
  sealHistory,
  step,
  subtree,
  tellContent,
  tellGit,
  unmark,
} from '../../../common/project';
import type { AdminSeed } from './seed';
import { keepDocument } from './solution';

/* the kinds of a data folder, by the names its catalogue has for them, and the folders the contract names */
const USERS = 'admin-users';
const USER = 'admin-user';
const WORKSPACE = 'admin-workspace';
const REPOSITORY = 'admin-repository';
const FORMER_FOLDER = 'former';
const FORMER_NAME = 'Without a user';
const DEFAULT_WORKSPACE = 'Default';
const EMAIL = /^[^@\s]+@[^@\s]+$/;

type Facts = MessageInitShape<typeof UserFactsSchema>;
type SizeTold = MessageInitShape<typeof SizeSchema>;
interface Kept {
  account: AccountLine;
  settings: KeptSettings;
}
interface Counted {
  state: SizeState;
  bytes: number;
  files: number;
  at: string;
  timers: ReturnType<typeof setTimeout>[];
}
const NOBODY: Call = { id: '', user: '' };

export function serveAdmin(world: World, seed: AdminSeed): void {
  const { server } = world;
  /* the data folder: the one project of this world */
  const data = (): ProjectState => world.project(world.projects.projects[0]?.id ?? '');
  const root = (state: ProjectState): Item => itemOf(state, state.kept.solution!.rootId);
  const isFormer = (item: Item): boolean => item.kind === USERS && item.file === FORMER_FOLDER;
  const usersOf = (state: ProjectState): Item | undefined =>
    childrenOf(state, root(state)).find(item => item.kind === USERS && !isFormer(item));
  const formerOf = (state: ProjectState): Item | undefined => childrenOf(state, root(state)).find(isFormer);
  const users = (state: ProjectState): Item[] => {
    const held = usersOf(state);
    return held ? childrenOf(state, held).filter(item => item.kind === USER) : [];
  };
  const unknown = (): Refused => new Refused('unknown', 'That user is not in the data folder.');
  const nothing = (): Refused => new Refused('unknown', 'That is not in the data folder.');
  const found = (state: ProjectState, id: string): Item => {
    const user = users(state).find(one => one.id === id);
    if (!user) throw unknown();
    return user;
  };

  /* The account and the settings of a user: as they were last changed here, which is kept with the project and so
     taken back with a change, or as the seed has them. */
  const keptOf = (state: ProjectState, user: Item): Kept => {
    const text = state.documents.get(user.id)?.text;
    if (text) return JSON.parse(text) as Kept;
    return seed.account(user.id) ?? { account: { email: '', state: 'active', created: '' }, settings: {} };
  };
  const keep = (state: ProjectState, user: Item, kept: Kept) => keepDocument(state, user.id, JSON.stringify(kept));
  world.settingsMore = (state, owner, settings) => {
    if (owner.kind !== USER) return;
    const kept = keptOf(state, owner);
    settings.account = kept.account;
    if (Object.keys(kept.settings).length) settings.settings = kept.settings;
  };
  /* what is known of a user's sign-ins where it differs from what the seed says: after they were ended here, and of a
     user that was made here */
  const open = new Map<string, number>();
  const factsOf = (state: ProjectState, user: Item): Facts => {
    const kept = keptOf(state, user);
    const workspaces = childrenOf(state, user).filter(item => item.kind === WORKSPACE);
    const signIns = seed.signIns(user.id);
    return {
      userId: user.id,
      lastSignIn: signIns.last,
      openSignIns: open.get(user.id) ?? signIns.open,
      workspaces: workspaces.length,
      repositories: workspaces.reduce(
        (sum, workspace) => sum + childrenOf(state, workspace).filter(item => item.kind === REPOSITORY).length,
        0,
      ),
      canSignIn: true,
      name: user.name,
      email: kept.account.email,
      state: kept.account.state,
      created: kept.account.created,
      settings: Object.fromEntries(Object.entries(kept.settings).map(([name, value]) => [name, String(value)])),
    };
  };
  let revision = 1;
  let known: Set<string> | undefined;
  /* tells every window what is known of the users now, and who is no user any more */
  const tell = (state: ProjectState, call: Call): void => {
    const facts = users(state).map(user => factsOf(state, user));
    const now = new Set(facts.map(user => user.userId!));
    const gone = [...(known ?? [])].filter(id => !now.has(id));
    known = now;
    server.emit('Admin', '', ++revision, call, AdminChangesSchema, { users: { users: facts, gone } });
  };
  /* a name that changed in the Properties, and a change that was taken back, are told as every other */
  world.stepped = tell;

  server.on(Admin.method.read, () => ({ state: AdminState.READY, dataFolder: seed.dataFolder, userPortal: '../' }));
  server.on(Admin.method.readUsers, () => {
    const state = data();
    const facts = users(state).map(user => factsOf(state, user));
    known ??= new Set(facts.map(user => user.userId!));
    return { revision, users: facts };
  });

  const taken = (state: ProjectState, email: string, but?: Item): boolean =>
    users(state).some(one => one !== but && keptOf(state, one).account.email.trim().toLowerCase() === email);
  const put = (state: ProjectState, item: Item, parent: Item): void => {
    state.items.set(item.id, item);
    state.kept.solution!.items.push(item);
    parent.children.push(item.id);
  };
  const level = (name: string, kind: string, parent: Item, file = ''): Item =>
    create(ItemSchema, {
      id: newShortGuid(),
      name,
      kind,
      parentId: parent.id,
      container: true,
      accepts: [...(world.kinds.get(kind)?.takes ?? [])],
      file,
    });

  server.on(Admin.method.addUser, (request, call) => {
    const state = data();
    const held = usersOf(state);
    if (!held) throw new Refused('not-set-up', 'This portal has no data folder yet.');
    const name = request.name.trim().replace(/\s+/g, ' ');
    const email = request.email.trim();
    if (!name) throw new Refused('incomplete', 'Enter your name.');
    if (!EMAIL.test(email)) throw new Refused('incomplete', 'Enter an email address.');
    if (!request.password) throw new Refused('incomplete', 'Enter a password.');
    if (taken(state, email.toLowerCase())) throw new Refused('taken', `A user has the email ${email} already.`);
    /* its folder is named as the user is, with a number after it where that name is taken */
    const folders = new Set(childrenOf(state, held).map(one => one.file || slug(one.name)));
    const base = slug(name) || 'user';
    let folder = base;
    for (let more = 2; folders.has(folder); more++) folder = `${base}-${more}`;
    const user = level(name, USER, held, folder === slug(name) ? '' : folder);
    return step(world, state, call, `New user ${name}`, () => {
      put(state, user, held);
      put(state, level(DEFAULT_WORKSPACE, WORKSPACE, user), user);
      open.set(user.id, 0);
      const written = keep(state, user, {
        account: { email, state: 'active', created: new Date().toISOString().replace(/\.\d+Z$/, 'Z') },
        settings: {},
      });
      mark(world, state, user, ChangeState.ADDED);
      mark(world, state, held);
      tellSolution(world, state, call, [user, ...childrenOf(state, user), held]);
      tellGit(world, state, call);
      tellContent(world, state, call, [written]);
      return { userId: user.id };
    });
  });

  server.on(Admin.method.setAccount, (request, call) => {
    const state = data();
    const user = found(state, request.userId);
    const kept = keptOf(state, user);
    const name = request.name?.trim();
    const email = request.email?.trim();
    if (name === '') throw new Refused('incomplete', 'Enter a name.');
    if (email === '') throw new Refused('incomplete', 'Enter an email.');
    if (email !== undefined && taken(state, email.toLowerCase(), user))
      throw new Refused('taken', `A user has the email ${email} already.`);
    const to =
      request.state === UserState.LOCKED ? 'locked' : request.state === UserState.ACTIVE ? 'active' : undefined;
    const next: Kept = {
      account: { ...kept.account, email: email ?? kept.account.email, state: to ?? kept.account.state },
      settings: kept.settings,
    };
    const renamed = name !== undefined && name !== user.name;
    if (!renamed && next.account.email === kept.account.email && next.account.state === kept.account.state) return {};
    const label =
      to && to !== kept.account.state
        ? to === 'locked'
          ? `Lock out ${user.name}`
          : `Unlock ${user.name}`
        : `Change the account of ${user.name}`;
    return step(world, state, call, label, () => {
      if (renamed) user.name = name;
      /* who is locked out has no sign-in left */
      if (next.account.state === 'locked') open.set(user.id, 0);
      const written = keep(state, user, next);
      mark(world, state, user);
      if (renamed) tellSolution(world, state, call, [user]);
      tellGit(world, state, call);
      tellContent(world, state, call, [written]);
      return {};
    });
  });

  /* a password is set where accounts are kept, and none are kept here: the call is taken, and nothing changes */
  server.on(
    Admin.method.setUserPassword,
    (request, call) => {
      const state = data();
      const user = found(state, request.userId);
      if (!request.password) throw new Refused('incomplete', 'Enter a new password.');
      open.set(user.id, 0);
      tell(state, call);
      return {};
    },
    true,
  );
  server.on(Admin.method.endSignIns, (request, call) => {
    const state = data();
    const user = found(state, request.userId);
    const ended = open.get(user.id) ?? seed.signIns(user.id).open;
    open.set(user.id, 0);
    tell(state, call);
    return { ended };
  });

  /* takes something out of the data folder for good: it and what it holds are gone from the hierarchy, and no step
     before it can be taken back, as after everything that cannot be */
  const gone = (state: ProjectState, item: Item, call: Call): void => {
    const parent = parentOf(state, item)!;
    const went = subtree(state, item);
    const ids = new Set(went.map(one => one.id));
    parent.children = parent.children.filter(id => id !== item.id);
    for (const one of went) {
      state.items.delete(one.id);
      state.documents.delete(one.id);
      forget(one.id);
    }
    state.kept.solution!.items = state.kept.solution!.items.filter(one => !ids.has(one.id));
    state.kept.documents = [...state.documents.values()];
    unmark(state, went, true);
    sealHistory(world, state, call);
    tellSolution(world, state, call, [parent], went);
    tellGit(world, state, call);
    tellContent(world, state, call);
  };
  server.on(Admin.method.deleteUser, (request, call) => {
    const state = data();
    const user = found(state, request.userId);
    const held = usersOf(state)!;
    if (request.withData) {
      gone(state, user, call);
      tell(state, call);
      return {};
    }
    /* its data is kept: its folder goes to the users without a user, which are made when the first one goes there */
    return step(world, state, call, `Delete the user ${user.name}`, () => {
      const top = root(state);
      let former = formerOf(state);
      const changed = [user, held];
      if (!former) {
        former = level(FORMER_NAME, USERS, top, FORMER_FOLDER);
        put(state, former, top);
        mark(world, state, former, ChangeState.ADDED);
        mark(world, state, top);
        changed.push(former, top);
      } else changed.push(former);
      held.children = held.children.filter(id => id !== user.id);
      user.parentId = former.id;
      former.children.push(user.id);
      mark(world, state, user);
      mark(world, state, held);
      tellSolution(world, state, call, changed);
      tellGit(world, state, call);
      tellContent(world, state, call);
      return {};
    });
  });

  /* Sizes and the details of git, as the seed says them: a size is counted for as long as the seed says, in two
     turns, and is known until the page goes. */
  const sizes = new Map<string, Counted>();
  const forget = (id: string): void => {
    for (const timer of sizes.get(id)?.timers ?? []) clearTimeout(timer);
    sizes.delete(id);
  };
  const sizeOf = (id: string, size: Counted): SizeTold => ({
    id,
    state: size.state,
    bytes: BigInt(size.bytes),
    files: BigInt(size.files),
    at: size.at,
  });
  const tellSize = (id: string): void => {
    const size = sizes.get(id);
    if (size) server.emit('Admin', '', ++revision, NOBODY, AdminChangesSchema, { size: { size: sizeOf(id, size) } });
  };
  /* where the clone of a repository is, from the folder of the users */
  const cloneOf = (state: ProjectState, repository: Item): string =>
    pathOf(world, state, repository)
      .replace(/\.adp$/, '')
      .split('/')
      .slice(-3)
      .join('/');
  const whole = (state: ProjectState, item: Item): { bytes: number; files: number } => {
    if (item.kind === REPOSITORY) return seed.repositorySize(cloneOf(state, item));
    return childrenOf(state, item)
      .filter(one => one.kind === REPOSITORY)
      .map(one => seed.repositorySize(cloneOf(state, one)))
      .reduce((sum, one) => ({ bytes: sum.bytes + one.bytes, files: sum.files + one.files }), seed.workspaceSize);
  };
  const sized = (state: ProjectState, id: string): Item => {
    const item = state.items.get(id);
    if (!item || (item.kind !== WORKSPACE && item.kind !== REPOSITORY)) throw nothing();
    return item;
  };
  server.on(
    Admin.method.readRepository,
    request => {
      const state = data();
      const item = state.items.get(request.repositoryId);
      if (item?.kind !== REPOSITORY) throw nothing();
      return seed.repository(cloneOf(state, item));
    },
    true,
  );
  server.on(Admin.method.calculateSize, request => {
    const state = data();
    const { bytes, files } = whole(state, sized(state, request.id));
    forget(request.id);
    const size: Counted = { state: SizeState.COUNTING, bytes: 0, files: 0, at: '', timers: [] };
    sizes.set(request.id, size);
    tellSize(request.id);
    const turn = (after: number, part: number, done: boolean): void => {
      size.timers.push(
        setTimeout(
          () =>
            server.later(() => {
              if (sizes.get(request.id) !== size) return;
              size.bytes = Math.round(bytes * part);
              size.files = Math.round(files * part);
              if (done) {
                size.state = SizeState.DONE;
                size.at = new Date().toISOString();
              }
              tellSize(request.id);
            }),
          after,
        ),
      );
    };
    turn(seed.countMs / 2, 0.5, false);
    turn(seed.countMs, 1, true);
    return {};
  });
  server.on(Admin.method.stopSize, request => {
    const size = sizes.get(request.id);
    if (size?.state === SizeState.COUNTING) {
      for (const timer of size.timers) clearTimeout(timer);
      size.state = SizeState.STOPPED;
      size.at = new Date().toISOString();
      tellSize(request.id);
    }
    return {};
  });
  server.on(
    Admin.method.readSizes,
    () => ({ revision, sizes: [...sizes].map(([id, size]) => sizeOf(id, size)) }),
    true,
  );
  server.on(Admin.method.deleteData, (request, call) => {
    const state = data();
    const item = state.items.get(request.id);
    const former = formerOf(state);
    const owner = item && (item.kind === USER ? item : item.kind === WORKSPACE ? parentOf(state, item) : undefined);
    const ofFormer = (user: Item | undefined): boolean => !!user && !!former && user.parentId === former.id;
    if (!item || (item.kind === USER ? !ofFormer(item) : item.kind !== WORKSPACE && item.kind !== REPOSITORY))
      throw nothing();
    if (
      item.kind === WORKSPACE &&
      owner &&
      !ofFormer(owner) &&
      childrenOf(state, owner).filter(one => one.kind === WORKSPACE).length === 1
    )
      throw new Refused('in-use', `${item.name} is the last workspace of ${owner.name}, and a user has one at least.`);
    gone(state, item, call);
    tell(state, call);
    return {};
  });
  /* The git of the showcase is the one in the page: there is no git of a computer to find, set or install, and the Git
     page of the Settings says so. */
  const inPage = {
    path: '',
    found: 'The git in this page',
    version: '',
    problem: '',
    installer: '',
    installHint: 'The showcase runs git in the page; the program on a computer runs the git of that computer.',
  };
  server.on(Admin.method.readGit, () => inPage, true);
  server.on(Admin.method.testGit, () => inPage, true);
  server.on(Admin.method.setGitPath, () => {
    throw new Refused('not-here', 'The showcase has no git of a computer to set.');
  });
  server.on(Admin.method.installGit, () => {
    throw new Refused('not-here', 'The showcase has no computer to install git on.');
  });
}
