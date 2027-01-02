/* The storage of the online version of Plicea, in the browser. */
import {
  type CloneState,
  type ControlWord,
  NEWER,
  type Online,
  type OnlineSettings,
  type Portal,
  adopted,
  authorOf,
  firstWindow,
  reasonOf,
} from './online';
import { type Published, VISITOR, bringUp, recordOf, startOver } from './published';
import type { Workspace } from '../../service/workspace/stores/shared';
import { DataFolder } from '../../service/workspace/admin/data-folder-class';
import { attach, makeWorkspace } from '../../service/workspace/service';
import { newShortGuid } from '../../storage/ids';
import { present } from '../../platform/present';
import { BEHIND, passing } from './patient';
import { startedOn } from '../../service/workspace/stores/projects';
import { examplesStart } from './examples-start';
import { ignored, log } from '../../log';
import { exampleFolders, examplesChanged } from '../../service/workspace/examples';
import { Refused } from '../../storage';
import { CLONE_FAILED, portSocket, sayClosed, sayOpen } from '../../service/backends/worker/port-socket';
import { adminFolders, administration } from './administration';
import { attachAdmin } from '../../service/workspace/admin/attach-admin';

/* Starts the online version of Plicea in the worker: it clones the published example, and tells every page how far
   that is. */
export function online(settings: OnlineSettings): Online {
  const published: Published = { ...settings, record: `${settings.settings}/showcase.json` };
  const controls = new Set<MessagePort>();
  let now: CloneState = { state: 'preparing' };
  const tell = (state: CloneState) => {
    now = state;
    for (const control of controls) {
      control.postMessage(state);
    }
  };
  /* the program with its accounts, made without the clone (R13), and the clone brought up for it */
  let program: Promise<Workspace> | undefined;
  let preparing: Promise<Workspace | undefined> | undefined;
  const visitorFile = `${settings.settings}/visitor.json`;

  const made = async () => {
    const folders = { data: `${settings.settings}/data`, settings: `${settings.settings}/config` };
    /* the online version's own data folder in the browser: a user per account with its workspaces, Default first
       (amendment 2, research R15); the examples are the clone, listed as the workspace Examples (R16) */
    let data: DataFolder | undefined;
    const workspace: Workspace = await makeWorkspace({
      folders,
      name: 'online',
      says: settings.says,
      data: () => data,
      /* a password is kept as the program keeps one, at a cost the browser's scrypt computes in about a second */
      passwordCost: settings.passwordCost ?? 2 ** 14,
      inBrowser: { adopts: (name, email, password) => adopted(workspace, visitorFile, name, email, password) },
      ...(settings.parts ? { parts: settings.parts } : {}),
    });
    workspace.commitsAs = account => authorOf(workspace, account);
    workspace.examples = { folder: settings.dir, also: [] };
    /* the accounts made before workspaces are taken in, each with its projects in its Default (FR-047) */
    data = await DataFolder.make(
      `${settings.settings}/data-folder`,
      { administrator: VISITOR.name, scratch: `${settings.settings}/scratch`, newId: newShortGuid },
      made => present(workspace.users, 'workspace.users').takeIn(made),
    );
    await present(workspace.users, 'workspace.users').sync();
    const { person } = settings;
    if (person && !workspace.accounts.all.some(account => account.email === person.email)) {
      await present(workspace.users, 'workspace.users').created(
        await workspace.accounts.create(person.name, person.email, person.password),
      );
    }
    return workspace;
  };
  const accounts = () => (program ??= made());
  /* a sign-in of the examples' person, for a connection that brings none of its own */
  const asPerson = async (workspace: Workspace): Promise<string> => {
    const account = workspace.accounts.all.find(found => found.email === settings.person?.email);
    return account ? workspace.accounts.signIn(account, false) : '';
  };

  /* the clone is asked for again behind the notice of a page that was told it failed (FR-025), as long as a page is there */
  const behind = settings.behind ?? BEHIND;
  let asked = 0;
  let next: ReturnType<typeof setTimeout> | undefined;
  /* whoever asks for the clone itself starts the waits anew */
  const anew = () => {
    clearTimeout(next);
    next = undefined;
    asked = 0;
  };
  const askBehind = (error: unknown): boolean => {
    const status = (error as { data?: { statusCode?: number } } | undefined)?.data?.statusCode;
    if (asked >= behind.length || !controls.size || (status !== undefined && !passing(status))) {
      return false;
    }
    clearTimeout(next);
    next = setTimeout(() => {
      next = undefined;
      if (controls.size) {
        void prepare();
      }
    }, behind[asked++]);
    return true;
  };

  const prepare = (): Promise<Workspace | undefined> =>
    (preparing ??= (async () => {
      tell({ state: 'preparing' });
      const workspace = await accounts();
      const opens = async () => {
        const started = await startedOn(settings.dir, settings.opens);
        workspace.started = started && !('said' in started) ? started : undefined;
        /* the other examples of the clone, which its own list names, are in Examples beside it (FR-041) */
        const also = [];
        for (const folder of await exampleFolders(`${settings.dir}/${settings.only}`)) {
          const one = `${settings.only}/${folder}`;
          if (one !== settings.opens) {
            const at = await startedOn(settings.dir, one);
            if (at && !('said' in at)) {
              also.push(at);
            }
          }
        }
        workspace.examples = { folder: settings.dir, also };
      };
      try {
        /* no project: a workspace that holds nothing yet */
        if (settings.start === 'nothing') {
          tell({ state: 'ready', outcome: 'nothing', record: {} });
          return workspace;
        }
        if (settings.start === 'examples') {
          await examplesStart(settings.fs, settings.dir, present(settings.archive, 'settings.archive'));
          await opens();
          tell({ state: 'ready', outcome: 'examples', record: {} });
          return workspace;
        }
        const { outcome, record } = await bringUp(published, settings.commit);
        examplesChanged();
        await opens();
        /* a page that said the clone failed loads again once it hears this: what was cloned is kept first */
        if (asked) {
          await settings.kept?.();
        }
        anew();
        tell({ state: 'ready', outcome, record });
        return workspace;
      } catch (error) {
        if (settings.start && settings.start !== 'published') {
          log.error('worker', 'The examples could not be written', error);
          tell({ state: 'failed', reason: error instanceof Error ? error.message : String(error) });
          preparing = undefined;
          return undefined;
        }
        log.error('worker', 'The clone could not be brought up', error);
        const kept = await recordOf(published);
        if (kept) {
          await opens();
          tell({ state: 'kept', reason: reasonOf(error), record: kept });
          return workspace;
        }
        tell({ state: 'failed', reason: reasonOf(error), asks: askBehind(error) });
        preparing = undefined;
        return undefined;
      }
    })());

  /* the accounts whose first window of the project that opens is written */
  const windowed = new Map<string, Promise<void>>();
  /* what a call other than signing in waits for: the clone, and the account's first window of Atlas */
  const cloneFor = async (account: string) => {
    const workspace = await prepare();
    /* the page says it as a storage that cannot be reached, with Try Again (FR-025, FR-027); the connection stays,
       since signing in needs no clone */
    if (!workspace) {
      throw new Refused(CLONE_FAILED, now.state === 'failed' ? now.reason : 'The online version is not ready.');
    }
    /* once for an account: the calls a page sends together wait for the one making of it */
    if (account) {
      let made = windowed.get(account);
      if (!made) {
        windowed.set(account, (made = firstWindow(workspace, account)));
      }
      await made;
    }
  };

  /* the administration portal, made at its first connection once the clone is there */
  let admin: ReturnType<typeof administration> | undefined;
  const connect = async (port: MessagePort, portal: Portal = 'user') => {
    if (portal === 'admin') {
      if (!(await prepare())) {
        sayClosed(port, now.state === 'failed' ? now.reason : 'The online version is not ready.');
        return;
      }
      admin ??= administration(settings, settings.userPortal ?? '');
      const made = await admin.catch((error: unknown) => {
        admin = undefined;
        sayClosed(
          port,
          `The administration portal cannot be opened: ${error instanceof Error ? error.message : String(error)}`,
        );
        return undefined;
      });
      if (!made) {
        return;
      }
      attachAdmin(made.portal, portSocket(port, { opened: true, kept: settings.kept }));
      sayOpen(port, made.session);
      return;
    }
    /* the user portal is open at once, signed in to nothing: the page signs in over it (amendment 1) */
    const workspace = await accounts();
    attach(workspace, portSocket(port, { opened: true, kept: settings.kept }), cloneFor);
    sayOpen(port, await asPerson(workspace));
  };

  const again = async () => {
    anew();
    preparing = undefined;
    await prepare();
  };
  const fresh = async () => {
    anew();
    (await program?.catch(ignored('client/worker/online')))?.opened.close();
    windowed.clear();
    (await admin?.catch(ignored('client/worker/online')))?.portal.close();
    program = undefined;
    preparing = undefined;
    admin = undefined;
    try {
      /* the administration portal's data folder is the visitors' work too, and every account of this browser goes with
         the user portal's own folders (FR-037) */
      const folders = adminFolders(settings.settings);
      for (const folder of [
        `${settings.settings}/data`,
        `${settings.settings}/config`,
        `${settings.settings}/visitor.json`,
        `${settings.settings}/data-folder`,
        folders.data,
        folders.program.data,
        folders.program.settings,
        folders.users.data,
        folders.users.settings,
        folders.session,
      ]) {
        await settings.fs.promises.rm(folder, { recursive: true, force: true });
      }
      await settings.forgetTokens?.();
      if (settings.start === 'examples' || settings.start === 'nothing') {
        /* the examples are written again from their archive */
        for (const folder of [settings.dir, ...(settings.beside ?? [])]) {
          await settings.fs.promises.rm(folder, { recursive: true, force: true });
        }
      } else {
        await startOver(published, settings.commit);
      }
    } catch (error) {
      tell({ state: 'failed', reason: reasonOf(error) });
      return;
    }
    await prepare();
  };

  /* the files a page writes into a worker that started on nothing, under its folder; nothing leaves that folder */
  const inside = (path: string): string => {
    if (settings.start !== 'nothing') {
      throw new Error('Only a worker that started on nothing is written into.');
    }
    if (!path || path.startsWith('/') || path.split('/').some(part => part === '..' || part === '')) {
      throw new Error(`${path} is no path in the worker's folder.`);
    }
    return `${settings.dir}/${path}`;
  };
  const filed = async (files: ReadonlyArray<[string, string | null]>): Promise<void> => {
    for (const [path, text] of files) {
      const at = inside(path);
      if (text === null) {
        await settings.fs.promises.rm(at, { recursive: true, force: true });
      } else {
        await settings.fs.promises.mkdir(at.slice(0, at.lastIndexOf('/')), { recursive: true });
        await settings.fs.promises.writeFile(at, new TextEncoder().encode(text));
      }
    }
  };
  const readBack = (paths: readonly string[]): Promise<Array<string | null>> =>
    Promise.all(
      paths.map(path =>
        settings.fs.promises
          /* Aikido does not see the check of inside(), which refuses a path that leaves the clone; and these files
             are in the memory of the browser, not on a computer.
             nosemgrep: AIK_ts_generic_path_traversal */
          .readFile(inside(path), 'utf8')
          .then(read => (typeof read === 'string' ? read : new TextDecoder().decode(read)))
          .then(
            read => read,
            (error: unknown) => {
              ignored('worker/online-class')(error);
              return null;
            },
          ),
      ),
    );

  return {
    serve(control) {
      controls.add(control);
      settings.lender?.page(control);
      /* a page that is gone is told nothing more (Node says so of a port whose other end closed) */
      (control as { addEventListener?: (name: string, listener: () => void) => void }).addEventListener?.(
        'close',
        () => {
          controls.delete(control);
          settings.lender?.gone(control);
          control.close();
        },
      );
      control.onmessage = (event: MessageEvent) => {
        const word = event.data as ControlWord;
        if (settings.lender?.heard(word)) {
          return;
        }
        if ('connect' in word) {
          void connect(word.connect, word.portal);
        } else if ('again' in word) {
          void again();
        } else if ('startOver' in word) {
          void fresh();
        } else if ('files' in word) {
          void filed(word.files).then(
            () => {
              control.postMessage({ filed: word.id, folder: settings.dir });
            },
            (error: unknown) => {
              control.postMessage({ filed: word.id, error: String(error) });
            },
          );
        } else if ('read' in word) {
          void readBack(word.read).then(
            texts => {
              control.postMessage({ read: word.id, texts });
            },
            (error: unknown) => {
              control.postMessage({ read: word.id, texts: [], error: String(error) });
            },
          );
        }
      };
      control.start();
      control.postMessage(now);
      /* the examples, and a workspace without a project, are there for whoever comes: a page waits for them before
         it shows itself (connect in src/core/storage/index.ts) */
      if (settings.start === 'examples' || settings.start === 'nothing') {
        void prepare();
      }
      /* a page that shows the clone's state is told it once something other than signing in asks for the clone */
    },
    get now() {
      return now;
    },
    ready: prepare,
    async close() {
      anew();
      (await program?.catch(ignored('client/worker/online')))?.opened.close();
      (await admin?.catch(ignored('client/worker/online')))?.portal.close();
    },
    async retire() {
      await this.close();
      await settings.kept?.().catch(ignored('client/worker/online'));
      for (const control of controls) {
        control.postMessage(NEWER);
      }
    },
  };
}
